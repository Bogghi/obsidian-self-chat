import { Plugin } from 'obsidian';
import { reactive, ref } from 'vue';
import type { Role } from './chat-file';
import { registerDayLinks } from './links';
import { DEFAULT_SETTINGS, SelfChatSettings, SelfChatSettingTab } from './settings';
import { applyFolderChange } from './store';
import { ChatView, VIEW_TYPE } from './view';

export default class SelfChatPlugin extends Plugin {
	/** Reactive so the open chat follows name changes from the settings tab. */
	settings!: SelfChatSettings;
	/** Who you are writing as. Kept in memory: every session starts as yourself. */
	readonly mode = ref<Role>('me');

	async onload() {
		this.settings = reactive({
			...DEFAULT_SETTINGS,
			...((await this.loadData()) as Partial<SelfChatSettings> | null),
		});

		this.registerView(VIEW_TYPE, (leaf) => new ChatView(leaf, this));
		this.addRibbonIcon('message-circle', 'Open self chat', () => void this.openChat());

		this.addCommand({
			id: 'open-self-chat',
			name: 'Open chat',
			callback: () => void this.openChat(),
		});
		this.addCommand({
			id: 'toggle-buddy-mode',
			name: 'Toggle buddy mode',
			callback: () => this.toggleMode(),
		});

		registerDayLinks(this);
		this.addSettingTab(new SelfChatSettingTab(this.app, this));
	}

	toggleMode() {
		this.mode.value = this.mode.value === 'me' ? 'buddy' : 'me';
	}

	/** Open (or reveal) the chat, scrolled to `day` if given. */
	async openChat(day?: string) {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
		if (!leaf) {
			leaf = workspace.getLeaf('tab');
			await leaf.setViewState({ type: VIEW_TYPE, active: true });
		}
		await workspace.revealLeaf(leaf);
		if (day && leaf.view instanceof ChatView) await leaf.view.showDay(day);
	}

	async saveSettings() {
		await this.saveData({ ...this.settings });
	}

	async applyFolderChange(before: SelfChatSettings) {
		await this.saveSettings();
		await applyFolderChange(this.app, before, this.settings);
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof ChatView) await leaf.view.reload();
		}
	}
}
