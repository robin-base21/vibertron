import { topicLabel, type ContactMessage } from '$lib/contact';
import { formatDate, formatTime, paragraphs } from '$lib/format';
import { linkLovableHtml } from '$lib/lovable';
import { nudgeSeats, type NudgeReason } from '$lib/nudge';
import { refundDeadline } from '$lib/refund';
import type { EventRow } from './events';

// Plain, table-based HTML that survives mail clients (inline styles, no SVG, no web fonts), plus a
// text version of every mail. Brand: black on white, one orange accent.
// Light only: the head asks clients not to darken it (Apple Mail, Outlook follow that), and for those
// that recolour anyway (Gmail's apps), nothing depends on black-on-white staying that way: the button
// is orange with a black border and label, the logo has its own white background.

const BRAND = '#ff4929';
const INK = '#121212';

const esc = (s: string) =>
	s.replace(
		/[&<>"']/g,
		(c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
	);

export interface Rendered {
	subject: string;
	html: string;
	text: string;
}

export interface Block {
	/** Paragraph text (escaped here). */
	p?: string;
	/** A paragraph in bold (escaped here). */
	strong?: string;
	/** Someone's own words, line breaks kept (escaped here). */
	quote?: string;
	/** A row of up to three pictures (absolute URLs). */
	images?: { src: string; alt: string }[];
	/** Key/value detail rows. */
	details?: [string, string, string?][];
	button?: { label: string; href: string };
	/** A small heading above the next block. */
	h?: string;
	/** A bulleted list (escaped here). */
	list?: string[];
	/** A centered QR picture (absolute URL) with its code printed under it. */
	qr?: { src: string; code: string; alt: string };
	/** A quiet text link in small print, so it doesn't compete with the button. */
	link?: { before?: string; label: string; href: string; after?: string };
	/** Small print. */
	small?: string;
}

function layout(origin: string, heading: string, blocks: Block[], footer: string): string {
	const body = blocks
		.map((b) => {
			if (b.p)
				return `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:${INK}">${linkLovableHtml(esc(b.p), `color:${INK}`)}</p>`;
			if (b.strong)
				return `<p style="margin:0 0 6px;font-size:18px;line-height:1.4;font-weight:700;color:${INK}">${esc(b.strong)}</p>`;
			if (b.images?.length) {
				const w = Math.floor(100 / b.images.length);
				return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%"><tr>${b.images
					.map(
						(im, i) =>
							`<td width="${w}%" style="padding:0 ${i < b.images!.length - 1 ? 6 : 0}px 0 0;vertical-align:top"><img src="${esc(im.src)}" alt="${esc(im.alt)}" width="100%" style="display:block;width:100%;height:auto;border:2px solid ${INK};border-radius:10px"></td>`
					)
					.join('')}</tr></table>`;
			}
			if (b.quote)
				return `<p style="margin:0 0 20px;padding:2px 0 2px 14px;border-left:4px solid ${BRAND};font-size:16px;line-height:1.5;color:${INK}">${esc(b.quote).replace(/\n/g, '<br>')}</p>`;
			if (b.details)
				return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;border:2px solid ${INK};border-radius:12px">${b.details
					.map(
						([k, v, href], i) =>
							`<tr><td style="padding:10px 14px;${i ? `border-top:1px dashed ${INK};` : ''}font-size:13px;color:#666;width:90px;vertical-align:top">${esc(k)}</td><td style="padding:10px 14px;${i ? `border-top:1px dashed ${INK};` : ''}font-size:15px;color:${INK};font-weight:600">${href ? `<a href="${esc(href)}" style="color:${INK}">${esc(v)}</a>` : esc(v)}</td></tr>`
					)
					.join('')}</table>`;
			if (b.button)
				return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px"><tr><td bgcolor="${BRAND}" style="background:${BRAND};border:2px solid ${INK};border-radius:999px"><a href="${esc(b.button.href)}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:700;color:${INK};text-decoration:none">${esc(b.button.label)}</a></td></tr></table>`;
			if (b.h)
				return `<p style="margin:8px 0 8px;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${INK}">${esc(b.h)}</p>`;
			if (b.list?.length)
				return `<ul style="margin:0 0 20px;padding:0 0 0 20px;font-size:16px;line-height:1.6;color:${INK}">${b.list.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>`;
			if (b.qr)
				return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;border:2px solid ${INK};border-radius:16px"><tr><td align="center" style="padding:20px 12px 16px"><img src="${esc(b.qr.src)}" alt="${esc(b.qr.alt)}" width="200" height="200" style="display:block;width:200px;height:200px;border:0"><p style="margin:12px 0 0;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:22px;font-weight:700;letter-spacing:0.12em;color:${INK}">${esc(b.qr.code)}</p></td></tr></table>`;
			if (b.link)
				return `<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#666">${b.link.before ? `${esc(b.link.before)} ` : ''}<a href="${esc(b.link.href)}" style="color:${INK};text-decoration:underline">${esc(b.link.label)}</a>${b.link.after ? ` ${esc(b.link.after)}` : ''}</p>`;
			if (b.small)
				return `<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#666">${esc(b.small)}</p>`;
			return '';
		})
		.join('');
	return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<style>:root{color-scheme:light only;supported-color-schemes:light only}</style></head>
<body bgcolor="#f4f1ea" style="margin:0;padding:0;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border:2px solid ${INK};border-radius:20px">
<tr><td style="padding:24px 28px 8px"><a href="${esc(origin)}"><img src="${esc(origin)}/brand/ourbusan-vibe-wordmark-email.png?v=2" width="160" height="44" alt="OurBusan.vibe" style="display:block;border:0;background:#ffffff"></a></td></tr>
<tr><td style="padding:12px 28px 0"><div style="height:6px;width:56px;background:${BRAND};border-radius:3px"></div></td></tr>
<tr><td style="padding:16px 28px 12px"><h1 style="margin:0 0 18px;font-size:26px;line-height:1.2;color:${INK}">${esc(heading)}</h1>${body}</td></tr>
</table>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#777">${footer}</p>
</td></tr></table></body></html>`;
}

function plain(heading: string, blocks: Block[], footer: string): string {
	const lines = [heading, ''];
	for (const b of blocks) {
		if (b.p) lines.push(b.p, '');
		if (b.strong) lines.push(b.strong);
		if (b.quote) lines.push(b.quote, '');
		if (b.details) {
			for (const [k, v, href] of b.details) lines.push(`${k}: ${v}${href ? ` (${href})` : ''}`);
			lines.push('');
		}
		if (b.button) lines.push(`${b.button.label}: ${b.button.href}`, '');
		if (b.h) lines.push(b.h.toUpperCase());
		if (b.list?.length) lines.push(...b.list.map((li) => `- ${li}`), '');
		if (b.qr) lines.push(`Check-in code: ${b.qr.code}`, '');
		if (b.link)
			lines.push(
				[b.link.before, `${b.link.label}: ${b.link.href}`, b.link.after].filter(Boolean).join(' '),
				''
			);
		if (b.small) lines.push(b.small, '');
	}
	lines.push('--', footer.replace(/<[^>]+>/g, ''));
	return lines.join('\n');
}

export function render(
	origin: string,
	subject: string,
	heading: string,
	blocks: Block[],
	footer = 'OurBusan.vibe · Busan, Korea. You get this email because you signed up on our site.'
): Rendered {
	return {
		subject,
		html: layout(origin, heading, blocks, esc(footer)),
		text: plain(heading, blocks, footer)
	};
}

/** `price: false`: leave out the price (a seat that costs them nothing). */
function eventDetails(origin: string, e: EventRow, o: { price?: boolean } = {}): Block {
	const rows: [string, string, string?][] = [['Event', e.name, `${origin}/events/${e.slug}`]];
	rows.push([
		'When',
		`${formatDate(e.startsAt)}${e.startsAt ? `, ${formatTime(e.startsAt)}` : ''}${e.endsAt ? ` – ${formatTime(e.endsAt)}` : ''}`
	]);
	if (e.venue) rows.push(['Where', e.venue, e.venueUrl ?? undefined]);
	if (e.priceNote && o.price !== false) rows.push(['Price', e.priceNote]);
	return { details: rows };
}

const at = (d: Date) => `${formatTime(d)} on ${formatDate(d)}`;

/** Step 1: confirm the address (also the link to continue on any device). */
export function confirmMail(
	origin: string,
	e: EventRow,
	o: { name: string; link: string; holdUntil: Date | null; waitlist: boolean }
): Rendered {
	return render(origin, `Confirm your email for ${e.name}`, `Hi ${o.name}, confirm your email`, [
		{
			p: o.waitlist
				? `You're on the waitlist for ${e.name}. Confirm your email so we can reach you when a seat opens up.`
				: `Tap the button to confirm your email and keep your seat at ${e.name}.${o.holdUntil ? ` We hold it for you until ${at(o.holdUntil)}.` : ''}`
		},
		{ button: { label: 'Confirm my email', href: o.link } },
		eventDetails(origin, e),
		{
			small:
				'The button also opens your signup on any device, so you can finish the remaining questions there.'
		},
		{ small: "Didn't sign up? Ignore this email and the seat is released." }
	]);
}

/** The one reminder an unfinished signup can get (sent by an admin). */
export function nudgeMail(
	origin: string,
	e: EventRow,
	o: {
		name: string;
		link: string;
		cancelLink: string;
		reason: NudgeReason;
		/** Their seat is held until then; null: the hold ran out. */
		heldUntil: Date | null;
		/** Free seats besides theirs; null: no limit. */
		left: number | null;
	}
): Rendered {
	const seats = nudgeSeats({
		heldUntil: o.heldUntil && at(o.heldUntil),
		left: o.left,
		capacity: e.capacity
	});
	const missing = {
		confirm: 'your email isn’t confirmed yet.',
		steps: `a few questions${e.depositAmount === null ? '' : ' and the deposit'} are left.`,
		deposit: 'just the deposit is left.'
	}[o.reason];
	const title = seats.full ? 'Your signup isn’t finished yet' : 'Your seat isn’t locked in yet';
	return render(
		origin,
		`${title}: ${e.name}`,
		`Hi ${o.name}, ${title[0]!.toLowerCase()}${title.slice(1)}`,
		[
			{
				p: `We’ve got your signup for ${e.name}, but it’s not complete${
					// On the waitlist no deposit is due.
					seats.full && o.reason !== 'confirm' ? '.' : `: ${missing}`
				}`
			},
			...(seats.strong ? [{ strong: seats.strong }] : []),
			{ p: seats.text },
			{
				button: {
					label: seats.full
						? 'Join the waitlist'
						: o.reason === 'confirm'
							? 'Confirm and lock in my seat'
							: 'Lock in my seat',
					href: o.link
				}
			},
			eventDetails(origin, e),
			{
				link: {
					before: 'Can’t make it after all?',
					label: 'Cancel your signup',
					href: o.cancelLink,
					after: o.heldUntil ? 'so someone else gets the seat.' : undefined
				}
			},
			...(o.reason === 'confirm'
				? [{ small: 'Didn’t sign up? Ignore this email; nothing happens without the link.' }]
				: [])
		]
	);
}

/** The day before: when, where, what to bring and the check-in QR. */
export function dayBeforeMail(
	origin: string,
	e: EventRow,
	o: {
		name: string;
		ticketLink: string;
		cancelLink: string;
		qrSrc: string;
		code: string;
		bring: string[];
		/** Their coupon (a paid deposit), if the event has one. */
		coupon?: string | null;
	}
): Rendered {
	return render(origin, `See you tomorrow: ${e.name}`, `See you tomorrow, ${o.name}!`, [
		{ p: `Here’s everything for ${e.name} tomorrow.` },
		eventDetails(origin, e),
		...(o.bring.length ? [{ h: 'What to bring' }, { list: o.bring }] : []),
		{ h: 'Your check-in code' },
		{ p: 'Show this at the door and we’ll check you in.' },
		{ qr: { src: o.qrSrc, code: o.code, alt: `Check-in QR code ${o.code}` } },
		...(o.coupon
			? [{ p: `Your ticket also has a coupon: ${o.coupon}. Show the same QR code to use it.` }]
			: []),
		{ button: { label: 'Show my ticket', href: o.ticketLink } },
		{
			link: {
				before: 'Can’t make it after all?',
				label: 'Cancel your signup',
				href: o.cancelLink,
				after: 'so someone on the waitlist gets your seat.'
			}
		}
	]);
}

/**
 * Filling the event on the day: an unfinished signup gets a seat, with nothing to confirm or pay.
 * `note`: the organiser's own words (paragraphs).
 */
export function filledMail(
	origin: string,
	e: EventRow,
	o: {
		name: string;
		note: string;
		ticketLink: string;
		cancelLink: string;
		qrSrc: string;
		code: string;
		bring: string[];
	}
): Rendered {
	return render(origin, `Your seat at ${e.name}`, `You’re in, ${o.name}!`, [
		...paragraphs(o.note).map((p) => ({ p })),
		eventDetails(origin, e, { price: false }),
		...(o.bring.length ? [{ h: 'What to bring' }, { list: o.bring }] : []),
		{ h: 'Your check-in code' },
		{ qr: { src: o.qrSrc, code: o.code, alt: `Check-in QR code ${o.code}` } },
		{ button: { label: 'Show my ticket', href: o.ticketLink } },
		{
			link: {
				before: 'Can’t make it?',
				label: 'Cancel your seat',
				href: o.cancelLink,
				after: 'so someone else can have it.'
			}
		}
	]);
}

/** Filling the event on the day: picked, but no seat left. `note`: the organiser's own words. */
export function fillWaitMail(
	origin: string,
	e: EventRow,
	o: { name: string; note: string; cancelLink: string }
): Rendered {
	return render(origin, `You’re on the waitlist: ${e.name}`, `You’re on the waitlist, ${o.name}`, [
		...paragraphs(o.note).map((p) => ({ p })),
		eventDetails(origin, e, { price: false }),
		{
			link: {
				before: 'Can’t come?',
				label: 'Cancel your signup',
				href: o.cancelLink,
				after: 'so we know not to wait for you.'
			}
		}
	]);
}

/** Someone entered an address that already has a signup: the link to continue it. */
export function resumeMail(
	origin: string,
	e: EventRow,
	o: { name: string; link: string }
): Rendered {
	return render(origin, `Your signup for ${e.name}`, `Hi ${o.name}, here's your signup`, [
		{
			p: `Someone (hopefully you) started signing up for ${e.name} with this email, which already has a signup. Use the button to open it.`
		},
		{ button: { label: 'Open my signup', href: o.link } },
		{ small: 'Not you? Ignore this email; nothing changes without the link.' }
	]);
}

/** Every step done (and email confirmed). */
export function doneMail(
	origin: string,
	e: EventRow,
	o: { name: string; link: string; waitlist: boolean; depositPending: boolean }
): Rendered {
	if (o.waitlist)
		return render(
			origin,
			`You're on the waitlist: ${e.name}`,
			`You're on the waitlist, ${o.name}`,
			[
				{ p: `${e.name} is full right now. We'll email you as soon as a seat opens up.` },
				eventDetails(origin, e),
				{ button: { label: 'View my signup', href: o.link } }
			]
		);
	const blocks: Block[] = [
		{ p: `Your seat at ${e.name} is confirmed. We can't wait to see what you build.` },
		eventDetails(origin, e)
	];
	if (o.depositPending)
		blocks.push({
			p: "We'll check your deposit and mark it as received; no need to do anything else."
		});
	if (e.startsAt)
		blocks.push({
			button: { label: 'Add to calendar', href: `${origin}/events/${e.slug}/calendar.ics` }
		});
	const refundBy = e.depositAmount === null ? null : refundDeadline(e.startsAt, e.refundDays);
	blocks.push({
		small: `Can't make it after all? Cancel your signup (one tap), so someone on the waitlist gets your seat${refundBy ? `; cancel by ${at(refundBy)} and you get your deposit back` : ''}: ${o.link}`
	});
	return render(origin, `You're in: ${e.name}`, `You're in, ${o.name}!`, blocks);
}

/** An admin moved them off the waitlist. */
export function promotedMail(
	origin: string,
	e: EventRow,
	o: { name: string; link: string; depositDue: boolean; holdUntil: Date | null }
): Rendered {
	return render(origin, `A seat opened up: ${e.name}`, `Good news, ${o.name}: a seat opened up`, [
		{
			p: o.depositDue
				? `You're off the waitlist for ${e.name}. To keep the seat, send the deposit${o.holdUntil ? ` by ${at(o.holdUntil)}` : ''}.`
				: `You're off the waitlist: your seat at ${e.name} is confirmed.`
		},
		{ button: { label: o.depositDue ? 'Pay the deposit' : 'View my signup', href: o.link } },
		eventDetails(origin, e)
	]);
}

/** An admin marked the deposit as received. */
export function paidMail(origin: string, e: EventRow, o: { name: string; link: string }): Rendered {
	return render(origin, `Payment received: ${e.name}`, `Thanks, ${o.name}, we got your payment`, [
		{ p: `Your deposit for ${e.name} is in and your seat is confirmed.` },
		eventDetails(origin, e),
		{ button: { label: 'View my signup', href: o.link } }
	]);
}

/** Adds the unsubscribe link at the end of the footer (which must be `footer`). */
function withUnsubscribe(r: Rendered, footer: string, unsubscribe: string): Rendered {
	const link = `<a href="${esc(unsubscribe)}" style="color:#777">Unsubscribe</a>`;
	return {
		...r,
		html: r.html.replace(`${esc(footer)}</p>`, () => `${esc(footer)} ${link}</p>`),
		text: `${r.text}\nUnsubscribe: ${unsubscribe}`
	};
}

/** An invite to someone from an uploaded list. */
export function inviteMail(
	origin: string,
	e: EventRow,
	o: {
		name: string | null;
		/** Ends "You get this because ...". */
		reason: string;
		/** A personal line from the organiser, instead of the standard one. */
		note: string;
		unsubscribe: string;
	}
): Rendered {
	const footer = `OurBusan.vibe · Busan, Korea. You get this because ${o.reason}.`;
	const note = paragraphs(o.note);
	const r = render(
		origin,
		`You’re invited: ${e.name}`,
		o.name ? `Hi ${o.name}, you’re invited` : 'You’re invited',
		[
			...(note.length
				? note.map((p) => ({ p }))
				: [{ p: 'We’re hosting another build event in Busan, and we’d love to have you there.' }]),
			...(e.tagline ? [{ p: e.tagline }] : []),
			eventDetails(origin, e),
			{ button: { label: 'Save my seat', href: `${origin}/events/${e.slug}/signup` } }
		],
		footer
	);
	return withUnsubscribe(r, footer, o.unsubscribe);
}

/** Admin announcement of a new event to the subscriber list. */
export function announceMail(origin: string, e: EventRow, unsubscribe: string): Rendered {
	const intro = paragraphs(e.description)[0];
	const footer =
		'OurBusan.vibe · Busan, Korea. You get this because you asked to hear about new events.';
	const r = render(
		origin,
		`New event: ${e.name}`,
		e.name,
		[
			...(e.tagline ? [{ p: e.tagline }] : []),
			eventDetails(origin, e),
			...(intro ? [{ p: intro.length > 400 ? `${intro.slice(0, 400).trimEnd()}…` : intro }] : []),
			{ button: { label: 'Save my seat', href: `${origin}/events/${e.slug}/signup` } }
		],
		footer
	);
	return withUnsubscribe(r, footer, unsubscribe);
}

/** What happens to a deposit on cancellation: due back, too late, no rule (ask), or nothing paid. */
export type Refund = 'due' | 'late' | 'ask' | null;

const won = (n: number | null) => (n === null ? 'deposit' : `₩${n.toLocaleString('en-US')}`);

/** The person cancelled. */
export function cancelledMail(
	origin: string,
	e: EventRow,
	o: { name: string; link: string; refund: Refund; contact: string | null }
): Rendered {
	return render(origin, `Cancelled: ${e.name}`, `Your signup is cancelled, ${o.name}`, [
		{
			p: `You're no longer signed up for ${e.name}, and your seat went back to the pool. Thanks for letting us know.`
		},
		...(o.refund === 'due'
			? [
					{
						p: o.contact
							? `You get your ${won(e.depositAmount)} deposit back: email ${o.contact} to claim it (include your bank details).`
							: `You get your ${won(e.depositAmount)} deposit back; we'll get in touch.`
					}
				]
			: o.refund === 'late'
				? [
						{
							p: `You cancelled after the refund deadline (${e.refundDays} days before the event), so the deposit isn't refunded.`
						}
					]
				: o.refund === 'ask'
					? [
							{
								p: o.contact
									? `About your deposit: email ${o.contact}.`
									: "About your deposit: we'll get in touch to sort it out."
							}
						]
					: []),
		{ p: 'Changed your mind?' },
		{ button: { label: 'Sign up again', href: o.link } }
	]);
}

/** To the organisers: someone cancelled. */
export function organiserCancelledMail(
	origin: string,
	e: EventRow,
	o: { name: string; email: string; refund: Refund; waitlist: string[]; adminUrl: string }
): Rendered {
	return render(
		origin,
		`Cancellation: ${o.name} · ${e.name}`,
		`${o.name} cancelled`,
		[
			{ p: `${o.name} (${o.email}) cancelled their signup for ${e.name}.` },
			...(o.refund === 'due'
				? [
						{
							p: `Refund due: they cancelled in time. Send back the ${won(e.depositAmount)} deposit, then mark it refunded in the admin.`
						}
					]
				: o.refund === 'late'
					? [{ p: 'They had paid, but cancelled after the refund deadline: no refund.' }]
					: o.refund === 'ask'
						? [
								{
									p: 'They had paid or sent a deposit (no refund rule set): decide about the refund.'
								}
							]
						: []),
			...(o.waitlist.length
				? [
						{
							p: `On the waitlist: ${o.waitlist.join(', ')}. Give one of them the seat in the admin.`
						}
					]
				: []),
			{ button: { label: 'Open the signups', href: o.adminUrl } }
		],
		'OurBusan.vibe admin notification.'
	);
}

/** To the organisers: a message from the contact form (replies go to the sender). */
export function contactMail(origin: string, m: ContactMessage): Rendered {
	return render(
		origin,
		`Message from ${m.name}: ${topicLabel(m.topic)}`,
		`${m.name} wrote to us`,
		[
			{ quote: m.message },
			{
				details: [
					['Name', m.name],
					['Email', m.email, `mailto:${m.email}`],
					['About', topicLabel(m.topic)]
				]
			},
			{ p: 'Reply to this email to answer them.' },
			{ button: { label: 'Open the messages', href: `${origin}/admin/messages` } }
		],
		'OurBusan.vibe admin notification.'
	);
}

/** An email as an admin checks it in the browser: the subject on top, then the email. */
export const previewPage = (r: Rendered) =>
	new Response(
		r.html.replace(
			/<body[^>]*>/,
			(body) =>
				`${body}<p style="margin:0;padding:12px 20px;background:${INK};color:#ffffff;font-size:14px">Preview · Subject: <strong>${esc(r.subject)}</strong></p>`
		),
		{ headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
	);

/** After the event: please fill out the feedback survey. `note`: the organiser's words. */
export function surveyMail(
	origin: string,
	e: EventRow,
	o: { name: string; note: string; surveyUrl: string }
): Rendered {
	return render(
		origin,
		`How was ${e.name}?`,
		`How was it, ${o.name}?`,
		[
			...paragraphs(o.note).map((p) => ({ p })),
			{ button: { label: 'Fill out the survey', href: o.surveyUrl } },
			{ small: 'Your answers go to the organisers and help shape the next event.' }
		],
		`OurBusan.vibe · Busan, Korea. You get this because you signed up for ${e.name}.`
	);
}
