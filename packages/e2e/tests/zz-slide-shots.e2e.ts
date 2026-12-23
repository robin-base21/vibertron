import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ADMIN, API_URL } from '../env';
import { tab } from '../tabs';

// Temporary: screenshots for the "how to use Vibertron" slides. A demo event with made-up people,
// on the suite's own fresh database. Run: bunx playwright test zz-slide-shots

const OUT = resolve(import.meta.dirname, '../.tmp/slides');
mkdirSync(OUT, { recursive: true });
const EVENT_NAME = 'Afternoon Build';
const PEOPLE = [
	['Mina', 'Trail Buddy', 'Pick a hike near you and earn stamps on the way'],
	['Jae', 'Soup Swap', 'Trade homemade soup with your neighbours'],
	['Sora', 'Night Bus', 'Live map of Busan’s late-night buses'],
	['Leo', 'Market Map', 'Find any stall at Gukje Market in seconds'],
	['Hana', 'Beach Check', 'How busy is Haeundae right now?'],
	['Tom', 'Plant Pal', 'Reminds you when your plants are thirsty'],
	['Yuna', 'Study Room', 'Book a quiet desk near campus'],
	['Ben', 'Lift Club', 'Find a gym buddy at your level']
] as const;
const CODENAMES = ['Night Owls', 'Sea Breeze', 'Pixel Pals', 'Late Lunch'];

interface Phone {
	name: string;
	project: string;
	pitch: string;
	context: BrowserContext;
	page: Page;
}

async function newPhone(browser: Browser, [name, project, pitch]: (typeof PEOPLE)[number]): Promise<Phone> {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true
	});
	return { name, project, pitch, context, page: await context.newPage() };
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });

test('slide screenshots', async ({ browser }) => {
	test.setTimeout(300_000);
	const mgrContext = await browser.newContext({
		viewport: { width: 1920, height: 1080 }
	});
	const mgr = await mgrContext.newPage();
	mgr.on('dialog', (d) => d.accept());
	const api = mgr.request;

	// ----- event, invite, floor plan -----
	await mgr.goto('/login');
	await mgr.getByLabel('Email').fill(ADMIN.email);
	await mgr.getByLabel('Password').fill(ADMIN.password);
	await mgr.getByRole('button', { name: 'Sign in' }).click();
	await mgr.getByPlaceholder('Vibeathon #3').fill(EVENT_NAME);
	await mgr.getByRole('button', { name: 'Create event' }).click();
	await expect(mgr).toHaveURL(/\/manage\/[0-9a-f-]{36}$/);
	const eventId = mgr.url().split('/').pop()!;
	await mgr.getByRole('button', { name: 'Open joining' }).click();
	await mgr.getByRole('button', { name: 'New invite' }).click();
	await expect(mgr.getByText('Active', { exact: true })).toBeVisible();
	const { invites } = (await (await api.get(`${API_URL}/api/events/${eventId}/invites`)).json()) as {
		invites: { id: string; token: string }[];
	};
	const { id: inviteId, token } = invites[0]!;
	const slug = ((await (await api.get(`${API_URL}/api/events/${eventId}`)).json()) as { event: { slug: string } }).event
		.slug;
	const code = async () =>
		((await (await api.get(`${API_URL}/api/invites/${inviteId}/code`)).json()) as { code: string }).code;
	const current = (await (await api.get(`${API_URL}/api/events/${eventId}/blueprint`)).json()) as { version: number };
	const seg = (id: string, name: string, x: number, y: number, w: number, h: number, count: number, layout: string) => ({
		id,
		name,
		shape: 'rect',
		points: [
			[x, y],
			[x + w, y + h]
		],
		labelPos: [x + w / 2, y + 40],
		stations: { count, layout, confirmed: true }
	});
	expect(
		(
			await api.put(`${API_URL}/api/events/${eventId}/blueprint`, {
				data: {
					version: current.version,
					blueprint: {
						schemaVersion: 1,
						canvas: { w: 1000, h: 1000 },
						outlines: [],
						segments: [
							seg('hall', 'Main Hall', 60, 120, 520, 520, 8, 'grid'),
							seg('lounge', 'Lounge', 620, 120, 320, 300, 4, 'grid'),
							seg('window', 'Window Bar', 620, 470, 320, 170, 4, 'row')
						],
						titleBlock: { project: EVENT_NAME, date: '2026-12-14', rev: 'A' }
					}
				}
			})
		).status()
	).toBe(200);

	// ----- slide 1: the venue QR, joining, pairing -----
	await mgr.goto(`/manage/${eventId}/qr/${inviteId}`);
	await mgr.waitForTimeout(1500);
	await shot(mgr, 'tv-1-join-qr');

	const phones: Phone[] = [];
	for (const person of PEOPLE) {
		const p = await newPhone(browser, person);
		phones.push(p);
		await p.page.goto(`/join/${token}?c=${await code()}`);
		await p.page.getByPlaceholder('How your team will see you').fill(p.name);
		if (p.name === 'Mina') {
			await expect(p.page.getByRole('button', { name: 'Join' })).toBeEnabled();
			await p.page.waitForTimeout(400);
			await shot(p.page, 'phone-1-join');
		}
		await p.page.getByRole('button', { name: 'Join' }).click();
		await expect(p.page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
	}
	const [mina, jae] = [phones[0]!, phones[1]!];
	await tab(mina.page, 'Team');
	await tab(jae.page, 'Team');
	const jaeCode = (
		await jae.page.locator('section', { hasText: 'Your friend code' }).locator('span.font-mono').first().textContent()
	)!.trim();
	await mina.page.getByPlaceholder('FRIEND CODE').fill(jaeCode);
	await mina.page.getByRole('button', { name: 'Send' }).click();
	await jae.page.getByRole('button', { name: 'Accept' }).click();
	await expect(mina.page.getByText('Paired · same team')).toBeVisible();
	await shot(mina.page, 'phone-1-paired');

	const tvContext = await browser.newContext({
		viewport: { width: 1920, height: 1080 }
	});
	const tv = await tvContext.newPage();
	await tv.goto(`/e/${slug}/tv`);
	await expect(tv.getByRole('heading', { name: EVENT_NAME })).toBeVisible();
	await tv.waitForTimeout(1000);
	await shot(tv, 'tv-1-waiting');

	// ----- slide 2: launch, find your station -----
	await mgr.goto(`/manage/${eventId}`);
	await mgr.getByRole('button', { name: 'Launch…' }).click();
	const dialog = mgr.locator('dialog[open]');
	await dialog.getByLabel('Team size').fill('2');
	await dialog.getByLabel('Duration (minutes)').fill('150');
	await expect(dialog.getByText('Ready to launch.')).toBeVisible();
	await dialog.getByRole('button', { name: /^Launch · 150 min/ }).click();
	await expect(dialog.getByText('4 teams assigned.')).toBeVisible();
	await dialog.getByRole('button', { name: 'Done' }).click();
	for (const p of phones) {
		await tab(p.page, 'Now');
		await expect(p.page.getByText('Your workstation')).toBeVisible();
	}
	await mina.page.waitForTimeout(800);
	await shot(mina.page, 'phone-2-station');

	// ----- slide 3: codenames, projects, messages -----
	const snap = (await (await api.get(`${API_URL}/api/e/${slug}/live`)).json()) as {
		teams: { members: { displayName: string }[] }[];
	};
	for (const [i, team] of snap.teams.entries()) {
		const first = team.members.map((m) => m.displayName).sort((a, b) => (a === 'Mina' ? -1 : b === 'Mina' ? 1 : 0))[0]!;
		const p = phones.find((x) => x.name === first)!;
		await tab(p.page, 'Team');
		await p.page.getByPlaceholder('Pick a name for the TV').fill(CODENAMES[i]!);
		await p.page.getByRole('button', { name: 'Save', exact: true }).first().click();
		await expect(p.page.getByRole('region', { name: 'Team codename' }).getByText(CODENAMES[i]!)).toBeVisible();
	}
	await shot(tv, 'tv-2-teams');
	for (const p of phones) {
		await tab(p.page, 'Project');
		const card = p.page.getByRole('region', { name: 'Your project' });
		await card.getByPlaceholder('Project name').fill(p.project);
		await card.getByLabel('Yes', { exact: true }).check();
		await card.getByRole('button', { name: 'Save project' }).click();
		await expect(card.getByText(p.project, { exact: true })).toBeVisible();
		await card.getByPlaceholder('One-line pitch (optional)').fill(p.pitch);
		if (p.name === 'Mina') await card.getByLabel('Project link').fill(`https://trail-buddy.lovable.app`);
		if (p.name === 'Mina') {
			await card.scrollIntoViewIfNeeded();
			await shot(p.page, 'phone-3-project-form');
		}
		await card.getByRole('button', { name: 'Save details' }).click();
		await expect(card.getByRole('status')).toHaveText('Saved');
	}
	const messages: [string, string][] = [
		['Sora', 'Anyone know a free map API for bus stops?'],
		['Hana', 'Coffee refill is on the window bar ☕'],
		['Mina', 'Trail Buddy just got its first stamp working!'],
		['Ben', '20 minutes in and we already changed the idea twice']
	];
	for (const [name, body] of messages) {
		const p = phones.find((x) => x.name === name)!;
		await tab(p.page, 'Room');
		await p.page.getByPlaceholder('Shows up on the venue TV').fill(body);
		await p.page.getByRole('button', { name: 'Post' }).click();
		await p.page.waitForTimeout(600);
	}
	await tab(mina.page, 'Project');
	await mina.page.getByRole('region', { name: 'Your project' }).scrollIntoViewIfNeeded();
	await mina.page.waitForTimeout(500);
	await shot(mina.page, 'phone-3-project');
	await tab(mina.page, 'Room');
	await mina.page.getByPlaceholder('Shows up on the venue TV').scrollIntoViewIfNeeded();
	await shot(mina.page, 'phone-3-message');
	await tv.waitForTimeout(1500);
	await shot(tv, 'tv-3-messages');

	// ----- slide 4: voting -----
	await mgr.getByRole('button', { name: 'Start voting…' }).click();
	await mgr.getByRole('dialog', { name: 'Start voting?' }).getByRole('button', { name: 'End build and start voting' }).click();
	const voting = (page: Page) => page.getByRole('region', { name: 'Voting' });
	for (const p of phones) {
		await tab(p.page, 'Now');
		await expect(voting(p.page).getByRole('heading', { name: 'Team vote' })).toBeVisible();
	}
	await voting(mina.page).scrollIntoViewIfNeeded();
	await mina.page.waitForTimeout(500);
	await shot(mina.page, 'phone-4-team-vote');
	await tv.waitForTimeout(1500);
	await shot(tv, 'tv-4-team-vote');
	for (const p of phones) {
		await voting(p.page).getByRole('button', { name: /^(Submit|Update) ranking$/ }).click();
		await p.page.waitForTimeout(300);
	}
	for (const p of phones) await expect(voting(p.page).getByRole('heading', { name: 'Pitch vote' })).toBeVisible();
	await voting(mina.page).scrollIntoViewIfNeeded();
	await mina.page.waitForTimeout(800);
	await shot(mina.page, 'phone-4-pitch-vote');
	await tv.waitForTimeout(3000);
	await shot(tv, 'tv-4-pitch-vote');
	for (const p of phones) {
		await voting(p.page).getByRole('button', { name: /^(Submit|Update) ranking$/ }).click();
		await expect(voting(p.page).getByText('Saved, you can change it until the round closes.')).toBeVisible();
	}

	// ----- slide 5: results -----
	await mgr.getByRole('button', { name: 'Reveal winner…' }).click();
	await mgr.getByRole('dialog', { name: 'Reveal the winner?' }).getByRole('button', { name: 'Reveal winner' }).click();
	for (const p of phones) await expect(voting(p.page).getByRole('heading', { name: 'Results' })).toBeVisible();
	await voting(mina.page).scrollIntoViewIfNeeded();
	await mina.page.waitForTimeout(800);
	await shot(mina.page, 'phone-5-results');
	await tv.waitForTimeout(7000);
	await shot(tv, 'tv-5-results');

	await Promise.all([mgrContext, tvContext, ...phones.map((p) => p.context)].map((c) => c.close()));
});
