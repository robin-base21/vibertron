<script lang="ts">
	import { enhance } from '$app/forms';
	import { Check, ScanLine, Ticket, Undo2 } from '@lucide/svelte';
	import TicketCard from '$lib/components/TicketCard.svelte';
	import { formatTime } from '$lib/format';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Check-in · {data.event.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="shell flex max-w-lg flex-col gap-5 py-10">
	{#if data.admin}
		{@const a = data.attendee}
		<div
			class={[
				'flex flex-col gap-2 rounded-2xl border-2 border-ink p-6',
				a.checkedInAt
					? 'bg-[#c8f0d8]'
					: a.status === 'ok'
						? 'bg-white'
						: a.status === 'cancelled'
							? 'bg-blush'
							: 'bg-[#ffe7a8]'
			]}
		>
			<p class="text-sm font-semibold text-ink/65">{data.event.name}</p>
			<h1 class="text-3xl font-semibold tracking-tight">{a.name}</h1>
			<p class="font-medium">
				{a.checkedInAt ? `Checked in at ${formatTime(a.checkedInAt)}` : a.label}
			</p>
		</div>
		{#if form?.error}<p class="font-medium text-brand-deep" role="alert">{form.error}</p>{/if}
		{#if a.checkedInAt}
			<form method="POST" action="?/undo" use:enhance>
				<button class="btn-line w-full gap-2"><Undo2 size={18} /> Undo check-in</button>
			</form>
		{:else}
			<form method="POST" action="?/checkin" use:enhance>
				{#if a.status !== 'ok'}<input type="hidden" name="force" value="1" />{/if}
				<button class="btn-ink w-full gap-2 py-4 text-lg"
					><Check size={20} />
					{a.status === 'ok' ? `Check in ${a.name}` : 'Check in anyway'}</button
				>
			</form>
		{/if}
		{#if a.coupon.status !== 'none' || a.coupon.why === 'proof'}
			<div class="flex flex-col gap-3 rounded-2xl border-2 border-ink p-5">
				<p class="flex items-center gap-2 font-semibold">
					<Ticket size={18} />
					{#if a.coupon.status === 'none'}Coupon{:else}{a.coupon.text}{/if}
				</p>
				{#if a.coupon.status === 'used'}
					<p class="text-ink/75">Used at {formatTime(a.coupon.usedAt)}.</p>
					<form method="POST" action="?/uncoupon" use:enhance>
						<button class="btn-line w-full gap-2"><Undo2 size={18} /> Undo coupon</button>
					</form>
				{:else if a.coupon.status === 'valid'}
					<form method="POST" action="?/coupon" use:enhance>
						<button class="btn-brand w-full gap-2"><Ticket size={18} /> Use coupon</button>
					</form>
				{:else}
					<p class="text-ink/75">{a.couponLabel}.</p>
					<form method="POST" action="?/coupon" use:enhance>
						<input type="hidden" name="markPaid" value="1" />
						<button class="btn-line w-full gap-2"
							><Ticket size={18} /> Mark paid and use coupon</button
						>
					</form>
				{/if}
			</div>
		{/if}
		<a
			class="inline-flex items-center gap-2 self-center text-sm underline"
			href="/admin/events/{data.event.id}/checkin"><ScanLine size={16} /> Open the scanner</a
		>
	{:else}
		<TicketCard
			name={data.name}
			eventName={data.event.name}
			startsAt={data.event.startsAt}
			code={data.ticket.code}
			svg={data.ticket.svg}
			coupon={data.ticket.coupon}
		/>
	{/if}
</section>
