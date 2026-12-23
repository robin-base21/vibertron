<script lang="ts">
	import { Check } from '@lucide/svelte';
	import StationMap from '$lib/components/attendee/StationMap.svelte';
	import TeamBand from '$lib/components/attendee/TeamBand.svelte';
	import VotingCard from '$lib/components/attendee/VotingCard.svelte';
	import type { Phone } from '$lib/attendee/phone.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';

	let { state: s, phone }: { state: AttendeeState; phone: Phone } = $props();

	const status = $derived(s.ctx.event.status);
	const team = $derived(s.ctx.team);
	const pending = $derived(s.me.status === 'pending');
	const launched = $derived(status === 'live' || status === 'ended');
	const area = $derived(s.segment?.name ?? team?.segmentId ?? '');
	const station = $derived(
		s.stationNumber === null ? '—' : String(s.stationNumber).padStart(2, '0')
	);
</script>

{#snippet nextStep()}
	{#if phone.step}
		<section
			class={[
				'flex flex-col gap-3 border-2 p-4',
				phone.step.id === 'done' ? 'border-bp-line/40' : 'border-bp-accent'
			]}
			aria-label="Next step"
		>
			<div class="flex flex-col gap-1">
				{#if phone.step.id !== 'done'}
					<span class="bp-label text-sm text-bp-accent">Next step</span>
				{/if}
				<h2 class="bp-label text-3xl leading-tight font-semibold break-words">
					{phone.step.title}
				</h2>
				<p class="text-lg leading-snug opacity-90">{phone.step.text}</p>
			</div>
			{#if phone.step.id === 'station'}
				<button class="btn bp-label btn-lg btn-primary" onclick={() => phone.arrived()}>
					<Check size={18} /> I’m here
				</button>
			{:else if phone.step.action}
				<a class="btn bp-label btn-lg btn-primary" href="#{phone.step.action.tab}">
					{phone.step.action.label}
				</a>
			{/if}
		</section>
	{/if}
{/snippet}

{#if pending}
	<section class="flex flex-col gap-2">
		<h1 class="bp-label text-4xl font-semibold">Almost in</h1>
		<p class="text-lg leading-snug opacity-90">
			The event is already under way. An organiser will put you on a team in a moment; this page
			switches over by itself.
		</p>
		<p class="flex items-center gap-2 text-base opacity-80">
			<span class="loading loading-xs loading-dots"></span>
			Waiting as {s.me.displayName}
		</p>
	</section>
	{@render nextStep()}
{:else if !launched}
	<section class="flex flex-col gap-1">
		<h1 class="bp-label text-5xl font-semibold">You’re in</h1>
		<p class="text-lg opacity-90">
			Signed in as {s.me.displayName}
			{#if s.participantCount !== null}
				· {s.participantCount}
				{s.participantCount === 1 ? 'person' : 'people'} here
			{/if}
		</p>
	</section>
	{@render nextStep()}
	{#each s.accepted as p (p.id)}
		<p class="flex items-center gap-2 text-lg">
			<Check size={18} class="text-bp-accent" /> You’ll be on a team with {s.partnerName(p)}
		</p>
	{/each}
	<section
		class="flex flex-col items-center gap-1 border border-dashed border-bp-line/40 px-4 py-6 text-center"
	>
		<span class="flex items-center gap-3">
			<span class="size-2 animate-pulse bg-bp-line"></span>
			<span class="bp-label text-lg">Waiting for launch</span>
		</span>
		<span class="text-base opacity-80">Your team and station show up here.</span>
	</section>
{:else if !team || !s.ctx.stationId}
	<section class="border border-dashed border-bp-line/40 p-6 text-center">
		<p class="bp-label text-xl">
			{status === 'live' ? 'Assigning your station…' : 'You’re not on a team'}
		</p>
		<p class="mt-1 text-base opacity-80">If this doesn’t change, ask an organiser.</p>
	</section>
{:else if s.phase !== 'none'}
	<VotingCard state={s} />
{:else}
	{#if status === 'ended'}
		<section class="flex flex-col gap-1">
			<h1 class="bp-label text-4xl font-semibold">That’s a wrap</h1>
			<p class="text-lg opacity-90">
				Thanks for building with us{team.codename ? `, ${team.codename}` : ''}. Voting comes next.
			</p>
		</section>
	{/if}
	{@render nextStep()}
	{#if status === 'live'}
		<TeamBand {team} />
		<section class="flex flex-col gap-1">
			<span class="bp-label text-base opacity-80">Your workstation</span>
			<h2 class="bp-label text-4xl leading-tight font-semibold">
				{area}
				<span class="opacity-50">·</span>
				Station <span class="font-mono">{station}</span>
			</h2>
			<p class="text-lg leading-snug opacity-90">
				Head to {area} and find station {station}.
				{#if s.teammates.length > 0}
					You’re with {s.teammates.map((m) => m.displayName).join(', ')}.
				{/if}
			</p>
		</section>
		{#if !phone.atStation}<StationMap state={s} />{/if}
	{/if}
{/if}
