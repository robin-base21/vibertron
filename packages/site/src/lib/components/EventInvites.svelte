<script lang="ts">
	import { enhance } from '$app/forms';
	import { Eye, Send } from '@lucide/svelte';
	import { INVITE_LEFT_OUT, INVITE_NOTE_MAX, type InviteState } from '$lib/contacts';

	interface Props {
		eventId: string;
		lists: { id: string; name: string; people: { email: string; state: InviteState }[] }[];
		/** Published, signup open, not over. */
		open: boolean;
		invited: number;
		signedUp: number;
		/** Where a test copy goes by default. */
		testTo: string;
	}

	let { eventId, lists, open, invited, signedUp, testTo }: Props = $props();

	let picked = $state<string[]>([]);
	let note = $state('');
	let busy = $state<'send' | 'test' | null>(null);
	let notice = $state<{ text: string; failed: boolean } | null>(null);

	/** Everyone on the picked lists once, by where they stand. */
	const chosen = $derived(
		new Map(
			lists
				.filter((l) => picked.includes(l.id))
				.flatMap((l) => l.people.map((p) => [p.email, p.state] as const))
		)
	);
	const inState = (s: InviteState) => [...chosen.values()].filter((x) => x === s).length;
	const ready = $derived(inState('ready'));
	const leftOut = $derived(
		(Object.keys(INVITE_LEFT_OUT) as (keyof typeof INVITE_LEFT_OUT)[])
			.map((s) => [inState(s), INVITE_LEFT_OUT[s]] as const)
			.filter(([n]) => n)
			.map(([n, label]) => `${n} ${label}`)
	);
	const first = $derived(lists.find((l) => picked.includes(l.id))?.id);
	const preview = $derived(
		`/admin/events/${eventId}/invite?${new URLSearchParams({ list: first ?? '', note })}`
	);
	const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
</script>

<h2 class="pt-6 text-2xl font-semibold">Invite from your lists</h2>
{#if lists.length}
	<form
		method="POST"
		action="?/invite"
		class="flex flex-col gap-5 card p-5"
		use:enhance={({ submitter, cancel }) => {
			const test = submitter?.getAttribute('value') === 'test';
			if (!test && !confirm(`Send the invite to ${people(ready)}? Nobody gets it twice.`))
				return cancel();
			busy = test ? 'test' : 'send';
			notice = null;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = null;
				const said = 'data' in result ? result.data : undefined;
				if (result.type !== 'success')
					notice = {
						text: String(said?.inviteError ?? 'That didn’t work. Try again.'),
						failed: true
					};
				else if (said?.inviteTested)
					notice = { text: `Test sent to ${said.inviteTested}.`, failed: false };
				else {
					const { sent, failed } = said?.invited as { sent: number; failed: number };
					notice = {
						text: `Invited ${people(sent)}.${failed ? ` ${failed} failed (see Emails); send again to retry those.` : ''}`,
						failed: failed > 0
					};
				}
			};
		}}
	>
		<fieldset class="flex flex-col gap-2">
			<legend class="mb-2 text-sm font-medium">Who</legend>
			{#each lists as l (l.id)}
				<label class="flex items-center gap-2 text-sm">
					<input
						type="checkbox"
						name="list"
						value={l.id}
						class="size-4 accent-ink"
						bind:group={picked}
					/>
					<span class="[overflow-wrap:anywhere]"
						>{l.name} <span class="text-ink/60">· {people(l.people.length)}</span></span
					>
				</label>
			{/each}
		</fieldset>
		<label class="flex flex-col gap-1 text-sm font-medium">
			Your text
			<span class="text-xs font-normal text-ink/55"
				>Optional, replaces the standard line. The event’s details, the button and an unsubscribe
				link are added below it.</span
			>
			<textarea
				class="field font-normal"
				name="note"
				rows="3"
				maxlength={INVITE_NOTE_MAX}
				placeholder="We’re hosting another build event in Busan, and we’d love to have you there."
				bind:value={note}
			></textarea>
		</label>
		{#if picked.length}
			<div class="flex flex-wrap items-end gap-3 text-sm">
				<label class="flex min-w-0 flex-1 basis-56 flex-col gap-1 font-medium">
					Send a test to
					<input class="field py-2 font-normal" type="email" name="testTo" value={testTo} />
				</label>
				<button class="btn-line py-2 text-sm" name="intent" value="test" disabled={busy !== null}
					>{busy === 'test' ? 'Sending…' : 'Send test'}</button
				>
				<a
					class="inline-flex items-center gap-1 py-2 underline"
					href={preview}
					target="_blank"
					rel="noopener"><Eye size={14} /> Preview</a
				>
			</div>
		{/if}
		<div
			class="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-ink pt-4"
		>
			<p class="text-sm">
				{#if !open}
					Invites can go out once the event is published and its signup is open.
				{:else if !picked.length}
					Pick a list.
				{:else}
					<strong>{people(ready)} will get it.</strong>
					{#if leftOut.length}<span class="text-ink/65">Left out: {leftOut.join(', ')}.</span>{/if}
				{/if}
			</p>
			<button
				class="btn-ink gap-1.5 py-2 text-sm"
				name="intent"
				value="send"
				formnovalidate
				disabled={!open || !ready || busy !== null}
				><Send size={14} />
				{busy === 'send' ? 'Sending…' : ready ? `Invite ${people(ready)}` : 'Invite'}</button
			>
		</div>
	</form>
{:else}
	<p class="card p-5 text-sm text-ink/75">
		Have emails from earlier events? <a class="underline" href="/admin/contacts">Add a list</a>,
		then invite them here.
	</p>
{/if}
{#if notice}
	<p
		class={['text-sm font-medium', notice.failed && 'text-brand-deep']}
		role={notice.failed ? 'alert' : 'status'}
	>
		{notice.text}
	</p>
{/if}
{#if invited}
	<p class="text-sm text-ink/70">
		So far: {people(invited)} invited, <strong>{signedUp} signed up</strong> with that address.
	</p>
{/if}
