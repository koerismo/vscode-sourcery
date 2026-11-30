export interface EditorMeta {
	/** The authorization header to access the game filesystem server. */
	authorization: string;
	/** The port to access the game filesystem server. */
	port: string;
	/** The root path for this extension's assets. */
	root: string;
}
