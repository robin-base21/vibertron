import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import encodeQR from 'qr';
import { codeFrom } from '$lib/checkin';
import { db } from '$lib/server/db';
import { signups } from '$lib/server/db/schema';
import { checkinUrl } from '$lib/server/dayBefore';
import type { RequestHandler } from './$types';

// The QR picture in the day-before email (email apps drop inline pictures, so it is a URL).

export const GET: RequestHandler = ({ params, url }) => {
	// "preview": the admin's preview of the email, before anyone has a code.
	const code = params.code === 'preview' ? 'PREVIEW' : codeFrom(params.code);
	if (!code) error(404, 'Not found');
	if (
		code !== 'PREVIEW' &&
		!db().select({ id: signups.id }).from(signups).where(eq(signups.checkinCode, code)).get()
	)
		error(404, 'Not found');
	const gif = encodeQR(checkinUrl(url.origin, code), 'gif', { ecc: 'medium', border: 2, scale: 8 });
	return new Response(gif, {
		headers: {
			'content-type': 'image/gif',
			'cache-control': 'public, max-age=31536000, immutable'
		}
	});
};
