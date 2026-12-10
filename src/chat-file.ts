/**
 * Pure helpers for the chat file format. No `obsidian` imports, so `bun test`
 * can run them directly.
 *
 * A day file looks like:
 *
 *   ---
 *   date: 2026-12-09
 *   me: Matteo
 *   buddy: Buddy
 *   ---
 *
 *   ### Matteo · 10:32
 *   Hello there
 *
 *   ### Buddy · 10:35
 *   Hi!
 */

export type Role = 'me' | 'buddy';

export interface Names {
	me: string;
	buddy: string;
}

export interface Message {
	role: Role;
	name: string;
	time: string;
	body: string;
}

export const BASE_FILE_NAME = 'Buddy chats.base';

// Greedy `.+` so a name containing " · " still splits on the last separator.
const HEADING = /^### (.+) · (\d{1,2}:\d{2})\s*$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** Split a file into its raw frontmatter YAML (without fences) and the body. */
export function splitFrontmatter(text: string): { yaml: string; body: string } {
	const m = FRONTMATTER.exec(text);
	if (!m) return { yaml: '', body: text };
	return { yaml: m[1] ?? '', body: text.slice(m[0].length) };
}

/**
 * Parse message blocks from a file body. A heading whose name matches
 * `names.buddy` is the buddy; anything else counts as me.
 */
export function parseMessages(body: string, names: Names): Message[] {
	const messages: Message[] = [];
	let current: Message | null = null;
	let lines: string[] = [];

	const flush = () => {
		if (!current) return;
		current.body = lines.join('\n').trim();
		messages.push(current);
	};

	for (const line of body.split(/\r?\n/)) {
		const m = HEADING.exec(line);
		if (m) {
			flush();
			const name = (m[1] ?? '').trim();
			current = {
				role: name === names.buddy ? 'buddy' : 'me',
				name,
				time: m[2] ?? '',
				body: '',
			};
			lines = [];
		} else if (current) {
			lines.push(line);
		}
	}
	flush();
	return messages;
}

export function formatMessage(name: string, time: string, body: string): string {
	return `### ${name} · ${time}\n${body.trim()}\n`;
}

/** Append a formatted message to existing file text, one blank line apart. */
export function appendToText(text: string, message: string): string {
	const trimmed = text.trimEnd();
	return trimmed ? `${trimmed}\n\n${message}` : message;
}

/** Content of a freshly created day file, before any message. */
export function newDayFile(day: string, names: Names): string {
	return [
		'---',
		`date: ${day}`,
		`me: ${JSON.stringify(names.me)}`,
		`buddy: ${JSON.stringify(names.buddy)}`,
		'messages: 0',
		'last: ""',
		'---',
		'',
	].join('\n');
}

/** One-line preview of a message for the `last` property. */
export function preview(body: string, max = 80): string {
	const flat = body.replace(/\s+/g, ' ').trim();
	return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export function dayPath(folder: string, day: string): string {
	return `${folder}/${day}.md`;
}

/** The day a path belongs to if it's a day file directly inside `folder`, else null. */
export function dayOf(path: string, folder: string): string | null {
	const m = /^(\d{4}-\d{2}-\d{2})\.md$/.exec(path.slice(folder.length + 1));
	return path.startsWith(`${folder}/`) && m ? (m[1] ?? null) : null;
}

export function baseYaml(chatFolder: string): string {
	return [
		'filters:',
		'  and:',
		`    - file.inFolder(${JSON.stringify(chatFolder)})`,
		'    - file.ext == "md"',
		'views:',
		'  - type: table',
		'    name: Chats',
		'    order:',
		'      - file.name',
		'      - messages',
		'      - last',
		'    sort:',
		'      - property: file.name',
		'        direction: DESC',
		'',
	].join('\n');
}

/** Point an existing base at a new chat folder, keeping any user edits. */
export function retargetBaseYaml(yaml: string, chatFolder: string): string {
	return yaml.replace(
		/file\.inFolder\("(?:[^"\\]|\\.)*"\)/,
		`file.inFolder(${JSON.stringify(chatFolder)})`,
	);
}

/**
 * Replace message `index` in a file body with `body`, or delete it when `body`
 * is null. Heading, time and any text outside that block are kept as they are.
 */
export function replaceMessage(fileBody: string, index: number, body: string | null): string {
	const lines = fileBody.split(/\r?\n/);
	const starts = lines.flatMap((l, i) => (HEADING.test(l) ? [i] : []));
	const start = starts[index];
	if (start === undefined) throw new Error(`No message #${index}`);
	const end = starts[index + 1] ?? lines.length;
	const block = body === null ? [] : [lines[start] ?? '', ...body.trim().split('\n'), ''];
	lines.splice(start, end - start, ...block);
	return lines.join('\n');
}
