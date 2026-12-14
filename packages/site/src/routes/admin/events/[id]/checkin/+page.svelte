<script lang="ts">
	import { onDestroy } from 'svelte';
	import { ArrowLeft, Camera, CameraOff, Check, Search, Undo2 } from '@lucide/svelte';
	import { formatTime } from '$lib/format';
	import type { ScanResult } from './api/+server';

	let { data } = $props();

	type Person = (typeof data.people)[number];
	// svelte-ignore state_referenced_locally
	let people = $state<Person[]>(data.people);
	// Someone checked in anyway (e.g. deposit not paid) counts as expected too.
	const expected = $derived(people.filter((p) => p.status === 'ok' || p.checkedInAt).length);
	const inCount = $derived(people.filter((p) => p.checkedInAt).length);

	// ----- scanning -----
	let video = $state<HTMLVideoElement>();
	let cameraOn = $state(false);
	let cameraError = $state<string | null>(null);
	let stopCamera: (() => void) | null = null;
	/** The latest scan, shown big under the camera. */
	let last = $state<ScanResult | null>(null);
	let busy = $state(false);
	let typed = $state('');
	/** The same QR stays in view for a while: ignore repeats of it for a few seconds. */
	let lastText = '';
	let lastAt = 0;

	async function call(body: object): Promise<ScanResult | null> {
		busy = true;
		try {
			const res = await fetch(`/admin/events/${data.event.id}/checkin/api`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!res.ok) return null;
			const r = (await res.json()) as ScanResult;
			if ('attendee' in r) {
				const a = {
					...r.attendee,
					checkedInAt: r.attendee.checkedInAt ? new Date(r.attendee.checkedInAt) : null
				};
				r.attendee = a;
				const i = people.findIndex((p) => p.id === a.id);
				if (i >= 0) people[i] = a;
				else people.push(a);
			}
			return r;
		} finally {
			busy = false;
		}
	}

	async function scan(text: string) {
		const now = Date.now();
		if (busy || (text === lastText && now - lastAt < 4000)) return;
		lastText = text;
		lastAt = now;
		const r = await call({ action: 'scan', code: text });
		if (!r) return;
		last = r;
		navigator.vibrate?.(r.result === 'checked' ? 120 : [80, 60, 80]);
	}

	async function startCamera() {
		cameraError = null;
		try {
			const { QRCanvas, frameLoop, rearCamera } = await import('qr/dom.js');
			const camera = await rearCamera(video!);
			const canvas = new QRCanvas({}, { cropToSquare: true });
			let reading = false;
			const cancel = frameLoop(async () => {
				if (reading) return;
				reading = true;
				try {
					const r = await camera.readFrame(canvas);
					if (typeof r === 'string' && r) await scan(r);
				} finally {
					reading = false;
				}
			}, video);
			stopCamera = () => {
				cancel();
				camera.stop();
			};
			cameraOn = true;
		} catch (err) {
			cameraError =
				err instanceof Error && err.name === 'NotAllowedError'
					? 'Camera access was refused. Allow it in the browser settings, or type codes below.'
					: 'Couldn’t start the camera. Type codes below, or scan with the phone’s camera app.';
		}
	}

	function toggleCamera() {
		if (cameraOn) {
			stopCamera?.();
			stopCamera = null;
			cameraOn = false;
		} else startCamera();
	}

	onDestroy(() => stopCamera?.());

	async function submitTyped(e: SubmitEvent) {
		e.preventDefault();
		if (!typed.trim()) return;
		lastText = '';
		await scan(typed);
		typed = '';
	}

	async function checkInAnyway(id: string) {
		const r = await call({ action: 'checkin', id });
		if (r && 'attendee' in r) last = { result: 'checked', attendee: r.attendee };
	}

	// ----- the list -----
	let query = $state('');
	const shown = $derived(
		people.filter(
			(p) =>
				!query.trim() ||
				p.name.toLowerCase().includes(query.trim().toLowerCase()) ||
				p.email.toLowerCase().includes(query.trim().toLowerCase())
		)
	);

	const tone = (r: ScanResult) =>
		r.result === 'checked'
			? 'bg-[#c8f0d8]'
			: r.result === 'already'
				? 'bg-cream'
				: r.result === 'needs' && r.attendee.status !== 'cancelled'
					? 'bg-[#ffe7a8]'
					: 'bg-blush';
</script>

<svelte:head><title>Check-in · {data.event.name}</title></svelte:head>

<section class="shell flex max-w-2xl flex-col gap-5 pt-6 pb-16">
	<div class="flex items-center justify-between gap-3">
		<a
			href="/admin/events/{data.event.id}?tab=signups"
			class="inline-flex items-center gap-1 text-sm underline"
			><ArrowLeft size={14} /> {data.event.name}</a
		>
		<p class="font-display text-2xl" aria-live="polite">
			<span class="text-brand">{inCount}</span> / {expected}
			<span class="font-sans text-sm text-ink/65">checked in</span>
		</p>
	</div>

	<div class="relative overflow-hidden rounded-2xl border-2 border-ink bg-ink">
		<video
			bind:this={video}
			class={['aspect-square w-full object-cover', !cameraOn && 'hidden']}
			playsinline
			muted
		></video>
		{#if !cameraOn}
			<div
				class="flex aspect-[4/3] flex-col items-center justify-center gap-3 p-6 text-center text-white"
			>
				<p class="max-w-xs text-white/80">
					Point the camera at a ticket’s QR code. People with a seat are checked in right away.
				</p>
			</div>
		{/if}
		<button class="absolute right-3 bottom-3 btn-brand gap-2 py-2 text-sm" onclick={toggleCamera}>
			{#if cameraOn}<CameraOff size={16} /> Stop camera{:else}<Camera size={16} /> Start camera{/if}
		</button>
	</div>
	{#if cameraError}<p class="text-sm font-medium text-brand-deep" role="alert">
			{cameraError}
		</p>{/if}

	{#if last}
		<div
			class={['flex flex-col gap-2 rounded-2xl border-2 border-ink p-5', tone(last)]}
			role="status"
		>
			{#if last.result === 'unknown'}
				<p class="text-2xl font-semibold">Unknown code</p>
				<p class="text-ink/75">That QR isn’t one of our tickets.</p>
			{:else if last.result === 'other'}
				<p class="text-2xl font-semibold">Ticket for another event</p>
				<p class="text-ink/75">{last.eventName}</p>
			{:else}
				{@const a = last.attendee}
				<p class="flex items-center gap-2 text-2xl font-semibold">
					{#if last.result === 'checked'}<Check size={26} />{/if}{a.name}
				</p>
				<p class="font-medium">
					{#if last.result === 'checked'}Checked in{:else if last.result === 'already' && a.checkedInAt}Already
						checked in at {formatTime(a.checkedInAt)}{:else}{a.label}{/if}
				</p>
				{#if last.result === 'needs'}
					<button
						class="btn-ink gap-2 self-start py-2"
						disabled={busy}
						onclick={() => checkInAnyway(a.id)}><Check size={16} /> Check in anyway</button
					>
				{/if}
			{/if}
		</div>
	{/if}

	<form class="flex gap-2" onsubmit={submitTyped}>
		<input
			class="field min-w-0 flex-1 font-mono tracking-[0.15em] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:normal-case"
			placeholder="Or type a code"
			autocapitalize="characters"
			autocomplete="off"
			spellcheck="false"
			bind:value={typed}
		/>
		<button class="btn-ink shrink-0 py-2" disabled={busy || !typed.trim()}>Check</button>
	</form>

	<div class="flex flex-col gap-3 pt-4">
		<h2 class="text-xl font-semibold">Everyone</h2>
		<label class="relative">
			<Search size={16} class="absolute top-1/2 left-4 -translate-y-1/2 text-ink/50" />
			<input
				class="field pl-10"
				type="search"
				placeholder="Search by name or email"
				bind:value={query}
			/>
		</label>
		<ul class="flex flex-col card">
			{#each shown as p (p.id)}
				<li
					class="flex items-center gap-3 border-b border-dashed border-ink px-4 py-3 last:border-0"
				>
					<span class="flex min-w-0 flex-1 flex-col">
						<span class="truncate font-semibold">{p.name}</span>
						<span
							class={[
								'truncate text-xs',
								p.status === 'ok' ? 'text-ink/55' : 'font-semibold text-brand-deep'
							]}>{p.status === 'ok' ? p.email : p.label}</span
						>
					</span>
					{#if p.checkedInAt}
						<span class="inline-flex items-center gap-1 text-sm font-semibold"
							><Check size={14} /> {formatTime(p.checkedInAt)}</span
						>
						<button
							class="text-ink/55 hover:text-ink"
							aria-label="Undo check-in for {p.name}"
							disabled={busy}
							onclick={() => call({ action: 'undo', id: p.id })}><Undo2 size={16} /></button
						>
					{:else}
						<button
							class={['shrink-0 py-1.5 text-sm', p.status === 'ok' ? 'btn-ink' : 'btn-line']}
							disabled={busy}
							onclick={() => call({ action: 'checkin', id: p.id })}
							>{p.status === 'ok' ? 'Check in' : 'Check in anyway'}</button
						>
					{/if}
				</li>
			{:else}
				<li class="px-4 py-6 text-center text-ink/60">No one matches.</li>
			{/each}
		</ul>
	</div>
</section>
