<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import ContactsInput from '$lib/components/ContactsInput.svelte';
	import { REASON_MAX } from '$lib/contacts';

	let { data, form } = $props();

	let filter = $state('');
	let adding = $state(false);
	const shown = $derived(
		data.people.filter((p) =>
			`${p.name ?? ''} ${p.email}`.toLowerCase().includes(filter.trim().toLowerCase())
		)
	);
	/** What the last upload did; right after creating the list it comes with the address. */
	const upload = $derived.by(() => {
		if (form?.added) return form.added;
		const q = page.url.searchParams;
		return q.has('added')
			? { added: Number(q.get('added')), already: 0, unsubscribed: Number(q.get('unsubscribed')) }
			: null;
	});
	const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
</script>

<svelte:head><title>{data.list.name} · Contacts · Admin</title></svelte:head>

<section class="shell flex flex-col gap-6 pt-10">
	<div class="flex flex-col items-start gap-3">
		<a href="/admin/contacts" class="text-sm font-medium underline underline-offset-4"
			>← All lists</a
		>
		<div class="flex w-full flex-wrap items-end justify-between gap-3">
			<h1 class="text-4xl font-semibold tracking-tight [overflow-wrap:anywhere]">
				{data.list.name}
			</h1>
			<button
				class="btn-line py-2 text-sm"
				aria-expanded={adding}
				onclick={() => (adding = !adding)}>{adding ? 'Close' : 'Add people'}</button
			>
		</div>
		<p class="text-sm text-ink/65">
			{people(data.people.length)}. Invite them from an event’s Email tab.
		</p>
		{#if upload}
			<p class="text-sm font-medium" role="status">
				Added {people(upload.added)}{upload.already
					? `; ${upload.already} ${upload.already === 1 ? 'was' : 'were'} already on it`
					: ''}{upload.unsubscribed
					? `; ${upload.unsubscribed} left out because they unsubscribed`
					: ''}.
			</p>
		{/if}
	</div>

	{#if adding}
		<form
			method="POST"
			action="?/add"
			class="flex flex-col gap-4 card p-6"
			use:enhance={() =>
				async ({ result, update }) => {
					await update({ reset: false });
					if (result.type === 'success') adding = false;
				}}
		>
			<ContactsInput />
			<label class="flex items-start gap-2 text-sm">
				<input type="checkbox" name="agreed" required class="mt-0.5 size-4 accent-ink" />
				Everyone I’m adding agreed to get emails about events.
			</label>
			{#if form?.addError}<p class="font-medium text-brand-deep" role="alert">
					{form.addError}
				</p>{/if}
			<button class="btn-ink self-start py-2 text-sm">Add them</button>
		</form>
	{/if}

	{#if data.results.length}
		<div class="flex flex-col gap-2 card p-5 text-sm">
			<h2 class="text-lg font-semibold">Invites</h2>
			{#each data.results as r (r.id)}
				<p>
					<a class="underline" href="/admin/events/{r.id}?tab=email">{r.name}</a>: {r.invited} invited,
					<strong>{r.signedUp} signed up</strong>
				</p>
			{/each}
		</div>
	{/if}

	{#if data.people.length > 8}
		<label class="flex max-w-sm flex-col gap-1.5 text-sm font-medium">
			Search
			<input class="field" type="search" bind:value={filter} placeholder="Name or email" />
		</label>
	{/if}
	<div class="overflow-x-auto card">
		<table class="w-full text-left text-sm">
			<thead class="border-b-2 border-ink bg-cream">
				<tr>
					<th class="px-4 py-3">Email</th>
					<th class="px-4 py-3">Name</th>
					<th class="px-4 py-3"><span class="sr-only">Remove</span></th>
				</tr>
			</thead>
			<tbody>
				{#each shown as p (p.email)}
					<tr class="border-b border-dashed border-ink last:border-0">
						<td class={['px-4 py-3', p.unsubscribed && 'text-ink/50']}
							>{p.email}{#if p.unsubscribed}<span class="ml-2 tag">Unsubscribed</span>{/if}</td
						>
						<td class="px-4 py-3">{p.name ?? ''}</td>
						<td class="px-4 py-3 text-right">
							<form
								method="POST"
								action="?/remove"
								use:enhance={({ cancel }) => {
									if (!confirm(`Remove ${p.email} from this list?`)) cancel();
								}}
							>
								<input type="hidden" name="email" value={p.email} />
								<button
									class="text-xs text-ink/55 underline hover:text-brand-deep"
									aria-label="Remove {p.email}">Remove</button
								>
							</form>
						</td>
					</tr>
				{:else}
					<tr
						><td colspan="3" class="px-4 py-8 text-center text-ink/60"
							>{filter ? 'No match.' : 'Nobody on this list.'}</td
						></tr
					>
				{/each}
			</tbody>
		</table>
	</div>

	<form
		method="POST"
		action="?/save"
		class="flex flex-col gap-4 card p-6"
		use:enhance={() =>
			({ update }) =>
				update({ reset: false })}
	>
		<h2 class="text-lg font-semibold">List settings</h2>
		<label class="flex flex-col gap-1 text-sm font-medium">
			Name
			<input class="field" name="name" required maxlength="80" value={data.list.name} />
		</label>
		<label class="flex flex-col gap-1 text-sm font-medium">
			Why they get the invite
			<span class="text-xs font-normal text-ink/55"
				>Finishes the sentence “You get this because …” at the bottom of each email.</span
			>
			<input class="field" name="reason" required maxlength={REASON_MAX} value={data.list.reason} />
		</label>
		{#if form?.saveError}<p class="font-medium text-brand-deep" role="alert">
				{form.saveError}
			</p>{/if}
		<div class="flex items-center gap-3">
			<button class="btn-ink py-2 text-sm">Save</button>
			{#if form?.saved}<span class="text-sm font-medium" role="status">Saved.</span>{/if}
		</div>
	</form>
	<form
		method="POST"
		action="?/delete"
		use:enhance={({ cancel }) => {
			if (!confirm(`Delete “${data.list.name}” and the ${people(data.people.length)} on it?`))
				cancel();
		}}
	>
		<button class="text-sm text-ink/55 underline hover:text-brand-deep">Delete this list</button>
	</form>
</section>
