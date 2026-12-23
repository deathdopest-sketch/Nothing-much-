import { Play } from 'lucide-react';

export type ActiveTab = 'workbench' | 'simulator' | 'spec' | 'roadmap';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onRunTests: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'workbench', label: 'Workbench' },
  { id: 'simulator', label: 'Simulator' },
  { id: 'spec', label: 'R&D Spec' },
  { id: 'roadmap', label: '2-Week Plan' },
];

export function TopBar({ activeTab, onSelectTab, onRunTests }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur border-b border-[#E5E7EB]">
      <div className="max-w-[1440px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('workbench')}
          className="font-display text-xl font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] rounded"
        >
          Sucrose1
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] rounded ${
                  isActive ? 'text-[#111827]' : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[20px] h-[2px] bg-[#B45309]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRunTests}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#111827] hover:bg-[#1F2937] active:translate-y-px rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B45309]"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Run Tests</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden flex items-center gap-5 px-5 py-2.5 border-t border-[#F3F4F6] overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'text-[#B45309] underline underline-offset-4' : 'text-[#6B7280]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
