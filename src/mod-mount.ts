import * as vscode from 'vscode';
import { workspace, Uri, FileStat, FileType, Disposable } from 'vscode';
import { GameSystem, ReadableFileSystem, SteamCache } from 'sfs-js';
import { NodeSystem } from 'sfs-js/node';

import { GetStringRegKey } from '@vscode/windows-registry';
import { platform as getPlatform } from 'node:os';
import { join, posix } from 'node:path';
import { outConsole } from './extension.js';
import { splitPath } from './vpk-provider.js';

export async function getPathAutocomplete(path: string, prefix: string, qualifier?: string): Promise<vscode.CompletionItem[]> {
	if (!modFilesystem.isReady()) return [];
	path = posix.normalize(join('/'+prefix, path));
	const dir = await modFilesystem.readDirectory(path);
	if (!dir) return [];

	const out = new Array<vscode.CompletionItem>(dir.length);
	for (let i=0; i<dir.length; i++) {
		const [fileName, fileType] = dir[i];
		out[i] = {
			label: fileName,
			kind: fileType === FileType.Directory ? vscode.CompletionItemKind.Folder : vscode.CompletionItemKind.File
		};
	}
	return out;
}

/** Takes an origin uri and a mod path and finds a feasible fallback. */
export function getModPathFallback(origin: vscode.Uri, modPath: string): vscode.Uri {
	if (origin.scheme === 'vpk') {
		const [vpkPath, ] = splitPath(origin);
		return vscode.Uri.joinPath(
			origin.with({ path: vpkPath }), modPath
		);
	} else {
		let contentIdx: number = -1;
		for (const folder of ['/materials/', '/models/', '/sound/', '/scripts/']) {
			contentIdx = origin.path.indexOf(folder);
			if (contentIdx !== -1) break;
		}

		// We found a content folder!
		if (contentIdx !== -1) {
			const rootPath = origin.path.slice(0, contentIdx);
			return origin.with({ path: rootPath + '/' + modPath });
		}

		// Worst case, we fall back to the workspace folder and then to the local folder.
		const workspaceFolder = vscode.workspace.getWorkspaceFolder(origin);
		return vscode.Uri.joinPath(workspaceFolder?.uri ?? origin, modPath);
	}
}

export function getWorkspaceUri(): Uri | undefined {
	if (!workspace.workspaceFolders?.length) return;
	return workspace.workspaceFolders[0].uri;
}

function findSteamCache(fs: ReadableFileSystem): SteamCache {
	let steam_path: string;
	switch (getPlatform()) {
		case 'win32':
			steam_path = posix.normalize((
				// https://github.com/itselectroz/steam-path/blob/master/src/win32.ts#L6-L11
				GetStringRegKey('HKEY_LOCAL_MACHINE', 'SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath') ??
				GetStringRegKey('HKEY_LOCAL_MACHINE', 'SOFTWARE\\Valve\\Steam', 'InstallPath') ??
				GetStringRegKey('HKEY_CURRENT_USER',  'SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath') ??
				GetStringRegKey('HKEY_CURRENT_USER',  'SOFTWARE\\Valve\\Steam', 'InstallPath') ??
				'C:/Program Files (x86)/Steam'
			).replaceAll('\\', '/')) + '/';
			break;

		case 'darwin':
			steam_path = join(process.env.HOME!, '/Library/Application Support/Steam/');
			break;
		default:
			steam_path = join(process.env.HOME!, '/.steam/steam/');
	}

	outConsole.log('Using Steam path', "'"+steam_path+"'");
	return SteamCache.get(fs, steam_path);
}

function getCapitalizedTitle(title: string): string {
	if (title.match(/^[^a-z]+$/)) {
		title = title
			.split(/([-_ ]+)/g)
			.map((v, i) =>
				v.length && !(i & 1)
					? v[0].toUpperCase() + v.slice(1).toLowerCase()
					: v,
			)
			.join('');
	}
	return title;
}

const enum Status {
	SetupFlag = 0x40,
	WarningFlag = 0x80,

	/** No setup attempted, no reliant features used. */
	NoSetupIdle = 0,
	/** No setup attempted, but reliant features have been used. */
	NoSetupWarning = WarningFlag,

	/** Setup success. */
	SetupOk = SetupFlag,
	/** Setup failed. */
	SetupWarning = SetupFlag | WarningFlag,
}

export let modFilesystem!: ModFilesystemProvider;
export class ModFilesystemProvider implements vscode.FileSystemProvider, vscode.Disposable {
	protected contract: vscode.Disposable;  
	protected status: vscode.StatusBarItem;

	vfs!: ReadableFileSystem;
	gfs!: GameSystem;

	private _onDidChangeFile = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
	get onDidChangeFile(): vscode.Event<vscode.FileChangeEvent[]> {
		return this._onDidChangeFile.event;
	}

	static register() {
		return new this();
	}

	constructor() {
		this.contract = vscode.workspace.registerFileSystemProvider('mod', this, { isReadonly: true, isCaseSensitive: false });
		this.status = vscode.window.createStatusBarItem('sourcery.game.status', vscode.StatusBarAlignment.Right, 0);
		this.status.command = 'sourcery.game.configure';

		const workspace_uri = getWorkspaceUri();
		if (workspace_uri) {
			const custom_root = vscode.workspace
				.getConfiguration('sourcery.game')
				.get<string>('modPath');
			

			this.setup(
				custom_root
					? vscode.Uri.joinPath(workspace_uri, custom_root)
					: workspace_uri,
			);
		} else {
			this.setStatus(Status.NoSetupIdle);
		}
	}

	dispose() {
		this.status.dispose();
		this.contract.dispose();
	}

	protected async setup(root_uri: Uri) {
		try {
			// Check if gameinfo exists. vscode's api throws if it doesn't find it, so we skip the whole init.
			await vscode.workspace.fs.stat(vscode.Uri.joinPath(root_uri, 'gameinfo.txt'));
			outConsole.log(`Using gameinfo at '${root_uri.fsPath}'`);
		} catch {
			outConsole.log(`No gameinfo found within '${root_uri.fsPath}'`);
			this.setStatus(Status.NoSetupWarning);
			return;
		}

		try {
			this.vfs = new NodeSystem();
			const steam_cache = findSteamCache(this.vfs);
			this.gfs = new GameSystem(this.vfs, root_uri.fsPath.replaceAll('\\', '/'), steam_cache);
			await this.gfs.validate();

			vscode.window.showInformationMessage(`${this.getGameTitle()} initialized!`);
			this.setStatus(Status.SetupOk);
		} catch (e) {
			outConsole.error(e);
			vscode.window.showErrorMessage(`Failed to initialize game.`);
			this.setStatus(Status.SetupWarning);
		}
	}

	isReady() {
		return !!(this.gfs?.state);
	}

	getGameTitle(): string | undefined {
		return this.gfs && getCapitalizedTitle(this.gfs.name);
	}

	setStatus(status: Status) {
		const setupAttempted = status & Status.SetupFlag;
		const hasWarning = status & Status.WarningFlag;

		const title = this.getGameTitle() ?? '';
		const icon = setupAttempted && !hasWarning
			? '$(se-logo-check)'
			: '$(se-logo-x)';

		this.status.text = title ? icon + ' ' + title : icon;
		this.status.backgroundColor = hasWarning
			? new vscode.ThemeColor('statusBarItem.warningBackground')
			: undefined;

		switch (status) {
			case Status.NoSetupIdle:
			case Status.NoSetupWarning:
				this.status.tooltip = 'No Game Mounted';
				break;
			case Status.SetupOk:
				this.status.tooltip = 'Game Mounted';
				break;
			case Status.SetupWarning:
				this.status.tooltip = 'Game Failed to Mount';
				break;
		}

		this.status.show();
	}

	watch(uri: Uri, options: { readonly recursive: boolean; readonly excludes: readonly string[]; }): Disposable {
		throw Error('Method not implemented.');
	}

	async findFile(uri: Uri|string, qualifier?: string): Promise<string> {
		if (typeof uri !== 'string') uri = uri.path;
		return this.gfs.getRealPath(uri, qualifier);
	}

	async findFileUri(uri: Uri|string, qualifier?: string): Promise<Uri> {
		if (typeof uri !== 'string') uri = uri.path; 
		const path = await this.gfs.getRealPath(uri.toLowerCase(), qualifier);
		return Uri.from({ path, scheme: path.includes('.vpk') ? 'vpk' : 'file' });
	}

	getVtfVersion(): 3 | 5 | 6 {
		switch (modFilesystem.gfs?.appid) {
			case '440000':	// P2:CE
			case '669270':	// Momentum
			case '601360':	// Revolution
				return 6;
			case '620':		// Portal 2
			case '730':		// CS:GO
				return 5;
			default:
				return 3;
		}
	}

	async stat(uri: Uri|string): Promise<FileStat> {
		if (typeof uri !== 'string') uri = uri.path;
		return await this.gfs.stat(uri);
	}

	async readFile(uri: Uri|string): Promise<Uint8Array> {
		if (typeof uri !== 'string') uri = uri.path; 
		return await this.gfs.readFile(uri);
	}

	async readDirectory(uri: Uri|string): Promise<[string, FileType][]> {
		if (typeof uri !== 'string') uri = uri.path;
		return await this.gfs.readDirectory(uri);
	}

	createDirectory(uri: Uri|string): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions(uri);
	}

	writeFile(uri: Uri|string, content: Uint8Array, options: { readonly create: boolean; readonly overwrite: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions(uri);
	}

	delete(uri: Uri|string, options: { readonly recursive: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions(uri);
	}

	rename(oldUri: Uri|string, newUri: Uri, options: { readonly overwrite: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions();
	}

	copy?(source: Uri|string, destination: Uri, options: { readonly overwrite: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions();
	}
}
