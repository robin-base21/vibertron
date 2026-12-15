<script lang="ts" generics="T extends { id: string }">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		items: T[];
		item: Snippet<[T]>;
	}

	let { title, items, item }: Props = $props();

	const FIRST = 5;
	let all = $state(false);
	const shown = $derived(all ? items : items.slice(0, FIRST));
</script>

{#if items.length}
	<section class="overflow-hidden card">
		<h3 class="flex items-center gap-2 border-b-2 border-ink bg-cream px-4 py-2.5 font-semibold">
			{title}
			<span class="rounded-full bg-brand px-2 text-sm tabular-nums">{items.length}</span>
		</h3>
		<ul>
			{#each shown as it (it.id)}
				<li class="border-b border-dashed border-ink p-4 last:border-0">{@render item(it)}</li>
			{/each}
		</ul>
		{#if items.length > FIRST}
			<button
				type="button"
				class="w-full border-t-2 border-ink px-4 py-2.5 text-sm font-semibold hover:bg-cream"
				onclick={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button
			>
		{/if}
	</section>
{/if}
