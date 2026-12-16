<script lang="ts">
	import { untrack } from 'svelte';
	import { BRAND_COLOR, needsWhiteText, parseColor } from '$lib/color';

	interface Props {
		/** "#rrggbb"; null: our orange. */
		value: string | null;
	}

	let { value }: Props = $props();

	/** What is typed or picked; starts from the saved colour. */
	let text = $state(untrack(() => value ?? ''));
	const color = $derived(parseColor(text));
	const shown = $derived(color ?? BRAND_COLOR);
</script>

<div class="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
	<label for="sponsor-color">Brand colour</label>
	<span id="sponsor-color-hint" class="text-xs font-normal text-ink/55"
		>Optional. The top of their page and its share picture; empty means our orange. The text turns
		black or white, whichever reads better.</span
	>
	<div class="flex flex-wrap items-center gap-3">
		<input
			type="color"
			aria-label="Pick the brand colour"
			class="h-12 w-14 shrink-0 cursor-pointer rounded-xl border-2 border-ink bg-white p-1"
			bind:value={() => shown, (v) => (text = v)}
		/>
		<input
			id="sponsor-color"
			class="field max-w-40 font-normal"
			name="color"
			maxlength="20"
			placeholder="#1d4ed8"
			autocapitalize="off"
			autocomplete="off"
			spellcheck="false"
			aria-describedby="sponsor-color-hint"
			bind:value={text}
		/>
		<span
			class={[
				'rounded-full border-2 border-ink px-4 py-2 font-semibold',
				needsWhiteText(shown) && 'text-white'
			]}
			style:background-color={shown}>{color ? 'Their colour' : 'Our orange'}</span
		>
		{#if text}
			<button type="button" class="font-normal underline" onclick={() => (text = '')}
				>Use our orange</button
			>
		{/if}
	</div>
	{#if text.trim() && !color}
		<p class="text-xs font-normal text-ink/65">Write it like #1d4ed8</p>
	{/if}
</div>
