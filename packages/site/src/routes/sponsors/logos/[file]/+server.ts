import { error } from '@sveltejs/kit';
import { join } from 'node:path';
import { logoDir } from '$lib/server/sponsors';
import type { RequestHandler } from './$types';

/** Sponsor logos. A new logo gets a new name, so each one can be kept for good. */
export const GET: RequestHandler = async ({ params }) => {
	if (!/^[0-9a-f-]{36}\.png$/.test(params.file)) error(404, 'Not found');
	const file = Bun.file(join(logoDir(), params.file));
	if (!(await file.exists())) error(404, 'Not found');
	return new Response(file, {
		headers: {
			'Content-Type': 'image/png',
			'Cache-Control': 'public, max-age=31536000, immutable',
			// The venue TV (another site) draws them.
			'Access-Control-Allow-Origin': '*',
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
