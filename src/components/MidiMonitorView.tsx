import React from 'react';
import { Cable, Eraser, Play, RefreshCw, Sparkles } from 'lucide-react';
import { LAUNCHPAD_PROFILES } from '../midi/launchpadMidi';
import { LaunchpadModelId, MidiDeviceInfo, MidiLogEntry } from '../types/tabmeter';

interface MidiMonitorViewProps {
  midiSupported: boolean;
  midiConnected: boolean;
  sysexGranted: boolean;
  midiError: string | null;
  outputs: MidiDeviceInfo[];
  selectedOutputId: string;
  onConnectMidi: () => void;
  onSelectOutput: (id: string) => void;
  midiFps: number;
  onChangeMidiFps: (fps: number) => void;
  model: LaunchpadModelId;
  onRunSweepTest: () => void;
  onClearHardware: () => void;
  logs: MidiLogEntry[];
  onClearLogs: () => void;
}

export const MidiMonitorView: React.FC<MidiMonitorViewProps> = ({
  midiSupported,
  midiConnected,
  sysexGranted,
  midiError,
  outputs,
  selectedOutputId,
  onConnectMidi,
  onSelectOutput,
  midiFps,
  onChangeMidiFps,
  model,
  onRunSweepTest,
  onClearHardware,
  logs,
  onClearLogs,
}) => {
  const profile = LAUNCHPAD_PROFILES[model];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Hardware Connection & Protocol Config */}
      <div className="lg:col-span-5 bg-[#12161F] border border-white/10 rounded-xl divide-y divide-white/8">
        <div className="p-5">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-base font-semibold text-slate-100">Web MIDI Hardware Output</h2>
            <button
              type="button"
              onClick={onConnectMidi}
              disabled={!midiSupported}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {midiConnected ? <RefreshCw className="w-3.5 h-3.5" /> : <Cable className="w-3.5 h-3.5" />}
              {midiConnected ? 'Rescan Ports' : 'Enable Web MIDI'}
            </button>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed mb-4">
            Connect any Novation Launchpad via USB to mirror the visualizer matrix to physical hardware LEDs at up to 60 FPS with delta frame batching.
          </p>

          {!midiSupported && (
            <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2.5 mb-3">
              Web MIDI API is not exposed in this browser. Use desktop Google Chrome or Microsoft Edge for hardware output.
            </div>
          )}

          {midiError && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2.5 mb-3">
              {midiError}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label htmlFor="midi-out-select" className="block text-xs text-slate-300 mb-1.5">
                MIDI Output Port
              </label>
              <select
                id="midi-out-select"
                value={selectedOutputId}
                onChange={(e) => onSelectOutput(e.target.value)}
                disabled={!midiConnected || outputs.length === 0}
                className="w-full bg-[#0E1117] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-200 disabled:opacity-50 focus:outline-none focus:border-emerald-500"
              >
                <option value="">
                  {outputs.length === 0
                    ? midiConnected
                      ? 'No MIDI output devices detected'
                      : 'Enable Web MIDI to list ports'
                    : 'Virtual Simulator Only (No Hardware)'}
                </option>
                {outputs.map((out) => (
                  <option key={out.id} value={out.id}>
                    {out.name} {out.manufacturer ? `(${out.manufacturer})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">MIDI Refresh Cap</span>
                <span className="font-mono text-slate-400">{midiFps} FPS</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0E1117] rounded-lg border border-white/8">
                {[30, 45, 60].map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => onChangeMidiFps(fps)}
                    className={`py-1.5 text-xs font-mono rounded-md transition-colors ${
                      midiFps === fps
                        ? 'bg-[#1D2433] text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-white/6 flex items-center gap-2">
            <button
              type="button"
              onClick={onRunSweepTest}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#181D29] hover:bg-[#22293A] text-slate-100 border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-emerald-400" />
              Test LED Sweep
            </button>
            <button
              type="button"
              onClick={onClearHardware}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#181D29] hover:bg-[#22293A] text-slate-300 border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <Eraser className="w-3.5 h-3.5" />
              All Off
            </button>
          </div>
        </div>

        <div className="p-5 space-y-2.5 text-xs">
          <h3 className="text-sm font-semibold text-slate-100">Active Hardware Protocol</h3>
          <div className="grid grid-cols-2 gap-y-2 text-slate-400">
            <span>Selected Model</span>
            <span className="text-right text-slate-200 font-mono">{profile.name}</span>
            <span>SysEx Access</span>
            <span className="text-right font-mono text-slate-200">
              {midiConnected ? (sysexGranted ? 'Granted' : 'Fallback Note Mode') : 'Pending'}
            </span>
            <span>Color Encoding</span>
            <span className="text-right font-mono text-slate-200">
              {profile.supportsRgb ? 'SysEx RGB' : 'Note Velocity RG'}
            </span>
          </div>
          <p className="text-xs text-slate-400 pt-1">{profile.notes}</p>
        </div>
      </div>

      {/* Right Live MIDI Packet Inspector */}
      <div className="lg:col-span-7 bg-[#12161F] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">MIDI & Pad Event Log</h2>
            <p className="text-xs text-slate-400">
              Real-time SysEx mode switches, batched LED frames, and incoming pad presses
            </p>
          </div>
          <button
            type="button"
            onClick={onClearLogs}
            className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#181D29] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Clear Log
          </button>
        </div>

        {logs.length === 0 ? (
          <div className="p-10 text-center">
            <Sparkles className="w-6 h-6 text-slate-600 mx-auto mb-2.5" />
            <p className="text-sm text-slate-300 font-medium mb-1">No MIDI packets recorded yet</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Connect a MIDI output port, click pads on the virtual Launchpad, or trigger an LED sweep test to inspect outgoing and incoming packets.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/6 max-h-[480px] overflow-y-auto">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs hover:bg-white/[0.02]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono text-[11px] font-semibold w-7 shrink-0 ${
                      entry.direction === 'in' ? 'text-sky-400' : 'text-emerald-400'
                    }`}
                  >
                    {entry.direction === 'in' ? 'IN' : 'OUT'}
                  </span>
                  <span className="text-slate-200 truncate">{entry.summary}</span>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-[11px] text-slate-400 hidden sm:inline">
                    {entry.bytes}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour12: false,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
