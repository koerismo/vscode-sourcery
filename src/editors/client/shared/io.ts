const RE_SLASH = /(\/|\\)+/g;
export function normalizePath(path: string, prepend: string = '', add_ext?: string) {
	path = ('/' + prepend + '/' + path).replaceAll(RE_SLASH, '/');
	if (add_ext && !path.endsWith(add_ext)) path += add_ext;
	return path;
}

export function read(path: string, root?: string, add_ext?: string): Promise<Response> {
	return fetch(`http://127.0.0.1:${window.editorMeta.port}` + normalizePath(path, root, add_ext), {
		method: 'get',
		headers: { Authorization: window.editorMeta.authorization }
	});
}
