import * as esbuild from 'esbuild';
import esbuildSvelte from 'esbuild-svelte';
import { sveltePreprocess } from 'svelte-preprocess';
import { argv } from 'node:process';

const isProd = argv.includes('--prod');
const isMinify = true;

const context_ext = await esbuild.context({
	logLevel: 'info',
	sourceRoot: './src/',
	outdir: './dist/',
	external: ['vscode', 'node:*', 'os', 'path', 'fs'],
	resolveExtensions: ['.js', '.ts'],
	sourcemap: 'linked',
	platform: 'node',
	sourcesContent: !isProd,
	bundle: true,
	minify: isMinify,
	format: 'cjs',
	entryPoints: {
		'extension': 'src/extension.ts',
	},
	loader: {
		'.html': 'text',
		'.node': 'file'
	}
});

const context_webview = await esbuild.context({
	logLevel: 'info',
	sourceRoot: './src/webview/',
	outdir: './dist/public/',
	external: ['vscode'],
	resolveExtensions: ['.js', '.ts'],
	sourcemap: 'external',
	sourcesContent: !isProd,
	splitting: true,
	bundle: true,
	minify: isMinify,
	format: 'esm',
	entryPoints: {
		'detail-editor': 'src/editors/client/detail-editor/index.ts',
		'mdl-editor': 'src/editors/client/mdl-editor/index.ts',
		'soundscape-editor': 'src/editors/client/soundscape-editor/index.ts',
		'vmt-browser': 'src/editors/client/vmt-browser/index.ts',
		'vtf-editor': 'src/editors/client/vtf-editor/index.ts',
	},
	loader: {
		'.html': 'text',
		'.ttf': 'file',
	},
	plugins: [
		esbuildSvelte({
			preprocess: sveltePreprocess(),
		}),
	]
});

async function printResults(result: esbuild.BuildResult): Promise<void> {
	const out = [
		...await esbuild.formatMessages(result.errors, { kind: 'error' }),
		...await esbuild.formatMessages(result.warnings, { kind: 'warning' })
	];
	console.log(out.join('\n'));
}

if (process.argv.includes('--watch')) {
	context_ext.watch();
	context_webview.watch();
} else {
	console.log('———————————————— Building extension... ————————————————');
	const results_ext = await context_ext.rebuild();
	await printResults(results_ext);
	console.log('————————————————  Building webview...  ————————————————');
	const results_web = await context_webview.rebuild();
	await printResults(results_web);
	console.log('Done! :3');
	
	await context_ext.dispose();
	await context_webview.dispose();
}
