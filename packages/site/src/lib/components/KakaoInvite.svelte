<script module lang="ts">
	import encodeQR from 'qr';
	import { KAKAO_GROUP_URL } from '$lib/kakao';

	// A fixed link: one QR code for the whole app.
	const qrSvg = encodeQR(KAKAO_GROUP_URL, 'svg', { ecc: 'medium', border: 1, optimize: true });
</script>

<script lang="ts">
	import { MessageCircle } from '@lucide/svelte';
</script>

{#snippet paws(color: string)}
	<span class="paws" aria-hidden="true">
		<span style:background={color}></span><span style:background={color}></span>
	</span>
{/snippet}

<!-- The group chat, offered once a signup is finished. Three critters peek over the button. -->
<div class="flex flex-col gap-5 card p-6 sm:flex-row sm:items-center sm:justify-between">
	<div class="flex flex-col gap-3">
		<span class="sticker self-start">Group chat</span>
		<h2 class="text-2xl font-semibold">Join the KakaoTalk group</h2>
		<p class="max-w-sm text-ink/75">
			Updates before the day, team-ups, and the photos after. Come say hi.
		</p>

		<div class="invite relative mt-2 self-start pt-8">
			<!-- bunny -->
			<span class="critter left-4">
				<svg class="head" style:--delay="0ms" viewBox="0 0 48 40" aria-hidden="true">
					<g stroke="#121212" stroke-width="2" stroke-linejoin="round">
						<path d="M15 22 C11 10 12 1 16 1 C20 1 21 10 20 20Z" fill="#fff" />
						<path d="M28 20 C27 10 28 1 32 1 C36 1 37 10 33 22Z" fill="#fff" />
						<ellipse cx="24" cy="30" rx="15" ry="13" fill="#fff" />
					</g>
					<path d="M16 18 C15 11 15 5 16.5 4" stroke="#ffb3c1" stroke-width="2.5" fill="none" />
					<path d="M32 18 C33 11 33 5 31.5 4" stroke="#ffb3c1" stroke-width="2.5" fill="none" />
					<circle cx="19" cy="28" r="1.8" fill="#121212" />
					<circle cx="29" cy="28" r="1.8" fill="#121212" />
					<path d="M22.5 32 Q24 33.5 25.5 32" stroke="#121212" stroke-width="1.5" fill="none" />
					<ellipse cx="15" cy="32" rx="2.5" ry="1.5" fill="#ffb3c1" />
					<ellipse cx="33" cy="32" rx="2.5" ry="1.5" fill="#ffb3c1" />
				</svg>
				{@render paws('#fff')}
			</span>
			<!-- cat -->
			<!-- Centred with calc, not a transform: a transform would trap the paws behind the button. -->
			<span class="critter left-[calc(50%-1.5rem)]">
				<svg class="head" style:--delay="70ms" viewBox="0 0 48 40" aria-hidden="true">
					<g stroke="#121212" stroke-width="2" stroke-linejoin="round">
						<path d="M10 22 L9 6 L20 15Z" fill="#ff8a5c" />
						<path d="M38 22 L39 6 L28 15Z" fill="#ff8a5c" />
						<ellipse cx="24" cy="29" rx="16" ry="13" fill="#ff8a5c" />
					</g>
					<path d="M11.5 10 L12 17 L16.5 15Z" fill="#ffdcd2" />
					<path d="M36.5 10 L36 17 L31.5 15Z" fill="#ffdcd2" />
					<g stroke="#121212" stroke-linecap="round" fill="none">
						<path d="M17 27 Q19 25 21 27" stroke-width="2" />
						<path d="M27 27 Q29 25 31 27" stroke-width="2" />
						<path d="M6 30 L13 31 M6 34 L13 33 M42 30 L35 31 M42 34 L35 33" stroke-width="1.2" />
					</g>
					<path d="M22.5 31 L25.5 31 L24 32.5Z" fill="#121212" />
				</svg>
				{@render paws('#ff8a5c')}
			</span>
			<!-- chick -->
			<span class="critter right-4">
				<svg class="head" style:--delay="140ms" viewBox="0 0 48 40" aria-hidden="true">
					<path
						d="M22 12 Q21 5 25 4 M24 12 Q26 6 29 7"
						stroke="#121212"
						stroke-width="2"
						fill="none"
						stroke-linecap="round"
					/>
					<circle cx="24" cy="28" r="14" fill="#ffd84d" stroke="#121212" stroke-width="2" />
					<circle cx="19" cy="26" r="1.8" fill="#121212" />
					<circle cx="29" cy="26" r="1.8" fill="#121212" />
					<path
						d="M21.5 30 L26.5 30 L24 33Z"
						fill="#ff8a1c"
						stroke="#121212"
						stroke-width="1.2"
						stroke-linejoin="round"
					/>
					<ellipse cx="15" cy="31" rx="2.2" ry="1.4" fill="#ffb3c1" />
					<ellipse cx="33" cy="31" rx="2.2" ry="1.4" fill="#ffb3c1" />
				</svg>
				{@render paws('#ffd84d')}
			</span>

			<a
				href={KAKAO_GROUP_URL}
				target="_blank"
				rel="noopener"
				class="relative z-10 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-[#fee500] px-6 py-3 font-semibold text-[#191919] shadow-[4px_4px_0_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
			>
				<MessageCircle size={18} fill="currentColor" />
				Join the KakaoTalk group
			</a>
		</div>
	</div>

	<figure class="hidden shrink-0 flex-col items-center gap-2 sm:flex">
		<div
			class="size-36 rounded-xl border-2 border-ink bg-white p-1.5 [&>svg]:size-full"
			role="img"
			aria-label="QR code for the KakaoTalk group"
		>
			<!-- Generated from a constant link above, not user input. -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html qrSvg}
		</div>
		<figcaption class="text-xs text-ink/60">Scan with your phone</figcaption>
	</figure>
</div>

<style>
	/* Each critter: the head behind the button (its chin hidden), the paws over the top edge. */
	.critter {
		position: absolute;
		top: 0;
		width: 3rem;
		height: 2.5rem;
		pointer-events: none;
	}
	.head {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		transform: translateY(-0.1rem);
		transition: transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1) var(--delay);
	}
	.paws {
		position: absolute;
		z-index: 20;
		left: 50%;
		/* centred on the button's top edge (2rem down) */
		bottom: 0.5rem;
		display: flex;
		gap: 0.55rem;
		transform: translate(-50%, 50%);
	}
	.paws > span {
		width: 0.6rem;
		height: 0.45rem;
		border: 1.5px solid #121212;
		border-radius: 999px 999px 40% 40%;
	}
	.invite:hover .head,
	.invite:focus-within .head {
		transform: translateY(-0.55rem);
	}
	@media (prefers-reduced-motion: reduce) {
		.head {
			transition: none;
		}
	}
</style>
