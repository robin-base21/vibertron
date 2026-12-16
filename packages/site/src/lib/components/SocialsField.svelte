<script lang="ts">
	import { untrack } from 'svelte';
	import { MAX_SOCIALS, parseSocials } from '$lib/socials';
	import SocialIcon from './SocialIcon.svelte';

	interface Props {
		value: string[];
	}

	let { value }: Props = $props();

	/** What is typed; starts from the saved links. */
	let text = $state(untrack(() => value.join('\n')));
	const parsed = $derived(parseSocials(text));
</script>

<div class="flex flex-col gap-2 sm:col-span-2">
	<label class="flex flex-col gap-1 text-sm font-medium">
		Social links
		<span class="text-xs font-normal text-ink/55"
			>Optional. One link per line, up to {MAX_SOCIALS}; shown on their page with the right icon.</span
		>
		<textarea
			class="field"
			name="socials"
			rows="4"
			autocapitalize="off"
			spellcheck="false"
			placeholder={'instagram.com/name\ntiktok.com/@name'}
			bind:value={text}
		></textarea>
	</label>
	{#if parsed.links.length}
		<ul class="flex flex-wrap gap-2" aria-label="Recognised links">
			{#each parsed.links as l (l.url)}
				<li class="tag gap-1.5 py-1" title={l.url}>
					<SocialIcon network={l.network} size={14} />{l.label}
				</li>
			{/each}
		</ul>
	{/if}
	{#if parsed.error}<p class="text-xs text-ink/65">{parsed.error}</p>{/if}
</div>
