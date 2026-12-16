<script lang="ts">
	import { Globe } from '@lucide/svelte';
	import { SOCIAL_ICONS } from '$lib/socialIcons';
	import type { Network } from '$lib/socials';

	interface Props {
		/** Null: a globe. */
		network: Network | null;
		size?: number;
	}

	let { network, size = 20 }: Props = $props();
</script>

{#if network}
	<svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
		<path d={SOCIAL_ICONS[network]} />
	</svg>
{:else}
	<Globe {size} aria-hidden="true" />
{/if}
