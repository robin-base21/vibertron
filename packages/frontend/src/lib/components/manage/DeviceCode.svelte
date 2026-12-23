<script lang="ts">
	import { onMount } from 'svelte';
	import type { DeviceCodeDTO } from 'common';
	import { devices } from '$lib/api';
	import QrSvg from '$lib/components/QrSvg.svelte';
	import { clock, formatDuration } from '$lib/stores/clock.svelte';
	import { errorMessage } from '$lib/stores/toast.svelte';
	import { wsStore } from '$lib/stores/websocket.svelte';

	interface Props {
		eventId: string;
		participantId: string;
		name: string;
		onback: () => void;
	}

	let { eventId, participantId, name, onback }: Props = $props();

	let code = $state<DeviceCodeDTO | null>(null);
	let error = $state<string | null>(null);
	let done = $state(false);
	const left = $derived(code ? code.expiresAt - clock.now : 0);

	async function issue() {
		error = null;
		code = null;
		try {
			code = await devices.issue(eventId, participantId);
		} catch (err) {
			error = errorMessage(err);
		}
	}

	onMount(() => {
		issue();
		return wsStore.on('participant.moved', (e) => {
			if (e.participantId === participantId) done = true;
		});
	});
</script>

{#if done}
	<p class="text-base" role="status">{name} is on the new phone. The old one is signed out.</p>
{:else if error}
	<p class="text-sm text-error" role="alert">{error}</p>
{:else if code && left > 0}
	<p class="text-sm">
		Scan this with {name}’s new phone. They carry on with the same team, project and votes, and the
		old phone is signed out.
	</p>
	<QrSvg text="{location.origin}{code.path}" class="mx-auto w-64 max-w-full" />
	<div class="flex flex-col items-center gap-1">
		<span class="font-mono text-3xl tracking-[0.15em]" data-testid="device-code"
			>{code.code.slice(0, 4)}-{code.code.slice(4)}</span
		>
		<span class="text-sm opacity-80">
			Or type it at {location.host}/move. Works once, for
			<span class="font-mono tabular-nums">{formatDuration(left)}</span>
		</span>
	</div>
{:else if code}
	<p class="text-sm">This code has expired.</p>
	<button class="btn self-start bp-label btn-primary btn-sm" onclick={issue}>New code</button>
{:else}
	<p class="text-sm opacity-70">Making a code…</p>
{/if}
<div class="modal-action mt-0">
	<button class="btn btn-ghost bp-label btn-sm" onclick={onback}>{done ? 'Done' : 'Back'}</button>
</div>
