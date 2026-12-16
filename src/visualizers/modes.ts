import {
  AudioAnalysisFrame,
  ColorPaletteId,
  GridMatrix,
  LaunchpadModelId,
  RGBColor,
  VisualizerModeId,
  VisualizerRenderOutput,
  VisualizerSettings,
} from '../types/tabmeter';
import { quantizeLaunchpadSRG } from '../midi/launchpadMidi';

export interface VisualizerModeDefinition {
  id: VisualizerModeId;
  name: string;
  description: string;
}

export interface ColorPaletteDefinition {
  id: ColorPaletteId;
  name: string;
  stops: [RGBColor, RGBColor, RGBColor]; // low, mid, peak
}

export const VISUALIZER_MODES: VisualizerModeDefinition[] = [
  {
    id: 'spectrum',
    name: 'Spectrum',
    description: '8-band logarithmic frequency columns from sub-bass to air.',
  },
  {
    id: 'peaks',
    name: 'Peaks',
    description: 'Frequency columns with floating high-contrast peak-hold caps.',
  },
  {
    id: 'butterfly',
    name: 'Butterfly',
    description: 'Signature Tabmeter center-outward mirror wings across the grid.',
  },
  {
    id: 'vu',
    name: 'VU Meter',
    description: 'Classic vertical RMS and peak level meter with clip zone.',
  },
  {
    id: 'pulse',
    name: 'Pulse',
    description: 'Bass transient radial shockwaves layered with high-end shimmer.',
  },
];

export const COLOR_PALETTES: Record<ColorPaletteId, ColorPaletteDefinition> = {
  classic_vu: {
    id: 'classic_vu',
    name: 'Classic VU',
    stops: [
      { r: 16, g: 220, b: 105 },
      { r: 245, g: 185, b: 18 },
      { r: 245, g: 45, b: 55 },
    ],
  },
  novation_rgb: {
    id: 'novation_rgb',
    name: 'Novation RGB',
    stops: [
      { r: 18, g: 215, b: 235 },
      { r: 65, g: 110, b: 255 },
      { r: 245, g: 45, b: 195 },
    ],
  },
  thermal: {
    id: 'thermal',
    name: 'Thermal',
    stops: [
      { r: 200, g: 35, b: 25 },
      { r: 250, g: 130, b: 20 },
      { r: 255, g: 240, b: 140 },
    ],
  },
  launchpad_rg: {
    id: 'launchpad_rg',
    name: 'Classic RG',
    stops: [
      { r: 25, g: 245, b: 0 },
      { r: 255, g: 200, b: 0 },
      { r: 255, g: 25, b: 0 },
    ],
  },
  ice: {
    id: 'ice',
    name: 'Monochrome Ice',
    stops: [
      { r: 35, g: 95, b: 185 },
      { r: 95, g: 210, b: 255 },
      { r: 240, g: 250, b: 255 },
    ],
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function samplePaletteColor(paletteId: ColorPaletteId, t: number): RGBColor {
  const clamped = Math.max(0, Math.min(1, t));
  const [c0, c1, c2] = COLOR_PALETTES[paletteId].stops;
  if (clamped < 0.55) {
    const k = clamped / 0.55;
    return {
      r: Math.round(lerp(c0.r, c1.r, k)),
      g: Math.round(lerp(c0.g, c1.g, k)),
      b: Math.round(lerp(c0.b, c1.b, k)),
    };
  }
  const k = (clamped - 0.55) / 0.45;
  return {
    r: Math.round(lerp(c1.r, c2.r, k)),
    g: Math.round(lerp(c1.g, c2.g, k)),
    b: Math.round(lerp(c1.b, c2.b, k)),
  };
}

function scaleColor(color: RGBColor, factor: number): RGBColor {
  return {
    r: Math.round(color.r * factor),
    g: Math.round(color.g * factor),
    b: Math.round(color.b * factor),
  };
}

function makeEmptyGrid(dimIdle: boolean): GridMatrix {
  const idle: RGBColor = dimIdle ? { r: 10, g: 13, b: 18 } : { r: 0, g: 0, b: 0 };
  return Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ ...idle })));
}

let pulsePhase = 0;

export function renderVisualizerFrame(
  frame: AudioAnalysisFrame,
  settings: VisualizerSettings,
  model: LaunchpadModelId
): VisualizerRenderOutput {
  const grid = makeEmptyGrid(settings.dimIdlePads);
  const idleCtrl: RGBColor = settings.dimIdlePads ? { r: 8, g: 10, b: 14 } : { r: 0, g: 0, b: 0 };
  const topRow: RGBColor[] = Array.from({ length: 8 }, () => ({ ...idleCtrl }));
  const rightCol: RGBColor[] = Array.from({ length: 8 }, () => ({ ...idleCtrl }));

  const bands = settings.mirrorHorizontal
    ? [...frame.bands].reverse()
    : frame.bands;
  const peaks = settings.mirrorHorizontal
    ? [...frame.peaks].reverse()
    : frame.peaks;

  if (settings.mode === 'spectrum' || settings.mode === 'peaks') {
    for (let col = 0; col < 8; col++) {
      const level = bands[col];
      const exactRows = level * 8;
      const fullRows = Math.floor(exactRows);
      const frac = exactRows - fullRows;

      for (let step = 0; step < 8; step++) {
        const uiRow = 7 - step; // bottom-to-top
        const t = step / 7;
        if (step < fullRows) {
          grid[uiRow][col] = scaleColor(samplePaletteColor(settings.palette, t), settings.brightness);
        } else if (step === fullRows && frac > 0.08) {
          grid[uiRow][col] = scaleColor(
            samplePaletteColor(settings.palette, t),
            settings.brightness * Math.max(0.2, frac)
          );
        }
      }

      if (settings.mode === 'peaks') {
        const peakVal = peaks[col];
        if (peakVal > 0.05) {
          const peakStep = Math.min(7, Math.floor(peakVal * 7.99));
          const peakRow = 7 - peakStep;
          grid[peakRow][col] = scaleColor({ r: 255, g: 255, b: 255 }, settings.brightness);
        }
      }

      // Top control row gently mirrors band peak presence
      if (bands[col] > 0.55) {
        topRow[col] = scaleColor(samplePaletteColor(settings.palette, bands[col]), settings.brightness * 0.65);
      }
    }
  } else if (settings.mode === 'butterfly') {
    // Symmetric horizontal/vertical wing pattern expanding from center rows (3 & 4) and center cols (3 & 4)
    for (let distCol = 0; distCol < 4; distCol++) {
      const energy = (bands[distCol * 2] + bands[distCol * 2 + 1]) / 2;
      const wingSpan = energy * 4;
      const leftCol = 3 - distCol;
      const rightColIdx = 4 + distCol;

      for (let distRow = 0; distRow < 4; distRow++) {
        const intensity = Math.max(0, Math.min(1, wingSpan - distRow * 0.85));
        if (intensity > 0.08) {
          const t = (distCol + distRow) / 6;
          const colColor = scaleColor(
            samplePaletteColor(settings.palette, t),
            settings.brightness * Math.min(1, 0.35 + intensity * 0.65)
          );
          const topUiRow = 3 - distRow;
          const botUiRow = 4 + distRow;
          grid[topUiRow][leftCol] = colColor;
          grid[topUiRow][rightColIdx] = colColor;
          grid[botUiRow][leftCol] = colColor;
          grid[botUiRow][rightColIdx] = colColor;
        }
      }
    }

    // Center flare on bass transients
    if (frame.transient > 0.15) {
      const flare = scaleColor({ r: 255, g: 255, b: 255 }, settings.brightness * Math.min(1, frame.transient * 1.2));
      grid[3][3] = flare;
      grid[3][4] = flare;
      grid[4][3] = flare;
      grid[4][4] = flare;
    }
  } else if (settings.mode === 'vu') {
    // Left 4 columns = RMS body level, Right 4 columns = Peak / Fast transient meter
    const leftLevel = frame.rms * 8;
    const rightLevel = frame.peakLevel * 8;

    for (let step = 0; step < 8; step++) {
      const uiRow = 7 - step;
      const t = step / 7;
      const zoneColor = samplePaletteColor(settings.palette, t);

      const leftIntensity = Math.max(0, Math.min(1, leftLevel - step));
      const rightIntensity = Math.max(0, Math.min(1, rightLevel - step));

      for (let c = 0; c < 4; c++) {
        if (leftIntensity > 0.08) {
          grid[uiRow][c] = scaleColor(zoneColor, settings.brightness * leftIntensity);
        }
      }
      for (let c = 4; c < 8; c++) {
        if (rightIntensity > 0.08) {
          grid[uiRow][c] = scaleColor(zoneColor, settings.brightness * rightIntensity);
        }
      }

      if (step < Math.ceil(rightLevel)) {
        rightCol[uiRow] = scaleColor(zoneColor, settings.brightness * 0.75);
      }
    }

    if (frame.isClipping) {
      const clipRed = scaleColor({ r: 255, g: 25, b: 25 }, settings.brightness);
      topRow.fill(clipRed);
    }
  } else if (settings.mode === 'pulse') {
    pulsePhase = (pulsePhase + 0.08 + frame.bassEnergy * 0.35) % (Math.PI * 2);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const dx = Math.abs(c - 3.5);
        const dy = Math.abs(r - 3.5);
        const dist = Math.sqrt(dx * dx + dy * dy) / 4.95; // 0..1 from center
        const wave = Math.sin(dist * 7 - pulsePhase) * 0.5 + 0.5;
        const energy = frame.bassEnergy * (1 - dist * 0.55) + frame.highEnergy * dist * 0.7;
        const val = Math.max(0, Math.min(1, wave * 0.4 + energy * 1.15 - 0.15));
        if (val > 0.06) {
          const color = samplePaletteColor(settings.palette, Math.min(1, dist * 0.7 + frame.transient * 0.5));
          grid[r][c] = scaleColor(color, settings.brightness * val);
        }
      }
    }
  }

  // Right column acts as a subtle 8-step overall energy meter when not in VU mode
  if (settings.mode !== 'vu') {
    const meterRows = Math.round(frame.peakLevel * 8);
    for (let step = 0; step < meterRows; step++) {
      const uiRow = 7 - step;
      rightCol[uiRow] = scaleColor(samplePaletteColor(settings.palette, step / 7), settings.brightness * 0.65);
    }
  }

  // Hardware color-space accuracy: quantize Launchpad S preview to 2-bit RG LEDs
  if (model === 's') {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        grid[r][c] = quantizeLaunchpadSRG(grid[r][c]);
      }
      topRow[r] = quantizeLaunchpadSRG(topRow[r]);
      rightCol[r] = quantizeLaunchpadSRG(rightCol[r]);
    }
  }

  return { grid, topRow, rightCol };
}
