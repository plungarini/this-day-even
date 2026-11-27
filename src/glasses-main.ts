import { OsEventTypeList, type EvenHubEvent, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';
import { toMonthDayKey } from '../shared/utc';
import { loadToday } from './api/today';
import { getApiBaseUrl } from './config';
import { HudImageController } from './glasses/image-controller';
import { MENU_ID, sectionIdForMenuItem } from './glasses/menus';
import { HudSession } from './glasses/session';
import type { HudViewState } from './glasses/types';
import {
	createErrorHudState,
	createLoadingHudState,
	createReadyHudState,
	jumpToSection,
	resetHudState,
	setImageFailed,
	showPicture,
	stepHudState,
	toHudRenderState,
	touchHudClock,
} from './glasses/view';

let state: HudViewState = createLoadingHudState();
let bridgeRef: Awaited<ReturnType<typeof waitForEvenAppBridge>> | null = null;
let session: HudSession | null = null;
let imageController: HudImageController | null = null;
let currentLayoutKey = '';
let renderChain: Promise<void> = Promise.resolve();
let refreshing = false;

function resolveEventType(event: EvenHubEvent) {
	return event.textEvent?.eventType ?? event.sysEvent?.eventType ?? event.listEvent?.eventType;
}

/** Renders are serialised: image pushes are slow and must not interleave with page rebuilds. */
function render(): Promise<void> {
	renderChain = renderChain.then(doRender).catch(() => undefined);
	return renderChain;
}

async function doRender(): Promise<void> {
	if (!session) return;
	const next = toHudRenderState(state);
	const layoutChanged = currentLayoutKey !== next.layout.key;
	await session.render(next);
	currentLayoutKey = next.layout.key;

	if (!imageController || !next.heroImageUrl) return;
	// A rebuilt picture page starts with an empty image container.
	if (layoutChanged) imageController.reset();
	const shown = await imageController.renderUrl(next.heroImageUrl);
	const failed = !shown;
	if (state.imageFailed !== failed) {
		state = setImageFailed(state, failed);
		await doRender();
	}
}

async function refreshPayload(): Promise<void> {
	if (refreshing) return;
	refreshing = true;
	try {
		const payload = await loadToday(getApiBaseUrl());
		state = createReadyHudState(payload);
	} catch (error) {
		state = createErrorHudState(error instanceof Error ? error.message : 'Could not load the daily artifact.');
	} finally {
		refreshing = false;
	}
	await render();
}

async function manualRefresh(): Promise<void> {
	if (refreshing) return;
	state = createLoadingHudState();
	await render();
	await refreshPayload();
}

async function handleMenuSelection(itemID: number): Promise<void> {
	if (!bridgeRef) return;
	if (itemID === MENU_ID.close) {
		await bridgeRef.shutDownPageContainer(1);
		return;
	}
	if (itemID === MENU_ID.refresh) {
		await manualRefresh();
		return;
	}
	if (itemID === MENU_ID.picture) {
		state = showPicture(state);
		await render();
		return;
	}
	const sectionId = sectionIdForMenuItem(state.payload, itemID);
	if (sectionId) {
		state = jumpToSection(state, sectionId);
		await render();
	}
}

async function handleEvent(event: EvenHubEvent): Promise<void> {
	if (!bridgeRef) return;

	// Menu selections carry no textEvent/sysEvent type: handle them first so they are
	// not mistaken for a tap below.
	const menuItemID = event.menuItemClickEvent?.itemID;
	if (menuItemID !== undefined) {
		await handleMenuSelection(menuItemID);
		return;
	}

	const type = resolveEventType(event);

	if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) {
		await bridgeRef.shutDownPageContainer(1);
		return;
	}

	if (type === OsEventTypeList.FOREGROUND_ENTER_EVENT || type === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
		// Idempotent: the menu overlay raises these on every open/close. Only refresh the clock.
		state = touchHudClock(state);
		await render();
		return;
	}

	if (type === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
		state = stepHudState(state, 1);
		await render();
		return;
	}

	if (type === OsEventTypeList.SCROLL_TOP_EVENT) {
		state = stepHudState(state, -1);
		await render();
		return;
	}

	if (type === OsEventTypeList.CLICK_EVENT || type === undefined) {
		if (state.status === 'error') {
			await manualRefresh();
			return;
		}
		if (state.status === 'ready') {
			state = resetHudState(state);
			await render();
		}
	}
}

async function boot(): Promise<void> {
	try {
		bridgeRef = await waitForEvenAppBridge();
		session = new HudSession(bridgeRef);
		imageController = new HudImageController(bridgeRef);
		bridgeRef.onEvenHubEvent((event) => {
			void handleEvent(event);
		});
		await render();
		await refreshPayload();

		window.setInterval(() => {
			const currentKey = state.payload?.key;
			if (currentKey && currentKey !== toMonthDayKey(new Date())) {
				void refreshPayload();
				return;
			}

			state = touchHudClock(state);
			void render();
		}, 60_000);
	} catch {
		// The WebView can still render when the bridge is unavailable.
	}
}

void boot();
