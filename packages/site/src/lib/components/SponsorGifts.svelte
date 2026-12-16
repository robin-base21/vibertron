<script lang="ts">
	import { CalendarClock, Trophy } from '@lucide/svelte';
	import { formatDate, formatDay, ordinal } from '$lib/format';

	interface Props {
		/** A sponsor's events and what they gave to each. */
		events: {
			slug: string;
			name: string;
			startsAt: Date | null;
			upcoming: boolean;
			contribution: string;
			place: number | null;
		}[];
	}

	let { events }: Props = $props();
</script>

<ul class="flex flex-col">
	{#each events as e (e.slug)}
		{@const day = formatDay(e.startsAt)}
		<li
			class="flex items-start gap-4 border-t border-dashed border-ink/40 py-3.5 first:border-t-0 first:pt-1"
		>
			<span
				class={[
					'flex w-14 shrink-0 flex-col items-center rounded-xl border-2 border-ink py-1 leading-none',
					e.upcoming ? 'bg-brand' : 'bg-white'
				]}
				title={formatDate(e.startsAt)}
			>
				{#if day}
					<span class="text-[0.65rem] font-bold tracking-wider">{day.month}</span>
					<span class="font-display text-2xl">{day.day}</span>
				{:else}
					<span class="py-1.5 text-xs font-bold">TBA</span>
				{/if}
			</span>
			<span class="flex min-w-0 flex-col gap-1">
				<a
					href="/events/{e.slug}"
					class="font-semibold underline decoration-brand decoration-2 underline-offset-4 hover:decoration-ink"
					>{e.name}</a
				>
				{#if e.contribution}
					<span class="text-ink/80">{e.contribution}</span>
				{/if}
				{#if e.place || e.upcoming}
					<span class="flex flex-wrap gap-2 pt-0.5">
						{#if e.place}
							<span
								class="inline-flex items-center gap-1 rounded-full bg-blush px-2.5 py-0.5 text-xs font-semibold"
								><Trophy size={12} /> Prize for {ordinal(e.place)} place</span
							>
						{/if}
						{#if e.upcoming}
							<span
								class="inline-flex items-center gap-1 rounded-full border border-ink px-2.5 py-0.5 text-xs font-semibold"
								><CalendarClock size={12} /> Coming up</span
							>
						{/if}
					</span>
				{/if}
			</span>
		</li>
	{/each}
</ul>
