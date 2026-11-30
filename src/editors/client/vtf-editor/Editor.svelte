<script>
	import { client } from './editor.svelte.js';
	// let count = $state(0);
</script>

<h2>hi</h2>
<hr>
<button onclick={() => { client.editorState.counter++; client.markDirty() }}>{client.editorState.counter}</button>

<style>
	:global(html, body) {
		background-color: #222;
		color: #eee;
	}

	:global(body) {
		margin: 10px;
	}

	button {
		padding: 0.5rem;
		border-radius: 4px;
		border: 1px solid #fff4;
		background-color: transparent;
		color: inherit;
	}
</style>
