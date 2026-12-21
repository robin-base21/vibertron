<script lang="ts">
	import { errorMessage } from '$lib/stores/toast.svelte';

	interface Props {
		title: string;
		label: string;
		value: string;
		maxlength: number;
		onsave: (value: string) => Promise<void>;
		onclose: () => void;
	}

	let { title, label, value, maxlength, onsave, onclose }: Props = $props();

	// svelte-ignore state_referenced_locally
	let draft = $state(value);
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = null;
		try {
			await onsave(draft.trim());
			onclose();
		} catch (err) {
			error = errorMessage(err);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && !busy && onclose()} />

<dialog class="modal" open aria-labelledby="name-title">
	<form class="modal-box flex flex-col gap-4 border border-bp-line/60" onsubmit={save}>
		<h3 id="name-title" class="bp-label text-xl font-semibold">{title}</h3>
		<label class="flex flex-col gap-1 text-sm">
			{label}
			<input class="input w-full" required {maxlength} bind:value={draft} />
		</label>
		{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
		<div class="modal-action mt-0">
			<button type="button" class="btn btn-ghost bp-label btn-sm" disabled={busy} onclick={onclose}
				>Cancel</button
			>
			<button class="btn bp-label btn-primary btn-sm" disabled={busy || !draft.trim()}>Save</button>
		</div>
	</form>
	<button class="modal-backdrop" onclick={onclose} aria-label="Close dialog"></button>
</dialog>
