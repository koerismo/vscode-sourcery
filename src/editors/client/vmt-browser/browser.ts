import { type ImageDataLike, type ClientMsg, type ServerMsg, MsgType } from '@server/vmt-browser/types.js';
// import { HoverManager } from './hover.js';
import '../shared/index.js';

const vscode = acquireVsCodeApi();

function stringifyColor(c: number): string {
	return '#' + c.toString(16).padStart(6, '0');
}

// function vec3ToInt(r: ArrayLike<number>): number {
// 	const px = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255);
// 	return (px(r[0]) << 16)
// 		| (px(r[1]) << 8)
// 		| (px(r[2]));
// }

export class MatBrowserClient {
	items: string[] = [];

	itemSize: number = 64;
	columnCount: number = 4;
	scrollPosition: number = 0;
	maxScrollPosition: number = 0;

	visibleIdxMin: number = 0;
	visibleIdxMax: number = 0;

	container: HTMLElement;
	innerScroll: HTMLDivElement;
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;

	scrollBias: number = 0.0;
	pageColumns: number[] = [];
	pageLoadStates: Record<number, boolean> = {};

	constructor(container: HTMLElement) {
		this.container = container;

		this.canvas = document.createElement('canvas');
		this.innerScroll = document.createElement('div');
		this.innerScroll.id = 'scroller';
		this.container.replaceChildren(this.canvas, this.innerScroll);
		this.ctx = this.canvas.getContext('2d')!;

		window.addEventListener('message', ev => this.onMessage(ev.data));
		window.addEventListener('resize', () => this.onResize());
		this.container.addEventListener('scroll', () => this.onScroll());
		this.onResize();
	}

	onResize() {
		this.canvas.width = this.container.clientWidth;
		this.canvas.height = this.container.clientHeight;
		this.calcCanvasBounds();
		this.onScroll(false);
		this.render();
	}

	onScroll(doBias=true) {
		if (doBias) {
			const currentBias = this.scrollPosition - this.container.scrollTop;
			this.scrollBias = currentBias * 0.1 + this.scrollBias * 0.9;
		}
		this.scrollPosition = this.container.scrollTop;
	}

	sendMessage(message: ClientMsg) {
		vscode.postMessage(message);
	}

	onMessage(msg: ServerMsg) {
		if (msg.type === MsgType.FilesIndexed) {
			this.items = msg.items;
			this.calcCanvasBounds();
			return;
		}

		if (msg.type === MsgType.FilesLoaded) {
			// const page = this.pageList[msg.page];
			// page.setData(msg.thumbs, msg.tints);
			// this.onPageSetState(msg.page, true);
			return;
		}
	}

	calcCanvasBounds() {
		if (this.itemSize < 1) return;
		this.columnCount = Math.floor(this.canvas.width / this.itemSize);
		this.maxScrollPosition = Math.ceil(this.items.length / this.columnCount) * this.itemSize;
		this.scrollPosition = Math.min(this.scrollPosition, this.maxScrollPosition);
		this.innerScroll.style.height = (this.maxScrollPosition + this.canvas.height * 0.5) + 'px';
		this.calcVisibility();
	}

	calcVisibility() {
		const viewStartIdx = Math.floor(this.scrollPosition / this.itemSize) * this.columnCount;
		const viewRowCount = Math.ceil(this.canvas.height / this.columnCount);
		this.visibleIdxMin = viewStartIdx;
		this.visibleIdxMax = viewStartIdx + viewRowCount * this.columnCount;
	}

	lastDataHandled = 0;

	animate() {
		this.render();
		this.scrollBias *= 0.98;

		const curTime = Date.now();
		if (curTime > this.lastDataHandled + 50) {
			this.lastDataHandled = curTime;
			// this.handleDataLoading();
		}

		// console.log((this.scrollBias).toFixed(3));
		requestAnimationFrame(this.animate.bind(this));
	}

	onPageSetState(idx: number, loaded: boolean) {
		this.pageLoadStates[idx] = loaded;
	}

	render() {
		if (this.itemSize < 1) return;
		this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
		this.ctx.fillStyle = '#fff2';

		this.calcVisibility();
		
		const viewStartIdx = this.visibleIdxMax; // Math.floor(this.scrollPosition / this.itemSize) * this.columnCount;
		const viewOffset = this.scrollPosition % this.itemSize;
		const viewRowCount = Math.ceil(this.canvas.height / this.columnCount);

		let itemIdx = viewStartIdx;

		fullrender: if (true) {
		
		// Render grid!!!
		for (let y=0; y<viewRowCount; y++) {
			const yPos = y * this.itemSize - viewOffset;
			for (let x=0; x<this.columnCount; x++) {

				if (this.thumbs[itemIdx]) {
					const thumb = page.thumbs[itemIdx]!;
					this.ctx.putImageData(
						thumb,
						x * this.itemSize,
						yPos,
						// 0,
						// 0,
						// this.itemSize - 2,
						// this.itemSize - 2,
					);
				} else {
					if (page.tints) {
						this.ctx.fillStyle = stringifyColor(page.tints[itemIdx]);
					} else {
						this.ctx.fillStyle = '#222';
					}
					this.ctx.fillRect(x * this.itemSize, yPos, this.itemSize - 2, this.itemSize - 2);
				}


				itemIdx++;
				if (itemIdx >= this.items.length)
					break fullrender;

			}

		} // Render grid

		} // fullrender
	}
}
