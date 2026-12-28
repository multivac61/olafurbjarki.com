// Each point carries a start flag so unrelated strands can share one buffer.
export function canvasStrokes(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d', { alpha: false });
	if (!ctx) return;
	return (points: Float32Array, length: number, width: number, split: number) => {
		const radius = canvas.width * 0.45;
		const rings = new Path2D();
		for (let i = 3; i < length; i += 3) {
			if (points[i + 2]) rings.moveTo(points[i], points[i + 1]);
			else rings.lineTo(points[i], points[i + 1]);
		}
		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.save();
		ctx.translate(canvas.width * 0.49, radius * 1.09);
		ctx.scale(radius, radius);
		ctx.globalCompositeOperation = 'lighter';
		ctx.lineWidth = width;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		['#f00', '#0f0', '#00f'].forEach((color, channel) => {
			const offset = (channel - 1) * split;
			ctx.save();
			ctx.translate(offset, offset * 0.92);
			ctx.strokeStyle = color;
			ctx.stroke(rings);
			ctx.restore();
		});
		ctx.restore();
	};
}
