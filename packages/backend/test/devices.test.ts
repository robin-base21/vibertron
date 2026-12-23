import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { AttendeeContextDTO, DeviceCodeDTO, LiveSnapshotDTO } from 'common';
import { deviceCodes } from '../src/db/schema';
import { ADMIN, bootTestServer, connectWS, type Client } from './helpers';

let srv: Awaited<ReturnType<typeof bootTestServer>>;
let admin: Client;
let mgr: Client;
let other: Client;

beforeAll(async () => {
	srv = await bootTestServer({ autoEndIntervalMs: 600_000 });
	admin = srv.client();
	await admin.login(ADMIN.email, ADMIN.password);
	for (const n of ['mover', 'other']) await admin.post('/api/admin/users', { email: `${n}@test.dev`, password: 'some-password', displayName: n, role: 'manager' });
	mgr = srv.client();
	await mgr.login('mover@test.dev', 'some-password');
	other = srv.client();
	await other.login('other@test.dev', 'some-password');
});
afterAll(() => srv.close());

async function setup() {
	const event = (await mgr.post('/api/events', { name: 'Move Jam' })).body.event;
	const base = `/api/events/${event.id}`;
	await mgr.patch(base, { status: 'open' });
	const invite = (await mgr.post(`${base}/invites`, {})).body.invite;
	const join = async (displayName: string, c = srv.client()) => {
		const code = (await mgr.get(`/api/invites/${invite.id}/code`)).body.code;
		const r = await c.post(`/api/join/${invite.token}`, { code, displayName });
		return { c, pid: r.body.participant.id as string };
	};
	return { event, base, me: `/api/e/${event.slug}/me`, join };
}

test('re-pair: the new phone carries on as the same person, the old one is signed out', async () => {
	const { event, base, me, join } = await setup();
	const ann = await join('Ann');
	const url = `${base}/participants/${ann.pid}/device-code`;
	expect((await other.post(url)).status).toBe(403);
	expect((await ann.c.post(url)).status).toBe(403);

	const first = (await mgr.post(url)).body as DeviceCodeDTO;
	const { code, path } = (await mgr.post(url)).body as DeviceCodeDTO;
	expect(path).toBe(`/move?code=${code}`);
	const phone = srv.client();
	// A newer code replaces the earlier one.
	expect((await phone.post('/api/device-code/claim', { code: first.code })).status).toBe(404);
	// Looking at a code doesn't use it up; typing it with a dash and in lower case works.
	const typed = `${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase();
	expect((await phone.post('/api/device-code/check', { code: typed })).body).toEqual({ displayName: 'Ann', eventName: 'Move Jam' });

	// A host scanning it keeps their own session, and the code stays valid.
	expect((await mgr.post('/api/device-code/claim', { code })).status).toBe(409);

	const oldWs = await connectWS(srv.url, ann.c.cookie);
	const mgrWs = await connectWS(srv.url, mgr.cookie);
	mgrWs.send({ type: 'subscribe', slug: event.slug, scope: 'manage' });
	await mgrWs.next('subscribed');
	const claimed = await phone.post('/api/device-code/claim', { code: typed });
	expect(claimed.body).toMatchObject({ slug: event.slug, user: { displayName: 'Ann' } });
	await oldWs.next('session.moved');
	expect(await mgrWs.next('participant.moved')).toMatchObject({ participantId: ann.pid });
	oldWs.close();
	mgrWs.close();
	expect(((await phone.get(me)).body as AttendeeContextDTO).participant.id).toBe(ann.pid);
	expect((await ann.c.get(me)).status).toBe(401);
	expect((await srv.client().post('/api/device-code/claim', { code })).status).toBe(404);

	// The attendee can move themselves too (e.g. into the installed app).
	const own = (await phone.post(`/api/e/${event.slug}/device-code`)).body as DeviceCodeDTO;
	const app = srv.client();
	expect((await app.post('/api/device-code/claim', { code: own.code })).status).toBe(200);
	expect((await phone.get(me)).status).toBe(401);
});

test('re-pair: codes expire, and staff accounts can’t be taken over', async () => {
	const { base, join } = await setup();
	const bo = await join('Bo');
	const { code } = (await mgr.post(`${base}/participants/${bo.pid}/device-code`)).body as DeviceCodeDTO;
	srv.app.db.update(deviceCodes).set({ expiresAt: new Date(Date.now() - 1) }).run();
	expect((await srv.client().post('/api/device-code/claim', { code })).status).toBe(404);
	const boss = await join('Boss', admin);
	expect((await mgr.post(`${base}/participants/${boss.pid}/device-code`)).status).toBe(409);
});

test('announcements reach everyone and can be taken back', async () => {
	const { event, base, join } = await setup();
	const cy = await join('Cy');
	const ws = await connectWS(srv.url, cy.c.cookie);
	ws.send({ type: 'subscribe', slug: event.slug, scope: 'public' });
	await ws.next('subscribed');
	const url = `${base}/announcements`;
	expect((await cy.c.post(url, { body: 'Hi' })).status).toBe(403);
	expect((await other.post(url, { body: 'Hi' })).status).toBe(403);
	expect((await mgr.post(url, { body: '   ' })).status).toBe(400);
	const { announcement } = (await mgr.post(url, { body: ' Pizza is here ' })).body;
	expect(announcement.body).toBe('Pizza is here');
	expect((await ws.next('announcement.created')).announcement).toEqual(announcement);
	const snap = async () => ((await srv.client().get(`/api/e/${event.slug}/live`)).body as LiveSnapshotDTO).announcements;
	expect(await snap()).toEqual([announcement]);
	expect((await other.del(`/api/announcements/${announcement.id}`)).status).toBe(403);
	expect((await mgr.del(`/api/announcements/${announcement.id}`)).status).toBe(200);
	expect((await ws.next('announcement.removed')).announcementId).toBe(announcement.id);
	expect(await snap()).toEqual([]);
	ws.close();
});
