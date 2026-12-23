import { afterAll, beforeAll, expect, test } from 'bun:test';
import { joinCodeWindow } from 'common';
import { joinCodeFor, verifyJoinCode } from '../src/joinCode';
import { joinCodeWindowsMs, updatePlatformSettings } from '../src/settings';
import { ADMIN, bootTestServer, type Client } from './helpers';

let srv: Awaited<ReturnType<typeof bootTestServer>>;
let admin: Client;
let mgr: Client;
beforeAll(async () => {
	srv = await bootTestServer();
	admin = srv.client();
	await admin.login(ADMIN.email, ADMIN.password);
	await admin.post('/api/admin/users', { email: 'set@test.dev', password: 'manager-pw', displayName: 'Set', role: 'manager' });
	mgr = srv.client();
	await mgr.login('set@test.dev', 'manager-pw');
});
afterAll(() => srv.close());

test('only admins read and change the platform settings; bounds are checked', async () => {
	expect((await mgr.get('/api/admin/settings')).status).toBe(403);
	expect((await admin.get('/api/admin/settings')).body.settings).toEqual({ joinCodeWindowSec: 120 });
	expect((await mgr.put('/api/admin/settings', { joinCodeWindowSec: 60 })).status).toBe(403);
	expect((await admin.put('/api/admin/settings', { joinCodeWindowSec: 5 })).status).toBe(400);
	expect((await admin.put('/api/admin/settings', { joinCodeWindowSec: 300 })).body.settings).toEqual({ joinCodeWindowSec: 300 });
	expect((await admin.get('/api/admin/settings')).body.settings.joinCodeWindowSec).toBe(300);
});

test('the venue screen gets the set window, and its code lets people join', async () => {
	await admin.put('/api/admin/settings', { joinCodeWindowSec: 90 });
	const event = (await mgr.post('/api/events', { name: 'Window Jam' })).body.event;
	await mgr.patch(`/api/events/${event.id}`, { status: 'open' });
	const invite = (await mgr.post(`/api/events/${event.id}/invites`, {})).body.invite;
	const code = (await mgr.get(`/api/invites/${invite.id}/code`)).body;
	expect(code.windowMs).toBe(90_000);
	expect(code.windowStart % 90_000).toBe(0);
	expect((await srv.client().post(`/api/join/${invite.token}`, { code: code.code, displayName: 'Win' })).status).toBe(201);
});

test('a code shown just before a change keeps working for its old lifetime', () => {
	const db = srv.app.db;
	const secret = 'sw1tch';
	const t0 = 1_800_000_000_000;
	updatePlatformSettings(db, { joinCodeWindowSec: 30 }, t0 - 10 * 60_000);
	updatePlatformSettings(db, { joinCodeWindowSec: 120 }, t0);
	const shown = joinCodeFor(secret, joinCodeWindow(t0, 30_000));
	expect(verifyJoinCode(secret, shown, t0 + 40_000, joinCodeWindowsMs(db, t0 + 40_000))).toBe(true);
	expect(joinCodeWindowsMs(db, t0 + 61_000)).toEqual([120_000]);
	expect(verifyJoinCode(secret, shown, t0 + 61_000, joinCodeWindowsMs(db, t0 + 61_000))).toBe(false);
});
