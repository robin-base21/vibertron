<script lang="ts">
	import ProjectCard from '$lib/components/attendee/ProjectCard.svelte';
	import type { Phone } from '$lib/attendee/phone.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';

	let { state: s, phone }: { state: AttendeeState; phone: Phone } = $props();

	const launched = $derived(s.ctx.event.status === 'live' || s.ctx.event.status === 'ended');
</script>

{#if s.me.status === 'active' && launched && s.ctx.team}
	<ProjectCard state={s} own={(name) => phone.own(name)} />
{:else}
	<section class="flex flex-col gap-1 border border-dashed border-bp-line/40 p-6 text-center">
		<h1 class="bp-label text-2xl font-semibold">
			{launched ? 'Opens once you’re on a team' : 'Opens at launch'}
		</h1>
		<p class="text-lg leading-snug opacity-90">
			Here you’ll add what you’re building: a name, a link and slides if you have them.
		</p>
	</section>
{/if}
