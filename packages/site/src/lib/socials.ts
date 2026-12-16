// Social links of a sponsor: pasted one per line, recognised by their address.

export type Network =
	| 'instagram'
	| 'tiktok'
	| 'youtube'
	| 'facebook'
	| 'linkedin'
	| 'x'
	| 'threads'
	| 'github'
	| 'discord'
	| 'telegram'
	| 'kakaotalk'
	| 'naver';

const NETWORKS: Record<Network, { label: string; hosts: string[] }> = {
	instagram: { label: 'Instagram', hosts: ['instagram.com', 'instagr.am'] },
	tiktok: { label: 'TikTok', hosts: ['tiktok.com'] },
	youtube: { label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
	facebook: { label: 'Facebook', hosts: ['facebook.com', 'fb.com', 'fb.me'] },
	linkedin: { label: 'LinkedIn', hosts: ['linkedin.com', 'lnkd.in'] },
	x: { label: 'X', hosts: ['x.com', 'twitter.com'] },
	threads: { label: 'Threads', hosts: ['threads.net', 'threads.com'] },
	github: { label: 'GitHub', hosts: ['github.com'] },
	discord: { label: 'Discord', hosts: ['discord.gg', 'discord.com'] },
	telegram: { label: 'Telegram', hosts: ['t.me', 'telegram.me'] },
	kakaotalk: { label: 'KakaoTalk', hosts: ['pf.kakao.com', 'open.kakao.com'] },
	naver: { label: 'Naver', hosts: ['naver.com', 'naver.me'] }
};

export const MAX_SOCIALS = 8;
/** Length of a sponsor's "More about them" text. */
export const DETAILS_MAX_CHARS = 3000;
const MAX_LENGTH = 500;

/** Added by "copy link" buttons and ad tools; the link works without them. */
const TRACKING =
	/^(utm_.+|igshid|igsh|fbclid|gclid|si|mibextid|is_from_webapp|sender_device|_t|_r)$/i;

export interface SocialLink {
	url: string;
	/** Null: a site we have no icon for (shown with a globe). */
	network: Network | null;
	/** "Instagram", or the site's address. */
	label: string;
}

export function socialLink(url: string): SocialLink {
	const host = new URL(url).hostname.replace(/^www\./, '');
	for (const [network, { label, hosts }] of Object.entries(NETWORKS))
		// The dot keeps "notinstagram.com" out and lets "m.facebook.com" in.
		if (hosts.some((h) => host === h || host.endsWith(`.${h}`)))
			return { url, network: network as Network, label };
	return { url, network: null, label: host };
}

/** One pasted line -> a tidy link, or what is wrong with it. */
function parseLine(line: string): SocialLink | { error: string } {
	const short = line.length > 40 ? `${line.slice(0, 40)}…` : line;
	const bad = { error: `“${short}” isn’t a link. Paste the full one, like instagram.com/name` };
	if (line.length > MAX_LENGTH) return { error: `“${short}” is too long` };
	if (/^@|\s/.test(line)) return bad;
	let url: URL;
	try {
		url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(line) ? line : `https://${line}`);
	} catch {
		return bad;
	}
	if (!/^https?:$/.test(url.protocol) || url.username || !/\.[^\d.]+$/.test(url.hostname))
		return bad;
	const { network, label } = socialLink(url.href);
	if (network) {
		url.protocol = 'https:';
		if (url.pathname === '/' && !url.search)
			return { error: `“${short}” opens ${label} itself. Add the page’s name to the link` };
	}
	for (const key of [...url.searchParams.keys()])
		if (TRACKING.test(key) || (network === 'x' && /^[st]$/.test(key))) url.searchParams.delete(key);
	return { url: url.href.replace(/\/$/, ''), network, label };
}

/** The links in a "one per line" box, without doubles, and the first thing wrong with them. */
export function parseSocials(text: string): { links: SocialLink[]; error: string | null } {
	const links = new Map<string, SocialLink>();
	let error: string | null = null;
	for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
		if (!line) continue;
		const parsed = parseLine(line);
		if ('error' in parsed) error ??= parsed.error;
		else {
			const key = parsed.url.replace(/^https?:\/\/(www\.)?/, '');
			if (!links.has(key)) links.set(key, parsed);
		}
	}
	if (links.size > MAX_SOCIALS) error ??= `At most ${MAX_SOCIALS} links`;
	return { links: [...links.values()], error };
}
