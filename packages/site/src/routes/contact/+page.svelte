<script lang="ts">
	import { enhance } from '$app/forms';
	import { MailCheck } from '@lucide/svelte';
	import { page } from '$app/state';
	import { CONTACT_TOPICS, MESSAGE_MAX_CHARS, TRAP_FIELD } from '$lib/contact';

	let { form } = $props();
	/** /contact?topic=partner (from the sponsors page) picks the topic. */
	const initialTopic = $derived(
		form?.values?.topic || (page.url.searchParams.get('topic') ?? '') || 'event'
	);
	let busy = $state(false);
</script>

<svelte:head>
	<title>Contact · OurBusan.vibe</title>
	<meta
		name="description"
		content="Questions about an event, or want to host or sponsor one? Write to us."
	/>
</svelte:head>

<section class="border-b-2 border-ink bg-brand">
	<div class="shell flex flex-col items-start gap-3 py-7 sm:gap-4 sm:py-10">
		<span
			class="inline-block -rotate-3 rounded-full bg-ink px-4 py-1.5 font-display text-sm text-white"
			>Contact</span
		>
		<h1 class="text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">Write to us</h1>
		<p class="max-w-xl text-lg">
			A question about an event, or want to host or sponsor one? We’ll reply by email.
		</p>
	</div>
</section>

<section class="shell flex max-w-2xl flex-col gap-6 pt-10">
	{#if form?.sentFrom}
		<div class="flex flex-col items-start gap-3 card p-6" role="status">
			<MailCheck size={28} />
			<h2 class="text-2xl font-semibold">Thanks, we got your message</h2>
			<p class="text-ink/75">
				We’ll reply to <strong class="break-all">{form.sentFrom}</strong>. Not the right address?
				<a class="underline" href="/contact">Send it again</a> with the correct one.
			</p>
			<a href="/" class="btn-ink">Back home</a>
		</div>
	{:else}
		<form
			method="POST"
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
				<input
					class="field"
					name="name"
					required
					maxlength="80"
					autocomplete="name"
					value={form?.values?.name ?? ''}
				/>
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium">
				Email
				<input
					class="field"
					type="email"
					name="email"
					required
					maxlength="200"
					autocomplete="email"
					value={form?.values?.email ?? ''}
				/>
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium">
				What’s it about?
				<select class="field" name="topic" value={initialTopic}>
					{#each Object.entries(CONTACT_TOPICS) as [key, label] (key)}
						<option value={key}>{label}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium">
				Message
				<textarea
					class="field"
					name="message"
					rows="7"
					required
					maxlength={MESSAGE_MAX_CHARS}
					value={form?.values?.message ?? ''}
				></textarea>
			</label>
			<!-- Trap for bots: out of sight, and skipped by the keyboard and screen readers. -->
			<div class="absolute -left-[9999px]" aria-hidden="true">
				<label>
					Leave this empty
					<input name={TRAP_FIELD} tabindex="-1" autocomplete="off" />
				</label>
			</div>
			{#if form?.error}<p class="font-medium text-brand-deep" role="alert">{form.error}</p>{/if}
			<button class="btn-ink self-start" disabled={busy}
				>{busy ? 'Sending…' : 'Send message'}</button
			>
		</form>
	{/if}
</section>
