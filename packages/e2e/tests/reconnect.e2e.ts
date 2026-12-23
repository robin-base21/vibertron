import { devices, expect, test, type WebSocketRoute } from '@playwright/test';
import { ADMIN, API_URL } from '../env';

// A phone that sleeps through a personal update (its live connection is down) must catch up when it
// reconnects, without a page reload: at launch, and when a late arrival is let in.

const EVENT_NAME = `E2E Reconnect ${Date.now().toString(36)}`;

test('a phone that was asleep catches up on its own team when it reconnects', async ({ browser }) => {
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

	/** A phone whose live connection can be cut (asleep) and allowed again (awake). */
	const joinAs = async (name: string) => {
		const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
		const sockets: WebSocketRoute[] = [];
		let asleep = false;
		await page.routeWebSocket(`${API_URL.replace(/^http/, 'ws')}/ws`, async (ws) => {
			if (asleep) return ws.close();
			ws.connectToServer();
			sockets.push(ws);
		});
		const { code } = await (await api.get(`${API_URL}/api/invites/${invite.id}/code`)).json();
		await page.goto(`/join/${invite.token}?c=${code}`);
		await page.getByPlaceholder('How your team will see you').fill(name);
		await page.getByRole('button', { name: 'Join' }).click();
		return {
			page,
			sleep: async () => {
				asleep = true;
				for (const ws of sockets.splice(0)) await ws.close();
			},
			wake: () => (asleep = false)
		};
	};

	const ann = await joinAs('Ann');
	const ben = await joinAs('Ben');
	for (const p of [ann, ben]) await expect(p.page.getByRole('heading', { name: 'You’re in' })).toBeVisible();

	await test.step('launched while asleep', async () => {
		await ann.sleep();
		await post(`/api/events/${event.id}/launch`, { teamSize: 2, durationMin: 60, seed: 4 });
		await expect(ben.page.getByText('Your workstation')).toBeVisible();
		await expect(ann.page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
		ann.wake();
		await expect(ann.page.getByText('Your workstation')).toBeVisible();
	});

	await test.step('let in while asleep', async () => {
		const eve = await joinAs('Eve');
		await expect(eve.page.getByRole('heading', { name: 'Almost in' })).toBeVisible();
		await eve.sleep();
		const { participants } = await (await api.get(`${API_URL}/api/events/${event.id}/participants`)).json();
		const id = participants.find((p: { displayName: string }) => p.displayName === 'Eve').id;
		await post(`/api/events/${event.id}/participants/${id}/approve`, {});
		await expect(eve.page.getByRole('heading', { name: 'Almost in' })).toBeVisible();
		eve.wake();
		await expect(eve.page.getByText('Your workstation')).toBeVisible();
	});
});
