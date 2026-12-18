<script lang="ts">
	import { Ticket } from '@lucide/svelte';
	import type { Coupon } from '$lib/checkin';
	import { formatTime } from '$lib/format';
	import { TIME_ZONE } from '$lib/time';

	interface Props {
		name: string;
		eventName: string;
		startsAt: Date | null;
		/** "K7Q4-M2AB" */
		code: string;
		/** The QR as SVG markup (made on the server by the qr library; no user input in it). */
		svg: string;
		/** Their coupon, if they have (or had) one. */
		coupon?: Exclude<Coupon, { status: 'none' }> | null;
		id?: string;
	}

	let { name, eventName, startsAt, code, svg, coupon = null, id }: Props = $props();

	const day = $derived(
		startsAt?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TIME_ZONE })
	);
</script>

<section {id} class="flex scroll-mt-28 flex-col items-center gap-4 card p-6 text-center">
	<div class="flex flex-col items-center gap-1">
		<p class="text-sm text-ink/60">{[eventName, day].filter(Boolean).join(' · ')}</p>
		<h2 class="text-2xl font-semibold">{name}</h2>
	</div>
	<div
		class="w-56 max-w-full rounded-2xl border-2 border-ink bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
	>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html svg}
	</div>
	<p class="-mt-1 font-mono text-sm tracking-[0.2em] text-ink/60">{code}</p>
	{#if coupon}
		<div
			class={[
				'flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-ink px-4 py-3 text-left',
				coupon.status === 'valid' ? 'bg-cream' : 'text-ink/55'
			]}
		>
			<Ticket size={22} class="shrink-0" />
			<span class="flex flex-col">
				<strong class={coupon.status === 'used' ? 'line-through' : ''}>{coupon.text}</strong>
				{#if coupon.status === 'used'}
					<span class="text-sm">Used at {formatTime(coupon.usedAt)}.</span>
				{/if}
			</span>
		</div>
	{/if}
</section>
