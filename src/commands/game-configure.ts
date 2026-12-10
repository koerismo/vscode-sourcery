import { getWorkspaceUri } from '@root/mod-mount';
import { relative } from 'node:path';
import * as vscode from 'vscode';

export async function configureGame() {
	const workspace_uri = getWorkspaceUri();
	if (!workspace_uri) return;

	const folder_uris = await vscode.window.showOpenDialog({
		canSelectFiles: false,
		canSelectFolders: true,
		defaultUri: workspace_uri,
	});

	if (folder_uris?.length !== 1) return;

	try {
		await vscode.workspace.fs.stat(
			vscode.Uri.joinPath(folder_uris[0], 'gameinfo.txt'),
		);
	} catch {
		const option_retry = await vscode.window.showErrorMessage(
			"Folder doesn't have a gameinfo.txt.",
			'Retry',
			'Cancel',
		);

		if (option_retry === 'Retry')
			vscode.commands.executeCommand('sourcery.game.configure');

		return;
	}

	const path = relative(workspace_uri.path, folder_uris[0].path);
	const config = vscode.workspace.getConfiguration('sourcery');
	await config.update('game.modPath', path);

	const option_reload = await vscode.window.showInformationMessage(
		'Configuration updated!',
		'Reload',
	);

	if (option_reload === 'Reload')
		vscode.commands.executeCommand('workbench.action.reloadWindow');
}
