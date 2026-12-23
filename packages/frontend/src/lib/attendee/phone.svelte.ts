import { timeLeft } from 'common';
import type { AttendeeState } from '$lib/stores/attendee.svelte';
import { clock } from '$lib/stores/clock.svelte';
import { noticesFor, type Facts, type NoticeText } from './notices';
import { nextStep, tabsNeedingYou, type StepInput } from './steps';

export interface Notice extends NoticeText {
	id: string;
	at: number;
}

interface Saved {
	facts: Facts | null;
	items: Notice[];
	unread: number;
	/** Station where they tapped "I'm here". */
	arrivedAt: string | null;
}

const KEEP = 30;
const BANNER_MS = 7000;
const TEN_MINUTES = 10 * 60_000;

/** What this phone remembers about the event, and what follows from it: next step, dots, notices. */
export class Phone {
	items: Notice[] = $state([]);
	unread = $state(0);
	/** Shown over the page for a few seconds. */
	banner = $state<Notice | null>(null);
	#arrivedAt = $state<string | null>(null);
	#facts: Facts | null = null;
	#own = new Set<string>();
	#timer: ReturnType<typeof setTimeout> | undefined;
	#key: string;
	#s: AttendeeState;

	constructor(s: AttendeeState) {
		this.#s = s;
		this.#key = `vt-phone:${s.me.id}`;
		try {
			const saved = JSON.parse(localStorage.getItem(this.#key) ?? 'null') as Saved | null;
			if (!saved) return;
			this.items = saved.items;
			this.unread = saved.unread;
			this.#arrivedAt = saved.arrivedAt;
			this.#facts = saved.facts;
		} catch {
			// Storage off or damaged: start fresh.
		}
	}

	#tenLeft = $derived.by(() => {
		const { event } = this.#s.ctx;
		if (event.status !== 'live') return false;
		const left = timeLeft(event, clock.now);
		return left !== null && left > 0 && left <= TEN_MINUTES;
	});

	readonly facts: Facts = $derived.by(() => {
		const s = this.#s;
		const { event, team, stationId } = s.ctx;
		const names = (list: typeof s.accepted) =>
			Object.fromEntries(list.map((p) => [p.id, s.partnerName(p)]));
		return {
			status: event.status,
			phase: s.phase,
			paused: event.pausedAt !== null,
			endsAt: event.endsAt,
			tenLeft: this.#tenLeft,
			me: s.me.status,
			name: s.me.displayName,
			teamId: team?.id ?? null,
			codename: team?.codename ?? null,
			project: s.project?.name ?? null,
			stationId,
			place: stationId ? placeOf(s) : null,
			asking: names(s.incoming),
			paired: names(s.accepted)
		};
	});

	readonly #input: StepInput = $derived.by(() => {
		const s = this.#s;
		const round = s.phase === 'group' || s.phase === 'pitch' ? s.phase : null;
		const ids = round && s.ctx.team ? s.candidates(round) : [];
		const ballot = round ? s.ctx.ballots?.[round] : undefined;
		return {
			status: s.ctx.event.status,
			phase: s.phase,
			me: s.me.status,
			stationId: s.ctx.stationId,
			atStation: this.atStation,
			codename: s.ctx.team?.codename ?? null,
			project: s.project,
			askedBy: s.incoming[0]?.fromName ?? null,
			friends: s.outgoing.length + s.accepted.length,
			needsBallot:
				ids.length > 0 && !(ballot?.length === ids.length && ids.every((id) => ballot.includes(id)))
		};
	});

	readonly step = $derived(nextStep(this.#input));
	readonly dots = $derived(tabsNeedingYou(this.#input));

	get atStation(): boolean {
		return this.#arrivedAt !== null && this.#arrivedAt === this.#s.ctx.stationId;
	}

	arrived() {
		this.#arrivedAt = this.#s.ctx.stationId;
		this.#save();
	}

	/** This person typed this name themselves; don't announce it back to them. */
	own(name: string) {
		this.#own.add(name.trim());
	}

	/** Compare with the last known state (possibly from an earlier visit) and tell what changed. */
	update(next: Facts) {
		const fresh = this.#facts ? noticesFor(this.#facts, next, this.#own) : [];
		this.#facts = next;
		if (fresh.length) {
			const at = Date.now();
			const added = fresh.map((n) => ({ ...n, id: crypto.randomUUID(), at }));
			this.items = [...added.reverse(), ...this.items].slice(0, KEEP);
			this.unread = Math.min(KEEP, this.unread + added.length);
			this.banner = added[0]!;
			clearTimeout(this.#timer);
			this.#timer = setTimeout(() => (this.banner = null), BANNER_MS);
		}
		this.#save();
	}

	dismiss() {
		clearTimeout(this.#timer);
		this.banner = null;
	}

	markRead() {
		this.unread = 0;
		this.#save();
	}

	#save() {
		const saved: Saved = {
			facts: this.#facts,
			items: this.items,
			unread: this.unread,
			arrivedAt: this.#arrivedAt
		};
		try {
			localStorage.setItem(this.#key, JSON.stringify(saved));
		} catch {
			// Storage off or full: notices still work until the page closes.
		}
	}
}

/** "Main Hall, station 03" */
function placeOf(s: AttendeeState): string {
	const area = s.segment?.name ?? s.ctx.team?.segmentId ?? '';
	return s.stationNumber === null
		? area
		: `${area}, station ${String(s.stationNumber).padStart(2, '0')}`;
}
