import { BedDouble, Bus as BusIcon, Link2, Lock, Printer, Users } from 'lucide-react';
import type { ActiveTab } from '../types';

interface SidebarNavProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  onQuickPrint: () => void;
  onLockAdmin?: () => void;
  peopleCount: number;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  icon: typeof Users;
}> = [
  { id: 'people', label: 'الأسماء', mobileLabel: 'الأسماء', icon: Users },
  { id: 'buses', label: 'كشف الباصات', mobileLabel: 'الباصات', icon: BusIcon },
  { id: 'rooms', label: 'كشف السكن', mobileLabel: 'السكن', icon: BedDouble },
  { id: 'register', label: 'رابط التسجيل', mobileLabel: 'التسجيل', icon: Link2 },
  { id: 'print', label: 'الطباعة', mobileLabel: 'الطباعة', icon: Printer },
];

function BrandMark() {
  return (
    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 p-[1px] shrink-0">
      <div className="w-full h-full rounded-[11px] bg-[#08101c] flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-4.5 h-4.5" fill="none" aria-hidden="true">
          <path
            d="M4 16.5C6.5 16.5 7.5 7.5 12 7.5C16.5 7.5 17.5 16.5 20 16.5"
            stroke="url(#masarGrad)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="5" cy="16.5" r="2" fill="#2dd4bf" />
          <circle cx="19" cy="16.5" r="2" fill="#38bdf8" />
          <circle cx="12" cy="7.5" r="2" fill="#5eead4" />
          <defs>
            <linearGradient id="masarGrad" x1="4" y1="16.5" x2="20" y2="7.5" gradientUnits="userSpaceOnUse">
              <stop stopColor="#2dd4bf" />
              <stop offset="1" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
}

export function SidebarNav({
  activeTab,
  onChangeTab,
  onQuickPrint,
  onLockAdmin,
  peopleCount,
}: SidebarNavProps) {
  return (
    <>
      {/* Desktop Slim Right Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-60 shrink-0 sticky top-0 h-screen p-4 z-30">
        <div className="glass-panel rounded-2xl flex flex-col h-full p-4 justify-between">
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => onChangeTab('people')}
              className="flex items-center gap-3 w-full text-right px-1 group cursor-pointer focus:outline-none"
            >
              <BrandMark />
              <span className="font-display text-xl font-extrabold text-white group-hover:text-teal-300 transition-colors">
                مسار
              </span>
            </button>

            <nav aria-label="التنقل الرئيسي" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 cursor-pointer ${
                      isActive
                        ? 'bg-teal-400/15 text-teal-200 border border-teal-400/25'
                        : 'text-slate-400 border border-transparent hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 pt-4 border-t border-white/[0.07]">
            <div className="flex items-center justify-between px-1 text-xs text-slate-400">
              <span>الأشخاص</span>
              <span className="font-mono font-semibold text-white tabular-nums">{peopleCount}</span>
            </div>

            <button
              type="button"
              onClick={onQuickPrint}
              disabled={peopleCount === 0}
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-bold hover:from-teal-300 hover:to-cyan-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>طباعة PDF</span>
            </button>

            {onLockAdmin && (
              <button
                type="button"
                onClick={onLockAdmin}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>قفل اللوحة</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="no-print lg:hidden sticky top-0 z-30 bg-[#060911]/85 backdrop-blur-xl border-b border-white/[0.07]">
        <div className="px-4 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onChangeTab('people')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <BrandMark />
            <span className="font-display text-lg font-extrabold text-white">مسار</span>
          </button>

          <div className="flex items-center gap-2">
            {onLockAdmin && (
              <button
                type="button"
                onClick={onLockAdmin}
                aria-label="قفل اللوحة"
                className="p-2 rounded-xl border border-white/[0.08] bg-white/[0.04] text-slate-300 hover:text-white cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onQuickPrint}
              disabled={peopleCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-xs font-bold disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>طباعة</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Dock */}
      <nav
        aria-label="التنقل للجوال"
        className="no-print lg:hidden fixed inset-x-3 bottom-3 z-40 glass-panel rounded-2xl p-1.5 grid grid-cols-5 gap-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2 min-h-[46px] rounded-xl transition-all cursor-pointer ${
                isActive
                  ? 'bg-teal-400/15 text-teal-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[11px] leading-none whitespace-nowrap">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
