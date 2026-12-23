import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { decompileToPlainspeak } from '../sucrose/decompiler';
import { transpileToJS, transpileToPython } from '../sucrose/transpiler';
import {
  CAPABILITY_LABELS,
  type Capability,
  type ExamplePreset,
  type ParsedResult,
  type TestResult,
} from '../sucrose/types';

interface WorkbenchViewProps {
  presets: ExamplePreset[];
  activePresetKey: string;
  onSelectPreset: (key: string) => void;
  plainspeak: string;
  onChangePlainspeak: (val: string) => void;
  irMode: 'line' | 'json';
  onChangeIrMode: (mode: 'line' | 'json') => void;
  irSource: string;
  onChangeIrSource: (val: string) => void;
  targetLang: 'python' | 'javascript';
  onChangeTargetLang: (lang: 'python' | 'javascript') => void;
  parsed: ParsedResult;
  testResults: TestResult[];
  revokedCaps: Set<Capability>;
  onToggleRevokeCap: (cap: Capability) => void;
  onDraftFromPlainspeak: () => Promise<void>;
  isDrafting: boolean;
  draftError: string | null;
  onSaveLocal: () => void;
  onResetPreset: () => void;
  hasSavedCopy: boolean;
  statusMessage: string | null;
  onOpenSimulator: () => void;
}

export function WorkbenchView({
  presets,
  activePresetKey,
  onSelectPreset,
  plainspeak,
  onChangePlainspeak,
  irMode,
  onChangeIrMode,
  irSource,
  onChangeIrSource,
  targetLang,
  onChangeTargetLang,
  parsed,
  testResults,
  revokedCaps,
  onToggleRevokeCap,
  onDraftFromPlainspeak,
  isDrafting,
  draftError,
  onSaveLocal,
  onResetPreset,
  hasSavedCopy,
  statusMessage,
  onOpenSimulator,
}: WorkbenchViewProps) {
  const [copied, setCopied] = useState(false);
  const [expandedTestId, setExpandedTestId] = useState<string | null>(null);

  const program = parsed.program;
  const errorCount = parsed.diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = parsed.diagnostics.filter((d) => d.severity === 'warning').length;
  const passedCount = testResults.filter((t) => t.passed).length;

  const transpiledCode = program
    ? targetLang === 'python'
      ? transpileToPython(program)
      : transpileToJS(program)
    : '# Fix syntax errors in Layer 2 (Sucrose) to generate runnable code.';

  const decompiledSentences = program ? decompileToPlainspeak(program) : [];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(transpiledCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored in restricted clipboard environments
    }
  };

  const handleDownload = () => {
    if (!program) return;
    const ext = targetLang === 'python' ? 'py' : 'mjs';
    const blob = new Blob([transpiledCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${program.id}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-8 space-y-8">
      {/* Editorial Header & Quiet Workspace Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E5E7EB] pb-6">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111827]">
            Three-layer language workbench
          </h1>
          <p className="text-[15px] leading-relaxed text-[#4B5563]">
            Write intent in Plainspeak, verify minimal capability-checked Sucrose IR, and transpile straight to standalone Python or JavaScript.
          </p>
          <p className="text-xs text-[#6B7280] pt-1">
            Private R&amp;D · DeathAI Australia · Deterministic compiler &amp; zero-eval sandbox
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSaveLocal}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#4B5563]" aria-hidden="true" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            onClick={onResetPreset}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#4B5563] bg-white border border-[#D1D5DB] hover:text-[#111827] hover:bg-[#F9FAFB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onOpenSimulator}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] hover:bg-[#FEF3C7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Test Live</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Program Preset Switcher & Format Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#ECEEF2] rounded-lg">
          {presets.map((preset) => {
            const active = preset.key === activePresetKey;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => onSelectPreset(preset.key)}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-[#4B5563]">
          {hasSavedCopy && <span>Saved copy loaded locally</span>}
          {statusMessage && <span className="text-[#166534] font-medium">{statusMessage}</span>}
          <span className="font-mono tabular-nums">
            {errorCount} error{errorCount === 1 ? '' : 's'} · {warningCount} warning{warningCount === 1 ? '' : 's'} ·{' '}
            {passedCount}/{testResults.length} tests passing
          </span>
        </div>
      </div>

      {/* 3-Layer Editor Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-stretch">
        {/* LAYER 1: Plainspeak + Deterministic Readback */}
        <section className="flex flex-col bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">1. Plainspeak intent</h2>
              <p className="text-xs text-[#6B7280]">Human goal and safety boundaries</p>
            </div>
            <button
              type="button"
              onClick={onDraftFromPlainspeak}
              disabled={isDrafting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#B45309] hover:bg-[#92400E] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDrafting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Drafting...</span>
                </>
              ) : (
                <span>Draft Sucrose</span>
              )}
            </button>
          </div>

          <div className="p-5 flex-1 flex flex-col gap-5">
            <div>
              <label htmlFor="plainspeak-input" className="sr-only">
                Plainspeak intent
              </label>
              <textarea
                id="plainspeak-input"
                value={plainspeak}
                onChange={(e) => onChangePlainspeak(e.target.value)}
                rows={7}
                placeholder="Describe what should happen, what to remember, and what must never happen..."
                className="w-full p-3.5 text-sm leading-relaxed text-[#111827] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309] resize-y"
              />
              {draftError && (
                <p role="alert" className="mt-2.5 text-xs text-[#B91C1C] flex items-start gap-1.5">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{draftError}</span>
                </p>
              )}
            </div>

            <div className="border-t border-[#F3F4F6] pt-4 flex-1">
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-xs font-semibold text-[#111827]">
                  Verified readback (from Layer 2 AST)
                </h3>
                <span className="text-xs text-[#6B7280]">Zero LLM</span>
              </div>
              {decompiledSentences.length > 0 ? (
                <ul className="space-y-2 text-[13px] leading-relaxed text-[#374151]">
                  {decompiledSentences.map((sentence, idx) => (
                    <li key={idx} className="pb-2 border-b border-[#F3F4F6] last:border-b-0 last:pb-0">
                      {sentence}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#6B7280]">
                  Waiting for valid Sucrose syntax to decompile human-readable truth.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* LAYER 2: Sucrose IR */}
        <section className="flex flex-col bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">2. Sucrose IR</h2>
              <p className="text-xs text-[#6B7280]">Minimal grammar, permissions &amp; tests</p>
            </div>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#ECEEF2] rounded-md shrink-0">
              <button
                type="button"
                onClick={() => onChangeIrMode('line')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  irMode === 'line' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                }`}
              >
                Line IR
              </button>
              <button
                type="button"
                onClick={() => onChangeIrMode('json')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  irMode === 'json' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                }`}
              >
                JSON IR
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col bg-[#0F172A]">
            <label htmlFor="sucrose-ir-editor" className="sr-only">
              Sucrose intermediate representation editor
            </label>
            <textarea
              id="sucrose-ir-editor"
              value={irSource}
              onChange={(e) => onChangeIrSource(e.target.value)}
              spellCheck={false}
              className="code-input code-scroll flex-1 min-h-[380px] w-full p-4 text-[12.5px] leading-[1.6] text-[#E2E8F0] bg-[#0F172A] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#D97706] resize-none"
            />
          </div>

          {/* Compiler diagnostics bar */}
          <div className="px-5 py-3.5 bg-[#F9FAFB] border-t border-[#E5E7EB] max-h-40 overflow-y-auto code-scroll">
            {parsed.diagnostics.length === 0 ? (
              <div className="flex items-center gap-2 text-xs font-medium text-[#166534]">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Clean compile. All permissions, limits, and test hooks verified.</span>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {parsed.diagnostics.map((d, i) => (
                  <li
                    key={`${d.code}-${i}`}
                    className={`flex items-start gap-2 text-xs ${
                      d.severity === 'error' ? 'text-[#B91C1C]' : 'text-[#92400E]'
                    }`}
                  >
                    {d.severity === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <span>
                      <strong className="font-mono font-semibold">{d.code}</strong> ({d.location}): {d.message}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* LAYER 3: Transpiled Target Code */}
        <section className="flex flex-col bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">3. Target code</h2>
              <p className="text-xs text-[#6B7280]">Portable, zero-dependency output</p>
            </div>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#ECEEF2] rounded-md shrink-0">
              <button
                type="button"
                onClick={() => onChangeTargetLang('python')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  targetLang === 'python' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                }`}
              >
                Python
              </button>
              <button
                type="button"
                onClick={() => onChangeTargetLang('javascript')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  targetLang === 'javascript' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                }`}
              >
                JavaScript
              </button>
            </div>
          </div>

          <div className="flex-1 bg-[#111827] overflow-auto code-scroll min-h-[380px] max-h-[540px]">
            <pre className="p-4 text-[12px] leading-[1.6] text-[#D1D5DB] font-mono">
              <code>{transpiledCode}</code>
            </pre>
          </div>

          <div className="px-5 py-3 border-t border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-between gap-3">
            <span className="text-xs font-mono text-[#6B7280] tabular-nums">
              {transpiledCode.split('\n').length} lines · {targetLang === 'python' ? 'Python 3.10+' : 'ESM Node 20+'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#166534]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!program}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Verification & Capability Ledger */}
      {program && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Capability Sandbox Switches */}
          <section className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB]">
              <h2 className="text-base font-semibold text-[#111827]">Capability boundaries</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Revoke an allowed permission to watch the runtime block it immediately.
              </p>
            </div>

            <div className="divide-y divide-[#F3F4F6]">
              {program.allow.map((cap) => {
                const isDeniedByCode = program.deny.includes(cap);
                const isRevoked = revokedCaps.has(cap);
                const effectiveAllowed = !isDeniedByCode && !isRevoked;
                return (
                  <div key={cap} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-medium text-[#111827] truncate">{cap}</div>
                      <div className="text-xs text-[#6B7280] truncate">{CAPABILITY_LABELS[cap]}</div>
                    </div>
                    <button
                      type="button"
                      disabled={isDeniedByCode}
                      onClick={() => onToggleRevokeCap(cap)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        effectiveAllowed
                          ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0] hover:bg-[#DCFCE7]'
                          : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]'
                      } disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      {isDeniedByCode ? 'Denied by code' : isRevoked ? 'Revoked' : 'Allowed'}
                    </button>
                  </div>
                );
              })}

              {program.deny
                .filter((cap) => !program.allow.includes(cap))
                .map((cap) => (
                  <div key={cap} className="px-5 py-3 flex items-center justify-between gap-3 bg-[#F9FAFB]">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-medium text-[#4B5563] truncate">{cap}</div>
                      <div className="text-xs text-[#6B7280] truncate">{CAPABILITY_LABELS[cap]}</div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] whitespace-nowrap shrink-0">
                      <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hard denied</span>
                    </span>
                  </div>
                ))}
            </div>
          </section>

          {/* Intent Test Execution Table */}
          <section className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#111827]">Intent test results</h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Every test executes in a deterministic sandbox with zero <code className="font-mono">eval</code>.
                </p>
              </div>
              <span className="text-sm font-mono font-medium tabular-nums text-[#111827]">
                {passedCount} / {testResults.length} passed
              </span>
            </div>

            {testResults.length === 0 ? (
              <div className="p-8 text-sm text-[#6B7280]">
                No tests defined in this program. Add a <code className="font-mono">test</code> block in Layer 2 to verify intent automatically.
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {testResults.map((res) => {
                  const isOpen = expandedTestId === res.id;
                  return (
                    <div key={res.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedTestId(isOpen ? null : res.id)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#F9FAFB] transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 text-[#6B7280] mt-0.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#6B7280] mt-0.5 shrink-0" aria-hidden="true" />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#111827]">{res.intent}</div>
                            <div className="text-xs font-mono text-[#6B7280] mt-0.5">
                              {res.id} · {res.emitted.length} emitted · {res.blocked.length} blocked · {res.logs.length} log
                              {res.logs.length === 1 ? '' : 's'}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                            res.passed ? 'text-[#166534]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {res.passed ? (
                            <>
                              <Check className="w-4 h-4" aria-hidden="true" />
                              <span>Pass</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-4 h-4" aria-hidden="true" />
                              <span>Fail</span>
                            </>
                          )}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-12 pb-4 pt-1 bg-[#F9FAFB] space-y-3 text-xs">
                          {res.failures.length > 0 && (
                            <div className="space-y-1 text-[#B91C1C]">
                              {res.failures.map((f, i) => (
                                <div key={i}>• {f}</div>
                              ))}
                            </div>
                          )}

                          <div>
                            <div className="font-semibold text-[#374151] mb-1">Execution trace</div>
                            <ul className="space-y-1 font-mono text-[#4B5563]">
                              {res.traces.map((tr, i) => (
                                <li key={i}>
                                  t={tr.atSec}s · {tr.event} → {tr.handlerId} [{tr.outcome}]: {tr.detail}
                                </li>
                              ))}
                            </ul>
                          </div>

                          {res.emitted.length > 0 && (
                            <div>
                              <div className="font-semibold text-[#374151] mb-1">Emitted messages</div>
                              <ul className="space-y-1 text-[#111827]">
                                {res.emitted.map((m, i) => (
                                  <li key={i}>
                                    [{m.channel}] {m.text}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {res.blocked.length > 0 && (
                            <div>
                              <div className="font-semibold text-[#92400E] mb-1">Blocked by guardrails</div>
                              <ul className="space-y-1 text-[#92400E]">
                                {res.blocked.map((b, i) => (
                                  <li key={i}>
                                    [{b.capability}] {b.reason}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
