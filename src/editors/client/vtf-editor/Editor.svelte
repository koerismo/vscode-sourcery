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
	});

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
