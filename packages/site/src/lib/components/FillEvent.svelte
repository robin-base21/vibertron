<script lang="ts">
	import { enhance } from '$app/forms';
	import { Armchair, Eye, Send } from '@lucide/svelte';
	import { likelyMeant } from '$lib/contacts';
	import { FILL_TEXT_MAX, planFill } from '$lib/fill';
	import { formatDate, formatTime } from '$lib/format';
	import { STATE_LABEL, type SignupState } from '$lib/seats';

	// Filling the event on the day: pick unfinished signups; the free seats go to the earliest ones,
	// the rest to the waitlist, and both get an email with the organiser's words.

	interface Person {
		id: string;
		name: string;
		email: string;
		createdAt: Date;
		state: SignupState;
		step: number;
	}

	interface Props {
		eventId: string;
		/** Unfinished signups, earliest first. */
		people: Person[];
		capacity: number | null;
		/** Signups holding a seat now (the picked ones' held seats among them). */
		seated: number;
		texts: { seat: string; wait: string };
	}

	let { eventId, people, capacity, seated, texts }: Props = $props();

	let picked = $state<string[]>([]);
	// svelte-ignore state_referenced_locally
	let seatText = $state(texts.seat);
	// svelte-ignore state_referenced_locally
	let waitText = $state(texts.wait);
	let busy = $state(false);
	let open = $state(false);

	/** Their own held seats are theirs to fill, so they count as free for them. */
	const holds = (s: SignupState) => s === 'held' || s === 'unconfirmed';
	const plan = $derived.by(() => {
		const chosen = people.filter((p) => picked.includes(p.id));
		const free =
			capacity === null ? null : capacity - seated + chosen.filter((p) => holds(p.state)).length;
		return planFill(chosen, free);
	});
	const seatIds = $derived(new Set(plan.seat.map((p) => p.id)));

	const STEP = ['', 'contact details', 'contact details', 'questions', 'deposit step'];
	const stamp = (d: Date) => `${formatDate(d)} ${formatTime(d)}`;
	const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

	// The preview follows the text as it is typed (after a short pause).
	let previewKind = $state<'seat' | 'wait'>('seat');
	let previewNote = $state('');
	$effect(() => {
		const note = previewKind === 'seat' ? seatText : waitText;
		const t = setTimeout(() => (previewNote = note), 400);
		return () => clearTimeout(t);
	});
	const previewUrl = $derived(
		`/admin/events/${eventId}/fill?${new URLSearchParams({ kind: previewKind, note: previewNote })}`
	);
</script>

<details class="card" bind:open>
	<summary class="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
		<Armchair size={18} class="shrink-0" />
		<strong>Fill the event</strong>
		<span class="text-ink/70"
			>{n(people.length, 'unfinished signup', 'unfinished signups')} · give them a seat on the day, no
			deposit</span
		>
	</summary>
	<form
		method="POST"
		action="?/fill"
		class="flex flex-col gap-5 border-t-2 border-ink px-4 py-4"
		use:enhance={({ cancel }) => {
			const msg = [
				plan.seat.length && `give ${n(plan.seat.length, 'person', 'people')} a seat`,
				plan.wait.length && `put ${plan.wait.length} on the waitlist`
			]
				.filter(Boolean)
				.join(' and ');
			if (!confirm(`${msg[0]!.toUpperCase()}${msg.slice(1)}, and email everyone?`)) return cancel();
			busy = true;
			// The outcome is shown by the page (this panel goes once nobody is left to fill).
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				if (result.type === 'success') picked = [];
			};
		}}
	>
		<fieldset class="flex flex-col gap-2">
			<legend class="mb-2 flex w-full flex-wrap items-center justify-between gap-2 text-sm">
				<span class="font-medium">Who</span>
				<span class="flex gap-3">
					<button type="button" class="underline" onclick={() => (picked = people.map((p) => p.id))}
						>Pick all</button
					>
					<button type="button" class="underline" onclick={() => (picked = [])}>None</button>
				</span>
			</legend>
			<ul class="flex flex-col">
				{#each people as p (p.id)}
					{@const meant = likelyMeant(p.email)}
					<li class="border-b border-dashed border-ink/40 last:border-0">
						<label class="flex cursor-pointer items-start gap-3 py-2 text-sm">
							<input
								type="checkbox"
								name="id"
								value={p.id}
								class="mt-1 size-4 shrink-0 accent-ink"
								bind:group={picked}
							/>
							<span class="flex min-w-0 flex-1 flex-col">
								<span class="font-semibold">{p.name}</span>
								<span class="text-xs [overflow-wrap:anywhere] text-ink/65">{p.email}</span>
								{#if meant}
									<span class="text-xs font-semibold text-brand-deep"
										>Typo? Probably {meant}. The email may not arrive.</span
									>
								{/if}
								<span class="text-xs text-ink/55"
									>{STATE_LABEL[p.state]} · got to the {STEP[p.step] ?? 'first step'} · signed up {stamp(
										p.createdAt
									)}</span
								>
							</span>
							{#if picked.includes(p.id)}
								<span
									class={[
										'shrink-0 rounded-full border-2 border-ink px-2 py-0.5 text-xs font-semibold',
										seatIds.has(p.id) ? 'bg-[#c8f0d8]' : 'bg-cream'
									]}>{seatIds.has(p.id) ? 'Seat' : 'Waitlist'}</span
								>
							{/if}
						</label>
					</li>
				{/each}
			</ul>
		</fieldset>

		<div class="grid gap-4 md:grid-cols-2">
			<label class="flex flex-col gap-1 text-sm font-medium">
				Email to those who get a seat
				<span class="text-xs font-normal text-ink/55"
					>Below it: the event details, what to bring, their ticket QR and a cancel link.</span
				>
				<textarea
					class="field font-normal"
					name="seatText"
					rows="5"
					maxlength={FILL_TEXT_MAX}
					required
					bind:value={seatText}
					onfocus={() => (previewKind = 'seat')}
				></textarea>
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium">
				Email to those on the waitlist
				<span class="text-xs font-normal text-ink/55"
					>Below it: the event details and a cancel link.</span
				>
				<textarea
					class="field font-normal"
					name="waitText"
					rows="5"
					maxlength={FILL_TEXT_MAX}
					required
					bind:value={waitText}
					onfocus={() => (previewKind = 'wait')}
				></textarea>
			</label>
		</div>

		<div class="flex flex-col gap-2">
			<div class="flex flex-wrap items-center gap-3 text-sm">
				<span class="inline-flex items-center gap-1 font-medium"><Eye size={14} /> Preview</span>
				{#each [['seat', 'Seat email'], ['wait', 'Waitlist email']] as const as [k, label] (k)}
					<button
						type="button"
						class={[
							'rounded-full border-2 border-ink px-3 py-1 text-xs font-semibold',
							previewKind === k ? 'bg-ink text-white' : 'hover:bg-cream'
						]}
						aria-pressed={previewKind === k}
						onclick={() => (previewKind = k)}>{label}</button
					>
				{/each}
			</div>
			<iframe
				title="Preview of the {previewKind === 'seat' ? 'seat' : 'waitlist'} email"
				src={previewUrl}
				class="h-96 w-full rounded-xl border-2 border-ink bg-white"
			></iframe>
		</div>

		<div
			class="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-ink pt-4"
		>
			<p class="text-sm">
				{#if !picked.length}
					Pick who to fill the event with. Earlier signups get the free seats first.
				{:else}
					<strong
						>{plan.seat.length
							? `${n(plan.seat.length, 'seat', 'seats')} to give`
							: 'No seats left'}{plan.wait.length
							? `, ${plan.wait.length} to the waitlist`
							: ''}.</strong
					>
					{#if plan.wait.length && capacity !== null}
						<span class="text-ink/65">Raise the seats in Details to let more in.</span>
					{/if}
				{/if}
			</p>
			<button class="btn-ink gap-1.5 py-2 text-sm" disabled={busy || !picked.length}
				><Send size={14} />
				{busy ? 'Sending…' : 'Fill and email'}</button
			>
		</div>
	</form>
</details>
