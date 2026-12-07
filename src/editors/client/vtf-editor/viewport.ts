import * as Three from 'three';

import { collectionToTextures, disposeTextures, type Collected, type ViewportSliceMaterial } from '@client/shared/viewport/texture_loader.js';
import { MeshBasicArrayMaterial } from '@client/shared/viewport/shaders/array';
import { MeshBasicSingleMaterial } from '@client/shared/viewport/shaders/basic.js';
import type { Vtf } from 'vtf-js';


const kPlane = new Three.PlaneGeometry(2, 2);


export class VtfViewport {
	canvas: HTMLCanvasElement;
	renderer = new Three.WebGLRenderer();
	camera = new Three.OrthographicCamera();
	plane = new Three.Mesh<Three.PlaneGeometry, ViewportSliceMaterial>(kPlane);
	scene = new Three.Scene();

	material?: ViewportSliceMaterial;
	texture?: Collected;

	// resizeObserver: ResizeObserver;

	#disposed = false;
	needsUpdate = false;

	constructor(canvas: HTMLCanvasElement) {
		this.canvas = canvas;
		this.renderer = new Three.WebGLRenderer({ canvas, powerPreference: 'low-power', depth: false });
		
		// this.resizeObserver = new ResizeObserver(() => { this.#onResized(); });
		// this.resizeObserver.observe(canvas);

		this.camera.position.z = 64;
		this.camera.near = 1;

		this.plane.scale.y = -1;
		this.scene.add(this.plane);

		this.needsUpdate = true;
		this.animate();
	}

	// #onResized() {
	// 	this.needsUpdate = true;
	// }

	dispose() {
		this.#disposed = true;
		this.unload();
		// this.resizeObserver.disconnect();
	}

	setPosition(mip: number, face: number, slice: number) {
		if (!this.material) throw Error('whoops (mat)');
		if (!this.texture) throw Error('whoops (tex)');
		this.material.map = this.texture.faces[face].mips[mip].slices[slice];
		this.needsUpdate = true;
	}

	setFrame(frame: number) {
		if (!this.material) throw Error('material not loaded! Cannot set frame!');
		this.material.frame = frame;
		this.needsUpdate = true;
	}

	load(vtf: Vtf) {
		console.log('Loading textures...');
		this.texture = collectionToTextures(vtf.body, vtf.format, vtf.flags);

		const [width, height] = vtf.body.getSize();
		this.renderer.setSize(width, height, false);

		const mat = (vtf.body.getFrameCount() !== 1)
			? new MeshBasicArrayMaterial()
			: new MeshBasicSingleMaterial();
		
		this.material = mat;
		this.plane.material = mat;
	}

	unload() {
		console.log('Unloading textures...');
		if (this.material)
			this.material.dispose();
		if (this.texture)
			disposeTextures(this.texture!);
	}

	animate() {
		if (this.#disposed)
			return;

		if (this.needsUpdate) {
			this.needsUpdate = false;
		}
		
		this.renderer.render(this.scene, this.camera);
		requestAnimationFrame(() => { this.animate(); });
	}
}
