// The WebGL shader that flame-renderer.ts draws the streak flames with.

export const VERTEX =
	"attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

export const FRAGMENT = `
precision highp float;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uTime;
uniform float uSeed;
uniform vec3 uColor;
uniform float uHeight;
uniform float uSpeed;
uniform float uPower;
uniform float uSparks;
uniform float uLight;

float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
	return mix(
		mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
		mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
		f.y
	);
}

float fbm(vec2 p) {
	float sum = 0.0;
	float amp = 0.5;
	for (int i = 0; i < 3; i++) {
		sum += amp * noise(p);
		p = mat2(1.6, -1.2, 1.2, 1.6) * p + 7.3;
		amp *= 0.5;
	}
	return sum / 0.875;
}

void main() {
	// Avatar space: its centre is 0,0 and its rim is 1 away, y up.
	vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;
	float t = uTime;
	float top = 1.0 + uHeight;
	float u = clamp(p.y / top, 0.0, 1.3);

	// The flame leans slowly as a whole and its upper part wavers.
	float lean = (noise(vec2(t * 0.45 + uSeed, 1.7)) - 0.5) * 0.5;
	float waver = (noise(vec2(p.y * 1.1 - t * uSpeed * 0.8, uSeed + 9.0)) - 0.5) * 0.45;
	float x = p.x - (lean + waver) * u * u * (0.45 + uHeight * 0.4);

	// An egg round the avatar: a ring a little wider than it below the
	// middle, drawn out upwards and narrowing above it. "shape" is how far
	// inside the egg a point is.
	float rim = 1.16;
	float stretch = top / rim;
	vec2 egg = vec2(x * (1.0 + 0.75 * u * u), p.y > 0.0 ? p.y / stretch : p.y);
	float shape = rim - length(egg);

	// Rising noise, bent by a slower one, tears the egg into tongues: calm
	// at the base, ragged at the top.
	vec2 q = vec2(x * 2.0 + uSeed * 3.1, p.y * 0.85 - t * uSpeed);
	q += (fbm(q * 0.5 + vec2(4.0, -t * 0.3)) - 0.5) * 0.8;
	float n = fbm(q);
	float heat = shape + (n - 0.5) * mix(0.22, 1.1, min(u, 1.0));
	// Nothing round the lower half of the avatar or at the canvas edges.
	float lower = smoothstep(-0.72, 0.05, p.y);
	heat *= lower;
	heat -= smoothstep(2.8, 3.15, p.y) + smoothstep(1.55, 1.85, abs(p.x));

	// Tip, body and core of the tier colour: deeper and redder where it is
	// cool, towards white where it is hot. A light page keeps more colour.
	vec3 tip = mix(pow(uColor, vec3(1.9)) * 0.92, pow(uColor, vec3(1.3)), uLight);
	vec3 mid = mix(uColor, pow(uColor, vec3(1.12)), uLight);
	vec3 core = mix(pow(uColor, vec3(0.4)), vec3(1.0), mix(0.62, 0.38, uLight));
	vec3 color = mix(tip, mid, smoothstep(0.02, 0.3, heat));
	color = mix(color, core, smoothstep(0.28, 0.78, heat));
	float alpha = smoothstep(0.0, 0.14, heat);

	// A soft, steady glow of the colour round the fire, so it has no hard edge.
	float glow = smoothstep(-0.5, 0.06, shape) * lower * mix(0.2, 0.1, uLight);
	color = mix(mid, color, alpha);
	alpha = max(alpha, glow);

	// Embers: small bright points that leave the top of the flame and fade.
	float embers = 0.0;
	float size = max(0.04, 1.2 / uRadius);
	for (int i = 0; i < 6; i++) {
		float k = float(i);
		if (k >= uSparks) {
			break;
		}
		float clock = t * (0.38 + 0.17 * hash(vec2(k, uSeed))) + hash(vec2(uSeed, k + 3.0));
		float life = fract(clock);
		float born = floor(clock);
		float x0 = (hash(vec2(born, k + uSeed)) - 0.5) * 1.3;
		vec2 at = vec2(
			x0 * (1.0 - 0.35 * life) + sin(life * 5.0 + born) * 0.1 + lean * life,
			top * 0.72 + life * (top * 0.28 + 0.5)
		);
		float fade = smoothstep(0.0, 0.12, life) * pow(1.0 - life, 1.4);
		float r = size * (1.0 - 0.5 * life);
		embers += fade * (1.0 - smoothstep(r * 0.25, r, distance(p, at)));
	}
	embers = min(embers, 1.0);
	color = mix(color, core, embers);
	alpha = max(alpha, embers);

	alpha *= uPower;
	gl_FragColor = vec4(color * alpha, alpha);
}
`;

export const UNIFORMS = [
	"uCenter",
	"uRadius",
	"uTime",
	"uSeed",
	"uColor",
	"uHeight",
	"uSpeed",
	"uPower",
	"uSparks",
	"uLight",
] as const;
