import { useState } from 'react';
import { Clock, RotateCcw, Send, ShieldAlert } from 'lucide-react';
import { createRuntimeState, dispatchEvent } from '../sucrose/runtime';
import {
  CAPABILITY_LABELS,
  type Capability,
  type ExamplePreset,
  type RuntimeState,
  type SucroseProgram,
} from '../sucrose/types';

interface SimulatorViewProps {
  program: SucroseProgram | null;
  preset: ExamplePreset;
  revokedCaps: Set<Capability>;
  onToggleRevokeCap: (cap: Capability) => void;
}

export function SimulatorView({ program, preset, revokedCaps, onToggleRevokeCap }: SimulatorViewProps) {
  const [runtime, setRuntime] = useState<RuntimeState>(() =>
    program
      ? createRuntimeState(program)
      : { state: {}, emitted: [], logs: [], blocked: [], traces: [], limitBuckets: {}, nowSec: 0 }
  );
  const [programIdTracked, setProgramIdTracked] = useState<string>(program?.id ?? '');
  const [customEventName, setCustomEventName] = useState<string>(preset.sampleEvents[0]?.event ?? 'message');
  const [customPayload, setCustomPayload] = useState<string>(
    JSON.stringify(preset.sampleEvents[0]?.data ?? { user: 'u_guest', text: 'who are you' }, null, 2)
  );
  const [chatText, setChatText] = useState('');
  const [chatUser, setChatUser] = useState('Daniel');
  const [payloadError, setPayloadError] = useState<string | null>(null);

  // Sync reset when active program changes
  if (program && program.id !== programIdTracked) {
    setProgramIdTracked(program.id);
    setRuntime(createRuntimeState(program));
    setCustomEventName(preset.sampleEvents[0]?.event ?? program.handlers[0]?.on ?? 'event');
    setCustomPayload(JSON.stringify(preset.sampleEvents[0]?.data ?? {}, null, 2));
  }

  if (!program) {
    return (
      <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-12">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 max-w-xl">
          <h1 className="font-display text-2xl font-semibold text-[#111827]">Simulator waiting for valid code</h1>
          <p className="text-sm text-[#4B5563] mt-2">
            Fix the syntax errors in the Workbench Layer 2 editor before sending live events.
          </p>
        </div>
      </div>
    );
  }

  const sendEvent = (eventName: string, data: Record<string, string | number | boolean>) => {
    const next: RuntimeState = JSON.parse(JSON.stringify(runtime));
    dispatchEvent(program, next, eventName, data, next.nowSec, revokedCaps);
    setRuntime(next);
  };

  const handleAdvanceClock = (deltaSec: number) => {
    setRuntime((prev) => ({ ...prev, nowSec: prev.nowSec + deltaSec }));
  };

  const handleResetRuntime = () => {
    setRuntime(createRuntimeState(program));
    setPayloadError(null);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(customPayload);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setPayloadError('Payload must be a JSON object.');
        return;
      }
      setPayloadError(null);
      sendEvent(customEventName.trim() || 'event', parsed);
    } catch {
      setPayloadError('Invalid JSON payload.');
    }
  };

  const handleChatSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    sendEvent('message', {
      user: `u_${chatUser.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      name: chatUser,
      text: chatText.trim(),
    });
    setChatText('');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E7EB] pb-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#111827]">
            Live sandbox: {program.name}
          </h1>
          <p className="text-[15px] text-[#4B5563]">
            Fire events repeatedly to trigger rate limits, advance the simulated clock, or revoke permissions mid-run.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-sm font-mono tabular-nums text-[#374151] pr-2">
            <Clock className="w-4 h-4 text-[#6B7280]" aria-hidden="true" />
            <span>t = {runtime.nowSec}s</span>
          </span>
          <button
            type="button"
            onClick={() => handleAdvanceClock(65)}
            className="px-3.5 py-2 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Advance +65s
          </button>
          <button
            type="button"
            onClick={handleResetRuntime}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#4B5563] bg-white border border-[#D1D5DB] hover:text-[#111827] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Reset State</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Event trigger controls & permissions */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">Quick events</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Click the same button twice in a row to watch built-in rate limits fire.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {preset.sampleEvents.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendEvent(sample.event, sample.data)}
                  className="px-3.5 py-2 text-xs font-medium text-[#111827] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            {program.kind === 'bot' && (
              <form onSubmit={handleChatSend} className="pt-4 border-t border-[#F3F4F6] space-y-3">
                <div className="text-xs font-semibold text-[#111827]">Chat channel test</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatUser}
                    onChange={(e) => setChatUser(e.target.value)}
                    aria-label="Simulated user name"
                    className="w-28 px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                    placeholder="Name"
                  />
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    aria-label="Chat message"
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                    placeholder='Try "who am i" or "who are you"'
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center px-3.5 py-2 text-white bg-[#111827] hover:bg-[#1F2937] rounded-lg cursor-pointer shrink-0"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    sendEvent('join', {
                      user: `u_${chatUser.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
                      name: chatUser,
                    })
                  }
                  className="text-xs font-medium text-[#B45309] hover:underline cursor-pointer"
                >
                  Trigger &quot;join&quot; event for {chatUser}
                </button>
              </form>
            )}

            <form onSubmit={handleCustomSubmit} className="pt-4 border-t border-[#F3F4F6] space-y-2.5">
              <div className="text-xs font-semibold text-[#111827]">Custom event payload</div>
              <input
                type="text"
                value={customEventName}
                onChange={(e) => setCustomEventName(e.target.value)}
                aria-label="Event name"
                className="w-full px-3 py-1.5 text-xs font-mono border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              />
              <textarea
                value={customPayload}
                onChange={(e) => setCustomPayload(e.target.value)}
                rows={4}
                aria-label="Event JSON payload"
                className="w-full p-2.5 text-xs font-mono bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              />
              {payloadError && <p className="text-xs text-[#B91C1C]">{payloadError}</p>}
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg transition-colors cursor-pointer"
              >
                Dispatch Event
              </button>
            </form>
          </section>

          <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB]">
              <h2 className="text-sm font-semibold text-[#111827]">Live permission switches</h2>
            </div>
            <div className="divide-y divide-[#F3F4F6]">
              {program.allow.map((cap) => {
                const revoked = revokedCaps.has(cap);
                return (
                  <div key={cap} className="px-5 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs text-[#111827]">{cap}</div>
                      <div className="text-[11px] text-[#6B7280]">{CAPABILITY_LABELS[cap]}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleRevokeCap(cap)}
                      className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer ${
                        revoked
                          ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                          : 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                      }`}
                    >
                      {revoked ? 'Revoked' : 'Active'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right column: Emitted output, blocked actions, memory, and audit trace */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111827]">Output feed</h2>
              <span className="text-xs font-mono tabular-nums text-[#6B7280]">
                {runtime.emitted.length} emitted · {runtime.blocked.length} blocked
              </span>
            </div>

            {runtime.emitted.length === 0 && runtime.blocked.length === 0 ? (
              <div className="p-8 text-sm text-[#6B7280]">
                No events dispatched yet. Trigger an event on the left to watch Sucrose1 evaluate guards, memory, and limits.
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6] max-h-80 overflow-y-auto code-scroll">
                {runtime.emitted.map((m, idx) => (
                  <div key={`emit-${idx}`} className="px-5 py-3.5 flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-xs font-mono text-[#6B7280]">
                        t={m.atSec}s · {m.channel} · {m.handlerId}
                      </div>
                      <div className="text-sm text-[#111827]">{m.text}</div>
                    </div>
                    <span className="text-xs font-medium text-[#166534] whitespace-nowrap shrink-0">Sent</span>
                  </div>
                ))}
                {runtime.blocked.map((b, idx) => (
                  <div key={`blk-${idx}`} className="px-5 py-3.5 bg-[#FFFBEB] flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-xs font-mono text-[#92400E]">
                        t={b.atSec}s · {b.capability} · {b.handlerId}
                      </div>
                      <div className="text-sm text-[#78350F]">{b.reason}</div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] whitespace-nowrap shrink-0">
                      <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Blocked</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#E5E7EB]">
                <h2 className="text-sm font-semibold text-[#111827]">Live memory state</h2>
              </div>
              <pre className="p-4 text-xs font-mono text-[#E2E8F0] bg-[#0F172A] min-h-[140px] max-h-60 overflow-auto code-scroll">
                {JSON.stringify(runtime.state, null, 2)}
              </pre>
            </section>

            <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#E5E7EB]">
                <h2 className="text-sm font-semibold text-[#111827]">Audit logs ({runtime.logs.length})</h2>
              </div>
              <div className="p-4 min-h-[140px] max-h-60 overflow-y-auto code-scroll space-y-2 text-xs font-mono text-[#374151]">
                {runtime.logs.length === 0 ? (
                  <p className="font-sans text-[#6B7280]">No log entries recorded yet.</p>
                ) : (
                  runtime.logs.map((entry, idx) => (
                    <div key={idx} className="pb-1.5 border-b border-[#F3F4F6] last:border-b-0">
                      t={entry.atSec}s · {entry.text}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
