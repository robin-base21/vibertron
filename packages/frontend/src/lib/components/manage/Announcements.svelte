<script lang="ts">
	import { ANNOUNCEMENT_MAX_LENGTH, type AnnouncementDTO } from 'common';
	import { announcements as api } from '$lib/api';
	import { errorMessage, handleError, toasts } from '$lib/stores/toast.svelte';

	let { eventId, announcements }: { eventId: string; announcements: AnnouncementDTO[] } = $props();

	let body = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);
	const newestFirst = $derived([...announcements].reverse());

	async function send(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = null;
		try {
			await api.send(eventId, { body });
			body = '';
			toasts.success('Sent to every phone');
		} catch (err) {
			error = errorMessage(err);
		} finally {
			busy = false;
		}
	}

	async function takeBack(id: string) {
		busy = true;
		try {
			await api.remove(id);
		} catch (err) {
			handleError(err);
		} finally {
			busy = false;
		}
	}
</script>

<section class="flex flex-col gap-3" aria-label="Announcements">
	<h2 class="bp-label text-xl">Announce to everyone</h2>
	<form class="flex flex-col gap-2" onsubmit={send}>
		<textarea
			class="textarea w-full text-base"
			rows="2"
			maxlength={ANNOUNCEMENT_MAX_LENGTH}
			placeholder="Pitches start in 10 minutes, come to the main hall"
			aria-label="Announcement"
			required
			bind:value={body}
		></textarea>
		<div class="flex items-center justify-between gap-3">
			<span class="text-sm opacity-70">Shows at the top of every phone in the event.</span>
			<button class="btn bp-label btn-primary btn-sm" disabled={busy || !body.trim()}>Send</button>
		</div>
		{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
	</form>
	{#if newestFirst.length}
		<ul
			class="flex max-h-60 flex-col divide-y divide-bp-line/20 overflow-y-auto border border-bp-line/40"
		>
			{#each newestFirst as a (a.id)}
				<li class="flex items-start gap-3 px-3 py-2">
					<span class="mt-0.5 shrink-0 font-mono text-xs opacity-70"
						>{new Date(a.createdAt).toLocaleTimeString([], {
							hour: '2-digit',
							minute: '2-digit'
						})}</span
					>
					<p class="min-w-0 flex-1 text-sm break-words">{a.body}</p>
					<button
						class="btn shrink-0 btn-ghost bp-label btn-xs"
						disabled={busy}
						onclick={() => takeBack(a.id)}>Take back</button
					>
				</li>
			{/each}
		</ul>
	{/if}
</section>
