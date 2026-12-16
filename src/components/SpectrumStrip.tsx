import React, { useImperativeHandle, useRef, forwardRef } from 'react';
import { AudioAnalysisFrame, ColorPaletteId } from '../types/tabmeter';
import { samplePaletteColor } from '../visualizers/modes';

export interface SpectrumStripHandle {
  draw: (frame: AudioAnalysisFrame, palette: ColorPaletteId, fps: number) => void;
}

const BAND_LABELS = ['60Hz', '130Hz', '260Hz', '520Hz', '1.1k', '2.4k', '5.2k', '11k'];

export const SpectrumStrip = forwardRef<SpectrumStripHandle>((_, ref) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rmsRef = useRef<HTMLSpanElement | null>(null);
  const peakRef = useRef<HTMLSpanElement | null>(null);
  const fpsRef = useRef<HTMLSpanElement | null>(null);

  useImperativeHandle(ref, () => ({
    draw(frame: AudioAnalysisFrame, palette: ColorPaletteId, fps: number) {
      if (rmsRef.current) {
        const db = frame.rms > 0.001 ? Math.max(-60, Math.round(20 * Math.log10(frame.rms))) : -60;
        rmsRef.current.textContent = `${db} dB`;
      }
      if (peakRef.current) {
        const db =
          frame.peakLevel > 0.001 ? Math.max(-60, Math.round(20 * Math.log10(frame.peakLevel))) : -60;
        peakRef.current.textContent = frame.isClipping ? 'CLIP' : `${db} dB`;
      }
      if (fpsRef.current) {
        fpsRef.current.textContent = `${fps} FPS`;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Draw subtle horizontal guide line
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.stroke();

      // Draw 8 band bars cleanly aligned
      const gap = 8;
      const barW = (w - gap * 7) / 8;
      for (let i = 0; i < 8; i++) {
        const val = frame.bands[i];
        const peak = frame.peaks[i];
        const x = i * (barW + gap);
        const barH = Math.max(2, val * (h - 6));
        const c = samplePaletteColor(palette, val);

        ctx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${val > 0.02 ? 0.88 : 0.15})`;
        ctx.fillRect(x, h - barH, barW, barH);

        if (peak > 0.04) {
          const peakY = Math.max(1, h - peak * (h - 6));
          ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
          ctx.fillRect(x, peakY, barW, 2);
        }
      }
    },
  }));

  return (
    <div className="w-full max-w-[540px] mx-auto bg-[#12161F] border border-white/10 rounded-xl p-4">
      <div className="flex items-center justify-between text-xs text-slate-400 mb-2.5">
        <span className="font-medium text-slate-300">8-Band Frequency Analyzer</span>
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span>
            RMS <span ref={rmsRef} className="text-slate-200">-60 dB</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Peak <span ref={peakRef} className="text-slate-200">-60 dB</span>
          </span>
          <span aria-hidden="true">·</span>
          <span ref={fpsRef} className="text-slate-300">
            60 FPS
          </span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={480}
        height={64}
        className="w-full h-16 block rounded-md bg-[#0B0E14] border border-white/6"
      />

      <div className="grid grid-cols-8 gap-2 mt-1.5 text-center font-mono text-[10px] text-slate-500">
        {BAND_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  );
});

SpectrumStrip.displayName = 'SpectrumStrip';
