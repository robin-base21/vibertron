<script lang="ts">
	interface Props {
		sponsor: { name: string; logo: string | null; logoTransparent: boolean };
		/** `ink`: one colour, for busy backgrounds. A logo with a solid background can't be recoloured, so it sits on a small white plate. */
		tone?: 'natural' | 'ink';
		/** Size classes for the picture (or the name when there is no logo). */
		class?: string;
		/** The name is said around it already (e.g. a link's label). */
		decorative?: boolean;
	}

	let { sponsor, tone = 'natural', class: cls = '', decorative = false }: Props = $props();
	const alt = $derived(decorative ? '' : sponsor.name);
</script>

{#if !sponsor.logo}
	<span class={['font-display leading-none whitespace-nowrap', cls]} aria-hidden={decorative}
		>{sponsor.name}</span
	>
{:else if tone === 'ink' && !sponsor.logoTransparent}
	<span class="inline-flex shrink-0 rounded-lg border-2 border-ink bg-white px-1.5 py-0.5">
		<img src={sponsor.logo} {alt} class={['object-contain', cls]} />
	</span>
{:else}
	<img src={sponsor.logo} {alt} class={['object-contain', tone === 'ink' && 'brightness-0', cls]} />
{/if}
