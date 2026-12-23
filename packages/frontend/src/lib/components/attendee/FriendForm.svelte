<script lang="ts">
	import { ApiError } from '$lib/api';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';
	import { errorMessage } from '$lib/stores/toast.svelte';

	let { state: s, submit = 'Send' }: { state: AttendeeState; submit?: string } = $props();

	let friendCode = $state('');
	let pairing = $state(false);
	let pairError = $state<string | null>(null);

	async function pair(e: SubmitEvent) {
		e.preventDefault();
		pairing = true;
		pairError = null;
		try {
			await s.pair(friendCode);
			friendCode = '';
		} catch (err) {
			pairError =
				err instanceof ApiError && err.status === 404
					? 'No one here has that code'
					: errorMessage(err);
		} finally {
			pairing = false;
		}
	}
</script>

<form class="flex gap-2" onsubmit={pair}>
	<input
		class="input min-w-0 flex-1 font-mono tracking-[0.2em] uppercase input-lg"
		placeholder="FRIEND CODE"
		aria-label="Friend code"
		autocapitalize="characters"
		autocomplete="off"
		spellcheck="false"
		minlength="4"
		maxlength="8"
		required
		bind:value={friendCode}
	/>
	<button
		class="btn bp-label btn-lg btn-primary"
		disabled={pairing || friendCode.trim().length < 4}
	>
		{submit}
	</button>
</form>
{#if pairError}<p class="text-base text-error" role="alert">{pairError}</p>{/if}
