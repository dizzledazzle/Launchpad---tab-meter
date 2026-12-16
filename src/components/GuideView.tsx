import React from 'react';
import { MonitorSpeaker, Usb, Layers, Sliders } from 'lucide-react';

export const GuideView: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-[#12161F] border border-white/10 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-slate-100 mb-2">
          How Tabmeter Works
        </h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          Tabmeter captures real-time audio directly inside your browser using the Web Audio API, splits the spectrum into eight perceptual frequency bands, and streams frame-diffed LED colors to your Novation Launchpad over USB Web MIDI—with zero desktop drivers or installers.
        </p>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <MonitorSpeaker className="w-4 h-4 text-emerald-400" />
              01. Capturing Browser Tab Audio
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Click <span className="text-slate-200 font-medium">Tab Audio</span> in the header or Audio Input panel. Choose the browser tab playing music or video (Spotify, YouTube, SoundCloud, Bandcamp), and ensure <span className="text-slate-200 font-medium">Also share tab audio</span> is toggled on before confirming. Tabmeter immediately discards the video feed and processes only the audio stream.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Usb className="w-4 h-4 text-emerald-400" />
              02. Connecting Your Launchpad
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Plug in your Launchpad (Mini MK3, Launchpad X, MK2, or Classic/S) via USB, open <span className="text-slate-200 font-medium">MIDI & Protocol</span>, and click <span className="text-slate-200 font-medium">Enable Web MIDI</span>. Allow SysEx access when prompted so Tabmeter can switch your Launchpad into Programmer Mode and push full 24-bit RGB LED frames.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Sliders className="w-4 h-4 text-emerald-400" />
              03. Dialing In Response
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              If quiet background hum lights up the bottom row, raise <span className="text-slate-200 font-medium">Noise Gate</span> slightly. Use <span className="text-slate-200 font-medium">Input Gain</span> to match quiet browser streams or hot DJ mixer line-ins, and adjust <span className="text-slate-200 font-medium">FFT Smoothing</span> to trade snappy transients for fluid motion.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Layers className="w-4 h-4 text-emerald-400" />
              04. Built for Future Modules
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Audio analysis, visualizer renderers, and Web MIDI hardware drivers are decoupled cleanly so additional Launchpad projects—such as step sequencers, beat-synced lightshows, drum pads, or custom grid games—can plug directly into the same 8×8 frame & MIDI pipeline.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
