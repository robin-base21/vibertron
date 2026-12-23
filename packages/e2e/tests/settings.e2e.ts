import { expect, test } from '@playwright/test';
import { ADMIN, API_URL } from '../env';

// No organiser sign-in for visitors; an admin sets how long each join code lasts.

test('home has no sign-in link; admin changes the join code length', async ({ browser }) => {
	const visitor = await (await browser.newContext()).newPage();
	await visitor.goto('/');
	await expect(visitor.getByRole('link', { name: /sign in/i })).toHaveCount(0);
	await visitor.getByRole('link', { name: 'Enter a code' }).click();
	await expect(visitor).toHaveURL(/\/move$/);

	const mgr = await (await browser.newContext()).newPage();
	await mgr.goto('/login');
	await mgr.getByLabel('Email').fill(ADMIN.email);
	await mgr.getByLabel('Password').fill(ADMIN.password);
	await mgr.getByRole('button', { name: 'Sign in' }).click();
	await expect(mgr).toHaveURL(/\/manage/);
	await mgr.goto('/admin');
	await mgr.getByRole('link', { name: 'Settings' }).click();
	const seconds = mgr.getByLabel('Seconds per code');
	await expect(seconds).toHaveValue('120');
	await seconds.fill('150');
	await expect(mgr.getByText('2 min 30 s')).toBeVisible();
	await mgr.getByRole('button', { name: 'Save' }).click();
	await expect(mgr.getByText('Settings saved')).toBeVisible();
	await mgr.reload();
	await expect(seconds).toHaveValue('150');

	const { event } = await (
		await mgr.request.post(`${API_URL}/api/events`, {
			data: { name: `E2E Window ${Date.now().toString(36)}` }
		})
	).json();
	const { invite } = await (
		await mgr.request.post(`${API_URL}/api/events/${event.id}/invites`, {
			data: {}
		})
	).json();
	expect((await (await mgr.request.get(`${API_URL}/api/invites/${invite.id}/code`)).json()).windowMs).toBe(150_000);

	// Back to the default for the other tests.
	await mgr.request.put(`${API_URL}/api/admin/settings`, {
		data: { joinCodeWindowSec: 120 }
	});
});
