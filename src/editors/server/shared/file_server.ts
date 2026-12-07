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
} from './file_server_types.js';

// TODO: How are file backups preserved with state?
// Should files be preserved, or just the changes?
//

class FileDocument<State> implements BaseCustomDocument {
	constructor(
		public uri: vscode.Uri,
		public workingData: Uint8Array = new Uint8Array(),
		public state: State | undefined = undefined,
	) {}

	dispose(): void {}
}

export class FileEditorProvider<State = {}>
	extends CommonEditorProvider<
		FileDocument<State>,
		BaseSessionContext,
		ServerMsg<State>,
		ClientMsg<State>
	>
	implements vscode.CustomEditorProvider<FileDocument<State>>
{
	async requestFileSave(uri: vscode.Uri): Promise<Uint8Array> {
		const id = crypto.randomUUID();
		const out = await new Promise<
			OnMessageEvent<
				FileDocument<State>,
				ClientMsg<State> & { type: MsgType.OnFileSave }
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
		document: FileDocument<State>,
		cancellation: vscode.CancellationToken,
	): Thenable<void> {
		return this.saveCustomDocumentAs(document, document.uri, cancellation);
	}

	async saveCustomDocumentAs(
		document: FileDocument<State>,
		destination: vscode.Uri,
		cancellation: vscode.CancellationToken,
	): Promise<void> {
		const out = await this.requestFileSave(document.uri);
		await vscode.workspace.fs.writeFile(destination, out);
	}

	async revertCustomDocument(
		document: FileDocument<State>,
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
		document: FileDocument<State>,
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
	): Promise<FileDocument<State>> {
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

	onMessage(document: FileDocument<State>, msg: ClientMsg<State>): void {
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
