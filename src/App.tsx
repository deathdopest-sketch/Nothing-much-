import { useEffect, useMemo, useState } from 'react';
import { TopBar, type ActiveTab } from './components/TopBar';
import { WorkbenchView } from './components/WorkbenchView';
import { SimulatorView } from './components/SimulatorView';
import { RdSpecView } from './components/RdSpecView';
import { RoadmapView } from './components/RoadmapView';
import { EXAMPLE_PRESETS } from './sucrose/examples';
import { parseSucrose } from './sucrose/parser';
import { runIntentTests } from './sucrose/runtime';
import { formatLineIR } from './sucrose/syntax';
import type { Capability, SucroseProgram } from './sucrose/types';

const STORAGE_DRAFTS_KEY = 'sucrose1_saved_drafts_v1';
const STORAGE_ROADMAP_KEY = 'sucrose1_roadmap_days_v1';

interface SavedDraft {
  plainspeak: string;
  irMode: 'line' | 'json';
  irSource: string;
}

function loadDrafts(): Record<string, SavedDraft> {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedDraft>) : {};
  } catch {
    return {};
  }
}

function loadCompletedDays(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_ROADMAP_KEY);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workbench');
  const [activePresetKey, setActivePresetKey] = useState<string>(EXAMPLE_PRESETS[0].key);
  const [drafts, setDrafts] = useState<Record<string, SavedDraft>>(loadDrafts);

  const initialPreset = EXAMPLE_PRESETS[0];
  const initialDraft = drafts[initialPreset.key];

  const [plainspeak, setPlainspeak] = useState<string>(
    initialDraft?.plainspeak ?? initialPreset.plainspeak
  );
  const [irMode, setIrMode] = useState<'line' | 'json'>(initialDraft?.irMode ?? 'line');
  const [irSource, setIrSource] = useState<string>(
    initialDraft?.irSource ?? formatLineIR(initialPreset.program)
  );
  const [targetLang, setTargetLang] = useState<'python' | 'javascript'>('python');
  const [revokedCaps, setRevokedCaps] = useState<Set<Capability>>(() => new Set());
  const [isDrafting, setIsDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [completedDays, setCompletedDays] = useState<number[]>(loadCompletedDays);

  const activePreset = useMemo(
    () => EXAMPLE_PRESETS.find((p) => p.key === activePresetKey) ?? EXAMPLE_PRESETS[0],
    [activePresetKey]
  );

  const parsed = useMemo(() => parseSucrose(irSource, irMode), [irSource, irMode]);

  const testResults = useMemo(() => {
    if (!parsed.program) return [];
    return runIntentTests(parsed.program, revokedCaps);
  }, [parsed.program, revokedCaps]);

  useEffect(() => {
    if (!statusMessage) return;
    const id = setTimeout(() => setStatusMessage(null), 2600);
    return () => clearTimeout(id);
  }, [statusMessage]);

  const handleSelectPreset = (key: string) => {
    const preset = EXAMPLE_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    setActivePresetKey(key);
    setRevokedCaps(new Set());
    setDraftError(null);
    const saved = drafts[key];
    if (saved) {
      setPlainspeak(saved.plainspeak);
      setIrMode(saved.irMode);
      setIrSource(saved.irSource);
    } else {
      setPlainspeak(preset.plainspeak);
      setIrSource(irMode === 'line' ? formatLineIR(preset.program) : JSON.stringify(preset.program, null, 2));
    }
  };

  const handleChangeIrMode = (nextMode: 'line' | 'json') => {
    if (nextMode === irMode) return;
    if (parsed.program) {
      setIrSource(
        nextMode === 'line'
          ? formatLineIR(parsed.program)
          : JSON.stringify(parsed.program, null, 2)
      );
    }
    setIrMode(nextMode);
  };

  const handleToggleRevokeCap = (cap: Capability) => {
    setRevokedCaps((prev) => {
      const next = new Set(prev);
      if (next.has(cap)) next.delete(cap);
      else next.add(cap);
      return next;
    });
  };

  const handleDraftFromPlainspeak = async () => {
    setDraftError(null);
    if (plainspeak.trim().length < 5) {
      setDraftError('Write at least one sentence describing the event, memory, and safety rule.');
      return;
    }
    setIsDrafting(true);
    try {
      const resp = await fetch('/api/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plainspeak }),
      });
      const data = (await resp.json()) as { program?: SucroseProgram; error?: string };
      if (!resp.ok || !data.program) {
        setDraftError(data.error ?? 'Failed to draft Sucrose1 program from Plainspeak.');
        return;
      }
      setRevokedCaps(new Set());
      setIrSource(
        irMode === 'line' ? formatLineIR(data.program) : JSON.stringify(data.program, null, 2)
      );
      setStatusMessage('Drafted Sucrose IR from Plainspeak');
    } catch {
      setDraftError('Network error reaching /api/compile. Verify the server is running.');
    } finally {
      setIsDrafting(false);
    }
  };

  const handleSaveLocal = () => {
    const updated = {
      ...drafts,
      [activePresetKey]: { plainspeak, irMode, irSource },
    };
    setDrafts(updated);
    try {
      localStorage.setItem(STORAGE_DRAFTS_KEY, JSON.stringify(updated));
      setStatusMessage('Draft saved locally');
    } catch {
      setStatusMessage('Could not write to localStorage');
    }
  };

  const handleResetPreset = () => {
    const updated = { ...drafts };
    delete updated[activePresetKey];
    setDrafts(updated);
    try {
      localStorage.setItem(STORAGE_DRAFTS_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
    setRevokedCaps(new Set());
    setDraftError(null);
    setPlainspeak(activePreset.plainspeak);
    setIrSource(
      irMode === 'line'
        ? formatLineIR(activePreset.program)
        : JSON.stringify(activePreset.program, null, 2)
    );
    setStatusMessage('Reset to preset');
  };

  const handleRunTestsTopBar = () => {
    setActiveTab('workbench');
    const passed = testResults.filter((t) => t.passed).length;
    if (!parsed.program) {
      setStatusMessage('Fix Layer 2 syntax errors to run tests');
    } else {
      setStatusMessage(`Verified: ${passed}/${testResults.length} tests passing`);
    }
  };

  const handleToggleDay = (day: number) => {
    setCompletedDays((prev) => {
      const next = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b);
      try {
        localStorage.setItem(STORAGE_ROADMAP_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleResetRoadmap = () => {
    setCompletedDays([]);
    try {
      localStorage.removeItem(STORAGE_ROADMAP_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111827]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onRunTests={handleRunTestsTopBar}
      />

      <main className="flex-1">
        {activeTab === 'workbench' && (
          <WorkbenchView
            presets={EXAMPLE_PRESETS}
            activePresetKey={activePresetKey}
            onSelectPreset={handleSelectPreset}
            plainspeak={plainspeak}
            onChangePlainspeak={setPlainspeak}
            irMode={irMode}
            onChangeIrMode={handleChangeIrMode}
            irSource={irSource}
            onChangeIrSource={setIrSource}
            targetLang={targetLang}
            onChangeTargetLang={setTargetLang}
            parsed={parsed}
            testResults={testResults}
            revokedCaps={revokedCaps}
            onToggleRevokeCap={handleToggleRevokeCap}
            onDraftFromPlainspeak={handleDraftFromPlainspeak}
            isDrafting={isDrafting}
            draftError={draftError}
            onSaveLocal={handleSaveLocal}
            onResetPreset={handleResetPreset}
            hasSavedCopy={Boolean(drafts[activePresetKey])}
            statusMessage={statusMessage}
            onOpenSimulator={() => setActiveTab('simulator')}
          />
        )}

        {activeTab === 'simulator' && (
          <SimulatorView
            program={parsed.program}
            preset={activePreset}
            revokedCaps={revokedCaps}
            onToggleRevokeCap={handleToggleRevokeCap}
          />
        )}

        {activeTab === 'spec' && <RdSpecView />}

        {activeTab === 'roadmap' && (
          <RoadmapView
            completedDays={completedDays}
            onToggleDay={handleToggleDay}
            onResetProgress={handleResetRoadmap}
          />
        )}
      </main>

      <footer className="border-t border-[#E5E7EB] bg-white mt-12">
        <div className="max-w-[1440px] mx-auto px-5 md:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B7280]">
          <span>Sucrose1 private R&amp;D prototype · DeathAI Australia</span>
          <span>Drafts stay private in your browser localStorage</span>
        </div>
      </footer>
    </div>
  );
}
