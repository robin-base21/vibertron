import { devices, expect, test, type Page } from '@playwright/test';
import { ADMIN, API_URL } from '../env';
import { tab } from '../tabs';

// What the manager can still change while an event runs: the clock, names, codenames, projects, people,
// and going back a step. Phones and the TV follow along.

const EVENT_NAME = `E2E Flex ${Date.now().toString(36)}`;
const SHOTS = process.env.E2E_SHOTS;

test('manager changes a running event; phones and TV follow', async ({ browser }) => {
	const shot = async (page: Page, name: string) => {
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
	};
	const mgr = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
	const api = mgr.request;
	await mgr.goto('/login');
	await mgr.getByLabel('Email').fill(ADMIN.email);
	await mgr.getByLabel('Password').fill(ADMIN.password);
	await mgr.getByRole('button', { name: 'Sign in' }).click();
	await expect(mgr).toHaveURL(/\/manage/);

	const post = async (path: string, data: unknown) => (await api.post(`${API_URL}${path}`, { data })).json();
	const { event } = await post('/api/events', { name: EVENT_NAME });
	await api.patch(`${API_URL}/api/events/${event.id}`, { data: { status: 'open' } });
	const { invite } = await post(`/api/events/${event.id}/invites`, {});
	await api.put(`${API_URL}/api/events/${event.id}/blueprint`, {
		data: {
			version: 0,
			blueprint: {
				schemaVersion: 1,
				canvas: { w: 1000, h: 1000 },
				outlines: [],
				segments: [
					{ id: 'hall', name: 'Hall', shape: 'rect', points: [[100, 100], [900, 600]], labelPos: [500, 350], stations: { count: 8, layout: 'grid', confirmed: true } }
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
		return page;
	};
	const ann = await joinAs('Ann');
	const ben = await joinAs('Ben');
	await joinAs('Cat');
	const dan = await joinAs('Dan');
	await expect(dan.getByRole('heading', { name: 'You’re in' })).toBeVisible();
	const launch = async () =>
		expect((await api.post(`${API_URL}/api/events/${event.id}/launch`, { data: { teamSize: 2, durationMin: 60, seed: 4 } })).status()).toBe(200);
	await launch();

	await mgr.goto(`/manage/${event.id}`);
	const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
	await tv.goto(`/e/${event.slug}/tv`);
	const time = mgr.getByRole('region', { name: 'Time', exact: true });
	const table = mgr.getByRole('table');

	await test.step('clock: add time, pause everywhere, resume', async () => {
		await expect(time.getByText(/^59:/)).toBeVisible();
		await time.getByRole('button', { name: 'Add 15 minutes' }).click();
		await expect(time.getByText(/^1:14:/)).toBeVisible();
		await time.getByRole('button', { name: 'Pause' }).click();
		await expect(time.getByText('Clock paused')).toBeVisible();
		await expect(tv.getByText('Paused')).toBeVisible();
		await expect(ann.getByText('Paused')).toBeVisible();
		const frozen = await tv.getByLabel('Time remaining').textContent();
		await tv.waitForTimeout(2500);
		expect(await tv.getByLabel('Time remaining').textContent()).toBe(frozen);
		await shot(mgr, 'manage-paused');
		await shot(tv, 'tv-paused');
		await time.getByRole('button', { name: 'Resume' }).click();
		await expect(tv.getByText('Paused')).toHaveCount(0);
	});

	await test.step('fix a name, a project and a codename', async () => {
		await table.getByRole('button', { name: 'Ann', exact: true }).click();
		const dialog = mgr.getByRole('dialog', { name: 'Edit Ann' });
		await dialog.getByLabel('Name', { exact: true }).fill('Annika');
		await dialog.getByLabel('Project name').fill('Bus Radar');
		await shot(mgr, 'manage-person');
		await dialog.getByRole('button', { name: 'Save' }).click();
		await expect(dialog).toHaveCount(0);
		await tab(ann, 'Team');
		await expect(ann.getByText('Annika (you)')).toBeVisible();
		await tab(ann, 'Project');
		await expect(ann.getByRole('region', { name: 'Your project' }).getByText('Bus Radar')).toBeVisible();

		await table.getByRole('row', { name: /Annika/ }).getByTitle('Edit codename').click();
		const team = mgr.getByRole('dialog', { name: /Edit Team/ });
		await team.getByLabel('Codename').fill('Night Bus');
		await team.getByRole('button', { name: 'Save' }).click();
		await tab(ann, 'Team');
		await expect(ann.getByRole('region', { name: 'Team codename' }).getByText('Night Bus')).toBeVisible();
		await tab(ann, 'Now');
	});

	await test.step('remove someone mid-event', async () => {
		await table.getByRole('button', { name: 'Dan', exact: true }).click();
		const dialog = mgr.getByRole('dialog', { name: 'Edit Dan' });
		await dialog.getByRole('button', { name: 'Remove from event…' }).click();
		await dialog.getByRole('button', { name: 'Remove Dan' }).click();
		await expect(table.getByRole('button', { name: 'Dan', exact: true })).toHaveCount(0);
		await expect(dan.getByRole('heading', { name: 'You’re no longer in this event' })).toBeVisible();
	});

	await test.step('end, then reopen the build', async () => {
		await mgr.getByRole('button', { name: 'End event' }).click();
		await mgr.getByRole('dialog', { name: 'End the build?' }).getByRole('button', { name: 'End event' }).click();
		await expect(time.getByText('Event ended')).toBeVisible();
		await shot(mgr, 'manage-ended');
		await time.getByLabel(/Give them/).fill('20');
		await time.getByRole('button', { name: 'Reopen the build' }).click();
		await expect(time.getByText(/^(20:00|19:)/)).toBeVisible();
		await expect(tv.getByLabel('Time remaining')).toBeVisible();
	});

	await test.step('voting forwards and back again', async () => {
		await mgr.getByRole('button', { name: 'Start voting…' }).click();
		await mgr.getByRole('dialog').getByRole('button', { name: 'End build and start voting' }).click();
		// One project only: straight to the pitches.
		await mgr.getByRole('button', { name: 'Reveal winner…' }).click();
		await mgr.getByRole('dialog').getByRole('button', { name: 'Reveal winner' }).click();
		await expect(ann.getByText('Winner', { exact: true })).toBeVisible();
		await mgr.getByRole('button', { name: 'Back to pitch vote…' }).click();
		await mgr.getByRole('dialog').getByRole('button', { name: 'Back to pitch vote' }).click();
		await expect(ann.getByRole('heading', { name: 'Pitch vote' })).toBeVisible();
		await mgr.getByRole('button', { name: 'Back to team vote…' }).click();
		await mgr.getByRole('dialog').getByRole('button', { name: 'Back to team vote' }).click();
		await expect(ann.getByRole('heading', { name: 'Team vote' })).toBeVisible();
		await mgr.getByRole('button', { name: 'Cancel voting…' }).click();
		await mgr.getByRole('dialog').getByRole('button', { name: 'Reset voting' }).click();
		await expect(mgr.getByRole('button', { name: 'Undo launch…' })).toBeVisible();
	});

	await test.step('undo the launch and launch again', async () => {
		await mgr.getByRole('button', { name: 'Undo launch…' }).click();
		const dialog = mgr.getByRole('dialog', { name: 'Undo the launch?' });
		await shot(mgr, 'manage-undo');
		await dialog.getByRole('button', { name: 'Undo launch' }).click();
		await expect(ann.getByText('Waiting for launch')).toBeVisible();
		await expect(ben.getByText('Waiting for launch')).toBeVisible();
		await expect(tv.getByText('Join at the venue')).toBeVisible();
		await expect(mgr.getByRole('button', { name: 'Launch…', exact: true })).toBeVisible();
		await launch();
		await expect(ann.getByText('Your workstation')).toBeVisible();
	});

	await test.step('rename the event', async () => {
		await mgr.getByRole('button', { name: 'Rename event' }).click();
		await mgr.getByLabel('Event name').fill(`${EVENT_NAME} II`);
		await mgr.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
		await expect(tv.getByRole('heading', { name: `${EVENT_NAME} II` })).toBeVisible();
	});
});
