/**
 * SOCKET 0x4409 — Zero-Dependency Web Audio Synthesizer
 * Routes master bus to both speaker monitor (AUDIO: ON/OFF) and
 * MediaStreamAudioDestinationNode so 9:16 video recordings always capture clean audio.
 */

export class SocketAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterBus = null;
    this.monitorGain = null;
    this.recordDest = null;
    this.ambientNodes = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.initialized = false;
  }

  ensureInit() {
    if (!this.initialized) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterBus = this.ctx.createGain();
      this.masterBus.gain.value = 0.95;

      // Speaker output branch (controlled by AUDIO toggle)
      this.monitorGain = this.ctx.createGain();
      this.monitorGain.gain.value = this.enabled ? 1.0 : 0.0;
      this.masterBus.connect(this.monitorGain);
      this.monitorGain.connect(this.ctx.destination);

      // Dedicated recording stream destination (always clean audio)
      this.recordDest = this.ctx.createMediaStreamDestination();
      this.masterBus.connect(this.recordDest);

      this._buildNoiseBuffer();
      this._startAmbientTriad();
      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return Boolean(this.ctx);
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (this.monitorGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.monitorGain.gain.cancelScheduledValues(now);
      this.monitorGain.gain.setTargetAtTime(this.enabled ? 1.0 : 0.0, now, 0.04);
    }
  }

  getRecordStream() {
    this.ensureInit();
    return this.recordDest ? this.recordDest.stream : null;
  }

  _buildNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.5);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  /**
   * Continuous low-level sine triad:
   * 55 Hz (0.018), 110 Hz (0.008), 165 Hz (0.003)
   */
  _startAmbientTriad() {
    const freqs = [
      { hz: 55, gain: 0.018 },
      { hz: 110, gain: 0.008 },
      { hz: 165, gain: 0.003 },
    ];
    const now = this.ctx.currentTime;
    const ambBus = this.ctx.createGain();
    ambBus.gain.setValueAtTime(0.0001, now);
    ambBus.gain.linearRampToValueAtTime(1.0, now + 1.2);
    ambBus.connect(this.masterBus);

    const oscs = freqs.map(({ hz, gain }) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz;
      g.gain.value = gain;
      osc.connect(g);
      g.connect(ambBus);
      osc.start(now);
      return osc;
    });

    this.ambientNodes = { ambBus, oscs };
  }

  /**
   * `you` Keystrokes: Warm triangle click (190-245 Hz -> 75 Hz, 26ms)
   */
  playUserKeystroke() {
    if (!this.ensureInit()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const startHz = 190 + Math.random() * 55;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.026);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    gain.connect(this.masterBus);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /**
   * `remote` Packets: Muted crystalline sine ticks (980-1120 Hz, 32ms)
   */
  playRemotePacket() {
    if (!this.ensureInit()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const hz = 980 + Math.random() * 140;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.028, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(gain);
    gain.connect(this.masterBus);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  /**
   * ASCII Art Transmission: Rhythmic raster-scan hum + soft data-chirp per row
   */
  playAsciiRasterRow(rowIndex = 0, density = 0.4, isRemote = true) {
    if (!this.ensureInit()) return;
    const now = this.ctx.currentTime;

    // Soft low raster hum pulse
    const hum = this.ctx.createOscillator();
    const humGain = this.ctx.createGain();
    hum.type = isRemote ? 'sine' : 'triangle';
    const baseHz = isRemote ? 164 + (rowIndex % 6) * 11 : 138 + (rowIndex % 5) * 9;
    hum.frequency.setValueAtTime(baseHz, now);
    hum.frequency.linearRampToValueAtTime(baseHz + 18 * density, now + 0.048);

    humGain.gain.setValueAtTime(0.0001, now);
    humGain.gain.linearRampToValueAtTime(0.024, now + 0.008);
    humGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    hum.connect(humGain);
    humGain.connect(this.masterBus);
    hum.start(now);
    hum.stop(now + 0.056);

    // Subtle high data-chirp sync tick
    const chirp = this.ctx.createOscillator();
    const chirpGain = this.ctx.createGain();
    chirp.type = 'sine';
    const chirpHz = isRemote
      ? 840 + Math.min(1, density) * 420 + (rowIndex % 4) * 35
      : 520 + Math.min(1, density) * 240;
    chirp.frequency.setValueAtTime(chirpHz, now);
    chirp.frequency.exponentialRampToValueAtTime(chirpHz * 0.88, now + 0.028);

    chirpGain.gain.setValueAtTime(0.0001, now);
    chirpGain.gain.linearRampToValueAtTime(0.017, now + 0.003);
    chirpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

    chirp.connect(chirpGain);
    chirpGain.connect(this.masterBus);
    chirp.start(now);
    chirp.stop(now + 0.034);
  }

  /**
   * Glitch Bursts: Bandpass-filtered white noise (1400 Hz, 140ms)
   */
  playGlitchBurst() {
    if (!this.ensureInit() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(2.4, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.setValueAtTime(0.075, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterBus);

    src.start(now, Math.random() * 0.2, 0.145);
  }

  /**
   * Quiet system carrier tone for socket open / night shift
   */
  playSystemTone(warn = false) {
    if (!this.ensureInit()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const f1 = warn ? 420 : 620;
    const f2 = warn ? 310 : 740;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(f2, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterBus);
    osc.start(now);
    osc.stop(now + 0.12);
  }
}
