import { Uniform, ShaderMaterial, DataArrayTexture, type ShaderMaterialParameters, type Texture } from 'three';
import type { ParamsToUniforms } from './shader_material';

const vertexShader = /* glsl */`
varying vec2 vUv;

void main()	{
	vUv = uv;
	vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
	gl_Position = projectionMatrix * mvPosition;
}
`;

const fragmentShader = /* glsl */`
uniform sampler2DArray map;
in vec2 vUv;
uniform int frame;

void main() {
	vec4 color = texture( map, vec3(vUv, frame) );
	gl_FragColor = color;
}
`;

export class MeshBasicArrayMaterial extends ShaderMaterial {
	static globalFrameUniform = new Uniform<number>(0);
	readonly useGlobalFrame: boolean = false;


	declare uniforms: ParamsToUniforms<{
		frame: number;
		map: Texture | null;
	}>

	static setGlobalFrame(frame: number) {
		this.globalFrameUniform.value = frame;
	}

	constructor(parameters: ShaderMaterialParameters & Partial<{ map: Texture, useGlobalFrame: boolean }> = {}) {
		super({
			uniforms: {
				frame: { value: 0 },
				map: { value: parameters.map ?? new DataArrayTexture() },
			},

			// Avoid a weird warning by putting this after uniforms.
			// super() calls setValues internally, which tries to access
			// this.map, which returns undefined since the uniforms haven't been set yet.
			...parameters,

			vertexShader,
			fragmentShader,
		});

		this.useGlobalFrame = parameters.useGlobalFrame ?? false;

		if (this.useGlobalFrame) {
			this.uniforms.frame = MeshBasicArrayMaterial.globalFrameUniform;
		}

		this.uniformsNeedUpdate = true;
		this.needsUpdate = true;
	}

	get map(): Texture | null {
		return this.uniforms.map?.value;
	}

	set map(v: Texture | null) {
		this.uniforms.map.value = v;
	}

	get frame(): number {
		return this.uniforms.frame.value;
	}
	
	set frame(v: number) {
		this.uniforms.frame.value = v;
	}
}
