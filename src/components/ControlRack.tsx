import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  FolderOpen,
  Mic,
  MonitorSpeaker,
  Pause,
  Play,
  Radio,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FilePlaybackState } from '../audio/audioEngine';
import { LAUNCHPAD_PROFILES } from '../midi/launchpadMidi';
import {
  AudioInputDevice,
  AudioSourceType,
  ColorPaletteId,
  LaunchpadModelId,
  TabmeterPreset,
  VisualizerModeId,
  VisualizerSettings,
} from '../types/tabmeter';
import { COLOR_PALETTES, VISUALIZER_MODES } from '../visualizers/modes';

interface ControlRackProps {
  sourceType: AudioSourceType;
  sourceLabel: string;
  audioError: string | null;
  micDevices: AudioInputDevice[];
  selectedMicId: string;
  onSelectMicId: (id: string) => void;
  onStartTabAudio: () => void;
  onStartMicAudio: (deviceId?: string) => void;
  onStartFileAudio: (file: File) => void;
  onStartSynth: () => void;
  onStopAudio: () => void;
  filePlayback: FilePlaybackState | null;
  onToggleFilePlay: () => void;
  onSeekFile: (sec: number) => void;
  synthMuted: boolean;
  onToggleSynthMute: () => void;
  settings: VisualizerSettings;
  onChangeSettings: (patch: Partial<VisualizerSettings>) => void;
  model: LaunchpadModelId;
  onChangeModel: (model: LaunchpadModelId) => void;
  presets: TabmeterPreset[];
  onSavePreset: (name: string) => void;
  onLoadPreset: (preset: TabmeterPreset) => void;
  onDeletePreset: (id: string) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const ControlRack: React.FC<ControlRackProps> = ({
  sourceType,
  sourceLabel,
  audioError,
  micDevices,
  selectedMicId,
  onSelectMicId,
  onStartTabAudio,
  onStartMicAudio,
  onStartFileAudio,
  onStartSynth,
  onStopAudio,
  filePlayback,
  onToggleFilePlay,
  onSeekFile,
  synthMuted,
  onToggleSynthMute,
  settings,
  onChangeSettings,
  model,
  onChangeModel,
  presets,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [presetName, setPresetName] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onStartFileAudio(file);
      e.target.value = '';
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
  };

  return (
    <div className="bg-[#12161F] border border-white/10 rounded-xl divide-y divide-white/8">
      {/* Section 1: Audio Source */}
      <section className="p-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="text-sm font-semibold text-slate-100">Audio Input</h2>
          {sourceType !== 'none' && (
            <button
              type="button"
              onClick={onStopAudio}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3" />
              Stop Input
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={onStartTabAudio}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              sourceType === 'tab'
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-[#181D29] border-white/8 text-slate-300 hover:border-white/20 hover:text-white'
            }`}
          >
            <MonitorSpeaker className="w-3.5 h-3.5" />
            Tab Audio
          </button>

          <button
            type="button"
            onClick={() => onStartMicAudio(selectedMicId || undefined)}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              sourceType === 'mic'
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-[#181D29] border-white/8 text-slate-300 hover:border-white/20 hover:text-white'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            Mic / Line
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              sourceType === 'file'
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-[#181D29] border-white/8 text-slate-300 hover:border-white/20 hover:text-white'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Audio File
          </button>

          <button
            type="button"
            onClick={onStartSynth}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              sourceType === 'synth'
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-[#181D29] border-white/8 text-slate-300 hover:border-white/20 hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Test Groove
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="truncate">
            Active: <span className="text-slate-200">{sourceLabel}</span>
          </span>
          {sourceType === 'synth' && (
            <button
              type="button"
              onClick={onToggleSynthMute}
              className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
            >
              {synthMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {synthMuted ? 'Unmute Monitor' : 'Mute Monitor'}
            </button>
          )}
        </div>

        {/* Mic device dropdown when Mic is active or devices enumerated */}
        {sourceType === 'mic' && micDevices.length > 1 && (
          <div className="mt-3">
            <label htmlFor="mic-select" className="block text-xs text-slate-400 mb-1">
              Input Device
            </label>
            <select
              id="mic-select"
              value={selectedMicId}
              onChange={(e) => {
                onSelectMicId(e.target.value);
                onStartMicAudio(e.target.value);
              }}
              className="w-full bg-[#0E1117] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              {micDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* File transport bar */}
        {sourceType === 'file' && filePlayback && (
          <div className="mt-3 pt-3 border-t border-white/6 flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleFilePlay}
              className="p-1.5 rounded-md bg-[#181D29] border border-white/10 text-slate-200 hover:text-white"
              aria-label={filePlayback.isPlaying ? 'Pause audio file' : 'Play audio file'}
            >
              {filePlayback.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={filePlayback.duration || 100}
              step={0.1}
              value={filePlayback.currentTime}
              onChange={(e) => onSeekFile(parseFloat(e.target.value))}
              className="studio-slider flex-1"
              aria-label="Seek audio playback"
            />
            <span className="text-xs font-mono text-slate-400 shrink-0">
              {formatTime(filePlayback.currentTime)} / {formatTime(filePlayback.duration)}
            </span>
          </div>
        )}

        {audioError && (
          <p className="mt-3 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
            {audioError}
          </p>
        )}
      </section>

      {/* Section 2: Visualizer Mode */}
      <section className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-100">Visualizer Mode</h2>
          <span className="text-xs text-slate-400">
            {VISUALIZER_MODES.find((m) => m.id === settings.mode)?.name}
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 p-1 bg-[#0E1117] rounded-lg border border-white/8">
          {VISUALIZER_MODES.map((m) => {
            const active = settings.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeSettings({ mode: m.id as VisualizerModeId })}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1D2433] text-emerald-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.name}
              </button>
            );
          })}
        </div>

        <p className="mt-2.5 text-xs text-slate-400">
          {VISUALIZER_MODES.find((m) => m.id === settings.mode)?.description}
        </p>
      </section>

      {/* Section 3: Palette & Hardware Profile */}
      <section className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 mb-2.5">Color Palette</h2>
          <div className="space-y-1.5">
            {Object.values(COLOR_PALETTES).map((pal) => {
              const active = settings.palette === pal.id;
              const grad = `linear-gradient(90deg, rgb(${pal.stops[0].r},${pal.stops[0].g},${pal.stops[0].b}), rgb(${pal.stops[1].r},${pal.stops[1].g},${pal.stops[1].b}), rgb(${pal.stops[2].r},${pal.stops[2].g},${pal.stops[2].b}))`;
              return (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() => onChangeSettings({ palette: pal.id as ColorPaletteId })}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors ${
                    active
                      ? 'bg-[#181D29] border-emerald-500/50 text-white'
                      : 'bg-transparent border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span className="font-medium whitespace-nowrap">{pal.name}</span>
                  <span
                    className="w-14 h-2.5 rounded-sm border border-white/15 shrink-0"
                    style={{ background: grad }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-slate-100 mb-2.5">Launchpad Hardware</h2>
          <div className="space-y-1.5">
            {Object.values(LAUNCHPAD_PROFILES).map((prof) => {
              const active = model === prof.id;
              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => onChangeModel(prof.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors ${
                    active
                      ? 'bg-[#181D29] border-emerald-500/50 text-white'
                      : 'bg-transparent border-white/8 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span className="font-medium whitespace-nowrap">{prof.name}</span>
                  <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                    {prof.supportsRgb ? 'RGB' : 'RG'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4: Signal Calibration */}
      <section className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-100">Signal Calibration</h2>
          <button
            type="button"
            onClick={() =>
              onChangeSettings({
                gain: 1.35,
                smoothing: 0.72,
                noiseFloor: 0.06,
                peakDecay: 0.016,
                brightness: 0.95,
                dimIdlePads: true,
                mirrorHorizontal: false,
              })
            }
            className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
          >
            Reset Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="gain-slider" className="text-slate-300">
                Input Gain
              </label>
              <span className="font-mono text-slate-400">{settings.gain.toFixed(2)}x</span>
            </div>
            <input
              id="gain-slider"
              type="range"
              min={0.3}
              max={3.5}
              step={0.05}
              value={settings.gain}
              onChange={(e) => onChangeSettings({ gain: parseFloat(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="smooth-slider" className="text-slate-300">
                FFT Smoothing
              </label>
              <span className="font-mono text-slate-400">
                {Math.round(settings.smoothing * 100)}%
              </span>
            </div>
            <input
              id="smooth-slider"
              type="range"
              min={0}
              max={0.92}
              step={0.02}
              value={settings.smoothing}
              onChange={(e) => onChangeSettings({ smoothing: parseFloat(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="floor-slider" className="text-slate-300">
                Noise Gate
              </label>
              <span className="font-mono text-slate-400">
                {Math.round(settings.noiseFloor * 100)}%
              </span>
            </div>
            <input
              id="floor-slider"
              type="range"
              min={0}
              max={0.35}
              step={0.01}
              value={settings.noiseFloor}
              onChange={(e) => onChangeSettings({ noiseFloor: parseFloat(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="bright-slider" className="text-slate-300">
                LED Brightness
              </label>
              <span className="font-mono text-slate-400">
                {Math.round(settings.brightness * 100)}%
              </span>
            </div>
            <input
              id="bright-slider"
              type="range"
              min={0.15}
              max={1.0}
              step={0.05}
              value={settings.brightness}
              onChange={(e) => onChangeSettings({ brightness: parseFloat(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-white/6 flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.dimIdlePads}
              onChange={(e) => onChangeSettings({ dimIdlePads: e.target.checked })}
              className="accent-emerald-500 rounded"
            />
            Subtle Idle Backlight
          </label>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.mirrorHorizontal}
              onChange={(e) => onChangeSettings({ mirrorHorizontal: e.target.checked })}
              className="accent-emerald-500 rounded"
            />
            Flip Frequency Axis
          </label>
        </div>
      </section>

      {/* Section 5: Saved Presets */}
      <section className="p-5">
        <h2 className="text-sm font-semibold text-slate-100 mb-3">Saved Looks</h2>
        <form onSubmit={handleSavePreset} className="flex items-center gap-2 mb-3">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset name (e.g. Late Night Butterfly)"
            className="flex-1 min-w-0 bg-[#0E1117] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!presetName.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181D29] hover:bg-[#22293A] disabled:opacity-40 text-slate-100 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Save
          </button>
        </form>

        {presets.length === 0 ? (
          <p className="text-xs text-slate-500">
            No saved presets yet. Tune a mode and palette above to store it locally.
          </p>
        ) : (
          <div className="space-y-1.5">
            {presets.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0E1117] border border-white/8"
              >
                <button
                  type="button"
                  onClick={() => onLoadPreset(p)}
                  className="text-left flex-1 min-w-0 group"
                >
                  <div className="text-xs font-medium text-slate-200 group-hover:text-emerald-300 truncate transition-colors">
                    {p.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {VISUALIZER_MODES.find((m) => m.id === p.settings.mode)?.name} ·{' '}
                    {COLOR_PALETTES[p.settings.palette].name} ·{' '}
                    {LAUNCHPAD_PROFILES[p.model].shortName}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePreset(p.id)}
                  className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                  aria-label={`Delete preset ${p.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
