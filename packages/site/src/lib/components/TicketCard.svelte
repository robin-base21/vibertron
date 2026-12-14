<script lang="ts">
	import { formatDate, formatTime } from '$lib/format';

	interface Props {
		name: string;
		eventName: string;
		startsAt: Date | null;
		venue: string | null;
		/** "K7Q4-M2AB" */
		code: string;
		/** The QR as SVG markup (made on the server by the qr library; no user input in it). */
		svg: string;
		id?: string;
	}

	let { name, eventName, startsAt, venue, code, svg, id }: Props = $props();
</script>

<section {id} class="flex scroll-mt-28 flex-col items-center gap-4 card p-6 text-center">
	<div class="flex flex-col items-center gap-1">
		<span class="sticker">Your ticket</span>
		<h2 class="mt-2 text-2xl font-semibold">{name}</h2>
		<p class="text-ink/75">
			{[eventName, startsAt && `${formatDate(startsAt)}, ${formatTime(startsAt)}`, venue]
				.filter(Boolean)
				.join(' · ')}
		</p>
	</div>
	<div
		class="w-56 max-w-full rounded-2xl border-2 border-ink bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
	>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html svg}
	</div>
	<p class="font-mono text-2xl font-bold tracking-[0.15em]">{code}</p>
	<p class="text-sm text-ink/65">Show this at the door and we’ll check you in.</p>
</section>
