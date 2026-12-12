<script lang="ts">
	import { ExternalLink, Gift, Monitor, Sparkles, Wallet } from '@lucide/svelte';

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
	<title>Sponsor an event · OurBusan.vibe</title>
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
		<div class="flex flex-col items-start gap-3">
			<span class="sticker">Thank you</span>
			<h2 class="text-3xl font-semibold tracking-tight">Who has supported us</h2>
		</div>
		<ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.sponsors as s (s.id)}
				<li class="flex flex-col card">
					<div class="grid h-36 place-items-center border-b-2 border-ink px-6 py-5">
						{#if s.logo}
							<img src={s.logo} alt={s.name} class="max-h-full max-w-full object-contain" />
						{:else}
							<span class="font-display text-3xl">{s.name}</span>
						{/if}
					</div>
					<div class="flex flex-1 flex-col gap-2 p-5">
						<p class="flex items-center justify-between gap-2">
							<strong class="text-lg">{s.name}</strong>
							{#if s.url}
								<a
									href={s.url}
									target="_blank"
									rel="noopener"
									class="text-ink/60 hover:text-ink"
									aria-label="{s.name} website"><ExternalLink size={16} /></a
								>
							{/if}
						</p>
						{#if s.events.length}
							<ul class="flex flex-col gap-1 text-sm text-ink/75">
								{#each s.events as e (e.slug)}
									<li>
										<a class="underline decoration-brand underline-offset-2" href="/events/{e.slug}"
											>{e.name}</a
										>{e.contribution ? `: ${e.contribution}` : ''}
									</li>
								{/each}
							</ul>
						{/if}
					</div>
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
