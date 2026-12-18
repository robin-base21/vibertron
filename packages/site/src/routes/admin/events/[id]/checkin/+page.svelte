<script lang="ts">
	import { onDestroy } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { ArrowLeft, Camera, CameraOff, Check, Search, Ticket, Undo2 } from '@lucide/svelte';
	import { formatTime } from '$lib/format';
	import type { ScanResult } from './api/+server';

	let { data } = $props();

	type Person = (typeof data.people)[number];
	// svelte-ignore state_referenced_locally
	let people = $state<Person[]>(data.people);
	// Someone checked in anyway (e.g. deposit not paid) counts as expected too.
	const expected = $derived(people.filter((p) => p.status === 'ok' || p.checkedInAt).length);
	const inCount = $derived(people.filter((p) => p.checkedInAt).length);
	const couponHolders = $derived(people.filter((p) => p.coupon.status !== 'none').length);
	const couponsUsed = $derived(people.filter((p) => p.coupon.status === 'used').length);

	// ----- mode: checking in, or using coupons (same QR) -----
	type Mode = 'checkin' | 'coupon';
	// svelte-ignore state_referenced_locally
	let mode = $state<Mode>(
		data.event.coupon && page.url.searchParams.get('mode') === 'coupon' ? 'coupon' : 'checkin'
	);
	function setMode(m: Mode) {
		mode = m;
		last = null;
		lastText = '';
		// Kept in the address, so a reload stays in the same mode.
		const url = new URL(page.url);
		if (m === 'coupon') url.searchParams.set('mode', 'coupon');
		else url.searchParams.delete('mode');
		replaceState(url, {});
	}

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
				// Dates arrive as text.
				const c = r.attendee.coupon;
				const a = {
					...r.attendee,
					checkedInAt: r.attendee.checkedInAt ? new Date(r.attendee.checkedInAt) : null,
					coupon: c.status === 'used' ? { ...c, usedAt: new Date(c.usedAt) } : c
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
		const r = await call({ action: 'scan', code: text, mode });
		if (!r) return;
		last = r;
		navigator.vibrate?.(r.result === 'checked' || r.result === 'redeemed' ? 120 : [80, 60, 80]);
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

	/** `markPaid`: their deposit screenshot was checked at the door. */
	async function redeem(id: string, markPaid = false) {
		const r = await call({ action: 'coupon', id, markPaid });
		if (r) last = r;
	}

	async function undoRedeem(id: string) {
		await call({ action: 'uncoupon', id });
		if (last && 'attendee' in last && last.attendee.id === id) last = null;
	}

	// ----- the list -----
	let query = $state('');
	const shown = $derived(
		people.filter(
			(p) =>
				// Coupon mode: whoever has (or had) one, and screenshots waiting to be marked paid.
				(mode === 'checkin' || p.coupon.status !== 'none' || p.coupon.why === 'proof') &&
				(!query.trim() ||
					p.name.toLowerCase().includes(query.trim().toLowerCase()) ||
					p.email.toLowerCase().includes(query.trim().toLowerCase()))
		)
	);

	const tone = (r: ScanResult) =>
		r.result === 'checked' || r.result === 'redeemed'
			? 'bg-[#c8f0d8]'
			: r.result === 'already'
				? 'bg-cream'
				: (r.result === 'needs' && r.attendee.status !== 'cancelled') ||
					  (r.result === 'noCoupon' &&
							r.attendee.coupon.status === 'none' &&
							r.attendee.coupon.why === 'proof')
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
		<p class="shrink-0 font-display text-2xl whitespace-nowrap" aria-live="polite">
			{#if mode === 'coupon'}
				<span class="text-brand">{couponsUsed}</span> / {couponHolders}
				<span class="font-sans text-sm text-ink/65">coupons used</span>
			{:else}
				<span class="text-brand">{inCount}</span> / {expected}
				<span class="font-sans text-sm text-ink/65">checked in</span>
			{/if}
		</p>
	</div>

	{#if data.event.coupon}
		<div
			class="grid grid-cols-2 rounded-full border-2 border-ink p-1"
			role="group"
			aria-label="Scan for"
		>
			{#each [['checkin', 'Check-in'], ['coupon', 'Coupon']] as const as [m, label] (m)}
				<button
					class={[
						'inline-flex items-center justify-center gap-2 rounded-full py-2 font-semibold',
						mode === m ? 'bg-ink text-white' : 'hover:bg-cream'
					]}
					aria-pressed={mode === m}
					onclick={() => setMode(m)}
					>{#if m === 'coupon'}<Ticket size={16} />{:else}<Check size={16} />{/if}{label}</button
				>
			{/each}
		</div>
		{#if mode === 'coupon'}
			<p class="-mt-2 text-sm text-ink/70">
				Scanning uses up the coupon: <strong>{data.event.coupon}</strong>. Paid deposits only, once
				each.
			</p>
		{/if}
	{/if}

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
					{mode === 'coupon'
						? 'Point the camera at a ticket’s QR code. A valid coupon is used up right away.'
						: 'Point the camera at a ticket’s QR code. People with a seat are checked in right away.'}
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
			{:else if last.result === 'redeemed' || last.result === 'usedBefore' || last.result === 'noCoupon'}
				{@const a = last.attendee}
				{#if last.result === 'redeemed' && a.coupon.status === 'used'}
					<p class="flex items-center gap-2 text-2xl font-semibold">
						<Check size={26} />{a.coupon.text}
					</p>
					<p class="font-medium">For {a.name}. The coupon is used now.</p>
					<button
						class="inline-flex items-center gap-1 self-start text-sm underline"
						disabled={busy}
						onclick={() => undoRedeem(a.id)}><Undo2 size={14} /> Undo</button
					>
				{:else if a.coupon.status === 'used'}
					<p class="text-2xl font-semibold">Coupon already used</p>
					<p class="font-medium">{a.name} used it at {formatTime(a.coupon.usedAt)}.</p>
				{:else if a.coupon.status === 'none'}
					<p class="text-2xl font-semibold">No coupon</p>
					<p class="font-medium">{a.name}: {a.couponLabel}.</p>
					{#if a.coupon.why === 'proof'}
						<button
							class="btn-ink gap-2 self-start py-2"
							disabled={busy}
							onclick={() => redeem(a.id, true)}
							><Ticket size={16} /> Mark paid and use coupon</button
						>
					{/if}
				{/if}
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
						{#if mode === 'coupon'}
							<span
								class={[
									'truncate text-xs',
									p.coupon.status === 'none' ? 'font-semibold text-brand-deep' : 'text-ink/55'
								]}>{p.coupon.status === 'none' ? p.couponLabel : p.email}</span
							>
						{:else}
							<span
								class={[
									'truncate text-xs',
									p.status === 'ok' ? 'text-ink/55' : 'font-semibold text-brand-deep'
								]}>{p.status === 'ok' ? p.email : p.label}</span
							>
						{/if}
					</span>
					{#if mode === 'coupon'}
						{#if p.coupon.status === 'used'}
							<span class="inline-flex items-center gap-1 text-sm font-semibold"
								><Ticket size={14} /> {formatTime(p.coupon.usedAt)}</span
							>
							<button
								class="text-ink/55 hover:text-ink"
								aria-label="Undo coupon for {p.name}"
								disabled={busy}
								onclick={() => undoRedeem(p.id)}><Undo2 size={16} /></button
							>
						{:else if p.coupon.status === 'valid'}
							<button
								class="btn-ink shrink-0 py-1.5 text-sm"
								disabled={busy}
								onclick={() => redeem(p.id)}>Use coupon</button
							>
						{:else}
							<button
								class="btn-line shrink-0 py-1.5 text-sm"
								disabled={busy}
								onclick={() => redeem(p.id, true)}>Mark paid, use</button
							>
						{/if}
					{:else if p.checkedInAt}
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
				<li class="px-4 py-6 text-center text-ink/60">
					{mode === 'coupon' && !query.trim() ? 'No one has a coupon yet.' : 'No one matches.'}
				</li>
			{/each}
		</ul>
	</div>
</section>
