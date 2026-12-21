import { afterAll, beforeAll, expect, test } from 'bun:test';
import { emptyBlueprint, timeLeft, type AttendeeContextDTO, type EventDTO, type LiveSnapshotDTO, type ParticipantDTO, type TeamDTO } from 'common';
import { eq } from 'drizzle-orm';
import { events } from '../src/db/schema';
import { endExpiredEvents } from '../src/routes/launch';
import { ADMIN, bootTestServer, connectWS, type Client } from './helpers';

// What a manager can still change once an event is running.

const MIN = 60_000;
let srv: Awaited<ReturnType<typeof bootTestServer>>;
let mgr: Client;
let other: Client;

beforeAll(async () => {
	srv = await bootTestServer({ autoEndIntervalMs: 600_000 });
	const admin = srv.client();
	await admin.login(ADMIN.email, ADMIN.password);
	for (const n of ['flex', 'other']) await admin.post('/api/admin/users', { email: `${n}@test.dev`, password: 'some-password', displayName: n, role: 'manager' });
	mgr = srv.client();
	await mgr.login('flex@test.dev', 'some-password');
	other = srv.client();
	await other.login('other@test.dev', 'some-password');
});
afterAll(() => srv.close());

interface Person {
	c: Client;
	pid: string;
	name: string;
}

async function setup(names: string[], teamSize = 2) {
	const event = (await mgr.post('/api/events', { name: 'Flex Jam' })).body.event as EventDTO;
	const base = `/api/events/${event.id}`;
	await mgr.patch(base, { status: 'open' });
	const invite = (await mgr.post(`${base}/invites`, {})).body.invite;
	const join = async (name: string): Promise<Person> => {
		const c = srv.client();
		const code = (await mgr.get(`/api/invites/${invite.id}/code`)).body.code;
		const r = await c.post(`/api/join/${invite.token}`, { code, displayName: name });
		return { c, name, pid: r.body.participant.id };
	};
	const people: Person[] = [];
	for (const n of names) people.push(await join(n));
	const bp = emptyBlueprint('Flex', '2026-12-21');
	bp.segments.push({ id: 'hall', name: 'Hall', shape: 'rect', points: [[0, 0], [500, 500]], labelPos: [250, 250], stations: { count: 12, layout: 'grid', confirmed: true } });
	await mgr.put(`${base}/blueprint`, { blueprint: bp, version: 0 });
	const launch = async () => (await mgr.post(`${base}/launch`, { teamSize, durationMin: 60, seed: 3 })).body.teams as TeamDTO[];
	const teams = await launch();
	const personOf = (id: string) => people.find((p) => p.pid === id)!;
	return {
		event,
		slug: event.slug,
		base,
		people,
		teams,
		join,
		launch,
		members: (t: TeamDTO) => t.members.map((m) => personOf(m.participantId)),
		time: (body: unknown, c = mgr) => c.post(`${base}/time`, body),
		vote: (action: string) => mgr.post(`${base}/voting`, { action }),
		snap: async () => (await srv.client().get(`/api/e/${event.slug}/live`)).body as LiveSnapshotDTO,
		me: async (p: Person) => (await p.c.get(`/api/e/${event.slug}/me`)).body as AttendeeContextDTO,
		project: async (p: Person, name: string) => (await p.c.put(`/api/e/${event.slug}/project`, { name })).body.project.id as string,
		ballot: (p: Person, round: string, ranking: string[]) => p.c.put(`/api/e/${event.slug}/ballot`, { round, ranking })
	};
}

test('clock: add, take off, set, pause, resume, reopen', async () => {
	const e = await setup(['A', 'B']);
	const start = (await e.snap()).event.endsAt!;
	expect((await e.time({ action: 'add', minutes: 15 })).body.event.endsAt).toBe(start + 15 * MIN);
	expect((await e.time({ action: 'add', minutes: -5 })).body.event.endsAt).toBe(start + 10 * MIN);
	expect((await e.time({ action: 'add', minutes: -600 })).status).toBe(409);
	expect((await e.time({ action: 'add', minutes: 5 }, other)).status).toBe(403);
	expect((await e.time({ action: 'add', minutes: 5 }, e.people[0]!.c)).status).toBe(403);
	const target = Date.now() + 30 * MIN;
	expect((await e.time({ action: 'set', endsAt: target })).body.event.endsAt).toBe(target);

	const ws = await connectWS(srv.url);
	ws.send({ type: 'subscribe', slug: e.slug, scope: 'public' });
	await ws.next('subscribed');
	const paused = (await e.time({ action: 'pause' })).body.event as EventDTO;
	expect(paused).toMatchObject({ status: 'live', endsAt: target });
	expect((await ws.next('event.updated')).event.pausedAt).toBe(paused.pausedAt);
	ws.close();
	// A paused event outlives its old end time, and resuming gives the same time back.
	const left = timeLeft(paused, Date.now())!;
	endExpiredEvents(srv.app, new Date(target + 60 * MIN));
	expect((await e.snap()).event.status).toBe('live');
	const resumed = (await e.time({ action: 'resume' })).body.event as EventDTO;
	expect(resumed.pausedAt).toBeNull();
	expect(Math.abs(timeLeft(resumed, Date.now())! - left)).toBeLessThan(500);

	// Ending while paused, even past the old end time, ends it now.
	await e.time({ action: 'pause' });
	srv.app.db.update(events).set({ endsAt: new Date(Date.now() - MIN), pausedAt: new Date(Date.now() - 2 * MIN) }).where(eq(events.id, e.event.id)).run();
	const ended = (await mgr.post(`${e.base}/end`)).body.event as EventDTO;
	expect(ended).toMatchObject({ status: 'ended', pausedAt: null });
	expect(Date.now() - ended.endsAt!).toBeLessThan(1000);
	expect((await e.time({ action: 'add', minutes: 5 })).status).toBe(409);
	const reopened = (await e.time({ action: 'reopen', minutes: 10 })).body.event as EventDTO;
	expect(reopened.status).toBe('live');
	expect(Math.abs(reopened.endsAt! - Date.now() - 10 * MIN)).toBeLessThan(1000);
	expect((await e.time({ action: 'reopen', minutes: 10 })).status).toBe(409);
});

test('managers correct names, codenames and projects', async () => {
	const e = await setup(['Ana', 'Bo', 'Cy', 'Di']);
	const [a] = e.people as [Person];
	const team = (await e.me(a)).team!;
	const ws = await connectWS(srv.url, a.c.cookie);
	const renamed = await mgr.patch(`${e.base}/participants/${a.pid}`, { displayName: ' Anna ' });
	expect(renamed.body.participant.displayName).toBe('Anna');
	expect((await ws.next('participant.updated')).participant.displayName).toBe('Anna');
	ws.close();
	expect((await e.snap()).teams.flatMap((t) => t.members).some((m) => m.displayName === 'Anna')).toBe(true);
	expect((await other.patch(`${e.base}/participants/${a.pid}`, { displayName: 'X' })).status).toBe(403);
	expect((await a.c.patch(`${e.base}/participants/${a.pid}`, { displayName: 'X' })).status).toBe(403);

	expect((await other.patch(`/api/teams/${team.id}`, { codename: 'Nope' })).status).toBe(403);
	expect((await mgr.patch(`/api/teams/${team.id}`, { codename: 'Fixed' })).body.team.codename).toBe('Fixed');

	// A manager adds a project; the public choice can't be made for the author.
	const url = `${e.base}/participants/${a.pid}/project`;
	const made = await mgr.put(url, { name: 'Thing', showcase: true });
	expect(made.body.project).toMatchObject({ name: 'Thing', showcase: null });
	await a.c.put(`/api/e/${e.slug}/project/showcase`, { showcase: true });
	expect((await mgr.put(url, { name: 'Better Thing', link: 'https://example.com' })).body.project).toMatchObject({ id: made.body.project.id, name: 'Better Thing', showcase: true });
	expect((await other.put(url, { name: 'X' })).status).toBe(403);

	// Still possible after the end and during voting, but no new projects by then.
	await e.vote('start');
	expect((await mgr.put(url, { name: 'Best Thing' })).status).toBe(200);
	expect((await mgr.put(`${e.base}/participants/${e.people[1]!.pid}/project`, { name: 'Too Late' })).status).toBe(409);
	expect((await mgr.patch(`/api/teams/${team.id}`, { codename: 'Fixed Again' })).status).toBe(200);
	expect((await a.c.patch(`/api/teams/${team.id}`, { codename: 'Mine' })).status).toBe(409);
});

test('removing someone from a live event frees the seat; the last one takes the team along', async () => {
	const e = await setup(['A', 'B', 'C']);
	const pair = e.teams.find((t) => t.members.length === 2)!;
	const solo = e.teams.find((t) => t.members.length === 1)!;
	const [a, b] = e.members(pair) as [Person, Person];
	const ws = await connectWS(srv.url);
	ws.send({ type: 'subscribe', slug: e.slug, scope: 'public' });
	await ws.next('subscribed');
	expect((await mgr.del(`${e.base}/participants/${a.pid}`)).status).toBe(200);
	expect(await ws.next('event.refresh')).toMatchObject({ eventId: e.event.id });
	ws.close();
	expect((await a.c.get(`/api/e/${e.slug}/me`)).status).toBe(403);
	expect((await e.me(b)).team!.members).toHaveLength(1);
	await mgr.del(`${e.base}/participants/${solo.members[0]!.participantId}`);
	expect((await e.snap()).teams.map((t) => t.id)).toEqual([pair.id]);
	expect((await e.snap()).participantCount).toBe(1);
});

test('undo launch: back to the lobby with everyone, and launch again', async () => {
	const e = await setup(['A', 'B', 'C', 'D']);
	await e.project(e.people[0]!, 'Gone');
	const late = await e.join('Late');
	expect((await other.post(`${e.base}/undo-launch`)).status).toBe(403);
	const undone = (await mgr.post(`${e.base}/undo-launch`)).body.event as EventDTO;
	expect(undone).toMatchObject({ status: 'open', endsAt: null, startedAt: null, participantCount: 5 });
	const me = await e.me(e.people[0]!);
	expect(me).toMatchObject({ team: null, project: null, stationId: null });
	expect((await e.me(late)).participant.status).toBe('active');
	expect((await e.snap()).teams).toEqual([]);
	expect((await mgr.post(`${e.base}/undo-launch`)).status).toBe(409);
	expect((await e.launch()).flatMap((t) => t.members)).toHaveLength(5);
});

test('voting: go back a round with the ballots kept, late voters, removed projects', async () => {
	const e = await setup(['A', 'B', 'C', 'D']);
	const [t1, t2] = e.teams as [TeamDTO, TeamDTO];
	const [a, b] = e.members(t1) as [Person, Person];
	const [c, d] = e.members(t2) as [Person, Person];
	const [pa, pb, pc] = [await e.project(a, 'PA'), await e.project(b, 'PB'), await e.project(c, 'PC')];
	expect((await e.vote('reopen-group')).status).toBe(409);
	await e.vote('start');

	// Let in during the team round: no team ballot, so the round doesn't wait for them.
	const late = await e.join('Late');
	const ok = await mgr.post(`${e.base}/participants/${late.pid}/approve`, { teamId: t1.id });
	expect((ok.body.participant as ParticipantDTO).skipsGroupVote).toBe(true);
	expect((await e.ballot(late, 'group', [pa, pb])).status).toBe(403);
	await e.ballot(a, 'group', [pa, pb]);
	expect((await e.ballot(b, 'group', [pa, pb])).body.voting).toMatchObject({ phase: 'pitch', pitch: { cast: 0, eligible: 5 } });
	expect((await e.ballot(late, 'pitch', [pc, pa])).status).toBe(200);

	// Undo launch and removing a project's author wait until voting steps back.
	expect((await mgr.post(`${e.base}/undo-launch`)).status).toBe(409);
	expect((await mgr.del(`${e.base}/participants/${b.pid}`)).status).toBe(409);
	expect((await mgr.del(`${e.base}/participants/${d.pid}`)).status).toBe(200);

	// Results -> pitch: ballots still there.
	await e.vote('close-pitch');
	expect((await e.vote('reopen-pitch')).body.voting).toMatchObject({ phase: 'pitch', pitch: { cast: 1, eligible: 4 } });
	expect((await e.vote('reopen-pitch')).status).toBe(409);

	// Pitch -> team round: all ballots are in, but changing one doesn't close it again.
	const back = (await e.vote('reopen-group')).body.voting;
	expect(back).toMatchObject({ phase: 'group', group: { teamsDone: 1, teamsTotal: 1, autoClose: false } });
	expect((await e.ballot(a, 'group', [pa, pb])).body.voting.phase).toBe('group');
	// Same pitches as before: the pitch ballot survives.
	expect((await e.vote('close-group')).body.voting.pitch.cast).toBe(1);

	// Other pitches: it is dropped.
	await e.vote('reopen-group');
	await e.ballot(a, 'group', [pb, pa]);
	await e.ballot(b, 'group', [pb, pa]);
	const next = (await e.vote('close-group')).body.voting;
	expect(next.pitches.map((p: { id: string }) => p.id)).toEqual(t1.position < t2.position ? [pb, pc] : [pc, pb]);
	expect(next.pitch.cast).toBe(0);

	// In the team round, a removed project leaves the ballots too.
	await e.vote('reopen-group');
	expect((await mgr.del(`${e.base}/participants/${b.pid}`)).status).toBe(200);
	expect((await e.me(a)).ballots.group).toEqual([pa]);

	// Reset: a clean start for everyone.
	expect((await e.vote('reset')).body.voting.group.autoClose).toBe(true);
	expect((await e.me(late)).participant.skipsGroupVote).toBe(false);
});
