<script lang="ts">
	import { client } from './editor.svelte.js';
	import { VtfViewport } from './viewport.js';

	import '@vscode-elements/elements-lite/components/button/button.css';
	import { onMount } from 'svelte';

	let canvas: HTMLCanvasElement;
	let viewport: VtfViewport | undefined;

	onMount(() => {
		if (!canvas) return;
		viewport = new VtfViewport(canvas);

		return () => {
			viewport!.dispose();
			viewport = undefined;
		}
	});

	$effect(() => {
		if (!viewport) return;
		if (client.vtf) {
			viewport.load(client.vtf);
			viewport.setPosition(0, 0, 0);
			viewport.setFrame(0);
		} else {
			viewport.unload();
		}
	})
		
	/* $effect(() => {
		if (!canvas || !ctx) return;

		

		if (!client.vtf) {
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			return;
		}

		const image = client.vtf.body.getImage(0, 0, 0, 0).coerce(Uint8Array);
		const imdata = new ImageData(new Uint8ClampedArray(image.data), image.width, image.height);

		canvas.width = image.width;
		canvas.height = image.height;
		ctx.putImageData(imdata, 0, 0);
	}); */

</script>

<main>
	<div id="sidebar">
		<div class="panel grid">
			
		</div>
	</div>
	<canvas bind:this={canvas} width="32" height="32"></canvas>
</main>

<style>
	:global(body), :global(html) {
		margin: 0;
		padding: 0;
		width: 100vw;
		height: 100vh;
		overflow: hidden;
		display: flex;
	}

	main {
		overflow: hidden;
		display: flex;
	}

	div.panel {
		background-color: var(--vscode-);
	}

	canvas {
		width: 100%;
		height: 100%;
	}
</style>
