import * as vscode from 'vscode';
import { VpkSystem } from 'sfs-js';
import { VSCodeSystem } from 'sfs-js/vsc';
import { modFilesystem } from './mod-mount.js';
import { outConsole } from './extension.js';

export let vpkFileSystem!: VpkFileSystemProvider;

const vfs = new VSCodeSystem();

export class VpkFileSystemProvider implements vscode.FileSystemProvider {
	cache: Record<string, VpkSystem> = {};
	
	static register() {
		console.log('INITIALIZING VPK PROVIDER...');
		const editor = new this();
		vpkFileSystem = editor;
		return vscode.workspace.registerFileSystemProvider('vpk', editor, { isReadonly: true, isCaseSensitive: false });
	}

	async initVpk(vpk_path: string): Promise<void> {
		if (modFilesystem.isReady()) {
			for (const [, provider] of modFilesystem.gfs.providers) {
				if (provider.kind !== 'vpk' || provider.path !== vpk_path) continue;
				try {
					await provider.validate();
					outConsole.log('Vpk already loaded by active mod. Reusing!');
					this.cache[vpk_path] = provider;
					return;
				} catch {
					outConsole.log('Could not validate cached vpk! Re-initializing...');
					break;
				}
			}
		}

		outConsole.log('Reading new vpk: ', vpk_path);
		const newVpk = this.cache[vpk_path] = new VpkSystem(vfs, vpk_path);
	
		try {
			await newVpk.validate(true);
		} catch (e) {
			outConsole.error('VpkFileSystem failed:', e);
			outConsole.log('Failed to (re)validate vpk!');
		}

		outConsole.log('VPK STATE:', vpk_path, newVpk.state);
	}

	// Copied from
	// https://github.com/gitkraken/vscode-gitlens/blob/dd1280a6408abd58ea045a838921359964d5ae81/src/git/fsProvider.ts#L38C2-L41C3
	private _onDidChangeFile = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
	get onDidChangeFile(): vscode.Event<vscode.FileChangeEvent[]> {
		return this._onDidChangeFile.event;
	}

	splitPath(uri: vscode.Uri): [string, string] {
		const idx = uri.path.indexOf('.vpk/') + 4;
		if (idx === 3) return [uri.path, ''];
		const vpk_path = uri.path.slice(0, idx);
		const item_path = uri.path.slice(idx);
		return [vpk_path, item_path];
	}

	async getVpk(vpk_path:string) {
		if (!(vpk_path in this.cache)) await this.initVpk(vpk_path);
		return this.cache[vpk_path];
	}

	async stat(uri: vscode.Uri): Promise<vscode.FileStat> {
		const [vpk_path, path] = this.splitPath(uri);
		const vpk = await this.getVpk(vpk_path);
		return await vpk.stat(path);
	}

	async readDirectory(uri: vscode.Uri): Promise<[string, vscode.FileType][]> {
		const [vpk_path, path] = this.splitPath(uri);
		const vpk = await this.getVpk(vpk_path);
		return await vpk.readDirectory(path);
	}

	async readFile(uri: vscode.Uri): Promise<Uint8Array> {
		const [vpk_path, path] = this.splitPath(uri);
		const vpk = await this.getVpk(vpk_path);
		return await vpk.readFile(path);
	}

	watch(uri: vscode.Uri, options: { readonly recursive: boolean; readonly excludes: readonly string[]; }): vscode.Disposable {
		throw new Error('Method not implemented.');
	}

	createDirectory(uri: vscode.Uri): void | Thenable<void> {
		throw new Error('Method not implemented.');
	}

	writeFile(uri: vscode.Uri, content: Uint8Array, options: { readonly create: boolean; readonly overwrite: boolean; }): void | Thenable<void> {
		throw new Error('Method not implemented.');
	}

	delete(uri: vscode.Uri, options: { readonly recursive: boolean; }): void | Thenable<void> {
		throw new Error('Method not implemented.');
	}

	rename(oldUri: vscode.Uri, newUri: vscode.Uri, options: { readonly overwrite: boolean; }): void | Thenable<void> {
		throw new Error('Method not implemented.');
	}

	copy?(source: vscode.Uri, destination: vscode.Uri, options: { readonly overwrite: boolean; }): void | Thenable<void> {
		throw new Error('Method not implemented.');
	}
}
