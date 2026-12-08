<script lang="ts">
	/** Picture at the top of an event card: a review photo, or the poster (kept to its top). */
	let { cover }: { cover: { src: string; poster: boolean } } = $props();
</script>

<img
	src={cover.src}
	alt=""
	loading="lazy"
	class={[
		'aspect-[16/10] w-full border-b-2 border-ink bg-cream object-cover',
		cover.poster && 'object-top'
	]}
/>
