// The name of this file isn't special, it's imported globally
// because it's in the same directory as the tsconfig.json.

declare module '*.html' {
	const m: string;
	export default m;
}
