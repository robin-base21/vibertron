import { redirect, type Handle, type ServerInit } from '@sveltejs/kit';
import { building, dev } from '$app/environment';
import { startDayBeforeTimer } from '$lib/server/dayBefore';
import { isAdmin } from '$lib/server/admin';

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	if (path.startsWith('/admin') && path !== '/admin/login' && !isAdmin(event.cookies)) {
		redirect(303, `/admin/login?next=${encodeURIComponent(path)}`);
	}
	return resolve(event);
};

/** Day-before emails go out from the running production server only (never from dev). */
export const init: ServerInit = () => {
	if (!dev && !building) startDayBeforeTimer();
};
