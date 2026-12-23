<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { devices } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { errorMessage } from '$lib/stores/toast.svelte';
	import type { DeviceCodeInfoDTO } from 'common';
	import { DEVICE_CODE_LENGTH } from 'common';
	import { onMount } from 'svelte';

	let code = $state(page.url.searchParams.get('code') ?? '');
	let info = $state<DeviceCodeInfoDTO | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);

	const complete = $derived(code.replace(/[\s-]/g, '').length === DEVICE_CODE_LENGTH);

	async function run(action: () => Promise<void>) {
		busy = true;
		error = null;
		try {
			await action();
		} catch (err) {
			info = null;
			error = errorMessage(err);
		} finally {
			busy = false;
		}
	}

	const check = () =>
		run(async () => {
			info = await devices.check({ code });
		});

	/** Only a tap moves the person: opening the link alone (e.g. a preview) must not use up the code. */
	const claim = () =>
		run(async () => {
			const { slug } = await devices.claim({ code });
			await session.refresh();
			await goto(`/e/${slug}`, { replaceState: true });
		});

	onMount(() => {
		if (complete) check();
	});
</script>

<svelte:head><title>Continue on this phone · Vibertron</title></svelte:head>

<main class="mx-auto flex max-w-md flex-col gap-6 px-4 py-10">
	<h1 class="bp-label text-4xl leading-tight font-semibold">Continue on this phone</h1>
	{#if info}
		<p class="text-lg">
			You’ll be <strong>{info.displayName}</strong> at {info.eventName}, with the same team, project
			and votes. Your old phone is signed out.
		</p>
		<button class="btn bp-label btn-lg btn-primary" disabled={busy} onclick={claim}
			>{busy ? 'Moving…' : `Continue as ${info.displayName}`}</button
		>
	{:else}
		<form
			class="flex flex-col gap-4"
			onsubmit={(e) => {
				e.preventDefault();
				check();
			}}
		>
			<label class="flex flex-col gap-2 text-base">
				Enter the code from the organiser’s screen
				<input
					class="input w-full font-mono tracking-[0.15em] uppercase input-lg"
					autocapitalize="characters"
					autocomplete="off"
					spellcheck="false"
					maxlength="12"
					placeholder="XXXX-XXXX"
					bind:value={code}
				/>
			</label>
			{#if error}<p class="text-base text-error" role="alert">{error}</p>{/if}
			<button class="btn bp-label btn-lg btn-primary" disabled={busy || !complete}>Continue</button>
		</form>
	{/if}
</main>
