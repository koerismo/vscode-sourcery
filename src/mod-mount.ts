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
	const dir = await modFilesystem.gfs.readDirectory(path, qualifier);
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
export class ModFilesystemProvider implements vscode.FileSystemProvider {
	vfs!: ReadableFileSystem;
	gfs!: GameSystem;
	status: vscode.StatusBarItem;

	static register() {
		const editor = new this();
		const reg = vscode.workspace.registerFileSystemProvider('mod', editor, { isReadonly: true, isCaseSensitive: false });
		modFilesystem = editor;

		return new Disposable(() => {
			reg.dispose();
			editor.dispose();
		});
	}

	isReady() {
		return !!(this.gfs?.state);
	}

	setStatus(status: Status) {
		const setupAttempted = status & Status.SetupFlag;
		const hasWarning = status & Status.WarningFlag;

		const title = this.gfs?.name ?? '';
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

	constructor() {
		this.status = vscode.window.createStatusBarItem('sourcery.game.status', vscode.StatusBarAlignment.Right, 0);
		this.status.command = 'sourcery.game.configure';

		const workspace_uri = getWorkspaceUri();
		if (!workspace_uri) {
			this.setStatus(Status.NoSetupIdle);
			return;
		}

		const custom_root = vscode.workspace.getConfiguration('sourcery.game').get<string>('modPath');
		const root_uri: Uri = custom_root
			? vscode.Uri.joinPath(workspace_uri, custom_root)
			: workspace_uri;

		(async () => {
			try {
				// Check if gameinfo exists. vscode's api throws if it doesn't find it, so we skip the whole init.
				await vscode.workspace.fs.stat(vscode.Uri.joinPath(root_uri, 'gameinfo.txt'));
				outConsole.log(`Using gameinfo at '${root_uri.fsPath}'`);
			} catch {
				outConsole.log(`No gameinfo found within '${root_uri.fsPath}'`);
				this.setStatus(Status.NoSetupWarning);
				return;
			}

			this.vfs = new NodeSystem();
			const steam_cache = findSteamCache(this.vfs);
			this.gfs = new GameSystem(this.vfs, root_uri.fsPath.replaceAll('\\', '/'), steam_cache);

			try {
				await this.gfs.validate();
				vscode.window.showInformationMessage(`${this.gfs.name} initialized!`);
				this.setStatus(Status.SetupOk);
			} catch (e) {
				outConsole.error(e);
				vscode.window.showErrorMessage(`Failed to initialize game.`);
				this.setStatus(Status.SetupWarning);
			}

		})();
	}

	dispose() {
		this.status.dispose();
	}

	private _onDidChangeFile = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
	get onDidChangeFile(): vscode.Event<vscode.FileChangeEvent[]> {
		return this._onDidChangeFile.event;
	}

	watch(uri: Uri, options: { readonly recursive: boolean; readonly excludes: readonly string[]; }): Disposable {
		throw Error('Method not implemented.');
	}

	async stat(uri: Uri): Promise<FileStat> {
		return await this.gfs.stat(uri.path);
	}

	async readDirectory(uri: Uri): Promise<[string, FileType][]> {
		return await this.gfs.readDirectory(uri.path);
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

	createDirectory(uri: Uri): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions(uri);
	}

	async readFile(uri: Uri): Promise<Uint8Array> {
		return await this.gfs.readFile(uri.path);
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

	writeFile(uri: Uri, content: Uint8Array, options: { readonly create: boolean; readonly overwrite: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions(uri);
	}

	delete(uri: Uri, options: { readonly recursive: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions(uri);
	}

	rename(oldUri: Uri, newUri: Uri, options: { readonly overwrite: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions();
	}

	copy?(source: Uri, destination: Uri, options: { readonly overwrite: boolean; }): void | Thenable<void> {
		throw vscode.FileSystemError.NoPermissions();
	}
}
