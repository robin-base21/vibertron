<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Check, ScanLine, X } from '@lucide/svelte';
	import NeedsGroup from '$lib/components/NeedsGroup.svelte';
	import { formatDate, formatTime } from '$lib/format';
	import { MAIL_LABEL } from '$lib/mailLabels';
	import { ago } from '$lib/overview';

	let { data } = $props();

	const needs = $derived(data.needs);
	const next = $derived(data.next);
	const open = $derived(Object.values(needs).reduce((n, list) => n + list.length, 0));

	const won = (n: number | null) => (n === null ? 'Deposit' : `₩${n.toLocaleString('en-US')}`);
	const stamp = (d: Date) => `${formatDate(d)} ${formatTime(d)}`;
	const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
	const replyLink = (email: string) =>
		`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Re: your message to OurBusan.vibe')}`;

	const countdown = $derived(
		next?.days == null
			? 'No date yet'
			: next.days === 0
				? 'Today'
				: next.days === 1
					? 'Tomorrow'
					: `In ${next.days} days`
	);

	/** The button being sent, as "action:id"; one at a time. */
	let busy = $state<string | null>(null);
	/** How the last action went, at the bottom of the screen (the item itself is gone by then). */
	let notice = $state<{ text: string; failed: boolean } | null>(null);

	const FILTERS = [
		{ key: 'all', label: 'All' },
		{ key: 'signups', label: 'Signups' },
		{ key: 'messages', label: 'Messages' },
		{ key: 'subscribers', label: 'Subscribers' }
	] as const;
	let filter = $state<(typeof FILTERS)[number]['key']>('all');
	const PAGE = 20;
	let limit = $state(PAGE);
	const filtered = $derived(data.activity.filter((a) => filter === 'all' || a.group === filter));
</script>

<svelte:head><title>Overview · Admin</title></svelte:head>

<!-- `ask`: a question first, for buttons that send an email. -->
{#snippet act(action: string, id: string, label: string, ask: string | null)}
	{@const key = `${action}:${id}`}
	<form
		method="POST"
		action="?/{action}"
		use:enhance={({ cancel }) => {
			if (ask && !confirm(ask)) return cancel();
			busy = key;
			notice = null;
			return async ({ result }) => {
				// Reload after a refusal as well: it usually means this list was out of date.
				await invalidateAll();
				busy = null;
				const said = 'data' in result ? result.data : undefined;
				notice =
					result.type === 'success'
						? { text: String(said?.done ?? 'Done.'), failed: false }
						: { text: String(said?.error ?? 'That didn’t work. Try again.'), failed: true };
			};
		}}
	>
		<input type="hidden" name="id" value={id} />
		<button class="btn-ink px-4 py-2 text-sm" disabled={busy !== null}
			>{busy === key ? 'One moment…' : label}</button
		>
	</form>
{/snippet}

{#snippet eventLink(id: string, name: string)}
	<a class="underline decoration-brand underline-offset-2" href="/admin/events/{id}?tab=signups"
		>{name}</a
	>
{/snippet}

{#snippet when(d: Date)}
	<time class="whitespace-nowrap text-ink/60" datetime={d.toISOString()} title={stamp(d)}
		>{ago(d, data.now)}</time
	>
{/snippet}

<section class="shell flex flex-col gap-8 pt-10 pb-16">
	<div class="flex flex-col items-start gap-3">
		<span class="sticker">Admin</span>
		<h1 class="text-4xl font-semibold tracking-tight">Overview</h1>
	</div>

	<div class="grid items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
		<div class="flex min-w-0 flex-col gap-5">
			<h2 class="text-2xl font-semibold">Needs you</h2>
			{#if !open}
				<p class="flex items-center justify-center gap-2 card p-8 font-medium">
					<Check size={18} class="text-brand-deep" /> All caught up
				</p>
			{/if}

			<NeedsGroup title="Deposits to check" items={needs.deposits}>
				{#snippet item(s)}
					<div class="flex gap-4">
						<a
							href="/admin/proofs/{s.id}"
							target="_blank"
							rel="noopener"
							class="shrink-0"
							title="Open the screenshot"
						>
							<img
								src="/admin/proofs/{s.id}"
								alt="Payment screenshot from {s.name}"
								loading="lazy"
								class="h-40 w-28 rounded-xl border-2 border-ink bg-cream object-contain"
							/>
						</a>
						<div class="flex min-w-0 flex-col items-start gap-1 text-sm">
							<strong class="text-base break-words">{s.name}</strong>
							<span>{won(s.amount)} · {@render when(s.at)}</span>
							<span>{@render eventLink(s.eventId, s.eventName)}</span>
							<div class="mt-auto pt-2">
								{@render act(
									'paid',
									s.id,
									'Mark paid',
									`Mark ${s.name} as paid? They get an email that the deposit arrived.`
								)}
							</div>
						</div>
					</div>
				{/snippet}
			</NeedsGroup>

			<NeedsGroup title="Messages" items={needs.messages}>
				{#snippet item(m)}
					<div class="flex flex-col gap-2 text-sm">
						<div class="flex flex-wrap items-baseline justify-between gap-x-4">
							<p class="min-w-0">
								<strong class="text-base">{m.name}</strong>
								<span class="break-all text-ink/65">{m.email}</span>
							</p>
							{@render when(m.at)}
						</div>
						<span class="pill self-start">{m.topic}</span>
						<p class="text-base break-words whitespace-pre-line">{m.message}</p>
						<div class="flex flex-wrap gap-2 pt-1">
							<a class="btn-line px-4 py-2 text-sm" href={replyLink(m.email)}>Reply</a>
							{@render act('handled', m.id, 'Done', null)}
						</div>
					</div>
				{/snippet}
			</NeedsGroup>

			<NeedsGroup title="Refunds to send" items={needs.refunds}>
				{#snippet item(s)}
					<div class="flex flex-wrap items-center justify-between gap-3 text-sm">
						<div class="flex min-w-0 flex-col gap-1">
							<strong class="text-base break-words">{s.name}</strong>
							<span>{won(s.amount)} · cancelled {@render when(s.at)}</span>
							<span>{@render eventLink(s.eventId, s.eventName)}</span>
						</div>
						{@render act('refunded', s.id, 'Refunded', null)}
					</div>
				{/snippet}
			</NeedsGroup>

			<NeedsGroup title="Free seats" items={needs.seats}>
				{#snippet item(s)}
					<div class="flex flex-wrap items-center justify-between gap-3 text-sm">
						<div class="flex min-w-0 flex-col gap-1">
							<span class="text-base"
								>Next in line: <strong class="break-words">{s.name}</strong></span
							>
							<span
								>{s.free} free {s.free === 1 ? 'seat' : 'seats'}, {people(s.waiting)} waiting</span
							>
							<span>{@render eventLink(s.eventId, s.eventName)}</span>
						</div>
						{@render act(
							'seat',
							s.id,
							'Give seat',
							`Give the seat to ${s.name}? They get an email${s.amount === null ? '' : ' (with the link to pay the deposit if it’s still open)'}.`
						)}
					</div>
				{/snippet}
			</NeedsGroup>

			<NeedsGroup title="Unfinished signups" items={needs.reminders}>
				{#snippet item(e)}
					<div class="flex flex-wrap items-center justify-between gap-3 text-sm">
						<div class="flex min-w-0 flex-1 basis-48 flex-col gap-1">
							<strong class="text-base">{people(e.count)} not reminded yet</strong>
							<span class="break-words text-ink/65"
								>{e.names.slice(0, 4).join(', ')}{e.count > 4 ? ` +${e.count - 4}` : ''}</span
							>
							<span>{@render eventLink(e.id, e.eventName)}</span>
						</div>
						<div class="flex items-center gap-3">
							<a
								class="underline"
								href="/admin/events/{e.id}/reminder/{e.firstId}"
								target="_blank"
								rel="noopener"
								title="The email {e.names[0]} would get; the text depends on each person’s seat"
								>Preview</a
							>
							{@render act(
								'remind',
								e.id,
								e.count === 1 ? 'Remind' : `Remind all ${e.count}`,
								`Send a reminder to ${people(e.count)}? Everyone gets only one, ever.`
							)}
						</div>
					</div>
				{/snippet}
			</NeedsGroup>

			<NeedsGroup title="Emails that failed" items={needs.failed}>
				{#snippet item(m)}
					<div class="flex flex-wrap items-center justify-between gap-3 text-sm">
						<div class="flex min-w-0 flex-1 basis-48 flex-col gap-1">
							<strong class="text-base break-all">{m.to}</strong>
							<span
								>{MAIL_LABEL[m.kind] ?? m.kind}{m.eventName ? ` · ${m.eventName}` : ''} · {@render when(
									m.at
								)}</span
							>
							{#if m.error}<span class="break-words text-brand-deep">{m.error}</span>{/if}
						</div>
						{@render act('resend', m.id, 'Send again', `Send “${m.subject}” to ${m.to} again?`)}
					</div>
				{/snippet}
			</NeedsGroup>
		</div>

		<div class="flex min-w-0 flex-col gap-5">
			<h2 class="text-2xl font-semibold">Next event</h2>
			{#if next}
				<div class="flex flex-col gap-4 card p-5">
					<div class="flex flex-col items-start gap-1">
						<span class="pill">{countdown}</span>
						<a
							class="text-xl font-semibold underline decoration-brand underline-offset-2"
							href="/admin/events/{next.id}?tab=signups">{next.name}</a
						>
						<span class="text-sm text-ink/70"
							>{formatDate(next.startsAt)}{next.startsAt
								? `, ${formatTime(next.startsAt)}`
								: ''}{next.venue ? ` · ${next.venue}` : ''}</span
						>
					</div>
					<dl class="flex flex-wrap gap-x-8 gap-y-3">
						{#snippet stat(label: string, value: string | number)}
							<div class="flex flex-col-reverse">
								<dt class="text-xs text-ink/60">{label}</dt>
								<dd class="font-display text-2xl tabular-nums">{value}</dd>
							</div>
						{/snippet}
						{#if next.days === 0}
							{@render stat('checked in', `${next.checkedIn} / ${next.expected}`)}
						{/if}
						{@render stat(
							'seats taken',
							next.capacity === null ? next.seated : `${next.seated} / ${next.capacity}`
						)}
						{#if next.paid !== null}{@render stat('paid', next.paid)}{/if}
						{@render stat('waitlist', next.waitlist)}
						{@render stat('new in 7 days', next.lastWeek)}
					</dl>
					{#if next.days === 0}
						<a class="btn-brand self-start py-2 text-sm" href="/admin/events/{next.id}/checkin"
							><ScanLine size={16} /> Check-in</a
						>
					{:else if next.dayBefore.at}
						<p class="border-t border-dashed border-ink pt-3 text-sm text-ink/70">
							{#if !next.dayBefore.enabled}
								The day-before email is off.
							{:else if next.dayBefore.at > data.now}
								Day-before email: {stamp(next.dayBefore.at)}
							{:else}
								The day-before email is going out since {stamp(next.dayBefore.at)}.
							{/if}
						</p>
					{/if}
				</div>
			{:else}
				<div class="flex flex-col items-start gap-3 card p-5">
					<p class="text-ink/70">No published event ahead.</p>
					<a class="btn-ink py-2 text-sm" href="/admin/events/new">New event</a>
				</div>
			{/if}

			<h2 class="pt-3 text-2xl font-semibold">Latest activity</h2>
			<div class="flex flex-wrap gap-2" role="group" aria-label="Filter the activity">
				{#each FILTERS as f (f.key)}
					<button
						type="button"
						class={[
							'rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold',
							filter === f.key ? 'bg-ink text-white' : 'bg-white hover:bg-cream'
						]}
						aria-pressed={filter === f.key}
						onclick={() => {
							filter = f.key;
							limit = PAGE;
						}}>{f.label}</button
					>
				{/each}
			</div>
			{#if filtered.length}
				<ul class="overflow-hidden card text-sm">
					{#each filtered.slice(0, limit) as a (a.key)}
						<li class="border-b border-dashed border-ink last:border-0">
							<a
								class="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-cream"
								href={a.href}
							>
								<span class="min-w-0 [overflow-wrap:anywhere]"
									><strong>{a.who}</strong>
									{a.what}
									{#if a.eventName}<span class="font-medium">{a.eventName}</span>{/if}</span
								>
								{@render when(a.at)}
							</a>
						</li>
					{/each}
				</ul>
				{#if filtered.length > limit}
					<button
						type="button"
						class="btn-line self-center py-2 text-sm"
						onclick={() => (limit += PAGE)}>Show more</button
					>
				{/if}
			{:else}
				<p class="card p-6 text-center text-sm text-ink/60">Nothing yet.</p>
			{/if}
		</div>
	</div>
</section>

<div
	class="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
	role="status"
>
	{#if notice}
		<p
			class={[
				'pointer-events-auto flex items-center gap-3 rounded-xl border-2 border-ink py-2 pr-2 pl-4 text-sm font-medium shadow-[3px_3px_0_0_var(--color-ink)]',
				notice.failed ? 'bg-brand' : 'bg-white'
			]}
		>
			{notice.text}
			<button
				type="button"
				class="rounded-full p-1.5 hover:bg-ink/10"
				aria-label="Close"
				onclick={() => (notice = null)}><X size={16} /></button
			>
		</p>
	{/if}
</div>
