<script setup lang="ts">
import { App, Component, MarkdownRenderer } from 'obsidian';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Message } from '../chat-file';

const props = defineProps<{ message: Message; first: boolean; app: App; sourcePath: string }>();
const mine = props.message.role === 'me';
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
onBeforeUnmount(() => owner?.unload());
</script>

<template>
	<div class="sc:flex" :class="[mine ? 'sc:justify-end' : 'sc:justify-start', first ? 'sc:mt-3' : 'sc:mt-0.5']">
		<div
			class="sc-bubble sc:relative sc:max-w-[80%] sc:rounded-lg sc:px-2.5 sc:pt-1.5 sc:pb-1 sc:shadow-sm"
			:class="[
				mine ? 'sc-out sc:bg-out sc:text-out-text' : 'sc-in sc:bg-in sc:text-in-text',
				first && 'sc-tail',
				first && (mine ? 'sc:rounded-tr-none' : 'sc:rounded-tl-none'),
			]"
		>
			<div ref="body" class="sc-md" />
			<div class="sc:mt-1 sc:pl-6 sc:text-right sc:text-[0.68rem] sc:leading-none sc:opacity-70">
				{{ message.time }}
			</div>
		</div>
	</div>
</template>
