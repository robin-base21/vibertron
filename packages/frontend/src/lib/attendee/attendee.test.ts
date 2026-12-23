/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { noticesFor, type Facts } from './notices';
import { linkParts } from './links';
import { nextStep, tabsNeedingYou, type StepInput } from './steps';

const base: StepInput = {
	status: 'live',
	phase: 'none',
	me: 'active',
	stationId: 'hall-01',
	atStation: true,
	codename: 'Owls',
	project: { showcase: true, deckSize: 10 },
	askedBy: null,
	friends: 0,
	needsBallot: false
};
const step = (over: Partial<StepInput>) => nextStep({ ...base, ...over })?.id ?? null;

describe('next step', () => {
	test('before launch: answer a request, else pair, else wait', () => {
		const open = { status: 'open', stationId: null, codename: null, project: null } as const;
		expect(step({ ...open, askedBy: 'Bo' })).toBe('answer');
		expect(step(open)).toBe('friend');
		expect(step({ ...open, friends: 1 })).toBeNull();
	});

	test('building: station, codename, project, website, slides, done', () => {
		expect(step({ atStation: false, codename: null, project: null })).toBe('station');
		expect(step({ codename: null, project: null })).toBe('codename');
		expect(step({ project: null })).toBe('project');
		expect(step({ project: { showcase: null, deckSize: null } })).toBe('showcase');
		expect(step({ project: { showcase: false, deckSize: null } })).toBe('slides');
		expect(step({})).toBe('done');
	});

	test('build ended: codenames are closed, projects are not', () => {
		expect(step({ status: 'ended', atStation: false, codename: null, project: null })).toBe(
			'project'
		);
	});

	test('nothing while voting, without a team or when turned away', () => {
		expect(step({ status: 'ended', phase: 'group', project: null })).toBeNull();
		expect(step({ stationId: null })).toBeNull();
		expect(step({ me: 'rejected' })).toBeNull();
	});

	test('dots: only what needs you, never optional slides', () => {
		const none = { now: false, team: false, project: false, room: false };
		expect(tabsNeedingYou({ ...base, project: { showcase: true, deckSize: null } })).toEqual(none);
		expect(tabsNeedingYou({ ...base, atStation: false, codename: null, project: null })).toEqual({
			now: true,
			team: true,
			project: true,
			room: false
		});
		expect(tabsNeedingYou({ ...base, status: 'ended', phase: 'pitch', needsBallot: true })).toEqual(
			{ ...none, now: true }
		);
	});
});

const live: Facts = {
	status: 'live',
	phase: 'none',
	paused: false,
	endsAt: 1000,
	tenLeft: false,
	me: 'active',
	name: 'Ann',
	teamId: 't1',
	codename: 'Owls',
	project: 'Radar',
	stationId: 'hall-01',
	place: 'Hall, station 01',
	asking: {},
	paired: {}
};
const open: Facts = {
	...live,
	status: 'open',
	endsAt: null,
	teamId: null,
	codename: null,
	project: null,
	stationId: null,
	place: null
};
const say = (prev: Facts, next: Partial<Facts>, own?: Set<string>) =>
	noticesFor(prev, { ...prev, ...next }, own).map((n) => n.text);

describe('notices', () => {
	test('nothing changed, nothing said', () => expect(say(live, {})).toEqual([]));

	test('launch waits for the station, and is said once', () => {
		const started: Facts = { ...open, status: 'live', endsAt: 1000 };
		expect(noticesFor(open, started)).toEqual([]);
		expect(noticesFor(started, live).map((n) => n.text)).toEqual([
			'We’ve launched! Go to Hall, station 01'
		]);
	});

	test('slept through the launch', () => {
		expect(noticesFor(open, live)[0]!.text).toStartWith('We’ve launched!');
	});

	test('late arrival let in, moved, other team', () => {
		const waiting: Facts = { ...open, status: 'live', me: 'pending' };
		expect(noticesFor(waiting, live)[0]!.text).toStartWith('You’re in!');
		expect(say(live, { stationId: 'hall-02', place: 'Hall, station 02' })).toEqual([
			'Your station changed. Go to Hall, station 02'
		]);
		expect(
			say(live, {
				stationId: 'hall-02',
				place: 'Hall, station 02',
				teamId: 't2',
				codename: 'Foxes'
			})
		).toEqual(['You’re on another team now. Go to Hall, station 02']);
	});

	test('undoing the launch says one thing', () => {
		expect(noticesFor(live, open)).toHaveLength(1);
		expect(noticesFor(live, open)[0]!.text).toStartWith('The launch was undone');
	});

	test('voting forwards and back', () => {
		const ended: Facts = { ...live, status: 'ended' };
		expect(say(live, { status: 'ended', phase: 'group' })).toEqual([
			'Voting has started: rank your team’s projects'
		]);
		expect(say({ ...ended, phase: 'results' }, { phase: 'pitch' })).toEqual([
			'The pitches are open for votes again'
		]);
		expect(say({ ...ended, phase: 'pitch' }, { phase: 'none' })[0]).toStartWith(
			'Voting was cancelled'
		);
	});

	test('clock: ten minutes, more time and ten minutes again; a resume is not "more time"', () => {
		expect(say(live, { tenLeft: true })).toEqual(['10 minutes left']);
		expect(say({ ...live, tenLeft: true }, { tenLeft: false, endsAt: 5000 })).toEqual([
			'You have more time'
		]);
		expect(say({ ...live, paused: true }, { paused: false, endsAt: 5000 })).toEqual([
			'The clock is running again'
		]);
		// A build launched with less than ten minutes doesn't warn at once.
		expect(noticesFor(open, { ...live, tenLeft: true })).toHaveLength(1);
	});

	test('renames by someone else only', () => {
		expect(say(live, { project: 'Bus Radar' })).toHaveLength(1);
		expect(
			say(live, { project: 'Bus Radar', codename: 'Foxes' }, new Set(['Bus Radar', 'Foxes']))
		).toEqual([]);
	});

	test('pairing: requests, and acceptance only for whoever asked', () => {
		expect(say(open, { asking: { p1: 'Bo' } })).toEqual(['Bo asked to pair with you']);
		expect(say({ ...open, asking: { p1: 'Bo' } }, { asking: {}, paired: { p1: 'Bo' } })).toEqual(
			[]
		);
		expect(say(open, { paired: { p1: 'Bo' } })).toEqual(['You and Bo are paired']);
	});
});

describe('links in announcements', () => {
	test('http(s) and www. links become links; trailing punctuation stays text', () => {
		expect(linkParts('Slides: https://ex.com/a?b=1. Wifi at www.ex.org!')).toEqual([
			{ text: 'Slides: ' },
			{ text: 'https://ex.com/a?b=1', href: 'https://ex.com/a?b=1' },
			{ text: '. Wifi at ' },
			{ text: 'www.ex.org', href: 'https://www.ex.org' },
			{ text: '!' }
		]);
	});

	test('plain text, and things that only look like links, stay text', () => {
		expect(linkParts('Pizza at 6')).toEqual([{ text: 'Pizza at 6' }]);
		expect(linkParts('javascript:alert(1) and ftp://x')).toEqual([
			{ text: 'javascript:alert(1) and ftp://x' }
		]);
	});

	test('a link in brackets keeps the closing bracket out', () => {
		expect(linkParts('(see https://ex.com)')).toEqual([
			{ text: '(see ' },
			{ text: 'https://ex.com', href: 'https://ex.com' },
			{ text: ')' }
		]);
	});
});
