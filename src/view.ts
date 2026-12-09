import { ItemView, Scope, TAbstractFile, WorkspaceLeaf } from 'obsidian';
import { createApp, markRaw, reactive, type App as VueApp } from 'vue';
import type { Message } from './chat-file';
import type SelfChatPlugin from './main';
import { appendMessage, chatPath, loadDay, today } from './store';
import ChatApp from './ui/App.vue';

export const VIEW_TYPE = 'self-chat-view';

export class ChatView extends ItemView {
	readonly state = reactive({ day: today(), messages: [] as Message[] });
	private vue: VueApp | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		readonly plugin: SelfChatPlugin,
	) {
		super(leaf);
		// Works out of the box while the chat is focused; the command covers everywhere else.
		this.scope = new Scope(this.app.scope);
		this.scope.register(['Mod', 'Shift'], 'b', () => {
			plugin.toggleMode();
			return false;
		});
	}

	getViewType() {
		return VIEW_TYPE;
	}

	getDisplayText() {
		return 'Self chat';
	}

	getIcon() {
		return 'message-circle';
	}

	async onOpen() {
		this.contentEl.empty();
		this.contentEl.addClass('self-chat-view');

		// Reload on outside edits too: manual edits, Sync from another device.
		const onChange = (f: TAbstractFile) => {
			if (f.path === chatPath(this.plugin.settings, this.state.day)) void this.reload();
		};
		this.registerEvent(this.app.vault.on('modify', onChange));
		this.registerEvent(this.app.vault.on('create', onChange));
		this.registerEvent(this.app.vault.on('delete', onChange));

		this.vue = createApp(ChatApp, { view: markRaw(this) });
		this.vue.mount(this.contentEl);
		this.avoidStatusBar();
		await this.reload();
	}

	/**
	 * On desktop the status bar floats over the bottom-right corner of the window.
	 * Expose how much of it covers this view as `--sc-status-offset`, so the composer
	 * can clear it. Zero when the view isn't under it, on mobile, or when a theme
	 * makes the bar non-floating.
	 */
	private avoidStatusBar() {
		const bar = activeDocument.querySelector<HTMLElement>('.status-bar');
		if (!bar) return;
		const update = () => {
			const b = bar.getBoundingClientRect();
			const v = this.contentEl.getBoundingClientRect();
			const floating = getComputedStyle(bar).position === 'fixed' && b.height > 0;
			const overlaps = floating && b.left < v.right && b.right > v.left && b.top < v.bottom;
			this.contentEl.setCssProps({
				'--sc-status-offset': `${overlaps ? Math.ceil(v.bottom - b.top) : 0}px`,
			});
		};
		// The bar changes width with its items; the view moves with splits and resizes.
		const ro = new ResizeObserver(update);
		ro.observe(bar);
		ro.observe(this.contentEl);
		this.register(() => ro.disconnect());
		this.registerEvent(this.app.workspace.on('resize', update));
		this.registerEvent(this.app.workspace.on('layout-change', update));
		update();
	}

	async onClose() {
		this.vue?.unmount();
		this.vue = null;
	}

	async reload() {
		const day = this.state.day;
		const messages = await loadDay(this.app, this.plugin.settings, day);
		if (day === this.state.day) this.state.messages = messages;
	}

	async showDay(day: string) {
		this.state.day = day;
		await this.reload();
	}

	/** Messages always go to today's chat, even if an older day is on screen. */
	async send(body: string) {
		const day = today();
		if (this.state.day !== day) await this.showDay(day);
		await appendMessage(this.app, this.plugin.settings, day, this.plugin.mode.value, body);
		await this.reload();
	}
}
