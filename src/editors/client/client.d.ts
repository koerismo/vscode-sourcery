import type { EditorMeta } from '../server/shared/meta.js';

declare global {
	function acquireVsCodeApi(): {
		postMessage<T = any>(message: T): void;
	};

	interface Window {
		editorMeta: EditorMeta;
	}
}

declare module '*.module.css' {
	const v: Record<string, string>;
	export default v;
}

declare module '*.css' {
	const v: string;
	export default v;
}

