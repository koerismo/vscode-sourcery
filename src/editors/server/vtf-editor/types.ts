import * as T from '../shared/file_server_types.js';

export interface EditorState {
	[key: string]: any;
	test: number;
}

export type ServerMsg = T.ServerMsg<EditorState>;
export type ClientMsg = T.ClientMsg<EditorState>;
