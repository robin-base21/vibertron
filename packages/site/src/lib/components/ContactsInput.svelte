<script lang="ts">
	import { CONTACTS_TEXT_MAX, decodeList, parseContacts } from '$lib/contacts';

	/** Paste addresses or pick a CSV; shows what was understood before anything is saved. */
	let text = $state('');
	let fileError = $state<string | null>(null);
	const parsed = $derived(parseContacts(text));
	const named = $derived(parsed.contacts.filter((c) => c.name).length);

	async function pick(e: Event & { currentTarget: HTMLInputElement }) {
		const input = e.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		fileError = null;
		try {
			if (file.size > CONTACTS_TEXT_MAX) throw new Error('That file is too big (1 MB at most).');
			text = decodeList(new Uint8Array(await file.arrayBuffer()));
		} catch (err) {
			fileError = err instanceof Error ? err.message : 'That file can’t be read.';
		}
		input.value = '';
	}
	const fix = (email: string, meant: string) => {
		const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		text = text.replace(new RegExp(escaped, 'gi'), () => meant);
	};
</script>

<div class="flex flex-col gap-3">
	<label class="flex flex-col gap-1 text-sm font-medium">
		CSV file
		<span class="text-xs font-normal text-ink/55"
			>An export from Google Forms, Excel or Luma. Only names and emails are kept.</span
		>
		<input
			class="field py-2"
			type="file"
			accept=".csv,.tsv,.txt,text/csv,text/plain"
			onchange={pick}
		/>
	</label>
	{#if fileError}<p class="text-sm font-medium text-brand-deep" role="alert">{fileError}</p>{/if}
	<label class="flex flex-col gap-1 text-sm font-medium">
		Or paste the emails
		<textarea
			class="field font-normal"
			name="people"
			rows="5"
			maxlength={CONTACTS_TEXT_MAX}
			autocapitalize="off"
			spellcheck="false"
			placeholder={'ana@example.com\nBo Kim <bo@example.com>'}
			bind:value={text}
		></textarea>
	</label>
	{#if text.trim()}
		<div class="flex flex-col gap-2 rounded-xl bg-cream px-4 py-3 text-sm" role="status">
			<p>
				<strong
					>{parsed.contacts.length} {parsed.contacts.length === 1 ? 'person' : 'people'}</strong
				>{parsed.contacts.length ? `, ${named} with a name` : ''}{parsed.repeated
					? ` · ${parsed.repeated} twice in there (counted once)`
					: ''}
			</p>
			{#if parsed.contacts.length}
				<p class="[overflow-wrap:anywhere] text-ink/65">
					{parsed.contacts
						.slice(0, 3)
						.map((c) => (c.name ? `${c.name} (${c.email})` : c.email))
						.join(', ')}{parsed.contacts.length > 3 ? ', …' : ''}
				</p>
			{/if}
			{#if parsed.invalid.length}
				<p class="[overflow-wrap:anywhere]">
					<strong>{parsed.invalid.length} left out, not a valid email:</strong>
					{parsed.invalid.slice(0, 5).join(', ')}{parsed.invalid.length > 5 ? ', …' : ''}
				</p>
			{/if}
			{#each parsed.typos as t (t.email)}
				<p class="flex flex-wrap items-center gap-x-2 [overflow-wrap:anywhere]">
					{t.email} looks like a typo.
					<button type="button" class="font-medium underline" onclick={() => fix(t.email, t.meant)}
						>Change to {t.meant}</button
					>
				</p>
			{/each}
		</div>
	{/if}
</div>
