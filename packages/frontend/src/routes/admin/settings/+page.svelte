<script lang="ts">
	import { resolve } from '$app/paths';
	import { admin } from '$lib/api';
	import { handleError, toasts } from '$lib/stores/toast.svelte';
	import { JOIN_CODE_WINDOW_SEC_MAX, JOIN_CODE_WINDOW_SEC_MIN } from 'common';

	let { data } = $props();

	// svelte-ignore state_referenced_locally
	let saved = $state(data.settings);
	// svelte-ignore state_referenced_locally
	let windowSec = $state(data.settings.joinCodeWindowSec);
	let busy = $state(false);

	const valid = $derived(
		Number.isInteger(windowSec) &&
			windowSec >= JOIN_CODE_WINDOW_SEC_MIN &&
			windowSec <= JOIN_CODE_WINDOW_SEC_MAX
	);
	const changed = $derived(windowSec !== saved.joinCodeWindowSec);

	/** 90 -> "1 min 30 s" */
	function spoken(sec: number) {
		const m = Math.floor(sec / 60);
		const s = sec % 60;
		return [m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ') || '0 s';
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!valid || !changed) return;
		busy = true;
		try {
			saved = (await admin.updateSettings({ joinCodeWindowSec: windowSec })).settings;
			toasts.push('Settings saved', 'success');
		} catch (err) {
			handleError(err);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Settings · Admin · Vibertron</title></svelte:head>

<main class="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-8">
	<div class="flex flex-col gap-1">
		<a href={resolve('/admin')} class="font-mono text-xs opacity-60 hover:opacity-100">← Admin</a>
		<h1 class="bp-label text-4xl font-semibold">Settings</h1>
		<p class="font-mono text-xs opacity-60">These apply to every event on the platform.</p>
	</div>

	<form class="flex flex-col gap-4 border border-bp-line/40 p-5" onsubmit={save}>
		<div class="flex flex-col gap-1">
			<h2 class="bp-label text-xl">Join code</h2>
			<p class="text-sm opacity-80">
				How long each code on the venue screen lasts before it changes. A code also still works for
				one more round after it changes, so people who scanned late can still get in. Longer is
				easier for slow phones; shorter makes a photo of the screen useless sooner.
			</p>
		</div>
		<label class="flex flex-col gap-1">
			<span class="bp-label text-xs opacity-70">Seconds per code</span>
			<div class="flex items-center gap-3">
				<input
					type="number"
					class="input w-32 font-mono"
					min={JOIN_CODE_WINDOW_SEC_MIN}
					max={JOIN_CODE_WINDOW_SEC_MAX}
					step="1"
					required
					bind:value={windowSec}
				/>
				<span class="font-mono text-xs opacity-60">
					{valid
						? spoken(windowSec)
						: `${JOIN_CODE_WINDOW_SEC_MIN} to ${JOIN_CODE_WINDOW_SEC_MAX} seconds`}
				</span>
			</div>
		</label>
		<button class="btn self-start bp-label btn-primary" disabled={busy || !valid || !changed}>
			{busy ? 'Saving…' : 'Save'}
		</button>
	</form>
</main>
