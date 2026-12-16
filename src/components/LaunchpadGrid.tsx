import React, { useImperativeHandle, useRef, forwardRef } from 'react';
import { LAUNCHPAD_PROFILES } from '../midi/launchpadMidi';
import { LaunchpadModelId, RGBColor, VisualizerRenderOutput } from '../types/tabmeter';

export interface LaunchpadGridHandle {
  applyFrame: (output: VisualizerRenderOutput, pressedKeys?: Set<string>) => void;
}

interface LaunchpadGridProps {
  model: LaunchpadModelId;
  onPadPointer?: (row: number, col: number, pressed: boolean) => void;
}

function rgbToStyle(c: RGBColor): { bg: string; glow: string } {
  const maxVal = Math.max(c.r, c.g, c.b);
  if (maxVal <= 12) {
    return {
      bg: `rgb(${Math.max(22, c.r + 18)}, ${Math.max(26, c.g + 22)}, ${Math.max(34, c.b + 28)})`,
      glow: 'inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -2px 4px rgba(0,0,0,0.45)',
    };
  }
  const alpha = Math.min(0.65, (maxVal / 255) * 0.65);
  return {
    bg: `rgb(${c.r}, ${c.g}, ${c.b})`,
    glow: `0 0 16px rgba(${c.r}, ${c.g}, ${c.b}, ${alpha.toFixed(2)}), inset 0 0 8px rgba(255,255,255,0.22)`,
  };
}

const TOP_LABELS_MK3 = ['▲', '▼', '◀', '▶', 'Sess', 'Drums', 'Keys', 'User'];
const SIDE_LABELS = ['>', '>', '>', '>', '>', '>', '>', 'Stop'];

export const LaunchpadGrid = forwardRef<LaunchpadGridHandle, LaunchpadGridProps>(
  ({ model, onPadPointer }, ref) => {
    const profile = LAUNCHPAD_PROFILES[model];
    const padRefs = useRef<Array<HTMLButtonElement | null>>(new Array(64).fill(null));
    const topRefs = useRef<Array<HTMLDivElement | null>>(new Array(8).fill(null));
    const sideRefs = useRef<Array<HTMLDivElement | null>>(new Array(8).fill(null));

    useImperativeHandle(ref, () => ({
      applyFrame(output: VisualizerRenderOutput, pressedKeys?: Set<string>) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const el = padRefs.current[r * 8 + c];
            if (!el) continue;
            const isPressed = pressedKeys?.has(`${r}:${c}`);
            const color = isPressed
              ? { r: 255, g: 255, b: 255 }
              : output.grid[r][c];
            const { bg, glow } = rgbToStyle(color);
            el.style.backgroundColor = bg;
            el.style.boxShadow = glow;
          }
        }

        for (let c = 0; c < 8; c++) {
          const el = topRefs.current[c];
          if (!el) continue;
          const { bg, glow } = rgbToStyle(output.topRow[c]);
          el.style.backgroundColor = bg;
          el.style.boxShadow = glow;
        }

        for (let r = 0; r < 8; r++) {
          const el = sideRefs.current[r];
          if (!el) continue;
          const { bg, glow } = rgbToStyle(output.rightCol[r]);
          el.style.backgroundColor = bg;
          el.style.boxShadow = glow;
        }
      },
    }));

    const isRoundCtrl = profile.topButtonShape === 'round';

    return (
      <div className="w-full max-w-[540px] mx-auto select-none">
        {/* Matte Anodized Hardware Chassis */}
        <div
          className="relative rounded-2xl bg-[#141821] border border-white/12 p-4 sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          aria-label={`${profile.name} interactive hardware grid`}
        >
          {/* Top Function Row (8 buttons + Corner Hardware Mark) */}
          <div className="grid grid-cols-9 gap-2 sm:gap-2.5 mb-2.5 sm:mb-3 items-center">
            {Array.from({ length: 8 }).map((_, col) => (
              <div
                key={`top-${col}`}
                ref={(el) => {
                  topRefs.current[col] = el;
                }}
                className={`aspect-square flex items-center justify-center border border-white/10 transition-transform duration-75 ${
                  isRoundCtrl ? 'rounded-full scale-[0.82]' : 'rounded-[5px]'
                }`}
                style={{
                  backgroundColor: 'rgb(22, 26, 34)',
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -2px 4px rgba(0,0,0,0.45)',
                }}
                title={`Top Button ${col + 1}`}
              >
                <span className="text-[9px] font-mono text-white/35 pointer-events-none select-none">
                  {TOP_LABELS_MK3[col]}
                </span>
              </div>
            ))}

            {/* Top-right hardware insignia corner */}
            <div className="aspect-square flex items-center justify-center rounded-[5px] bg-[#0E1117] border border-white/8">
              <div className="grid grid-cols-2 gap-0.5 opacity-60">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-[1px]" />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-[1px]" />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-[1px]" />
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-[1px]" />
              </div>
            </div>
          </div>

          {/* Main 8x8 Pad Matrix + Right Scene Column */}
          <div className="grid grid-cols-9 gap-2 sm:gap-2.5">
            {Array.from({ length: 8 }).map((_, row) => (
              <React.Fragment key={`row-${row}`}>
                {Array.from({ length: 8 }).map((__, col) => (
                  <button
                    key={`pad-${row}-${col}`}
                    type="button"
                    ref={(el) => {
                      padRefs.current[row * 8 + col] = el;
                    }}
                    onPointerDown={() => onPadPointer?.(row, col, true)}
                    onPointerUp={() => onPadPointer?.(row, col, false)}
                    onPointerLeave={() => onPadPointer?.(row, col, false)}
                    className="aspect-square rounded-[6px] border border-white/10 cursor-pointer transition-transform duration-75 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    style={{
                      backgroundColor: 'rgb(22, 26, 34)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -2px 4px rgba(0,0,0,0.45)',
                    }}
                    aria-label={`Pad row ${8 - row} column ${col + 1}`}
                  />
                ))}

                {/* Right Scene Launch Column */}
                <div
                  key={`side-${row}`}
                  ref={(el) => {
                    sideRefs.current[row] = el;
                  }}
                  className={`aspect-square flex items-center justify-center border border-white/10 ${
                    isRoundCtrl ? 'rounded-full scale-[0.82]' : 'rounded-[5px]'
                  }`}
                  style={{
                    backgroundColor: 'rgb(22, 26, 34)',
                    boxShadow:
                      'inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -2px 4px rgba(0,0,0,0.45)',
                  }}
                  title={`Scene ${row + 1}`}
                >
                  <span className="text-[9px] font-mono text-white/30 pointer-events-none select-none">
                    {SIDE_LABELS[row]}
                  </span>
                </div>
              </React.Fragment>
            ))}
          </div>

          {/* Subtle recessed bottom chassis label */}
          <div className="mt-3.5 pt-2.5 border-t border-white/6 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>{profile.name}</span>
            <span>{profile.supportsRgb ? 'RGB 24-bit' : 'RG 2-bit Matrix'}</span>
          </div>
        </div>
      </div>
    );
  }
);

LaunchpadGrid.displayName = 'LaunchpadGrid';
