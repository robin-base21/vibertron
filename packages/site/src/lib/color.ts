/** Our orange (--color-brand), for sponsors without a colour of their own. */
export const BRAND_COLOR = '#ff4929';
const INK = '#121212';

/** "#RRGGBB", "rrggbb" or "#rgb" as "#rrggbb"; null when it isn't a colour. */
export function parseColor(text: string): string | null {
	const hex = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(text.trim())?.[1]?.toLowerCase();
	if (!hex) return null;
	return `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}`;
}

/** WCAG relative luminance of "#rrggbb". */
function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string): number {
	const [x, y] = [luminance(a), luminance(b)];
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Whether white reads better than our black on this colour. */
export const needsWhiteText = (hex: string) => contrast(hex, '#ffffff') > contrast(hex, INK);
