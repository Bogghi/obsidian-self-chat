<script setup lang="ts">
import { moment } from 'obsidian';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { chatPath, today } from '../store';
import type { ChatView } from '../view';
import Bubble from './Bubble.vue';
import Composer from './Composer.vue';
import { vIcon } from './icon';

const props = defineProps<{ view: ChatView }>();
const { state, plugin } = props.view;
const settings = plugin.settings;
const mode = plugin.mode;
const sendingAs = computed(() => (mode.value === 'me' ? settings.myName : settings.buddyName));

/** WhatsApp-style chip text: Today, Yesterday, weekday for this week, then the full date. */
function dayLabel(day: string) {
	const diff = moment().startOf('day').diff(moment(day, 'YYYY-MM-DD'), 'days');
	if (diff === 0) return 'Today';
	if (diff === 1) return 'Yesterday';
	if (diff > 1 && diff < 7) return moment(day, 'YYYY-MM-DD').format('dddd');
	return moment(day, 'YYYY-MM-DD').format('ddd, D MMM YYYY');
}

// --- Scrolling -------------------------------------------------------------
// One rule: whenever sizes change, keep the distance from the bottom constant.
// At 0 the chat stays pinned to the newest message; scrolled up, your place is
// kept when older days are prepended or markdown finishes rendering.
const list = ref<HTMLElement>();
const content = ref<HTMLElement>();
const loadingOlder = ref(false);
let fromBottom = 0;

function restore() {
	const el = list.value;
	if (!el) return;
	el.scrollTop = el.scrollHeight - el.clientHeight - fromBottom;
	void maybeLoadOlder();
}

function onScroll() {
	const el = list.value;
	if (!el) return;
	const d = el.scrollHeight - el.scrollTop - el.clientHeight;
	fromBottom = d < 40 ? 0 : d; // close enough to the bottom counts as pinned
	void maybeLoadOlder();
}

/** Load older days when near the top, or when there isn't enough to scroll yet. */
async function maybeLoadOlder() {
	const el = list.value;
	if (!el || loadingOlder.value || !state.hasMore || el.scrollTop > 300) return;
	loadingOlder.value = true;
	try {
		await props.view.loadOlder();
	} finally {
		loadingOlder.value = false;
	}
}

const picker = ref<HTMLInputElement>();

function goToDay() {
	const el = picker.value;
	const day = el?.value;
	if (!el || !day) return;
	el.value = ''; // so picking the same day again still fires `change`
	void props.view.showDay(day);
}

function send(body: string) {
	fromBottom = 0; // jump to your new message, like WhatsApp
	void props.view.send(body);
}

// Opened from a [[day]] link: bring that day's section to the top.
watch(
	() => state.focus,
	(day) => {
		if (!day) return;
		list.value?.querySelector(`[data-day="${day}"]`)?.scrollIntoView({ block: 'start' });
		onScroll(); // record the new distance from the bottom so resizes keep it
		state.focus = null;
	},
	{ flush: 'post' },
);

const ro = new ResizeObserver(restore);
onMounted(() => {
	if (list.value) ro.observe(list.value);
	if (content.value) ro.observe(content.value);
});
onBeforeUnmount(() => ro.disconnect());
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
			<!-- Go to day: the native date picker, opened from the button and anchored under it. -->
			<button
				v-icon="'calendar'"
				class="sc:relative sc:flex sc:size-8 sc:shrink-0 sc:cursor-pointer sc:items-center sc:justify-center sc:rounded-full sc:border-0 sc:bg-transparent sc:p-0 sc:text-muted sc:shadow-none"
				aria-label="Go to day"
				@click="picker?.showPicker()"
			/>
			<input
				ref="picker"
				type="date"
				:max="today()"
				tabindex="-1"
				aria-hidden="true"
				class="sc:pointer-events-none sc:absolute sc:size-0 sc:opacity-0"
				@change="goToDay"
			/>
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

		<!-- overflow-anchor off: scroll position is managed above, the browser must not adjust it too. -->
		<main
			ref="list"
			class="sc-wallpaper sc:flex-1 sc:overflow-y-auto sc:px-4 sc:[overflow-anchor:none]"
			@scroll.passive="onScroll"
		>
			<div ref="content" class="sc:pb-3">
				<p v-if="loadingOlder" class="sc:my-2 sc:text-center sc:text-xs sc:text-muted">
					Loading earlier messages…
				</p>
				<p
					v-if="!state.days.length && !state.hasMore"
					class="sc:mt-8 sc:text-center sc:text-sm sc:text-muted"
				>
					No messages yet. Say hi to yourself.
				</p>

				<!-- One section per day: its chip sticks to the top while you scroll through
				     that day and is pushed away by the next one, as in WhatsApp. -->
				<section v-for="d in state.days" :key="d.day" :data-day="d.day">
					<div class="sc:sticky sc:top-0 sc:z-10 sc:flex sc:justify-center sc:py-2">
						<span
							class="sc:rounded-lg sc:bg-header sc:px-3 sc:py-1 sc:text-xs sc:text-muted sc:shadow-sm"
						>
							{{ dayLabel(d.day) }}
						</span>
					</div>
					<Bubble
						v-for="(m, i) in d.messages"
						:key="i"
						:message="m"
						:first="d.messages[i - 1]?.role !== m.role"
						:app="view.app"
						:source-path="chatPath(settings, d.day)"
						@edit="(seen, body) => view.editMessage(d.day, i, seen, body)"
					/>
				</section>
			</div>
		</main>

		<Composer :mode="mode" :name="sendingAs" @send="send" />
	</div>
</template>
