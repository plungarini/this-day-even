// menus.ts - Native contextual menu (tap, then long press).
// Order: page-specific actions first (Refresh), then the pages (Picture, one item per
// section), then Close last (the OS does not add a close row on device).
// The menu depends on the loaded artifact, so layout keys carry a menu signature:
// a menu only changes on page rebuild.

import { MenuContainerProperty, MenuItemProperty } from '@evenrealities/even_hub_sdk';
import type { SectionId, TodayResponse } from '../../shared/types';

export const MENU_ID = {
	refresh: 1,
	picture: 2,
	close: 99,
} as const;

/** Section jump items use IDs 10+ in section order. */
const SECTION_MENU_BASE = 10;

const SECTION_LABELS: Record<SectionId, string> = {
	moment: 'The Moment',
	'why-it-matters': 'Why it matters',
	context: 'Context',
	aftermath: 'Aftermath',
	artifact: 'Artifact',
};

export function sectionLabel(id: SectionId): string {
	return SECTION_LABELS[id];
}

/** Menu item ID -> section, for the sections present in the payload. */
export function sectionIdForMenuItem(payload: TodayResponse | null, itemID: number): SectionId | null {
	if (!payload) return null;
	const section = payload.fact.sections[itemID - SECTION_MENU_BASE];
	return itemID >= SECTION_MENU_BASE && section ? section.id : null;
}

export function hasHeroImage(payload: TodayResponse | null): boolean {
	return Boolean(payload?.fact.heroImage?.url);
}

/** Stable signature of the menu a payload produces (used in layout keys). */
export function menuSignature(payload: TodayResponse | null): string {
	if (!payload) return 'status';
	return `${hasHeroImage(payload) ? 'img' : 'txt'}-${payload.fact.sections.map((s) => s.id).join('.')}`;
}

export function buildMenu(payload: TodayResponse | null): MenuContainerProperty {
	const items = [new MenuItemProperty({ itemName: 'Refresh', itemID: MENU_ID.refresh })];
	if (payload) {
		if (hasHeroImage(payload)) {
			items.push(new MenuItemProperty({ itemName: 'Picture', itemID: MENU_ID.picture }));
		}
		payload.fact.sections.forEach((section, index) => {
			items.push(new MenuItemProperty({ itemName: sectionLabel(section.id), itemID: SECTION_MENU_BASE + index }));
		});
	}
	items.push(new MenuItemProperty({ itemName: 'Close', itemID: MENU_ID.close }));
	return new MenuContainerProperty({ menuItems: items });
}
