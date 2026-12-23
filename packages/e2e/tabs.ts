import type { Page } from '@playwright/test';

/** Taps a tab in the attendee app's bottom bar. */
export const tab = (page: Page, name: 'Now' | 'Team' | 'Project' | 'Room') =>
	page.getByRole('navigation', { name: 'Event' }).getByRole('link', { name }).click();
