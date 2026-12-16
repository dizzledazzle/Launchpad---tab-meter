import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FilePlaybackState, TabmeterAudioEngine } from './audio/audioEngine';
import { ControlRack } from './components/ControlRack';
import { GuideView } from './components/GuideView';
import { LaunchpadGrid, LaunchpadGridHandle } from './components/LaunchpadGrid';
import { MidiMonitorView } from './components/MidiMonitorView';
import { SpectrumStrip, SpectrumStripHandle } from './components/SpectrumStrip';
import { LAUNCHPAD_PROFILES, LaunchpadMidiEngine } from './midi/launchpadMidi';
import {
  AudioInputDevice,
  AudioSourceType,
  LaunchpadModelId,
  MidiDeviceInfo,
  MidiLogEntry,
  TabmeterPreset,
  VisualizerRenderOutput,
  VisualizerSettings,
  WorkspaceTab,
} from './types/tabmeter';
import {
  COLOR_PALETTES,
  renderVisualizerFrame,
  samplePaletteColor,
  VISUALIZER_MODES,
} from './visualizers/modes';

const DEFAULT_SETTINGS: VisualizerSettings = {
  mode: 'butterfly',
  palette: 'classic_vu',
  gain: 1.35,
  smoothing: 0.72,
  noiseFloor: 0.06,
  peakDecay: 0.016,
  brightness: 0.95,
  dimIdlePads: true,
  mirrorHorizontal: false,
};

const PRESETS_STORAGE_KEY = 'tabmeter.presets.v1';
const SETTINGS_STORAGE_KEY = 'tabmeter.settings.v1';

function loadStoredSettings(): { model: LaunchpadModelId; settings: VisualizerSettings } {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { model: 'mini_mk3', settings: DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      model: parsed.model && LAUNCHPAD_PROFILES[parsed.model as LaunchpadModelId] ? parsed.model : 'mini_mk3',
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    };
  } catch {
    return { model: 'mini_mk3', settings: DEFAULT_SETTINGS };
  }
}

function loadStoredPresets(): TabmeterPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TabmeterPreset[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const initial = loadStoredSettings();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [model, setModel] = useState<LaunchpadModelId>(initial.model);
  const [settings, setSettings] = useState<VisualizerSettings>(initial.settings);
  const [presets, setPresets] = useState<TabmeterPreset[]>(loadStoredPresets);

  // Audio state
  const [sourceType, setSourceType] = useState<AudioSourceType>('none');
  const [sourceLabel, setSourceLabel] = useState<string>('No input connected');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [micDevices, setMicDevices] = useState<AudioInputDevice[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [filePlayback, setFilePlayback] = useState<FilePlaybackState | null>(null);
  const [synthMuted, setSynthMuted] = useState<boolean>(false);

  // MIDI state
  const [midiConnected, setMidiConnected] = useState<boolean>(false);
  const [sysexGranted, setSysexGranted] = useState<boolean>(false);
  const [midiError, setMidiError] = useState<string | null>(null);
  const [midiOutputs, setMidiOutputs] = useState<MidiDeviceInfo[]>([]);
  const [selectedOutputId, setSelectedOutputId] = useState<string>('');
  const [midiFps, setMidiFps] = useState<number>(45);
  const [midiLogs, setMidiLogs] = useState<MidiLogEntry[]>([]);

  // Engine refs
  const audioRef = useRef<TabmeterAudioEngine | null>(null);
  const midiRef = useRef<LaunchpadMidiEngine | null>(null);
  const gridRef = useRef<LaunchpadGridHandle | null>(null);
  const stripRef = useRef<SpectrumStripHandle | null>(null);

  // Mutable animation loop refs to avoid restarting RAF on slider drags
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const modelRef = useRef(model);
  modelRef.current = model;
  const midiFpsRef = useRef(midiFps);
  midiFpsRef.current = midiFps;
  const pressedPadsRef = useRef<Set<string>>(new Set());
  const sweepUntilRef = useRef<number>(0);

  if (!audioRef.current) {
    audioRef.current = new TabmeterAudioEngine();
  }
  if (!midiRef.current) {
    midiRef.current = new LaunchpadMidiEngine();
  }

  // Persist settings & presets
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ model, settings }));
    } catch {
      // ignore storage quota errors
    }
  }, [model, settings]);

  useEffect(() => {
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
    } catch {
      // ignore
    }
  }, [presets]);

  // Keep Analyser smoothing synced
  useEffect(() => {
    audioRef.current?.setSmoothing(settings.smoothing);
  }, [settings.smoothing]);

  // Wire MIDI logs and hardware pad presses
  useEffect(() => {
    const midi = midiRef.current!;
    midi.setLogListener((entry) => {
      setMidiLogs((prev) => [entry, ...prev].slice(0, 80));
    });
    midi.setPadInputListener((row, col, pressed) => {
      const key = `${row}:${col}`;
      if (pressed) pressedPadsRef.current.add(key);
      else pressedPadsRef.current.delete(key);
    });
    return () => {
      audioRef.current?.dispose();
    };
  }, []);

  // Poll file transport progress when playing a local file
  useEffect(() => {
    if (sourceType !== 'file') {
      setFilePlayback(null);
      return;
    }
    const id = window.setInterval(() => {
      const st = audioRef.current?.getFilePlaybackState() || null;
      setFilePlayback(st);
    }, 250);
    return () => window.clearInterval(id);
  }, [sourceType]);

  // Main 60 FPS Render & MIDI Stream Loop
  useEffect(() => {
    let rafId = 0;
    let lastMidiSend = 0;
    let fpsFrames = 0;
    let fpsLastTick = performance.now();
    let currentFps = 60;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);

      fpsFrames++;
      if (now - fpsLastTick >= 500) {
        currentFps = Math.round((fpsFrames * 1000) / (now - fpsLastTick));
        fpsFrames = 0;
        fpsLastTick = now;
      }

      const activeSettings = settingsRef.current;
      const activeModel = modelRef.current;
      const audioFrame = audioRef.current!.readFrame(
        activeSettings.gain,
        activeSettings.noiseFloor,
        activeSettings.peakDecay
      );

      let renderOutput: VisualizerRenderOutput;
      if (now < sweepUntilRef.current) {
        // Rainbow diagonal sweep test pattern
        const progress = 1 - (sweepUntilRef.current - now) / 1400;
        const grid = Array.from({ length: 8 }, (_, r) =>
          Array.from({ length: 8 }, (__, c) => {
            const diag = (r + c) / 14;
            const dist = Math.abs(diag - progress);
            const intensity = Math.max(0, 1 - dist * 4.5);
            const col = samplePaletteColor(activeSettings.palette, diag);
            return {
              r: Math.round(col.r * intensity * activeSettings.brightness),
              g: Math.round(col.g * intensity * activeSettings.brightness),
              b: Math.round(col.b * intensity * activeSettings.brightness),
            };
          })
        );
        const bar = Array.from({ length: 8 }, (_, i) =>
          samplePaletteColor(activeSettings.palette, (i / 7 + progress) % 1)
        );
        renderOutput = { grid, topRow: bar, rightCol: bar };
      } else {
        renderOutput = renderVisualizerFrame(audioFrame, activeSettings, activeModel);
      }

      if (pressedPadsRef.current.size > 0) {
        pressedPadsRef.current.forEach((key) => {
          const [rStr, cStr] = key.split(':');
          const r = Number(rStr);
          const c = Number(cStr);
          if (renderOutput.grid[r]?.[c]) {
            renderOutput.grid[r][c] = { r: 255, g: 255, b: 255 };
          }
        });
      }

      gridRef.current?.applyFrame(renderOutput, pressedPadsRef.current);
      stripRef.current?.draw(audioFrame, activeSettings.palette, currentFps);

      // Rate-capped MIDI hardware push
      const minInterval = 1000 / Math.max(15, midiFpsRef.current);
      if (now - lastMidiSend >= minInterval) {
        lastMidiSend = now;
        midiRef.current?.sendFrame(renderOutput, activeModel);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Audio Handlers
  const handleStartTabAudio = useCallback(async () => {
    setAudioError(null);
    const res = await audioRef.current!.startTabAudio(() => {
      setSourceType('none');
      setSourceLabel('No input connected');
    });
    if (res.ok) {
      setSourceType('tab');
      setSourceLabel(audioRef.current!.getSourceLabel());
    } else if (res.error) {
      setAudioError(res.error);
    }
  }, []);

  const handleStartMicAudio = useCallback(async (deviceId?: string) => {
    setAudioError(null);
    const res = await audioRef.current!.startMicInput(deviceId);
    if (res.ok) {
      setSourceType('mic');
      setSourceLabel(audioRef.current!.getSourceLabel());
      const devs = await audioRef.current!.listInputDevices();
      setMicDevices(devs);
      if (!deviceId && devs.length > 0) {
        setSelectedMicId(devs[0].deviceId);
      }
    } else if (res.error) {
      setAudioError(res.error);
    }
  }, []);

  const handleStartFileAudio = useCallback(async (file: File) => {
    setAudioError(null);
    const res = await audioRef.current!.startFileAudio(file);
    if (res.ok) {
      setSourceType('file');
      setSourceLabel(audioRef.current!.getSourceLabel());
      setFilePlayback(audioRef.current!.getFilePlaybackState());
    } else if (res.error) {
      setAudioError(res.error);
    }
  }, []);

  const handleStartSynth = useCallback(() => {
    setAudioError(null);
    audioRef.current!.startTestSynth();
    setSourceType('synth');
    setSourceLabel(audioRef.current!.getSourceLabel());
  }, []);

  const handleStopAudio = useCallback(() => {
    audioRef.current!.stopActiveSource();
    setSourceType('none');
    setSourceLabel('No input connected');
    setFilePlayback(null);
  }, []);

  const handleToggleSynthMute = useCallback(() => {
    const next = !synthMuted;
    setSynthMuted(next);
    audioRef.current?.setSynthMuted(next);
  }, [synthMuted]);

  // MIDI Handlers
  const handleConnectMidi = useCallback(async () => {
    setMidiError(null);
    const res = await midiRef.current!.connect();
    if (!res.ok) {
      setMidiError(res.error || 'Could not initialize Web MIDI.');
      return;
    }
    setMidiConnected(true);
    setSysexGranted(res.sysex);
    setMidiOutputs(res.outputs);

    // Auto-select a Launchpad output if detected
    const lp = res.outputs.find((o) => o.name.toLowerCase().includes('launchpad'));
    if (lp && !selectedOutputId) {
      setSelectedOutputId(lp.id);
      midiRef.current!.selectOutput(lp.id, modelRef.current);
    }

    midiRef.current!.onDeviceStateChange((updated) => {
      setMidiOutputs(updated);
    });
  }, [selectedOutputId]);

  const handleSelectOutput = useCallback(
    (id: string) => {
      setSelectedOutputId(id);
      midiRef.current?.selectOutput(id || null, model);
    },
    [model]
  );

  const handleChangeModel = useCallback(
    (nextModel: LaunchpadModelId) => {
      setModel(nextModel);
      if (selectedOutputId) {
        midiRef.current?.selectOutput(selectedOutputId, nextModel);
      }
    },
    [selectedOutputId]
  );

  const handlePadPointer = useCallback((row: number, col: number, pressed: boolean) => {
    const key = `${row}:${col}`;
    if (pressed) pressedPadsRef.current.add(key);
    else pressedPadsRef.current.delete(key);
  }, []);

  const handleRunSweepTest = useCallback(() => {
    sweepUntilRef.current = performance.now() + 1400;
  }, []);

  const handleClearHardware = useCallback(() => {
    sweepUntilRef.current = 0;
    midiRef.current?.clearAll(model);
  }, [model]);

  // Settings & Presets
  const handleChangeSettings = useCallback((patch: Partial<VisualizerSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSavePreset = useCallback(
    (name: string) => {
      const next: TabmeterPreset = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        model,
        settings,
        createdAt: Date.now(),
      };
      setPresets((prev) => [next, ...prev]);
    },
    [model, settings]
  );

  const handleLoadPreset = useCallback(
    (preset: TabmeterPreset) => {
      setSettings(preset.settings);
      handleChangeModel(preset.model);
    },
    [handleChangeModel]
  );

  const handleDeletePreset = useCallback((id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const selectedOutputName =
    midiOutputs.find((o) => o.id === selectedOutputId)?.name || 'Virtual Simulator';

  return (
    <div className="min-h-screen bg-[#0B0D12] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-white/10 bg-[#0E1117]">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tabmeter
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'studio'
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Visualizer Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('midi')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'midi'
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              MIDI & Protocol
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'guide'
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Setup Guide
            </button>
          </nav>

          {/* Zone 3: Single Primary Action CTA */}
          <div className="shrink-0">
            {sourceType === 'none' ? (
              <button
                type="button"
                onClick={handleStartTabAudio}
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Capture Tab Audio
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopAudio}
                className="px-4 py-2 text-xs font-semibold text-slate-100 bg-[#1B2230] hover:bg-[#242D40] border border-white/12 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Stop Audio
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-white/8 px-6 py-2 flex items-center gap-6 text-xs font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'studio' ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            Visualizer Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('midi')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'midi' ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            MIDI & Protocol
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'guide' ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            Setup Guide
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-7">
        {/* Clean unboxed workspace summary bar */}
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
              {activeTab === 'studio'
                ? 'Launchpad Audio Visualizer'
                : activeTab === 'midi'
                ? 'MIDI Hardware & Protocol'
                : 'Setup & Architecture Guide'}
            </h1>
            <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
              <span>{LAUNCHPAD_PROFILES[model].name}</span>
              <span aria-hidden="true">·</span>
              <span>{VISUALIZER_MODES.find((m) => m.id === settings.mode)?.name} Mode</span>
              <span aria-hidden="true">·</span>
              <span>{COLOR_PALETTES[settings.palette].name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-300">{selectedOutputName}</span>
            </p>
          </div>

          {activeTab === 'studio' && !midiConnected && (
            <button
              type="button"
              onClick={handleConnectMidi}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-200 bg-[#151A25] hover:bg-[#1C2332] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Connect Launchpad MIDI
            </button>
          )}
        </div>

        {activeTab === 'studio' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Dominant Anchor: Hardware Launchpad Surface + Frequency Strip */}
            <div className="lg:col-span-6 space-y-5 lg:sticky lg:top-6">
              <LaunchpadGrid model={model} onPadPointer={handlePadPointer} ref={gridRef} />
              <SpectrumStrip ref={stripRef} />
            </div>

            {/* Right Control Rack */}
            <div className="lg:col-span-6">
              <ControlRack
                sourceType={sourceType}
                sourceLabel={sourceLabel}
                audioError={audioError}
                micDevices={micDevices}
                selectedMicId={selectedMicId}
                onSelectMicId={setSelectedMicId}
                onStartTabAudio={handleStartTabAudio}
                onStartMicAudio={handleStartMicAudio}
                onStartFileAudio={handleStartFileAudio}
                onStartSynth={handleStartSynth}
                onStopAudio={handleStopAudio}
                filePlayback={filePlayback}
                onToggleFilePlay={() => audioRef.current?.toggleFilePlayPause()}
                onSeekFile={(sec) => audioRef.current?.seekFile(sec)}
                synthMuted={synthMuted}
                onToggleSynthMute={handleToggleSynthMute}
                settings={settings}
                onChangeSettings={handleChangeSettings}
                model={model}
                onChangeModel={handleChangeModel}
                presets={presets}
                onSavePreset={handleSavePreset}
                onLoadPreset={handleLoadPreset}
                onDeletePreset={handleDeletePreset}
              />
            </div>
          </div>
        )}

        {activeTab === 'midi' && (
          <MidiMonitorView
            midiSupported={midiRef.current!.isSupported()}
            midiConnected={midiConnected}
            sysexGranted={sysexGranted}
            midiError={midiError}
            outputs={midiOutputs}
            selectedOutputId={selectedOutputId}
            onConnectMidi={handleConnectMidi}
            onSelectOutput={handleSelectOutput}
            midiFps={midiFps}
            onChangeMidiFps={setMidiFps}
            model={model}
            onRunSweepTest={handleRunSweepTest}
            onClearHardware={handleClearHardware}
            logs={midiLogs}
            onClearLogs={() => setMidiLogs([])}
          />
        )}

        {activeTab === 'guide' && <GuideView />}
      </main>
    </div>
  );
}
