import { error, json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { codeFrom } from '$lib/checkin';
import { db } from '$lib/server/db';
import { events, signups } from '$lib/server/db/schema';
import { attendeeOf, checkIn, signupByCode, undoCheckIn } from '$lib/server/checkin';
import type { RequestHandler } from './$types';

// The scanner's calls (admin only, by the /admin guard in hooks.server.ts).
//   scan: a scanned QR or typed code; checks in at once when the seat is fine.
//   checkin (with a tap, also for amber/red) and undo: by signup id.

const Body = z.discriminatedUnion('action', [
	z.object({ action: z.literal('scan'), code: z.string().max(500) }),
	z.object({ action: z.enum(['checkin', 'undo']), id: z.string().max(100) })
]);

export type ScanResult =
	| { result: 'checked' | 'already' | 'needs' | 'updated'; attendee: ReturnType<typeof attendeeOf> }
	| { result: 'unknown' }
	| { result: 'other'; eventName: string };

export const POST: RequestHandler = async ({ params, request }) => {
	const event = db().select().from(events).where(eq(events.id, params.id)).get();
	if (!event) error(404, 'Event not found');
	const body = Body.safeParse(await request.json().catch(() => null));
	if (!body.success) error(400, 'Bad request');
	const b = body.data;

	if (b.action === 'scan') {
		const code = codeFrom(b.code);
		const found = code ? signupByCode(code) : null;
		if (!found) return json({ result: 'unknown' } satisfies ScanResult);
		if (found.event.id !== event.id)
			return json({ result: 'other', eventName: found.event.name } satisfies ScanResult);
		const before = found.signup;
		const after = checkIn(event, before, false);
		const result = before.checkedInAt ? 'already' : after.checkedInAt ? 'checked' : 'needs';
		return json({ result, attendee: attendeeOf(event, after) } satisfies ScanResult);
	}

	const s = db()
		.select()
		.from(signups)
		.where(and(eq(signups.id, b.id), eq(signups.eventId, event.id)))
		.get();
	if (!s) error(404, 'Signup not found');
	const after = b.action === 'undo' ? undoCheckIn(s) : checkIn(event, s, true);
	return json({ result: 'updated', attendee: attendeeOf(event, after) } satisfies ScanResult);
};
