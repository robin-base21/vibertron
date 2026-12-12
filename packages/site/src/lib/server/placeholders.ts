import sharp from 'sharp';

/** What a page knows of a picture before it loads: its size, and a tiny blurred stand-in. */
export interface Placeholder {
	width: number;
	height: number;
	/** data: URI of a 16 px wide copy (about 150 characters); null for see-through pictures. */
	blur: string | null;
}

// Kept in memory: it takes a few milliseconds per picture, once per start of the server. Only for
// files that never change under their name.
const known = new Map<string, Promise<Placeholder | null>>();

async function make(file: string): Promise<Placeholder | null> {
	const { width, height, hasAlpha } = await sharp(file).metadata();
	if (!width || !height) return null;
	// The stand-in stays behind the picture, so it would show through a see-through one.
	if (hasAlpha && !(await sharp(file).stats()).isOpaque) return { width, height, blur: null };
	const tiny = await sharp(file).resize({ width: 16 }).webp({ quality: 40 }).toBuffer();
	return { width, height, blur: `data:image/webp;base64,${tiny.toString('base64')}` };
}

/** Null when there is no such picture (asked again next time). */
export function placeholderOf(file: string | null): Promise<Placeholder | null> {
	if (!file) return Promise.resolve(null);
	let p = known.get(file);
	if (!p) {
		p = make(file)
			.catch(() => null)
			.then((v) => {
				if (!v) known.delete(file);
				return v;
			});
		known.set(file, p);
	}
	return p;
}
