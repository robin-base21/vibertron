<script lang="ts">
	import { linkLovable } from '$lib/lovable';

	/** Text with mentions of Lovable linked to the referral invite. */
	let { text }: { text: string } = $props();

	const segments = $derived(linkLovable(text));
</script>

{#each segments as s, i (i)}{#if s.href}<a
			href={s.href}
			target="_blank"
			rel="sponsored noopener"
			class="underline decoration-2 underline-offset-2 hover:text-brand-deep">{s.text}</a
		>{:else}{s.text}{/if}{/each}
