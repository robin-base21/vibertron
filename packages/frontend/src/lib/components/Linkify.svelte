<script lang="ts">
	import { linkParts } from '$lib/attendee/links';

	let { text }: { text: string } = $props();
	const parts = $derived(linkParts(text));
</script>

<!-- Links to other sites, so resolve() doesn't apply. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
{#each parts as part, i (i)}{#if part.href}<a
			href={part.href}
			target="_blank"
			rel="noopener noreferrer"
			class="break-all text-bp-accent underline underline-offset-2">{part.text}</a
		>{:else}{part.text}{/if}{/each}
