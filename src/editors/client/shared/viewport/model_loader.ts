// import { MeshPhongMaterial, Mesh, BufferGeometry } from 'three';

// https://github.com/magcius/noclip.website/blob/main/src/SourceEngine/Studio.ts

const MDL_SIGNATURE = 0x49_44_53_54;
const LE = true;
const TD = new TextDecoder();

function readString(buf: Uint8Array, index: number) {
	const end = buf.indexOf(0x0, index);
	if (end === -1) throw Error('Unterminated string!');
	return TD.decode(buf.subarray(index, end));
}

export class BoneDesc {
}

export class ParsedStudioModel {
	name: string;
	checksum: number;

	constructor(
		mdlBytes: Uint8Array,
		vtxBytes: Uint8Array,
		vvdBytes: Uint8Array,
	) {
		const mdlView = new DataView(mdlBytes.buffer);
		const vtxView = new DataView(vtxBytes.buffer);
		const vvdView = new DataView(vvdBytes.buffer);

		if (mdlView.getUint32(0x0, LE) !== MDL_SIGNATURE)
			throw Error('Failed to validate MDL signature!');

		const mdlVersion = mdlView.getUint32(0x4, LE);
		if (![44, 45, 46, 47, 48, 49].includes(mdlVersion))
			throw Error('Unsupported MDL version: ' + mdlVersion);


		this.checksum = mdlView.getUint32(0x8, LE);
		this.name = TD.decode(mdlBytes.subarray(0xc, 0x4c))
		
		const length = mdlView.getUint32(0x4c, LE);

		// mdlView.inc(12); // Eye position
		// mdlView.inc(12); // Illum position
		
		// mdlView.inc(12); // Hull min
		// mdlView.inc(12); // Hull max

		// mdlView.inc(12); // BBox min
		// mdlView.inc(12); // BBox max

		const flags = mdlView.getUint32(0x98, LE);
		const isStatic = flags & 0xff;
		const hasExtraVertexData = flags & 0xff;

		const boneCount = mdlView.getUint32(0x9c, LE);
		const boneOffset = mdlView.getUint32(0xa0, LE);

		for (let i = 0, idx = boneOffset; i < boneCount; i++, idx += 0xd8) {
			const name = readString(mdlBytes, idx + mdlView.getUint32(idx, LE));
			const parent = mdlView.getInt32(idx + 0x4, LE);
			if (parent >= i) throw 'whoops';
		}
	}
}
