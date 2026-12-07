/// <reference path="../server/shared/meta.d.ts" />

declare function acquireVsCodeApi(): {
	postMessage<T = any>(message: T): void;
};

declare interface Window {
	editorMeta: EditorMeta;
}

type CSSModuleClasses = { readonly [key: string]: string }

declare module '*.module.css' {
  const classes: CSSModuleClasses
  export default classes
}

declare module '*.css' {
	const v: string;
	export default v;
}
