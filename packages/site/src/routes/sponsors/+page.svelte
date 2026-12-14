<script lang="ts">
	import { ArrowUpRight, CalendarClock, Trophy } from '@lucide/svelte';
	import SponsorLogo from '$lib/components/SponsorLogo.svelte';
	import {
		formatDate,
		formatDay,
		formatMonth,
		formatShortDate,
		hostOf,
		ordinal
	} from '$lib/format';

	let { data } = $props();

	const count = $derived(data.sponsors.length);
</script>

<svelte:head>
	<title>Our sponsors · OurBusan.vibe</title>
	<meta
		name="description"
		content="The companies and people behind the prizes, tools and venue of our build afternoons in Busan, and what each of them gave."
	/>
</svelte:head>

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
					<div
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
					</div>

					<div class="flex flex-1 flex-col gap-5 p-6 sm:p-7">
						<div class="flex flex-col gap-2">
							<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
								<h2 class="text-2xl font-semibold tracking-tight">{s.name}</h2>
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
								<ul class="flex flex-col">
									{#each s.events as e (e.slug)}
										{@const day = formatDay(e.startsAt)}
										<li
											class="flex items-start gap-4 border-t border-dashed border-ink/40 py-3.5 first:border-t-0 first:pt-1"
										>
											<span
												class={[
													'flex w-14 shrink-0 flex-col items-center rounded-xl border-2 border-ink py-1 leading-none',
													e.upcoming ? 'bg-brand' : 'bg-white'
												]}
												title={formatDate(e.startsAt)}
											>
												{#if day}
													<span class="text-[0.65rem] font-bold tracking-wider">{day.month}</span>
													<span class="font-display text-2xl">{day.day}</span>
												{:else}
													<span class="py-1.5 text-xs font-bold">TBA</span>
												{/if}
											</span>
											<span class="flex min-w-0 flex-col gap-1">
												<a
													href="/events/{e.slug}"
													class="font-semibold underline decoration-brand decoration-2 underline-offset-4 hover:decoration-ink"
													>{e.name}</a
												>
												{#if e.contribution}
													<span class="text-ink/80">{e.contribution}</span>
												{/if}
												{#if e.place || e.upcoming}
													<span class="flex flex-wrap gap-2 pt-0.5">
														{#if e.place}
															<span
																class="inline-flex items-center gap-1 rounded-full bg-blush px-2.5 py-0.5 text-xs font-semibold"
																><Trophy size={12} /> Prize for {ordinal(e.place)} place</span
															>
														{/if}
														{#if e.upcoming}
															<span
																class="inline-flex items-center gap-1 rounded-full border border-ink px-2.5 py-0.5 text-xs font-semibold"
																><CalendarClock size={12} /> Coming up</span
															>
														{/if}
													</span>
												{/if}
											</span>
										</li>
									{/each}
								</ul>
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
