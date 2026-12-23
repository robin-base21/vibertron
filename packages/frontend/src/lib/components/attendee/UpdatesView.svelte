<script lang="ts">
	import { untrack } from 'svelte';
	import { ArrowLeft, Megaphone } from '@lucide/svelte';
	import Linkify from '$lib/components/Linkify.svelte';
	import type { Announced } from '$lib/attendee/announced.svelte';
	import type { Phone } from '$lib/attendee/phone.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';

	let {
		state: s,
		phone,
		announced
	}: { state: AttendeeState; phone: Phone; announced: Announced } = $props();

	type Entry =
		| { kind: 'announcement'; id: string; at: number; body: string }
		| { kind: 'update'; id: string; at: number; text: string; tab: string };

	/** Newest first: organiser announcements and the automatic updates together. */
	const entries = $derived<Entry[]>(
		[
			...s.announcements.map((a) => ({
				kind: 'announcement' as const,
				id: a.id,
				at: a.createdAt,
				body: a.body
			})),
			...phone.items.map((n) => ({
				kind: 'update' as const,
				id: n.id,
				at: n.at,
				text: n.text,
				tab: n.tab
			}))
		].sort((a, b) => b.at - a.at)
	);

	// What was new when the screen opened stays marked while it is open.
	const seenBefore = untrack(() => announced.seen);
	const newUpdates = new Set(untrack(() => phone.items.slice(0, phone.unread).map((n) => n.id)));
	const isNew = (e: Entry) =>
		e.kind === 'announcement' ? e.at > seenBefore : newUpdates.has(e.id);

	// Anything that arrives while this screen is open counts as read too.
	$effect(() => {
		const latest = s.announcements.at(-1);
		void phone.items.length;
		untrack(() => {
			phone.dismiss();
			phone.markRead();
			if (latest) announced.mark(latest.createdAt);
		});
	});

	function back() {
		if (history.length > 1) history.back();
		else location.hash = '#now';
	}

	const time = (at: number) =>
		new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
</script>

<section class="flex flex-col gap-4" aria-label="Updates">
	<div class="flex items-center gap-2">
		<button class="btn btn-square btn-ghost" aria-label="Back" onclick={back}>
			<ArrowLeft size={22} />
		</button>
		<h1 class="bp-label text-2xl font-semibold">Updates</h1>
	</div>

	{#if entries.length === 0}
		<p class="text-lg opacity-80">
			Nothing yet. Messages from the organisers, launch, voting and changes show up here.
		</p>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each entries as e (e.id)}
				<li>
					{#if e.kind === 'announcement'}
						<div
							class={[
								'flex flex-col gap-2 border-2 p-4',
								isNew(e) ? 'border-bp-accent' : 'border-bp-line/40'
							]}
						>
							<div class="flex items-center gap-2">
								<Megaphone size={16} class="text-bp-accent" />
								<span class="flex-1 bp-label text-sm opacity-80">From the organisers</span>
								{#if isNew(e)}<span class="bp-label text-sm text-bp-accent">New</span>{/if}
								<span class="font-mono text-xs opacity-70">{time(e.at)}</span>
							</div>
							<p class="text-lg leading-snug break-words whitespace-pre-line">
								<Linkify text={e.body} />
							</p>
						</div>
					{:else}
						<a href="#{e.tab}" class="flex items-baseline gap-3 border border-bp-line/20 px-4 py-3">
							<span class="flex-1 text-base">{e.text}</span>
							{#if isNew(e)}<span class="bp-label text-sm text-bp-accent">New</span>{/if}
							<span class="shrink-0 font-mono text-xs opacity-70">{time(e.at)}</span>
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
