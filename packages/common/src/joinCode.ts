// Rotating venue join code. The HMAC itself is computed server-side only;
// this module holds the shared window math and alphabet.

/** Default time each code shows; admins can change it in the platform settings. */
export const JOIN_CODE_WINDOW_MS = 120_000;
export const JOIN_CODE_WINDOW_SEC_MIN = 15;
export const JOIN_CODE_WINDOW_SEC_MAX = 30 * 60;
export const JOIN_CODE_LENGTH = 6;
/** No 0/O/1/I to keep codes readable from a TV across a room. */
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function joinCodeWindow(now: number = Date.now(), windowMs = JOIN_CODE_WINDOW_MS): number {
	return Math.floor(now / windowMs);
}

export function windowStart(window: number, windowMs = JOIN_CODE_WINDOW_MS): number {
	return window * windowMs;
}

/** Map arbitrary bytes onto the code alphabet. */
export function bytesToCode(bytes: Uint8Array, length = JOIN_CODE_LENGTH): string {
	let out = '';
	for (let i = 0; i < length; i++) out += JOIN_CODE_ALPHABET[bytes[i]! % JOIN_CODE_ALPHABET.length];
	return out;
}
