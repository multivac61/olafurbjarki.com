<script lang="ts">
	import { renderer } from '$lib/sphere';

	const site = 'https://olafurbjarki.com/';
	const description =
		'An interactive sphere by Ólafur Bjarki, musician and instrument maker at Genki.';
	const imageAlt =
		'A sphere of red, green and blue rings unravels into loose strands against black.';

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
	let gpu = $state(true);
	let rim: HTMLDivElement;
	let vx = 0,
		vy = 0,
		lastTime = 0,
		travel = 0;
	let focus = 0;
	const pulse = { x: 0, y: 0, age: 1 };
	const lens = { x: 0, y: 0, strength: 0, angle: 0, stretch: 0 };
	let render = () => {};
	function fallback() {
		if (!gpu) return;
		ready = false;
		pointer = null;
		gpu = false;
	}
	function scene(node: HTMLCanvasElement) {
		const draw = renderer(node, gpu)?.draw;
		if (!draw) {
			fallback();
			return;
		}
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		let frame = 0,
			previous = 0,
			release = 0;
		let density = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
		function densityChange() {
			density = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
			density.addEventListener('change', densityChange, { once: true });
			resize();
		}
		let quality = 1,
			slow = 0,
			fast = 0;
		const resize = () => {
			const size = Math.max(
				1,
				Math.round(Math.min(2048, node.clientWidth * Math.max(2, devicePixelRatio)) * quality)
			);
			if (node.width !== size) {
				previous = 0;
				node.width = size;
				node.height = Math.round(size * 1.25);
			}
			render();
		};
		// Only sustained misses should change resolution. Keep the number of rings stable.
		function adapt(ms: number) {
			if (!ms) return;
			slow = ms > 22 ? slow + 1 : 0;
			fast = ms < 19 ? fast + 1 : 0;
			if (slow >= 10 && quality > 0.7) {
				quality -= 0.15;
				slow = 0;
				resize();
			}
			if (fast >= 180 && quality < 1) {
				quality = Math.min(1, quality + 0.15);
				fast = 0;
				resize();
			}
		}
		render = () => {
			if (!frame && !document.hidden) frame = requestAnimationFrame(animate);
		};
		const animate = (now: number) => {
			frame = 0;
			const delta = previous ? now - previous : 0;
			const target = +about.matches(':popover-open');
			const active =
				pointer !== null ||
				pulse.age < 1 ||
				lens.strength > 0 ||
				focus !== target ||
				vx !== 0 ||
				vy !== 0;
			// Slow drift needs fewer paints than a gesture.
			if (!active && playing && delta > 0 && delta < 1000 / 30 - 1) {
				render();
				return;
			}
			if (active) adapt(delta);
			else {
				slow = 0;
				// With fewer idle paints, the artwork can return to full detail.
				if (quality < 1 && (++fast >= 45 || !playing)) {
					quality = 1;
					fast = 0;
					resize();
				}
			}
			const dt = Math.min(64, Math.max(0, delta));
			previous = now;
			if (playing && pointer === null) {
				x += dt * 0.00008;
				wave += dt * 0.00082;
			}
			if (motion.matches || !playing) {
				vx = vy = lens.strength = lens.stretch = 0;
				pulse.age = 1;
				focus = target;
			} else {
				focus += (target - focus) * (1 - Math.exp(-dt / 78));
				if (Math.abs(target - focus) < 0.01) focus = target;
				pulse.age = Math.min(1, pulse.age + dt / 850);
				if (pointer !== null) {
					lens.strength = 1;
					release = 0;
				} else {
					const decay = Math.exp(-dt / 220);
					x += vx * 220 * (1 - decay);
					y += vy * 220 * (1 - decay);
					vx *= decay;
					vy *= decay;
					if (Math.abs(vx) + Math.abs(vy) < 0.00004) vx = vy = 0;
					if (lens.strength) {
						release += dt;
						lens.strength = Math.max(0, 1 - release / 250) ** 2;
					}
				}
				lens.stretch *= Math.exp(-dt / 100);
				if (lens.stretch < 0.002) lens.stretch = 0;
			}
			draw(x, y, wave, lens, pulse, focus);
			if (lens.strength) {
				rim.style.transform = `translate(${((lens.x - 0.5) * 100) / 0.288}%, ${((lens.y - 0.5) * 125) / 0.288}%) rotate(${lens.angle}rad) scale(${lens.strength * (1 + lens.stretch)},${lens.strength / (1 + lens.stretch * 0.6)})`;
			}
			rim.style.opacity = String(lens.strength);
			ready = true;
			if ((playing && pointer === null) || lens.stretch || pulse.age < 1 || focus !== target)
				render();
			else previous = 0;
		};
		function preference() {
			playing = !motion.matches;
			render();
		}
		function visibility() {
			cancelAnimationFrame(frame);
			previous = frame = 0;
			if (document.hidden) {
				vx = vy = 0;
				pulse.age = 1;
				lens.strength = 0;
				pointer = null;
			} else render();
		}
		density.addEventListener('change', densityChange, { once: true });
		motion.addEventListener('change', preference);
		document.addEventListener('visibilitychange', visibility);
		node.addEventListener('webglcontextlost', fallback);
		preference();
		resize();
		const observer = new ResizeObserver(resize);
		observer.observe(node);
		return {
			destroy() {
				cancelAnimationFrame(frame);
				observer.disconnect();
				node.removeEventListener('webglcontextlost', fallback);
				density.removeEventListener('change', densityChange);
				motion.removeEventListener('change', preference);
				document.removeEventListener('visibilitychange', visibility);
			}
		};
	}
	function track(event: PointerEvent) {
		lastTime = event.timeStamp;
		lastX = event.clientX;
		lastY = event.clientY;
		lens.x = (lastX - bounds.left) / bounds.width;
		lens.y = (lastY - bounds.top) / bounds.height;
		render();
	}
	function start(event: PointerEvent) {
		if (pointer !== null || event.button !== 0) return;
		const canvas = event.currentTarget as HTMLCanvasElement;
		canvas.setPointerCapture(event.pointerId);
		pointer = event.pointerId;
		bounds = canvas.getBoundingClientRect();
		vx = vy = travel = lens.stretch = 0;
		track(event);
	}
	function drag(event: PointerEvent) {
		if (pointer !== event.pointerId) return;
		const gain = 3 / bounds.width;
		const dx = event.clientX - lastX,
			dy = event.clientY - lastY;
		const distance = Math.hypot(dx, dy);
		if (!distance) return;
		travel += distance;
		const dt = Math.max(4, event.timeStamp - lastTime);
		const weight = 1 - Math.exp(-dt / 32);
		const speed = Math.min(1, distance / dt);
		lens.angle = Math.atan2(dy, dx);
		lens.stretch = 0.28 * speed;
		x += dx * gain;
		y -= dy * gain;
		vx += ((dx / distance) * speed * 0.003 - vx) * weight;
		vy += ((-dy / distance) * speed * 0.003 - vy) * weight;
		track(event);
	}
	function finish(event: PointerEvent) {
		if (pointer !== event.pointerId) return;
		pointer = null;
		if (event.type === 'pointerup' && travel < 6) {
			pulse.x = lens.x;
			pulse.y = lens.y;
			pulse.age = 0;
		}
		if (event.type !== 'pointerup' || travel < 6 || event.timeStamp - lastTime > 75) vx = vy = 0;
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
	<link rel="canonical" href={site} />
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content={site} />
	<meta property="og:title" content="Ólafur Bjarki" />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={site + 'sphere.png?v=2'} />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={imageAlt} />
	<meta property="og:image" content={site + 'sphere-square.png'} />
	<meta property="og:image:type" content="image/png" />
	<meta property="og:image:width" content="800" />
	<meta property="og:image:height" content="800" />
	<meta property="og:image:alt" content={imageAlt} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Ólafur Bjarki" />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={site + 'sphere-wide.png'} />
	<meta name="twitter:image:alt" content={imageAlt} />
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
		{#key gpu}
			<canvas
				use:scene
				class:ready
				onpointerdown={start}
				onpointermove={drag}
				onpointerup={finish}
				onpointercancel={finish}
				onlostpointercapture={finish}
				aria-label="A sphere with flowing lines of light. Drag or use arrow keys to rotate. Press Space to pause or resume."
			></canvas>
		{/key}
		<div class="rim" bind:this={rim}></div>
	</div>
	<section
		popover="auto"
		id="bio"
		bind:this={about}
		aria-label="About Ólafur Bjarki"
		ontoggle={() => {
			copy.scrollTop = 0;
			render();
		}}
	>
		<div class="copy" bind:this={copy}>
			<p>
				I make instruments at
				<a href="https://genki.is">Genki</a>. We built
				<a href="https://www.youtube.com/watch?v=2c85TVuPOm4">Katla</a>, a polyphonic synthesizer
				inspired by Icelandic volcanoes, and
				<a href="https://www.youtube.com/watch?v=8MNToJ-3vSw">Wave</a>, a ring for&nbsp;musicians.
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
				<a href="https://github.com/multivac61/fod-oracle">tools for&nbsp;Nix</a>.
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
		margin-inline-start: -0.045em;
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
	.rim {
		position: absolute;
		width: 28.8%;
		aspect-ratio: 1;
		left: 35.6%;
		top: 38.48%;
		border-radius: 50%;
		pointer-events: none;
		opacity: 0;
		background: linear-gradient(155deg, #ffffffa8, #ffffff10 32%, #ffffff17 70%, #ccdfff77);
		padding: 1px;
		mask:
			linear-gradient(black 0 0) content-box,
			linear-gradient(black 0 0);
		mask-composite: exclude;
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
		margin-top: 1.05em;
	}
	p {
		text-wrap: pretty;
		font-optical-sizing: auto;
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
