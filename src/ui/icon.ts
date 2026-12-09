import { setIcon } from 'obsidian';
import type { Directive } from 'vue';

/** `v-icon="'chevron-left'"`: renders an Obsidian (Lucide) icon into the element. */
export const vIcon: Directive<HTMLElement, string> = {
	mounted: (el, { value }) => setIcon(el, value),
	updated: (el, { value, oldValue }) => {
		if (value !== oldValue) setIcon(el, value);
	},
};
