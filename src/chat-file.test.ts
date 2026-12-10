import { expect, test } from 'bun:test';
import {
	appendToText,
	baseYaml,
	dayOf,
	formatMessage,
	newDayFile,
	parseMessages,
	preview,
	replaceMessage,
	retargetBaseYaml,
	splitFrontmatter,
} from './chat-file';

const names = { me: 'Matteo', buddy: 'Buddy' };

test('round-trips messages, including blank lines inside a body', () => {
	let text = newDayFile('2026-12-09', names);
	text = appendToText(text, formatMessage('Matteo', '10:32', 'Hello\n\nsecond paragraph'));
	text = appendToText(text, formatMessage('Buddy', '10:35', 'Hi!'));

	const { yaml, body } = splitFrontmatter(text);
	expect(yaml).toContain('date: 2026-12-09');
	expect(parseMessages(body, names)).toEqual([
		{ role: 'me', name: 'Matteo', time: '10:32', body: 'Hello\n\nsecond paragraph' },
		{ role: 'buddy', name: 'Buddy', time: '10:35', body: 'Hi!' },
	]);
	// One blank line after the frontmatter and between blocks.
	expect(body).toBe(
		'\n### Matteo · 10:32\nHello\n\nsecond paragraph\n\n### Buddy · 10:35\nHi!\n',
	);
});

test('roles come from the names passed in, unknown names count as me', () => {
	const body = '### Matt · 09:00\nold me\n\n### Pal · 09:01\nold buddy\n\n### Stranger · 9:02\n?';
	const msgs = parseMessages(body, { me: 'Matt', buddy: 'Pal' });
	expect(msgs.map((m) => m.role)).toEqual(['me', 'buddy', 'me']);
	expect(msgs[2]?.time).toBe('9:02');
});

test('a name containing the separator still parses', () => {
	const [m] = parseMessages('### A · B · 10:00\nx', { me: 'A · B', buddy: 'Buddy' });
	expect(m).toEqual({ role: 'me', name: 'A · B', time: '10:00', body: 'x' });
});

test('text before the first heading and files without frontmatter are tolerated', () => {
	expect(splitFrontmatter('no fm').yaml).toBe('');
	expect(parseMessages('intro\n\n### Buddy · 10:00\nhey', names)).toHaveLength(1);
});

test('preview flattens and truncates', () => {
	expect(preview('a\n\nb')).toBe('a b');
	expect(preview('x'.repeat(100), 10)).toBe(`${'x'.repeat(9)}…`);
});

test('dayOf only matches day files directly in the chat folder', () => {
	expect(dayOf('__buddy_chats__/2026-12-09.md', '__buddy_chats__')).toBe('2026-12-09');
	expect(dayOf('__buddy_chats__/Buddy chats.base', '__buddy_chats__')).toBeNull();
	expect(dayOf('__buddy_chats__/sub/2026-12-09.md', '__buddy_chats__')).toBeNull();
	expect(dayOf('other/2026-12-09.md', '__buddy_chats__')).toBeNull();
	expect(dayOf('__buddy_chats__x/2026-12-09.md', '__buddy_chats__')).toBeNull();
});

test('retargeting the base only swaps the folder filter', () => {
	const yaml = baseYaml('__buddy_chats__') + 'extra: kept\n';
	const out = retargetBaseYaml(yaml, 'Chats/Buddy');
	expect(out).toContain('file.inFolder("Chats/Buddy")');
	expect(out).not.toContain('__buddy_chats__');
	expect(out).toContain('extra: kept');
});

test('replaceMessage edits or deletes one block and leaves the rest alone', () => {
	const body = 'intro\n\n### Matteo · 10:32\nHello\n\nmore\n\n### Buddy · 10:35\nHi!\n';
	expect(replaceMessage(body, 0, ' Hey ')).toBe(
		'intro\n\n### Matteo · 10:32\nHey\n\n### Buddy · 10:35\nHi!\n',
	);
	expect(replaceMessage(body, 1, 'Yo\nthere')).toBe(
		'intro\n\n### Matteo · 10:32\nHello\n\nmore\n\n### Buddy · 10:35\nYo\nthere\n',
	);
	expect(replaceMessage(body, 0, null)).toBe('intro\n\n### Buddy · 10:35\nHi!\n');
	expect(replaceMessage(body, 1, null)).toBe('intro\n\n### Matteo · 10:32\nHello\n\nmore\n');
	expect(parseMessages(replaceMessage(body, 1, null), names)).toHaveLength(1);
	expect(() => replaceMessage(body, 2, 'x')).toThrow();
});
