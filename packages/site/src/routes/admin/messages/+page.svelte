<script lang="ts">
	import { enhance } from '$app/forms';
	import { topicLabel } from '$lib/contact';
	import { formatDate, formatTime } from '$lib/format';

	let { data } = $props();

	const open = $derived(data.messages.filter((m) => !m.handledAt));
	const handled = $derived(data.messages.filter((m) => m.handledAt));

	type Message = (typeof data.messages)[number];
	const replyLink = (m: Message) =>
		`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: your message to OurBusan.vibe')}`;
</script>

<svelte:head><title>Messages · Admin</title></svelte:head>

{#snippet item(m: Message)}
	<li class={['flex flex-col gap-3 card p-5', m.handledAt && 'opacity-70']}>
		<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
			<p class="min-w-0">
				<strong>{m.name}</strong>
				<span class="block text-sm break-all text-ink/70">{m.email}</span>
			</p>
			<p class="text-sm text-ink/60">{formatDate(m.createdAt)} {formatTime(m.createdAt)}</p>
		</div>
		<span class="pill self-start">{topicLabel(m.topic)}</span>
		<p class="break-words whitespace-pre-line">{m.message}</p>
		<div class="flex flex-wrap items-center gap-4 text-sm">
			<a class="btn-ink px-4 py-2" href={replyLink(m)}>Reply</a>
			<form method="POST" action={m.handledAt ? '?/reopen' : '?/handled'} use:enhance>
				<input type="hidden" name="id" value={m.id} />
				<button class="underline">{m.handledAt ? 'Reopen' : 'Mark as handled'}</button>
			</form>
			<form
				method="POST"
				action="?/remove"
				class="ml-auto"
				use:enhance={({ cancel }) => {
					if (!confirm(`Delete the message from ${m.name}?`)) cancel();
				}}
			>
				<input type="hidden" name="id" value={m.id} />
				<button class="text-ink/55 underline hover:text-brand-deep">Delete</button>
			</form>
		</div>
	</li>
{/snippet}

<section class="shell flex flex-col gap-6 pt-10">
	<div class="flex flex-col items-start gap-3">
		<span class="sticker">Admin</span>
		<h1 class="text-4xl font-semibold tracking-tight">Messages</h1>
		<p class="max-w-2xl text-sm text-ink/65">
			Sent through the <a class="underline" href="/contact">contact form</a>.
			{#if data.notify}
				New ones are also emailed to <span class="font-mono">{data.notify}</span>; replying to that
				email goes to the sender.
			{:else}
				<strong>They aren’t emailed to anyone</strong>: set SITE_ADMIN_EMAIL to get them by email.
			{/if}
		</p>
	</div>

	{#if open.length}
		<ul class="flex flex-col gap-5">
			{#each open as m (m.id)}{@render item(m)}{/each}
		</ul>
	{:else}
		<p class="card p-8 text-center text-ink/60">
			{handled.length ? 'All messages are handled.' : 'No messages yet.'}
		</p>
	{/if}

	{#if handled.length}
		<h2 class="pt-4 text-2xl font-semibold">Handled</h2>
		<ul class="flex flex-col gap-5">
			{#each handled as m (m.id)}{@render item(m)}{/each}
		</ul>
	{/if}
</section>
