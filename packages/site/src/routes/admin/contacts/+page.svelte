<script lang="ts">
	import { enhance } from '$app/forms';
	import ContactsInput from '$lib/components/ContactsInput.svelte';
	import { REASON_MAX } from '$lib/contacts';
	import { formatDate } from '$lib/format';

	let { data, form } = $props();

	let adding = $state(false);
	let busy = $state(false);
	let reason = $state('');
</script>

<svelte:head><title>Contacts · Admin</title></svelte:head>

<section class="shell flex flex-col gap-6 pt-10">
	<div class="flex flex-col items-start gap-3">
		<span class="sticker">Admin</span>
		<div class="flex w-full flex-wrap items-end justify-between gap-3">
			<h1 class="text-4xl font-semibold tracking-tight">Contacts</h1>
			{#if !adding}
				<button class="btn-ink py-2 text-sm" onclick={() => (adding = true)}>Add a list</button>
			{/if}
		</div>
		<p class="max-w-2xl text-sm text-ink/65">
			Email lists from outside this site, like people from earlier events. Invite them from an
			event’s Email tab. Everyone gets at most one invite per event, and nobody who already signed
			up or unsubscribed gets one.
		</p>
	</div>

	{#if adding}
		<form
			method="POST"
			action="?/create"
			class="flex flex-col gap-4 card p-6"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update({ reset: false });
					busy = false;
				};
			}}
		>
			<label class="flex flex-col gap-1 text-sm font-medium">
				Name
				<span class="text-xs font-normal text-ink/55">Only you see this.</span>
				<input class="field" name="name" required maxlength="80" placeholder="Summer Build 2026" />
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium">
				Why they get the invite
				<span class="text-xs font-normal text-ink/55"
					>At the bottom of each email: “You get this because <strong
						>{reason.trim() ||
							'you came to Summer Build 2026 and agreed to hear about new events'}</strong
					>.”</span
				>
				<input
					class="field"
					name="reason"
					required
					maxlength={REASON_MAX}
					placeholder="you came to Summer Build 2026 and agreed to hear about new events"
					bind:value={reason}
				/>
			</label>
			<ContactsInput />
			<label class="flex items-start gap-2 text-sm">
				<input type="checkbox" name="agreed" required class="mt-0.5 size-4 accent-ink" />
				Everyone on this list agreed to get emails about events.
			</label>
			{#if form?.error}<p class="font-medium text-brand-deep" role="alert">{form.error}</p>{/if}
			<div class="flex items-center gap-3">
				<button class="btn-ink py-2 text-sm" disabled={busy}
					>{busy ? 'Saving…' : 'Save list'}</button
				>
				<button type="button" class="text-sm underline" onclick={() => (adding = false)}
					>Cancel</button
				>
			</div>
		</form>
	{/if}

	<ul class="flex flex-col gap-4">
		{#each data.lists as l (l.id)}
			<li>
				<a
					href="/admin/contacts/{l.id}"
					class="flex card-hover flex-wrap items-center justify-between gap-3 card p-5"
				>
					<strong class="text-lg [overflow-wrap:anywhere]">{l.name}</strong>
					<span class="text-sm text-ink/65"
						>{l.people}
						{l.people === 1 ? 'person' : 'people'} · added {formatDate(l.createdAt)}</span
					>
				</a>
			</li>
		{:else}
			{#if !adding}<li class="card p-8 text-center text-ink/60">No lists yet.</li>{/if}
		{/each}
	</ul>
	{#if data.unsubscribed}
		<p class="text-sm text-ink/65">
			{data.unsubscribed}
			{data.unsubscribed === 1 ? 'person has' : 'people have'} unsubscribed from emails about new events.
			They’re left out of every list you add.
		</p>
	{/if}
</section>
