import { createHmac } from 'node:crypto';
import { JOIN_CODE_WINDOW_MS, bytesToCode, joinCodeWindow } from 'common';

export function joinCodeFor(secret: string, window: number): string {
	return bytesToCode(createHmac('sha256', secret).update(String(window)).digest());
}

/** Accepts the code of the current and the previous window, for each allowed window length. */
export function verifyJoinCode(secret: string, code: string, now = Date.now(), windowsMs: number[] = [JOIN_CODE_WINDOW_MS]): boolean {
	const normalized = code.trim().toUpperCase();
	return windowsMs.some((ms) => {
		const w = joinCodeWindow(now, ms);
		return normalized === joinCodeFor(secret, w) || normalized === joinCodeFor(secret, w - 1);
	});
}
