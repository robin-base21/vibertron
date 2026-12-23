<script lang="ts">
	import { Check, X } from '@lucide/svelte';
	import FriendForm from '$lib/components/attendee/FriendForm.svelte';
	import StationMap from '$lib/components/attendee/StationMap.svelte';
	import TeamBand from '$lib/components/attendee/TeamBand.svelte';
	import type { Phone } from '$lib/attendee/phone.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';
	import { handleError } from '$lib/stores/toast.svelte';

	let { state: s, phone }: { state: AttendeeState; phone: Phone } = $props();

	const status = $derived(s.ctx.event.status);
	const team = $derived(s.ctx.team);
	const launched = $derived(status === 'live' || status === 'ended');
	/** The server takes codenames only while the build runs. */
	const canName = $derived(status === 'live');
	/** Friends a late arrival named, so the organiser can seat them together. */
	const named = $derived(s.outgoing.map((p) => p.toName));

	const act = (fn: () => Promise<void>) => () => fn().catch(handleError);

	let editing = $state(false);
	let draft = $state('');
	let saving = $state(false);

	function edit() {
		draft = team?.codename ?? '';
		editing = true;
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		try {
			phone.own(draft);
			await s.setCodename(draft);
			editing = false;
		} catch (err) {
			handleError(err);
		} finally {
			saving = false;
		}
	}
</script>

{#if s.me.status === 'pending'}
	<section class="flex flex-col gap-3" aria-label="Came with a friend?">
		<h1 class="bp-label text-3xl font-semibold">Came with a friend?</h1>
		{#if named.length}
			<p class="text-lg">
				The organiser will see you came with <span class="font-semibold">{named.join(', ')}</span>.
			</p>
		{:else}
			<p class="text-lg leading-snug opacity-90">
				Enter their friend code (it’s in their Team tab) so the organiser can put you on their team.
			</p>
			<FriendForm state={s} submit="Add" />
		{/if}
	</section>
{:else if !launched}
	<section class="flex flex-col items-center gap-2 border border-bp-line/60 px-4 py-6">
		<span class="bp-label text-base opacity-80">Your friend code</span>
		<span class="font-mono text-5xl font-medium tracking-[0.3em] select-all">{s.me.friendCode}</span
		>
		<span class="text-center text-base opacity-80">
			Share it with a friend to be put on the same team.
		</span>
	</section>

	<section class="flex flex-col gap-3">
		<h2 class="bp-label text-2xl font-semibold">Pair with a friend</h2>
		<FriendForm state={s} />
		{#if s.incoming.length + s.outgoing.length + s.accepted.length > 0}
			<ul class="flex flex-col divide-y divide-bp-line/20 border border-bp-line/40">
				{#each s.incoming as p (p.id)}
					<li class="flex items-center gap-2 px-3 py-3">
						<div class="flex min-w-0 flex-1 flex-col">
							<span class="truncate text-xl">{p.fromName}</span>
							<span class="bp-label text-sm text-bp-accent">Wants to team up</span>
						</div>
						<button class="btn bp-label btn-primary" onclick={act(() => s.accept(p.id))}>
							<Check size={16} /> Accept
						</button>
						<button
							class="btn btn-square btn-ghost"
							aria-label="Decline"
							onclick={act(() => s.removePairing(p.id))}
						>
							<X size={16} />
						</button>
					</li>
				{/each}
				{#each s.outgoing as p (p.id)}
					<li class="flex items-center gap-2 px-3 py-3">
						<div class="flex min-w-0 flex-1 flex-col">
							<span class="truncate text-xl">{p.toName}</span>
							<span class="bp-label text-sm opacity-80">Waiting for them to accept</span>
						</div>
						<button class="btn btn-ghost bp-label" onclick={act(() => s.removePairing(p.id))}>
							Cancel
						</button>
					</li>
				{/each}
				{#each s.accepted as p (p.id)}
					<li class="flex items-center gap-2 px-3 py-3">
						<div class="flex min-w-0 flex-1 flex-col">
							<span class="truncate text-xl">{s.partnerName(p)}</span>
							<span class="bp-label text-sm">Paired · same team</span>
						</div>
						<button class="btn btn-ghost bp-label" onclick={act(() => s.removePairing(p.id))}>
							Unpair
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{:else if team}
	<TeamBand {team} />

	<section class="flex flex-col gap-2" aria-label="Team codename">
		<h2 class="bp-label text-base opacity-80">Team codename</h2>
		{#if canName && (editing || !team.codename)}
			<form class="flex flex-wrap gap-2" onsubmit={save}>
				<input
					class="input min-w-0 flex-1 bp-label input-lg"
					placeholder="Pick a name for the TV"
					aria-label="Team codename"
					maxlength="32"
					required
					bind:value={draft}
				/>
				<button class="btn bp-label btn-lg btn-primary" disabled={saving || !draft.trim()}>
					Save
				</button>
				{#if editing}
					<button
						type="button"
						class="btn btn-ghost bp-label btn-lg"
						onclick={() => (editing = false)}
					>
						Cancel
					</button>
				{/if}
			</form>
			<p class="text-base opacity-80">
				Shared by your whole team. You need one to post in the room.
			</p>
		{:else}
			<div class="flex items-center justify-between gap-2 border border-bp-line/60 px-4 py-3">
				<span class="min-w-0 bp-label text-3xl font-semibold break-words"
					>{team.codename ?? 'No codename'}</span
				>
				{#if canName}
					<button class="btn btn-ghost bp-label" onclick={edit}>Edit</button>
				{/if}
			</div>
		{/if}
	</section>

	<section class="flex flex-col gap-2" aria-label="Members">
		<h2 class="bp-label text-base opacity-80">Members and stations</h2>
		<ul class="flex flex-col divide-y divide-bp-line/20 border border-bp-line/40">
			{#each team.members as m (m.participantId)}
				<li class="flex items-center justify-between gap-3 px-3 py-3 text-xl">
					<span class={['truncate', m.participantId === s.me.id && 'font-semibold']}>
						{m.displayName}{m.participantId === s.me.id ? ' (you)' : ''}
					</span>
					<span class="shrink-0 font-mono text-sm opacity-80">{m.stationId}</span>
				</li>
			{/each}
		</ul>
	</section>

	<StationMap state={s} />

	{#if s.phase !== 'results'}
		<p class="text-base opacity-80">
			Friend arriving late? Give them your code
			<span class="font-mono text-lg tracking-widest">{s.me.friendCode}</span>.
		</p>
	{/if}
{:else}
	<p class="border border-dashed border-bp-line/40 p-6 text-center text-lg">
		You’re not on a team yet.
	</p>
{/if}
