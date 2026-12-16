import {
  LaunchpadModelId,
  LaunchpadProfile,
  MidiDeviceInfo,
  MidiLogEntry,
  RGBColor,
  VisualizerRenderOutput,
} from '../types/tabmeter';

export const LAUNCHPAD_PROFILES: Record<LaunchpadModelId, LaunchpadProfile> = {
  mini_mk3: {
    id: 'mini_mk3',
    name: 'Launchpad Mini MK3',
    shortName: 'Mini MK3',
    generation: 'MK3 Series',
    supportsRgb: true,
    topButtonShape: 'square',
    sideButtonShape: 'square',
    padShape: 'square',
    sysexDeviceId: 0x0d,
    notes: 'Uses Programmer Mode SysEx (0x0E) & RGB batch SysEx (0x03).',
  },
  x: {
    id: 'x',
    name: 'Launchpad X',
    shortName: 'LP X',
    generation: 'X / MK3 Series',
    supportsRgb: true,
    topButtonShape: 'square',
    sideButtonShape: 'square',
    padShape: 'square',
    sysexDeviceId: 0x0c,
    notes: 'Uses Programmer Mode SysEx (0x0E) & RGB batch SysEx (0x03).',
  },
  mk2: {
    id: 'mk2',
    name: 'Launchpad MK2',
    shortName: 'MK2',
    generation: 'MK2 Series',
    supportsRgb: true,
    topButtonShape: 'round',
    sideButtonShape: 'round',
    padShape: 'square',
    sysexDeviceId: 0x18,
    notes: 'Uses MK2 SysEx RGB lighting (0x0B, 0–63 color depth) & notes 11–88.',
  },
  s: {
    id: 's',
    name: 'Launchpad S / Classic',
    shortName: 'LP S',
    generation: 'Classic RG',
    supportsRgb: false,
    topButtonShape: 'round',
    sideButtonShape: 'round',
    padShape: 'square',
    sysexDeviceId: 0x00,
    notes: '2-color Red/Green LED matrix via Note On velocity bits (16·G + R + 12).',
  },
};

// Quantize 0-255 RGB to Launchpad S 2-bit Red/Green visual preview
export function quantizeLaunchpadSRG(color: RGBColor): RGBColor {
  const redLevel = Math.min(3, Math.round((color.r / 255) * 3));
  const greenLevel = Math.min(3, Math.round((color.g / 255) * 3));
  return {
    r: redLevel * 85,
    g: greenLevel * 85,
    b: 0,
  };
}

export class LaunchpadMidiEngine {
  private midiAccess: MIDIAccess | null = null;
  private sysexGranted = false;
  private selectedOutput: MIDIOutput | null = null;
  private selectedInput: MIDIInput | null = null;

  private lastSentGrid: string[] = new Array(80).fill('');
  private logCounter = 1;
  private onLogCallback?: (entry: MidiLogEntry) => void;
  private onPadInputCallback?: (row: number, col: number, pressed: boolean) => void;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public isSysexGranted(): boolean {
    return this.sysexGranted;
  }

  public setLogListener(cb: (entry: MidiLogEntry) => void): void {
    this.onLogCallback = cb;
  }

  public setPadInputListener(cb: (row: number, col: number, pressed: boolean) => void): void {
    this.onPadInputCallback = cb;
  }

  private emitLog(direction: 'out' | 'in', summary: string, bytes: number[] | Uint8Array): void {
    if (!this.onLogCallback) return;
    const arr = Array.from(bytes).slice(0, 14);
    const hex = arr.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
    const suffix = bytes.length > 14 ? ` ... (+${bytes.length - 14}B)` : '';
    this.onLogCallback({
      id: this.logCounter++,
      timestamp: Date.now(),
      direction,
      summary,
      bytes: hex + suffix,
    });
  }

  public async connect(): Promise<{
    ok: boolean;
    sysex: boolean;
    outputs: MidiDeviceInfo[];
    error?: string;
  }> {
    if (!this.isSupported()) {
      return {
        ok: false,
        sysex: false,
        outputs: [],
        error: 'Web MIDI is not supported in this browser. Use desktop Chrome, Edge, or Opera.',
      };
    }

    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: true });
      this.sysexGranted = true;
    } catch {
      try {
        this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
        this.sysexGranted = false;
      } catch (err) {
        return {
          ok: false,
          sysex: false,
          outputs: [],
          error: err instanceof Error ? err.message : 'MIDI permission denied.',
        };
      }
    }

    return {
      ok: true,
      sysex: this.sysexGranted,
      outputs: this.getOutputDevices(),
    };
  }

  public getOutputDevices(): MidiDeviceInfo[] {
    if (!this.midiAccess) return [];
    const list: MidiDeviceInfo[] = [];
    this.midiAccess.outputs.forEach((out) => {
      list.push({
        id: out.id,
        name: out.name || 'Unnamed MIDI Output',
        manufacturer: out.manufacturer || 'Unknown',
        state: out.state,
      });
    });
    return list;
  }

  public onDeviceStateChange(cb: (outputs: MidiDeviceInfo[]) => void): () => void {
    if (!this.midiAccess) return () => {};
    const handler = () => cb(this.getOutputDevices());
    this.midiAccess.addEventListener('statechange', handler);
    return () => this.midiAccess?.removeEventListener('statechange', handler);
  }

  public selectOutput(deviceId: string | null, model: LaunchpadModelId): void {
    if (this.selectedInput) {
      this.selectedInput.onmidimessage = null;
      this.selectedInput = null;
    }
    this.lastSentGrid.fill('');

    if (!this.midiAccess || !deviceId) {
      this.selectedOutput = null;
      return;
    }

    const found = this.midiAccess.outputs.get(deviceId) || null;
    this.selectedOutput = found;

    // Pair matching MIDI input by name if present for bidirectional pad press monitoring
    if (found) {
      this.midiAccess.inputs.forEach((inp) => {
        if (inp.name && found.name && inp.name.includes(found.name.split(' ')[0])) {
          this.selectedInput = inp;
          inp.onmidimessage = (ev) => this.handleIncomingMidi(ev, model);
        }
      });
      this.enterProgrammerMode(model);
    }
  }

  private handleIncomingMidi(ev: MIDIMessageEvent, model: LaunchpadModelId): void {
    if (!ev.data || ev.data.length < 3) return;
    const [status, data1, data2] = ev.data;
    const type = status & 0xf0;
    if (type === 0x90 || type === 0xb0) {
      this.emitLog('in', `Pad/CC ${data1} val ${data2}`, ev.data);
      if (type === 0x90 && this.onPadInputCallback) {
        if (model === 's') {
          const row = Math.floor(data1 / 16);
          const col = data1 % 16;
          if (row >= 0 && row < 8 && col >= 0 && col < 8) {
            this.onPadInputCallback(row, col, data2 > 0);
          }
        } else {
          // MK2 / Mini MK3 / X: bottom-left is 11, top-right is 88
          const lpRow = Math.floor(data1 / 10); // 1..8 bottom to top
          const lpCol = data1 % 10; // 1..8 left to right
          if (lpRow >= 1 && lpRow <= 8 && lpCol >= 1 && lpCol <= 8) {
            const uiRow = 8 - lpRow;
            const uiCol = lpCol - 1;
            this.onPadInputCallback(uiRow, uiCol, data2 > 0);
          }
        }
      }
    }
  }

  public enterProgrammerMode(model: LaunchpadModelId): void {
    if (!this.selectedOutput) return;
    const profile = LAUNCHPAD_PROFILES[model];

    if (model === 'mini_mk3' || model === 'x') {
      if (this.sysexGranted) {
        const msg = [0xf0, 0x00, 0x20, 0x29, 0x02, profile.sysexDeviceId, 0x0e, 0x01, 0xf7];
        this.selectedOutput.send(msg);
        this.emitLog('out', `Enter Programmer Mode (${profile.shortName})`, msg);
      }
    } else if (model === 'mk2') {
      if (this.sysexGranted) {
        const msg = [0xf0, 0x00, 0x20, 0x29, 0x02, 0x18, 0x22, 0x00, 0xf7];
        this.selectedOutput.send(msg);
        this.emitLog('out', 'Select Session Layout (MK2)', msg);
      }
    } else if (model === 's') {
      // Clear all LEDs on Launchpad S
      const reset = [0xb0, 0x00, 0x00];
      this.selectedOutput.send(reset);
      this.emitLog('out', 'Reset Grid (LP S)', reset);
    }
  }

  public clearAll(model: LaunchpadModelId): void {
    this.lastSentGrid.fill('');
    if (!this.selectedOutput) return;
    if (model === 's') {
      const msg = [0xb0, 0x00, 0x00];
      this.selectedOutput.send(msg);
      this.emitLog('out', 'Clear All LEDs (LP S)', msg);
      return;
    }

    const black: RGBColor = { r: 0, g: 0, b: 0 };
    const emptyGrid = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => black));
    const emptyRow = Array.from({ length: 8 }, () => black);
    this.sendFrame(
      { grid: emptyGrid, topRow: emptyRow, rightCol: emptyRow },
      model,
      true
    );
  }

  public sendFrame(output: VisualizerRenderOutput, model: LaunchpadModelId, forceAll = false): number {
    if (!this.selectedOutput) return 0;

    if (model === 's') {
      return this.sendLaunchpadSFrame(output, forceAll);
    }

    if (!this.sysexGranted) {
      // Fallback: basic Note On palette approximation without SysEx
      return this.sendNoteFallbackFrame(output, forceAll);
    }

    if (model === 'mk2') {
      return this.sendMk2SysexFrame(output, forceAll);
    }

    return this.sendMk3SysexFrame(output, model, forceAll);
  }

  private sendMk3SysexFrame(
    output: VisualizerRenderOutput,
    model: LaunchpadModelId,
    forceAll: boolean
  ): number {
    if (!this.selectedOutput) return 0;
    const deviceId = LAUNCHPAD_PROFILES[model].sysexDeviceId;
    const specs: number[] = [];
    let changedCount = 0;

    // 8x8 pads (index 11..88 bottom-to-top)
    for (let uiRow = 0; uiRow < 8; uiRow++) {
      const lpRow = 8 - uiRow;
      for (let col = 0; col < 8; col++) {
        const c = output.grid[uiRow][col];
        const r7 = Math.min(127, Math.round((c.r / 255) * 127));
        const g7 = Math.min(127, Math.round((c.g / 255) * 127));
        const b7 = Math.min(127, Math.round((c.b / 255) * 127));
        const idx = uiRow * 8 + col;
        const sig = `${r7},${g7},${b7}`;
        if (forceAll || this.lastSentGrid[idx] !== sig) {
          this.lastSentGrid[idx] = sig;
          const note = lpRow * 10 + (col + 1);
          specs.push(0x03, note, r7, g7, b7);
          changedCount++;
        }
      }
    }

    // Top row (91..98)
    for (let col = 0; col < 8; col++) {
      const c = output.topRow[col];
      const r7 = Math.min(127, Math.round((c.r / 255) * 127));
      const g7 = Math.min(127, Math.round((c.g / 255) * 127));
      const b7 = Math.min(127, Math.round((c.b / 255) * 127));
      const idx = 64 + col;
      const sig = `${r7},${g7},${b7}`;
      if (forceAll || this.lastSentGrid[idx] !== sig) {
        this.lastSentGrid[idx] = sig;
        specs.push(0x03, 91 + col, r7, g7, b7);
        changedCount++;
      }
    }

    // Right column (89, 79, ..., 19)
    for (let uiRow = 0; uiRow < 8; uiRow++) {
      const c = output.rightCol[uiRow];
      const r7 = Math.min(127, Math.round((c.r / 255) * 127));
      const g7 = Math.min(127, Math.round((c.g / 255) * 127));
      const b7 = Math.min(127, Math.round((c.b / 255) * 127));
      const idx = 72 + uiRow;
      const sig = `${r7},${g7},${b7}`;
      if (forceAll || this.lastSentGrid[idx] !== sig) {
        this.lastSentGrid[idx] = sig;
        const note = (8 - uiRow) * 10 + 9;
        specs.push(0x03, note, r7, g7, b7);
        changedCount++;
      }
    }

    if (specs.length > 0) {
      const msg = [0xf0, 0x00, 0x20, 0x29, 0x02, deviceId, 0x03, ...specs, 0xf7];
      this.selectedOutput.send(msg);
      if (forceAll || changedCount >= 48) {
        this.emitLog('out', `RGB Frame (${changedCount} pads)`, msg);
      }
    }
    return changedCount;
  }

  private sendMk2SysexFrame(output: VisualizerRenderOutput, forceAll: boolean): number {
    if (!this.selectedOutput) return 0;
    const payload: number[] = [];
    let changedCount = 0;

    for (let uiRow = 0; uiRow < 8; uiRow++) {
      const lpRow = 8 - uiRow;
      for (let col = 0; col < 8; col++) {
        const c = output.grid[uiRow][col];
        const r6 = Math.min(63, Math.round((c.r / 255) * 63));
        const g6 = Math.min(63, Math.round((c.g / 255) * 63));
        const b6 = Math.min(63, Math.round((c.b / 255) * 63));
        const idx = uiRow * 8 + col;
        const sig = `${r6},${g6},${b6}`;
        if (forceAll || this.lastSentGrid[idx] !== sig) {
          this.lastSentGrid[idx] = sig;
          const led = lpRow * 10 + (col + 1);
          payload.push(led, r6, g6, b6);
          changedCount++;
        }
      }
    }

    if (payload.length > 0) {
      const msg = [0xf0, 0x00, 0x20, 0x29, 0x02, 0x18, 0x0b, ...payload, 0xf7];
      this.selectedOutput.send(msg);
    }
    return changedCount;
  }

  private sendLaunchpadSFrame(output: VisualizerRenderOutput, forceAll: boolean): number {
    if (!this.selectedOutput) return 0;
    let changedCount = 0;

    for (let uiRow = 0; uiRow < 8; uiRow++) {
      for (let col = 0; col < 8; col++) {
        const c = output.grid[uiRow][col];
        const r2 = Math.min(3, Math.round((c.r / 255) * 3));
        const g2 = Math.min(3, Math.round((c.g / 255) * 3));
        const velocity = 16 * g2 + r2 + 12;
        const idx = uiRow * 8 + col;
        const sig = String(velocity);
        if (forceAll || this.lastSentGrid[idx] !== sig) {
          this.lastSentGrid[idx] = sig;
          const note = uiRow * 16 + col;
          this.selectedOutput.send([0x90, note, velocity]);
          changedCount++;
        }
      }
    }
    return changedCount;
  }

  private sendNoteFallbackFrame(output: VisualizerRenderOutput, forceAll: boolean): number {
    if (!this.selectedOutput) return 0;
    let changedCount = 0;
    for (let uiRow = 0; uiRow < 8; uiRow++) {
      const lpRow = 8 - uiRow;
      for (let col = 0; col < 8; col++) {
        const c = output.grid[uiRow][col];
        const lum = Math.max(c.r, c.g, c.b);
        let vel = 0;
        if (lum > 18) {
          if (c.r > c.g + 40 && c.r > c.b + 40) vel = 5; // red
          else if (c.r > 140 && c.g > 100 && c.b < 80) vel = 9; // amber
          else if (c.g > c.r && c.g > c.b) vel = 21; // green
          else if (c.b > c.r) vel = 45; // blue
          else vel = 3; // white
        }
        const idx = uiRow * 8 + col;
        const sig = String(vel);
        if (forceAll || this.lastSentGrid[idx] !== sig) {
          this.lastSentGrid[idx] = sig;
          const note = lpRow * 10 + (col + 1);
          this.selectedOutput.send([0x90, note, vel]);
          changedCount++;
        }
      }
    }
    return changedCount;
  }
}
