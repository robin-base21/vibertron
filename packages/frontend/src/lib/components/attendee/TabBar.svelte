<script lang="ts">
	import { Hammer, House, MessagesSquare, Users } from '@lucide/svelte';
	import { TABS, type Tab } from '$lib/attendee/steps';

	let { tab, dots }: { tab: Tab | null; dots: Record<Tab, boolean> } = $props();

	const look = {
		now: { label: 'Now', icon: House },
		team: { label: 'Team', icon: Users },
		project: { label: 'Project', icon: Hammer },
		room: { label: 'Room', icon: MessagesSquare }
	};
</script>

<nav
	class="fixed inset-x-0 bottom-0 z-30 border-t border-bp-line/40 bg-bp-bg pb-[env(safe-area-inset-bottom)]"
	aria-label="Event"
>
	<ul class="mx-auto flex max-w-lg">
		{#each TABS as t (t)}
			{@const Icon = look[t].icon}
			<li class="flex-1">
				<a
					href="#{t}"
					aria-current={tab === t ? 'page' : undefined}
					class={[
						'flex h-16 flex-col items-center justify-center gap-1 border-t-2',
						tab === t ? 'border-bp-accent' : 'border-transparent'
					]}
				>
					<span class="relative">
						<Icon size={22} class={tab === t ? '' : 'opacity-75'} />
						{#if dots[t]}
							<span class="absolute -top-1 -right-2 size-2.5 rounded-full bg-bp-accent"></span>
						{/if}
					</span>
					<span class={['bp-label text-sm leading-none', tab !== t && 'opacity-75']}
						>{look[t].label}</span
					>
					{#if dots[t]}<span class="sr-only">(needs you)</span>{/if}
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	/* Keep the app's toasts clear of the bar. */
	:global(body:has(nav[aria-label='Event']) .toast) {
		bottom: calc(4rem + env(safe-area-inset-bottom));
	}
</style>
