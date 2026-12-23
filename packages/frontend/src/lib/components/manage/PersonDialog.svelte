<script lang="ts">
	import type { EventDTO, ParticipantDTO, ProjectDTO } from 'common';
	import { events as eventsApi } from '$lib/api';
	import DeviceCode from './DeviceCode.svelte';
	import { errorMessage, toasts } from '$lib/stores/toast.svelte';

	interface Props {
		event: EventDTO;
		person: ParticipantDTO;
		project: ProjectDTO | null;
		onremoved: (id: string) => void;
		onclose: () => void;
	}

	let { event, person, project, onremoved, onclose }: Props = $props();

	// The form starts from the values at opening; live updates must not overwrite what is being typed.
	// svelte-ignore state_referenced_locally
	const before = { name: person.displayName, project };
	let name = $state(before.name);
	let title = $state(before.project?.name ?? '');
	let tagline = $state(before.project?.tagline ?? '');
	let link = $state(before.project?.link ?? '');
	let confirming = $state(false);
	let pairing = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);

	/** A new project would change what people are ranking. */
	const canHaveProject = $derived(!!person.teamId && (!!project || event.votingPhase === 'none'));
	const projectChanged = $derived(
		title.trim() !== (before.project?.name ?? '') ||
			tagline.trim() !== (before.project?.tagline ?? '') ||
			link.trim() !== (before.project?.link ?? '')
	);
	/** Mirrors the server: their project is already being ranked. */
	const locked = $derived(
		!!project && (event.votingPhase === 'pitch' || event.votingPhase === 'results')
	);

	async function run(action: () => Promise<void>) {
		busy = true;
		error = null;
		try {
			await action();
			onclose();
		} catch (err) {
			error = errorMessage(err);
		} finally {
			busy = false;
		}
	}

	const save = (e: SubmitEvent) => {
		e.preventDefault();
		return run(async () => {
			if (name.trim() !== before.name) {
				await eventsApi.rename(event.id, person.id, { displayName: name });
			}
			if (canHaveProject && projectChanged) {
				await eventsApi.saveProject(event.id, person.id, { name: title, tagline, link });
			}
			toasts.success(`Saved ${name.trim()}`);
		});
	};

	const remove = () =>
		run(async () => {
			await eventsApi.removeParticipant(event.id, person.id);
			onremoved(person.id);
			toasts.success(`Removed ${person.displayName}`);
		});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && !busy && onclose()} />

<dialog class="modal" open aria-labelledby="person-title">
	<div class="modal-box flex flex-col gap-4 border border-bp-line/60">
		<h3 id="person-title" class="bp-label text-xl font-semibold">Edit {before.name}</h3>
		{#if pairing}
			<DeviceCode
				eventId={event.id}
				participantId={person.id}
				name={person.displayName}
				onback={() => (pairing = false)}
			/>
		{:else if confirming}
			<ul class="flex flex-col gap-2 text-sm">
				<li>They lose access to this event right away.</li>
				{#if person.teamId}<li>
						Their seat is free again. A team without members disappears.
					</li>{/if}
				{#if project}<li class="text-error">
						Their project “{project.name}” is deleted, with its slides.
					</li>{/if}
			</ul>
			{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
			<div class="modal-action mt-0">
				<button
					class="btn btn-ghost bp-label btn-sm"
					disabled={busy}
					onclick={() => (confirming = false)}>Back</button
				>
				<button class="btn bp-label btn-error btn-sm" disabled={busy} onclick={remove}
					>Remove {person.displayName}</button
				>
			</div>
		{:else}
			{#if person.status !== 'rejected'}
				<div class="flex items-center justify-between gap-3 border border-bp-line/30 p-3">
					<span class="text-sm">New phone, or lost the app?</span>
					<button class="btn btn-outline bp-label btn-sm" onclick={() => (pairing = true)}
						>Re-pair phone</button
					>
				</div>
			{/if}
			<form class="flex flex-col gap-4" onsubmit={save}>
				<label class="flex flex-col gap-1 text-sm">
					Name
					<input class="input w-full" maxlength="40" required bind:value={name} />
				</label>
				{#if canHaveProject}
					<fieldset class="flex min-w-0 flex-col gap-3 border border-bp-line/30 p-3">
						<legend class="px-1 bp-label text-sm">Project</legend>
						<label class="flex flex-col gap-1 text-sm">
							Project name
							<input
								class="input w-full"
								maxlength="40"
								required={!!project || !!tagline.trim() || !!link.trim()}
								bind:value={title}
							/>
						</label>
						<label class="flex flex-col gap-1 text-sm">
							One-line pitch
							<input class="input w-full" maxlength="120" bind:value={tagline} />
						</label>
						<label class="flex flex-col gap-1 text-sm">
							Link
							<input
								class="input w-full"
								type="url"
								maxlength="300"
								placeholder="https://…"
								bind:value={link}
							/>
						</label>
						<p class="text-sm opacity-70">
							Whether it appears on the public website stays their own choice.
						</p>
					</fieldset>
				{/if}
				{#if error}<p class="text-sm text-error" role="alert">{error}</p>{/if}
				<div class="flex flex-wrap items-center gap-2">
					<button
						type="button"
						class="btn mr-auto btn-ghost bp-label text-error btn-sm"
						disabled={busy || locked}
						onclick={() => (confirming = true)}>Remove from event…</button
					>
					<button
						type="button"
						class="btn btn-ghost bp-label btn-sm"
						disabled={busy}
						onclick={onclose}>Cancel</button
					>
					<button class="btn bp-label btn-primary btn-sm" disabled={busy || !name.trim()}
						>Save</button
					>
				</div>
				{#if locked}
					<p class="text-sm opacity-70">
						Their project is part of the voting. To remove them, go back to the team vote first.
					</p>
				{/if}
			</form>
		{/if}
	</div>
	<button class="modal-backdrop" onclick={onclose} aria-label="Close dialog"></button>
</dialog>
