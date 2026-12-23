<script lang="ts">
	import { enhance } from '$app/forms';
	import { Eye, Send } from '@lucide/svelte';
	import {
		SURVEY_AUDIENCES,
		SURVEY_AUDIENCE_LABEL,
		SURVEY_TEXT_MAX,
		type SurveyAudience
	} from '$lib/survey';

	interface Props {
		eventId: string;
		/** The saved link and words (or the standard text). */
		url: string;
		text: string;
		/** Who each audience would reach now (those who didn't get it yet). */
		left: Record<SurveyAudience, number>;
		/** Signups who already got it. */
		sent: number;
		/** Where a test copy goes by default. */
		testTo: string;
	}

	let { eventId, url: savedUrl, text: savedText, left, sent, testTo }: Props = $props();

	// Start from what was saved; the form keeps what's typed after that.
	// svelte-ignore state_referenced_locally
	let url = $state(savedUrl);
	// svelte-ignore state_referenced_locally
	let text = $state(savedText);
	let audience = $state<SurveyAudience>('checkedin');
	let busy = $state<'send' | 'test' | null>(null);
	let notice = $state<{ text: string; failed: boolean } | null>(null);

	const count = $derived(left[audience]);
	const preview = $derived(`/admin/events/${eventId}/survey?${new URLSearchParams({ url, text })}`);
	const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
</script>

<h2 class="pt-6 text-2xl font-semibold">Send the survey</h2>
<form
	method="POST"
	action="?/survey"
	class="flex flex-col gap-5 card p-5"
	use:enhance={({ submitter, cancel }) => {
		const test = submitter?.getAttribute('value') === 'test';
		if (!test && !confirm(`Email the survey to ${people(count)}? Nobody gets it twice.`))
			return cancel();
		busy = test ? 'test' : 'send';
		notice = null;
		return async ({ result, update }) => {
			await update({ reset: false });
			busy = null;
			const said = 'data' in result ? result.data : undefined;
			if (result.type !== 'success')
				notice = {
					text: String(said?.surveyError ?? 'That didn’t work. Try again.'),
					failed: true
				};
			else if (said?.surveyTested)
				notice = { text: `Test sent to ${said.surveyTested}.`, failed: false };
			else {
				const r = said?.surveySent as { sent: number; failed: number };
				notice = {
					text: `Sent to ${people(r.sent)}.${r.failed ? ` ${r.failed} failed (see Emails); send again to retry those.` : ''}`,
					failed: r.failed > 0
				};
			}
		};
	}}
>
	<label class="flex flex-col gap-1 text-sm font-medium">
		Survey link
		<span class="text-xs font-normal text-ink/55"
			>The published link of the Lovable survey, the one people open.</span
		>
		<input
			class="field font-normal"
			type="url"
			name="url"
			required
			placeholder="https://your-survey.lovable.app"
			bind:value={url}
		/>
	</label>
	<label class="flex flex-col gap-1 text-sm font-medium">
		Your text
		<span class="text-xs font-normal text-ink/55"
			>Starts with “How was it, &lt;name&gt;?”. The survey button comes below it.</span
		>
		<textarea
			class="field font-normal"
			name="text"
			rows="3"
			required
			maxlength={SURVEY_TEXT_MAX}
			bind:value={text}
		></textarea>
	</label>
	<fieldset class="flex flex-col gap-2">
		<legend class="mb-2 text-sm font-medium">Who</legend>
		{#each SURVEY_AUDIENCES as a (a)}
			<label class="flex items-center gap-2 text-sm">
				<input
					type="radio"
					name="audience"
					value={a}
					class="size-4 accent-ink"
					bind:group={audience}
				/>
				<span>{SURVEY_AUDIENCE_LABEL[a]} <span class="text-ink/60">· {people(left[a])}</span></span>
			</label>
		{/each}
	</fieldset>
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
	<div
		class="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-ink pt-4"
	>
		<p class="text-sm">
			<strong>{people(count)} will get it.</strong>
			{#if sent}<span class="text-ink/65">{people(sent)} already got it and are left out.</span
				>{/if}
		</p>
		<button
			class="btn-ink gap-1.5 py-2 text-sm"
			name="intent"
			value="send"
			disabled={!count || busy !== null}
			><Send size={14} />
			{busy === 'send' ? 'Sending…' : count ? `Send to ${people(count)}` : 'Send'}</button
		>
	</div>
</form>
{#if notice}
	<p
		class={['text-sm font-medium', notice.failed && 'text-brand-deep']}
		role={notice.failed ? 'alert' : 'status'}
	>
		{notice.text}
	</p>
{/if}
