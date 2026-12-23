import { devices, expect, test } from '@playwright/test';
import { ADMIN, API_URL } from '../env';

// The host announces something to every phone, and re-pairs someone who switched phones.

const EVENT_NAME = `E2E Move ${Date.now().toString(36)}`;
const SHOTS = process.env.E2E_SHOTS;

test('announce to every phone; re-pair a new phone from the admin screen', async ({ browser }) => {
	const mgr = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
	const api = mgr.request;
	await mgr.goto('/login');
	await mgr.getByLabel('Email').fill(ADMIN.email);
	await mgr.getByLabel('Password').fill(ADMIN.password);
	await mgr.getByRole('button', { name: 'Sign in' }).click();
	await expect(mgr).toHaveURL(/\/manage/);
	const { event } = await (await api.post(`${API_URL}/api/events`, { data: { name: EVENT_NAME } })).json();
	await api.patch(`${API_URL}/api/events/${event.id}`, { data: { status: 'open' } });
	const { invite } = await (await api.post(`${API_URL}/api/events/${event.id}/invites`, { data: {} })).json();
	const phone = async () => (await browser.newContext({ ...devices['Pixel 7'] })).newPage();

	const old = await phone();
	const { code } = await (await api.get(`${API_URL}/api/invites/${invite.id}/code`)).json();
	await old.goto(`/join/${invite.token}?c=${code}`);
	await old.getByPlaceholder('How your team will see you').fill('Ann');
	await old.getByRole('button', { name: 'Join' }).click();
	await expect(old).toHaveURL(new RegExp(`/e/${event.slug}`));
	await mgr.goto(`/manage/${event.id}`);

	await test.step('announcement: shows, can be confirmed, can be taken back', async () => {
		const box = mgr.getByRole('region', { name: 'Announcements' });
		const banner = old.getByRole('region', { name: 'Announcement' });
		await box.getByLabel('Announcement').fill('Pizza is here');
		await box.getByRole('button', { name: 'Send' }).click();
		await expect(banner).toContainText('Pizza is here');
		if (SHOTS) await old.screenshot({ path: `${SHOTS}/phone-announcement.png` });
		await banner.getByRole('button', { name: 'Got it' }).click();
		await expect(banner).toHaveCount(0);
		await old.reload();
		await expect(old).toHaveURL(new RegExp(`/e/${event.slug}`));
		await expect(banner).toHaveCount(0);
		await box.getByLabel('Announcement').fill('Pitches in 10 minuts');
		await box.getByRole('button', { name: 'Send' }).click();
		await expect(banner).toContainText('Pitches in 10');
		const takeBack = (text: string) => box.getByRole('listitem').filter({ hasText: text }).getByRole('button', { name: 'Take back' }).click();
		await takeBack('Pitches in 10');
		await expect(banner).toHaveCount(0);
		// Confirmed and then taken back: the earlier one doesn't come up again.
		await box.getByLabel('Announcement').fill('Doors close at six');
		await box.getByRole('button', { name: 'Send' }).click();
		await banner.getByRole('button', { name: 'Got it' }).click();
		await takeBack('Doors close');
		await expect(box.getByText('Doors close')).toHaveCount(0);
		await expect(banner).toHaveCount(0);
	});

	await test.step('re-pair', async () => {
		await mgr.getByRole('table').getByRole('button', { name: 'Ann', exact: true }).click();
		const dialog = mgr.getByRole('dialog', { name: 'Edit Ann' });
		await dialog.getByRole('button', { name: 'Re-pair phone' }).click();
		await expect(dialog.getByRole('img', { name: 'QR code' })).toBeVisible();
		const moveCode = await dialog.getByTestId('device-code').textContent();
		if (SHOTS) await mgr.screenshot({ path: `${SHOTS}/manage-repair.png` });

		const next = await phone();
		await next.goto('/move');
		await next.getByRole('textbox').fill(moveCode!.toLowerCase());
		await next.getByRole('button', { name: 'Continue' }).click();
		await expect(next.getByRole('button', { name: 'Continue as Ann' })).toBeVisible();
		if (SHOTS) await next.screenshot({ path: `${SHOTS}/phone-move.png` });
		await next.getByRole('button', { name: 'Continue as Ann' }).click();
		await expect(next).toHaveURL(new RegExp(`/e/${event.slug}`));
		expect((await (await next.request.get(`${API_URL}/api/e/${event.slug}/me`)).json()).participant.displayName).toBe('Ann');
		await expect(old.getByRole('heading', { name: 'You moved to another device' })).toBeVisible();
		await expect(dialog.getByText('Ann is on the new phone')).toBeVisible();

		// The same link again: used up.
		const third = await phone();
		await third.goto(`/move?code=${moveCode}`);
		await expect(third.getByRole('alert')).toContainText('used up or has expired');
	});
});
