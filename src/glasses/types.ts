import type { ImageContainerProperty, MenuContainerProperty } from '@evenrealities/even_hub_sdk';
import type { SectionId, TodayResponse } from '../../shared/types';

export interface HudTextDescriptor {
	containerID: number;
	containerName: string;
	xPosition: number;
	yPosition: number;
	width: number;
	height: number;
	paddingLength?: number;
	borderWidth?: number;
	borderRadius?: number;
	borderColor?: number;
	isEventCapture?: number;
	/** Stacking order. All containers on a page must set it; values are unique. */
	zOrderIndex: number;
	/** Text brightness 0-4 (omit = device default 4). */
	textColor?: number;
}

export interface HudLayoutDescriptor {
	key: string;
	textDescriptors: HudTextDescriptor[];
	imageObject?: ImageContainerProperty[];
	/** Contextual menu. Re-sent on every create/rebuild: omitting it on a rebuild clears it. */
	menu?: MenuContainerProperty;
}

export interface HudRenderState {
	layout: HudLayoutDescriptor;
	textContents: Record<string, string>;
	/** Hero image to push into the picture page's image container. */
	heroImageUrl?: string;
}

export interface HudPage {
	sectionId: SectionId;
	sectionTitle: string;
	body: string;
	sectionPageIndex: number;
	sectionPageTotal: number;
	globalIndex: number;
	globalTotal: number;
}

/** `story` = paginated text; `picture` = hero image page (only when the artifact has one). */
export type HudScreen = 'story' | 'picture';

export interface HudViewState {
	status: 'loading' | 'ready' | 'error';
	now: Date;
	payload: TodayResponse | null;
	pages: HudPage[];
	pageIndex: number;
	screen: HudScreen;
	/** Set when the hero image could not be loaded for the glasses. */
	imageFailed: boolean;
	errorMessage?: string;
}
