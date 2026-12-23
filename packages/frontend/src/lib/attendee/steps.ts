import { deckOpen, type EventStatus, type ParticipantStatus, type VotingPhase } from 'common';

export const TABS = ['now', 'team', 'project', 'room'] as const;
export type Tab = (typeof TABS)[number];

/** What the next step depends on. Always read from the current state, so undoing a stage just works. */
export interface StepInput {
	status: EventStatus;
	phase: VotingPhase;
	me: ParticipantStatus;
	/** Null until on a team. */
	stationId: string | null;
	/** They tapped "I'm here" at this station. */
	atStation: boolean;
	codename: string | null;
	project: { showcase: boolean | null; deckSize: number | null } | null;
	/** Name of someone asking to pair, if any. */
	askedBy: string | null;
	/** Pairings made or asked for. */
	friends: number;
	/** A vote is open and this person's ballot isn't in. */
	needsBallot: boolean;
}

export interface Step {
	id: 'answer' | 'friend' | 'station' | 'codename' | 'project' | 'showcase' | 'slides' | 'done';
	title: string;
	text: string;
	action?: { label: string; tab: Tab };
}

const building = (i: StepInput) =>
	i.me === 'active' &&
	i.stationId !== null &&
	(i.status === 'live' || i.status === 'ended') &&
	i.phase === 'none';

/** The one thing to do next; null when the screen itself says it (voting, results) or there is only waiting. */
export function nextStep(i: StepInput): Step | null {
	if (i.me === 'rejected') return null;
	if (i.me === 'pending') {
		if (i.friends > 0) return null;
		return {
			id: 'friend',
			title: 'Came with a friend?',
			text: 'Add their code and the organiser can put you on their team.',
			action: { label: 'Add a friend', tab: 'team' }
		};
	}
	if (i.status === 'draft' || i.status === 'open') {
		if (i.askedBy)
			return {
				id: 'answer',
				title: `${i.askedBy} asked to pair`,
				text: 'Say yes and you’ll be on the same team.',
				action: { label: 'Answer', tab: 'team' }
			};
		if (i.friends > 0) return null;
		return {
			id: 'friend',
			title: 'Came with a friend?',
			text: 'Pair up before launch to be on the same team.',
			action: { label: 'Pair with a friend', tab: 'team' }
		};
	}
	if (!building(i)) return null;

	const live = i.status === 'live';
	if (live && !i.atStation)
		return { id: 'station', title: 'Find your station', text: 'It’s marked on the map below.' };
	if (live && !i.codename)
		return {
			id: 'codename',
			title: 'Name your team',
			text: 'It goes on the venue screen and lets you post in the room.',
			action: { label: 'Pick a name', tab: 'team' }
		};
	if (!i.project)
		return {
			id: 'project',
			title: 'Add your project',
			text: live
				? 'A name is enough for now. You can change it until voting starts.'
				: 'Add it before voting starts, or it can’t be voted on.',
			action: { label: 'Add project', tab: 'project' }
		};
	if (i.project.showcase === null)
		return {
			id: 'showcase',
			title: 'Show it on our website?',
			text: 'Choose yes or no. It stays private until you choose.',
			action: { label: 'Choose', tab: 'project' }
		};
	if (!i.project.deckSize && deckOpen(i.phase))
		return {
			id: 'slides',
			title: 'Got slides?',
			text: 'Optional. Add a PDF if you want to show one when you pitch.',
			action: { label: 'Add slides', tab: 'project' }
		};
	return {
		id: 'done',
		title: 'You’re all set',
		text: live ? 'Keep building. We’ll tell you when voting starts.' : 'Voting starts soon.'
	};
}

/** Tabs that get a dot: something there is waiting for this person. Optional things don't count. */
export function tabsNeedingYou(i: StepInput): Record<Tab, boolean> {
	const prelaunch = i.status === 'draft' || i.status === 'open';
	const live = building(i) && i.status === 'live';
	return {
		now: i.needsBallot || (live && !i.atStation),
		team: (prelaunch && i.askedBy !== null) || (live && !i.codename),
		project: building(i) && (!i.project || i.project.showcase === null),
		room: false
	};
}
