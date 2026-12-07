// this code is all from my older vtf-info project lol

import * as Three from 'three';
import { VEncodedImageData, VImageData, VFormats, type VCollection, VFlags } from 'vtf-js';
import { getCodec, type VImageEither } from 'vtf-js';
import { ceil4 } from 'vtf-js/utils';

import type { MeshBasicArrayMaterial } from './shaders/array.js';
import type { MeshBasicSingleMaterial } from './shaders/basic.js';

export type ViewportSliceTexture = Three.DataTexture | Three.CompressedTexture | Three.DataArrayTexture | Three.CompressedArrayTexture;
export type ViewportSliceMaterial = MeshBasicArrayMaterial | MeshBasicSingleMaterial;
export type ViewportSliceMesh = Three.Mesh<Three.PlaneGeometry, ViewportSliceMaterial>;


type ThreeVTexMeta = {
	type: Three.TextureDataType;
} & ({
	cpu: false;
	compressed: true;
	format: Three.CompressedPixelFormat;
} | {
	cpu: boolean;
	compressed: false;
	format: Three.PixelFormat;
});


type CollectedDefault = ViewportSliceTexture;

export interface CollectedMip<T = CollectedDefault> {
	slices: T[];
}

export interface CollectedFace<T = CollectedDefault> {
	mips: CollectedMip<T>[];
}

export interface Collected<T = CollectedDefault> {
	faces: CollectedFace<T>[];
}

/** Gets GL metadata for loading image data onto the GPU. */
function getTexMeta(vformat: VFormats): ThreeVTexMeta {
	let compressed = false;
	let cpu = false;

	const Meta = (
		format: Three.PixelFormat | Three.CompressedPixelFormat,
		type: Three.TextureDataType = Three.UnsignedByteType
	) => {
		return { type, format, compressed, cpu } as ThreeVTexMeta;
	}

	// Try all uncompressed formats...

	switch (vformat) {
		case VFormats.RGBA8888:
			return Meta(Three.RGBAFormat, Three.UnsignedByteType);
		case VFormats.RGBA16161616:
			return Meta(Three.RGBAFormat, Three.UnsignedShortType);
		case VFormats.RGBA16161616F:
			return Meta(Three.RGBAFormat, Three.HalfFloatType);
		case VFormats.RGBA32323232F:
			return Meta(Three.RGBAFormat, Three.FloatType);
		case VFormats.R32F:
			return Meta(Three.RedFormat, Three.FloatType);
		case VFormats.R8:
			return Meta(Three.RedFormat, Three.UnsignedByteType);
	}

	// Try all compressed formats...
	compressed = true;

	switch (vformat) {
		case VFormats.DXT1:
			return Meta(Three.RGB_S3TC_DXT1_Format);
		case VFormats.DXT1_ONEBITALPHA:
			return Meta(Three.RGBA_S3TC_DXT1_Format);
		case VFormats.DXT3:
			return Meta(Three.RGBA_S3TC_DXT3_Format);
		case VFormats.DXT5:
			return Meta(Three.RGBA_S3TC_DXT5_Format);
		case VFormats.BC7:
			return Meta(Three.RGBA_BPTC_Format);
		case VFormats.BC6H:
			return Meta(Three.RGB_BPTC_UNSIGNED_Format);
		case VFormats.ATI1N:
			return Meta(Three.RED_RGTC1_Format);
		case VFormats.ATI2N:
			return Meta(Three.RED_GREEN_RGTC2_Format);
	}

	// If we get here, that means that we don't have a
	// gpu codec that matches up, which means we have to
	// fallback to CPU decoding...
	compressed = false;
	cpu = true;

	return Meta(Three.RGBAFormat, Three.UnsignedByteType);
}

/** Combines images vertically. */
function joinImageDatas(frames: VImageEither[]) {
	if (!frames.length) return new Uint8Array(0);
	if (frames.length === 1) return frames[0].data as Uint8Array<ArrayBuffer>;

	const frame0 = frames[0];
	const arr = frame0.isEncoded
		? Uint8Array
		: frame0.getDataConstructor();

	const frameSize = frame0.data.length;
	const out = new arr(frameSize * frames.length);

	for (let i=0; i<frames.length; i++) {
		if (frames[i].data.length !== frameSize)
			throw Error('joinImageDatas: Size mismatch in frames being joined! This should never happen!');

		out.set(frames[i].data, i * frameSize);
	}

	return out as Three.TypedArray;
}


export function applyTexFlags<T extends Three.Texture>(tex: T, flags: number): T {
	tex.minFilter = tex.magFilter =
		flags & VFlags.PointSample ? Three.NearestFilter : Three.LinearFilter;
	tex.wrapT =
		flags & VFlags.ClampT
			? Three.ClampToEdgeWrapping
			: Three.RepeatWrapping;
	tex.wrapS =
		flags & VFlags.ClampS
			? Three.ClampToEdgeWrapping
			: Three.RepeatWrapping;
	tex.colorSpace =
		tex.type === Three.UnsignedByteType
			? Three.SRGBColorSpace
			: Three.LinearSRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
}


/** Converts a series of VImage frames into a single ArrayTexture or Texture. */
function framesToTexture(_frames: VEncodedImageData[], meta: ThreeVTexMeta): ViewportSliceTexture {
	if (!_frames.length) throw Error('framesToTexture expected >0 entries!');
	let frames: VImageEither[] = _frames;

	let width = frames[0].width,
		height = frames[0].height,
		depth = frames.length;

	if (meta.cpu) {
		for (let i = 0; i < frames.length; i++) {
			frames[i] = frames[i].decode();
		}
	}

	// Special case: Cast Float16Array to Uint16Array
	else if (meta.type === Three.HalfFloatType) {
		for (let i = 0; i < frames.length; i++) {
			const frame = frames[i];
			frames[i] = new VImageData(new Uint16Array(frame.data.buffer), frame.width, frame.height);
		}
	}

	const data = joinImageDatas(frames);

	if (meta.compressed) {
		if (meta.cpu) throw Error('whoops!');

		width = ceil4(width);
		height = ceil4(height);
		const mips = [{ data, width, height }];

		if (depth === 1) {
			return new Three.CompressedTexture(
				mips,
				width,
				height,
				meta.format,
				meta.type,
			);
		} else {
			return new Three.CompressedArrayTexture(
				mips,
				width,
				height,
				depth,
				meta.format,
				meta.type,
			);
		}
	}

	const tex =
		depth === 1
			? new Three.DataTexture(data, width, height)
			: new Three.DataArrayTexture(data, width, height, depth);

	tex.format = meta.format;
	tex.type = meta.type;
	return tex;
}

export function disposeTextures(data: Collected) {
	for (const face of data.faces) {
		for (const mip of face.mips) {
			for (const slice of mip.slices) {
				slice.dispose();
			}
		}
	}
}

/** Converts an entire VCollection's contents into Three.js Textures. */
export function collectionToTextures(data: VCollection, format: VFormats, flags: number): Collected {
	const mipCount = data.getMipmapCount();
	const frameCount = data.getFrameCount();
	const faceCount = data.getFaceCount();
	const sliceCount = data.getSliceCount();

	const meta = getTexMeta(format);
	const out: Collected = { faces: new Array(faceCount) };

	const cpu_codec = getCodec(format);

	// REORDERED:
	// Mip -> Frame -> Face -> Slice
	// to
	// Face -> Mip -> Slice (with frames)

	for (let faceIdx = 0; faceIdx < faceCount; faceIdx++) {
		const outFace: CollectedFace = (out.faces[faceIdx] = {
			mips: new Array(mipCount),
		});

		for (let mipIdx = 0; mipIdx < mipCount; mipIdx++) {
			const outMip: CollectedMip = (outFace.mips[mipIdx] = {
				slices: new Array(sliceCount),
			});

			for (let sliceIdx = 0; sliceIdx < sliceCount; sliceIdx++) {

				// Collect frames...
				const frames = new Array<VEncodedImageData>(frameCount);
				for (let frameIdx = 0; frameIdx < frameCount; frameIdx++) {
					let frame = data.getRawImage(mipIdx, frameIdx, faceIdx, sliceIdx, false) as VEncodedImageData | undefined;
					if (!frame) {
						const [fWidth, fHeight] = data.getSize(mipIdx);
						frame = new VEncodedImageData(new Uint8Array(cpu_codec.length(fWidth, fHeight)), fWidth, fHeight, format);
					}
					frames[frameIdx] = frame;
				}

				// Merge into texture...
				const tex = outMip.slices[sliceIdx] = framesToTexture(frames, meta);
				applyTexFlags(tex, flags);
			}
		}
	}

	return out;
}