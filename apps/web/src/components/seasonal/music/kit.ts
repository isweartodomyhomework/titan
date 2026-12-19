/* The Christmas medley's instruments. Every sound is an oscillator or a
   burst of noise shaped on the spot: no samples, no files. Each instrument
   schedules its own short-lived nodes at a given time, and every envelope
   starts and ends at silence, so nothing clicks. Ported from the room music
   in jiaweing/portfolio-dex, keeping only what the carols play. */

import type { Rnd } from "./rand";

/** A MIDI note number's frequency in Hz */
export const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

interface Shared {
	impulse: AudioBuffer;
	noise: AudioBuffer;
}
const shared = new WeakMap<BaseAudioContext, Shared>();

function makeShared(ctx: BaseAudioContext): Shared {
	const sr = ctx.sampleRate;
	const noise = ctx.createBuffer(1, sr * 2, sr);
	const n = noise.getChannelData(0);
	for (let i = 0; i < n.length; i += 1) {
		n[i] = Math.random() * 2 - 1;
	}
	// A soft room: decaying noise that darkens as it fades
	const len = Math.floor(sr * 2.6);
	const impulse = ctx.createBuffer(2, len, sr);
	for (let c = 0; c < 2; c += 1) {
		const d = impulse.getChannelData(c);
		let z = 0;
		for (let i = 0; i < len; i += 1) {
			const x = i / len;
			z += (0.55 - 0.45 * x) * (Math.random() * 2 - 1 - z);
			const pre = Math.min(1, i / (sr * 0.012));
			d[i] = z * pre * (1 - x) ** 2.6;
		}
	}
	return { impulse, noise };
}

export interface ChannelOptions {
	/** Echo send, 0 to 1 */
	dly?: number;
	gain?: number;
	highpass?: number;
	lowpass?: number;
	pan?: number;
	/** Reverb send, 0 to 1 */
	rev?: number;
}

export interface EnvOptions {
	gain?: number;
	pan?: number;
}

export interface BellOptions extends EnvOptions {
	bright?: number;
	decay?: number;
	index?: number;
	ratio?: number;
}

export interface PadOptions extends EnvOptions {
	attack?: number;
	cutoff?: number;
	release?: number;
}

/** The medley's sound world: a mix bus with a room and a ping-pong echo */
export class Kit {
	readonly ctx: BaseAudioContext;
	readonly rnd: Rnd;
	/** The medley's own fader, under the engine's volume */
	readonly fade: GainNode;
	private readonly dry: GainNode;
	private readonly revIn: GainNode;
	private readonly dlyIn: GainNode;
	private readonly delayL: DelayNode;
	private readonly delayR: DelayNode;
	private readonly sh: Shared;
	private readonly nodes: AudioNode[] = [];

	constructor(ctx: BaseAudioContext, out: AudioNode, rnd: Rnd) {
		this.ctx = ctx;
		this.rnd = rnd;
		let sh = shared.get(ctx);
		if (!sh) {
			sh = makeShared(ctx);
			shared.set(ctx, sh);
		}
		this.sh = sh;

		this.fade = this.keep(ctx.createGain());
		this.fade.connect(out);
		this.dry = this.keep(ctx.createGain());
		this.dry.connect(this.fade);

		this.revIn = this.keep(ctx.createGain());
		const verb = this.keep(ctx.createConvolver());
		verb.buffer = sh.impulse;
		const revOut = this.keep(ctx.createGain());
		revOut.gain.value = 0.9;
		this.revIn.connect(verb).connect(revOut).connect(this.fade);

		// A ping-pong echo, darkening on every repeat
		this.dlyIn = this.keep(ctx.createGain());
		this.delayL = this.keep(ctx.createDelay(2));
		this.delayR = this.keep(ctx.createDelay(2));
		const fb = this.keep(ctx.createGain());
		fb.gain.value = 0.34;
		const tone = this.keep(ctx.createBiquadFilter());
		tone.type = "lowpass";
		tone.frequency.value = 3200;
		const panL = this.keep(ctx.createStereoPanner());
		const panR = this.keep(ctx.createStereoPanner());
		panL.pan.value = -0.7;
		panR.pan.value = 0.7;
		this.dlyIn.connect(this.delayL);
		this.delayL.connect(panL).connect(this.fade);
		this.delayL.connect(this.delayR);
		this.delayR.connect(panR).connect(this.fade);
		this.delayR.connect(fb).connect(tone).connect(this.delayL);
		panL.connect(this.revIn);
		panR.connect(this.revIn);
		this.setDelay(0.6);
	}

	private keep<T extends AudioNode>(node: T): T {
		this.nodes.push(node);
		return node;
	}

	setDelay(seconds: number) {
		this.delayL.delayTime.value = seconds;
		this.delayR.delayTime.value = seconds;
	}

	/** A mixer strip: level, filter, pan and sends */
	channel(o: ChannelOptions = {}): GainNode {
		const c = this.ctx;
		const input = this.keep(c.createGain());
		input.gain.value = o.gain ?? 1;
		let tail: AudioNode = input;
		if (o.highpass) {
			tail = tail.connect(this.keep(this.filter("highpass", o.highpass, 0.5)));
		}
		if (o.lowpass) {
			tail = tail.connect(this.keep(this.filter("lowpass", o.lowpass, 0.4)));
		}
		const pan = this.keep(c.createStereoPanner());
		pan.pan.value = o.pan ?? 0;
		tail.connect(pan);
		pan.connect(this.dry);
		if (o.rev) {
			const s = this.keep(c.createGain());
			s.gain.value = o.rev;
			pan.connect(s).connect(this.revIn);
		}
		if (o.dly) {
			const s = this.keep(c.createGain());
			s.gain.value = o.dly;
			pan.connect(s).connect(this.dlyIn);
		}
		return input;
	}

	disconnect() {
		for (const n of this.nodes) {
			n.disconnect();
		}
	}

	/* ---------- Instruments ---------- */

	/** Electric piano: a sine bent by its own twin, warm and bell-edged */
	ep(
		ch: AudioNode,
		t: number,
		m: number,
		len: number,
		vel = 0.7,
		o: EnvOptions = {}
	) {
		const f = mtof(m);
		const g = this.amp(ch, o.pan);
		const peak = (o.gain ?? 0.1) * vel;
		const stop = this.hold(g.gain, t, peak, 0.004, 0.3, 1.4, len, 0.45);
		const car = this.osc("sine", f, t, stop);
		const mod = this.osc("sine", f, t, stop);
		const depth = this.ctx.createGain();
		const idx = f * (0.5 + vel * 0.9) * (m > 76 ? 0.5 : 1);
		depth.gain.setValueAtTime(idx, t);
		depth.gain.setTargetAtTime(idx * 0.12, t, 0.22);
		mod.connect(depth).connect(car.frequency);
		// The tine's little ping
		const tine = this.osc("sine", f * 7.02, t, t + 0.4);
		const tg = this.ctx.createGain();
		this.strike(tg.gain, t, 0.12 * vel, 0.002, 0.18);
		tine.connect(tg).connect(g);
		car.connect(g);
	}

	/** FM bell: celesta at ratio 4, chimes at about 1.4 */
	bell(ch: AudioNode, t: number, m: number, o: BellOptions = {}) {
		const f = mtof(m);
		const g = this.amp(ch, o.pan);
		const stop = this.strike(g.gain, t, o.gain ?? 0.06, 0.003, o.decay ?? 1.4);
		const car = this.osc("sine", f, t, stop);
		const mod = this.osc("sine", f * (o.ratio ?? 4), t, stop);
		const depth = this.ctx.createGain();
		depth.gain.setValueAtTime(f * (o.index ?? 1.2), t);
		depth.gain.setTargetAtTime(0, t, o.bright ?? 0.08);
		mod.connect(depth).connect(car.frequency);
		car.connect(g);
	}

	/** Soft held chord: detuned saw pairs under a gentle low-pass */
	pad(
		ch: AudioNode,
		t: number,
		notes: readonly number[],
		len: number,
		o: PadOptions = {}
	) {
		for (const m of notes) {
			const g = this.amp(ch, o.pan);
			const stop = this.hold(
				g.gain,
				t,
				o.gain ?? 0.02,
				o.attack ?? 1.2,
				1,
				0.1,
				len,
				o.release ?? 1.8
			);
			const lp = this.filter("lowpass", o.cutoff ?? 1100, 0.5);
			lp.connect(g);
			for (const cents of [-7, 7]) {
				const s = this.osc("sawtooth", mtof(m), t, stop);
				s.detune.value = cents;
				s.connect(lp);
			}
		}
	}

	bass(ch: AudioNode, t: number, m: number, len: number, vel = 0.8) {
		const f = mtof(m);
		const g = this.amp(ch);
		const stop = this.hold(g.gain, t, 0.16 * vel, 0.01, 0.55, 0.6, len, 0.09);
		const lp = this.filter("lowpass", 520, 0.6);
		lp.connect(g);
		this.osc("sine", f, t, stop).connect(lp);
		const tg = this.ctx.createGain();
		tg.gain.value = 0.35;
		this.osc("triangle", f, t, stop).connect(tg).connect(lp);
	}

	/** Sleigh-bell shimmer: a quick spray of tiny metallic noise rings */
	jingle(ch: AudioNode, t: number, vel = 0.5, spread = 0.06) {
		const r = this.rnd;
		const count = 4 + Math.floor(r() * 4);
		for (let i = 0; i < count; i += 1) {
			const at = t + r() * spread;
			const g = this.amp(ch, r() * 0.8 - 0.4);
			const stop = this.strike(
				g.gain,
				at,
				0.05 * vel,
				0.001,
				0.07 + r() * 0.08
			);
			this.noiseSrc(at, stop)
				.connect(this.filter("bandpass", 5200 + r() * 4200, 14))
				.connect(g);
		}
	}

	/* ---------- Building blocks ---------- */

	private osc(type: OscillatorType, freq: number, t: number, stop: number) {
		const o = this.ctx.createOscillator();
		o.type = type;
		o.frequency.setValueAtTime(freq, t);
		o.start(t);
		o.stop(stop);
		return o;
	}

	private amp(dest: AudioNode, pan?: number) {
		const g = this.ctx.createGain();
		g.gain.value = 0;
		if (pan) {
			const p = this.ctx.createStereoPanner();
			p.pan.value = pan;
			g.connect(p).connect(dest);
		} else {
			g.connect(dest);
		}
		return g;
	}

	/** White noise from the shared buffer */
	private noiseSrc(t: number, stop: number) {
		const s = this.ctx.createBufferSource();
		s.buffer = this.sh.noise;
		s.loop = true;
		s.start(t, this.rnd() * 1.5);
		s.stop(stop);
		return s;
	}

	private filter(type: BiquadFilterType, freq: number, q = 0.7) {
		const f = this.ctx.createBiquadFilter();
		f.type = type;
		f.frequency.value = freq;
		f.Q.value = q;
		return f;
	}

	/** Attack to a peak, then fall away: a struck note. Returns its end. */
	private strike(
		p: AudioParam,
		t: number,
		peak: number,
		a: number,
		decay: number
	) {
		p.setValueAtTime(0, t);
		p.linearRampToValueAtTime(peak, t + a);
		p.setTargetAtTime(0, t + a, decay / 5);
		return t + a + decay * 1.25;
	}

	/** Attack, settle, hold, release: a held note. Returns its end. */
	private hold(
		p: AudioParam,
		t: number,
		peak: number,
		a: number,
		sustain: number,
		settle: number,
		len: number,
		r: number
	) {
		p.setValueAtTime(0, t);
		p.linearRampToValueAtTime(peak, t + a);
		p.setTargetAtTime(peak * sustain, t + a, settle / 3);
		p.setTargetAtTime(0, t + Math.max(len, a), r / 6);
		return t + Math.max(len, a) + r * 1.25;
	}
}
