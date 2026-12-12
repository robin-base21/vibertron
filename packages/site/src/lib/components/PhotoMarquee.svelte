<script lang="ts">
	interface Photo {
		src: string;
		placeholder: { width: number; height: number; blur: string | null } | null;
		caption: string;
		eventSlug: string;
		eventName: string;
	}
	let { photos }: { photos: Photo[] } = $props();

	// Repeated until one pass is wider than most screens; the strip then holds two passes and slides
	// left by exactly one, so the loop has no seam.
	const pass = $derived(Array.from({ length: Math.ceil(10 / photos.length) }, () => photos).flat());
	const seconds = $derived(pass.length * 6);
</script>

<section
	class="marquee overflow-hidden border-b-2 border-ink bg-ink py-5"
	aria-label="Photos from past events"
>
	<div class="track flex w-max" style:--duration="{seconds}s">
		{#each [0, 1] as copy (copy)}
			{#each pass as p, i (`${copy}-${i}`)}
				{@const repeat = copy === 1 || i >= photos.length}
				<a
					href="/events/{p.eventSlug}#review"
					class={['group relative mr-4 shrink-0', copy === 1 && 'copy']}
					aria-hidden={repeat || undefined}
					tabindex={repeat ? -1 : undefined}
					title={p.caption || p.eventName}
				>
					<img
						src={p.src}
						alt={repeat ? '' : p.caption || `Photo from ${p.eventName}`}
						width={p.placeholder?.width}
						height={p.placeholder?.height}
						style:background-image={p.placeholder?.blur && `url(${p.placeholder.blur})`}
						decoding="async"
						class="h-40 w-auto max-w-none rounded-xl border-2 border-white/90 bg-cover sm:h-56"
					/>
					<span
						class="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-ink"
						>{p.eventName}</span
					>
				</a>
			{/each}
		{/each}
	</div>
</section>

<style>
	.track {
		animation: slide var(--duration) linear infinite;
	}
	/* Hold still to look closer or to tab through. */
	.marquee:hover .track,
	.marquee:focus-within .track {
		animation-play-state: paused;
	}
	@keyframes slide {
		to {
			transform: translateX(-50%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.marquee {
			overflow-x: auto;
		}
		.track {
			animation: none;
		}
		.copy {
			display: none;
		}
	}
</style>
