<script lang="ts">
	import { ArrowUpRight } from '@lucide/svelte';
	import SponsorGifts from '$lib/components/SponsorGifts.svelte';
	import SponsorLogo from '$lib/components/SponsorLogo.svelte';
	import { formatMonth, formatShortDate, hostOf } from '$lib/format';

	let { data } = $props();

	const count = $derived(data.sponsors.length);
</script>

<section class="border-b-2 border-ink bg-brand">
	<div class="shell grid items-center gap-8 py-9 sm:py-12 lg:grid-cols-[1fr_auto]">
		<div class="flex flex-col items-start gap-4 sm:gap-5">
			<span
				class="inline-block -rotate-3 rounded-full bg-ink px-4 py-1.5 font-display text-sm text-white"
				>Our sponsors</span
			>
			<h1 class="max-w-3xl text-4xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
				The people who make it <span class="font-normal italic">happen</span>.
			</h1>
			<p class="max-w-2xl text-lg font-medium">
				Prizes, credits and a room to build in: our sponsors give what turns an afternoon into an
				event. Here’s who gave what.
			</p>
			<div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
				<a href="/sponsors/become" class="btn-ink">Become a sponsor</a>
				<a href="/events#past" class="btn-line">See past events</a>
			</div>
		</div>
		{#if count}
			<div class="hidden flex-col items-center gap-4 lg:flex">
				<div class="-rotate-2 card px-8 py-5 text-center">
					<p class="font-display text-5xl text-brand">{count}</p>
					<p class="font-medium">{count === 1 ? 'sponsor' : 'sponsors'}</p>
				</div>
				{#if data.eventsSupported}
					<div class="rotate-2 card px-8 py-5 text-center">
						<p class="font-display text-5xl text-brand">{data.eventsSupported}</p>
						<p class="font-medium">
							{data.eventsSupported === 1 ? 'event' : 'events'} supported
						</p>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</section>

{#if count}
	<section class="shell pt-14" aria-label="Sponsors">
		<ul class="grid items-start gap-8 lg:grid-cols-2">
			{#each data.sponsors as s (s.id)}
				{@const next = s.events.find((e) => e.upcoming)}
				<li id={s.id} class="flex scroll-mt-28 flex-col overflow-hidden card">
					<a
						href="/sponsors/{s.slug}"
						aria-label={s.name}
						class="relative grid h-44 place-items-center border-b-2 border-ink bg-cream px-10 py-8"
					>
						<SponsorLogo sponsor={s} class="max-h-20 max-w-[70%] text-4xl" />
						{#if next}
							<span
								class="absolute top-4 right-4 rotate-3 rounded-full border-2 border-ink bg-brand px-3 py-1 text-xs font-bold"
								>Supporting {next.startsAt
									? formatShortDate(next.startsAt)
									: 'the next event'}</span
							>
						{/if}
					</a>

					<div class="flex flex-1 flex-col gap-5 p-6 sm:p-7">
						<div class="flex flex-col gap-2">
							<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
								<h2 class="text-2xl font-semibold tracking-tight">
									<a
										href="/sponsors/{s.slug}"
										class="decoration-brand decoration-2 underline-offset-4 hover:underline"
										>{s.name}</a
									>
								</h2>
								{#if s.url}
									<a
										href={s.url}
										target="_blank"
										rel="noopener"
										class="inline-flex items-center gap-1 text-sm font-medium text-ink/70 underline decoration-brand underline-offset-4 hover:text-ink"
										>{hostOf(s.url)}<ArrowUpRight size={14} /></a
									>
								{/if}
							</div>
							{#if s.about}<p class="text-ink/80">{s.about}</p>{/if}
							{#if s.events.length}
								<p class="text-sm font-medium text-ink/60">
									{[
										s.since && `Supporting since ${formatMonth(s.since)}`,
										`${s.events.length} ${s.events.length === 1 ? 'event' : 'events'}`
									]
										.filter(Boolean)
										.join(' · ')}
								</p>
							{/if}
						</div>

						{#if s.events.length}
							<div class="flex flex-col gap-2">
								<h3 class="text-xs font-bold tracking-[0.18em] text-ink/60 uppercase">
									What they gave
								</h3>
								<SponsorGifts events={s.events} />
							</div>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="shell pt-16">
	<div
		class="flex flex-col items-start gap-5 card bg-ink p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10"
	>
		<div class="flex flex-col gap-2">
			<h2 class="text-3xl font-semibold tracking-tight">
				{count ? 'Want to see your name here?' : 'Be our first sponsor'}
			</h2>
			<p class="max-w-xl text-white/75">
				Prizes, money or tools for the next event. Your name goes on the flyer, the big screen at
				the venue and the prize you give.
			</p>
		</div>
		<a href="/sponsors/become" class="btn-brand shrink-0">Become a sponsor</a>
	</div>
</section>
