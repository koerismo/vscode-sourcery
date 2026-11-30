export interface ImageDataLike {
	width: number;
	height: number;
	data: Uint8Array;
}
export const enum MsgType {
	// Server
	FilesIndexed,
	FilesLoaded,
	LoadProgress,

	// Client
	OnReady,
	ReindexFiles,
	LoadFiles,
	CancelLoadFiles,
}

export interface MaterialMeta {
	/** A list of indices into `message.data.tags` */
	tags: ArrayLike<number> | undefined;
	/** Uncompressed RGBA8888 image data. */
	thumb: ImageDataLike | undefined;
}

export type ServerMsg = {
	type: MsgType.FilesIndexed;
	items: string[];
} | {
	type: MsgType.FilesLoaded;
	id: number;
	data: {
		/** A list of tags referenced across this set of materials. */
		tags: string[];
		/** Reflectivity values, stored contiguously as R, G, B, R, ... */
		tints: Uint8Array;
		meta: MaterialMeta[];
	}
} | {
	type: MsgType.LoadProgress;
	percent: number;
	stats: {
		fileCount: number;
	}
};

export type ClientMsg = {
	type: MsgType.OnReady;
} | {
	type: MsgType.ReindexFiles;
} | {
	type: MsgType.LoadFiles;
	id: number;
	items: ArrayLike<number>;
} | {
	type: MsgType.CancelLoadFiles;
	id: number;
};
