<script lang="ts">
	import LiveView from '$lib/components/attendee/LiveView.svelte';
	import Lobby from '$lib/components/attendee/Lobby.svelte';
	import Waiting from '$lib/components/attendee/Waiting.svelte';
	import { AttendeeState } from '$lib/stores/attendee.svelte';
	import { untrack } from 'svelte';

	let { data } = $props();

	const s = $derived(new AttendeeState(data.ctx, data.snapshot));

	// Re-run only when the state object changes (navigation), not on every ctx update.
	$effect(() => {
		const current = s;
		return untrack(() => current.connect());
	});
</script>

<svelte:head><title>{s.ctx.event.name} · Vibertron</title></svelte:head>

<main class="mx-auto flex max-w-lg flex-col gap-6 px-4 py-6">
	{#if s.removed}
		<section class="flex flex-col gap-2 border border-bp-line/60 p-5">
			<h1 class="bp-label text-3xl font-semibold">You’re no longer in this event</h1>
			<p class="text-sm opacity-80">
				The host took you off the list. Think that’s a mistake? Talk to them.
			</p>
			<a class="text-sm underline" href="/e/{s.slug}/live">Follow the event</a>
		</section>
	{:else if s.me.status !== 'active'}
		<Waiting state={s} />
	{:else if s.ctx.event.status === 'live' || s.ctx.event.status === 'ended'}
		<LiveView state={s} />
	{:else}
		<Lobby state={s} />
	{/if}
</main>
