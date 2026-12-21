<script lang="ts">
	import { timeLeft } from 'common';
	import { clock, formatDuration } from '$lib/stores/clock.svelte';

	interface Props {
		endsAt: number | null;
		/** Stands still while set. */
		pausedAt?: number | null;
		class?: string;
	}

	let { endsAt, pausedAt = null, class: klass = '' }: Props = $props();

	const remaining = $derived(timeLeft({ endsAt, pausedAt }, clock.now));
</script>

<span class={['font-mono tabular-nums', klass]}>
	{remaining === null ? '--:--' : formatDuration(remaining)}
</span>
