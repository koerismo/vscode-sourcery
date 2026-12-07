export const enum MsgType {
	RequestFileLoad,
	RequestFileSave,
	OnReady,
	OnFileDirty,
	OnFileSave,
	Error,
}

export type ServerMsg<State> = {
	type: MsgType.RequestFileLoad;
	file: Uint8Array;
	state?: State;
} | {
	type: MsgType.RequestFileSave;
	id: string | undefined;
}

export type ClientMsg<State> = {
	type: MsgType.OnReady;
} | {
	type: MsgType.OnFileSave;
	file: Uint8Array;
	state: State;
	id: string | undefined;
} | {
	type: MsgType.OnFileDirty;
} | {
	type: MsgType.Error;
	error: string;
};
