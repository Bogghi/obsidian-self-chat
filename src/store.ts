import { App, moment, normalizePath, Notice, parseYaml, TFile } from 'obsidian';
import {
	appendToText,
	BASE_FILE_NAME,
	baseYaml,
	dayOf,
	dayPath,
	formatMessage,
	type Message,
	type Names,
	newDayFile,
	parseMessages,
	preview,
	retargetBaseYaml,
	type Role,
	splitFrontmatter,
} from './chat-file';
import type { SelfChatSettings } from './settings';

export const today = () => moment().format('YYYY-MM-DD');

export function chatPath(s: SelfChatSettings, day: string): string {
	return normalizePath(dayPath(s.folder, day));
}

export function basePath(s: SelfChatSettings): string {
	return normalizePath(`${s.baseFolder || s.folder}/${BASE_FILE_NAME}`);
}

/** Names recorded in the file, falling back to the current settings. */
function namesOf(text: string, s: SelfChatSettings): Names {
	let fm: Record<string, unknown> = {};
	try {
		fm = (parseYaml(splitFrontmatter(text).yaml) as Record<string, unknown> | null) ?? {};
	} catch {
		// Hand-edited, broken YAML: fall back to settings.
	}
	const str = (v: unknown, fallback: string) =>
		typeof v === 'string' && v.trim() ? v.trim() : fallback;
	return { me: str(fm.me, s.myName), buddy: str(fm.buddy, s.buddyName) };
}

export function parseChat(text: string, s: SelfChatSettings): Message[] {
	return parseMessages(splitFrontmatter(text).body, namesOf(text, s));
}

/** All days that have a chat file, oldest first. */
export function listDays(app: App, s: SelfChatSettings): string[] {
	const folder = app.vault.getFolderByPath(s.folder);
	if (!folder) return [];
	return folder.children
		.map((f) => dayOf(f.path, s.folder))
		.filter((d): d is string => d !== null)
		.sort();
}

export async function loadDay(app: App, s: SelfChatSettings, day: string): Promise<Message[]> {
	const file = app.vault.getFileByPath(chatPath(s, day));
	return file ? parseChat(await app.vault.cachedRead(file), s) : [];
}

async function ensureFolder(app: App, path: string) {
	if (!path || app.vault.getFolderByPath(path)) return;
	const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
	await ensureFolder(app, parent);
	await app.vault.createFolder(path);
}

export async function ensureBase(app: App, s: SelfChatSettings) {
	const path = basePath(s);
	if (app.vault.getAbstractFileByPath(path)) return;
	await ensureFolder(app, path.slice(0, path.lastIndexOf('/')));
	await app.vault.create(path, baseYaml(s.folder));
}

export async function appendMessage(
	app: App,
	s: SelfChatSettings,
	day: string,
	role: Role,
	body: string,
) {
	const path = chatPath(s, day);
	let file = app.vault.getFileByPath(path);
	if (!file) {
		await ensureFolder(app, s.folder);
		file = await app.vault.create(path, newDayFile(day, { me: s.myName, buddy: s.buddyName }));
		await ensureBase(app, s);
	}

	let count = 0;
	await app.vault.process(file, (text) => {
		// Use the names stored in this file so the heading parses back to the same role.
		const names = namesOf(text, s);
		const next = appendToText(
			text,
			formatMessage(role === 'me' ? names.me : names.buddy, moment().format('HH:mm'), body),
		);
		count = parseMessages(splitFrontmatter(next).body, names).length;
		return next;
	});
	await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
		fm.messages = count;
		fm.last = preview(body);
	});
}

/**
 * Reconcile the vault after the chat or base folder setting changed:
 * move the chat folder, move the base, and point the base at the chat folder.
 */
export async function applyFolderChange(app: App, before: SelfChatSettings, after: SelfChatSettings) {
	// Grab the base first: TFile paths update in place when a parent folder is renamed.
	const base = app.vault.getFileByPath(basePath(before));

	if (before.folder !== after.folder) {
		const old = app.vault.getFolderByPath(before.folder);
		const nested = after.folder.startsWith(`${before.folder}/`);
		if (old && !nested && !app.vault.getAbstractFileByPath(after.folder)) {
			await ensureFolder(app, after.folder.slice(0, after.folder.lastIndexOf('/')));
			await app.fileManager.renameFile(old, after.folder);
		} else if (old && old.children.length > 0) {
			new Notice(`Self chat: existing chats stay in "${before.folder}". Move them manually.`);
		}
	}

	if (!(base instanceof TFile)) return;
	const target = basePath(after);
	if (base.path !== target) {
		if (app.vault.getAbstractFileByPath(target)) {
			new Notice(`Self chat: "${target}" already exists, base not moved.`);
		} else {
			await ensureFolder(app, target.slice(0, target.lastIndexOf('/')));
			await app.fileManager.renameFile(base, target);
		}
	}
	await app.vault.process(base, (yaml) => retargetBaseYaml(yaml, after.folder));
}
