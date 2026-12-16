import { z } from 'zod';

// Reading an email list: a CSV export (Google Forms, Luma, Excel, ...) or addresses pasted from
// anywhere. Runs in the browser for the check while typing, and again on the server when saving.

export const CONTACTS_MAX = 2000;
export const CONTACTS_TEXT_MAX = 1_000_000;
export const INVITE_NOTE_MAX = 600;
export const REASON_MAX = 160;

export interface Contact {
	email: string;
	name: string | null;
}
export interface ParsedContacts {
	contacts: Contact[];
	/** What looked like an address but isn't a valid one. */
	invalid: string[];
	/** Addresses that were in there more than once. */
	repeated: number;
	/** Addresses with a likely typing mistake, and what was probably meant. */
	typos: { email: string; meant: string }[];
}

const Email = z.email().max(200);

/** Splits CSV-like text; quoted cells may hold separators and line breaks. */
function rowsOf(text: string): string[][] {
	const firstLine = text.split(/\r?\n/, 1)[0]!;
	const count = (c: string) => firstLine.split(c).length;
	const sep = [',', ';', '\t'].reduce((a, b) => (count(b) > count(a) ? b : a));
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	const endCell = () => {
		row.push(cell.trim());
		cell = '';
	};
	const endRow = () => {
		endCell();
		if (row.some(Boolean)) rows.push(row);
		row = [];
	};
	for (let i = 0; i < text.length; i++) {
		const c = text[i]!;
		if (quoted) {
			if (c !== '"') cell += c;
			else if (text[i + 1] === '"') cell += text[++i];
			else quoted = false;
		} else if (c === '"' && !cell.trim()) quoted = true;
		else if (c === sep) endCell();
		else if (c === '\n') endRow();
		else cell += c;
	}
	endRow();
	return rows;
}

const EMAIL_HEADER = /e-?mail|이메일|메일/i;
const NAME_HEADER = /name|이름|성함|성명/i;
/** Columns with "name" in them that aren't the person's. */
const OTHER_NAME = /company|team|user|event|file|project|org|last|family|회사|팀|행사/i;

const cleanName = (s: string | undefined) => {
	const name = (s ?? '')
		.replace(/^['"\s]+|['"\s,]+$/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	// Dates, numbers and whole sentences aren't names.
	return name && name.length <= 60 && /\p{L}/u.test(name) && !/[\d@/\\<>]/.test(name) ? name : null;
};

const DOMAINS = [
	'gmail.com',
	'naver.com',
	'daum.net',
	'hanmail.net',
	'kakao.com',
	'nate.com',
	'hotmail.com',
	'outlook.com',
	'yahoo.com',
	'icloud.com'
];
/** Real mail services one letter away from those. */
const REAL = new Set([...DOMAINS, 'mail.com', 'ymail.com', 'email.com', 'nate.net', 'gmx.com']);

/** One letter missing, added, changed, or two swapped. */
function oneOff(a: string, b: string): boolean {
	if (a === b || Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && a[i] === b[i]) i++;
	return (
		a.slice(i + 1) === b.slice(i + 1) ||
		a.slice(i + 1) === b.slice(i) ||
		a.slice(i) === b.slice(i + 1) ||
		(a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
	);
}

/** "ana@gmaik.com" → "ana@gmail.com"; null when it looks fine. */
export function likelyMeant(email: string): string | null {
	const at = email.lastIndexOf('@');
	const domain = email.slice(at + 1).toLowerCase();
	if (REAL.has(domain)) return null;
	const meant = DOMAINS.find((d) => oneOff(domain, d));
	return meant ? `${email.slice(0, at)}@${meant}` : null;
}

export function parseContacts(text: string): ParsedContacts {
	const rows = rowsOf(text.replace(/^﻿/, ''));
	const header =
		rows[0] && !rows[0].some((c) => c.includes('@')) && rows[0].some((c) => EMAIL_HEADER.test(c))
			? rows.shift()!
			: null;
	const nameAt =
		header?.findIndex((h) => NAME_HEADER.test(h) && !OTHER_NAME.test(h) && !EMAIL_HEADER.test(h)) ??
		-1;
	const emailAt = header?.findIndex((h) => EMAIL_HEADER.test(h)) ?? -1;

	const found = new Map<string, Contact>();
	const invalid: string[] = [];
	let repeated = 0;
	const add = (raw: string, name: string | null) => {
		const parsed = Email.safeParse(raw.toLowerCase());
		if (!parsed.success) {
			invalid.push(raw.slice(0, 80));
			return;
		}
		const seen = found.get(parsed.data);
		if (seen) {
			repeated++;
			seen.name ??= name;
		} else found.set(parsed.data, { email: parsed.data, name });
	};

	for (const row of rows) {
		if (header) {
			// Only the email column: other answers may mention someone else's address.
			const raw = row[emailAt];
			if (raw) add(raw, nameAt < 0 ? null : cleanName(row[nameAt]));
			continue;
		}
		const withEmail = row.filter((c) => c.includes('@'));
		const alone = withEmail.length === 1;
		for (const cell of withEmail) {
			// "Ana Kim <ana@example.com>", "ana@example.com", or several with spaces between.
			const named = /^([^<>@]*)<\s*([^<>]+?)\s*>$/.exec(cell);
			if (named) add(named[2]!, cleanName(named[1]));
			else {
				const words = cell.split(/\s+/).filter((w) => w.includes('@'));
				const beside = alone && words.length === 1;
				for (const w of words)
					add(
						w.replace(/^[<('"]+|[>)'",;.]+$/g, ''),
						beside
							? (cleanName(cell.replace(w, '')) ??
									row
										.filter((c) => c !== cell)
										.map(cleanName)
										.find((n) => n !== null) ??
									null)
							: null
					);
			}
		}
	}
	const contacts = [...found.values()];
	return {
		contacts,
		invalid,
		repeated,
		typos: contacts.flatMap(({ email }) => {
			const meant = likelyMeant(email);
			return meant ? [{ email, meant }] : [];
		})
	};
}

/** The text of a list file. Excel in Korea saves CSVs as EUC-KR (CP949), so that is tried too. */
export function decodeList(bytes: Uint8Array): string {
	if (bytes[0] === 0x50 && bytes[1] === 0x4b)
		throw new Error('That’s an Excel or Numbers file. Save it as CSV first, then pick that file.');
	if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('euc-kr').decode(bytes);
	}
}

/** Why someone on a list would (not) get an invite to an event. */
export type InviteState = 'ready' | 'signedup' | 'invited' | 'unsubscribed';

export const INVITE_LEFT_OUT: Record<Exclude<InviteState, 'ready'>, string> = {
	signedup: 'already signed up',
	invited: 'already emailed about it',
	unsubscribed: 'unsubscribed'
};
