# Obsidian Self Chat

A WhatsApp-style chat with yourself and an imaginary buddy, inside Obsidian. Write as yourself, switch to buddy mode, and answer yourself the way a good friend would.

## Use

- Open it with the ribbon icon or the **Self chat: Open chat** command.
- Switch who you're writing as:
  - with the **Me / Buddy** switch in the chat header (works on mobile), or
  - with <kbd>Mod</kbd>+<kbd>Shift</kbd>+<kbd>B</kbd> while the chat is focused, or
  - with the **Self chat: Toggle buddy mode** command. Bind your own hotkey in **Settings → Hotkeys**.
- <kbd>Enter</kbd> sends and <kbd>Shift</kbd>+<kbd>Enter</kbd> adds a new line. On mobile, use the send button.
- It's one continuous chat, like WhatsApp: a date chip separates the days, and scrolling up loads older ones. New messages always go to today's note.

## Storage

Each day is a plain note in the chat folder (default `__buddy_chats__`), readable without the plugin:

```md
---
date: 2026-12-09
me: Matteo
buddy: Buddy
messages: 2
last: You'll crack it.
---

### Matteo · 10:32
I'm stuck on that plugin.

### Buddy · 10:35
You'll crack it.
```

You can edit these notes by hand, and the chat updates live. Link a day from any note, like `[[2026-12-09]]`: following the link opens the chat at that day. The file explorer and quick switcher still open the raw note. A `Buddy chats.base` file lists every day with its message count and last message. By default it sits in the chat folder; set **Base folder** in settings to keep it with your other bases.

Everything stays in your vault. No network requests.

## Development

Requires [Bun](https://bun.sh).

```bash
bun install
bun run dev    # watch JS + CSS
bun run build  # type-check, bundle, compile Tailwind
bun test
bun run lint
```
