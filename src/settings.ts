import { App, normalizePath, PluginSettingTab, Setting } from 'obsidian';
import type SelfChatPlugin from './main';

export interface SelfChatSettings {
	myName: string;
	buddyName: string;
	/** Folder holding one markdown file per day. */
	folder: string;
	/** Folder for the `.base` file. Empty means the chat folder. */
	baseFolder: string;
}

export const DEFAULT_SETTINGS: SelfChatSettings = {
	myName: 'Me',
	buddyName: 'Buddy',
	folder: '__buddy_chats__',
	baseFolder: '',
};

export class SelfChatSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: SelfChatPlugin,
	) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		const s = this.plugin.settings;
		containerEl.empty();

		this.nameSetting('Your name', 'Shown on the messages you send as yourself.', 'myName');
		this.nameSetting('Buddy name', 'Shown on the messages you send in buddy mode.', 'buddyName');

		this.folderSetting(
			'Chat folder',
			'One note per day is stored here. Changing it moves the existing chats.',
			DEFAULT_SETTINGS.folder,
			() => s.folder,
			(v) => (s.folder = v || DEFAULT_SETTINGS.folder),
		);
		this.folderSetting(
			'Base folder',
			'Where the chats base file lives. Leave empty to keep it in the chat folder.',
			'Same as chat folder',
			() => s.baseFolder,
			(v) => (s.baseFolder = v),
		);
	}

	private nameSetting(name: string, desc: string, key: 'myName' | 'buddyName') {
		new Setting(this.containerEl)
			.setName(name)
			.setDesc(desc)
			.addText((t) =>
				t
					.setPlaceholder(DEFAULT_SETTINGS[key])
					.setValue(this.plugin.settings[key])
					.onChange(async (v) => {
						// " · " is the heading separator; strip it so names stay parseable.
						this.plugin.settings[key] = v.replace(/·/g, '').trim() || DEFAULT_SETTINGS[key];
						await this.plugin.saveSettings();
					}),
			);
	}

	/** Folder fields apply on blur, so a half-typed path never moves files. */
	private folderSetting(
		name: string,
		desc: string,
		placeholder: string,
		get: () => string,
		set: (v: string) => void,
	) {
		new Setting(this.containerEl)
			.setName(name)
			.setDesc(desc)
			.addText((t) => {
				t.setPlaceholder(placeholder).setValue(get());
				t.inputEl.addEventListener('blur', () => {
					const raw = t.getValue().trim();
					const value = raw ? normalizePath(raw) : '';
					if (value === get()) return;
					const before = { ...this.plugin.settings };
					set(value);
					t.setValue(get());
					void this.plugin.applyFolderChange(before);
				});
			});
	}
}
