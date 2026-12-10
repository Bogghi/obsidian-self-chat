<script setup lang="ts">
import { Platform } from 'obsidian';
import { ref } from 'vue';
import type { Role } from '../chat-file';
import { vIcon } from './icon';

defineProps<{ mode: Role; name: string }>();
const emit = defineEmits<{ send: [body: string] }>();
const text = ref('');

function send() {
	const body = text.value.trim();
	if (!body) return;
	emit('send', body);
	text.value = '';
}

function onKeydown(e: KeyboardEvent) {
	// Desktop: Enter sends, Shift+Enter is a newline. Mobile: Enter is a newline, use the button.
	if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !Platform.isMobile) {
		e.preventDefault();
		send();
	}
}
</script>

<template>
	<!-- Bottom padding clears Obsidian's floating status bar and mobile navbar; the offset is measured in view.ts. -->
	<footer
		class="sc:flex sc:items-end sc:gap-2 sc:border-t sc:border-line sc:bg-header sc:px-3 sc:pt-2 sc:pb-[calc(0.5rem+var(--sc-status-offset,0px))]"
	>
		<!-- field-sizing grows the textarea with its content; it just scrolls where unsupported. -->
		<textarea
			v-model="text"
			rows="1"
			class="sc:max-h-40 sc:min-h-0 sc:flex-1 sc:resize-none sc:rounded-2xl sc:border sc:px-4 sc:py-2 sc:text-sm sc:field-sizing-content"
			:class="mode === 'buddy' ? 'sc:border-accent' : 'sc:border-line'"
			:placeholder="`Message as ${name}…`"
			:aria-label="`Message as ${name}`"
			@keydown="onKeydown"
		/>
		<button
			v-icon="'send-horizontal'"
			class="sc:flex sc:size-10 sc:shrink-0 sc:cursor-pointer sc:items-center sc:justify-center sc:rounded-full sc:border-0 sc:p-0 sc:shadow-none"
			:class="mode === 'buddy' ? 'sc:bg-in sc:text-in-text' : 'sc:bg-accent sc:text-on-accent'"
			:aria-label="`Send as ${name}`"
			@click="send"
		/>
	</footer>
</template>
