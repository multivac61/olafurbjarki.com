const { sin, cos, PI } = Math;

export function renderer(canvas: HTMLCanvasElement) {
	const output = canvas.getContext('2d');
	if (!output) return;

	// Average four samples per pixel where fine arcs converge. Bound the
	// extra surface on large displays, which already render above CSS size.
	const buffer = document.createElement('canvas');
	const context = buffer.getContext('2d');
	const inks = ['#f00', '#0f0', '#00f'];

	return {
		draw(x: number, y: number, wave = 0) {
			const ctx = context && canvas.width <= 1280 ? context : output;
			const scale = ctx === output ? 1 : 2;
			const surface = ctx.canvas;
			if (surface.width !== canvas.width * scale || surface.height !== canvas.height * scale) {
				surface.width = canvas.width * scale;
				surface.height = canvas.height * scale;
			}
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
			ctx.fillStyle = '#000';
			ctx.fillRect(0, 0, surface.width, surface.height);
			ctx.save();
			ctx.translate(surface.width * 0.49, radius * 1.09);
			ctx.scale(radius, radius);
			ctx.globalCompositeOperation = 'lighter';
			ctx.lineWidth = 0.58 / count;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';

			const rings = new Path2D();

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
				const phase = i * 2.4 + x;
				const fall = loose * (0.88 + 0.12 * cos(phase));
				const tipX = 0.98 - loose * (0.64 + 0.64 * sin(phase));
				const tipY = 0.52 + 0.99 * Math.sqrt(fall) + 0.07 * sin(phase) * loose;
				const end = arc * (1 - loose * (0.27 + 0.23 * sin(phase)));
				const steps = Math.ceil((arc + end) * 96);
				for (let j = 0; j <= steps; j++) {
					const t = -arc + ((arc + end) * j) / steps;
					const u = r * sin(t);
					// Fade the waves toward the horizon to preserve the round silhouette.
					const front = r * height * cos(t) + pole * depth;
					const ripple =
						0.014 * sin(13 * u + latitude * 5 - wave) +
						0.006 * sin(21 * u - 3 * latitude + wave * 1.4);
					const v = r * depth * cos(t) - pole * height + r * front * ripple;
					let px = u * horizontal - v * vertical;
					let py = u * vertical + v * horizontal;
					// Let the lower strokes peel away, then hook back at their tips.
					if (loose > 0) {
						const start = Math.min(0.76, arc);
						const s = Math.max(0, (t + start) / (end + start));
						const blend = loose * (2 - loose) * s * s;
						px += blend * (tipX - px - (1 - s) * 0.46);
						py += blend * (tipY - py + (1 - s) * (0.68 + s * 0.68));
					}
					if (j === 0) rings.moveTo(px, py);
					else rings.lineTo(px, py);
				}
			}
			// Draw one set of latitude arcs per channel. Overlaps add to white.
			inks.forEach((color, channel) => {
				const offset = ((channel - 1) * 4.7) / Math.max(68, count);
				ctx.save();
				ctx.translate(offset, offset * 0.92);
				ctx.strokeStyle = color;
				ctx.stroke(rings);
				ctx.restore();
			});
			ctx.restore();
			if (ctx !== output) {
				output.imageSmoothingEnabled = true;
				output.imageSmoothingQuality = 'high';
				output.drawImage(surface, 0, 0, canvas.width, canvas.height);
			}
		}
	};
}
