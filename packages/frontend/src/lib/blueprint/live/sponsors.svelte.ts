import { SITE_URL } from '$lib/env';

export interface Sponsor {
	name: string;
	contribution: string;
	logo: string | null;
	logoTransparent: boolean;
	/** Their prize is for this place of the final ranking (1 = winner). */
	place: number | null;
}

/**
 * The event's sponsors, from the public site (the event page linked to this event by its id or
 * slug). Asked again every few minutes, so changes in the site's admin show up during the event.
 */
export class SiteSponsors {
	list = $state<Sponsor[]>([]);

	/** Sponsor names by the place their prize is for. */
	prizes = $derived.by(() => {
		const byPlace = new Map<number, string[]>();
		for (const s of this.list)
			if (s.place) byPlace.set(s.place, [...(byPlace.get(s.place) ?? []), s.name]);
		return byPlace;
	});

	/** Starts loading; returns the stop function. */
	start(eventId: string, slug: string): () => void {
		if (!SITE_URL) return () => {};
		const url = `${SITE_URL}/api/sponsors?${new URLSearchParams({ event: eventId, slug })}`;
		let stopped = false;
		const load = async () => {
			try {
				const res = await fetch(url);
				if (!res.ok) return;
				const body = (await res.json()) as { sponsors?: Sponsor[] };
				if (!stopped && Array.isArray(body.sponsors))
					this.list = body.sponsors.map((s) => ({ ...s, place: s.place ?? null }));
			} catch {
				/* the site is unreachable: keep what we have */
			}
		};
		void load();
		const timer = setInterval(load, 5 * 60_000);
		return () => {
			stopped = true;
			clearInterval(timer);
		};
	}
}

/** "Acme", "Acme & Tealco", "Acme, Tealco & Co". */
export const names = (xs: string[]) =>
	xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} & ${xs.at(-1)}`;
