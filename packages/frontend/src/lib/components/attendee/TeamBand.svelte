<script lang="ts">
	import { teamColor, type TeamDTO } from 'common';

	let { team }: { team: TeamDTO } = $props();

	const color = $derived(teamColor(team.position));
</script>

<!-- Matches the team's stations on the TV and helps teammates find each other. -->
<div class="flex items-center gap-3 px-4 py-3 text-bp-bg" style:background-color={color.hex}>
	<span class="bp-label text-2xl font-bold whitespace-nowrap">Team {color.name}</span>
	<span class="ml-auto truncate bp-label text-lg font-semibold">{team.codename ?? team.name}</span>
	{#if color.striped}
		<span
			class="h-7 w-9 shrink-0"
			style:background="repeating-linear-gradient(45deg, #0a0a0a 0 3px, transparent 3px 6px)"
			aria-hidden="true"
		></span>
	{/if}
</div>
