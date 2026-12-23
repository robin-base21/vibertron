/**
 * Which organiser announcements this phone has seen: the time of the newest one seen, kept across
 * reloads. A time rather than an id, so older ones stay seen when the newest is taken back.
 */
export class Announced {
	seen = $state(0);
	#key: string;

	constructor(eventId: string) {
		this.#key = `vibertron:announcement:${eventId}`;
		try {
			this.seen = Number(localStorage.getItem(this.#key) ?? 0);
		} catch {
			this.seen = 0;
		}
	}

	/** Everything up to `time` counts as seen. */
	mark(time: number) {
		if (time <= this.seen) return;
		this.seen = time;
		try {
			localStorage.setItem(this.#key, String(time));
		} catch {
			// Private mode: it just shows as new again after a reload.
		}
	}
}
