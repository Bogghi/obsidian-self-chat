<script setup lang="ts">
import { moment } from 'obsidian';
import { computed, nextTick, ref, watch } from 'vue';
import { chatPath, today } from '../store';
import type { ChatView } from '../view';
import Bubble from './Bubble.vue';
import Composer from './Composer.vue';
import { vIcon } from './icon';

const props = defineProps<{ view: ChatView }>();
const { state, plugin } = props.view;
const settings = plugin.settings;
const mode = plugin.mode;

const list = ref<HTMLElement>();
const isToday = computed(() => state.day === today());
const path = computed(() => chatPath(settings, state.day));
const dayLabel = computed(() => {
	const d = moment(state.day);
	if (isToday.value) return 'Today';
	if (d.isSame(moment().subtract(1, 'day'), 'day')) return 'Yesterday';
	return d.format('ddd, D MMM YYYY');
});
const sendingAs = computed(() => (mode.value === 'me' ? settings.myName : settings.buddyName));

function shift(days: number) {
	void props.view.showDay(moment(state.day).add(days, 'day').format('YYYY-MM-DD'));
}

watch(
	() => state.messages,
	async () => {
		await nextTick();
		list.value?.scrollTo({ top: list.value.scrollHeight });
	},
);
</script>

<template>
	<div class="sc:flex sc:h-full sc:flex-col sc:bg-chat">
		<header
			class="sc:flex sc:items-center sc:gap-3 sc:border-b sc:border-line sc:bg-header sc:px-3 sc:py-2"
		>
			<div
				class="sc:flex sc:size-9 sc:shrink-0 sc:items-center sc:justify-center sc:rounded-full sc:bg-in sc:font-semibold sc:text-in-text"
			>
				{{ settings.buddyName.charAt(0).toUpperCase() }}
			</div>
			<div class="sc:min-w-0 sc:flex-1">
				<div class="sc:truncate sc:font-semibold">{{ settings.buddyName }}</div>
				<div class="sc:truncate sc:text-xs sc:text-muted">
					{{ mode === 'buddy' ? `answering as ${settings.buddyName}…` : 'your imaginary friend' }}
				</div>
			</div>
			<!-- Who am I writing as? Tap to switch, also bound to the "Toggle buddy mode" command. -->
			<div
				class="sc:flex sc:shrink-0 sc:rounded-full sc:border sc:border-line sc:bg-chat sc:p-0.5"
				role="group"
				aria-label="Write as"
			>
				<button
					v-for="r in ['me', 'buddy'] as const"
					:key="r"
					class="sc:h-auto sc:max-w-28 sc:cursor-pointer sc:truncate sc:rounded-full sc:border-0 sc:px-3 sc:py-1 sc:text-xs sc:shadow-none"
					:class="mode === r ? 'sc:bg-accent sc:text-on-accent' : 'sc:bg-transparent sc:text-muted'"
					:aria-pressed="mode === r"
					@click="mode = r"
				>
					{{ r === 'me' ? settings.myName : settings.buddyName }}
				</button>
			</div>
		</header>

		<main ref="list" class="sc-wallpaper sc:flex-1 sc:overflow-y-auto sc:px-4 sc:pb-3">
			<div class="sc:sticky sc:top-0 sc:z-10 sc:flex sc:items-center sc:justify-center sc:gap-1 sc:py-2">
				<button
					v-icon="'chevron-left'"
					class="clickable-icon sc:rounded-full"
					aria-label="Previous day"
					@click="shift(-1)"
				/>
				<button
					class="sc:h-auto sc:cursor-pointer sc:rounded-lg sc:border-0 sc:bg-header sc:px-3 sc:py-1 sc:text-xs sc:text-muted sc:shadow-sm"
					:disabled="isToday"
					aria-label="Jump to today"
					@click="view.showDay(today())"
				>
					{{ dayLabel }}
				</button>
				<button
					v-icon="'chevron-right'"
					class="clickable-icon sc:rounded-full"
					:class="isToday && 'sc:invisible'"
					aria-label="Next day"
					@click="shift(1)"
				/>
			</div>

			<p v-if="!state.messages.length" class="sc:mt-8 sc:text-center sc:text-sm sc:text-muted">
				{{ isToday ? 'No messages yet. Say hi to yourself.' : 'No chat on this day.' }}
			</p>
			<Bubble
				v-for="(m, i) in state.messages"
				:key="i"
				:message="m"
				:first="state.messages[i - 1]?.role !== m.role"
				:app="view.app"
				:source-path="path"
			/>
		</main>

		<Composer :mode="mode" :name="sendingAs" @send="(body) => view.send(body)" />
	</div>
</template>
