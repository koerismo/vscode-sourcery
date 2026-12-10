import * as vscode from 'vscode';
import { setLogTarget } from 'sfs-js';
import { MountServerManager } from './mod-server.js';

import { VpkFileSystemProvider } from './vpk-provider.js';
import { ModFilesystemProvider } from './mod-mount.js';

import { VtfEditorProvider } from './editors/server/vtf-editor/index.js';
import { VmtBrowserView } from './editors/server/vmt-browser/index.js';

import { VDetailEditorProvider } from './detail/detail-editor.js';
import { VModelEditorProvider } from './mdl/mdl-editor.js';

// Set up node-native compression methods
import './vtf/vtf-setup.js';

// Language defs
import registerKv from './kv/kv-document.js';
import registerVmt from './vmt/vmt-document.js';

// Commands
import { copyFiles } from './commands/copy-utils.js';
import revealOriginal from './commands/reveal-original.js';
import openVpk from './commands/open-vpk.js';
import retargetVtf from './commands/retarget-vtf.js';
import { revealGamePath } from './commands/reveal-file.js';
import { configureGame } from './commands/game-configure.js';
import { renameModel, compileModel } from './commands/model-utils.js';
import { createNewDetail } from './commands/detail-utils.js';
import openVmtBrowser from './commands/open-browser.js';

function formatDT() {
	const d = new Date();
	const s = d.toLocaleString('en-GB');
	return s.replace(', ', ' ').replaceAll('/', '-');
}
export const outChannel = vscode.window.createOutputChannel('Sourcery', 'log');
export const outConsole = {
	log(...args: any[]) {
		outChannel.appendLine([formatDT(), '[info]', ...args].join(' '));
	},
	warn(...args: any[]) {
		outChannel.appendLine([formatDT(), '[warning]', ...args].join(' '));
	},
	error(...args: any[]) {
		outChannel.appendLine([formatDT(), '[error]', ...args].join(' '));
	}
} as const;

// sfs-js errors should be redirected to the console.
setLogTarget(outConsole);

export function activate(context: vscode.ExtensionContext) {
	outConsole.log('Registering Sourcery extension...');

	// Register providers
	context.subscriptions.push(
		VpkFileSystemProvider.register(),
		ModFilesystemProvider.register(),

		// Common server for sharing mod:// resources with webviews
		MountServerManager.register(context),

		// generic KeyValues data
		...registerKv(context),

		// VMT extensions to KeyValues
		...registerVmt(context),

		// Various editors...
		VDetailEditorProvider.register(context),
		VtfEditorProvider.register(context),
		VModelEditorProvider.register(context),
		VmtBrowserView.register(context),
	);

	// Register auto-disposal subscriptions.
	context.subscriptions.push(
		vscode.commands.registerCommand('sourcery.vpk.open', openVpk),
		vscode.commands.registerCommand('sourcery.game.configure', configureGame),
		vscode.commands.registerCommand('sourcery.game.revealFile', revealOriginal),
		vscode.commands.registerCommand('sourcery.game.revealRoot', revealGamePath),
		vscode.commands.registerCommand('sourcery.game.copy', copyFiles),
		vscode.commands.registerCommand('sourcery.mdl.compile', compileModel),
		vscode.commands.registerCommand('sourcery.detail.new', createNewDetail),
		vscode.commands.registerCommand('sourcery.vtf.retarget', retargetVtf),
		vscode.workspace.onDidRenameFiles(renameModel),
		// vscode.commands.registerCommand('sourcery.vmt.preview', openVmtPreview),
		// vscode.commands.registerCommand('sourcery.vtf.configWatch', setupWatchConfig),
		// vscode.commands.registerCommand('sourcery.vtf.watch', startWatch),
		vscode.commands.registerCommand('sourcery.vmt.browse', openVmtBrowser),
	);

	// Init message
	// vscode.window.showInformationMessage('Sourcery initiated!');
}

// This method is called when your extension is deactivated
export function deactivate() {
}
