<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { pushState } from '$app/navigation';
	import { page } from '$app/state';

	import { renderer, type Pulse } from '$lib/sphere';

	const portrait = '/blue-hour.jpg';
	const site = 'https://olafurbjarki.com/';
	const description =
		'An interactive sphere by Ólafur Bjarki, musician and instrument maker at Genki.';
	const imageAlt =
		'A sphere of red, green and blue rings unravels into loose strands against black.';

	let orb: HTMLDivElement;
	let about: HTMLElement;
	let headerHeight = $state(44);
	let fontReady = $state(false);

	onMount(() => {
		// Reveal the header once, using the fallback only if Inter fails.
		const reveal = () => (fontReady = true);
		document.fonts.load('400 17px Inter', 'Ólafur Bjarki About Close').then(reveal, reveal);
	});
	let photoFailed = $state(false);
	let keyboard = $state(false);
	let pressingPhoto = $state(false);
	let closeup: HTMLDialogElement;
	let thumbnail = $state<HTMLButtonElement>();
	let photoFrame: HTMLSpanElement;
	let fullPhoto: HTMLImageElement;
	let stage: HTMLElement;

	// Start with the same pixels as the thumbnail, including its object-position crop.
	function matchThumbnail() {
		if (!thumbnail) return;
		const rect = thumbnail.getBoundingClientRect();
		const ratio = 1600 / 1067;
		const width = stage.clientWidth;
		const height = stage.clientHeight;
		const framed = matchMedia('(orientation: portrait) and (max-width: 899px)').matches;
		const expanded = framed
			? Math.min(width * 0.94, height * 0.6) * 1.25 * ratio
			: Math.min(width * 0.86, height * 0.84 * ratio);
		const raw = Math.max(rect.width, rect.height * ratio);
		const scale = raw / expanded;
		const dx = rect.left + rect.width / 2 - width / 2;
		const crop = raw / ratio - rect.height;
		const dy = rect.top + rect.height / 2 + crop * 0.23 - height / 2;
		fullPhoto.style.setProperty('--origin', `translate(${dx}px, ${dy}px) scale(${scale})`);
		photoFrame.style.setProperty(
			'--crop',
			`inset(${rect.top}px ${width - rect.right}px ${height - rect.bottom}px ${rect.left}px round 6px)`
		);
	}

	// Native light dismissal and history traversal both change the popover.
	// Only record a step when the browser hasn't already taken it.
	function aboutChanged() {
		copy.scrollTop = 0;
		render();
		if (about.matches(':popover-open')) {
			if (!page.state.overlay) pushState('', { overlay: 'about' });
		} else if (page.state.overlay === 'about') {
			history.back();
		}
	}

	// A native popover can already be open when the client finishes loading.
	let historyReady = $state(false);
	onMount(async () => {
		await tick();
		if (about.matches(':popover-open')) aboutChanged();
		historyReady = true;
	});

	$effect(() => {
		if (!historyReady) return;
		const overlay = page.state.overlay;
		if (overlay && !about.matches(':popover-open')) about.showPopover();
		const zoom = overlay === 'portrait' && !photoFailed;
		if (zoom) {
			if (!closeup.open) {
				matchThumbnail();
				closeup.showModal();
			}
		} else if (closeup.open) {
			if (!overlay || keyboard) closeup.close();
			else returnPortrait();
		}
		if (!overlay && about.matches(':popover-open')) about.hidePopover();
	});

	// Keep the image in the top layer until it reaches the thumbnail, including
	// browsers where close() immediately discards the dialog's display transition.
	async function returnPortrait() {
		matchThumbnail();
		const transitions = closeup.getAnimations({ subtree: true });
		await Promise.allSettled(transitions.map((animation) => animation.finished));
		if (page.state.overlay !== 'portrait' && closeup.open) closeup.close();
	}

	function enlarge() {
		pushState('', { overlay: 'portrait' });
	}
	function dismiss() {
		if (page.state.overlay === 'portrait') history.back();
	}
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
	let safe: DOMRect;
	let dragArea: HTMLDivElement;
	let atEdge = false;
	let gpu = $state(true);
	let unavailable = $state(false);
	let rim: HTMLDivElement;
	let vx = 0,
		vy = 0,
		lastTime = 0,
		travel = 0;
	const pulses: Pulse[] = [];
	const lens = { x: 0, y: 0, strength: 0, angle: 0, stretch: 0 };
	let render = () => {};
	function fallback() {
		if (!gpu) {
			unavailable = true;
			return;
		}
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
			if (about.matches(':popover-open')) {
				previous = 0;
				return;
			}
			const active =
				pointer !== null || pulses.length > 0 || lens.strength > 0 || vx !== 0 || vy !== 0;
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
				pulses.length = 0;
			} else {
				for (const pulse of pulses) pulse.age += dt / 850;
				while (pulses[0]?.age >= 1) pulses.shift();
				if (pointer !== null) {
					lens.strength = 1;
					release = 0;
				} else if (lens.strength) {
					release += dt;
					lens.strength = Math.max(0, 1 - release / 250) ** 2;
				}
				// A finger resting against the bezel has no room to finish the swipe.
				if (pointer === null || (atEdge && now - lastTime > 32)) {
					const decay = Math.exp(-dt / 220);
					x += vx * 220 * (1 - decay);
					y += vy * 220 * (1 - decay);
					vx *= decay;
					vy *= decay;
					if (Math.abs(vx) + Math.abs(vy) < 0.00004) vx = vy = 0;
				}
				lens.stretch *= Math.exp(-dt / 100);
				if (lens.stretch < 0.002) lens.stretch = 0;
			}
			if (pointer !== null) positionLens();
			draw(x, y, wave, lens, pulses);
			if (lens.strength) {
				rim.style.transform = `translate(${((lens.x - 0.5) * 100) / 0.288}%, ${((lens.y - 0.5) * 125) / 0.288}%) rotate(${lens.angle}rad) scale(${lens.strength * (1 + lens.stretch)},${lens.strength / (1 + lens.stretch * 0.6)})`;
			}
			rim.style.opacity = String(lens.strength);
			ready = true;
			if (
				(playing && (pointer === null || (atEdge && (vx || vy)))) ||
				lens.stretch ||
				pulses.length > 0
			)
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
				pulses.length = 0;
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
		const observer = new ResizeObserver(() => {
			if (pointer !== null) {
				bounds = orb.getBoundingClientRect();
				safe = dragArea.getBoundingClientRect();
			}
			resize();
		});
		observer.observe(dragArea);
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
	// Ease the glass toward the visible edge without limiting the rotation gesture.
	function insetCenter(value: number, low: number, high: number, radius: number) {
		const gap = radius + 4;
		const room = (high - low) / 2 - gap;
		if (room <= 0) return (low + high) / 2;
		const ease = Math.min(room, radius * 0.4);
		const distance = Math.min(value - low, high - value);
		if (distance >= gap + ease) return value;
		const inset = gap + ease * Math.exp((distance - gap) / ease);
		return value < (low + high) / 2 ? low + inset : high - inset;
	}
	function positionLens() {
		const view = window.visualViewport;
		const left = Math.max(safe.left, view?.offsetLeft ?? 0);
		const top = Math.max(safe.top, view?.offsetTop ?? 0);
		const right = Math.min(safe.right, view ? view.offsetLeft + view.width : innerWidth);
		const bottom = Math.min(safe.bottom, view ? view.offsetTop + view.height : innerHeight);
		const radius = bounds.width * 0.144;
		const long = radius * (1 + lens.stretch);
		const short = radius / (1 + lens.stretch * 0.6);
		const cos = Math.cos(lens.angle),
			sin = Math.sin(lens.angle);
		const rx = Math.hypot(long * cos, short * sin);
		const ry = Math.hypot(long * sin, short * cos);
		lens.x = (insetCenter(lastX, left, right, rx) - bounds.left) / bounds.width;
		lens.y = (insetCenter(lastY, top, bottom, ry) - bounds.top) / bounds.height;
	}
	function track(event: PointerEvent) {
		lastTime = event.timeStamp;
		lastX = event.clientX;
		lastY = event.clientY;
		render();
	}
	function start(event: PointerEvent) {
		keyboard = false;
		if (!ready || pointer !== null || event.button !== 0 || !event.isPrimary) return;
		const target = event.target;
		if (!(target instanceof HTMLCanvasElement)) {
			if (
				!(target instanceof HTMLElement) ||
				(target !== event.currentTarget && target.tagName !== 'HEADER') ||
				event.pointerType !== 'touch' ||
				about.matches(':popover-open')
			)
				return;
		}
		target.setPointerCapture(event.pointerId);
		atEdge = false;
		pointer = event.pointerId;
		bounds = orb.getBoundingClientRect();
		safe = dragArea.getBoundingClientRect();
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
		atEdge =
			event.pointerType === 'touch' &&
			travel >= 6 &&
			((dx < 0 && event.clientX <= 12) ||
				(dx > 0 && event.clientX >= innerWidth - 12) ||
				(dy < 0 && event.clientY <= 12) ||
				(dy > 0 && event.clientY >= innerHeight - 12));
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
			// Keep rapid clicks independent while bounding the work per strand.
			if (pulses.length >= 6) pulses.shift();
			pulses.push({
				x: (lastX - bounds.left) / bounds.width,
				y: (lastY - bounds.top) / bounds.height,
				age: 0
			});
		}
		if (!atEdge && (event.type !== 'pointerup' || travel < 6 || event.timeStamp - lastTime > 75))
			vx = vy = 0;
		atEdge = false;
		render();
	}
	function turn(event: KeyboardEvent) {
		if (['Enter', ' ', 'Escape'].includes(event.key)) keyboard = true;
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

<main
	bind:this={stage}
	class:keyboard
	onpointerdown={start}
	onpointermove={drag}
	onpointerup={finish}
	onpointercancel={finish}
	onlostpointercapture={finish}
>
	<div class="safe-area" bind:this={dragArea}></div>
	<header class:fontReady bind:clientHeight={headerHeight}>
		<h1>Ólafur Bjarki</h1>
		<button popovertarget="bio">
			<span>About</span><span>Close</span>
		</button>
	</header>
	<div class="orb" class:unavailable bind:this={orb}>
		{#key gpu}
			<canvas
				use:scene
				class:ready
				aria-label="A sphere with flowing lines of light. Drag or use arrow keys to rotate. Press Space to pause or resume."
			></canvas>
		{/key}
		<div class="rim" bind:this={rim}></div>
	</div>
	<section
		popover="auto"
		id="bio"
		style:--header={headerHeight + 'px'}
		class:textOnly={photoFailed}
		bind:this={about}
		aria-label="About Ólafur Bjarki"
		ontoggle={aboutChanged}
	>
		<div class="copy" bind:this={copy}>
			{#if !photoFailed}
				<button
					bind:this={thumbnail}
					class="portrait"
					class:pressed={pressingPhoto}
					onpointerdown={(event) => (pressingPhoto = event.pointerType === 'touch')}
					onpointerup={() => (pressingPhoto = false)}
					onpointercancel={() => (pressingPhoto = false)}
					onlostpointercapture={() => (pressingPhoto = false)}
					aria-label="Enlarge portrait"
					aria-haspopup="dialog"
					onclick={enlarge}
				>
					<img
						src={portrait}
						width="1600"
						height="1067"
						loading="lazy"
						decoding="async"
						onerror={() => (photoFailed = true)}
						alt="Ólafur in profile beside a snow-covered road under a blue sky."
					/>
				</button>
			{/if}
			<div>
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
					>, sung in
					<a href="https://music.youtube.com/channel/UCRZreIpmPcDACs6TKnRXOmg">choirs</a>, performed
					<a href="https://www.improvisland.is/">improv</a>
					and published
					<a href="https://pure.qub.ac.uk/en/prizes/dafx-best-paper-award">research</a>.
				</p>
				<p>
					I explore <a href="https://x.com/olafurbogason/status/1638518966980157440"
						>human-computer interaction</a
					>, build <a href="https://hvaderibio.is">websites</a> and write
					<a href="https://github.com/multivac61/fod-oracle">tools for&nbsp;Nix</a>.
				</p>
			</div>
		</div>
		<dialog
			oncancel={(event) => {
				event.preventDefault();
				dismiss();
			}}
			bind:this={closeup}
			class:expanded={page.state.overlay === 'portrait'}
			aria-label="Portrait of Ólafur Bjarki"
		>
			<button aria-label="Close portrait" onclick={dismiss}>
				<span class="frame" bind:this={photoFrame}>
					<img
						src={portrait}
						width="1600"
						height="1067"
						loading="lazy"
						bind:this={fullPhoto}
						alt="Ólafur in profile in the blue evening light."
					/>
				</span>
			</button>
		</dialog>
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
		overflow: clip;
		--space: clamp(18px, 3.6vw, 64px);
		--edge: min(3.4vh, 36px);
	}
	.safe-area {
		position: absolute;
		inset: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
			env(safe-area-inset-left);
		pointer-events: none;
	}
	main:not(:has(:popover-open)) {
		touch-action: pinch-zoom;
	}
	@media (orientation: portrait) and (max-width: 600px) {
		.orb {
			translate: 0 min(3dvh, 26px);
		}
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
		overflow-wrap: anywhere;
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
	header button:active {
		opacity: 0.65;
	}

	.orb {
		width: auto;
		height: 100%;
		max-width: min(96vw, 64dvh);
		max-height: min(120vw, 80dvh);
		aspect-ratio: 4 / 5;
		position: relative;
		transition:
			opacity 200ms 65ms ease-out,
			transform 250ms cubic-bezier(0.23, 1, 0.32, 1);
		--still: url('../lib/sphere.svg?inline');
	}
	/* The illustration has different rings from the viewport-dependent canvas. */
	.orb.unavailable {
		background: var(--still) center / cover;
	}
	@media (scripting: none) {
		.orb {
			background: var(--still) center / cover;
		}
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
		user-select: none;
		-webkit-user-select: none;
	}
	canvas.ready {
		opacity: 1;
		pointer-events: auto;
	}
	@media (scripting: enabled) {
		header:not(.fontReady) {
			visibility: hidden;
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		header {
			transition: opacity 160ms cubic-bezier(0.23, 1, 0.32, 1);
		}
		canvas.ready {
			transition: opacity 200ms cubic-bezier(0.23, 1, 0.32, 1);
		}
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
		opacity: 0;
		transform: scale(0.96);
		transition:
			opacity 120ms ease-out,
			transform 200ms cubic-bezier(0.23, 1, 0.32, 1);
	}
	main:has(:popover-open) canvas.ready {
		pointer-events: none;
	}

	#bio {
		position: fixed;
		--top: calc(max(var(--edge), env(safe-area-inset-top)) + var(--header, 44px) + 16px);
		--bottom: max(var(--edge), env(safe-area-inset-bottom));
		inset: var(--top) env(safe-area-inset-right) var(--bottom) env(safe-area-inset-left);
		margin: auto;
		width: min(89vw, 33rem);
		height: fit-content;
		max-height: calc(100dvh - var(--top) - var(--bottom));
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
			transform 140ms cubic-bezier(0.23, 1, 0.32, 1),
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
	.portrait {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 1.7;
		cursor: zoom-in;
		margin-bottom: 1.15em;
		border-radius: 6px;
	}
	.portrait.pressed {
		opacity: 0.8;
	}
	.portrait img,
	dialog img {
		background: url('../lib/portrait-preview.jpg?inline') 50% 27% / cover;
	}
	.portrait img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: inherit;
		object-position: 50% 27%;
	}
	.portrait:focus-visible {
		outline: 1px solid currentColor;
		outline-offset: -2px;
	}
	main.keyboard dialog button:focus-visible img {
		outline: 1px solid currentColor;
		outline-offset: 3px;
	}
	dialog {
		/* Finish covering the thumbnail before revealing the second crop. */
		--cover: 80ms;
		--dismiss: 100ms;
		--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
		position: fixed;
		inset: 0;
		margin: 0;
		padding: 0;
		border: 0;
		width: 100%;
		height: 100dvh;
		max-width: none;
		max-height: none;
		overflow: hidden;
		background: transparent;
		color: #dedee2;
	}
	dialog::backdrop {
		background: black;
		opacity: 0;
		transition: opacity 100ms var(--ease-out) var(--dismiss);
	}
	dialog.expanded::backdrop {
		opacity: 1;
		transition: opacity var(--cover) var(--ease-out);
	}
	dialog button {
		width: 100%;
		height: 100%;
		cursor: zoom-out;
	}
	.frame {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		grid-template-columns: minmax(0, 1fr);
		pointer-events: none;
	}
	dialog img {
		width: min(86vw, calc(84dvh * 1600 / 1067));
		height: auto;
		border-radius: 6px;
		opacity: 0;
		transition: opacity var(--dismiss) var(--ease-out);
	}
	@media (orientation: portrait) and (max-width: 899px) {
		dialog img {
			width: min(94vw, 60dvh);
			aspect-ratio: 4 / 5;
			object-fit: cover;
			object-position: 38% center;
		}
	}
	dialog.expanded img {
		opacity: 1;
		transition: opacity 200ms var(--ease-out) var(--cover);
	}
	@starting-style {
		dialog.expanded::backdrop,
		dialog.expanded img {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		main:not(.keyboard) #bio:has(dialog[open]) .portrait img {
			opacity: 0;
			transition: none;
		}
		main:not(.keyboard) dialog::backdrop {
			transition: opacity 160ms 40ms var(--ease-out);
		}
		main:not(.keyboard) dialog.expanded::backdrop {
			transition: opacity 200ms var(--ease-out);
		}
		main:not(.keyboard) .frame {
			--width: min(86vw, calc(84dvh * 1600 / 1067));
			--height: calc(var(--width) * 1067 / 1600);
			clip-path: var(--crop);
			transition: clip-path 200ms var(--ease-out);
		}
		main:not(.keyboard) dialog img {
			max-width: none;
			width: calc(var(--height) * 1600 / 1067);
			aspect-ratio: 1600 / 1067;
			opacity: 1;
			transform: var(--origin);
			transition: transform 200ms var(--ease-out);
		}
		main:not(.keyboard) dialog.expanded .frame {
			clip-path: inset(calc(50% - var(--height) / 2) calc(50% - var(--width) / 2) round 6px);
			transition-duration: 250ms;
		}
		main:not(.keyboard) dialog.expanded img {
			/* Keep the face at 38% of the visible window. */
			transform: translateX(calc((100% - var(--width)) * 0.12));
			transition-duration: 250ms;
		}
		@media (orientation: portrait) and (max-width: 899px) {
			main:not(.keyboard) .frame {
				--width: min(94vw, 60dvh);
				--height: calc(var(--width) * 1.25);
			}
		}
		@starting-style {
			main:not(.keyboard) dialog.expanded .frame {
				clip-path: var(--crop);
			}
			main:not(.keyboard) dialog.expanded img {
				transform: var(--origin);
			}
		}
	}
	#bio p:first-of-type {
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
	@media (max-height: 680px) {
		.portrait {
			aspect-ratio: 2.4;
		}
	}
	@media (min-width: 900px), (orientation: landscape) and (max-height: 560px) {
		#bio {
			width: min(
				89vw,
				72rem,
				calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 32px)
			);
		}
		.copy {
			display: grid;
			grid-template-columns: 1.08fr 1fr;
			gap: clamp(24px, 5vw, 80px);
			align-items: center;
		}
		.portrait {
			position: sticky;
			top: 0;
			bottom: 0;
			max-height: calc(100dvh - var(--top) - var(--bottom) - 8px);
			margin-bottom: 0;
			aspect-ratio: 1600/1067;
		}
	}
	#bio.textOnly {
		width: min(89vw, 33rem);
	}
	.textOnly .copy {
		display: block;
	}
	main.keyboard :is(.orb, #bio, dialog, dialog img),
	main.keyboard dialog::backdrop {
		transition: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.orb,
		main:has(:popover-open) .orb,
		#bio,
		#bio:popover-open {
			transition: none;
		}
	}
</style>
