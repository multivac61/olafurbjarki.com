<script lang="ts">
	import { onMount } from 'svelte';
	import { renderer } from '$lib/sphere';

	let canvas: HTMLCanvasElement;
	let about: HTMLDialogElement;
	let ready = $state(false);
	let playing = $state(false);
	let x = 0,
		y = 0;
	let pointer = $state<number | null>(null);
	let showingAbout = $state(false);
	let wave = 0;
	let lastX = 0,
		lastY = 0;
	let render = () => {};

	onMount(() => {
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		playing = !motion.matches;
		const stop = () => {
			if (motion.matches) playing = false;
		};
		motion.addEventListener('change', stop);
		const scene = renderer(canvas);

		render = () => scene?.draw(x, y, wave);
		function resize() {
			const size = Math.min(2048, Math.round(canvas.clientWidth * Math.max(2, devicePixelRatio)));
			canvas.width = size;
			canvas.height = Math.round(size * 1.25);
			render();
			ready = !!scene;
		}
		const observer = new ResizeObserver(resize);
		observer.observe(canvas);
		return () => {
			observer.disconnect();
			motion.removeEventListener('change', stop);
		};
	});

	$effect(() => {
		if (!playing || !ready || showingAbout || pointer !== null) return;
		let previous = performance.now();
		let frame = requestAnimationFrame(animate);
		function animate(now: number) {
			const seconds = Math.max(0, Math.min(now - previous, 60)) / 1000;
			previous = now;
			x += seconds * 0.08;
			wave += seconds * 0.82;
			render();
			frame = requestAnimationFrame(animate);
		}
		return () => cancelAnimationFrame(frame);
	});

	function start(event: PointerEvent) {
		if (pointer !== null || event.button !== 0) return;
		canvas.setPointerCapture(event.pointerId);
		pointer = event.pointerId;
		lastX = event.clientX;
		lastY = event.clientY;
	}
	function drag(event: PointerEvent) {
		if (pointer !== event.pointerId) return;
		const gain = 3 / canvas.clientWidth;
		x += (event.clientX - lastX) * gain;
		y -= (event.clientY - lastY) * gain;
		lastX = event.clientX;
		lastY = event.clientY;
		render();
	}
	function turn(event: KeyboardEvent) {
		if (!ready || about.open) return;
		if (event.key === ' ' && event.target === document.body) {
			event.preventDefault();
			if (!event.repeat) playing = !playing;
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
		<button
			onclick={() => {
				about.showModal();
				showingAbout = true;
			}}>About</button
		>
	</header>
	<div class="orb">
		<canvas
			bind:this={canvas}
			class:ready
			onpointerdown={start}
			onpointermove={drag}
			onlostpointercapture={() => (pointer = null)}
			aria-label="A grainy sphere with flowing lines of light. Drag or use arrow keys to rotate. Press Space to pause or resume."
		></canvas>
	</div>
</main>
<dialog onclose={() => (showingAbout = false)} bind:this={about} aria-label="About Ólafur Bjarki">
	<form method="dialog">
		<button
			>Close <svg width="16" height="16" viewBox="0 0 16 16"><path d="m3 3 10 10M3 13 13 3" /></svg
			></button
		>
	</form>
	<p>
		I’m Ólafur Bjarki. At
		<a href="https://genki.is">Genki</a>, I make instruments like
		<a href="https://www.youtube.com/watch?v=2c85TVuPOm4">Katla</a>, a polyphonic synthesizer
		inspired by Icelandic volcanoes, and
		<a href="https://www.youtube.com/watch?v=8MNToJ-3vSw">Wave</a>, a ring for musicians.
	</p>
	<p>
		I’ve also released <a href="https://open.spotify.com/artist/4WGn9awkSk0kpJyAuTjuwq"
			>my own music</a
		>, sung in <a href="https://music.youtube.com/channel/UCRZreIpmPcDACs6TKnRXOmg">choirs</a>,
		performed <a href="https://www.improvisland.is/">improv</a> and published
		<a href="https://pure.qub.ac.uk/en/prizes/dafx-best-paper-award">research</a>.
	</p>
	<p>
		Other interests include <a href="https://x.com/olafurbogason/status/1638518966980157440"
			>human-computer interaction</a
		>, building <a href="https://hvaderibio.is">websites</a> and writing
		<a href="https://github.com/multivac61/fod-oracle">tools for Nix</a>.
	</p>
</dialog>

<style>
	:global(body) {
		background: black;
		color: #f6f6f6;
		font-family: Inter, 'Inter fallback', Arial, sans-serif;
		font-kerning: normal;
		font-weight: 300;
		-webkit-font-smoothing: antialiased;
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
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 4px 12px;
		width: calc(100% - 2 * var(--space));
	}
	h1 {
		font-size: 17px;
		font-weight: 300;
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
		outline: 2px solid #bcdcff;
		outline-offset: 2px;
	}
	button:active {
		opacity: 0.65;
	}
	svg {
		flex-shrink: 0;
		stroke: currentColor;
		stroke-width: 1.5;
		fill: none;
	}
	.orb {
		width: auto;
		height: 100%;
		max-width: min(96vw, 64dvh);
		max-height: min(120vw, 80dvh);
		aspect-ratio: 4 / 5;
		position: relative;
		background: url('../lib/sphere.webp') center / cover;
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
	dialog {
		overflow-wrap: anywhere;
		background: #080808;
		color: white;
		margin: auto;
		width: min(92%, 560px);
		padding: 0 32px 36px;
		overscroll-behavior: contain;
		scroll-padding-top: 64px;
		max-height: calc(100dvh - 40px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
		border: 1px solid #333;
	}
	dialog::backdrop {
		background: #000c;
	}
	form {
		position: sticky;
		top: 0;
		background: #080808;
		padding-top: 12px;
		display: flex;
		justify-content: flex-end;
	}
	dialog p {
		margin-top: 1em;
		font-size: clamp(17px, 2vw, 21px);
		line-height: 1.5;
	}
	a {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
</style>
