import * as vscode from 'vscode';
import type { EditorMeta } from './meta.js';
import { HOST_PORT, HOST_AUTH } from '@root/mod-server.js';
import HtmlShell from './shell.html';

export function setupShell(context: vscode.ExtensionContext, panel: vscode.WebviewPanel, options: { html: string, bundleName: string }) {
	const view = panel.webview;
	const rootUri = view.asWebviewUri(context.extensionUri);
	const bundleUri = rootUri.with({ path: rootUri.path + '/dist/public/' + options.bundleName });

	const editorMeta: EditorMeta = {
		authorization: HOST_AUTH,
		port: HOST_PORT.toString(),
		root: rootUri.toString(),
	};

	const html = HtmlShell
		.replaceAll('%editor.meta%', `<script>window.editorMeta=${JSON.stringify(editorMeta)}</script>`)
		.replaceAll('%editor.root%', editorMeta.root)
		.replaceAll('%editor.port%', editorMeta.port)
		.replaceAll('%editor.csp%', view.cspSource)
		.replaceAll('%editor.bundle%', bundleUri.toString())
		.replace('%editor.body%', options.html);
	
	view.options = {
		localResourceRoots: [
			vscode.Uri.joinPath(context.extensionUri, 'dist/public'),
			vscode.Uri.joinPath(context.extensionUri, 'public'),
		],
		enableScripts: true,
	};

	view.html = html;
	return view;
}
