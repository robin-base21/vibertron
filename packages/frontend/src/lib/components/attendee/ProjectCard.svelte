<script lang="ts">
	import { DECK_MAX_BYTES, deckOpen } from 'common';
	import { untrack } from 'svelte';
	import { FileText, Trash2, Upload } from '@lucide/svelte';
	import SubmissionLinks from '$lib/components/SubmissionLinks.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';
	import { errorMessage } from '$lib/stores/toast.svelte';

	interface Props {
		state: AttendeeState;
		/** Called with a name this person typed, before saving it. */
		own?: (name: string) => void;
	}

	let { state: s, own }: Props = $props();

	const SHARE_QUESTION = 'May we share your project on our website after the event?';

	const project = $derived(s.project);
	/** Name, pitch and link lock when voting starts; the share choice and PDF stay open longer. */
	const locked = $derived(s.phase !== 'none');
	const slidesOpen = $derived(deckOpen(s.phase));

	// Step 1 (no project yet) and Edit: name and share choice.
	let editing = $state(false);
	let name = $state('');
	/** A required, active choice (no default), as privacy law expects. */
	let showcase = $state<boolean | null>(null);
	let saving = $state(false);
	let error = $state<string | null>(null);

	// Step 2: the optional details, saved on their own.
	/** Filled from the saved project when it first appears (by id), so typing isn't overwritten. */
	const projectId = $derived(project?.id);
	let link = $derived.by(() => {
		void projectId;
		return untrack(() => project?.link ?? '');
	});
	let tagline = $derived.by(() => {
		void projectId;
		return untrack(() => project?.tagline ?? '');
	});
	let savingDetails = $state(false);
	let detailsError = $state<string | null>(null);
	let detailsSaved = $state(false);

	let fileInput: HTMLInputElement | undefined = $state();
	let uploading = $state(false);
	let deckError = $state<string | null>(null);

	const detailsChanged = $derived(
		!!project &&
			(link.trim() !== (project.link ?? '') || tagline.trim() !== (project.tagline ?? ''))
	);

	function edit() {
		name = project?.name ?? '';
		showcase = project?.showcase ?? null;
		error = null;
		editing = true;
	}

	async function saveBasics(e: SubmitEvent) {
		e.preventDefault();
		if (showcase === null) {
			error = 'Choose whether we may share your project';
			return;
		}
		saving = true;
		error = null;
		try {
			if (locked) {
				// Only the share choice can still change.
				await s.setShowcase(showcase);
			} else {
				own?.(name);
				await s.saveProject(name, project?.tagline ?? '', project?.link ?? '', showcase);
			}
			editing = false;
		} catch (err) {
			error = errorMessage(err);
		} finally {
			saving = false;
		}
	}

	async function saveDetails(e: SubmitEvent) {
		e.preventDefault();
		if (!project) return;
		savingDetails = true;
		detailsError = null;
		detailsSaved = false;
		try {
			await s.saveProject(project.name, tagline, link);
			// Show what the server kept (it may tidy the link).
			link = s.project?.link ?? '';
			tagline = s.project?.tagline ?? '';
			detailsSaved = true;
		} catch (err) {
			detailsError = errorMessage(err);
		} finally {
			savingDetails = false;
		}
	}

	async function upload() {
		const file = fileInput?.files?.[0];
		if (fileInput) fileInput.value = '';
		if (!file) return;
		deckError = null;
		if (file.size > DECK_MAX_BYTES) {
			deckError = 'The PDF must be at most 20 MB';
			return;
		}
		uploading = true;
		try {
			await s.uploadDeck(file);
		} catch (err) {
			deckError = errorMessage(err);
		} finally {
			uploading = false;
		}
	}

	async function remove() {
		if (!confirm('Remove your presentation?')) return;
		uploading = true;
		deckError = null;
		try {
			await s.removeDeck();
		} catch (err) {
			deckError = errorMessage(err);
		} finally {
			uploading = false;
		}
	}
</script>

{#snippet shareRadios()}
	<fieldset class="flex flex-col gap-1.5">
		<legend class="mb-1 text-lg">{SHARE_QUESTION}</legend>
		<label class="flex items-center gap-2 text-lg">
			<input
				type="radio"
				class="radio"
				name="showcase"
				checked={showcase === true}
				onchange={() => (showcase = true)}
			/>
			Yes
		</label>
		<label class="flex items-center gap-2 text-lg">
			<input
				type="radio"
				class="radio"
				name="showcase"
				checked={showcase === false}
				onchange={() => (showcase = false)}
			/>
			No
		</label>
	</fieldset>
{/snippet}

<section class="flex flex-col gap-3" aria-label="Your project">
	<div class="flex items-baseline justify-between">
		<span class="bp-label text-base opacity-80">Your project</span>
		{#if locked}<span class="bp-label text-sm opacity-80">Locked for voting</span>{/if}
	</div>

	{#if !project && !locked}
		<!-- Step 1: just a name and the share choice. -->
		<form class="flex flex-col gap-4 border border-bp-line/60 p-4" onsubmit={saveBasics}>
			<p class="text-base opacity-90">Name what you’re building so it can be voted on.</p>
			<input
				class="input w-full bp-label input-lg"
				placeholder="Project name"
				maxlength="40"
				required
				aria-label="Project name"
				bind:value={name}
			/>
			{@render shareRadios()}
			{#if error}<p class="text-base text-error" role="alert">{error}</p>{/if}
			<button
				class="btn self-end bp-label btn-primary"
				disabled={saving || !name.trim() || showcase === null}
			>
				{saving ? 'Saving…' : 'Save project'}
			</button>
		</form>
	{:else if project && editing}
		<form class="flex flex-col gap-4 border border-bp-line/60 p-4" onsubmit={saveBasics}>
			{#if !locked}
				<input
					class="input w-full bp-label input-lg"
					placeholder="Project name"
					maxlength="40"
					required
					aria-label="Project name"
					bind:value={name}
				/>
			{/if}
			{#if project.showcase === null}
				{@render shareRadios()}
			{:else}
				<label class="flex items-center justify-between gap-4 text-lg">
					<span>{SHARE_QUESTION}</span>
					<input
						type="checkbox"
						class="toggle toggle-lg checked:border-accent checked:bg-accent checked:[--input-color:var(--color-accent-content)]"
						checked={showcase === true}
						onchange={(e) => (showcase = e.currentTarget.checked)}
					/>
				</label>
			{/if}
			{#if error}<p class="text-base text-error" role="alert">{error}</p>{/if}
			<div class="flex justify-end gap-2">
				<button type="button" class="btn btn-ghost bp-label" onclick={() => (editing = false)}>
					Cancel
				</button>
				<button
					class="btn bp-label btn-primary"
					disabled={saving || (!locked && !name.trim()) || showcase === null}
				>
					{saving ? 'Saving…' : 'Save'}
				</button>
			</div>
		</form>
	{:else if project}
		<div class="flex items-start justify-between gap-3 border border-bp-line/60 px-4 py-3">
			<div class="flex min-w-0 flex-col gap-1">
				<span class="bp-label text-2xl font-semibold break-words">{project.name}</span>
				<span class="text-base opacity-80">
					{project.showcase === true
						? 'Shared on our website after the event'
						: project.showcase === false
							? 'Not shared on our website'
							: 'Website: not chosen yet (private until you choose)'}
				</span>
				{#if locked && project.tagline}<span class="text-lg opacity-90">{project.tagline}</span
					>{/if}
				<SubmissionLinks {project} />
			</div>
			<button class="btn btn-ghost bp-label btn-sm" onclick={edit}>Edit</button>
		</div>
	{:else}
		<div class="border border-dashed border-bp-line/40 px-4 py-3 text-base opacity-80">
			You didn’t name a project, but you can still vote.
		</div>
	{/if}

	{#if project && !locked}
		<!-- Step 2: optional details. The link matters most, so it leads. -->
		<form class="flex flex-col gap-3 border border-bp-line/60 p-4" onsubmit={saveDetails}>
			<label class="flex flex-col gap-1">
				<span class="bp-label text-lg">Website link</span>
				<span class="text-base opacity-80">Where people can try or see your project.</span>
				<input
					class="input w-full font-mono text-base input-lg"
					type="url"
					inputmode="url"
					placeholder="https://…"
					maxlength="300"
					aria-label="Project link"
					bind:value={link}
					oninput={() => (detailsSaved = false)}
				/>
			</label>
			<input
				class="input w-full"
				placeholder="One-line pitch (optional)"
				maxlength="120"
				aria-label="Tagline"
				bind:value={tagline}
				oninput={() => (detailsSaved = false)}
			/>
			{#if detailsError}<p class="text-base text-error" role="alert">{detailsError}</p>{/if}
			<div class="flex items-center justify-end gap-3">
				{#if detailsSaved && !detailsChanged}
					<span class="text-base opacity-80" role="status">Saved</span>
				{/if}
				<button class="btn bp-label btn-primary" disabled={savingDetails || !detailsChanged}>
					{savingDetails ? 'Saving…' : 'Save details'}
				</button>
			</div>
		</form>
	{/if}

	{#if project && slidesOpen}
		<div class="flex flex-col gap-2 border border-dashed border-bp-line/40 px-4 py-3">
			<div class="flex items-center justify-between gap-2">
				<span class="flex items-center gap-2 text-lg">
					<FileText size={16} class="opacity-60" />
					{project.deckSize ? 'Presentation uploaded' : 'Presentation PDF (optional)'}
				</span>
				<span class="flex gap-1">
					<button
						type="button"
						class="btn btn-outline bp-label btn-sm"
						disabled={uploading}
						onclick={() => fileInput?.click()}
					>
						<Upload size={12} />
						{uploading ? 'Uploading…' : project.deckSize ? 'Replace' : 'Upload'}
					</button>
					{#if project.deckSize}
						<button
							type="button"
							class="btn btn-ghost btn-sm"
							aria-label="Remove presentation"
							disabled={uploading}
							onclick={remove}
						>
							<Trash2 size={12} />
						</button>
					{/if}
				</span>
			</div>
			<input
				bind:this={fileInput}
				type="file"
				accept="application/pdf,.pdf"
				class="hidden"
				onchange={upload}
			/>
			{#if deckError}<p class="text-base text-error" role="alert">{deckError}</p>{/if}
			<p class="text-base opacity-80">
				{s.phase === 'none'
					? 'Name, link and pitch lock when voting starts. Slides stay open until pitch voting.'
					: 'You can still update your slides until pitch voting opens.'}
			</p>
		</div>
	{/if}
</section>
