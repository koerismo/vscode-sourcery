import { MatBrowserClient } from './browser.js';

console.log('Starting up Vmt browser webview...');

const client = new MatBrowserClient(document.body);
client.animate();
