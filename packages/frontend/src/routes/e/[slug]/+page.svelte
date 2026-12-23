<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { Announced } from '$lib/attendee/announced.svelte';
	import { Phone } from '$lib/attendee/phone.svelte';
	import { TABS, type Tab } from '$lib/attendee/steps';
	import AnnouncementBanner from '$lib/components/attendee/AnnouncementBanner.svelte';
	import AppHeader from '$lib/components/attendee/AppHeader.svelte';
	import MovedAway from '$lib/components/attendee/MovedAway.svelte';
	import NowTab from '$lib/components/attendee/NowTab.svelte';
	import ProjectTab from '$lib/components/attendee/ProjectTab.svelte';
	import RoomTab from '$lib/components/attendee/RoomTab.svelte';
	import TabBar from '$lib/components/attendee/TabBar.svelte';
	import TeamTab from '$lib/components/attendee/TeamTab.svelte';
	import UpdatesView from '$lib/components/attendee/UpdatesView.svelte';
	import { AttendeeState } from '$lib/stores/attendee.svelte';

	let { data } = $props();

	const s = $derived(new AttendeeState(data.ctx, data.snapshot));
	// Untracked: its constructor reads the context, and a reload must not start it over.
	const phone = $derived.by(() => {
		const current = s;
		return untrack(() => new Phone(current));
	});

	const announced = $derived.by(() => {
		const id = s.ctx.event.id;
		return untrack(() => new Announced(id));
	});

	/** The tab lives in the URL (#team), so links, the back button and a reload all work. */
	const tab = $derived<Tab>(TABS.find((t) => `#${t}` === page.url.hash) ?? 'now');
	/** The Updates screen (#updates) covers the tabs; they stay mounted underneath. */
	const onUpdates = $derived(page.url.hash === '#updates');

	// Re-run only when the state object changes (navigation), not on every ctx update.
	$effect(() => {
		const current = s;
		return untrack(() => current.connect());
	});

	$effect(() => {
		const facts = phone.facts;
		untrack(() => phone.update(facts));
	});

	$effect(() => {
		void tab;
		void onUpdates;
		window.scrollTo(0, 0);
	});

	const panels = { now: NowTab, team: TeamTab, project: ProjectTab, room: RoomTab };
</script>

<svelte:head><title>{s.ctx.event.name} · Vibertron</title></svelte:head>

{#snippet away(title: string, text: string, href: string, link: string)}
	<main class="mx-auto flex max-w-lg flex-col gap-3 px-4 py-10">
		<h1 class="bp-label text-4xl leading-tight font-semibold">{title}</h1>
		<p class="text-lg leading-snug opacity-90">{text}</p>
		<a class="text-lg underline" {href}>{link}</a>
	</main>
{/snippet}

{#if s.signedOut}
	<main class="mx-auto max-w-lg px-4 py-10"><MovedAway /></main>
{:else if s.removed && s.me.status === 'active'}
	{@render away(
		'You’re no longer in this event',
		'The host took you off the list. Think that’s a mistake? Talk to them.',
		`/e/${s.slug}/live`,
		'Follow the event'
	)}
{:else if s.removed || s.me.status === 'rejected'}
	{@render away(
		'Not this time',
		'The organisers didn’t add you to this event. Talk to them if you think that’s a mistake.',
		`/e/${s.slug}/live`,
		'Follow the event'
	)}
{:else}
	<AppHeader state={s} {phone} {announced} {onUpdates} />
	<main
		class="mx-auto flex max-w-lg flex-col gap-4 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))]"
	>
		{#if onUpdates}
			<UpdatesView state={s} {phone} {announced} />
		{:else}
			<AnnouncementBanner announcements={s.announcements} {announced} />
		{/if}
		<!-- All tabs stay mounted, so a half-written message or ranking survives switching. -->
		{#each TABS as t (t)}
			{@const Panel = panels[t]}
			<div class={['flex-col gap-6', !onUpdates && tab === t ? 'flex' : 'hidden']}>
				<Panel state={s} {phone} />
			</div>
		{/each}
	</main>
	<TabBar tab={onUpdates ? null : tab} dots={phone.dots} />
{/if}
