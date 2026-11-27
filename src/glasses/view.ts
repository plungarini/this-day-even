import { ImageContainerProperty } from '@evenrealities/even_hub_sdk';
import type { SectionId, TodayResponse } from '../../shared/types';
import { formatUtcLongDate, toUtcDateString } from '../../shared/utc';
import { formatClock } from '../lib/time';
import { HERO_IMAGE_HEIGHT, HERO_IMAGE_ID, HERO_IMAGE_NAME, HERO_IMAGE_WIDTH } from './image-controller';
import { buildMenu, hasHeroImage, menuSignature, sectionLabel } from './menus';
import type { HudLayoutDescriptor, HudPage, HudRenderState, HudTextDescriptor, HudViewState } from './types';
import { alignRow, alignThree, centerLine, truncate } from './utils';

const HUD_WIDTH = 576;
const BODY_WIDTH = 544;
const BORDER_RADIUS = 12;
/** Header/footer are chrome: dimmed so the story text dominates. */
const CHROME_BRIGHTNESS = 2;

const CAPTION_MAX_CHARS = 52;

function header(zOrderIndex: number): HudTextDescriptor {
	return {
		containerID: 1,
		containerName: 'header',
		xPosition: 12,
		yPosition: 0,
		width: HUD_WIDTH - 24,
		height: 40,
		paddingLength: 4,
		zOrderIndex,
		textColor: CHROME_BRIGHTNESS,
	};
}

function footer(zOrderIndex: number): HudTextDescriptor {
	return {
		containerID: 3,
		containerName: 'footer',
		xPosition: 12,
		yPosition: 251,
		width: HUD_WIDTH - 24,
		height: 35,
		paddingLength: 4,
		zOrderIndex,
		textColor: CHROME_BRIGHTNESS,
	};
}

/** Text pages (story, loading, error): one bordered body that captures input. */
function textLayout(key: string, payload: TodayResponse | null): HudLayoutDescriptor {
	return {
		key,
		textDescriptors: [
			{
				containerID: 2,
				containerName: 'body',
				xPosition: 0,
				yPosition: 38,
				width: HUD_WIDTH,
				height: 212,
				paddingLength: 15,
				borderWidth: 1,
				borderColor: 13,
				borderRadius: BORDER_RADIUS,
				isEventCapture: 1,
				zOrderIndex: 0,
			},
			header(1),
			footer(2),
		],
		menu: buildMenu(payload),
	};
}

/**
 * Picture page: hero image centred, caption below. The caption text container captures
 * input; stacking is explicit (caption < image < header < footer).
 */
function pictureLayout(key: string, payload: TodayResponse | null): HudLayoutDescriptor {
	return {
		key,
		textDescriptors: [
			{
				containerID: 2,
				containerName: 'caption',
				xPosition: 0,
				// Two caption lines need ~54px of text height plus padding; anything shorter makes
				// the capture container scroll (visible scrollbar), so keep generous headroom.
				yPosition: 186,
				width: HUD_WIDTH,
				height: 64,
				paddingLength: 2,
				isEventCapture: 1,
				zOrderIndex: 0,
			},
			header(2),
			footer(3),
		],
		imageObject: [
			new ImageContainerProperty({
				containerID: HERO_IMAGE_ID,
				containerName: HERO_IMAGE_NAME,
				xPosition: (HUD_WIDTH - HERO_IMAGE_WIDTH) / 2,
				yPosition: 42,
				width: HERO_IMAGE_WIDTH,
				height: HERO_IMAGE_HEIGHT,
				zOrderIndex: 1,
			}),
		],
		menu: buildMenu(payload),
	};
}

const layoutCache = new Map<string, HudLayoutDescriptor>();

function cachedLayout(key: string, make: () => HudLayoutDescriptor): HudLayoutDescriptor {
	let layout = layoutCache.get(key);
	if (!layout) {
		layout = make();
		layoutCache.set(key, layout);
	}
	return layout;
}

function flattenPages(payload: TodayResponse): HudPage[] {
	const pages: HudPage[] = [];
	const globalTotal = payload.fact.sections.reduce((sum, section) => sum + section.hudPages.length, 0);
	let globalIndex = 0;
	for (const section of payload.fact.sections) {
		section.hudPages.forEach((body, sectionPageIndex) => {
			pages.push({
				sectionId: section.id,
				sectionTitle: section.title,
				body,
				sectionPageIndex,
				sectionPageTotal: section.hudPages.length,
				globalIndex,
				globalTotal,
			});
			globalIndex += 1;
		});
	}
	return pages;
}

function buildFooter(page: HudPage): string {
	return alignRow(
		`${sectionLabel(page.sectionId)} • ${page.sectionPageIndex + 1}/${page.sectionPageTotal}`,
		`${page.globalIndex + 1}/${page.globalTotal}`,
		BODY_WIDTH,
	);
}

function buildBody(page: HudPage, payload: TodayResponse | null): string {
	if (!payload) return page.body;

	if (page.sectionPageIndex > 0) {
		return `\n${page.body}`;
	}

	if (page.sectionId === 'moment') {
		return `\n${centerLine(`•    The Moment - ${payload.fact.year}    •`, BODY_WIDTH)}\n\n${page.body}`;
	}

	return `\n${centerLine(`•    ${page.sectionTitle}    •`, BODY_WIDTH)}\n\n${page.body}`;
}

function baseState(): Omit<HudViewState, 'status'> {
	return {
		now: new Date(),
		payload: null,
		pages: [],
		pageIndex: 0,
		screen: 'story',
		imageFailed: false,
	};
}

export function createLoadingHudState(): HudViewState {
	return { ...baseState(), status: 'loading' };
}

export function createErrorHudState(message: string): HudViewState {
	return { ...baseState(), status: 'error', errorMessage: message };
}

export function createReadyHudState(payload: TodayResponse): HudViewState {
	return {
		...baseState(),
		status: 'ready',
		payload,
		pages: flattenPages(payload),
	};
}

export function stepHudState(state: HudViewState, offset: number): HudViewState {
	if (state.pages.length === 0) return { ...state, now: new Date() };

	if (state.screen === 'picture') {
		// Scrolling down leaves the picture for the first story page; up has nowhere to go.
		return offset > 0 ? { ...state, now: new Date(), screen: 'story', pageIndex: 0 } : { ...state, now: new Date() };
	}

	if (offset < 0 && state.pageIndex === 0 && hasHeroImage(state.payload)) {
		return { ...state, now: new Date(), screen: 'picture' };
	}

	return {
		...state,
		now: new Date(),
		pageIndex: Math.min(Math.max(state.pageIndex + offset, 0), state.pages.length - 1),
	};
}

/** Tap: back to the start of the story. */
export function resetHudState(state: HudViewState): HudViewState {
	return {
		...state,
		now: new Date(),
		screen: 'story',
		pageIndex: 0,
	};
}

export function jumpToSection(state: HudViewState, sectionId: SectionId): HudViewState {
	const index = state.pages.findIndex((page) => page.sectionId === sectionId);
	if (index < 0) return { ...state, now: new Date() };
	return { ...state, now: new Date(), screen: 'story', pageIndex: index };
}

export function showPicture(state: HudViewState): HudViewState {
	if (state.status !== 'ready' || !hasHeroImage(state.payload)) return { ...state, now: new Date() };
	return { ...state, now: new Date(), screen: 'picture' };
}

export function setImageFailed(state: HudViewState, imageFailed: boolean): HudViewState {
	return state.imageFailed === imageFailed ? state : { ...state, imageFailed };
}

export function touchHudClock(state: HudViewState): HudViewState {
	return {
		...state,
		now: new Date(),
	};
}

export function toHudRenderState(state: HudViewState): HudRenderState {
	const dateLabel = formatUtcLongDate(state.payload?.dateUtc ?? toUtcDateString(state.now));
	const headerText = alignThree(formatClock(state.now), dateLabel, 'This Day', BODY_WIDTH);
	const statusLayout = cachedLayout('status', () => textLayout('status', null));

	if (state.status === 'loading') {
		return {
			layout: statusLayout,
			textContents: {
				header: headerText,
				body: `\n${centerLine('Preparing the daily artifact', BODY_WIDTH)}\n\nFetching the UTC moment and formatting the section deck for the HUD.`,
				footer: 'Moment 0/0',
			},
		};
	}

	if (state.status === 'error' || !state.payload || state.pages.length === 0) {
		return {
			layout: statusLayout,
			textContents: {
				header: headerText,
				body: `\n${centerLine('History missed its cue', BODY_WIDTH)}\n\n${state.errorMessage || 'The HUD could not load the daily artifact.'}`,
				footer: 'Tap to retry',
			},
		};
	}

	const payload = state.payload;
	const signature = menuSignature(payload);

	if (state.screen === 'picture' && payload.fact.heroImage) {
		const layout = cachedLayout(`picture-${signature}`, () => pictureLayout(`picture-${signature}`, payload));
		const credit = state.imageFailed ? 'Image unavailable on the glasses' : `Image: ${payload.fact.heroImage.credit}`;
		return {
			layout,
			textContents: {
				header: headerText,
				caption: `${centerLine(truncate(payload.fact.title, CAPTION_MAX_CHARS), BODY_WIDTH)}\n${centerLine(truncate(credit, CAPTION_MAX_CHARS), BODY_WIDTH)}`,
				footer: alignRow('Picture', 'Scroll down for the story', BODY_WIDTH),
			},
			heroImageUrl: payload.fact.heroImage.url,
		};
	}

	const page = state.pages[state.pageIndex]!;
	const layout = cachedLayout(`story-${signature}`, () => textLayout(`story-${signature}`, payload));
	return {
		layout,
		textContents: {
			header: headerText,
			body: buildBody(page, payload),
			footer: buildFooter(page),
		},
	};
}
