import * as vscode from 'vscode';

import { Vtf, VImageData } from 'vtf-js';
import { linearToSrgb } from 'vtf-js/dist/core/utils.js';
import { join } from 'path/posix';

import { getThumbMip } from 'vtf-js/dist/core/utils.js';
import { setupShell } from '../shared/shell.js';
import { type ClientMsg, type ServerMsg, MsgType } from './types';
import { modFilesystem } from '@root/mod-mount.js';

const VIEW_TYPE = 'sourcery.vmt.browser';
const VIEW_TITLE = 'Material Browser';
const BUNDLE_NAME = 'vmt-browser';

export class VmtBrowserView implements vscode.Disposable {
	protected static fileCache?: string[];
	protected static tintCache?: Uint8Array;

	protected static views: VmtBrowserView[];
	protected static context: vscode.ExtensionContext;

	protected context: vscode.ExtensionContext;
	protected panel: vscode.WebviewPanel;
	protected disposables: vscode.Disposable[] = [];

	public static show() {
		if (this.views.length) {
			this.views.at(-1)!.panel.reveal();
		} else {
			this.views[0] = new VmtBrowserView();
		}
	}

	public static register(context: vscode.ExtensionContext): vscode.Disposable {
		this.context = context;
		return this;
	}

	static dispose() {
		if (!this.views.length) return;
		for (const v of this.views)
			v.dispose();
	}

	private static _onIndexCompleted = new vscode.EventEmitter<string[]>();
	private static get onIndexCompleted() { return this._onIndexCompleted.event }

	static async indexFiles(): Promise<string[]> {
		if (!modFilesystem.isReady()) {
			console.error('Attempted to index materials without ready filesystem!');
			return [];
		}

		console.time('fetch-material-list');

		let dirCount = 1;
		const out: string[] = [];

		const walk = async (path: string) => {
			if (path === '/materials/models') return;

			const dir = await modFilesystem.gfs.readDirectory(path);
			if (!dir) {
				console.log('Attempted to traverse to bad dir:', dir);
				return;
			}

			for (const [fname, ftype] of dir) {
				if (fname.startsWith('.')) {
					continue;
				}
				if (ftype === vscode.FileType.Directory) {
					await walk(path + '/' + fname);
					dirCount ++;
					continue;
				}
				if (ftype === vscode.FileType.File && fname.endsWith('.vmt')) {
					// currentFileList.push(fname);
					out.push(path + '/' + fname);
				}
			}
		};

		await walk('/materials');
		console.log('Found', out.length, 'materials with', dirCount, 'directories searched!');
		console.timeEnd('fetch-material-list');

		this.fileCache = out;
		this.tintCache = new Uint8Array(out.length * 3);
		this._onIndexCompleted.fire();
		return out;
	}

	constructor() {
		this.panel = vscode.window.createWebviewPanel(VIEW_TYPE, VIEW_TITLE, vscode.ViewColumn.Beside);
		this.context = VmtBrowserView.context;

		setupShell(this.context, this.panel, {
			html: '',
			bundleName: BUNDLE_NAME,
		});

		this.disposables.push(
			this.panel.onDidDispose(this.dispose.bind(this)),
			this.panel.webview.onDidReceiveMessage(this.onMessage.bind(this)),
			VmtBrowserView.onIndexCompleted(this.onIndexCompleted.bind(this))
		);
	}

	dispose() {
		for (const d of this.disposables)
			d.dispose();

		this.panel.dispose();

		const idx = VmtBrowserView.views.indexOf(this);
		if (idx !== -1) VmtBrowserView.views.splice(idx, 1);
	}

	/** Either requests a file reindex, or fakes a reindex with cached data. */
	requestFileIndex(useCache: boolean) {
		if (useCache && VmtBrowserView.fileCache) {
			this.onIndexCompleted(VmtBrowserView.fileCache);
		} else {
			VmtBrowserView.indexFiles();
		}
	}

	/** Fired by requestFileIndex - tells the client that new files are available. */
	onIndexCompleted(items: string[]) {
		this.sendMessage({
			type: MsgType.FilesIndexed,
			items,
		})
	}

	onMessage(msg: ClientMsg) {
		switch (msg.type) {
			case MsgType.OnReady:
				this.requestFileIndex(true);
				return;

			case MsgType.ReindexFiles:
				this.requestFileIndex(false);
				return;
			
			// case MsgType.LoadFiles:
			// 	this.loadFiles(msg.items);
		}
	}

	sendMessage(msg: ServerMsg) {

	}
}
