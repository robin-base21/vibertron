<script lang="ts">
	import Blueprint from '$lib/blueprint/Blueprint.svelte';
	import type { AttendeeState } from '$lib/stores/attendee.svelte';

	let { state: s }: { state: AttendeeState } = $props();
</script>

{#if s.ctx.blueprint && s.ctx.team && s.ctx.stationId}
	<Blueprint
		blueprint={s.ctx.blueprint}
		teams={[s.ctx.team]}
		highlightStationId={s.ctx.stationId}
		highlightSegmentId={s.ctx.team.segmentId}
		class="w-full border border-bp-line/40"
	/>
{/if}
