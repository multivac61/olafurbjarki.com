<script lang="ts">
	import { onMount } from 'svelte';
	import { renderer } from '$lib/sphere';

	let canvas: HTMLCanvasElement;
	let about: HTMLElement;
	let copy: HTMLDivElement;
	let ready = $state(false);
	let playing = false;
	let x = 0,
		y = 0;
	let pointer: number | null = null;
	let wave = 0;
	let lastX = 0,
		lastY = 0;
	let bounds: DOMRect;
	const lens = { x: 0, y: 0, strength: 0 };
	let render = () => {};

	onMount(() => {
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		const draw = renderer(canvas)?.draw;
		if (!draw) return;
		let frame = 0;
		let previous = 0;
		let release = 0;
		// A burst of touch events needs only the latest pose for the next paint.
		render = () => {
			if (!frame) frame = requestAnimationFrame(animate);
		};
		const animate = (now: number) => {
			frame = 0;
			const elapsed = previous ? Math.max(0, Math.min(now - previous, 60)) : 0;
			previous = now;
			if (playing && pointer === null) {
				x += elapsed * 0.00008;
				wave += elapsed * 0.00082;
			}
			if (motion.matches) lens.strength = 0;
			else if (pointer !== null) {
				lens.strength = 1;
				release = 0;
			} else if (lens.strength) {
				release += elapsed;
				lens.strength = Math.max(0, 1 - release / 250) ** 2;
			}
			draw(x, y, wave, lens);
			ready = true;
			if (pointer === null && (playing || lens.strength)) render();
			else previous = 0;
		};
		function preference() {
			playing = !motion.matches;
			render();
		}
		motion.addEventListener('change', preference);
		preference();
		function resize() {
			const size = Math.min(2048, Math.round(canvas.clientWidth * Math.max(2, devicePixelRatio)));
			canvas.width = size;
			canvas.height = Math.round(size * 1.25);
			render();
		}
		resize();
		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			motion.removeEventListener('change', preference);
		};
	});

	function track(event: PointerEvent) {
		lastX = event.clientX;
		lastY = event.clientY;
		lens.x = (lastX - bounds.left) / bounds.width;
		lens.y = (lastY - bounds.top) / bounds.height;
		render();
	}
	function start(event: PointerEvent) {
		if (pointer !== null || event.button !== 0) return;
		canvas.setPointerCapture(event.pointerId);
		pointer = event.pointerId;
		bounds = canvas.getBoundingClientRect();
		track(event);
	}
	function drag(event: PointerEvent) {
		if (pointer !== event.pointerId) return;
		const gain = 3 / bounds.width;
		x += (event.clientX - lastX) * gain;
		y -= (event.clientY - lastY) * gain;
		track(event);
	}
	function finish(event: PointerEvent) {
		if (pointer !== event.pointerId) return;
		pointer = null;
		render();
	}
	function turn(event: KeyboardEvent) {
		if (!ready || about.matches(':popover-open')) return;
		if (event.key === ' ' && event.target === document.body) {
			event.preventDefault();
			if (!event.repeat) playing = !playing;
			render();
			return;
		}
		switch (event.key) {
			case 'ArrowRight':
				x += 0.13;
				break;
			case 'ArrowLeft':
				x -= 0.13;
				break;
			case 'ArrowUp':
				y += 0.13;
				break;
			case 'ArrowDown':
				y -= 0.13;
				break;
			default:
				return;
		}
		event.preventDefault();
		render();
	}
</script>

<svelte:head>
	<title>Ólafur Bjarki</title>
	<meta
		name="description"
		content="An interactive sphere by Ólafur Bjarki, musician and instrument maker at Genki."
	/>
	<meta name="theme-color" content="#000000" />
</svelte:head>
<svelte:window onkeydown={turn} />

<main>
	<header>
		<h1>Ólafur Bjarki</h1>
		<button popovertarget="bio">
			<span>About</span><span>Close</span>
		</button>
	</header>
	<div class="orb">
		<canvas
			bind:this={canvas}
			class:ready
			onpointerdown={start}
			onpointermove={drag}
			onlostpointercapture={finish}
			aria-label="A sphere with flowing lines of light. Drag or use arrow keys to rotate. Press Space to pause or resume."
		></canvas>
	</div>
	<section
		popover="auto"
		id="bio"
		bind:this={about}
		aria-label="About Ólafur Bjarki"
		ontoggle={() => {
			copy.scrollTop = 0;
		}}
	>
		<div class="copy" bind:this={copy}>
			<p>
				I make instruments at
				<a href="https://genki.is">Genki</a>. We built
				<a href="https://www.youtube.com/watch?v=2c85TVuPOm4">Katla</a>, a polyphonic synthesizer
				inspired by Icelandic volcanoes, and
				<a href="https://www.youtube.com/watch?v=8MNToJ-3vSw">Wave</a>, a ring for musicians.
			</p>
			<p>
				I’ve released <a href="https://open.spotify.com/artist/4WGn9awkSk0kpJyAuTjuwq"
					>my own music</a
				>, sung in <a href="https://music.youtube.com/channel/UCRZreIpmPcDACs6TKnRXOmg">choirs</a>,
				performed <a href="https://www.improvisland.is/">improv</a> and published
				<a href="https://pure.qub.ac.uk/en/prizes/dafx-best-paper-award">research</a>.
			</p>
			<p>
				I explore <a href="https://x.com/olafurbogason/status/1638518966980157440"
					>human-computer interaction</a
				>, build <a href="https://hvaderibio.is">websites</a> and write
				<a href="https://github.com/multivac61/fod-oracle">tools for Nix</a>.
			</p>
		</div>
	</section>
</main>

<style>
	:global(body) {
		background: black;
		color: #dedee2;
		font-family: Inter, 'Inter fallback', Arial, sans-serif;
		font-kerning: normal;
		font-weight: 400;
	}
	main {
		height: 100vh;
		height: 100dvh;
		display: grid;
		place-items: center;
		grid-template-rows: auto minmax(0, 1fr) 44px;
		padding-top: max(var(--edge), env(safe-area-inset-top));
		padding-bottom: max(var(--edge), env(safe-area-inset-bottom));
		padding-inline: env(safe-area-inset-left) env(safe-area-inset-right);
		row-gap: 8px;
		position: relative;
		--space: clamp(18px, 3.6vw, 64px);
		--edge: min(3.4vh, 36px);
	}
	header {
		font-size: 1.0625rem;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 4px 12px;
		width: calc(100% - 2 * var(--space));
	}
	h1 {
		font: inherit;
	}
	header button {
		min-width: 4.5em;
		justify-content: flex-end;
	}

	button {
		display: flex;
		align-items: center;
		cursor: pointer;
		touch-action: manipulation;
		user-select: none;
		-webkit-user-select: none;
		min-height: 44px;
		justify-content: center;
		gap: 9px;
	}
	@media (hover: hover) and (pointer: fine) {
		button:hover {
			color: #bbb;
		}
	}
	button:focus-visible,
	a:focus-visible {
		outline: none;
	}
	button:focus-visible span,
	a:focus-visible {
		text-decoration: underline 1px;
		text-underline-offset: 0.3em;
	}
	@media (forced-colors: active) {
		a:focus-visible {
			text-decoration-style: double;
		}
	}
	button:active {
		opacity: 0.65;
	}

	.orb {
		width: auto;
		height: 100%;
		max-width: min(96vw, 64dvh);
		max-height: min(120vw, 80dvh);
		aspect-ratio: 4 / 5;
		position: relative;
		transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
		background: url('../lib/sphere.svg?inline') center / cover;
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		pointer-events: none;
		touch-action: pinch-zoom;
		cursor: grab;
	}
	canvas.ready {
		opacity: 1;
		pointer-events: auto;
	}
	canvas:active {
		cursor: grabbing;
	}

	header button span:last-child,
	main:has(:popover-open) header button span:first-child {
		display: none;
	}
	main:has(:popover-open) header button span:last-child {
		display: inline;
	}

	main:has(:popover-open) .orb {
		transform: translateY(calc(-28dvh + 22px)) scale(0.29);
	}

	#bio {
		position: fixed;
		inset: calc(35dvh + 22px) 0 auto;
		margin: 0 auto;
		width: min(89vw, 32rem);
		max-height: calc(65dvh - 46px - env(safe-area-inset-bottom));
		padding: 0;
		border: none;
		background: transparent;
		color: #bcbcc3;
		font-size: clamp(1rem, 1.9vmin + 0.625rem, 1.25rem);
		line-height: 1.52;
		overflow: auto;
		overflow-wrap: anywhere;
		overscroll-behavior: contain;
		opacity: 0;
		transform: translateY(8px);
		transition:
			opacity 110ms ease-out,
			transform 140ms ease-out,
			display 140ms allow-discrete,
			overlay 140ms allow-discrete;
	}
	#bio:popover-open {
		opacity: 1;
		transform: none;
		transition:
			opacity 200ms 65ms ease-out,
			transform 250ms 45ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	@starting-style {
		#bio:popover-open {
			opacity: 0;
			transform: translateY(14px);
		}
	}
	.copy {
		max-height: inherit;
		overflow: auto;
		overscroll-behavior: contain;
		padding: 4px;
	}
	#bio p:first-child {
		font-size: 1.08em;
		line-height: 1.45;
		color: #dedee2;
	}
	p + p {
		margin-top: 1.16em;
	}
	p {
		text-wrap: pretty;
	}
	a {
		touch-action: pan-y pinch-zoom;
		color: #e2e2e6;
		text-decoration: underline;
		text-decoration-color: #68686c;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
	}
	@media (hover: hover) and (pointer: fine) {
		a:hover {
			text-decoration-color: #e2e2e6;
		}
	}
	@media (min-height: 700px) and (orientation: portrait) {
		main:has(:popover-open) .orb {
			transform: translateY(-25dvh) scale(0.35);
		}
		#bio {
			top: calc(40dvh + 8px);
			max-height: calc(60dvh - 32px - env(safe-area-inset-bottom));
		}
	}
	@media (orientation: landscape) {
		main:has(:popover-open) .orb {
			transform: translateX(-24vw) scale(0.69);
		}
		#bio {
			inset: max(80px, env(safe-area-inset-top)) auto max(40px, env(safe-area-inset-bottom)) auto;
			margin: auto 0;
			width: min(43vw, 33rem);
			right: max(5vw, env(safe-area-inset-right), calc(25vw - 16.5rem));
			max-height: calc(100dvh - 120px);
			height: fit-content;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.orb,
		#bio,
		#bio:popover-open {
			transition: none;
		}
	}
</style>
