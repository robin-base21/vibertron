import { error, fail, redirect } from '@sveltejs/kit';
import { and, asc, eq, max, ne } from 'drizzle-orm';
import { z } from 'zod';
import { canNudge, nudgeReason } from '$lib/nudge';
import { dayBeforeAt, dayBeforeRecipients, sendDayBeforeAll } from '$lib/server/dayBefore';
import { signupState } from '$lib/seats';
import { db } from '$lib/server/db';
import { emails, events, results, signups } from '$lib/server/db/schema';
import { parseEventForm } from '$lib/server/eventForm';
import { deleteEvent, eventBySlug } from '$lib/server/events';
import {
	REVIEW_MAX_CHARS,
	deleteReviewImage,
	draftReview,
	reviewImages,
	reviewOf,
	saveReview
} from '$lib/server/reviews';
import { announce, audienceOf } from '$lib/server/announce';
import { INVITE_NOTE_MAX } from '$lib/contacts';
import {
	canInvite,
	inviteResults,
	listsForEvent,
	sendInvites,
	sendInviteTest
} from '$lib/server/contacts';
import { mailConfigured } from '$lib/server/mail';
import { siteEnv } from '$lib/server/env';
import { AiError, aiConfigured } from '$lib/server/ai';
import {
	FLYER_ASPECTS,
	FLYER_UPLOAD_MAX_BYTES,
	REFERENCE_MAX_BYTES,
	addOwnFlyer,
	deleteFlyer,
	flyerById,
	flyerSources,
	flyersOf,
	generateFlyer,
	useFlyer,
	type FlyerAspect,
	type FlyerSource
} from '$lib/server/flyers';
import { sendDoneIfReady, sendNudge, sendPromoted, signupLink } from '$lib/server/signupMail';
import { nudgeMany, setPaid, setRefunded } from '$lib/server/signupAdmin';
import { FILL_TEXT_MAX } from '$lib/fill';
import { fillCandidates, fillSeats, fillTexts, sendFillMails } from '$lib/server/fill';
import { confirmEmail, eventSignups, formOf, parseAnswers, promote } from '$lib/server/signups';
import {
	PRIZE_PLACES,
	allSponsors,
	moveEventSponsor,
	removeEventSponsor,
	setEventSponsor,
	sponsorById,
	sponsorsOf
} from '$lib/server/sponsors';
import { eventImagePath } from '$lib/server/social';
import { sendSponsorRecap } from '$lib/server/sponsorRecap';
import { SURVEY_AUDIENCES, SURVEY_TEXT_MAX, SurveyUrl } from '$lib/survey';
import { saveSurvey, sendSurvey, sendSurveyTest, surveyStatus } from '$lib/server/survey';
import type { Actions, PageServerLoad } from './$types';

function loadEvent(id: string) {
	const event = db().select().from(events).where(eq(events.id, id)).get();
	if (!event) error(404, 'Event not found');
	return event;
}

export const load: PageServerLoad = async ({ params, url }) => {
	const event = loadEvent(params.id);
	const d = db();
	const now = new Date();
	const resultsAt =
		d.select({ at: results.publishedAt }).from(results).where(eq(results.eventId, event.id)).get()
			?.at ?? null;
	const review = reviewOf(event.id);
	const hasDeposit = event.depositAmount !== null;
	/** When each signup got its (one) reminder. */
	const nudged = new Map(
		d
			.select({ id: emails.signupId, at: max(emails.createdAt) })
			.from(emails)
			.where(
				and(eq(emails.eventId, event.id), eq(emails.kind, 'nudge'), ne(emails.status, 'failed'))
			)
			.groupBy(emails.signupId)
			.all()
			.map((r) => [r.id, r.at])
	);
	return {
		event,
		signupForm: formOf(event),
		/** What chat apps show when the event's link is shared. */
		shareImage: await eventImagePath(event.slug),
		signups: d
			.select()
			.from(signups)
			.where(eq(signups.eventId, event.id))
			.orderBy(asc(signups.createdAt))
			.all()
			.map((s) => ({
				id: s.id,
				name: s.name,
				email: s.email,
				phone: s.phone,
				createdAt: s.createdAt,
				paid: s.paid,
				paidAt: s.paidAt,
				waitlist: s.waitlist,
				newsletter: s.newsletter,
				step: s.step,
				holdUntil: s.holdUntil,
				emailConfirmed: !!s.emailConfirmedAt,
				refundDue: s.refundDue,
				refundedAt: s.refundedAt,
				hasProof: !!s.proofRef,
				completed: !!s.completedAt,
				proofAt: s.proofAt,
				state: signupState(s, now),
				answers: parseAnswers(s),
				/** What a reminder would ask them to finish (null: nothing). */
				nudge: nudgeReason(s, hasDeposit),
				nudgedAt: nudged.get(s.id) ?? null,
				checkedInAt: s.checkedInAt,
				couponUsedAt: s.couponUsedAt,
				/** Link the organiser can send so the person continues their signup (e.g. after leaving the waitlist). */
				resumeUrl: signupLink(url.origin, event, s)
			})),
		invites: {
			lists: listsForEvent(event.id),
			open: canInvite(event, now),
			...inviteResults(event.id),
			testTo: siteEnv.adminEmail
		},
		mail: { configured: mailConfigured(), audience: audienceOf(event).length },
		survey: { ...surveyStatus(event, now), testTo: siteEnv.adminEmail },
		dayBefore: (() => {
			const recipients = dayBeforeRecipients(event);
			const sent = new Set(
				d
					.select({ id: emails.signupId })
					.from(emails)
					.where(
						and(
							eq(emails.eventId, event.id),
							eq(emails.kind, 'daybefore'),
							ne(emails.status, 'failed')
						)
					)
					.all()
					.map((r) => r.id)
			);
			return {
				enabled: event.dayBeforeMail,
				/** When the timer sends it (null: no start time). */
				at: event.startsAt ? dayBeforeAt(event.startsAt) : null,
				/** The event hasn't started: sending still makes sense. */
				ahead: !!event.startsAt && event.startsAt > now,
				recipients: recipients.length,
				sent: recipients.filter((s) => sent.has(s.id)).length
			};
		})(),
		/** Filling the event with unfinished signups: until the event is over. */
		fill: {
			open: !(event.endsAt ?? event.startsAt) || (event.endsAt ?? event.startsAt)! > now,
			candidates: fillCandidates(eventSignups(event.id), now).map((s) => s.id),
			texts: fillTexts(event)
		},
		/** Reminders for unfinished signups: while signup is open and the event is ahead. */
		canNudge: canNudge(event, now),
		ai: aiConfigured(),
		flyers: flyersOf(event.id).map((f) => ({
			id: f.id,
			prompt: f.prompt,
			aspect: f.aspect,
			createdAt: f.createdAt,
			mode: f.mode
		})),
		/** Earlier flyers of every event, to start a new one from. */
		flyerSources: flyerSources(),
		resultsAt,
		/** Reviews are for events that have started (or have results). */
		past: !!resultsAt || (!!event.startsAt && event.startsAt <= now),
		review: {
			body: review?.body ?? '',
			publishedAt: review?.publishedAt ?? null,
			updatedAt: review?.updatedAt ?? null
		},
		reviewImages: await reviewImages(event.id),
		sponsors: sponsorsOf(event.id),
		/** Everyone in the sponsor list, to add to this event. */
		allSponsors: allSponsors().map((s) => ({ id: s.id, name: s.name }))
	};
};

const FillText = z
	.string()
	.trim()
	.min(1, 'Write something in both emails')
	.max(FILL_TEXT_MAX, `Keep each email under ${FILL_TEXT_MAX} characters`);
const FillForm = z.object({
	ids: z.array(z.string().max(100)).min(1, 'Pick at least one person').max(500),
	seat: FillText,
	wait: FillText
});

const SurveyForm = z.object({
	url: SurveyUrl,
	text: z
		.string()
		.trim()
		.min(1, 'Write a line for the email')
		.max(SURVEY_TEXT_MAX, `Keep the text under ${SURVEY_TEXT_MAX} characters`),
	audience: z.enum(SURVEY_AUDIENCES, 'Pick who gets it')
});

async function signupOf(request: Request, eventId: string) {
	const id = String((await request.formData()).get('id') ?? '');
	return db()
		.select()
		.from(signups)
		.where(and(eq(signups.id, id), eq(signups.eventId, eventId)))
		.get();
}

export const actions: Actions = {
	save: async ({ request, params }) => {
		const event = loadEvent(params.id);
		const form = await parseEventForm(request, event.id);
		if (!form.ok) return fail(400, { error: form.error });
		db().update(events).set(form.values).where(eq(events.id, event.id)).run();
		// A clean URL to come back to (no resubmit on reload), on the same tab.
		redirect(303, `/admin/events/${event.id}?tab=details&saved=1`);
	},
	/** Payment is tracked by hand: check the bank app, then mark it. */
	paid: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		const row = await signupOf(request, params.id);
		if (!row) return fail(404, { error: 'Signup not found' });
		await setPaid(url.origin, event, row, !row.paid);
		return {};
	},
	/** Off the waitlist: with a deposit due they get a fresh hold and need to finish step 4. */
	waitlist: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		const row = await signupOf(request, event.id);
		if (!row) return fail(404, { error: 'Signup not found' });
		if (row.waitlist) await sendPromoted(url.origin, event, promote(event, row));
		else
			db()
				.update(signups)
				.set({ waitlist: true, holdUntil: null })
				.where(eq(signups.id, row.id))
				.run();
		return {};
	},
	/** The deposit of a cancelled signup was sent back (toggle). */
	refunded: async ({ request, params }) => {
		const row = await signupOf(request, params.id);
		if (!row?.cancelledAt) return fail(404, { error: 'Signup not found' });
		setRefunded(row, !row.refundedAt);
		return {};
	},
	/** Vouch for the address by hand (e.g. confirmed over KakaoTalk). */
	confirm: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		const row = await signupOf(request, event.id);
		if (!row) return fail(404, { error: 'Signup not found' });
		await sendDoneIfReady(url.origin, event, confirmEmail(event, row));
		return {};
	},
	/** One reminder to one unfinished signup. */
	nudge: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		if (!canNudge(event, new Date()))
			return fail(400, { nudgeError: 'Reminders are for open signups of upcoming events' });
		const row = await signupOf(request, event.id);
		if (!row) return fail(404, { nudgeError: 'Signup not found' });
		if (!(await sendNudge(url.origin, event, row)))
			return fail(400, {
				nudgeError: `No reminder sent to ${row.name}: they already had one, or the email failed (see Emails)`
			});
		return { nudged: 1 };
	},
	/** A reminder to every unfinished signup that hasn't had one. */
	nudgeAll: async ({ params, url }) => {
		const event = loadEvent(params.id);
		if (!canNudge(event, new Date()))
			return fail(400, { nudgeError: 'Reminders are for open signups of upcoming events' });
		const nudged = await nudgeMany(url.origin, event, eventSignups(event.id));
		return { nudged };
	},
	/** The day-before email now, to everyone with a seat who hasn't had it. */
	sendDayBefore: async ({ params, url }) => {
		const event = loadEvent(params.id);
		if (!event.startsAt || event.startsAt <= new Date())
			return fail(400, { dayBeforeError: 'The event has already started' });
		return { dayBeforeSent: await sendDayBeforeAll(url.origin, event) };
	},
	/**
	 * Fill the event: the picked unfinished signups get the free seats (earliest first), the rest
	 * the waitlist, and everyone an email with the organiser's words (kept for the next fill).
	 */
	fill: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		const data = await request.formData();
		const parsed = FillForm.safeParse({
			ids: data.getAll('id').map(String),
			seat: String(data.get('seatText') ?? ''),
			wait: String(data.get('waitText') ?? '')
		});
		if (!parsed.success)
			return fail(400, { fillError: parsed.error.issues[0]?.message ?? 'Check the form' });
		const texts = parsed.data;
		db()
			.update(events)
			.set({ fillSeatText: texts.seat, fillWaitText: texts.wait })
			.where(eq(events.id, event.id))
			.run();
		const filled = fillSeats(event, texts.ids);
		if (!filled.seated.length && !filled.waitlisted.length)
			return fail(400, { fillError: 'Those signups were finished or changed in the meantime' });
		const sent = await sendFillMails(url.origin, event, filled, texts);
		return {
			filled: {
				seated: filled.seated.length,
				waitlisted: filled.waitlisted.length,
				failed: filled.seated.length + filled.waitlisted.length - sent
			}
		};
	},
	/** The feedback survey: to the picked audience (each signup once), or a test copy (intent "test"). */
	survey: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		const data = await request.formData();
		const parsed = SurveyForm.safeParse({
			url: String(data.get('url') ?? ''),
			text: String(data.get('text') ?? ''),
			audience: String(data.get('audience') ?? '')
		});
		if (!parsed.success)
			return fail(400, { surveyError: parsed.error.issues[0]?.message ?? 'Check the form' });
		const { url: link, text, audience } = parsed.data;
		saveSurvey(event, link, text);
		if (data.get('intent') === 'test') {
			const to = z.email().safeParse(String(data.get('testTo') ?? '').trim());
			if (!to.success) return fail(400, { surveyError: 'Check the address for the test' });
			if (!(await sendSurveyTest(url.origin, event, { url: link, text }, to.data)))
				return fail(400, { surveyError: 'The test email could not be sent, see Emails' });
			return { surveyTested: to.data };
		}
		return { surveySent: await sendSurvey(url.origin, event, audience, { url: link, text }) };
	},
	/** Email this event to the subscriber list. */
	announce: async ({ params, url }) => {
		const event = loadEvent(params.id);
		if (!event.published) return fail(400, { error: 'Publish the event before announcing it' });
		return { announced: await announce(url.origin, event) };
	},
	/** Invite the people on uploaded lists, or send the organiser a test copy (intent "test"). */
	invite: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		const data = await request.formData();
		const lists = data.getAll('list').map(String);
		const note = String(data.get('note') ?? '').trim();
		if (!lists.length) return fail(400, { inviteError: 'Pick a list' });
		if (note.length > INVITE_NOTE_MAX)
			return fail(400, { inviteError: `Keep the text under ${INVITE_NOTE_MAX} characters` });
		if (data.get('intent') === 'test') {
			const to = z.email().safeParse(String(data.get('testTo') ?? '').trim());
			if (!to.success) return fail(400, { inviteError: 'Check the address for the test' });
			if (!(await sendInviteTest(url.origin, event, lists[0]!, note, to.data)))
				return fail(400, { inviteError: 'The test email could not be sent, see Emails' });
			return { inviteTested: to.data };
		}
		if (!canInvite(event))
			return fail(400, { inviteError: 'Invites are for published events with an open signup' });
		try {
			return { invited: await sendInvites(url.origin, event, lists, note) };
		} catch (err) {
			return fail(400, { inviteError: err instanceof Error ? err.message : 'Could not send' });
		}
	},
	/** AI flyer from the event details + a style reference + an optional prompt. */
	/**
	 * AI flyer from this event's details. Starting point: nothing, an earlier flyer (any event) or an
	 * uploaded image; used either as a design to update ("update") or as a style reference ("style").
	 */
	flyer: async ({ request, params }) => {
		const event = loadEvent(params.id);
		const data = await request.formData();
		const from = String(data.get('from') ?? 'none');
		const mode = data.get('mode') === 'style' ? 'style' : 'update';
		const prompt = String(data.get('prompt') ?? '')
			.trim()
			.slice(0, 1000);
		let source: FlyerSource = null;
		let aspect = String(data.get('aspect') ?? '4:5');
		if (from === 'upload') {
			const file = data.get('reference');
			if (!(file instanceof File) || file.size === 0)
				return fail(400, { flyerError: 'Choose an image to upload' });
			if (file.size > REFERENCE_MAX_BYTES)
				return fail(400, { flyerError: 'The image must be at most 10 MB' });
			source = { kind: 'upload', bytes: new Uint8Array(await file.arrayBuffer()) };
		} else if (from.startsWith('flyer:')) {
			const base = flyerById(from.slice(6));
			if (!base) return fail(400, { flyerError: 'That flyer is gone; pick another one' });
			source = { kind: 'flyer', id: base.id };
			if (aspect === 'same') aspect = base.aspect;
		}
		// An uploaded flyer has no known format: fall back to Instagram portrait.
		if (aspect === 'same' || aspect === 'own') aspect = '4:5';
		if (!(FLYER_ASPECTS as readonly string[]).includes(aspect))
			return fail(400, { flyerError: 'Pick a format' });
		try {
			const made = await generateFlyer(event, {
				host: siteEnv.publicHost,
				source,
				mode,
				prompt,
				aspect: aspect as FlyerAspect
			});
			// The first flyer goes on the event page right away.
			if (!event.flyerId) useFlyer(event, made.id);
			return { flyerMade: made.id };
		} catch (err) {
			if (err instanceof AiError || err instanceof Error)
				return fail(502, { flyerError: err.message });
			throw err;
		}
	},
	/** A finished flyer, no AI. */
	uploadFlyer: async ({ request, params }) => {
		const event = loadEvent(params.id);
		const file = (await request.formData()).get('reference');
		if (!(file instanceof File) || file.size === 0)
			return fail(400, { uploadError: 'Choose an image' });
		if (file.size > FLYER_UPLOAD_MAX_BYTES)
			return fail(400, { uploadError: 'The image must be at most 20 MB' });
		try {
			const made = await addOwnFlyer(event, new Uint8Array(await file.arrayBuffer()));
			if (!event.flyerId) useFlyer(event, made.id);
			return { flyerMade: made.id };
		} catch (err) {
			return fail(400, { uploadError: err instanceof Error ? err.message : 'Upload failed' });
		}
	},
	useFlyer: async ({ request, params }) => {
		const event = loadEvent(params.id);
		const id = String((await request.formData()).get('id') ?? '');
		useFlyer(event, id || null);
		return {};
	},
	deleteFlyer: async ({ request, params }) => {
		const event = loadEvent(params.id);
		await deleteFlyer(event, String((await request.formData()).get('id') ?? ''));
		return {};
	},
	/** Save the review; intent publish / unpublish also changes whether the event page shows it. */
	saveReview: async ({ request, params }) => {
		const event = loadEvent(params.id);
		const data = await request.formData();
		const body = String(data.get('body') ?? '').replace(/\r\n/g, '\n');
		if (body.length > REVIEW_MAX_CHARS)
			return fail(400, { reviewError: `The review can be at most ${REVIEW_MAX_CHARS} characters` });
		const intent = data.get('intent');
		if (intent === 'publish' && !body.trim())
			return fail(400, { reviewError: 'Write something before publishing' });
		saveReview(
			event.id,
			body,
			intent === 'publish' ? true : intent === 'unpublish' ? false : undefined
		);
		return {
			reviewSaved:
				intent === 'publish' ? 'Published' : intent === 'unpublish' ? 'Unpublished' : 'Saved'
		};
	},
	/** AI first draft (or a rewrite of the current text) from the event, its projects and notes. */
	draftReview: async ({ request, params }) => {
		const event = loadEvent(params.id);
		const data = await request.formData();
		const notes = String(data.get('notes') ?? '')
			.trim()
			.slice(0, 4000);
		const current = String(data.get('body') ?? '').slice(0, REVIEW_MAX_CHARS);
		try {
			const results = eventBySlug(event.slug)?.results ?? null;
			return { reviewDraft: await draftReview(event, results, notes, current) };
		} catch (err) {
			if (err instanceof Error) return fail(502, { reviewError: err.message });
			throw err;
		}
	},
	deleteReviewImage: async ({ request, params }) => {
		const event = loadEvent(params.id);
		await deleteReviewImage(event.id, String((await request.formData()).get('id') ?? ''));
		return {};
	},
	/** Add a sponsor to the event, or change what they gave. */
	setSponsor: async ({ request, params }) => {
		const event = loadEvent(params.id);
		const data = await request.formData();
		const sponsor = sponsorById(String(data.get('sponsorId') ?? ''));
		if (!sponsor) return fail(400, { sponsorError: 'Pick a sponsor' });
		const contribution = String(data.get('contribution') ?? '')
			.trim()
			.replace(/\s+/g, ' ')
			.slice(0, 120);
		const place = Number(data.get('place') ?? '');
		setEventSponsor(
			event.id,
			sponsor.id,
			contribution,
			Number.isInteger(place) && place >= 1 && place <= PRIZE_PLACES ? place : null
		);
		return { sponsorSaved: sponsor.id };
	},
	moveSponsor: async ({ request, params }) => {
		const data = await request.formData();
		moveEventSponsor(
			params.id,
			String(data.get('sponsorId') ?? ''),
			data.get('by') === 'up' ? -1 : 1
		);
		return {};
	},
	removeSponsor: async ({ request, params }) => {
		removeEventSponsor(params.id, String((await request.formData()).get('sponsorId') ?? ''));
		return {};
	},
	/** Email the sponsor their recap. */
	sendRecap: async ({ request, params, url }) => {
		const event = loadEvent(params.id);
		const sponsorId = String((await request.formData()).get('sponsorId') ?? '');
		try {
			return { recapSent: { sponsorId, to: await sendSponsorRecap(url.origin, event, sponsorId) } };
		} catch (err) {
			return fail(400, {
				recapError: { sponsorId, message: err instanceof Error ? err.message : 'Could not send' }
			});
		}
	},
	remove: async ({ request, params }) => {
		const row = await signupOf(request, params.id);
		if (row) db().delete(signups).where(eq(signups.id, row.id)).run();
		return {};
	},
	delete: async ({ params }) => {
		await deleteEvent(params.id);
		redirect(303, '/admin/events');
	}
};
