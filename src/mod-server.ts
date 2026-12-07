import { type OutgoingHttpHeaders, Server, createServer } from 'node:http';
import { modFilesystem } from './mod-mount.js';
import { ExtensionContext, Uri } from 'vscode';
import { outConsole } from './extension.js';
import { normalize, extname } from 'node:path/posix';

/** The port which the server will be hosted on. */
export const HOST_PORT = 50001;

/** The hostname which the server will validate against. */
export const HOST_NAME = 'localhost';

/** The resulting server URL. */
export const HOST_URL = HOST_NAME + ':' + HOST_PORT;

/** The auth secret. Must be provided to all web requests! */
export const HOST_AUTH: string = (() => {
	const arr = crypto.getRandomValues(new Uint8Array(32));
	return 'Basic ' + btoa(String.fromCharCode.apply(null, arr as unknown as number[]));
})();

const COMMON_HEADERS: OutgoingHttpHeaders = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization'
};

const VALID_PATH = /^[/a-zA-Z0-9_\-\.\(\)]+$/;
const VALID_EXTS: string[] = [
	'.vmt', '.vtf', '.mdl', '.vtx', '.vvd', '.phy',
] as const;

export class MountServerManager {
	static #server: Server | null = null;
	static #context: ExtensionContext;

	static register(context: ExtensionContext) {
		this.#context = context;
		return this;
	}

	static dispose() {
		if (this.#server) this.#server.close();
	}
	
	static async startup(): Promise<void> {
		if (this.#server) return Promise.resolve();
		outConsole.log('Starting up mod filesystem server...');

		return new Promise(resolve => {
			this.#server = createServer(async (req, res) => {
				if (req.method === 'OPTIONS') {
					res.writeHead(200, 'OK', COMMON_HEADERS);
					res.end();
					return;
				}

				if (
					req.headers.host !== HOST_URL ||
					req.headers.authorization !== HOST_AUTH
				) {
					res.writeHead(401, 'Unauthorized!');
					res.end();
					return;
				}

				if (!modFilesystem.isReady()) {
					res.writeHead(500, 'Server is not ready!');
					res.end();
					return;
				}

				const uri = Uri.file(normalize(req.url!));

				if (!uri.path.match(VALID_PATH)) {
					res.writeHead(403, 'Bad url! (Invalid characters)');
					return;
				}

				if (uri.path.startsWith('../')) {
					res.writeHead(403, 'Bad url! (Invalid backpath)');
					res.end();
					return;
				}

				const fileExt = extname(uri.path);
				if (!fileExt || !VALID_EXTS.includes(fileExt)) {
					res.writeHead(403, 'Bad url! (Filetype must be whitelisted)');
					res.end();
					return;
				}
	
				try {
					const out = await modFilesystem.readFile(uri);
					res.writeHead(200, {
						...COMMON_HEADERS,
						'content-length': out.length
					});
					res.end(out);

				} catch {
					// No results!
					res.writeHead(404, 'File not found!', COMMON_HEADERS);
					res.end();
				}

			}).listen(HOST_PORT, 'localhost', () => {
				outConsole.log('Listening for requests!');
				resolve();
			});
		});
	}
}