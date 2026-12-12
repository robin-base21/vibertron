import { error } from '@sveltejs/kit';
import { join } from 'node:path';
import { previewDir, previewWebCopy } from '$lib/server/previews';
import type { RequestHandler } from './$types';

const TYPES: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp'
};

/**
 * Stored link preview images, as a small WebP copy (or the original, if it can't be converted). The
 * pages' ?v= changes when an image is fetched again, so browsers can keep each one for good.
 */
export const GET: RequestHandler = async ({ params, url }) => {
	const m = /^([a-f0-9]{32})\.(png|jpg|gif|webp)$/.exec(params.file);
	if (!m) error(404, 'Not found');
	const copy = await previewWebCopy(params.file);
	const file = Bun.file(copy ?? join(previewDir(), params.file));
	if (!(await file.exists())) error(404, 'Not found');
	return new Response(file, {
		headers: {
			'Content-Type': copy ? 'image/webp' : TYPES[m[2]!]!,
			'Cache-Control':
				copy && url.searchParams.has('v')
					? 'public, max-age=31536000, immutable'
					: 'public, max-age=86400',
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
