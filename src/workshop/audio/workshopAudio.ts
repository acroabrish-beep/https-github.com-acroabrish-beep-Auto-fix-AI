// 100% procedural Web Audio API sound synthesis for engine start cranking, acceleration/throttle roar, and measurement instruments.

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function makeWarmSaturationCurve(amount = 18): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

interface EngineAudioNodes {
  oscPrimary: OscillatorNode;
  oscHarmonic: OscillatorNode;
  oscGrowl: OscillatorNode;
  oscSub: OscillatorNode;
  noiseSource: AudioBufferSourceNode;
  noiseFilter: BiquadFilterNode;
  noiseGain: GainNode;
  shaper: WaveShaperNode;
  mainFilter: BiquadFilterNode;
  masterGain: GainNode;
  lfoOsc: OscillatorNode;
  lfoGain: GainNode;
}

export class WorkshopAudio {
  muted = false;
  engineAudioEnabled = true;
  private engineNodes: EngineAudioNodes | null = null;
  private misfireTimer: number | null = null;
  private throttleBoostUntil = 0;

  unlock() {
    getAudioContext();
  }

  private ensureEngineNodes(): EngineAudioNodes | null {
    const ctx = getAudioContext();
    if (!ctx) return null;
    if (this.engineNodes) return this.engineNodes;

    // Warm resonant lowpass filter simulating cylinder block, intake plenum & exhaust
    const mainFilter = ctx.createBiquadFilter();
    mainFilter.type = 'lowpass';
    mainFilter.frequency.value = 190;
    mainFilter.Q.value = 2.6;

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeWarmSaturationCurve(14);
    shaper.oversample = '2x';

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    shaper.connect(mainFilter).connect(masterGain).connect(ctx.destination);

    // 4-cylinder fundamental firing sawtooth (2x rev frequency)
    const oscPrimary = ctx.createOscillator();
    oscPrimary.type = 'sawtooth';
    oscPrimary.frequency.value = 28;
    const primaryGain = ctx.createGain();
    primaryGain.gain.value = 0.42;
    oscPrimary.connect(primaryGain).connect(shaper);

    // 2nd harmonic valvetrain & intake resonance
    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = 'triangle';
    oscHarmonic.frequency.value = 56;
    const harmonicGain = ctx.createGain();
    harmonicGain.gain.value = 0.34;
    oscHarmonic.connect(harmonicGain).connect(shaper);

    // Slightly detuned exhaust growl oscillator
    const oscGrowl = ctx.createOscillator();
    oscGrowl.type = 'sawtooth';
    oscGrowl.frequency.value = 42.3;
    const growlGain = ctx.createGain();
    growlGain.gain.value = 0.24;
    oscGrowl.connect(growlGain).connect(shaper);

    // Sub-bass exhaust pulse
    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.value = 28;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.46;
    oscSub.connect(subGain).connect(mainFilter);

    // Filtered intake induction & combustion air roar
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 360;
    noiseFilter.Q.value = 1.05;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.14;
    noiseSource.connect(noiseFilter).connect(noiseGain).connect(mainFilter);

    // Combustion firing LFO modulating filter cutoff
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 42;
    lfoOsc.connect(lfoGain).connect(mainFilter.frequency);

    oscPrimary.start();
    oscHarmonic.start();
    oscGrowl.start();
    oscSub.start();
    noiseSource.start();
    lfoOsc.start();

    this.engineNodes = {
      oscPrimary,
      oscHarmonic,
      oscGrowl,
      oscSub,
      noiseSource,
      noiseFilter,
      noiseGain,
      shaper,
      mainFilter,
      masterGain,
      lfoOsc,
      lfoGain,
    };

    return this.engineNodes;
  }

  updateEngineSound(params: {
    running: boolean;
    rpm: number;
    overheating?: boolean;
    misfire?: boolean;
  }) {
    if (this.muted || !this.engineAudioEnabled || !params.running || params.rpm <= 10) {
      if (this.engineNodes && audioCtx) {
        this.engineNodes.masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.08);
      }
      if (this.misfireTimer !== null) {
        window.clearInterval(this.misfireTimer);
        this.misfireTimer = null;
      }
      return;
    }

    const ctx = getAudioContext();
    if (!ctx) return;
    const nodes = this.ensureEngineNodes();
    if (!nodes) return;

    const now = ctx.currentTime;
    const clampedRpm = Math.max(450, Math.min(7000, params.rpm));
    // 4-cylinder 4-stroke fires 2x per crankshaft revolution
    const firingHz = Math.max(15, (clampedRpm / 60) * 2.0);
    const rpmNorm = Math.max(0, (clampedRpm - 700) / 5800);
    const throttleBoost = performance.now() < this.throttleBoostUntil ? 1 : 0;

    nodes.oscPrimary.frequency.setTargetAtTime(firingHz, now, 0.045);
    nodes.oscHarmonic.frequency.setTargetAtTime(firingHz * 2.01, now, 0.045);
    nodes.oscGrowl.frequency.setTargetAtTime(firingHz * 1.495, now, 0.045);
    nodes.oscSub.frequency.setTargetAtTime(firingHz * 0.99, now, 0.045);
    nodes.lfoOsc.frequency.setTargetAtTime(firingHz * 0.5, now, 0.045);

    // Filter opens dramatically as RPM & throttle climb
    const cutoff =
      160 +
      rpmNorm * 980 +
      throttleBoost * 240 +
      (params.overheating ? 95 : 0);
    nodes.mainFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    nodes.mainFilter.Q.setTargetAtTime(2.4 + rpmNorm * 1.4 + throttleBoost * 0.8, now, 0.06);
    nodes.noiseFilter.frequency.setTargetAtTime(320 + rpmNorm * 1350, now, 0.06);
    nodes.noiseGain.gain.setTargetAtTime(
      (params.overheating ? 0.25 : 0.13) + rpmNorm * 0.24 + throttleBoost * 0.08,
      now,
      0.06
    );

    const targetVolume = Math.min(0.16, 0.052 + rpmNorm * 0.085 + throttleBoost * 0.02);
    nodes.masterGain.gain.setTargetAtTime(targetVolume, now, 0.06);

    // Subtle rhythmic misfire stumble if P0301 misfire scenario is active
    if (params.misfire && this.misfireTimer === null) {
      this.misfireTimer = window.setInterval(() => {
        if (!this.engineNodes || !audioCtx || this.muted || !this.engineAudioEnabled) return;
        const t = audioCtx.currentTime;
        this.engineNodes.masterGain.gain.setValueAtTime(0.018, t);
        this.engineNodes.masterGain.gain.setTargetAtTime(targetVolume, t + 0.045, 0.05);
      }, 420);
    } else if (!params.misfire && this.misfireTimer !== null) {
      window.clearInterval(this.misfireTimer);
      this.misfireTimer = null;
    }
  }

  stopEngineSound() {
    if (this.misfireTimer !== null) {
      window.clearInterval(this.misfireTimer);
      this.misfireTimer = null;
    }
    if (this.engineNodes && audioCtx) {
      this.engineNodes.masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
    }
  }

  /**
   * Realistic ignition key turn:
   * 1) Solenoid engagement click
   * 2) DC starter motor pinion whine + 4 heavy cylinder compression cranking chugs
   * 3) Combustion catch thump at ~0.58s
   */
  playStarterCrank() {
    if (this.muted || !this.engineAudioEnabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Metallic solenoid relay clack
    const clack = ctx.createOscillator();
    const clackGain = ctx.createGain();
    clack.type = 'square';
    clack.frequency.setValueAtTime(1600, now);
    clack.frequency.exponentialRampToValueAtTime(280, now + 0.018);
    clackGain.gain.setValueAtTime(0.08, now);
    clackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    clack.connect(clackGain).connect(ctx.destination);
    clack.start(now);
    clack.stop(now + 0.025);

    // 2. High-torque DC starter pinion whine (dips on each compression stroke)
    const starterWhine = ctx.createOscillator();
    const whineFilter = ctx.createBiquadFilter();
    const whineGain = ctx.createGain();
    starterWhine.type = 'triangle';
    whineFilter.type = 'bandpass';
    whineFilter.frequency.value = 620;
    whineFilter.Q.value = 1.8;

    starterWhine.frequency.setValueAtTime(520, now + 0.02);
    const crankOffsets = [0.03, 0.18, 0.33, 0.48];
    crankOffsets.forEach((off) => {
      starterWhine.frequency.linearRampToValueAtTime(430, now + off + 0.05);
      starterWhine.frequency.linearRampToValueAtTime(590, now + off + 0.13);
    });
    whineGain.gain.setValueAtTime(0.001, now + 0.02);
    whineGain.gain.linearRampToValueAtTime(0.042, now + 0.06);
    whineGain.gain.setValueAtTime(0.04, now + 0.54);
    whineGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
    starterWhine.connect(whineFilter).connect(whineGain).connect(ctx.destination);
    starterWhine.start(now + 0.02);
    starterWhine.stop(now + 0.65);

    // 3. Four heavy compression crank pulses (chug-chug-chug-chug)
    crankOffsets.forEach((off) => {
      const chug = ctx.createOscillator();
      const chugFilter = ctx.createBiquadFilter();
      const chugGain = ctx.createGain();
      chug.type = 'sawtooth';
      chugFilter.type = 'lowpass';
      chugFilter.frequency.setValueAtTime(240, now + off);
      chug.frequency.setValueAtTime(52, now + off);
      chug.frequency.linearRampToValueAtTime(84, now + off + 0.07);
      chug.frequency.linearRampToValueAtTime(48, now + off + 0.13);

      chugGain.gain.setValueAtTime(0.005, now + off);
      chugGain.gain.linearRampToValueAtTime(0.11, now + off + 0.04);
      chugGain.gain.exponentialRampToValueAtTime(0.002, now + off + 0.14);

      chug.connect(chugFilter).connect(chugGain).connect(ctx.destination);
      chug.start(now + off);
      chug.stop(now + off + 0.15);
    });

    // 4. Ignition combustion catch punch right as engine fires
    const catchTime = now + 0.58;
    const catchOsc = ctx.createOscillator();
    const catchFilter = ctx.createBiquadFilter();
    const catchGain = ctx.createGain();
    catchOsc.type = 'sawtooth';
    catchFilter.type = 'lowpass';
    catchFilter.frequency.setValueAtTime(520, catchTime);
    catchOsc.frequency.setValueAtTime(44, catchTime);
    catchOsc.frequency.exponentialRampToValueAtTime(92, catchTime + 0.18);
    catchGain.gain.setValueAtTime(0.12, catchTime);
    catchGain.gain.exponentialRampToValueAtTime(0.002, catchTime + 0.24);
    catchOsc.connect(catchFilter).connect(catchGain).connect(ctx.destination);
    catchOsc.start(catchTime);
    catchOsc.stop(catchTime + 0.26);

    this.throttleBoostUntil = performance.now() + 950;
  }

  /**
   * Rapid solenoid click chatter when trying to start with battery disconnected/dead
   */
  playDeadBatteryClick() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.085, 0.17, 0.255].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1450, now + offset);
      osc.frequency.exponentialRampToValueAtTime(320, now + offset + 0.025);
      gain.gain.setValueAtTime(0.065, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.03);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.035);
    });
  }

  /**
   * Accentuates throttle body induction bark & filter opening during acceleration
   */
  triggerThrottleSurge(durationMs = 900) {
    if (this.muted || !this.engineAudioEnabled) return;
    this.throttleBoostUntil = performance.now() + durationMs;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Intake air induction whoosh on pedal press
    const bufferSize = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + 0.28);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.005, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(bp).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.35);
  }

  playRatchet() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 + i * 110, now + i * 0.045);
      gain.gain.setValueAtTime(0.08, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.03);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.035);
    }
  }

  playTorqueClick() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.07].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 1500 : 2100, now + offset);
      gain.gain.setValueAtTime(0.09, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.035);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.04);
    });
  }

  playMultimeterBeep(continuity = false) {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(continuity ? 2750 : 2300, now);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (continuity ? 0.34 : 0.16));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (continuity ? 0.35 : 0.17));
  }

  playGaugePulse() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [420, 620].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.055, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.065);
    });
  }

  playObdScan() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [740, 980, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.05, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.055);
    });
  }

  playLiftHum() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.35);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  playSuccess() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.06, now + idx * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.15);
    });
  }

  playWarning() {
    if (this.muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(180, now + 0.22);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}

export const workshopAudio = new WorkshopAudio();
