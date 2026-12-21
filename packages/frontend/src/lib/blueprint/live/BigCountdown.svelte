<script lang="ts">
	import { timeLeft } from 'common';
	import { clock } from '$lib/stores/clock.svelte';
	import { hms } from '../live.svelte';

	interface Props {
		endsAt: number | null;
		/** Stands still while set. */
		pausedAt?: number | null;
		class?: string;
	}

	let { endsAt, pausedAt = null, class: className = '' }: Props = $props();

	const remaining = $derived(timeLeft({ endsAt, pausedAt }, clock.now));
	// Final ten minutes: digits switch to the accent and pulse gently.
	const final = $derived(
		pausedAt === null && remaining !== null && remaining > 0 && remaining <= 10 * 60_000
	);
</script>

<time
	class={[
		'block font-mono leading-none font-medium tabular-nums',
		final && 'final text-bp-accent',
		className
	]}
	aria-live="off"
	aria-label="Time remaining">{remaining === null ? '--:--:--' : hms(remaining)}</time
>

<style>
	.final {
		animation: pulse 2s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.55;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.final {
			animation: none;
		}
	}
</style>
