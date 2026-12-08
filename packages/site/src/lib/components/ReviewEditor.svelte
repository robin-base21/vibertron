<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	import { Eye, ImagePlus, Pencil, Sparkles, Trash2 } from '@lucide/svelte';
	import { formatDate, formatTime } from '$lib/format';
	import { renderReview, reviewImageIds, reviewImageUrl } from '$lib/markdown';

	interface Props {
		event: { id: string; slug: string; published: boolean };
		review: { body: string; publishedAt: Date | null; updatedAt: Date | null };
		images: string[];
		ai: boolean;
		/** Message of the last save (Saved / Published / Unpublished). */
		saved: string | null;
		serverError: string | null;
	}
	let { event, review, images, ai, saved, serverError }: Props = $props();

	// svelte-ignore state_referenced_locally
	let body = $state(review.body);
	let mode = $state<'write' | 'preview'>('write');
	let notes = $state('');
	let drafting = $state(false);
	let saving = $state(false);
	let uploading = $state(0);
	let error = $state<string | null>(null);
	let textarea = $state<HTMLTextAreaElement>();
	let fileInput = $state<HTMLInputElement>();

	const dirty = $derived(body !== review.body);
	const used = $derived(new Set(reviewImageIds(body, event.id)));
	const preview = $derived(mode === 'preview' ? renderReview(body, event.id) : '');
	const stamp = (d: Date) => `${formatDate(d)} ${formatTime(d)}`;
	const shownError = $derived(error ?? serverError);

	/** Puts a picture line where the cursor is, as a paragraph of its own. */
	/**
	 * Puts a picture line where the cursor is. `caption`: leave the cursor between its brackets to
	 * type one; otherwise after the line (so the next picture of a batch doesn't land in the caption).
	 */
	async function insertImage(id: string, caption = true) {
		const el = textarea;
		const from = el && mode === 'write' ? el.selectionStart : body.length;
		const to = el && mode === 'write' ? el.selectionEnd : body.length;
		const before = body.slice(0, from);
		const gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
		const line = `${gap}![](${reviewImageUrl(event.id, id)})\n\n`;
		body = before + line + body.slice(to);
		mode = 'write';
		await tick();
		if (textarea) {
			const at = before.length + gap.length + (caption ? 2 : line.length - gap.length);
			textarea.focus();
			textarea.setSelectionRange(at, at);
		}
	}

	async function upload(files: File[]) {
		const pictures = files.filter((f) => f.type.startsWith('image/'));
		if (!pictures.length) return;
		error = null;
		uploading += pictures.length;
		for (const [i, file] of pictures.entries()) {
			try {
				const form = new FormData();
				form.append('image', file);
				const res = await fetch(`/admin/events/${event.id}/review-image`, {
					method: 'POST',
					body: form
				});
				const data = await res.json().catch(() => ({}));
				if (!res.ok) throw new Error(data.message ?? 'Upload failed');
				await insertImage(data.id, i === pictures.length - 1);
			} catch (err) {
				error = `${file.name}: ${err instanceof Error ? err.message : 'upload failed'}`;
			} finally {
				uploading--;
			}
		}
		await invalidateAll();
	}

	function onpaste(e: ClipboardEvent) {
		const files = [...(e.clipboardData?.files ?? [])];
		if (files.some((f) => f.type.startsWith('image/'))) {
			e.preventDefault();
			upload(files);
		}
	}
	function ondrop(e: DragEvent) {
		const files = [...(e.dataTransfer?.files ?? [])];
		if (files.length) {
			e.preventDefault();
			upload(files);
		}
	}
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-2xl font-semibold">Review</h2>
		<p class="text-sm text-ink/65">
			{#if review.publishedAt}
				Live on the event page{#if event.published}
					· <a class="underline decoration-brand" href="/events/{event.slug}#review">view</a>{/if}
			{:else if review.updatedAt}
				Draft, saved {stamp(review.updatedAt)}: not on the site yet
			{:else}
				Not written yet
			{/if}
		</p>
	</div>

	{#if ai}
		<form
			method="POST"
			action="?tab=review&/draftReview"
			class="flex flex-col gap-3 card p-5"
			use:enhance={() => {
				drafting = true;
				error = null;
				return async ({ result }) => {
					drafting = false;
					if (result.type === 'success' && typeof result.data?.reviewDraft === 'string')
						body = result.data.reviewDraft;
					else if (result.type === 'failure')
						error = String(result.data?.reviewError ?? 'The AI draft failed');
					else if (result.type === 'error') error = 'The AI draft failed';
				};
			}}
		>
			<label class="flex flex-col gap-1.5 text-sm font-medium">
				Notes for the AI
				<textarea
					name="notes"
					rows="3"
					bind:value={notes}
					class="field font-normal"
					placeholder="What stood out: the mood, a surprise, who helped, what's next. The event details and projects are added for you."
				></textarea>
			</label>
			<input type="hidden" name="body" value={body} />
			<div class="flex flex-wrap items-center gap-3">
				<button
					class="btn-line py-2"
					disabled={drafting}
					onclick={(e) => {
						if (body.trim() && !confirm('Rewrite the current text with AI? Your pictures stay.'))
							e.preventDefault();
					}}
				>
					<Sparkles size={16} />{drafting
						? 'Writing…'
						: body.trim()
							? 'Rewrite with AI'
							: 'Draft with AI'}
				</button>
				<span class="text-xs text-ink/55"
					>It only uses what it’s given; check names and facts before publishing.</span
				>
			</div>
		</form>
	{/if}

	<form
		method="POST"
		action="?tab=review&/saveReview"
		class="flex flex-col gap-3 card p-5"
		use:enhance={() => {
			saving = true;
			error = null;
			return async ({ update }) => {
				await update({ reset: false });
				saving = false;
			};
		}}
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex rounded-full border-2 border-ink p-0.5 text-sm font-semibold">
				{#each [['write', 'Write', Pencil], ['preview', 'Preview', Eye]] as const as [m, label, Icon] (m)}
					<button
						type="button"
						onclick={() => (mode = m)}
						aria-pressed={mode === m}
						class={[
							'flex items-center gap-1.5 rounded-full px-3 py-1',
							mode === m ? 'bg-ink text-white' : 'text-ink/65'
						]}><Icon size={14} />{label}</button
					>
				{/each}
			</div>
			<button
				type="button"
				class="btn-line py-1.5 text-sm"
				onclick={() => fileInput?.click()}
				disabled={uploading > 0}
			>
				<ImagePlus size={16} />{uploading ? `Uploading ${uploading}…` : 'Add pictures'}
			</button>
			<input
				bind:this={fileInput}
				type="file"
				accept="image/jpeg,image/png,image/webp,image/gif,image/heic"
				multiple
				class="hidden"
				onchange={(e) => {
					upload([...(e.currentTarget.files ?? [])]);
					e.currentTarget.value = '';
				}}
			/>
		</div>

		<textarea
			bind:this={textarea}
			name="body"
			bind:value={body}
			rows="18"
			{onpaste}
			{ondrop}
			ondragover={(e) => e.preventDefault()}
			class={['field font-mono text-sm leading-relaxed', mode !== 'write' && 'hidden']}
			placeholder={'How did it go? Markdown works: **bold**, [links](https://…), ## headings, - lists.\n\nPaste or drop pictures right here.'}
		></textarea>
		{#if mode === 'preview'}
			<div class="min-h-40 rounded-xl border-2 border-dashed border-ink/30 px-5 py-4">
				{#if body.trim()}
					<!-- Rendered by renderReview: raw HTML escaped, links and images restricted. -->
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					<div class="review">{@html preview}</div>
				{:else}
					<p class="text-ink/50">Nothing to preview yet.</p>
				{/if}
			</div>
		{/if}
		<p class="text-xs text-ink/55">
			Pictures: paste, drop or add them. The text inside <code>![…]</code> becomes the caption. Location
			and camera details are removed from uploads.
		</p>

		{#if shownError}<p class="rounded-xl bg-blush px-4 py-2 text-sm" role="alert">
				{shownError}
			</p>{/if}

		<div class="flex flex-wrap items-center gap-3">
			{#if review.publishedAt}
				<button class="btn-ink" name="intent" value="save" disabled={saving || !dirty}
					>Save changes</button
				>
				<button class="btn-line" name="intent" value="unpublish" disabled={saving}>Unpublish</button
				>
			{:else}
				<button class="btn-brand" name="intent" value="publish" disabled={saving || !body.trim()}
					>Publish</button
				>
				<button class="btn-line" name="intent" value="save" disabled={saving || !dirty}
					>Save draft</button
				>
			{/if}
			{#if dirty}<span class="text-sm text-ink/60">Unsaved changes</span>
			{:else if saved}<span class="pill">{saved}</span>{/if}
			{#if !event.published}<span class="text-sm text-ink/60"
					>The event itself is a draft, so nobody sees the review yet.</span
				>{/if}
		</div>
	</form>

	{#if images.length}
		<div class="flex flex-col gap-2">
			<h3 class="text-sm font-semibold">Uploaded pictures</h3>
			<ul class="flex gap-3 overflow-x-auto pb-2">
				{#each images as id (id)}
					<li
						class="flex w-36 shrink-0 flex-col overflow-hidden rounded-xl border-2 border-ink bg-white text-xs"
					>
						<img
							src={reviewImageUrl(event.id, id)}
							alt=""
							loading="lazy"
							class="h-24 w-full bg-cream object-cover"
						/>
						<div class="flex items-center justify-between gap-1 border-t-2 border-ink px-2 py-1">
							{#if used.has(id)}
								<span class="text-ink/60">In the text</span>
							{:else}
								<button
									type="button"
									class="font-semibold underline"
									onclick={() => insertImage(id)}>Insert</button
								>
							{/if}
							<form
								method="POST"
								action="?tab=review&/deleteReviewImage"
								use:enhance={({ cancel }) => {
									if (
										!confirm(
											used.has(id)
												? 'This picture is in the text. Delete it anyway? Remove its line from the text too.'
												: 'Delete this picture?'
										)
									)
										cancel();
									return async ({ update }) => update({ reset: false });
								}}
							>
								<input type="hidden" name="id" value={id} />
								<button class="p-1 text-ink/60 hover:text-brand-deep" aria-label="Delete picture"
									><Trash2 size={14} /></button
								>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
