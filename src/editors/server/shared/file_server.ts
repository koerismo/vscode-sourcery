import * as vscode from 'vscode';
import * as Path from 'node:path';
import { outConsole } from '@root/extension.js';

import {
	CommonEditorProvider,
	type BaseCustomDocument,
	type BaseSessionContext,
	type OnMessageEvent,
} from './index.js';

import {
	MsgType,
	type ServerMsg,
	type ClientMsg,
	HistoryItem,
} from './file_server_types.js';

class FileDocument implements BaseCustomDocument {
	public workingData: Uint8Array;
	public history: HistoryItem[] = [];

	constructor(
		public uri: vscode.Uri,
		workingData?: Uint8Array,
	) {
		this.workingData = workingData ?? new Uint8Array();
	}

	dispose(): void {}
}

export class FileEditorProvider
	extends CommonEditorProvider<
		FileDocument,
		BaseSessionContext,
		ServerMsg,
		ClientMsg
	>
	implements vscode.CustomEditorProvider<FileDocument>
{
	async requestFileSave(uri: vscode.Uri): Promise<Uint8Array> {
		const id = crypto.randomUUID();
		const out = await new Promise<
			OnMessageEvent<
				FileDocument,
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

	saveCustomDocument(
		document: FileDocument,
		cancellation: vscode.CancellationToken,
	): Thenable<void> {
		return this.saveCustomDocumentAs(document, document.uri, cancellation);
	}

	async saveCustomDocumentAs(
		document: FileDocument,
		destination: vscode.Uri,
		cancellation: vscode.CancellationToken,
	): Promise<void> {
		const out = await this.requestFileSave(document.uri);
		await vscode.workspace.fs.writeFile(destination, out);
	}

	async revertCustomDocument(
		document: FileDocument,
		cancellation: vscode.CancellationToken,
	): Promise<void> {
		
		document.workingData = new Uint8Array(
			(await vscode.workspace.fs.readFile(document.uri)).buffer,
		);

		if (this.getSession(document.uri)) {
			this.sendMessage(document.uri, {
				type: MsgType.RequestFileLoad,
				file: document.workingData,
			});
		}
	}

	async backupCustomDocument(
		document: FileDocument,
		context: vscode.CustomDocumentBackupContext,
		cancellation: vscode.CancellationToken,
	): Promise<vscode.CustomDocumentBackup> {
		try {
			const backupData = await this.requestFileSave(document.uri);
			const backupPath = Path.parse(context.destination.path);
			const backupFolder = context.destination.with({
				path: backupPath.dir,
			});
			const backupId = backupPath.name;

			await vscode.workspace.fs.createDirectory(backupFolder);
			await vscode.workspace.fs.writeFile(
				context.destination,
				backupData,
			);

			console.log('backed up!');

			return {
				id: backupId,
				delete() {
					vscode.workspace.fs.delete(context.destination);
				},
			};
		} catch (e) {
			console.error(e);
			throw 'Failed to do file backup!';
		}
	}

	async openCustomDocument(
		uri: vscode.Uri,
		openContext: vscode.CustomDocumentOpenContext,
		token: vscode.CancellationToken,
	): Promise<FileDocument> {
		const backupUri = this.context.storageUri;
		if (openContext.backupId && backupUri) {
			const backupFile = backupUri.with({
				path: backupUri.path + '/' + openContext.backupId,
			});

			try {
				const data = await vscode.workspace.fs.readFile(backupFile);
				return new FileDocument(uri, new Uint8Array(data.buffer));
			} catch (e) {
				console.error('Could not restore backup!', e);
			}
		}

		return new FileDocument(
			uri,
			openContext.untitledDocumentData ??
				new Uint8Array(
					(await vscode.workspace.fs.readFile(uri)).buffer,
				),
		);
	}

	onMessage(document: FileDocument, msg: ClientMsg): void {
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

			case MsgType.Error: {
				outConsole.error(`${this.getBundleName()}: ` + msg.error);
				break;
			}

			default:
				throw 'whoops';
		}
	}
}
