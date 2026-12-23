<script lang="ts">
	import { Bell, X } from '@lucide/svelte';
	import Countdown from '$lib/components/Countdown.svelte';
	import type { Announced } from '$lib/attendee/announced.svelte';
	import type { Phone } from '$lib/attendee/phone.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';

	let {
		state: s,
		phone,
		announced,
		onUpdates
	}: { state: AttendeeState; phone: Phone; announced: Announced; onUpdates: boolean } = $props();

	const event = $derived(s.ctx.event);
	const live = $derived(event.status === 'live');
	const label = $derived(
		live
			? event.pausedAt !== null
				? 'Paused'
				: 'Time left'
			: event.status !== 'ended'
				? 'Before launch'
				: s.phase === 'none'
					? 'Build ended'
					: s.phase === 'results'
						? 'Results'
						: 'Voting'
	);

	/** New automatic updates plus organiser announcements not seen yet. */
	const unread = $derived(
		phone.unread + s.announcements.filter((a) => a.createdAt > announced.seen).length
	);
</script>

<header class="sticky top-0 z-30 border-b border-bp-line/40 bg-bp-bg">
	<div class="mx-auto flex max-w-lg items-center gap-3 px-4 py-2">
		<div class="flex min-w-0 flex-1 flex-col">
			<span class="truncate bp-label text-sm opacity-80">{event.name}</span>
			<span class="bp-label text-sm font-semibold">{label}</span>
		</div>
		{#if live}
			<Countdown
				endsAt={event.endsAt}
				pausedAt={event.pausedAt}
				class={['text-3xl leading-none', phone.facts.tenLeft && 'text-bp-accent'].join(' ')}
			/>
		{/if}
		<a
			href="#updates"
			class={['btn relative btn-square btn-ghost', onUpdates && 'btn-active']}
			aria-label={unread ? `Updates, ${unread} new` : 'Updates'}
			aria-current={onUpdates ? 'page' : undefined}
		>
			<Bell size={20} />
			{#if unread > 0}
				<span
					class="absolute -top-0.5 -right-1 min-w-5 bg-bp-accent px-1 text-center font-mono text-xs leading-5 text-bp-bg"
					aria-hidden="true">{unread}</span
				>
			{/if}
		</a>
	</div>

	<!-- Over the page, so nothing moves under a finger that is dragging or typing. -->
	{#if !onUpdates}
		<div class="absolute inset-x-0 top-full mx-auto max-w-lg" role="status">
			{#if phone.banner}
				<div class="flex items-stretch bg-bp-accent text-bp-bg">
					<a
						href="#{phone.banner.tab}"
						class="flex-1 px-4 py-3 text-lg leading-tight font-semibold"
						onclick={() => phone.dismiss()}>{phone.banner.text}</a
					>
					<button class="px-4" aria-label="Dismiss" onclick={() => phone.dismiss()}>
						<X size={18} />
					</button>
				</div>
			{/if}
		</div>
	{/if}
</header>
