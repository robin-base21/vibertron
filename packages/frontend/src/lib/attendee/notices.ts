import type { EventStatus, ParticipantStatus, VotingPhase } from 'common';
import type { Tab } from './steps';

/** The parts of the attendee's state that are worth telling them about when they change. */
export interface Facts {
	status: EventStatus;
	phase: VotingPhase;
	paused: boolean;
	endsAt: number | null;
	/** Ten minutes or less on a running build. */
	tenLeft: boolean;
	me: ParticipantStatus;
	name: string;
	teamId: string | null;
	codename: string | null;
	project: string | null;
	stationId: string | null;
	/** "Main Hall, station 03" */
	place: string | null;
	/** Names by pairing id. */
	asking: Record<string, string>;
	paired: Record<string, string>;
}

export interface NoticeText {
	text: string;
	tab: Tab;
}

const order: VotingPhase[] = ['none', 'group', 'pitch', 'results'];

/**
 * What changed for this person. Compares two states instead of listening to events, so a phone that
 * slept through something is told when it wakes, and going back a step is told as such.
 * `own` holds names this person just typed themselves: no notice for those.
 */
export function noticesFor(
	prev: Facts,
	next: Facts,
	own: ReadonlySet<string> = new Set()
): NoticeText[] {
	const out: NoticeText[] = [];
	const say = (text: string, tab: Tab = 'now') => out.push({ text, tab });
	if (next.me === 'rejected') return out;

	const launched = (f: Facts) => f.status === 'live' || f.status === 'ended';
	const undone = launched(prev) && !launched(next);
	if (undone) {
		say(
			'The launch was undone. Teams, projects and messages were cleared; your friends are still paired.'
		);
		return out;
	}

	for (const [id, name] of Object.entries(next.asking))
		if (!(id in prev.asking)) say(`${name} asked to pair with you`, 'team');
	for (const [id, name] of Object.entries(next.paired))
		// Only the person who asked: whoever accepted just tapped it.
		if (!(id in prev.paired) && !(id in prev.asking)) say(`You and ${name} are paired`, 'team');

	if (launched(next) && next.stationId && next.stationId !== prev.stationId) {
		if (prev.me === 'pending') say(`You’re in! Go to ${next.place}`);
		else if (!prev.stationId) say(`We’ve launched! Go to ${next.place}`);
		else if (prev.teamId !== next.teamId) say(`You’re on another team now. Go to ${next.place}`);
		else say(`Your station changed. Go to ${next.place}`);
	}

	if (prev.phase !== next.phase) {
		const back = order.indexOf(next.phase) < order.indexOf(prev.phase);
		if (next.phase === 'none')
			say('Voting was cancelled. You can edit your project again', 'project');
		else if (next.phase === 'group')
			say(back ? 'The team round is open again' : 'Voting has started: rank your team’s projects');
		else if (next.phase === 'pitch')
			say(back ? 'The pitches are open for votes again' : 'Rank the pitches now');
		else say('The results are in');
	}

	if (prev.status === 'live' && next.status === 'ended' && next.phase === 'none')
		say('The build is over. Voting comes next');
	if (prev.status === 'ended' && next.status === 'live') say('The build is open again');
	if (prev.status === 'live' && next.status === 'live') {
		if (prev.paused !== next.paused)
			say(next.paused ? 'The organisers stopped the clock' : 'The clock is running again');
		else if (prev.endsAt !== null && next.endsAt !== null && prev.endsAt !== next.endsAt)
			say(next.endsAt > prev.endsAt ? 'You have more time' : 'The build ends earlier now');
		if (!prev.tenLeft && next.tenLeft) say('10 minutes left', 'project');
	}

	const renamed = (a: string | null, b: string | null) =>
		a !== null && b !== null && a !== b && !own.has(b);
	if (renamed(prev.name, next.name))
		say(`The organisers changed your name to ${next.name}`, 'team');
	if (
		prev.teamId &&
		prev.teamId === next.teamId &&
		next.codename &&
		prev.codename !== next.codename &&
		!own.has(next.codename)
	)
		say(`Your team is called ${next.codename} now`, 'team');
	if (renamed(prev.project, next.project))
		say(`The organisers renamed your project to ${next.project}`, 'project');
	return out;
}
