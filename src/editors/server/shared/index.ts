import * as vscode from 'vscode';

import { outConsole } from '@root/extension.js';
// import { HOST_PORT, HOST_AUTH } from '@root/mod-server.js';
// import type { EditorMeta } from './meta.js';
// import HtmlShell from './shell.html';

import { setupShell } from './shell.js';

export function hashUriPath(uri: vscode.Uri): string {
	return uri.scheme + '\x01' + uri.authority + '\x01' + uri.path;
}

export interface BaseSessionContext {
	webviewPanel: vscode.WebviewPanel;
}

export interface BaseCustomDocument extends vscode.CustomDocument {
	decode?(data: Uint8Array): Thenable<void>;
	encode?(cancelToken: vscode.CancellationToken): Thenable<Uint8Array>;
}

type CommonNotImplemented = 
	'onMessage' |
	'openCustomDocument' |
	'saveCustomDocument' |
	'saveCustomDocumentAs' |
	'backupCustomDocument' |
	'revertCustomDocument';

export interface OnMessageEvent<D extends vscode.CustomDocument, T> {
	document: D;
	message: T;
}

type ValueOf<T> = T[keyof T];

export class CommonEditorProvider<
	EditorDocument extends BaseCustomDocument = BaseCustomDocument,
	SessionContext extends BaseSessionContext = BaseSessionContext,
	ServerMsg = {},
	ClientMsg = {},
>
	implements Omit<vscode.CustomEditorProvider<EditorDocument>, CommonNotImplemented>
{
	public static currentProvider: CommonEditorProvider;

	static register(
		context: vscode.ExtensionContext,
		viewTypeId: string,
		options?: vscode.WebviewPanelOptions,
	) {
		if (this.currentProvider)
			outConsole.warn(
				`Registering ${this.name} (${viewTypeId}) panel twice! Tag a programmer!`,
			);

		this.currentProvider = new this(context);

		const commandDisposable = vscode.window.registerCustomEditorProvider(
			viewTypeId,
			this.currentProvider as unknown as vscode.CustomEditorProvider,
			{
				supportsMultipleEditorsPerDocument: false,
				webviewOptions: options,
			},
		);

		return new vscode.Disposable(() => {
			this.currentProvider.dispose();
			commandDisposable.dispose();
		});
	}

	protected readonly context: vscode.ExtensionContext;
	protected sessions: Record<string, SessionContext> = {};

	readonly _onDidChangeCustomDocumentEmitter = new vscode.EventEmitter<
		| vscode.CustomDocumentEditEvent<EditorDocument>
		| vscode.CustomDocumentContentChangeEvent<EditorDocument>
	>();

	get onDidChangeCustomDocument() {
		return this._onDidChangeCustomDocumentEmitter.event;
	}

	readonly _onDidGetMessageEmitter = new vscode.EventEmitter<OnMessageEvent<EditorDocument, ClientMsg>>();
	get onDidGetMessage() { return this._onDidGetMessageEmitter.event }

	constructor(context: vscode.ExtensionContext) {
		this.context = context;
	}

	dispose() {
		this._onDidChangeCustomDocumentEmitter.dispose();
		this._onDidGetMessageEmitter.dispose();
		for (const k in this.sessions)
			this.sessions[k].webviewPanel.dispose();
	}

	getSession(uri: vscode.Uri): SessionContext | undefined {
		const sid = hashUriPath(uri);
		if (sid in this.sessions) return this.sessions[sid];
	}

	initSession(uri: vscode.Uri, webviewPanel: vscode.WebviewPanel) {
		console.log('session init:', hashUriPath(uri));
		this.sessions[hashUriPath(uri)] = { webviewPanel } as SessionContext;
	}

	clearSession(uri: vscode.Uri) {
		console.log('session deinit:', hashUriPath(uri));
		const sid = hashUriPath(uri);
		if (!(sid in this.sessions)) throw `Attempted to clear nonexistent session ${uri.toString(true)}`;
		delete this.sessions[sid];
	}

	sendMessage(uri: vscode.Uri, msg: ServerMsg) {
		const session = this.getSession(uri);
		if (!session) throw `Attempted to send message to nonexistent session ${uri.toString(true)}`;
		return session.webviewPanel.webview.postMessage(msg);
	}

	awaitMessage<T>(filterUri: vscode.Uri, filterParams: T, timeout=200): Promise<OnMessageEvent<EditorDocument, ClientMsg & T>> {
		return new Promise((resolve, reject) => {
			let listener: vscode.Disposable;

			const timeoutEvent = setTimeout(() => {
				listener.dispose();
				reject('awaitMessage expired without response');
			}, timeout);

			listener = this.onDidGetMessage((event) => {
				if (hashUriPath(filterUri) !== hashUriPath(event.document.uri)) return;
				for (const key in filterParams) {
					const k = event.message[key as unknown as keyof ClientMsg];
					const v = filterParams[key] as unknown as ValueOf<ClientMsg>;
					if (k !== v) return;
				}

				if (typeof timeoutEvent === 'object' && 'close' in timeoutEvent) timeoutEvent.close();
				clearTimeout(timeoutEvent);

				listener.dispose();
				resolve(event as any);
			});
		});
	}

	onMessage(document: EditorDocument, msg: ClientMsg) {
		throw 'onMessage not implemented!';
	}

	getHtml(): string {
		throw 'getHtml not implemented!';
	}

	getBundleName(): string {
		throw 'getBundleName not implemented!';
	}

	async resolveCustomEditor(
		document: EditorDocument,
		webviewPanel: vscode.WebviewPanel,
		token: vscode.CancellationToken,
	): Promise<void> {
		this.initSession(document.uri, webviewPanel);
		
		webviewPanel.onDidDispose(() => {
			this.clearSession(document.uri);
		});

		webviewPanel.webview.onDidReceiveMessage(message => {
			this._onDidGetMessageEmitter.fire({ document, message })
			this.onMessage(document, message);
		});

		setupShell(this.context, webviewPanel, { bundleName: this.getBundleName(), html: this.getHtml() })
	}
}
