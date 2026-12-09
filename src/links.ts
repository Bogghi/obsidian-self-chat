import { getLinkpath, type Workspace } from 'obsidian';
import { dayOf } from './chat-file';
import type SelfChatPlugin from './main';

/**
 * Following a `[[2026-12-09]]` link to a day file opens the chat at that day
 * instead of the raw note.
 * ponytail: wraps `workspace.openLinkText`, as Obsidian has no hook for link clicks.
 * The file explorer and quick switcher don't go through it, so the notes stay editable by hand.
 */
export function registerDayLinks(plugin: SelfChatPlugin) {
	const { workspace, metadataCache } = plugin.app;
	const original = workspace.openLinkText.bind(workspace);
	let active = true;

	const patched: Workspace['openLinkText'] = async (linktext, sourcePath, ...rest) => {
		const file = active ? metadataCache.getFirstLinkpathDest(getLinkpath(linktext), sourcePath) : null;
		const day = file && dayOf(file.path, plugin.settings.folder);
		if (day) return plugin.openChat(day);
		return original(linktext, sourcePath, ...rest);
	};
	workspace.openLinkText = patched;

	plugin.register(() => {
		active = false;
		// If another plugin wrapped us since, leave the chain intact: we're a passthrough now.
		if (workspace.openLinkText === patched) workspace.openLinkText = original;
	});
}
