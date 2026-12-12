<script lang="ts">
	/** Picture at the top of an event card: a review photo, or the poster (kept to its top). */
	let { cover }: { cover: { src: string; blur: string | null; poster: boolean } } = $props();
</script>

<img
	src={cover.src}
	alt=""
	loading="lazy"
	style:background-image={cover.blur && `url(${cover.blur})`}
	class={[
		'aspect-[16/10] w-full border-b-2 border-ink bg-cream bg-cover object-cover',
		cover.poster ? 'bg-top object-top' : 'bg-center'
	]}
/>
