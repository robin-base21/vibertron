<script lang="ts">
	import { enhance } from '$app/forms';
	import { ExternalLink } from '@lucide/svelte';
	import ColorField from '$lib/components/ColorField.svelte';
	import SocialsField from '$lib/components/SocialsField.svelte';
	import { DETAILS_MAX_CHARS } from '$lib/socials';

	let { data, form } = $props();

	type Sponsor = (typeof data.sponsors)[number];
	/** The sponsor being edited; 'new' for the add form. */
	let editing = $state<string | null>(null);
	let busy = $state(false);
	const errorFor = (id: string | null) =>
		form?.error && (form.id ?? null) === id ? form.error : null;

	const submit = () => {
		busy = true;
		return async ({
			result,
			update
		}: {
			result: { type: string };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: result.type === 'success' });
			busy = false;
			if (result.type === 'success') editing = null;
		};
	};
</script>

<svelte:head><title>Sponsors · Admin</title></svelte:head>

{#snippet fields(s: Sponsor | null)}
	{@const err = errorFor(s?.id ?? null)}
	<form
		method="POST"
		action="?/save"
		enctype="multipart/form-data"
		class="flex flex-col gap-3"
		use:enhance={submit}
	>
		{#if s}<input type="hidden" name="id" value={s.id} />{/if}
		<div class="grid gap-3 sm:grid-cols-2">
			<label class="flex flex-col gap-1 text-sm font-medium">
				Name
				<input class="field" name="name" required maxlength="80" value={s?.name ?? ''} />
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium">
				Website <span class="text-xs font-normal text-ink/55">Optional</span>
				<input
					class="field"
					name="url"
					inputmode="url"
					placeholder="example.com"
					value={s?.url ?? ''}
				/>
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
				About <span class="text-xs font-normal text-ink/55"
					>Optional. One line on the sponsors page, e.g. “Coworking space in Busan, our venue”.</span
				>
				<input class="field" name="about" maxlength="140" value={s?.about ?? ''} />
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
				More about them
				<span class="text-xs font-normal text-ink/55"
					>Optional. A few paragraphs for their own page, and for search engines: what they do,
					where they are, who they’re for. Leave an empty line between paragraphs.</span
				>
				<textarea
					class="field"
					name="details"
					rows="6"
					maxlength={DETAILS_MAX_CHARS}
					defaultValue={s?.details ?? ''}
				></textarea>
			</label>
			<SocialsField value={s?.socials ?? []} />
			<ColorField value={s?.color ?? null} />
			<label class="flex flex-col gap-1 text-sm font-medium">
				Contact email
				<span class="text-xs font-normal text-ink/55"
					>Gets the recap after an event; never shown.</span
				>
				<input class="field" type="email" name="contactEmail" value={s?.contactEmail ?? ''} />
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium">
				{s?.logo ? 'Replace logo' : 'Logo'}
				<span class="text-xs font-normal text-ink/55"
					>PNG or SVG with a see-through background works best (the venue TV shows those in white).</span
				>
				<input
					class="field py-2"
					type="file"
					name="logo"
					accept="image/png,image/svg+xml,image/jpeg,image/webp"
				/>
			</label>
		</div>
		{#if err}<p class="font-medium text-brand-deep" role="alert">{err}</p>{/if}
		<div class="flex items-center gap-3">
			<button class="btn-ink py-2 text-sm" disabled={busy}>{s ? 'Save' : 'Add sponsor'}</button>
			<button type="button" class="text-sm underline" onclick={() => (editing = null)}
				>Cancel</button
			>
		</div>
	</form>
{/snippet}

<section class="shell flex flex-col gap-6 pt-10">
	<div class="flex flex-col items-start gap-3">
		<span class="sticker">Admin</span>
		<div class="flex w-full flex-wrap items-end justify-between gap-3">
			<h1 class="text-4xl font-semibold tracking-tight">Sponsors</h1>
			{#if editing !== 'new'}
				<button class="btn-ink py-2 text-sm" onclick={() => (editing = 'new')}>Add a sponsor</button
				>
			{/if}
		</div>
		<p class="max-w-2xl text-sm text-ink/65">
			Everyone here is listed on the <a class="underline" href="/sponsors">sponsors page</a> and has a
			page of their own. Add them to an event in its Sponsors tab, with what they gave; they then show
			on the event page and the venue TV, and you can send them a recap afterwards.
		</p>
	</div>

	{#if editing === 'new'}
		<div class="card p-6">{@render fields(null)}</div>
	{/if}

	<ul class="flex flex-col gap-4">
		{#each data.sponsors as s (s.id)}
			<li class="card p-5">
				{#if editing === s.id}
					{@render fields(s)}
				{:else}
					<div class="flex flex-wrap items-center gap-5">
						<div
							class="grid h-16 w-32 shrink-0 place-items-center rounded-xl border-2 border-ink p-2"
						>
							{#if s.logo}
								<img src={s.logo} alt="" class="max-h-full max-w-full object-contain" />
							{:else}
								<span class="text-xs text-ink/50">No logo</span>
							{/if}
						</div>
						<div class="flex min-w-0 flex-1 flex-col gap-1">
							<p class="flex items-center gap-2">
								<strong class="text-lg">{s.name}</strong>
								{#if s.url}<a
										href={s.url}
										target="_blank"
										rel="noopener"
										class="text-ink/55 hover:text-ink"
										aria-label="Website"><ExternalLink size={14} /></a
									>{/if}
							</p>
							{#if s.about}<p class="text-sm text-ink/80">{s.about}</p>{/if}
							<p class="text-sm break-all text-ink/65">{s.contactEmail ?? 'No contact email'}</p>
							<p class="text-sm text-ink/65">
								{#if s.events.length}
									{#each s.events as e, i (e.id)}{i ? ', ' : ''}<a
											class="underline"
											href="/admin/events/{e.id}?tab=sponsors">{e.name}</a
										>{/each}
								{:else}Not on an event yet{/if}
							</p>
						</div>
						<div class="flex items-center gap-4 text-sm">
							<a class="underline" href="/sponsors/{s.slug}">Page</a>
							<button class="underline" onclick={() => (editing = s.id)}>Edit</button>
							<form
								method="POST"
								action="?/delete"
								use:enhance={({ cancel }) => {
									if (!confirm(`Delete ${s.name}? They’re also removed from their events.`))
										cancel();
								}}
							>
								<input type="hidden" name="id" value={s.id} />
								<button class="text-ink/55 underline hover:text-brand-deep">Delete</button>
							</form>
						</div>
					</div>
				{/if}
			</li>
		{:else}
			<li class="card p-8 text-center text-ink/60">No sponsors yet.</li>
		{/each}
	</ul>
</section>
