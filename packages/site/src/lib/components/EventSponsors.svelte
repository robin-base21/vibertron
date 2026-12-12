<script lang="ts">
	import { enhance } from '$app/forms';
	import { ArrowDown, ArrowUp, Mail, Trash2 } from '@lucide/svelte';

	interface Sponsor {
		id: string;
		name: string;
		logo: string | null;
		contribution: string;
		place: number | null;
		contactEmail: string | null;
	}
	interface Props {
		eventId: string;
		sponsors: Sponsor[];
		allSponsors: { id: string; name: string }[];
		/** Linked to an event in the event app, so the venue TV can show the sponsors. */
		linked: boolean;
		/** The event has happened: recaps make sense. */
		past: boolean;
		error?: string | null;
		recapSent?: { sponsorId: string; to: string } | null;
		recapError?: { sponsorId: string; message: string } | null;
	}
	let { eventId, sponsors, allSponsors, linked, past, error, recapSent, recapError }: Props =
		$props();

	/** "Prize for" choices: no place, or 1st to 10th. */
	const PLACES = Array.from({ length: 10 }, (_, i) => i + 1);
	const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

	const addable = $derived(allSponsors.filter((s) => !sponsors.some((x) => x.id === s.id)));

	/** Recap previews by sponsor id, loaded when opened. */
	let previews = $state<
		Record<string, { subject: string; html: string; text: string } | 'loading' | 'error'>
	>({});
	let open = $state<string | null>(null);
	async function toggleRecap(id: string) {
		open = open === id ? null : id;
		if (open !== id) return;
		previews[id] = 'loading';
		try {
			const res = await fetch(`/admin/events/${eventId}/recap/${id}`);
			if (!res.ok) throw new Error(String(res.status));
			previews[id] = await res.json();
		} catch {
			previews[id] = 'error';
		}
	}
	let copied = $state<string | null>(null);
	async function copyText(id: string, text: string) {
		await navigator.clipboard.writeText(text);
		copied = id;
		setTimeout(() => (copied = null), 2000);
	}
</script>

{#snippet placeSelect(current: number | null)}
	<label class="flex flex-col gap-1 text-sm font-medium">
		Prize for
		<select class="field py-2" name="place" value={current === null ? '' : String(current)}>
			<option value="">No place</option>
			{#each PLACES as n (n)}<option value={String(n)}>{ordinal(n)} place</option>{/each}
		</select>
	</label>
{/snippet}

<div class="flex flex-col gap-5">
	<div class="flex flex-col gap-1">
		<h2 class="text-2xl font-semibold">Sponsors</h2>
		<p class="max-w-2xl text-sm text-ink/65">
			They show on the event page{linked ? ' and the venue TV' : ''}, in this order.
			{#if !linked}
				To show them on the venue TV as well, set the <strong>event app slug</strong> in Details.
			{/if}
			New sponsors are added in <a class="underline" href="/admin/sponsors">Sponsors</a>.
		</p>
	</div>

	{#if sponsors.length}
		<ul class="flex flex-col gap-4">
			{#each sponsors as s, i (s.id)}
				{@const preview = previews[s.id]}
				<li class="flex flex-col gap-4 card p-5">
					<div class="flex flex-wrap items-center gap-4">
						<div
							class="grid h-14 w-28 shrink-0 place-items-center rounded-xl border-2 border-ink p-2"
						>
							{#if s.logo}<img
									src={s.logo}
									alt=""
									class="max-h-full max-w-full object-contain"
								/>{:else}<span class="text-xs text-ink/50">No logo</span>{/if}
						</div>
						<form
							method="POST"
							action="?tab=sponsors&/setSponsor"
							use:enhance={() =>
								async ({ update }) =>
									update({ reset: false })}
							class="flex min-w-0 flex-1 flex-wrap items-end gap-2"
						>
							<input type="hidden" name="sponsorId" value={s.id} />
							<label class="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
								{s.name} gave
								<input
									class="field py-2"
									name="contribution"
									maxlength="120"
									placeholder="1st prize"
									value={s.contribution}
								/>
							</label>
							{@render placeSelect(s.place)}
							<button class="btn-line py-2 text-sm">Save</button>
						</form>
						<div class="flex items-center gap-1">
							{#each [['up', ArrowUp, i === 0], ['down', ArrowDown, i === sponsors.length - 1]] as const as [by, Icon, off] (by)}
								<form method="POST" action="?tab=sponsors&/moveSponsor" use:enhance>
									<input type="hidden" name="sponsorId" value={s.id} />
									<input type="hidden" name="by" value={by} />
									<button
										class="grid size-9 place-items-center rounded-full hover:bg-cream disabled:opacity-30"
										disabled={off}
										aria-label="Move {s.name} {by}"><Icon size={16} /></button
									>
								</form>
							{/each}
							<form
								method="POST"
								action="?tab=sponsors&/removeSponsor"
								use:enhance={({ cancel }) => {
									if (!confirm(`Remove ${s.name} from this event?`)) cancel();
								}}
							>
								<input type="hidden" name="sponsorId" value={s.id} />
								<button
									class="grid size-9 place-items-center rounded-full text-ink/55 hover:bg-cream hover:text-brand-deep"
									aria-label="Remove {s.name}"><Trash2 size={16} /></button
								>
							</form>
						</div>
					</div>

					{#if past}
						<div
							class="flex flex-wrap items-center gap-3 border-t border-dashed border-ink pt-4 text-sm"
						>
							<button
								class="font-semibold underline underline-offset-2"
								aria-expanded={open === s.id}
								onclick={() => toggleRecap(s.id)}
							>
								{open === s.id ? 'Hide the recap' : 'Recap for ' + s.name}
							</button>
							{#if recapSent?.sponsorId === s.id}
								<span class="pill" role="status">Sent to {recapSent.to}</span>
							{:else if recapError?.sponsorId === s.id}
								<span class="font-medium text-brand-deep" role="alert">{recapError.message}</span>
							{/if}
						</div>
						{#if open === s.id}
							{#if preview === 'loading'}
								<p class="text-sm text-ink/60">Putting it together…</p>
							{:else if preview === 'error'}
								<p class="text-sm text-brand-deep" role="alert">
									The recap couldn’t be made. Try again.
								</p>
							{:else if preview}
								<p class="text-sm">
									<span class="text-ink/60">Subject:</span> <strong>{preview.subject}</strong>
								</p>
								<!-- Sandboxed: no scripts, links open in a new tab. -->
								<iframe
									title="Recap for {s.name}"
									class="h-[36rem] w-full max-w-xl rounded-xl border-2 border-ink bg-white"
									sandbox="allow-popups allow-popups-to-escape-sandbox"
									srcdoc={preview.html.replace('<head>', '<head><base target="_blank">')}
								></iframe>
								<div class="flex flex-wrap items-center gap-4">
									<form
										method="POST"
										action="?tab=sponsors&/sendRecap"
										use:enhance={({ cancel }) => {
											if (!confirm(`Email this recap to ${s.contactEmail}?`)) cancel();
										}}
									>
										<input type="hidden" name="sponsorId" value={s.id} />
										<button class="btn-ink py-2 text-sm" disabled={!s.contactEmail}
											><Mail size={16} />
											{s.contactEmail ? `Send to ${s.contactEmail}` : 'No contact email'}</button
										>
									</form>
									<button class="text-sm underline" onclick={() => copyText(s.id, preview.text)}
										>{copied === s.id ? 'Copied' : 'Copy as text'}</button
									>
									{#if !s.contactEmail}<a class="text-sm underline" href="/admin/sponsors"
											>Add an email</a
										>{/if}
								</div>
							{/if}
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="card p-6 text-center text-ink/60">No sponsors on this event yet.</p>
	{/if}

	{#if addable.length}
		<form
			method="POST"
			action="?tab=sponsors&/setSponsor"
			use:enhance
			class="flex flex-wrap items-end gap-3 rounded-2xl bg-cream p-5"
		>
			<label class="flex flex-col gap-1 text-sm font-medium">
				Add a sponsor
				<select class="field py-2" name="sponsorId" required>
					<option value="">Choose…</option>
					{#each addable as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
				</select>
			</label>
			<label class="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
				What they gave
				<input
					class="field py-2"
					name="contribution"
					maxlength="120"
					placeholder="1st prize, credits for everyone, …"
				/>
			</label>
			{@render placeSelect(null)}
			<button class="btn-ink py-2 text-sm">Add</button>
		</form>
	{:else if !allSponsors.length}
		<p class="text-sm">
			<a class="underline" href="/admin/sponsors">Add your first sponsor</a> to the list, then come back
			here.
		</p>
	{/if}
	{#if error}<p class="font-medium text-brand-deep" role="alert">{error}</p>{/if}
</div>
