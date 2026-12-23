<script lang="ts">
	import { ApiError } from '$lib/api';
	import TeamSwatch from '$lib/components/TeamSwatch.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';
	import { clock } from '$lib/stores/clock.svelte';
	import { errorMessage } from '$lib/stores/toast.svelte';
	import { MESSAGE_MAX_LENGTH, MESSAGE_RATE_LIMIT_MS, teamColor } from 'common';

	let { state: s }: { state: AttendeeState } = $props();

	const status = $derived(s.ctx.event.status);
	const team = $derived(s.ctx.team);
	const feed = $derived([...s.messages].reverse());

	let body = $state('');
	let posting = $state(false);
	let cooldownUntil = $state(0);
	let postError = $state<string | null>(null);

	const cooldownLeft = $derived(Math.max(0, cooldownUntil - clock.now));
	const remaining = $derived(MESSAGE_MAX_LENGTH - body.length);
	const canPost = $derived(
		body.trim().length > 0 && remaining >= 0 && !posting && cooldownLeft === 0
	);

	async function post(e: SubmitEvent) {
		e.preventDefault();
		if (!canPost) return;
		posting = true;
		postError = null;
		try {
			await s.post(body);
			body = '';
			cooldownUntil = clock.now + MESSAGE_RATE_LIMIT_MS;
		} catch (err) {
			if (err instanceof ApiError && err.status === 429) {
				const retry = (err.details as { retryAfterMs?: number } | undefined)?.retryAfterMs;
				cooldownUntil = clock.now + (retry ?? MESSAGE_RATE_LIMIT_MS);
			} else {
				postError = errorMessage(err);
			}
		} finally {
			posting = false;
		}
	}
</script>

{#if status === 'live' && team?.codename}
	<form class="flex flex-col gap-2" onsubmit={post}>
		<label class="flex flex-col gap-1">
			<span class="bp-label text-base opacity-80">Message the room</span>
			<textarea
				class="textarea w-full text-lg"
				rows="3"
				maxlength={MESSAGE_MAX_LENGTH}
				placeholder="Shows up on the venue TV"
				bind:value={body}
			></textarea>
		</label>
		{#if postError}<p class="text-base text-error" role="alert">{postError}</p>{/if}
		<div class="flex items-center justify-between gap-2">
			<span class={['font-mono text-sm', remaining < 20 ? 'text-error' : 'opacity-80']}>
				{remaining}
			</span>
			<button class="btn bp-label btn-primary" disabled={!canPost}>
				{cooldownLeft > 0
					? `Wait ${Math.ceil(cooldownLeft / 1000)}s`
					: posting
						? 'Posting…'
						: 'Post'}
			</button>
		</div>
	</form>
{:else}
	<section class="flex flex-col gap-3 border border-dashed border-bp-line/40 p-4">
		<p class="text-lg leading-snug">
			{#if status === 'ended'}
				Messages closed when the build ended.
			{:else if status !== 'live'}
				Messages open at launch.{#if s.participantCount !== null}
					{s.participantCount}
					{s.participantCount === 1 ? 'person is' : 'people are'} here so far.{/if}
			{:else if !team}
				You can write here once you’re on a team.
			{:else}
				Your team needs a codename before you can write here.
			{/if}
		</p>
		{#if status === 'live' && team}
			<a class="btn self-start bp-label btn-primary" href="#team">Pick a codename</a>
		{/if}
	</section>
{/if}

{#if feed.length > 0}
	<section class="flex flex-col gap-2">
		<h2 class="bp-label text-xl font-semibold">Messages</h2>
		<ul class="flex flex-col divide-y divide-bp-line/20 border border-bp-line/40">
			{#each feed as m (m.id)}
				{@const position = s.teamPosition(m.teamId)}
				<li
					class="flex flex-col gap-0.5 border-l-4 border-l-transparent px-3 py-2"
					style:border-left-color={position === null ? undefined : teamColor(position).hex}
				>
					<div class="flex items-center gap-2">
						{#if position !== null}<TeamSwatch {position} class="size-2.5" />{/if}
						<span class={['bp-label text-base', m.teamId === team?.id && 'text-bp-accent']}>
							{m.codename}
						</span>
						<span class="truncate text-base opacity-80">{m.authorName}</span>
						<span class="ml-auto shrink-0 font-mono text-xs opacity-70">
							{new Date(m.createdAt).toLocaleTimeString([], {
								hour: '2-digit',
								minute: '2-digit'
							})}
						</span>
					</div>
					<p class="text-lg leading-snug break-words">{m.body}</p>
				</li>
			{/each}
		</ul>
	</section>
{:else if status === 'live'}
	<p class="text-center text-base opacity-80">No messages yet.</p>
{/if}
