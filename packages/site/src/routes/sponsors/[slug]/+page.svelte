<script lang="ts">
	import { ArrowUpRight } from '@lucide/svelte';
	import SocialIcon from '$lib/components/SocialIcon.svelte';
	import ShowcaseCard from '$lib/components/ShowcaseCard.svelte';
	import SponsorGifts from '$lib/components/SponsorGifts.svelte';
	import SponsorLogo from '$lib/components/SponsorLogo.svelte';
	import { BRAND_COLOR, needsWhiteText } from '$lib/color';
	import { socialLink } from '$lib/socials';
	import { formatMonth, formatShortDate, hostOf, paragraphs } from '$lib/format';

	let { data } = $props();

	const s = $derived(data.sponsor);
	const color = $derived(s.color ?? BRAND_COLOR);
	/** White text on their colour; the black label and button turn white with it. */
	const light = $derived(needsWhiteText(color));
	const next = $derived(s.events.find((e) => e.upcoming));
</script>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html `<script type="application/ld+json">${data.jsonLd}</${'script'}>`}
</svelte:head>

<section class={['border-b-2 border-ink', light && 'text-white']} style:background-color={color}>
	<div class="shell flex flex-col gap-6 py-7 sm:py-10">
		<a href="/sponsors" class="self-start text-sm font-medium underline underline-offset-4"
			>← All sponsors</a
		>
		<div class="grid items-center gap-8 lg:grid-cols-[1fr_24rem]">
			<div
				class="relative grid h-52 place-items-center card px-10 py-8 text-ink sm:h-64 lg:order-last lg:rotate-1"
			>
				<SponsorLogo
					sponsor={s}
					decorative
					class={s.logo ? 'max-h-28 max-w-full sm:max-h-36' : 'max-w-full text-4xl text-wrap'}
				/>
			</div>
			<div class="flex flex-col items-start gap-4">
				<span
					class={[
						'inline-block -rotate-3 rounded-full px-4 py-1.5 font-display text-sm',
						light ? 'bg-white text-ink' : 'bg-ink text-white'
					]}
					>{next
						? `Supporting ${next.startsAt ? formatShortDate(next.startsAt) : 'the next event'}`
						: 'Our sponsor'}</span
				>
				<h1
					class="max-w-3xl text-4xl leading-[1.05] font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-6xl"
				>
					{s.name}
				</h1>
				{#if s.about}<p class="max-w-2xl text-lg font-medium">{s.about}</p>{/if}
				{#if s.events.length}
					<p class="font-medium">
						{[
							s.since &&
								!(next && s.events.length === 1) &&
								`Supporting since ${formatMonth(s.since)}`,
							`${s.events.length} ${s.events.length === 1 ? 'event' : 'events'}`
						]
							.filter(Boolean)
							.join(' · ')}
					</p>
				{/if}
				{#if s.url}
					<a
						href={s.url}
						target="_blank"
						rel="noopener"
						class={light ? 'btn-line bg-white text-ink' : 'btn-ink'}
						>Visit {hostOf(s.url)}<ArrowUpRight size={18} /></a
					>
				{/if}
				{#if s.socials.length}
					<ul class="flex flex-wrap gap-3">
						{#each s.socials.map(socialLink) as l (l.url)}
							<li>
								<a
									href={l.url}
									target="_blank"
									rel="noopener"
									aria-label="{s.name} on {l.label}"
									title={l.label}
									class="grid size-12 place-items-center rounded-full border-2 border-ink bg-white text-ink transition-transform duration-150 hover:-translate-y-0.5"
									><SocialIcon network={l.network} /></a
								>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	</div>
</section>

{#if s.details}
	<section class="shell flex flex-col gap-5 pt-14">
		<h2 class="text-3xl font-semibold tracking-tight [overflow-wrap:anywhere]">About {s.name}</h2>
		<div class="flex max-w-3xl flex-col gap-4 text-lg leading-relaxed text-ink/85">
			{#each paragraphs(s.details) as text, i (i)}
				<p class="[overflow-wrap:anywhere] whitespace-pre-line">{text}</p>
			{/each}
		</div>
	</section>
{/if}

{#if s.events.length}
	<section class="shell flex flex-col gap-5 pt-14">
		<h2 class="text-3xl font-semibold tracking-tight">What they gave</h2>
		<div class="card px-5 py-3 sm:px-7"><SponsorGifts events={s.events} /></div>
	</section>
{/if}

{#if data.winners.length}
	<section class="shell flex flex-col gap-5 pt-14">
		<h2 class="text-3xl font-semibold tracking-tight">
			Who won {data.winners.length === 1 ? 'their prize' : 'their prizes'}
		</h2>
		<ul class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.winners as w (w.item.siteEventId)}
				<li class="flex flex-col gap-3">
					{#if w.prize}<p class="font-medium">{w.prize}</p>{/if}
					<ShowcaseCard item={w.item} />
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.others.length}
	<section class="shell flex flex-col gap-5 pt-14">
		<h2 class="text-2xl font-semibold tracking-tight">Also supporting us</h2>
		<ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
			{#each data.others as o (o.id)}
				<li>
					<a
						href="/sponsors/{o.slug}"
						aria-label={o.name}
						class="grid h-24 card-hover place-items-center card px-4 py-4"
					>
						<SponsorLogo
							sponsor={o}
							decorative
							class={o.logo ? 'max-h-full max-w-full' : 'text-center text-lg text-wrap'}
						/>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="shell pt-16">
	<div
		class="flex flex-col items-start gap-5 card bg-ink p-8 text-white sm:flex-row sm:items-center sm:justify-between"
	>
		<h2 class="text-2xl font-semibold tracking-tight">Want a page like this for your name?</h2>
		<a href="/sponsors/become" class="btn-brand shrink-0">Become a sponsor</a>
	</div>
</section>
