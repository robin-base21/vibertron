import satori from 'satori';
import sharp from 'sharp';
import { read } from '$app/server';
import bold from '$lib/assets/og/ElmsSans-Bold.ttf';
import medium from '$lib/assets/og/ElmsSans-Medium.ttf';
import display from '$lib/assets/og/LilitaOne-Regular.ttf';
import hangul from '$lib/assets/og/NotoSansKR-Bold-hangul.woff';
import { needsWhiteText } from '$lib/color';
import mark from '../../../static/favicon.svg?raw';
import wordmark from '../../../static/brand/ourbusan-vibe-wordmark-black-orange.svg?raw';

// Draws the pictures chat apps show for a link (1200 × 630): satori lays the card out and turns the
// text into shapes, sharp makes the JPEG. What goes on each card is decided in social.ts.

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
/** Raise it when the design changes: every picture is drawn again, under a new address. */
export const OG_DESIGN = 1;

/** The right-hand side of a card. Files are paths on disk; unreadable ones are left out. */
export type OgArt =
	| { kind: 'mark' }
	/** One whole picture, never cropped (a flyer). */
	| { kind: 'poster'; file: string }
	/** Fills the card, behind the text. */
	| { kind: 'photo'; file: string }
	| { kind: 'pictures'; files: string[] }
	/** Null file: the name is written out. */
	| { kind: 'logos'; logos: { name: string; file: string | null }[] }
	| { kind: 'dates'; dates: { month: string; day: string; name: string }[] };

export interface OgCard {
	sticker: string;
	headline: string;
	/** Short facts under the headline (date, place). */
	lines: string[];
	art: OgArt;
	/** Background, "#rrggbb"; left out: our orange. */
	color?: string;
}

const INK = '#121212';
const BRAND = '#ff4929';
const BAR = 92;
const BODY = OG_HEIGHT - BAR;
const PAD = 64;

interface Node {
	type: string;
	props: Record<string, unknown>;
}
type Child = Node | string | null;
const box = (style: Record<string, unknown>, ...children: Child[]): Node => ({
	type: 'div',
	props: {
		style: { display: 'flex', boxSizing: 'border-box', ...style },
		children: children.filter((c) => c !== null)
	}
});
const picture = (src: string, width: number, height: number, style = {}): Node => ({
	type: 'img',
	props: { src, width, height, style }
});

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

/** The fonts have no emoji, and an unknown sign would show as an empty box. */
const plain = (s: string) =>
	s
		.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}️‍]/gu, '')
		.replace(/\s+/g, ' ')
		.trim();

/** Cut at a word where possible. */
export function shorten(s: string, max: number): string {
	if (s.length <= max) return s;
	const cut = s.slice(0, max - 1);
	const space = cut.lastIndexOf(' ');
	return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,:;–-]+$/, '')}…`;
}

/** Long headlines get smaller. Hangul is about twice as wide as Latin letters. */
export function headlineSize(text: string, narrow: boolean): number {
	const width = [...text].reduce((n, c) => n + (/[ᄀ-ᇿ㄰-￯]/.test(c) ? 1.8 : 1), 0);
	const steps: [number, number][] = narrow
		? [
				[18, 88],
				[34, 72],
				[56, 60],
				[Infinity, 48]
			]
		: [
				[26, 104],
				[48, 88],
				[76, 68],
				[Infinity, 54]
			];
	return steps.find(([max]) => width <= max)![1];
}

let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 500 | 700 | 400; style: 'normal' }[]>;
const loadFonts = () =>
	(fonts ??= Promise.all(
		(
			[
				['Elms', medium, 500],
				['Elms', bold, 700],
				['Lilita', display, 400],
				['Hangul', hangul, 700]
			] as const
		).map(async ([name, file, weight]) => ({
			name,
			data: await read(file).arrayBuffer(),
			weight,
			style: 'normal' as const
		}))
	));

interface Loaded {
	src: string;
	width: number;
	height: number;
}

/** A file scaled to fit (or cover) a box, ready to embed; null when it can't be read. */
async function load(
	file: string,
	width: number,
	height: number,
	how: 'inside' | 'cover'
): Promise<Loaded | null> {
	try {
		const img = sharp(file, { limitInputPixels: 50_000_000 })
			.rotate()
			.resize({ width, height, fit: how });
		const { data, info } = await (
			how === 'cover' ? img.flatten().jpeg({ quality: 90 }) : img.png()
		).toBuffer({ resolveWithObject: true });
		return {
			src: `data:image/${how === 'cover' ? 'jpeg' : 'png'};base64,${data.toString('base64')}`,
			width: info.width,
			height: info.height
		};
	} catch (err) {
		console.error(`[og] can't read ${file}:`, err instanceof Error ? err.message : err);
		return null;
	}
}

/** Thick border and a hard shadow, like the cards on the site. */
const framed = (width: number, height: number, tilt: number, child: Node) =>
	box(
		{
			position: 'relative',
			width: width + 12,
			height: height + 12,
			transform: `rotate(${tilt}deg)`
		},
		box({
			position: 'absolute',
			left: 12,
			top: 12,
			width: width + 12,
			height: height + 12,
			borderRadius: 24,
			background: INK
		}),
		box(
			{
				position: 'absolute',
				left: 0,
				top: 0,
				width: width + 12,
				height: height + 12,
				borderRadius: 24,
				border: `6px solid ${INK}`,
				background: '#ffffff',
				overflow: 'hidden',
				alignItems: 'center',
				justifyContent: 'center'
			},
			child
		)
	);

const markArt = () =>
	box(
		{
			width: 290,
			height: 290,
			borderRadius: 145,
			border: `7px solid ${INK}`,
			background: '#ffffff',
			alignItems: 'center',
			justifyContent: 'center'
		},
		picture(svgUri(mark), 180, 180)
	);

/** The drawn right-hand side and how wide it is. */
async function drawArt(art: OgArt): Promise<{ node: Node; width: number }> {
	const fallback = () => ({ node: markArt(), width: 290 });
	switch (art.kind) {
		case 'poster': {
			const p = await load(art.file, 470, 420, 'inside');
			if (!p) return fallback();
			return {
				node: framed(p.width, p.height, 2, picture(p.src, p.width, p.height)),
				width: p.width + 30
			};
		}
		case 'pictures': {
			const pics = (
				await Promise.all(art.files.slice(0, 3).map((f) => load(f, 320, 168, 'cover')))
			).filter((p) => p !== null);
			if (!pics.length) return fallback();
			const tilts = [-3, 2, -2];
			// Overlapping a little, so three fit above the bar.
			const step = pics.length === 3 ? 150 : 200;
			return {
				node: box(
					{ position: 'relative', width: 420, height: 192 + step * (pics.length - 1) },
					...pics.map((p, i) =>
						box(
							{ position: 'absolute', top: i * step, left: i % 2 ? 80 : 0 },
							framed(p.width, p.height, tilts[i]!, picture(p.src, p.width, p.height))
						)
					)
				),
				width: 430
			};
		}
		case 'logos': {
			const shown = art.logos.slice(0, 6);
			if (!shown.length) return fallback();
			const one = shown.length === 1;
			const cols = shown.length <= 3 ? 1 : 2;
			const rows = Math.ceil(shown.length / cols);
			const w = one ? 380 : cols === 1 ? 340 : 440;
			const h = one ? 250 : rows * 130 + 20;
			const cellW = w / cols;
			const cellH = one ? h : 130;
			const cells = await Promise.all(
				shown.map(async ({ name, file }) => {
					const l = file ? await load(file, cellW - 60, one ? 170 : 78, 'inside') : null;
					return box(
						{ width: cellW, height: cellH, alignItems: 'center', justifyContent: 'center' },
						l
							? picture(l.src, l.width, l.height)
							: box(
									{
										maxWidth: cellW - 40,
										fontFamily: 'Lilita, Hangul',
										fontSize: one ? 52 : cols === 1 ? 36 : 28,
										lineHeight: 1.05,
										textAlign: 'center',
										justifyContent: 'center'
									},
									shorten(plain(name), 28)
								)
					);
				})
			);
			return {
				node: framed(
					w,
					h,
					2,
					box({ width: w, flexWrap: 'wrap', justifyContent: 'center' }, ...cells)
				),
				width: w + 30
			};
		}
		case 'dates': {
			const shown = art.dates.slice(0, 3);
			if (!shown.length) return fallback();
			const w = 440;
			return {
				node: framed(
					w,
					shown.length * 124,
					shown.length === 1 ? 2 : 1,
					box(
						{ flexDirection: 'column', width: w },
						...shown.map((d, i) =>
							box(
								{
									height: 124,
									alignItems: 'center',
									padding: '0 22px',
									...(i ? { borderTop: `3px dashed ${INK}` } : {})
								},
								box(
									{
										width: 84,
										height: 88,
										flexShrink: 0,
										flexDirection: 'column',
										alignItems: 'center',
										justifyContent: 'center',
										borderRadius: 16,
										border: `4px solid ${INK}`,
										background: BRAND
									},
									box({ fontSize: 18, fontWeight: 700, lineHeight: 1 }, d.month),
									box({ fontFamily: 'Lilita', fontSize: 42, lineHeight: 1 }, d.day)
								),
								box(
									{ marginLeft: 20, width: 285, fontSize: 28, fontWeight: 700, lineHeight: 1.15 },
									shorten(plain(d.name), 38)
								)
							)
						)
					)
				),
				width: w + 30
			};
		}
		default:
			return fallback();
	}
}

export async function drawCard(card: OgCard, host: string): Promise<Uint8Array<ArrayBuffer>> {
	const photo =
		card.art.kind === 'photo' ? await load(card.art.file, OG_WIDTH, BODY, 'cover') : null;
	const art = photo ? null : await drawArt(card.art);
	const textWidth = OG_WIDTH - 2 * PAD - (art ? art.width + 44 : 0);
	const narrow = textWidth < 700;
	const headline = shorten(plain(card.headline), 90);
	const background = card.color ?? BRAND;
	const light = !photo && needsWhiteText(background);
	const color = photo || light ? '#ffffff' : INK;

	const tree = box(
		{
			width: OG_WIDTH,
			height: OG_HEIGHT,
			flexDirection: 'column',
			background,
			fontFamily: 'Elms, Hangul',
			fontWeight: 500,
			color: INK
		},
		box(
			{
				position: 'relative',
				width: OG_WIDTH,
				height: BODY,
				alignItems: 'center',
				justifyContent: 'space-between',
				padding: `0 ${PAD}px`
			},
			photo ? picture(photo.src, OG_WIDTH, BODY, { position: 'absolute', left: 0, top: 0 }) : null,
			photo
				? box({
						position: 'absolute',
						left: 0,
						top: 0,
						width: OG_WIDTH,
						height: BODY,
						backgroundImage:
							'linear-gradient(to top, rgba(18,18,18,0.92), rgba(18,18,18,0.55) 55%, rgba(18,18,18,0.15))'
					})
				: null,
			box(
				{
					// Positioned, so it is painted over the photo.
					position: 'relative',
					flexDirection: 'column',
					alignItems: 'flex-start',
					width: textWidth,
					// On a photo the words sit low, so faces stay visible.
					...(photo ? { height: BODY - 80, justifyContent: 'flex-end' } : {})
				},
				box(
					{
						transform: 'rotate(-3deg)',
						borderRadius: 40,
						padding: '10px 26px 12px',
						background: photo ? BRAND : light ? '#ffffff' : INK,
						color: photo || light ? INK : '#ffffff',
						fontFamily: 'Lilita, Hangul',
						fontSize: 30,
						lineHeight: 1.1
					},
					plain(card.sticker)
				),
				{
					type: 'div',
					props: {
						style: {
							display: 'block',
							marginTop: 26,
							width: textWidth,
							color,
							fontWeight: 700,
							fontSize: headlineSize(headline, narrow),
							lineHeight: 1.06,
							letterSpacing: '-0.025em',
							wordBreak: 'break-word',
							lineClamp: 4
						},
						children: headline
					}
				},
				card.lines.length
					? box(
							{ marginTop: 24, flexDirection: 'column' },
							...card.lines
								.slice(0, 3)
								.map((l) =>
									box(
										{ color, fontSize: 34, lineHeight: 1.35 },
										shorten(plain(l), narrow ? 40 : 64)
									)
								)
						)
					: null
			),
			art ? box({ flexShrink: 0, width: art.width, justifyContent: 'center' }, art.node) : null
		),
		box(
			{
				width: OG_WIDTH,
				height: BAR,
				alignItems: 'center',
				justifyContent: 'space-between',
				padding: `0 ${PAD}px`,
				background: '#ffffff',
				borderTop: `6px solid ${INK}`
			},
			// The wordmark's viewBox is 1104 × 306.
			picture(svgUri(wordmark), 202, 56),
			box({ fontSize: 28, fontWeight: 500 }, host)
		)
	);

	// satori's types ask for React elements; it only reads { type, props }.
	const svg = await satori(tree as never, {
		width: OG_WIDTH,
		height: OG_HEIGHT,
		fonts: await loadFonts()
	});
	const jpeg = await sharp(Buffer.from(svg))
		.flatten({ background })
		.jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' })
		.toBuffer();
	return new Uint8Array(jpeg);
}
