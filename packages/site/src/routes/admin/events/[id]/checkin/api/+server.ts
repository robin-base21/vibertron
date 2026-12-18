import { error, json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { codeFrom } from '$lib/checkin';
import { db } from '$lib/server/db';
import { events, signups } from '$lib/server/db/schema';
import {
	attendeeOf,
	checkIn,
	signupByCode,
	undoCheckIn,
	undoCoupon,
	useCoupon
} from '$lib/server/checkin';
import type { RequestHandler } from './$types';

// The scanner's calls (admin only, by the /admin guard in hooks.server.ts).
//   scan: a scanned QR or typed code. Check-in mode checks in at once when the seat is fine;
//     coupon mode uses up the coupon if there is a valid one.
//   checkin (with a tap, also for amber/red) and undo: by signup id.
//   coupon (markPaid: mark a deposit screenshot paid first) and uncoupon: by signup id.

const Body = z.discriminatedUnion('action', [
	z.object({
		action: z.literal('scan'),
		code: z.string().max(500),
		mode: z.enum(['checkin', 'coupon']).default('checkin')
	}),
	z.object({ action: z.enum(['checkin', 'undo', 'uncoupon']), id: z.string().max(100) }),
	z.object({ action: z.literal('coupon'), id: z.string().max(100), markPaid: z.boolean() })
]);

type Attendee = ReturnType<typeof attendeeOf>;

export type ScanResult =
	| { result: 'checked' | 'already' | 'needs' | 'updated'; attendee: Attendee }
	/** Coupon mode: just used it; it was used before; there is none. */
	| { result: 'redeemed' | 'usedBefore' | 'noCoupon'; attendee: Attendee }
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
		if (b.mode === 'coupon') {
			const { used, signup } = useCoupon(event, before);
			const attendee = attendeeOf(event, signup);
			const result = used
				? 'redeemed'
				: attendee.coupon.status === 'used'
					? 'usedBefore'
					: 'noCoupon';
			return json({ result, attendee } satisfies ScanResult);
		}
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
	if (b.action === 'coupon') {
		const { used, signup } = useCoupon(event, s, b.markPaid);
		const attendee = attendeeOf(event, signup);
		const result = used
			? 'redeemed'
			: attendee.coupon.status === 'used'
				? 'usedBefore'
				: 'noCoupon';
		return json({ result, attendee } satisfies ScanResult);
	}
	const after =
		b.action === 'undo'
			? undoCheckIn(s)
			: b.action === 'uncoupon'
				? undoCoupon(s)
				: checkIn(event, s, true);
	return json({ result: 'updated', attendee: attendeeOf(event, after) } satisfies ScanResult);
};
