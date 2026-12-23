import { admin } from '$lib/api';
import { requireRole } from '$lib/guards';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	await requireRole('admin', url, fetch);
	const { settings } = await admin.settings(fetch);
	return { settings };
};
