import * as vscode from 'vscode';
import * as Path from 'node:path';
import Vtf from 'vtf-js';

import { type ServerMsg, type ClientMsg, MsgType } from './types.js';
import {
	CommonEditorProvider,
	type BaseCustomDocument,
	type BaseSessionContext,
	type OnMessageEvent,
} from '../shared/index.js';

class VtfDocument implements BaseCustomDocument {
	public workingData: Uint8Array;

	constructor(
		public uri: vscode.Uri,
		workingData?: Uint8Array,
	) {
		this.workingData = workingData ?? new Uint8Array([1, 2, 3, 4, 1]);
	}

	dispose(): void {}
}

export class VtfEditorProvider extends CommonEditorProvider<
	VtfDocument,
	BaseSessionContext,
	ServerMsg,
	ClientMsg
> implements vscode.CustomEditorProvider<VtfDocument> {

	static register(context: vscode.ExtensionContext): vscode.Disposable {
		return super.register(context, 'sourcery.vtf');
	}

	getHtml() {
		return '';
	}

	getBundleName() {
		return 'vtf-editor';
	}

	async requestFileSave(uri: vscode.Uri): Promise<Uint8Array> {
		const id = crypto.randomUUID();
		const out = await new Promise<
			OnMessageEvent<
				VtfDocument,
				ClientMsg & { type: MsgType.OnFileSave }
			>
		>((resolve, reject) => {
			this.awaitMessage(uri, { type: MsgType.OnFileSave, id } as const)
				.then(resolve)
				.catch(reject);
			this.sendMessage(uri, { type: MsgType.RequestFileSave, id });
		});
		return out.message.file;
	}

	saveCustomDocument(document: VtfDocument, cancellation: vscode.CancellationToken): Thenable<void> {
		return this.saveCustomDocumentAs(document, document.uri, cancellation);
	}

	async saveCustomDocumentAs(document: VtfDocument, destination: vscode.Uri, cancellation: vscode.CancellationToken): Promise<void> {
		const out = await this.requestFileSave(document.uri);
		await vscode.workspace.fs.writeFile(destination, out);
	}

	revertCustomDocument(document: VtfDocument, cancellation: vscode.CancellationToken): Thenable<void> {
		throw new Error('Method not implemented.');
	}

	async backupCustomDocument(document: VtfDocument, context: vscode.CustomDocumentBackupContext, cancellation: vscode.CancellationToken): Promise<vscode.CustomDocumentBackup> {
		try {

		const backupData = await this.requestFileSave(document.uri);
		const backupPath = Path.parse(context.destination.path);
		const backupFolder = context.destination.with({ path: backupPath.dir });
		const backupId = backupPath.name;

		await vscode.workspace.fs.createDirectory(backupFolder);
		await vscode.workspace.fs.writeFile(context.destination, backupData);

		console.log('backed up!');

		return {
			id: backupId,
			delete() {
				vscode.workspace.fs.delete(context.destination);
			}
		};

		} catch (e) {
			console.error(e);
			throw 'Failed to do file backup!';
		}
	}

	async openCustomDocument(uri: vscode.Uri, openContext: vscode.CustomDocumentOpenContext, token: vscode.CancellationToken): Promise<VtfDocument> {
		const backupUri = this.context.storageUri;
		if (openContext.backupId && backupUri) {
			const backupFile = backupUri.with({
				path: backupUri.path + '/' + openContext.backupId,
			});

			try {
				const data = await vscode.workspace.fs.readFile(backupFile);
				return new VtfDocument(uri, new Uint8Array(data.buffer));
			} catch (e) {
				console.error('Could not restore backup!', e);
			}
		}

		return new VtfDocument(
			uri,
			openContext.untitledDocumentData ??
				new Uint8Array(
					(await vscode.workspace.fs.readFile(uri)).buffer,
				),
		);
	}

	onMessage(document: VtfDocument, msg: ClientMsg): void {
		switch (msg.type) {
			case MsgType.OnReady: {
				return void this.sendMessage(document.uri, {
					type: MsgType.RequestFileLoad,
					file: document.workingData,
				});
			}
			case MsgType.OnFileDirty: {
				this._onDidChangeCustomDocumentEmitter.fire({ document });
				break;
			}

			case MsgType.OnFileSave: {
				break;
			}

			default:
				throw 'whoops';
		}
	}
}
