export const enum MsgType {
	RequestFileLoad,
	RequestFileSave,
	OnReady,
	OnFileDirty,
	OnFileSave,
	Error,
}

export interface HistoryItem {
	type: string;
	meta: any;
}

export interface EditorState {
	[key: string]: any;
}

export type ServerMsg = {
	type: MsgType.RequestFileLoad;
	file: Uint8Array;
	state?: EditorState;
} | {
	type: MsgType.RequestFileSave;
	id: string | undefined;
}

export type ClientMsg = {
	type: MsgType.OnReady;
} | {
	type: MsgType.OnFileSave;
	file: Uint8Array;
	state: EditorState;
	id: string | undefined;
} | {
	type: MsgType.OnFileDirty;
} | {
	type: MsgType.Error;
	error: string;
};
