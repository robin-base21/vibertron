import {
	timeLeft,
	type EventDTO,
	type ProjectDTO,
	type TeamDTO,
	type VotingActionBody,
	type VotingStateDTO
} from 'common';
import { hms } from '$lib/blueprint/live.svelte';

/** Manager-confirmed lifecycle steps after launch: ending or undoing the build plus the voting actions. */
export type LifecycleAction = 'end' | 'undo-launch' | VotingActionBody['action'];

export type Stage = 'draft' | 'open' | 'live' | 'ended' | 'group' | 'pitch' | 'results';

export const STAGES: { id: Stage; label: string }[] = [
	{ id: 'draft', label: 'Draft' },
	{ id: 'open', label: 'Open' },
	{ id: 'live', label: 'Live' },
	{ id: 'ended', label: 'Time’s up' },
	{ id: 'group', label: 'Team vote' },
	{ id: 'pitch', label: 'Pitch vote' },
	{ id: 'results', label: 'Results' }
];

/** A live event whose clock ran out counts as "time's up" even before the server sweep. */
export function stageOf(
	event: Pick<EventDTO, 'status' | 'votingPhase' | 'endsAt' | 'pausedAt'>,
	now: number
): Stage {
	if (event.votingPhase !== 'none') return event.votingPhase;
	if (event.status === 'live' && (timeLeft(event, now) ?? 1) <= 0) return 'ended';
	return event.status;
}

/** The step back offered at each stage. */
export const BACK: Partial<Record<Stage, { action: LifecycleAction; label: string }>> = {
	live: { action: 'undo-launch', label: 'Undo launch…' },
	ended: { action: 'undo-launch', label: 'Undo launch…' },
	group: { action: 'reset', label: 'Cancel voting…' },
	pitch: { action: 'reopen-group', label: 'Back to team vote…' },
	results: { action: 'reopen-pitch', label: 'Back to pitch vote…' }
};

export interface Confirmation {
	title: string;
	points: string[];
	confirmLabel: string;
	danger?: boolean;
}

interface Context {
	event: EventDTO;
	now: number;
	teams: TeamDTO[];
	projects: ProjectDTO[];
	voting: VotingStateDTO | null;
}

const listNames = (names: string[], max = 6) =>
	names.length <= max
		? names.join(', ')
		: `${names.slice(0, max).join(', ')} and ${names.length - max} more`;

const teamName = (t: TeamDTO) => t.codename ?? t.name;

/** What a step will do, spelled out for the confirmation dialog. */
export function confirmationFor(
	action: LifecycleAction,
	{ event, now, teams, projects, voting }: Context
): Confirmation {
	const left = timeLeft(event, now) ?? 0;
	const running = event.status === 'live' && left > 0;
	switch (action) {
		case 'end':
			return {
				title: 'End the build?',
				points: [
					`The countdown stops now${running ? ` (${hms(left)} left)` : ''} and messaging closes.`,
					'Voting does not start until you confirm it. You can still reopen the build.'
				],
				confirmLabel: 'End event',
				danger: true
			};
		case 'undo-launch': {
			const people = teams.reduce((n, t) => n + t.members.length, 0);
			return {
				title: 'Undo the launch?',
				points: [
					`Everyone goes back to the lobby: ${people} people keep their place and their friends.`,
					`Deleted for good: ${teams.length} teams with their codenames, ${projects.length} projects with their slides, and all messages.`,
					'The next launch forms new teams.'
				],
				confirmLabel: 'Undo launch',
				danger: true
			};
		}
		case 'start': {
			const members = teams.flatMap((t) => t.members);
			const named = new Set(projects.map((p) => p.participantId));
			const missing = members.filter((m) => !named.has(m.participantId)).map((m) => m.displayName);
			return {
				title: 'Start voting?',
				points: [
					...(running ? [`Ends the build now (${hms(left)} left).`] : []),
					`${projects.length} of ${members.length} attendees named a project.`,
					...(missing.length
						? [`No project yet: ${listNames(missing)}. They can still vote.`]
						: []),
					`${projects.filter((p) => p.link || p.deckSize).length} of ${projects.length} projects submitted a link or slides. Everyone can see them from now on.`,
					'Project names and links lock. Slides can still be updated until pitch voting opens.',
					'The TV switches to team voting. The team round closes by itself once every team has voted.'
				],
				confirmLabel: running ? 'End build and start voting' : 'Start voting'
			};
		}
		case 'close-group': {
			const open = (voting?.group.perTeam ?? [])
				.filter((p) => p.eligible > 0 && p.cast < p.eligible)
				.map((p) => {
					const t = teams.find((x) => x.id === p.teamId);
					return `${t ? teamName(t) : p.teamId} ${p.cast}/${p.eligible}`;
				});
			return {
				title: 'Close the team round?',
				points: [
					...(open.length
						? [`Still voting: ${listNames(open)}. They are tallied with the ballots they have.`]
						: []),
					'The TV reveals the pitches and pitch voting opens.'
				],
				confirmLabel: 'Close team round'
			};
		}
		case 'close-pitch':
			return {
				title: 'Reveal the winner?',
				points: [
					`${voting?.pitch.cast ?? 0} of ${voting?.pitch.eligible ?? 0} ballots cast.`,
					'Pitch voting closes and the TV reveals the winner and the full ranking.'
				],
				confirmLabel: 'Reveal winner'
			};
		case 'reopen-group':
			return {
				title: 'Go back to the team vote?',
				points: [
					'Team votes stay and can be changed. Slides can be updated again.',
					'If the same projects win, the pitch votes stay too. Otherwise people rank the pitches again.',
					'The round won’t close by itself this time: you close it.'
				],
				confirmLabel: 'Back to team vote'
			};
		case 'reopen-pitch':
			return {
				title: 'Go back to the pitch vote?',
				points: [
					'The winner disappears from the TV and from phones.',
					'All votes stay and can be changed until you reveal the winner again.',
					...(event.publishedToSiteAt
						? ['The website keeps showing the old result until you publish again.']
						: [])
				],
				confirmLabel: 'Back to pitch vote'
			};
		case 'reset':
			return {
				title: 'Reset voting?',
				points: [
					'All ballots and results are deleted.',
					'Projects unlock for editing and the TV leaves voting.'
				],
				confirmLabel: 'Reset voting',
				danger: true
			};
	}
}
