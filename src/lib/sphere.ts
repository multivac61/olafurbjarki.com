import { canvasStrokes, gpuStrokes } from './strokes';
const { sin, cos, PI } = Math;

// Interpolate one cycle so the ripple calculation stays below pixel precision.
const cycle = 2048;
const sine = Float32Array.from({ length: cycle + 1 }, (_, i) => sin((i * 2 * PI) / cycle));
function rippleSin(angle: number) {
	const phase = angle * (cycle / (2 * PI));
	const floor = Math.floor(phase);
	const i = floor & (cycle - 1);
	return sine[i] + (phase - floor) * (sine[i + 1] - sine[i]);
}

export type Lens = { x: number; y: number; strength: number; angle: number; stretch: number };
export type Pulse = { x: number; y: number; age: number };

export function renderer(canvas: HTMLCanvasElement, gpu: boolean) {
	const stroke = gpu ? gpuStrokes(canvas) : canvasStrokes(canvas);
	if (!stroke) return;
	// At most 62 rings with 54 samples per radian, plus endpoint padding.
	const points = new Float32Array(3 * (62 * 342 + 2));
	return {
		draw(x: number, y: number, wave: number, lens: Lens, pulses: readonly Pulse[]) {
			const surface = canvas;
			let length = 3;
			x += 0.08 * sin(wave * 0.37) + 0.05 * sin(wave * 0.19);
			y += 0.12 * sin(wave * 0.23);
			const radius = surface.width * 0.45;
			const count = Math.min(
				62,
				Math.max(30, Math.round((canvas.clientWidth || canvas.width) / 10))
			);
			const tilt = 0.74 + 0.32 * sin(y + 0.25 * sin(x));
			const roll = 0.26 + 0.23 * sin(x);
			const depth = sin(tilt),
				height = cos(tilt);
			const horizontal = cos(roll),
				vertical = sin(roll);
			// Bound chord error as the output resolution changes.
			const samples = Math.min(54, Math.max(32, Math.ceil(Math.sqrt(radius * 3))));
			const strength = lens.strength;
			const cx = (lens.x - 0.49) / 0.45;
			const cy = (lens.y * surface.height) / radius - 1.09;
			const size = 0.32 * strength;
			const ax = cos(lens.angle),
				ay = sin(lens.angle);
			const radiusX = size * (1 + lens.stretch),
				radiusY = size / (1 + lens.stretch * 0.6);
			const fronts = pulses.map(({ x, y, age }) => ({
				x: (x - 0.49) / 0.45,
				y: (y * canvas.height) / radius - 1.09,
				radius: age * 2.6,
				amplitude: 0.054 * (1 - age) ** 2
			}));

			for (let i = 1; i < count; i++) {
				const latitude = (PI * i) / count;
				const r = sin(latitude),
					pole = cos(latitude);
				// Clip each parallel where it crosses behind the silhouette.
				const horizon = (-pole * depth) / (r * height);
				if (horizon >= 1) break;
				const arc = Math.acos(Math.max(-1, horizon));
				const level = latitude / (PI - tilt);
				const loose = Math.max(0, (level - 0.6) / 0.4) * Math.min(1, arc * 2.5);
				const phase = i * 2.4 + x + 0.36 * sin(wave * (0.42 + 0.1 * sin(i)) + i);
				const fall = loose * (0.88 + 0.12 * cos(phase));
				const tipX = 0.98 - loose * (0.64 + 0.64 * sin(phase));
				const tipY =
					0.52 + (0.95 + 0.04 * sin(wave * 0.76 + i)) * Math.sqrt(fall) + 0.07 * sin(phase) * loose;
				const end = arc * (1 - loose * (0.27 + 0.23 * sin(phase)));
				const steps = Math.ceil((arc + end) * samples);
				// Rotate by the same angle for each sample instead of evaluating
				// both trigonometric functions thousands of times per frame.
				const step = (arc + end) / steps;
				const turnX = cos(step),
					turnY = sin(step);
				let u = -r * sin(arc),
					z = r * cos(arc);
				for (let j = 0; j <= steps; j++) {
					// Fade the waves toward the horizon to preserve the round silhouette.
					const front = z * height + pole * depth;
					const ripple =
						0.014 * rippleSin(13 * u + latitude * 5 - wave) +
						0.006 * rippleSin(21 * u - 3 * latitude + wave * 1.4);
					const v = z * depth - pole * height + r * front * ripple;
					let px = u * horizontal - v * vertical;
					let py = u * vertical + v * horizontal;
					// Let the lower strokes peel away, then hook back at their tips.
					if (loose > 0) {
						const t = -arc + step * j;
						const start = Math.min(0.76, arc);
						const s = Math.max(0, (t + start) / (end + start));
						const blend = loose * (2 - loose) * s * s;
						px += blend * (tipX - px - (1 - s) * 0.46);
						py += blend * (tipY - py + (1 - s) * (0.68 + s * 0.68));
					}
					for (let k = 0; k < fronts.length; k++) {
						const front = fronts[k];
						const dx = px - front.x,
							dy = py - front.y;
						const distance = Math.sqrt(dx * dx + dy * dy);
						const band = (distance - front.radius) * 8;
						if (Math.abs(band) < 3) {
							const displacement =
								(front.amplitude * band * Math.exp(-band * band * 0.5)) / Math.max(0.1, distance);
							px += dx * displacement;
							py += dy * displacement;
						}
					}
					// Refract the existing strands without sampling a second canvas.
					if (strength > 0) {
						const dx = px - cx,
							dy = py - cy;
						const d2 = ((dx * ax + dy * ay) / radiusX) ** 2 + ((dy * ax - dx * ay) / radiusY) ** 2;
						if (d2 < 1) {
							const bend = 0.65 * (1 - d2) ** 2;
							px += dx * bend;
							py += dy * bend;
						}
					}
					points[length++] = px;
					points[length++] = py;
					points[length++] = +(j === 0);
					const next = u * turnX + z * turnY;
					z = z * turnX - u * turnY;
					u = next;
				}
			}
			// Briefly align the channels once in a long drift cycle.
			const convergence = Math.max(0, sin(0.24 * wave)) ** 32;
			stroke(points, length, 0.58 / count, 0.069 * (1 - 0.995 * convergence));
		}
	};
}
