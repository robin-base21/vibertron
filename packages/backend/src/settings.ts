import { JOIN_CODE_WINDOW_MS, type PlatformSettingsDTO, type UpdateSettingsBody } from 'common';
import { eq } from 'drizzle-orm';
import type { DB } from './db';
import { settings } from './db/schema';

/** Stored under the 'platform' key. `previous` lets codes shown just before a change keep working. */
interface Stored {
	joinCodeWindowSec: number;
	previous?: { joinCodeWindowSec: number; until: number };
}

const DEFAULTS: Stored = { joinCodeWindowSec: JOIN_CODE_WINDOW_MS / 1000 };

function load(db: DB): Stored {
	const row = db.select().from(settings).where(eq(settings.key, 'platform')).get();
	return row ? { ...DEFAULTS, ...(JSON.parse(row.value) as Partial<Stored>) } : DEFAULTS;
}

export function platformSettings(db: DB): PlatformSettingsDTO {
	return { joinCodeWindowSec: load(db).joinCodeWindowSec };
}

export function updatePlatformSettings(db: DB, body: UpdateSettingsBody, now = Date.now()): PlatformSettingsDTO {
	const old = load(db);
	const next: Stored = { joinCodeWindowSec: body.joinCodeWindowSec };
	if (old.joinCodeWindowSec !== next.joinCodeWindowSec) {
		// A code on screen at the switch stays valid as long as it would have (current + previous window).
		next.previous = { joinCodeWindowSec: old.joinCodeWindowSec, until: now + 2 * old.joinCodeWindowSec * 1000 };
	} else if (old.previous && old.previous.until > now) {
		next.previous = old.previous;
	}
	const value = JSON.stringify(next);
	db.insert(settings)
		.values({ key: 'platform', value, updatedAt: new Date(now) })
		.onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date(now) } })
		.run();
	return platformSettings(db);
}

/** Window lengths a join code may come from right now: the current one, plus the old one just after a change. */
export function joinCodeWindowsMs(db: DB, now = Date.now()): number[] {
	const s = load(db);
	const out = [s.joinCodeWindowSec * 1000];
	if (s.previous && s.previous.until > now) out.push(s.previous.joinCodeWindowSec * 1000);
	return out;
}
