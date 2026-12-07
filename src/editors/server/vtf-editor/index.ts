import * as vscode from 'vscode';
import * as Path from 'node:path';
import Vtf from 'vtf-js';

import { type EditorState } from './types.js';
import { FileEditorProvider } from '../shared/file_server.js';

export class VtfEditorProvider extends FileEditorProvider<EditorState> {
	static register(context: vscode.ExtensionContext): vscode.Disposable {
		return super.register(context, 'sourcery.vtf');
	}

	getHtml() {
		return '';
	}

	getBundleName() {
		return 'vtf-editor';
	}
}
