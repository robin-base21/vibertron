<script lang="ts">
	import { timeLeft, type EventDTO, type TimeBody } from 'common';
	import { launch } from '$lib/api';
	import Countdown from '$lib/components/Countdown.svelte';
	import { clock } from '$lib/stores/clock.svelte';
	import { handleError, toasts } from '$lib/stores/toast.svelte';
	import { Pause, Play } from '@lucide/svelte';

	interface Props {
		event: EventDTO;
		onupdate: (event: EventDTO) => void;
	}

	let { event, onupdate }: Props = $props();

	const STEPS = [-5, 5, 15];
	const DAY = 24 * 60 * 60_000;

	let busy = $state(false);
	let endTime = $state('');
	let reopenMinutes = $state(15);

	const running = $derived(event.status === 'live');
	const paused = $derived(event.pausedAt !== null);
	const canReopen = $derived(event.status === 'ended' && event.votingPhase === 'none');

	const hhmm = (t: number) =>
		new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

	/** The next time the clock on the wall shows `endTime`. */
	const target = $derived.by(() => {
		const [h, m] = endTime.split(':').map(Number);
		if (h === undefined || m === undefined || Number.isNaN(h + m)) return null;
		const d = new Date(clock.now);
		d.setHours(h, m, 0, 0);
		return d.getTime() > clock.now ? d.getTime() : d.getTime() + DAY;
	});
	const tomorrow = $derived(
		target !== null && new Date(target).getDate() !== new Date(clock.now).getDate()
	);

	async function change(body: TimeBody) {
		busy = true;
		try {
			const res = await launch.time(event.id, body);
			onupdate(res.event);
			toasts.success(
				body.action === 'pause'
					? 'Clock paused'
					: res.event.pausedAt === null && res.event.endsAt
						? `The build now ends at ${hhmm(res.event.endsAt)}`
						: 'Time changed'
			);
			if (body.action === 'set') endTime = '';
		} catch (err) {
			handleError(err);
		} finally {
			busy = false;
		}
	}
</script>

<section class="flex flex-col gap-5 border border-bp-line/60 p-5" aria-label="Time">
	<div class="flex flex-col gap-6 sm:flex-row sm:items-center">
		<div class="flex flex-col">
			<span class={['bp-label text-sm', paused ? 'text-bp-accent' : 'opacity-70']}
				>{paused ? 'Clock paused' : running ? 'Time left' : 'Event ended'}</span
			>
			<Countdown
				endsAt={running ? event.endsAt : 0}
				pausedAt={running ? event.pausedAt : null}
				class="text-6xl"
			/>
		</div>
		<dl class="grid flex-1 grid-cols-3 gap-4 font-mono text-sm">
			<div>
				<dt class="bp-label text-sm opacity-70">Team size</dt>
				<dd>{event.teamSize ?? '—'}</dd>
			</div>
			<div>
				<dt class="bp-label text-sm opacity-70">Planned</dt>
				<dd>{event.durationMin ?? '—'} min</dd>
			</div>
			<div>
				<dt class="bp-label text-sm opacity-70">{running ? 'Ends' : 'Ended'}</dt>
				<dd>{paused ? 'after the pause' : event.endsAt ? hhmm(event.endsAt) : '—'}</dd>
			</div>
		</dl>
	</div>

	{#if running}
		{@const left = timeLeft(event, clock.now) ?? 0}
		<div class="flex flex-wrap items-center gap-2 border-t border-bp-line/20 pt-4">
			{#each STEPS as minutes (minutes)}
				<button
					class="btn btn-outline font-mono btn-sm"
					disabled={busy || left + minutes * 60_000 <= 0}
					aria-label="{minutes > 0 ? 'Add' : 'Take off'} {Math.abs(minutes)} minutes"
					onclick={() => change({ action: 'add', minutes })}
				>
					{minutes > 0 ? '+' : '−'}{Math.abs(minutes)} min
				</button>
			{/each}
			{#if paused}
				<button
					class="btn bp-label btn-primary btn-sm"
					disabled={busy}
					onclick={() => change({ action: 'resume' })}><Play size={14} /> Resume</button
				>
			{:else}
				<button
					class="btn btn-outline bp-label btn-sm"
					disabled={busy || left <= 0}
					onclick={() => change({ action: 'pause' })}><Pause size={14} /> Pause</button
				>
				<form
					class="flex items-center gap-2 sm:ml-auto"
					onsubmit={(e) => {
						e.preventDefault();
						if (target !== null) change({ action: 'set', endsAt: target });
					}}
				>
					<label class="flex items-center gap-2 text-sm">
						End at
						<input
							type="time"
							class="input w-32 font-mono input-sm"
							required
							bind:value={endTime}
						/>
					</label>
					<button class="btn btn-outline bp-label btn-sm" disabled={busy || target === null}>
						{tomorrow ? 'Set for tomorrow' : 'Set'}
					</button>
				</form>
			{/if}
		</div>
	{:else if canReopen}
		<form
			class="flex flex-wrap items-center gap-2 border-t border-bp-line/20 pt-4 text-sm"
			onsubmit={(e) => {
				e.preventDefault();
				change({ action: 'reopen', minutes: reopenMinutes });
			}}
		>
			<label class="flex items-center gap-2">
				Not finished yet? Give them
				<input
					type="number"
					class="input w-20 font-mono input-sm"
					min="1"
					max="4320"
					required
					bind:value={reopenMinutes}
				/>
				more minutes
			</label>
			<button class="btn btn-outline bp-label btn-sm" disabled={busy}>Reopen the build</button>
		</form>
	{/if}
</section>
