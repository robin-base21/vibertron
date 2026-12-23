import { devices, expect, test, type Page } from '@playwright/test';
import { ADMIN, API_URL } from '../env';
import { tab } from '../tabs';

// The attendee app: four tabs, one next step at a time, dots, and updates when the event changes.

const EVENT_NAME = `E2E Tabs ${Date.now().toString(36)}`;
const SHOTS = process.env.E2E_SHOTS;

test('next steps lead from joining to voting; updates tell what changed', async ({ browser }) => {
	const mgr = await (await browser.newContext()).newPage();
	const api = mgr.request;
	await mgr.goto('/login');
	await mgr.getByLabel('Email').fill(ADMIN.email);
	await mgr.getByLabel('Password').fill(ADMIN.password);
	await mgr.getByRole('button', { name: 'Sign in' }).click();
	await expect(mgr).toHaveURL(/\/manage/);
	const post = async (path: string, data: unknown) => {
		const res = await api.post(`${API_URL}${path}`, { data });
		expect(res.ok(), `${path}: ${res.status()}`).toBe(true);
		return res.json();
	};
	const { event } = await post('/api/events', { name: EVENT_NAME });
	await api.patch(`${API_URL}/api/events/${event.id}`, {
		data: { status: 'open' }
	});
	const { invite } = await post(`/api/events/${event.id}/invites`, {});
	await api.put(`${API_URL}/api/events/${event.id}/blueprint`, {
		data: {
			version: 0,
			blueprint: {
				schemaVersion: 1,
				canvas: { w: 1000, h: 1000 },
				outlines: [],
				segments: [
					{
						id: 'hall',
						name: 'Main Hall',
						shape: 'rect',
						points: [
							[60, 60],
							[940, 700]
						],
						labelPos: [500, 120],
						stations: { count: 8, layout: 'grid', confirmed: true }
					}
				],
				titleBlock: { project: EVENT_NAME, date: '2026-12-21', rev: 'A' }
			}
		}
	});
	const joinAs = async (name: string) => {
		const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
		const { code } = await (await api.get(`${API_URL}/api/invites/${invite.id}/code`)).json();
		await page.goto(`/join/${invite.token}?c=${code}`);
		await page.getByPlaceholder('How your team will see you').fill(name);
		await page.getByRole('button', { name: 'Join' }).click();
		await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
		return page;
	};
	const ann = await joinAs('Ann');
	const ben = await joinAs('Ben');

	const step = (p: Page) => p.getByRole('region', { name: 'Next step' });
	const dot = (p: Page, name: string) => p.getByRole('navigation', { name: 'Event' }).getByRole('link', { name: `${name} (needs you)` });
	const banner = (p: Page) => p.getByRole('status');
	const shot = async (p: Page, name: string) => {
		if (SHOTS) await p.screenshot({ path: `${SHOTS}/tabs-${name}.png` });
	};

	await test.step('pairing: the asked person gets an update, a dot and a next step', async () => {
		await expect(step(ann)).toContainText('Came with a friend?');
		await shot(ann, '1-lobby');
		await tab(ben, 'Team');
		const code = await ben.locator('section', { hasText: 'Your friend code' }).locator('.font-mono').first().innerText();
		await tab(ben, 'Now');
		await step(ann).getByRole('link', { name: 'Pair with a friend' }).click();
		await ann.getByLabel('Friend code').fill(code);
		await ann.getByRole('button', { name: 'Send' }).click();
		await expect(banner(ben)).toContainText('Ann asked to pair with you');
		await expect(dot(ben, 'Team')).toBeVisible();
		await shot(ben, '2-asked');
		await step(ben).getByRole('link', { name: 'Answer' }).click();
		await ben.getByRole('button', { name: 'Accept' }).click();
		await expect(dot(ben, 'Team')).toHaveCount(0);
		await expect(banner(ann)).toContainText('You and Ben are paired');
		await tab(ann, 'Now');
		await expect(step(ann)).toHaveCount(0);
		await tab(ann, 'Project');
		await expect(ann.getByText('Opens at launch')).toBeVisible();
	});

	await test.step('launch: told on any tab, then station, codename, project', async () => {
		await post(`/api/events/${event.id}/launch`, {
			teamSize: 2,
			durationMin: 60,
			seed: 4
		});
		await expect(banner(ann)).toContainText('We’ve launched! Go to Main Hall, station');
		await banner(ann).getByRole('link').click();
		await expect(step(ann)).toContainText('Find your station');
		await expect(dot(ann, 'Now')).toBeVisible();
		await shot(ann, '3-station');
		await step(ann).getByRole('button', { name: 'I’m here' }).click();
		await expect(step(ann)).toContainText('Name your team');

		await tab(ann, 'Room');
		await expect(ann.getByText('Your team needs a codename before you can write here.')).toBeVisible();
		await shot(ann, '4-room-locked');
		await ann.getByRole('link', { name: 'Pick a codename' }).click();
		await ann.getByPlaceholder('Pick a name for the TV').fill('Night Owls');
		await ann.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(ann.getByRole('region', { name: 'Team codename' }).getByText('Night Owls')).toBeVisible();
		await shot(ann, '5-team');
		// Told to the teammate, not back to the one who typed it.
		await expect(banner(ben)).toContainText('Your team is called Night Owls now');
		await expect(banner(ann)).toBeEmpty({ timeout: 10_000 });
	});

	await test.step('a half-written project survives switching tabs', async () => {
		await tab(ann, 'Now');
		await step(ann).getByRole('link', { name: 'Add project' }).click();
		const card = ann.getByRole('region', { name: 'Your project' });
		await card.getByPlaceholder('Project name').fill('Bus Radar');
		await shot(ann, '6-project');
		await tab(ann, 'Room');
		await tab(ann, 'Project');
		await expect(card.getByPlaceholder('Project name')).toHaveValue('Bus Radar');
		await card.getByLabel('Yes', { exact: true }).check();
		await card.getByRole('button', { name: 'Save project' }).click();
		await expect(dot(ann, 'Project')).toHaveCount(0);
		await expect(card.getByText('Shared on our website after the event')).toBeVisible();
		// Edit: rename, and switch sharing off with the toggle.
		await card.getByRole('button', { name: 'Edit' }).click();
		await shot(ann, '6b-project-edit');
		await card.getByPlaceholder('Project name').fill('Bus Radar 2');
		await card.getByLabel('May we share your project on our website after the event?').uncheck();
		await card.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(card.getByText('Bus Radar 2', { exact: true })).toBeVisible();
		await expect(card.getByText('Not shared on our website')).toBeVisible();
		await tab(ann, 'Now');
		await expect(step(ann)).toContainText('Got slides?');
		// "I'm here" and the updates are remembered after a reload.
		await ann.reload();
		await expect(step(ann)).toContainText('Got slides?');
	});

	await test.step('ten minutes left', async () => {
		await post(`/api/events/${event.id}/time`, { action: 'add', minutes: -51 });
		await expect(banner(ann)).toContainText('10 minutes left');
	});

	await test.step('voting: a dot until the ballot is in', async () => {
		await tab(ben, 'Project');
		const card = ben.getByRole('region', { name: 'Your project' });
		await card.getByPlaceholder('Project name').fill('Tide Clock');
		await card.getByLabel('No', { exact: true }).check();
		await card.getByRole('button', { name: 'Save project' }).click();
		await expect(dot(ben, 'Project')).toHaveCount(0);
		await post(`/api/events/${event.id}/voting`, { action: 'start' });
		await expect(banner(ben)).toContainText('Voting has started');
		await expect(dot(ben, 'Now')).toBeVisible();
		await tab(ben, 'Now');
		await shot(ben, '7-vote');
		await ben.getByRole('button', { name: 'Submit ranking' }).click();
		await expect(dot(ben, 'Now')).toHaveCount(0);
		// An organiser shares a link: it shows in the box and on the Updates screen, tappable.
		await post(`/api/events/${event.id}/announcements`, { body: 'Survey: https://example.com/survey. Thanks!' });
		const box = ann.getByRole('region', { name: 'Announcement' });
		await expect(box.getByRole('link', { name: 'https://example.com/survey' })).toHaveAttribute('href', 'https://example.com/survey');
		await ann.getByRole('link', { name: /^Updates, \d+ new$/ }).click();
		await expect(ann).toHaveURL(/#updates$/);
		const updates = ann.getByRole('region', { name: 'Updates' });
		await expect(updates.getByRole('listitem').first()).toContainText('From the organisers');
		await expect(updates.getByRole('listitem').first().getByRole('link', { name: 'https://example.com/survey' })).toBeVisible();
		await expect(updates.getByRole('listitem').filter({ hasText: 'Voting has started' })).toHaveCount(1);
		await expect(ann.getByRole('navigation', { name: 'Event' }).locator('[aria-current="page"]')).toHaveCount(0);
		await shot(ann, '8-updates');
		// Seen there: the badge and the box are gone after going back.
		await updates.getByRole('button', { name: 'Back' }).click();
		await expect(ann.getByRole('link', { name: 'Updates', exact: true })).toBeVisible();
		await expect(box).toHaveCount(0);
	});
});
