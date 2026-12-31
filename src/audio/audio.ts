// 효과음과 공장 배경음: 파일 없이 WebAudio로 합성한다
import type { Sim } from '../sim/sim';

export type Sfx =
  | 'click'
  | 'open'
  | 'close'
  | 'place'
  | 'road'
  | 'demolish'
  | 'built'
  | 'broken'
  | 'fixed'
  | 'money'
  | 'order'
  | 'error'
  | 'good'
  | 'alarm'
  | 'fanfare';

class Audio {
  private ac: AudioContext | null = null;
  private out!: GainNode;
  private amb!: GainNode;
  private hum!: { g: GainNode; f: BiquadFilterNode };
  private roar!: { g: GainNode; f: BiquadFilterNode };
  private noise!: AudioBuffer;
  private sfx = 0.6;
  private ambV = 0.35;
  private last: Partial<Record<Sfx, number>> = {};
  private clankAt = 0;

  /** 브라우저 정책상 첫 클릭 뒤에만 소리를 만들 수 있다 */
  unlock() {
    if (this.ac) {
      if (this.ac.state === 'suspended') void this.ac.resume();
      return;
    }
    try {
      this.ac = new AudioContext();
    } catch {
      return;
    }
    const ac = this.ac;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.connect(ac.destination);
    this.out = ac.createGain();
    this.out.connect(comp);
    this.amb = ac.createGain();
    this.amb.connect(comp);
    this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b = b * 0.96 + w * 0.04;
      d[i] = w * 0.35 + b * 3;
    }
    this.hum = this.loopNoise(150);
    this.roar = this.loopNoise(520);
    this.volume(this.sfx, this.ambV);
  }
  private loopNoise(freq: number) {
    const ac = this.ac!;
    const s = ac.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ac.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.amb);
    s.start();
    return { g, f };
  }
  volume(sfx: number, amb: number) {
    this.sfx = sfx;
    this.ambV = amb;
    if (!this.ac) return;
    this.out.gain.value = sfx * 0.7;
    this.amb.gain.value = amb;
  }

  /** 가동 상황과 확대 정도에 맞춰 공장 소음을 조절한다 */
  mood(sim: Sim, run: boolean, zoom: number) {
    const ac = this.ac;
    if (!ac) return;
    const near = Math.min(1, 9 / zoom);
    let act = 0;
    let fire = 0;
    for (const f of sim.s.facs) {
      act += f.util;
      if (f.type === 'eaf' || f.type === 'bof' || f.type === 'bf1' || f.type === 'bf2') fire += f.util;
    }
    const t = ac.currentTime;
    const on = run && this.ambV > 0 ? 1 : 0;
    this.hum.g.gain.setTargetAtTime(on * Math.min(0.5, 0.05 + act * 0.035) * (0.4 + near * 0.6), t, 0.6);
    this.roar.g.gain.setTargetAtTime(on * Math.min(0.22, fire * 0.06) * near, t, 0.8);
    // 멀리서 들리는 쇳소리
    if (on && act > 0.5 && t > this.clankAt) {
      this.clankAt = t + 1.4 + Math.random() * 4.5;
      this.tone(420 + Math.random() * 900, 0.35, 'triangle', 0.035 * near, 0, this.amb, 0.985);
      if (Math.random() < 0.5) this.tone(180 + Math.random() * 120, 0.22, 'square', 0.016 * near, 0.05, this.amb);
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, at = 0, to: GainNode = this.out, bend = 1) {
    const ac = this.ac!;
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (bend !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * bend), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  private burst(freq: number, dur: number, vol: number, at = 0, q = 0.8, type: BiquadFilterType = 'bandpass') {
    const ac = this.ac!;
    const t = ac.currentTime + at;
    const s = ac.createBufferSource();
    s.buffer = this.noise;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  play(k: Sfx) {
    const ac = this.ac;
    if (!ac || this.sfx <= 0) return;
    // 같은 소리가 겹쳐 터지지 않게 한다
    const now = ac.currentTime;
    if (now - (this.last[k] ?? -9) < 0.06) return;
    this.last[k] = now;
    switch (k) {
      case 'click':
        this.burst(2400, 0.035, 0.35, 0, 1.4);
        this.tone(900, 0.04, 'square', 0.05);
        break;
      case 'open':
        this.tone(520, 0.07, 'triangle', 0.14);
        this.tone(780, 0.09, 'triangle', 0.12, 0.05);
        break;
      case 'close':
        this.tone(700, 0.06, 'triangle', 0.11);
        this.tone(470, 0.08, 'triangle', 0.1, 0.045);
        break;
      case 'place':
        this.burst(160, 0.28, 1.1, 0, 0.7, 'lowpass');
        this.tone(95, 0.24, 'sine', 0.4, 0, this.out, 0.55);
        this.tone(1250, 0.18, 'triangle', 0.09, 0.05, this.out, 0.97);
        break;
      case 'road':
        this.burst(700, 0.16, 0.5);
        this.burst(380, 0.2, 0.5, 0.07);
        break;
      case 'demolish':
        this.burst(260, 0.6, 1.3, 0, 0.5, 'lowpass');
        this.burst(1500, 0.35, 0.35, 0.04);
        this.tone(70, 0.45, 'sine', 0.4, 0, this.out, 0.5);
        break;
      case 'built':
        for (const [i, f] of [392, 523, 659, 784].entries()) this.tone(f, 0.26, 'triangle', 0.15, i * 0.085);
        break;
      case 'broken':
        this.burst(300, 0.4, 1, 0, 0.6, 'lowpass');
        for (let i = 0; i < 3; i++) this.tone(i % 2 ? 440 : 620, 0.16, 'square', 0.07, 0.12 + i * 0.17);
        break;
      case 'fixed':
        this.burst(3000, 0.06, 0.4, 0, 4);
        this.burst(3400, 0.06, 0.4, 0.11, 4);
        this.tone(660, 0.18, 'triangle', 0.12, 0.2);
        break;
      case 'money':
        this.tone(1320, 0.09, 'square', 0.06);
        this.tone(1760, 0.24, 'triangle', 0.14, 0.06);
        break;
      case 'order':
        this.tone(740, 0.13, 'sine', 0.15);
        this.tone(988, 0.22, 'sine', 0.13, 0.11);
        break;
      case 'error':
        this.tone(210, 0.13, 'square', 0.09);
        this.tone(160, 0.22, 'square', 0.09, 0.12);
        break;
      case 'good':
        for (const [i, f] of [523, 659, 988].entries()) this.tone(f, 0.24, 'triangle', 0.14, i * 0.08);
        break;
      case 'alarm':
        for (let i = 0; i < 4; i++) this.tone(i % 2 ? 560 : 780, 0.24, 'sawtooth', 0.075, i * 0.23);
        break;
      case 'fanfare':
        for (const [i, f] of [523, 523, 523, 698, 659, 698, 784].entries()) {
          const at = [0, 0.13, 0.26, 0.39, 0.62, 0.75, 0.92][i];
          this.tone(f, i === 6 ? 0.8 : 0.2, 'triangle', 0.17, at);
          this.tone(f / 2, i === 6 ? 0.8 : 0.2, 'square', 0.04, at);
        }
        break;
    }
  }
}

export const audio = new Audio();
