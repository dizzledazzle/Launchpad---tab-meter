import { AudioAnalysisFrame, AudioInputDevice, AudioSourceType } from '../types/tabmeter';

const BAND_RANGES_HZ: Array<[number, number]> = [
  [32, 90],     // Sub-bass
  [90, 180],    // Bass
  [180, 360],   // Low-mid
  [360, 750],   // Mid
  [750, 1600],  // Upper-mid
  [1600, 3400], // Presence
  [3400, 7200], // Brilliance
  [7200, 15000] // Air
];

export interface FilePlaybackState {
  fileName: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
}

export class TabmeterAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: AudioNode | null = null;
  private monitorGain: GainNode | null = null;

  private activeStream: MediaStream | null = null;
  private audioElement: HTMLAudioElement | null = null;
  private mediaElementSource: MediaElementAudioSourceNode | null = null;
  private objectUrl: string | null = null;

  // Built-in procedural groove synth for instant testing
  private synthTimer: number | null = null;
  private synthStep = 0;
  private synthMuted = false;

  private fftBins: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(1024));
  private timeDomainBins: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(1024));
  private bandPeaks: number[] = new Array(8).fill(0);
  private prevBass = 0;

  private sourceType: AudioSourceType = 'none';
  private sourceLabel = 'No input connected';

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.72;
      this.analyser.minDecibels = -85;
      this.analyser.maxDecibels = -10;
      this.fftBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeDomainBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    }
    if (!this.gainNode) {
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 1.0;
      this.gainNode.connect(this.analyser);
    }
    if (!this.monitorGain) {
      this.monitorGain = this.ctx.createGain();
      this.monitorGain.gain.value = 0.85;
      this.monitorGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public getSourceType(): AudioSourceType {
    return this.sourceType;
  }

  public getSourceLabel(): string {
    return this.sourceLabel;
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  public setSmoothing(value: number): void {
    if (this.analyser) {
      this.analyser.smoothingTimeConstant = Math.max(0, Math.min(0.95, value));
    }
  }

  public setSynthMuted(muted: boolean): void {
    this.synthMuted = muted;
    if (this.monitorGain && this.sourceType === 'synth') {
      this.monitorGain.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx?.currentTime ?? 0, 0.02);
    }
  }

  public isSynthMuted(): boolean {
    return this.synthMuted;
  }

  public async listInputDevices(): Promise<AudioInputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Audio Input ${idx + 1}`,
        }));
    } catch {
      return [];
    }
  }

  public async startTabAudio(onEnded?: () => void): Promise<{ ok: boolean; error?: string }> {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return {
        ok: false,
        error: 'Tab audio capture requires a desktop Chromium browser (Chrome or Edge) over HTTPS.',
      };
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: 1, height: 1, frameRate: 1 },
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const audioTracks = stream.getAudioTracks();
      // Discard video track immediately so browser doesn't waste GPU capturing pixels
      stream.getVideoTracks().forEach((track) => track.stop());

      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        return {
          ok: false,
          error: 'No audio track was shared. In the browser picker, enable "Also share tab audio" before clicking Share.',
        };
      }

      this.stopActiveSource();
      const ctx = this.ensureContext();
      this.activeStream = stream;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(this.gainNode!);
      this.sourceNode = source;
      this.sourceType = 'tab';
      this.sourceLabel = audioTracks[0].label || 'Browser Tab Audio';

      audioTracks[0].addEventListener('ended', () => {
        if (this.sourceType === 'tab') {
          this.stopActiveSource();
          onEnded?.();
        }
      });

      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tab capture cancelled.';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('cancel')) {
        return { ok: false, error: 'Tab audio selection was cancelled or blocked by browser permissions.' };
      }
      return { ok: false, error: msg };
    }
  }

  public async startMicInput(deviceId?: string): Promise<{ ok: boolean; error?: string }> {
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: 'Microphone input is unavailable in this browser.' };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      this.stopActiveSource();
      const ctx = this.ensureContext();
      this.activeStream = stream;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(this.gainNode!);
      this.sourceNode = source;
      this.sourceType = 'mic';
      const track = stream.getAudioTracks()[0];
      this.sourceLabel = track?.label || 'Microphone / Line-In';
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone access denied.';
      return { ok: false, error: msg };
    }
  }

  public async startFileAudio(file: File): Promise<{ ok: boolean; error?: string }> {
    try {
      this.stopActiveSource();
      const ctx = this.ensureContext();

      if (this.objectUrl) {
        URL.revokeObjectURL(this.objectUrl);
      }
      this.objectUrl = URL.createObjectURL(file);

      const audio = new Audio(this.objectUrl);
      audio.loop = true;
      audio.crossOrigin = 'anonymous';
      this.audioElement = audio;

      const source = ctx.createMediaElementSource(audio);
      source.connect(this.gainNode!);
      source.connect(this.monitorGain!);
      this.monitorGain!.gain.value = 0.85;
      this.mediaElementSource = source;
      this.sourceNode = source;
      this.sourceType = 'file';
      this.sourceLabel = file.name;

      await audio.play();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to decode audio file.',
      };
    }
  }

  public toggleFilePlayPause(): boolean {
    if (!this.audioElement) return false;
    if (this.audioElement.paused) {
      void this.audioElement.play();
      return true;
    } else {
      this.audioElement.pause();
      return false;
    }
  }

  public seekFile(timeSec: number): void {
    if (this.audioElement && Number.isFinite(timeSec)) {
      this.audioElement.currentTime = Math.max(0, Math.min(this.audioElement.duration || 0, timeSec));
    }
  }

  public getFilePlaybackState(): FilePlaybackState | null {
    if (this.sourceType !== 'file' || !this.audioElement) return null;
    return {
      fileName: this.sourceLabel,
      isPlaying: !this.audioElement.paused,
      currentTime: this.audioElement.currentTime || 0,
      duration: Number.isFinite(this.audioElement.duration) ? this.audioElement.duration : 0,
    };
  }

  public startTestSynth(): void {
    this.stopActiveSource();
    const ctx = this.ensureContext();
    this.sourceType = 'synth';
    this.sourceLabel = 'Internal Groove Generator (122 BPM)';
    this.monitorGain!.gain.value = this.synthMuted ? 0 : 0.7;

    this.synthStep = 0;
    const stepMs = (60 / 122 / 4) * 1000; // 16th note at 122 BPM

    const triggerStep = () => {
      if (this.sourceType !== 'synth' || !this.ctx || !this.gainNode || !this.monitorGain) return;
      const now = ctx.currentTime;
      const step = this.synthStep % 16;

      // 4-on-the-floor kick
      if (step % 4 === 0) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        env.gain.setValueAtTime(0.95, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(env);
        env.connect(this.gainNode);
        env.connect(this.monitorGain);
        osc.start(now);
        osc.stop(now + 0.26);
      }

      // Snare / clap on 4 and 12
      if (step === 4 || step === 12) {
        const bufferSize = Math.floor(ctx.sampleRate * 0.14);
        const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1850, now);
        filter.Q.setValueAtTime(1.1, now);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.55, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

        noise.connect(filter);
        filter.connect(env);
        env.connect(this.gainNode);
        env.connect(this.monitorGain);
        noise.start(now);
      }

      // Crisp off-beat hi-hat
      if (step % 2 === 1) {
        const bufferSize = Math.floor(ctx.sampleRate * 0.05);
        const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;

        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6800, now);

        const env = ctx.createGain();
        env.gain.setValueAtTime(step % 4 === 2 ? 0.28 : 0.16, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

        noise.connect(hp);
        hp.connect(env);
        env.connect(this.gainNode);
        env.connect(this.monitorGain);
        noise.start(now);
      }

      // Melodic synth arp
      const notes = [110, 130.81, 164.81, 196, 220, 261.63, 329.63, 392];
      if (step % 2 === 0 || step === 7 || step === 15) {
        const freq = notes[(this.synthStep * 3 + step) % notes.length] * (this.synthStep % 32 >= 16 ? 1.5 : 1);
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, now);
        filter.frequency.exponentialRampToValueAtTime(320, now + 0.16);

        env.gain.setValueAtTime(0.24, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.gainNode);
        env.connect(this.monitorGain);
        osc.start(now);
        osc.stop(now + 0.2);
      }

      this.synthStep++;
    };

    triggerStep();
    this.synthTimer = window.setInterval(triggerStep, stepMs);
  }

  public stopActiveSource(): void {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.activeStream) {
      this.activeStream.getTracks().forEach((t) => t.stop());
      this.activeStream = null;
    }
    if (this.audioElement) {
      this.audioElement.pause();
      this.audioElement.src = '';
      this.audioElement = null;
    }
    if (this.mediaElementSource) {
      try {
        this.mediaElementSource.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.mediaElementSource = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.sourceNode = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.sourceType = 'none';
    this.sourceLabel = 'No input connected';
    this.bandPeaks.fill(0);
  }

  public readFrame(gain: number, noiseFloor: number, peakDecay: number): AudioAnalysisFrame {
    if (!this.analyser || this.sourceType === 'none') {
      // Decay existing peaks smoothly to zero
      for (let i = 0; i < 8; i++) {
        this.bandPeaks[i] = Math.max(0, this.bandPeaks[i] - peakDecay);
      }
      return {
        bands: new Array(8).fill(0),
        peaks: [...this.bandPeaks],
        rms: 0,
        peakLevel: 0,
        bassEnergy: 0,
        midEnergy: 0,
        highEnergy: 0,
        transient: 0,
        spectrumBins: this.fftBins,
        sampleRate: this.getSampleRate(),
        isClipping: false,
      };
    }

    this.analyser.getByteFrequencyData(this.fftBins);
    this.analyser.getByteTimeDomainData(this.timeDomainBins);

    const sampleRate = this.getSampleRate();
    const binHz = sampleRate / this.analyser.fftSize;
    const bands = new Array(8).fill(0);

    for (let b = 0; b < 8; b++) {
      const [lowHz, highHz] = BAND_RANGES_HZ[b];
      const startBin = Math.max(1, Math.floor(lowHz / binHz));
      const endBin = Math.min(this.fftBins.length - 1, Math.ceil(highHz / binHz));

      let sum = 0;
      let maxVal = 0;
      let count = 0;
      for (let i = startBin; i <= endBin; i++) {
        const val = this.fftBins[i] / 255;
        sum += val;
        if (val > maxVal) maxVal = val;
        count++;
      }

      const avg = count > 0 ? sum / count : 0;
      // Blend average and peak energy, with gentle high-frequency compensation
      const hfBoost = 1 + b * 0.06;
      const raw = (avg * 0.55 + maxVal * 0.45) * gain * hfBoost;
      const gated = raw <= noiseFloor ? 0 : (raw - noiseFloor) / Math.max(0.05, 1 - noiseFloor);
      const clamped = Math.max(0, Math.min(1, gated));
      bands[b] = clamped;

      if (clamped >= this.bandPeaks[b]) {
        this.bandPeaks[b] = clamped;
      } else {
        this.bandPeaks[b] = Math.max(clamped, this.bandPeaks[b] - peakDecay);
      }
    }

    // Time domain RMS and peak
    let sumSq = 0;
    let maxSample = 0;
    for (let i = 0; i < this.timeDomainBins.length; i++) {
      const norm = (this.timeDomainBins[i] - 128) / 128;
      sumSq += norm * norm;
      const abs = Math.abs(norm);
      if (abs > maxSample) maxSample = abs;
    }
    const rmsRaw = Math.sqrt(sumSq / this.timeDomainBins.length) * gain * 2.1;
    const rms = Math.max(0, Math.min(1, rmsRaw <= noiseFloor ? 0 : rmsRaw));
    const peakLevel = Math.max(0, Math.min(1, maxSample * gain));
    const isClipping = maxSample * gain >= 0.98;

    const bassEnergy = (bands[0] + bands[1]) / 2;
    const midEnergy = (bands[2] + bands[3] + bands[4]) / 3;
    const highEnergy = (bands[5] + bands[6] + bands[7]) / 3;
    const transient = Math.max(0, Math.min(1, (bassEnergy - this.prevBass) * 3.2));
    this.prevBass = bassEnergy * 0.8 + this.prevBass * 0.2;

    return {
      bands,
      peaks: [...this.bandPeaks],
      rms,
      peakLevel,
      bassEnergy,
      midEnergy,
      highEnergy,
      transient,
      spectrumBins: this.fftBins,
      sampleRate,
      isClipping,
    };
  }

  public dispose(): void {
    this.stopActiveSource();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
