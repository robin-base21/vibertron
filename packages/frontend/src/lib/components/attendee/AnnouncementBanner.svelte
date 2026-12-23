<script lang="ts">
	import { Megaphone } from '@lucide/svelte';
	import type { AnnouncementDTO } from 'common';
	import type { Announced } from '$lib/attendee/announced.svelte';
	import Linkify from '$lib/components/Linkify.svelte';

	let { announcements, announced }: { announcements: AnnouncementDTO[]; announced: Announced } =
		$props();

	/** The newest one until it's confirmed here or seen on the Updates screen; it stays listed there. */
	const latest = $derived(announcements.at(-1) ?? null);
</script>

<div aria-live="polite">
	{#if latest && latest.createdAt > announced.seen}
		<section class="flex items-start gap-3 border-2 border-bp-accent p-4" aria-label="Announcement">
			<Megaphone size={20} class="mt-1 shrink-0 text-bp-accent" />
			<p class="min-w-0 flex-1 text-lg leading-snug break-words whitespace-pre-line">
				<Linkify text={latest.body} />
			</p>
			<button
				class="btn shrink-0 btn-outline bp-label btn-sm"
				onclick={() => announced.mark(latest.createdAt)}>Got it</button
			>
		</section>
	{/if}
</div>
