<script lang="ts">
	import { Gift, Monitor, Sparkles, Wallet } from '@lucide/svelte';
	import SponsorLogo from '$lib/components/SponsorLogo.svelte';

	let { data } = $props();

	const give = [
		{
			icon: Gift,
			title: 'Prizes',
			text: 'Cash, gadgets, vouchers or subscriptions for the winning teams.'
		},
		{ icon: Wallet, title: 'Money', text: 'Toward the prizes and the afternoon itself.' },
		{
			icon: Sparkles,
			title: 'Tools',
			text: 'Credits or subscriptions for everyone who comes to build.'
		}
	];
	const get = [
		'Your logo on the flyer, the event page and the review afterwards',
		'A thank-you on stage',
		'Your logo on the big screen at the venue, all afternoon',
		'A prize in your name: “1st prize, by you”',
		'A mention in the announcement email to our subscribers',
		'A “we’re hiring” line next to your logo, if you are',
		'A recap after the event: photos, numbers and where your name appeared'
	];
	const stats = $derived(
		[
			// Not every event's builders and projects made it onto the site: those are at least this many.
			[data.stats.builders, 'builders so far', '+'],
			[data.stats.events, data.stats.events === 1 ? 'event' : 'events', ''],
			[data.stats.projects, 'projects shipped', '+']
		].filter(([n]) => n)
	);
</script>

<svelte:head>
	<title>Become a sponsor · OurBusan.vibe</title>
	<meta
		name="description"
		content="Support an afternoon of building in Busan with prizes, money or tools, and put your name in front of the people who build."
	/>
</svelte:head>

<section class="border-b-2 border-ink bg-brand">
	<div class="shell flex flex-col items-start gap-4 py-8 sm:py-12">
		<span
			class="inline-block -rotate-3 rounded-full bg-ink px-4 py-1.5 font-display text-sm text-white"
			>Sponsors</span
		>
		<h1 class="max-w-3xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
			Put your name on an afternoon of building.
		</h1>
		<p class="max-w-2xl text-lg">
			Our events bring builders together in Busan: random teams, one deadline, and a room full of
			demos at the end. Sponsors make the prizes possible.
		</p>
		<a href="/contact?topic=partner" class="btn-ink">Let’s talk</a>
	</div>
</section>

{#if stats.length}
	<section class="shell grid gap-4 pt-12 sm:grid-cols-3">
		{#each stats as [n, label, more] (label)}
			<div class="card p-6">
				<p class="font-display text-5xl text-brand">{n}{more}</p>
				<p class="font-medium">{label}</p>
			</div>
		{/each}
	</section>
{/if}

<section class="shell grid gap-10 pt-14 lg:grid-cols-2">
	<div class="flex flex-col gap-5">
		<span class="sticker self-start">You give</span>
		<h2 class="text-3xl font-semibold tracking-tight">What you can sponsor</h2>
		<ul class="flex flex-col gap-4">
			{#each give as g (g.title)}
				<li class="flex items-start gap-4 card p-5">
					<span class="grid size-11 shrink-0 place-items-center rounded-full bg-blush"
						><g.icon size={22} /></span
					>
					<span>
						<strong class="block text-lg">{g.title}</strong>
						<span class="text-ink/75">{g.text}</span>
					</span>
				</li>
			{/each}
		</ul>
		<p class="text-ink/75">Something else in mind? Tell us; every event is a little different.</p>
	</div>
	<div class="flex flex-col gap-5">
		<span class="sticker self-start">You get</span>
		<h2 class="text-3xl font-semibold tracking-tight">What sponsors get</h2>
		<ul class="flex flex-col card">
			{#each get as g (g)}
				<li class="flex gap-3 border-b border-dashed border-ink px-5 py-3.5 last:border-0">
					<span class="text-brand-deep" aria-hidden="true">✓</span>{g}
				</li>
			{/each}
		</ul>
		<p class="flex items-start gap-3 rounded-2xl bg-cream p-5 text-ink/80">
			<Monitor size={20} class="mt-0.5 shrink-0" />
			<span>
				<strong class="text-ink">No sales pitches.</strong> The afternoon stays about building: no talks,
				booths or lead collection, and we never share anyone’s contact details.
			</span>
		</p>
	</div>
</section>

{#if data.sponsors.length}
	<section class="shell flex flex-col gap-6 pt-16">
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div class="flex flex-col items-start gap-3">
				<span class="sticker">Thank you</span>
				<h2 class="text-3xl font-semibold tracking-tight">Who has supported us</h2>
			</div>
			<a class="font-medium underline decoration-brand underline-offset-4" href="/sponsors"
				>See who gave what →</a
			>
		</div>
		<ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
			{#each data.sponsors as s (s.id)}
				<li>
					<a
						href="/sponsors#{s.id}"
						class="grid h-28 card-hover place-items-center card px-5 py-4"
						title={s.name}
					>
						<SponsorLogo sponsor={s} class="max-h-16 max-w-full" />
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="shell pt-16">
	<div
		class="flex flex-col items-start gap-4 card bg-ink p-8 text-white sm:flex-row sm:items-center sm:justify-between"
	>
		<div>
			<h2 class="text-2xl font-semibold">Sponsor the next event</h2>
			<p class="text-white/75">
				Tell us what you have in mind and we’ll work out the details together.
			</p>
		</div>
		<a href="/contact?topic=partner" class="btn-brand shrink-0">Let’s talk</a>
	</div>
</section>
