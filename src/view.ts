import { ItemView, Notice, Scope, TAbstractFile, WorkspaceLeaf } from 'obsidian';
import { createApp, markRaw, reactive, type App as VueApp } from 'vue';
import { dayOf, type Message } from './chat-file';
import type SelfChatPlugin from './main';
import { appendMessage, listDays, loadDay, today, updateMessage } from './store';
import ChatApp from './ui/App.vue';

export const VIEW_TYPE = 'self-chat-view';

/** How many day files are loaded at first, and per scroll-up. */
const PAGE = 7;

export interface DayChat {
	day: string;
	messages: Message[];
}

export class ChatView extends ItemView {
	/** One continuous chat: the most recent loaded days, oldest first. */
	readonly state = reactive({
		days: [] as DayChat[],
		hasMore: false,
		/** A day to scroll to; the UI clears it once done. */
		focus: null as string | null,
	});
	private vue: VueApp | null = null;
	/** Number of most recent day files currently shown; grows as you scroll up. */
	private count = PAGE;
	private seq = 0;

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

		// Reload on any change to a day file: our own sends, manual edits, Sync from another device.
		const onChange = (f: TAbstractFile, oldPath?: string) => {
			const folder = this.plugin.settings.folder;
			if (dayOf(f.path, folder) || (oldPath && dayOf(oldPath, folder))) void this.reload();
		};
		this.registerEvent(this.app.vault.on('modify', onChange));
		this.registerEvent(this.app.vault.on('create', onChange));
		this.registerEvent(this.app.vault.on('delete', onChange));
		this.registerEvent(this.app.vault.on('rename', onChange));

		this.vue = createApp(ChatApp, { view: markRaw(this) });
		this.vue.mount(this.contentEl);
		this.avoidStatusBar();
		await this.reload();
	}

	async onClose() {
		this.vue?.unmount();
		this.vue = null;
	}

	/**
	 * Re-read every loaded day.
	 * ponytail: re-reads all loaded days on each change (cachedRead, so cheap);
	 * reload only the changed day if long scroll-backs get slow.
	 */
	async reload() {
		const seq = ++this.seq;
		const s = this.plugin.settings;
		const all = listDays(this.app, s);
		const shown = all.slice(-this.count);
		const days = await Promise.all(
			shown.map(async (day) => ({ day, messages: await loadDay(this.app, s, day) })),
		);
		if (seq !== this.seq) return; // a newer reload started meanwhile; let it win
		this.state.days = days.filter((d) => d.messages.length > 0);
		this.state.hasMore = shown.length < all.length;
	}

	async loadOlder() {
		if (!this.state.hasMore) return;
		this.count += PAGE;
		await this.reload();
	}

	/**
	 * Load back far enough to include `day`, then scroll to it.
	 * No chat that day: land on the next one, or the latest if `day` is after all of them.
	 */
	async showDay(day: string) {
		const all = listDays(this.app, this.plugin.settings);
		if (!all.length) return;
		let i = all.findIndex((d) => d >= day);
		if (i < 0) i = all.length - 1;
		const target = all[i] ?? day;
		if (target !== day) new Notice(`No chat on ${day}, showing ${target}.`);
		this.count = Math.max(this.count, all.length - i);
		await this.reload();
		this.state.focus = target;
	}

	/** Messages always go to today's note; a new day shows up as a new date chip. */
	async send(body: string) {
		await appendMessage(this.app, this.plugin.settings, today(), this.plugin.mode.value, body);
		await this.reload();
	}

	/** Edit message `index` of `day` to `body`, or delete it when `body` is null. */
	async editMessage(day: string, index: number, message: Message, body: string | null) {
		await updateMessage(this.app, this.plugin.settings, day, index, message, body);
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
}
