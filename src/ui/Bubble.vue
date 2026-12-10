<script setup lang="ts">
import { App, Component, MarkdownRenderer, Menu, Platform } from 'obsidian';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Message } from '../chat-file';

const props = defineProps<{ message: Message; first: boolean; app: App; sourcePath: string }>();
/** `seen` is the message as shown when the action started; `body` null deletes it. */
const emit = defineEmits<{ edit: [seen: Message, body: string | null] }>();
// Computed: bubbles are keyed by index, so a deletion hands this one another message.
const mine = computed(() => props.message.role === 'me');
const body = ref<HTMLElement>();
let owner: Component | null = null;

/** Render the body as Obsidian markdown (links, embeds, formatting). */
async function render() {
	const el = body.value;
	if (!el) return;
	owner?.unload();
	owner = new Component();
	owner.load();
	el.empty();
	await MarkdownRenderer.render(props.app, props.message.body, el, props.sourcePath, owner);
}

onMounted(render);
watch(() => props.message.body, render);
onBeforeUnmount(() => {
	owner?.unload();
	window.clearTimeout(timer);
});

// --- Actions menu: long press on mobile, click on desktop ---------------------

function openMenu(x: number, y: number) {
	const seen = { ...props.message };
	new Menu()
		.addItem((i) => i.setTitle('Edit').setIcon('pencil').onClick(() => startEdit(seen)))
		.addItem((i) =>
			i
				.setTitle('Copy text')
				.setIcon('copy')
				.onClick(() => void navigator.clipboard.writeText(seen.body)),
		)
		.addItem((i) =>
			i
				.setTitle('Delete')
				.setIcon('trash-2')
				.setWarning(true)
				.onClick(() => emit('edit', seen, null)),
		)
		.showAtPosition({ x, y });
}

function onClick(e: MouseEvent) {
	if (Platform.isMobile || editing.value) return;
	// Links, checkboxes and embeds keep their own click; ending a text selection isn't a click.
	if ((e.target as HTMLElement).closest('a, button, input, textarea, .internal-embed')) return;
	if (activeWindow.getSelection()?.toString()) return;
	openMenu(e.clientX, e.clientY);
}

let timer = 0;
let fired = false;
let startX = 0;
let startY = 0;

function onTouchStart(e: TouchEvent) {
	const t = e.touches[0];
	fired = false;
	window.clearTimeout(timer);
	if (!t || e.touches.length > 1 || editing.value) return;
	startX = t.clientX;
	startY = t.clientY;
	timer = window.setTimeout(() => {
		fired = true;
		navigator.vibrate?.(10);
		openMenu(startX, startY);
	}, 450);
}

function onTouchMove(e: TouchEvent) {
	const t = e.touches[0];
	// A little finger jitter is still a press; more than that is a scroll.
	if (t && Math.hypot(t.clientX - startX, t.clientY - startY) > 10) window.clearTimeout(timer);
}

function onTouchEnd(e: TouchEvent) {
	window.clearTimeout(timer);
	if (fired && e.cancelable) e.preventDefault(); // no click on a link under the finger
}

// --- Inline editing -------------------------------------------------------------

const editing = ref(false);
const draft = ref('');
const input = ref<HTMLTextAreaElement>();
let editingSeen: Message | null = null;

async function startEdit(seen: Message) {
	editingSeen = seen;
	draft.value = seen.body;
	editing.value = true;
	await nextTick();
	input.value?.focus();
}

function save() {
	const text = draft.value.trim();
	if (text && editingSeen && text !== editingSeen.body) emit('edit', editingSeen, text);
	editing.value = false;
}

function onEditKey(e: KeyboardEvent) {
	if (e.key === 'Escape') {
		e.preventDefault();
		editing.value = false;
	} else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !Platform.isMobile) {
		// Same as the composer: Enter saves on desktop, Shift+Enter is a newline.
		e.preventDefault();
		save();
	}
}
</script>

<template>
	<div class="sc:flex" :class="[mine ? 'sc:justify-end' : 'sc:justify-start', first ? 'sc:mt-3' : 'sc:mt-0.5']">
		<div
			class="sc-bubble sc:relative sc:max-w-[80%] sc:rounded-lg sc:px-2.5 sc:pt-1.5 sc:pb-1 sc:shadow-sm"
			:class="[
				mine ? 'sc-out sc:bg-out sc:text-out-text' : 'sc-in sc:bg-in sc:text-in-text',
				first && 'sc-tail',
				first && (mine ? 'sc:rounded-tr-none' : 'sc:rounded-tl-none'),
				editing && 'sc:w-[80%]',
			]"
			@click="onClick"
			@touchstart.passive="onTouchStart"
			@touchmove.passive="onTouchMove"
			@touchend="onTouchEnd"
			@touchcancel="onTouchEnd"
		>
			<div v-show="!editing" ref="body" class="sc-md" />
			<template v-if="editing">
				<textarea
					ref="input"
					v-model="draft"
					class="sc:w-full sc:resize-none sc:rounded-md sc:px-2 sc:py-1 sc:text-sm sc:field-sizing-content"
					aria-label="Edit message"
					@keydown="onEditKey"
				/>
				<div class="sc:mt-1 sc:flex sc:justify-end sc:gap-2">
					<button class="sc:cursor-pointer sc:text-xs" @click="editing = false">Cancel</button>
					<button class="mod-cta sc:cursor-pointer sc:text-xs" @click="save">Save</button>
				</div>
			</template>
			<div class="sc:mt-1 sc:pl-6 sc:text-right sc:text-[0.68rem] sc:leading-none sc:opacity-70">
				{{ message.time }}
			</div>
		</div>
	</div>
</template>
