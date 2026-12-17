<script lang="ts">
	import type { Sponsor } from './sponsors.svelte';

	let { sponsors, class: className = '' }: { sponsors: Sponsor[]; class?: string } = $props();

	/** One sponsor at a time, each for a few seconds. */
	let index = $state(0);
	$effect(() => {
		if (sponsors.length < 2) return;
		const timer = setInterval(() => (index = (index + 1) % sponsors.length), 8000);
		return () => clearInterval(timer);
	});
	const current = $derived(sponsors[index % Math.max(sponsors.length, 1)]);
</script>

{#if current}
	<section
		class={['flex flex-col gap-[0.5em] border-t border-bp-line/40 pt-[0.9em]', className]}
		aria-label="Sponsors"
	>
		<div class="flex items-baseline justify-between gap-[1em]">
			<span class="bp-label text-[0.8em] opacity-60">Thanks to our sponsors</span>
			{#if sponsors.length > 1}
				<span class="flex gap-[0.35em]" aria-hidden="true">
					{#each sponsors as s, i (s.name)}
						<span
							class={[
								'inline-block size-[0.45em]',
								i === index % sponsors.length ? 'bg-bp-line' : 'border border-bp-line/60'
							]}
						></span>
					{/each}
				</span>
			{/if}
		</div>
		{#key current.name}
			<div class="sponsor flex items-center gap-[1em]">
				{#if current.logo}
					<!-- See-through logos are drawn in white on the plan; others keep their colours on a white plate. -->
					<div
						class={[
							'grid h-[4.5em] w-[45%] shrink-0 place-items-center',
							!current.logoTransparent && 'bg-bp-line p-[0.5em]'
						]}
					>
						<img
							src={current.logo}
							alt=""
							class={[
								'max-w-full object-contain',
								current.logoTransparent ? 'mono max-h-[4.5em]' : 'max-h-[3.5em]'
							]}
						/>
					</div>
				{/if}
				<div class="flex min-w-0 flex-col gap-[0.2em]">
					<span class="bp-label text-[1.4em] leading-tight font-semibold break-words"
						>{current.name}</span
					>
					{#if current.contribution}<span class="text-[0.9em] opacity-70"
							>{current.contribution}</span
						>{/if}
				</div>
			</div>
		{/key}
	</section>
{/if}

<style>
	.mono {
		filter: brightness(0) invert(1);
	}
	.sponsor {
		animation: enter 0.6s ease-out;
	}
	@keyframes enter {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sponsor {
			animation: none;
		}
	}
</style>
