import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { TWO_WEEK_ROADMAP } from '../data/rdSpec';

interface RoadmapViewProps {
  completedDays: number[];
  onToggleDay: (day: number) => void;
  onResetProgress: () => void;
}

const PHASES = ['All', 'Kernel', 'Transpiler', 'Local LLM (RTX 4060)', 'Proof App'];

export function RoadmapView({ completedDays, onToggleDay, onResetProgress }: RoadmapViewProps) {
  const [phaseFilter, setPhaseFilter] = useState('All');
  const [copiedDay, setCopiedDay] = useState<number | null>(null);

  const visibleDays = TWO_WEEK_ROADMAP.filter((d) => {
    if (phaseFilter === 'All') return true;
    if (phaseFilter === 'Kernel') return d.phase === 'Kernel' || d.phase === 'Rest & Audit';
    if (phaseFilter === 'Transpiler') return d.phase === 'Transpiler' || d.phase === 'Verification';
    if (phaseFilter === 'Local LLM (RTX 4060)') return d.phase === 'Local LLM (RTX 4060)' || d.phase === 'Negative Tests';
    if (phaseFilter === 'Proof App') return d.phase === 'Proof App' || d.phase === 'Decision Gate';
    return true;
  });

  const handleCopyCmd = async (day: number, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedDay(day);
      setTimeout(() => setCopiedDay(null), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const pct = Math.round((completedDays.length / TWO_WEEK_ROADMAP.length) * 100);

  return (
    <div className="max-w-[1160px] mx-auto px-5 md:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E5E7EB] pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#B45309]">Single PC · RTX 4060 · Local models</p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111827]">
            Two-week MVP build plan
          </h1>
          <p className="text-[15px] text-[#4B5563]">
            Check off each step as you build. Progress saves automatically in this browser.
          </p>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          <div className="text-right">
            <div className="font-mono text-2xl font-semibold text-[#111827] tabular-nums">
              {completedDays.length}/{TWO_WEEK_ROADMAP.length}
            </div>
            <div className="text-xs text-[#6B7280] tabular-nums">{pct}% complete</div>
          </div>
          {completedDays.length > 0 && (
            <button
              type="button"
              onClick={onResetProgress}
              className="px-3 py-1.5 text-xs font-medium text-[#4B5563] bg-white border border-[#D1D5DB] hover:text-[#111827] rounded-md cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Phase filter segmented control */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#ECEEF2] rounded-lg w-fit">
        {PHASES.map((phase) => (
          <button
            key={phase}
            type="button"
            onClick={() => setPhaseFilter(phase)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phaseFilter === phase ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            {phase}
          </button>
        ))}
      </div>

      {/* Progress hairline */}
      <div className="h-1.5 w-full bg-[#E5E7EB] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#B45309] transition-transform duration-200 origin-left"
          style={{ transform: `scaleX(${completedDays.length / TWO_WEEK_ROADMAP.length})` }}
        />
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F3F4F6] overflow-hidden">
        {visibleDays.map((item) => {
          const done = completedDays.includes(item.day);
          return (
            <div
              key={item.day}
              className={`px-5 py-4 flex flex-col md:flex-row md:items-start justify-between gap-4 transition-colors ${
                done ? 'bg-[#F9FAFB]' : 'bg-white'
              }`}
            >
              <div className="flex items-start gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() => onToggleDay(item.day)}
                  aria-label={`Mark day ${item.day} ${done ? 'incomplete' : 'complete'}`}
                  className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    done
                      ? 'bg-[#166534] border-[#166534] text-white'
                      : 'bg-white border-[#9CA3AF] hover:border-[#111827]'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-[#6B7280] font-mono tabular-nums">
                    Day {String(item.day).padStart(2, '0')} · {item.phase}
                  </div>
                  <h2 className={`text-base font-semibold ${done ? 'line-through text-[#6B7280]' : 'text-[#111827]'}`}>
                    {item.title}
                  </h2>
                  <p className="text-sm text-[#4B5563] leading-relaxed">{item.deliverable}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 md:pt-5">
                <code className="px-2.5 py-1.5 text-[11px] font-mono bg-[#0F172A] text-[#E2E8F0] rounded max-w-[280px] truncate">
                  {item.command}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyCmd(item.day, item.command)}
                  className="p-1.5 text-[#4B5563] hover:text-[#111827] bg-white border border-[#D1D5DB] rounded cursor-pointer"
                  aria-label={`Copy command for day ${item.day}`}
                >
                  {copiedDay === item.day ? (
                    <Check className="w-3.5 h-3.5 text-[#166534]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
