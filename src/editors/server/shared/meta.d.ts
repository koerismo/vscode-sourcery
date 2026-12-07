declare interface EditorMeta {
	/** The authorization header to access the game filesystem server. */
	authorization: string;
	/** The url to access the game filesystem server. */
	host: string;
	/** The root path for this extension's assets. */
	root: string;
}
