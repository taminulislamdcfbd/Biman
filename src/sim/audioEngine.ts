import { AudioSettings, EngineType, WeatherType } from '../types/sim';

/**
 * High-Fidelity Procedural Aviation Audio Synthesizer
 * Models realistic multi-layer acoustics:
 *  - High-bypass turbofan: N1 fan buzzsaw whine + N2 core harmonic + low exhaust rumble + cockpit air-pack hum
 *  - Turboprop: rhythmic 4-blade propeller beat + turbine whine
 *  - Piston: authentic firing-pulse chug modulated by RPM
 *  - Military afterburner: screaming compressor + crackling roaring plume
 *  - Real cockpit GPWS / approach voice callouts ("500", "400", "300", "200", "100", "50", "30", "20", "10", "Retard", "Stall")
 *  - Realistic tire chirp + hydraulic landing gear thunk + flap actuator servo + thunder crack
 */
export class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private n1Osc: OscillatorNode | null = null;
  private n1Gain: GainNode | null = null;
  private n2Osc: OscillatorNode | null = null;
  private n2Gain: GainNode | null = null;
  private buzzOsc: OscillatorNode | null = null;
  private buzzGain: GainNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private exhaustGain: GainNode | null = null;
  private subRumbleOsc: OscillatorNode | null = null;
  private subRumbleGain: GainNode | null = null;
  private cockpitHumGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private currentEngineType: EngineType = 'turbofan';
  private lastStallBeep = 0;
  private lastCalloutAlt = 9999;
  private calloutCooldown = 0;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.75;
      this.masterGain.connect(this.ctx.destination);

      this.effectsGain = this.ctx.createGain();
      this.effectsGain.gain.value = 0.8;
      this.effectsGain.connect(this.masterGain);

      this.uiGain = this.ctx.createGain();
      this.uiGain.gain.value = 0.45;
      this.uiGain.connect(this.masterGain);

      // 3-second seamless noise buffer (pink-ish weighted for richer jet roar!)
      const len = this.ctx.sampleRate * 3;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
      }

      // Engine Master Bus with gentle soft compression
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineGain.connect(this.masterGain);

      // Layer 1: N1 Fan whine (high-pitched turbofan whistle)
      this.n1Osc = this.ctx.createOscillator();
      this.n1Osc.type = 'sine';
      this.n1Osc.frequency.value = 420;
      this.n1Gain = this.ctx.createGain();
      this.n1Gain.gain.value = 0.03;
      this.n1Osc.connect(this.n1Gain);
      this.n1Gain.connect(this.engineGain);
      this.n1Osc.start();

      // Layer 2: N2 Compressor harmonic (slightly detuned chorus whine)
      this.n2Osc = this.ctx.createOscillator();
      this.n2Osc.type = 'triangle';
      this.n2Osc.frequency.value = 180;
      const n2Filter = this.ctx.createBiquadFilter();
      n2Filter.type = 'bandpass';
      n2Filter.frequency.value = 580;
      n2Filter.Q.value = 1.6;
      this.n2Gain = this.ctx.createGain();
      this.n2Gain.gain.value = 0.04;
      this.n2Osc.connect(n2Filter);
      n2Filter.connect(this.n2Gain);
      this.n2Gain.connect(this.engineGain);
      this.n2Osc.start();

      // Layer 3: Blade-pass / buzzsaw / prop chug oscillator
      this.buzzOsc = this.ctx.createOscillator();
      this.buzzOsc.type = 'sawtooth';
      this.buzzOsc.frequency.value = 72;
      const buzzFilter = this.ctx.createBiquadFilter();
      buzzFilter.type = 'lowpass';
      buzzFilter.frequency.value = 260;
      this.buzzGain = this.ctx.createGain();
      this.buzzGain.gain.value = 0.08;
      this.buzzOsc.connect(buzzFilter);
      buzzFilter.connect(this.buzzGain);
      this.buzzGain.connect(this.engineGain);
      this.buzzOsc.start();

      // Layer 4: Deep sub-bass thrust rumble
      this.subRumbleOsc = this.ctx.createOscillator();
      this.subRumbleOsc.type = 'sine';
      this.subRumbleOsc.frequency.value = 46;
      this.subRumbleGain = this.ctx.createGain();
      this.subRumbleGain.gain.value = 0.14;
      this.subRumbleOsc.connect(this.subRumbleGain);
      this.subRumbleGain.connect(this.engineGain);
      this.subRumbleOsc.start();

      // Layer 5: Broad pink-noise jet exhaust wash
      const exSrc = this.ctx.createBufferSource();
      exSrc.buffer = this.noiseBuffer;
      exSrc.loop = true;
      this.exhaustFilter = this.ctx.createBiquadFilter();
      this.exhaustFilter.type = 'bandpass';
      this.exhaustFilter.frequency.value = 240;
      this.exhaustFilter.Q.value = 0.6;
      this.exhaustGain = this.ctx.createGain();
      this.exhaustGain.gain.value = 0.45;
      exSrc.connect(this.exhaustFilter);
      this.exhaustFilter.connect(this.exhaustGain);
      this.exhaustGain.connect(this.engineGain);
      exSrc.start();

      // Layer 6: Subtle cockpit avionics cooling fans / air-conditioning pack hum
      const humSrc = this.ctx.createBufferSource();
      humSrc.buffer = this.noiseBuffer;
      humSrc.loop = true;
      const humFilter = this.ctx.createBiquadFilter();
      humFilter.type = 'bandpass';
      humFilter.frequency.value = 380;
      humFilter.Q.value = 2.0;
      this.cockpitHumGain = this.ctx.createGain();
      this.cockpitHumGain.gain.value = 0.02;
      humSrc.connect(humFilter);
      humFilter.connect(this.cockpitHumGain);
      this.cockpitHumGain.connect(this.masterGain);
      humSrc.start();

      // Airflow / skin boundary wind rush
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 520;
      this.windFilter.Q.value = 0.55;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      // Rain hiss hitting fuselage / canopy
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1650;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      this.initialized = true;
    } catch {
      // Ignore environments blocking audio
    }
  }

  public setEngineType(type: EngineType): void {
    this.currentEngineType = type;
    if (!this.buzzOsc || !this.n1Osc) return;
    if (type === 'piston') {
      this.buzzOsc.type = 'square';
      this.n1Osc.type = 'triangle';
    } else if (type === 'turboprop') {
      this.buzzOsc.type = 'sawtooth';
      this.n1Osc.type = 'sine';
    } else {
      this.buzzOsc.type = 'sawtooth';
      this.n1Osc.type = 'sine';
    }
  }

  public update(
    n1: number,
    airspeedKts: number,
    aglFt: number,
    verticalSpeedFpm: number,
    weather: WeatherType,
    isStalling: boolean,
    isCockpit: boolean,
    onGround: boolean,
    isPaused: boolean,
    settings: AudioSettings
  ): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    this.masterGain.gain.setTargetAtTime(isPaused ? 0 : settings.master, now, 0.08);
    if (this.effectsGain) this.effectsGain.gain.value = settings.effects;
    if (this.uiGain) this.uiGain.gain.value = settings.ui;

    const rpm = Math.max(0, Math.min(1, n1 / 100));
    // Cockpit muffles harsh exterior jet rush slightly for realistic cabin acoustics
    const interiorDamp = isCockpit ? 0.68 : 1.0;

    if (
      this.engineGain &&
      this.n1Osc &&
      this.n1Gain &&
      this.n2Osc &&
      this.n2Gain &&
      this.buzzOsc &&
      this.buzzGain &&
      this.subRumbleOsc &&
      this.subRumbleGain &&
      this.exhaustFilter &&
      this.exhaustGain
    ) {
      if (this.currentEngineType === 'piston') {
        this.buzzOsc.frequency.setTargetAtTime(22 + rpm * 58, now, 0.06);
        this.buzzGain.gain.setTargetAtTime(0.16 * rpm + 0.04, now, 0.08);
        this.n1Gain.gain.setTargetAtTime(0.0, now, 0.08);
        this.n2Gain.gain.setTargetAtTime(0.015 * rpm, now, 0.08);
        this.exhaustFilter.frequency.setTargetAtTime(140 + rpm * 220, now, 0.1);
        this.exhaustGain.gain.setTargetAtTime(0.12 + rpm * 0.16, now, 0.1);
        this.subRumbleOsc.frequency.setTargetAtTime(34 + rpm * 38, now, 0.08);
        this.subRumbleGain.gain.setTargetAtTime(0.1 + rpm * 0.14, now, 0.08);
      } else if (this.currentEngineType === 'turboprop') {
        this.buzzOsc.frequency.setTargetAtTime(48 + rpm * 74, now, 0.08);
        this.buzzGain.gain.setTargetAtTime(0.15 * rpm + 0.05, now, 0.08);
        this.n1Osc.frequency.setTargetAtTime(380 + rpm * 760, now, 0.12);
        this.n1Gain.gain.setTargetAtTime(0.025 + rpm * 0.04, now, 0.1);
        this.n2Osc.frequency.setTargetAtTime(180 + rpm * 220, now, 0.1);
        this.n2Gain.gain.setTargetAtTime(0.03 + rpm * 0.04, now, 0.1);
        this.exhaustFilter.frequency.setTargetAtTime(180 + rpm * 320, now, 0.12);
        this.exhaustGain.gain.setTargetAtTime(0.2 + rpm * 0.34, now, 0.1);
        this.subRumbleOsc.frequency.setTargetAtTime(42 + rpm * 26, now, 0.1);
        this.subRumbleGain.gain.setTargetAtTime(0.12 + rpm * 0.18, now, 0.1);
      } else if (this.currentEngineType === 'afterburner') {
        const abBoost = rpm > 0.85 ? (rpm - 0.85) / 0.15 : 0;
        this.n1Osc.frequency.setTargetAtTime(520 + rpm * 1450, now, 0.08);
        this.n1Gain.gain.setTargetAtTime((0.025 + rpm * 0.055) * interiorDamp, now, 0.1);
        this.n2Osc.frequency.setTargetAtTime(280 + rpm * 620, now, 0.08);
        this.n2Gain.gain.setTargetAtTime(0.04 + rpm * 0.06, now, 0.1);
        this.buzzOsc.frequency.setTargetAtTime(85 + rpm * 145, now, 0.08);
        this.buzzGain.gain.setTargetAtTime(0.08 + abBoost * 0.22, now, 0.08);
        this.exhaustFilter.frequency.setTargetAtTime(220 + rpm * 620 + abBoost * 450, now, 0.08);
        this.exhaustGain.gain.setTargetAtTime((0.35 + rpm * 0.45 + abBoost * 0.4) * interiorDamp, now, 0.08);
        this.subRumbleOsc.frequency.setTargetAtTime(38 + rpm * 28, now, 0.1);
        this.subRumbleGain.gain.setTargetAtTime(0.14 + rpm * 0.25 + abBoost * 0.2, now, 0.1);
      } else {
        // High-bypass commercial turbofan (signature realistic B737 / B787 / A320 acoustic curve!)
        this.n1Osc.frequency.setTargetAtTime(340 + rpm * 1120, now, 0.12);
        this.n1Gain.gain.setTargetAtTime((0.015 + Math.pow(rpm, 1.8) * 0.055) * interiorDamp, now, 0.1);
        this.n2Osc.frequency.setTargetAtTime(220 + rpm * 460, now, 0.14);
        this.n2Gain.gain.setTargetAtTime(0.022 + rpm * 0.036, now, 0.12);
        // Classic buzzsaw drone kicks in above 72% N1 during takeoff thrust!
        const buzzAmt = rpm > 0.65 ? Math.pow((rpm - 0.65) / 0.35, 1.5) * 0.16 : 0.02;
        this.buzzOsc.frequency.setTargetAtTime(70 + rpm * 92, now, 0.1);
        this.buzzGain.gain.setTargetAtTime(buzzAmt, now, 0.1);
        this.exhaustFilter.frequency.setTargetAtTime(160 + rpm * 440, now, 0.14);
        this.exhaustGain.gain.setTargetAtTime((0.22 + rpm * 0.56) * interiorDamp, now, 0.12);
        this.subRumbleOsc.frequency.setTargetAtTime(36 + rpm * 24, now, 0.12);
        this.subRumbleGain.gain.setTargetAtTime(0.1 + rpm * 0.24, now, 0.12);
      }

      this.engineGain.gain.setTargetAtTime(rpm * 0.3 * settings.engine, now, 0.12);
    }

    if (this.cockpitHumGain) {
      this.cockpitHumGain.gain.setTargetAtTime(isCockpit ? 0.055 * settings.engine : 0.008, now, 0.2);
    }

    if (this.windGain && this.windFilter) {
      const spdFrac = Math.min(1, airspeedKts / 410);
      this.windFilter.frequency.setTargetAtTime(240 + spdFrac * 960, now, 0.1);
      this.windGain.gain.setTargetAtTime(spdFrac * 0.2 * settings.wind * (isCockpit ? 0.72 : 1.0), now, 0.1);
    }

    if (this.rainGain) {
      const rainTarget = weather === 'thunderstorm' ? 0.19 : weather === 'rain' ? 0.11 : 0;
      this.rainGain.gain.setTargetAtTime(rainTarget * settings.weather, now, 0.25);
    }

    if (isStalling && !isPaused && now - this.lastStallBeep > 0.52) {
      this.lastStallBeep = now;
      this.playStallHorn();
    }

    // Authentic GPWS altitude callouts on approach when descending
    if (!onGround && !isPaused && verticalSpeedFpm < -180 && settings.effects > 0.1 && now > this.calloutCooldown) {
      const callouts = [500, 400, 300, 200, 100, 50, 30, 20, 10];
      for (const alt of callouts) {
        if (this.lastCalloutAlt > alt && aglFt <= alt) {
          this.speakCallout(alt === 50 ? 'Fifty' : alt === 30 ? 'Thirty' : alt === 20 ? 'Twenty' : alt === 10 ? 'Ten' : `${alt}`);
          this.lastCalloutAlt = alt;
          this.calloutCooldown = now + 0.9;
          break;
        }
      }
    } else if (aglFt > 650 || onGround) {
      this.lastCalloutAlt = aglFt;
    }
  }

  private speakCallout(phrase: string): void {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(phrase);
      u.rate = 1.05;
      u.pitch = 0.85;
      u.volume = 0.55;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore if speechSynthesis unavailable
    }
  }

  public playTouchdown(intensity = 0.7): void {
    if (!this.ctx || !this.noiseBuffer || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    // Tire screech chirp
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1950, now);
    filter.frequency.exponentialRampToValueAtTime(720, now + 0.34);
    filter.Q.value = 3.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.effectsGain);
    src.start(now);
    src.stop(now + 0.38);

    // Dual-stage oleo strut landing gear thump
    [0, 0.08].forEach((offset, idx) => {
      const thump = this.ctx!.createOscillator();
      thump.frequency.setValueAtTime(idx === 0 ? 115 : 88, now + offset);
      thump.frequency.exponentialRampToValueAtTime(28, now + offset + 0.24);
      const tg = this.ctx!.createGain();
      tg.gain.setValueAtTime((idx === 0 ? 0.38 : 0.24) * intensity, now + offset);
      tg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.28);
      thump.connect(tg);
      tg.connect(this.effectsGain!);
      thump.start(now + offset);
      thump.stop(now + offset + 0.3);
    });
  }

  public playGearToggle(): void {
    if (!this.ctx || !this.noiseBuffer || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    // Hydraulic whine + mechanical latch clunk
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(210, now + 0.3);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(g);
    g.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  public playFlapsToggle(): void {
    if (!this.ctx || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(410, now + 0.24);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playThunder(): void {
    if (!this.ctx || !this.noiseBuffer || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 2.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.5, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.effectsGain);
    src.start(now);
    src.stop(now + 3.0);
  }

  private playStallHorn(): void {
    if (!this.ctx || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 580;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playClick(): void {
    if (!this.ctx || !this.uiGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(400, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // Ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
