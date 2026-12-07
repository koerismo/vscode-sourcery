import {
	MsgType,
	type ServerMsg,
	type ClientMsg,
} from '@server/shared/file_server_types.js';

const vscode = acquireVsCodeApi();

export abstract class FileEditorClient<State> {
	constructor() {
		window.addEventListener('message', (ev) => this.onMessage(ev.data));
		this.sendMessage({ type: MsgType.OnReady });
	}

	abstract saveFile(): Uint8Array | Promise<Uint8Array>;
	abstract loadFile(file: Uint8Array): void | Promise<void>;

	abstract saveState(): State | Promise<State>;
	abstract loadState(state: State | undefined): void | Promise<void>;

	async onMessage(message: ServerMsg<State>) {
		switch (message.type) {
			case MsgType.RequestFileSave:
				try {
					return this.sendMessage({
						type: MsgType.OnFileSave,
						file: await this.saveFile(),
						state: await this.saveState(),
						id: message.id,
					});
				} catch (error) {
					return this.sendMessage({
						type: MsgType.Error,
						error: String(error),
					});
				}

			case MsgType.RequestFileLoad:
				await this.loadFile(message.file);
				await this.loadState(message.state);
				break;

			default:
				throw 'whoops';
		}
	}

	markDirty() {
		this.sendMessage({ type: MsgType.OnFileDirty });
	}

	sendMessage(message: ClientMsg<State>) {
		vscode.postMessage(message);
	}
}
