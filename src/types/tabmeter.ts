export interface RGBColor {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
}

// 8x8 matrix: row 0 is top, row 7 is bottom; col 0 is left, col 7 is right
export type GridMatrix = RGBColor[][];

export type LaunchpadModelId = 'mini_mk3' | 'x' | 'mk2' | 's';

export interface LaunchpadProfile {
  id: LaunchpadModelId;
  name: string;
  shortName: string;
  generation: string;
  supportsRgb: boolean;
  topButtonShape: 'square' | 'round';
  sideButtonShape: 'square' | 'round';
  padShape: 'square';
  sysexDeviceId: number;
  notes: string;
}

export type VisualizerModeId = 'spectrum' | 'peaks' | 'butterfly' | 'vu' | 'pulse';

export type ColorPaletteId = 'classic_vu' | 'novation_rgb' | 'thermal' | 'launchpad_rg' | 'ice';

export type AudioSourceType = 'none' | 'tab' | 'mic' | 'file' | 'synth';

export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

export interface AudioAnalysisFrame {
  bands: number[]; // 8 normalized bands [0..1]
  peaks: number[]; // 8 normalized peak holds [0..1]
  rms: number; // [0..1]
  peakLevel: number; // [0..1]
  bassEnergy: number; // [0..1]
  midEnergy: number; // [0..1]
  highEnergy: number; // [0..1]
  transient: number; // [0..1] beat/onset spike
  spectrumBins: Uint8Array;
  sampleRate: number;
  isClipping: boolean;
}

export interface VisualizerSettings {
  mode: VisualizerModeId;
  palette: ColorPaletteId;
  gain: number; // 0.3 to 3.5
  smoothing: number; // 0.0 to 0.92
  noiseFloor: number; // 0.0 to 0.35
  peakDecay: number; // 0.005 to 0.05
  brightness: number; // 0.15 to 1.0
  dimIdlePads: boolean;
  mirrorHorizontal: boolean;
}

export interface VisualizerRenderOutput {
  grid: GridMatrix; // 8x8
  topRow: RGBColor[]; // 8 top control buttons
  rightCol: RGBColor[]; // 8 right scene buttons
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export interface MidiLogEntry {
  id: number;
  timestamp: number;
  direction: 'out' | 'in';
  summary: string;
  bytes: string;
}

export interface TabmeterPreset {
  id: string;
  name: string;
  model: LaunchpadModelId;
  settings: VisualizerSettings;
  createdAt: number;
}

export type WorkspaceTab = 'studio' | 'midi' | 'guide';
