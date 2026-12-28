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

// Expand each segment into a strip. Shared tangents keep the joins closed.
// Distance in physical pixels gives the edges a one-pixel antialiasing ramp.
const vertex = `#version 300 es
layout(location=4) in float corner;
layout(location=0) in vec3 prevPoint;
layout(location=1) in vec3 startPoint;
layout(location=2) in vec3 endPoint;
layout(location=3) in vec3 nextPoint;
uniform vec2 resolution;
uniform float offset;
uniform float halfWidth;
out float edge;
void main(){
 if(endPoint.z>0.5){gl_Position=vec4(2.,2.,0.,1.); edge=0.;return;}
 vec2 a=startPoint.xy, b=endPoint.xy;
 bool first=corner<2.;
 vec2 before=startPoint.z>0.5?a:prevPoint.xy;
 vec2 after=nextPoint.z>0.5?b:nextPoint.xy;
 vec2 delta=first?b-before:after-a;
 vec2 normal=vec2(-delta.y,delta.x)/max(length(delta),0.000001);
 edge=(mod(corner,2.)==0.?-1.:1.)*(halfWidth+0.5);
 vec2 pos=(first?a:b)+vec2(offset,offset*0.92);
 vec2 pixel=resolution.x*(vec2(0.49,0.4905)+0.45*pos)+normal*edge;
 gl_Position=vec4(pixel/resolution*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
in float edge;
uniform float halfWidth;
uniform vec3 ink;
out vec4 color;
void main(){
 color=vec4(ink*clamp(halfWidth+0.5-abs(edge),0.,1.),1.);
}`;

export function gpuStrokes(canvas: HTMLCanvasElement) {
	const gl = canvas.getContext('webgl2', {
		alpha: false,
		antialias: false,
		depth: false,
		powerPreference: 'low-power',
		failIfMajorPerformanceCaveat: true
	});
	if (!gl) return;
	const program = gl.createProgram();
	if (!program) return;
	for (const [type, source] of [
		[gl.VERTEX_SHADER, vertex],
		[gl.FRAGMENT_SHADER, fragment]
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		gl.deleteShader(shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
	gl.useProgram(program);
	const corners = gl.createBuffer();
	if (!corners) return;
	gl.bindBuffer(gl.ARRAY_BUFFER, corners);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 2, 3]), gl.STATIC_DRAW);
	gl.enableVertexAttribArray(4);
	gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 0, 0);
	const buffer = gl.createBuffer();
	if (!buffer) return;
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	for (let i = 0; i < 4; i++) {
		gl.enableVertexAttribArray(i);
		gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 12, 12 * i);
		gl.vertexAttribDivisor(i, 1);
	}
	gl.enable(gl.BLEND);
	gl.blendFunc(gl.ONE, gl.ONE);
	const uniform = (name: string) => gl.getUniformLocation(program, name);
	const resolution = uniform('resolution'),
		halfWidth = uniform('halfWidth'),
		ink = uniform('ink'),
		offset = uniform('offset');
	return (points: Float32Array, length: number, width: number, split: number) => {
		gl.viewport(0, 0, canvas.width, canvas.height);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.uniform2f(resolution, canvas.width, canvas.height);
		gl.uniform1f(halfWidth, width * canvas.width * 0.225);
		// Pad both ends for the tangent lookups.
		points[length + 2] = 1;
		gl.bufferData(gl.ARRAY_BUFFER, points, gl.STREAM_DRAW, 0, length + 3);
		for (let channel = 0; channel < 3; channel++) {
			gl.uniform1f(offset, (channel - 1) * split);
			gl.uniform3f(ink, +(channel === 0), +(channel === 1), +(channel === 2));
			gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, length / 3 - 2);
		}
	};
}
