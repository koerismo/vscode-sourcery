import { FileEditorClient } from '@client/shared/file_client.js';
import Vtf from 'vtf-js';

export const enum Tab {
	Resource,
	Flags,
}

interface State {
	mip: number;
	frame: number;
	face: number;
	slice: number;
	tab: Tab;
}

export class VtfEditorClient extends FileEditorClient<State> {
	vtf = $state.raw<Vtf | undefined>();
	state = $state.raw<State>({
		mip: 0,
		frame: 0,
		face: 0,
		slice: 0,
		tab: Tab.Resource,
	});

	async saveFile(): Promise<Uint8Array> {
		return new Uint8Array(await this.vtf!.encode());
	}

	async loadFile(file: Uint8Array): Promise<void> {
		this.vtf = await Vtf.decode(file.buffer, { noClone: true });
	}

	saveState(): State {
		return $state.snapshot(this.state);
	}

	loadState(state: State | undefined): void {
		if (state) this.state = state;
	}
}

export const client = new VtfEditorClient();
