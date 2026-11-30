import Vtf from 'vtf-js';
import { type ServerMsg, type ClientMsg, MsgType, type EditorState } from '../../server/vtf-editor/types.js';

const vscode = acquireVsCodeApi();

export class VtfEditorClient {
	/** The current file being edited. */
	file = $state.raw<Vtf | undefined>();

	/** Used to serialize editor state for recovery. Saved/loaded alongside the active file when applicable. */
	editorState: EditorState = $state.raw({ counter: 0 });

	/** Determined on file load. */
	errorState = $state.raw<string | undefined>();

	constructor() {
		window.addEventListener('message', ev => this.onMessage(ev.data));
		this.sendMessage({ type: MsgType.OnReady });
	}

	async onMessage(message: ServerMsg) {
		switch(message.type) {
			case MsgType.RequestFileSave: {
				if (this.file) {
					return this.sendMessage({
						type: MsgType.OnFileSave,
						file: new Uint8Array(await this.file.encode()),
						state: $state.snapshot(this.editorState),
						id: message.id,
					});
				} else {
					return this.sendMessage({
						type: MsgType.Error,
						error: 'No active file!',
					});
				}
			}

			case MsgType.RequestFileLoad: {
				this.file = await Vtf.decode(message.file.buffer);
				break;
			}

			default:
				throw 'whoops';
		}
	}

	markDirty() {
		this.sendMessage({ type: MsgType.OnFileDirty });
	}

	sendMessage(message: ClientMsg) {
		vscode.postMessage(message);
	}
}

export const client = new VtfEditorClient();
