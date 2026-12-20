import { BedDouble, Bus as BusIcon, Layers, Printer } from 'lucide-react';
import type { Bus, Person, PrintOptions, PrintScope, Room, TripSettings } from '../types';
import { getEstimatedPageCount, PrintableDocument } from './PrintableDocument';

interface PrintPreviewViewProps {
  people: Person[];
  buses: Bus[];
  rooms: Room[];
  settings: TripSettings;
  options: PrintOptions;
  onUpdateSettings: (patch: Partial<TripSettings>) => void;
  onUpdateOptions: (patch: Partial<PrintOptions>) => void;
  onPrint: () => void;
  onGoToPeople: () => void;
}

const SCOPE_OPTIONS: Array<{
  id: PrintScope;
  label: string;
  icon: typeof BusIcon;
}> = [
  { id: 'combined', label: 'الكل معاً', icon: Layers },
  { id: 'buses', label: 'الباصات', icon: BusIcon },
  { id: 'rooms', label: 'السكن', icon: BedDouble },
];

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-1.5 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${
          checked ? 'bg-teal-400' : 'bg-white/[0.12]'
        }`}
      >
        <span
          className={`pointer-events-none absolute top-0.5 h-4 w-4 rounded-full bg-slate-950 shadow transition-transform duration-200 ${
            checked ? 'right-0.5' : 'right-4.5'
          }`}
        />
      </span>
    </button>
  );
}

export function PrintPreviewView({
  people,
  buses,
  rooms,
  settings,
  options,
  onUpdateSettings,
  onUpdateOptions,
  onPrint,
  onGoToPeople,
}: PrintPreviewViewProps) {
  const estimatedPages = getEstimatedPageCount(buses, rooms, options);
  const currentScope: PrintScope = options.scope === 'master' ? 'combined' : options.scope;

  if (people.length === 0) {
    return (
      <section className="glass-panel rounded-2xl px-6 py-14 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-400/12 border border-teal-400/20 text-teal-300 flex items-center justify-center mb-3.5">
          <Printer className="w-6 h-6" />
        </div>
        <h3 className="font-display text-lg font-bold text-white">لا توجد كشوفات للطباعة</h3>
        <p className="mt-1 text-sm text-slate-400">أضف الأسماء أولاً لتجهيز صفحات PDF.</p>
        <button
          type="button"
          onClick={onGoToPeople}
          className="mt-5 inline-flex items-center px-5 py-2 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-bold cursor-pointer"
        >
          إضافة أسماء
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Simple Header */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            الطباعة و PDF
          </h1>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {estimatedPages} صفحة جاهزة للطباعة (A4)
          </p>
        </div>

        <button
          type="button"
          onClick={onPrint}
          className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-bold hover:from-teal-300 hover:to-cyan-300 transition-all whitespace-nowrap cursor-pointer active:scale-[0.98]"
        >
          <Printer className="w-4 h-4 shrink-0" />
          <span>طباعة / حفظ PDF</span>
        </button>
      </div>

      {/* 3 Simple Scope Buttons */}
      <section className="no-print grid grid-cols-3 gap-2.5">
        {SCOPE_OPTIONS.map((scope) => {
          const Icon = scope.icon;
          const active = currentScope === scope.id;
          return (
            <button
              key={scope.id}
              type="button"
              onClick={() => onUpdateOptions({ scope: scope.id })}
              className={`rounded-2xl px-4 py-3 border flex items-center justify-center gap-2 text-sm font-bold transition-all cursor-pointer ${
                active
                  ? 'glass-panel border-teal-400/50 bg-teal-500/12 text-white'
                  : 'bg-white/[0.03] border-white/[0.07] text-slate-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-300' : ''}`} />
              <span>{scope.label}</span>
            </button>
          );
        })}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Slim Options Rail */}
        <aside className="no-print xl:col-span-3 space-y-4 glass-panel rounded-2xl p-4 xl:sticky xl:top-6">
          {(currentScope === 'buses' || currentScope === 'combined') && buses.length > 1 && (
            <div>
              <label htmlFor="print-bus-select" className="block text-[11px] text-slate-400 mb-1">
                الباص
              </label>
              <select
                id="print-bus-select"
                value={options.selectedBusId}
                onChange={(e) => onUpdateOptions({ selectedBusId: e.target.value })}
                className="saas-input w-full h-9 px-2.5 rounded-xl text-xs"
              >
                <option value="all">الكل ({buses.length})</option>
                {buses.map((bus) => (
                  <option key={bus.id} value={bus.id}>
                    {bus.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(currentScope === 'rooms' || currentScope === 'combined') && rooms.length > 1 && (
            <div>
              <label htmlFor="print-room-select" className="block text-[11px] text-slate-400 mb-1">
                الغرفة
              </label>
              <select
                id="print-room-select"
                value={options.selectedRoomId}
                onChange={(e) => onUpdateOptions({ selectedRoomId: e.target.value })}
                className="saas-input w-full h-9 px-2.5 rounded-xl text-xs"
              >
                <option value="all">الكل ({rooms.length})</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label htmlFor="print-trip-title" className="block text-[11px] text-slate-400 mb-1">
                عنوان الكشف
              </label>
              <input
                id="print-trip-title"
                type="text"
                value={settings.tripTitle}
                onChange={(e) => onUpdateSettings({ tripTitle: e.target.value })}
                className="saas-input w-full h-9 px-2.5 rounded-xl text-xs"
              />
            </div>

            {(currentScope === 'rooms' || currentScope === 'combined') && (
              <div>
                <label htmlFor="print-hotel-name" className="block text-[11px] text-slate-400 mb-1">
                  اسم الفندق
                </label>
                <input
                  id="print-hotel-name"
                  type="text"
                  value={settings.hotelName ?? ''}
                  onChange={(e) => onUpdateSettings({ hotelName: e.target.value })}
                  placeholder="أبراج الصفوة"
                  className="saas-input w-full h-9 px-2.5 rounded-xl text-xs"
                />
              </div>
            )}

            <div>
              <label htmlFor="print-date" className="block text-[11px] text-slate-400 mb-1">
                التاريخ
              </label>
              <input
                id="print-date"
                type="date"
                value={settings.tripDate}
                onChange={(e) => onUpdateSettings({ tripDate: e.target.value })}
                className="saas-input w-full h-9 px-2.5 rounded-xl text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.07] space-y-1">
            {(currentScope === 'buses' || currentScope === 'combined') && (
              <>
                <ToggleRow
                  label="مخطط مقاعد الباص"
                  checked={options.showBusSeatMap ?? true}
                  onChange={(checked) => onUpdateOptions({ showBusSeatMap: checked })}
                />
                <ToggleRow
                  label="جدول كشف الركاب"
                  checked={options.showBusTable ?? true}
                  onChange={(checked) => onUpdateOptions({ showBusTable: checked })}
                />
              </>
            )}

            {(currentScope === 'rooms' || currentScope === 'combined') && (
              <>
                <ToggleRow
                  label="رقم الهوية في السكن"
                  checked={options.showNationalId}
                  onChange={(checked) => onUpdateOptions({ showNationalId: checked })}
                />
                <ToggleRow
                  label="رقم الجوال في السكن"
                  checked={options.showPhone}
                  onChange={(checked) => onUpdateOptions({ showPhone: checked })}
                />
                <ToggleRow
                  label="أسطر فارغة للغرف"
                  checked={options.showEmptyRows}
                  onChange={(checked) => onUpdateOptions({ showEmptyRows: checked })}
                />
              </>
            )}
          </div>
        </aside>

        {/* Clean Live A4 Preview */}
        <div className="xl:col-span-9 rounded-2xl bg-slate-950/60 border border-white/[0.07] p-4 sm:p-5 overflow-x-auto">
          <div className="mx-auto min-w-[540px] max-w-[210mm]" style={{ zoom: 0.9 }}>
            <PrintableDocument
              people={people}
              buses={buses}
              rooms={rooms}
              settings={settings}
              options={{ ...options, scope: currentScope }}
              previewMode
            />
          </div>
        </div>
      </div>
    </div>
  );
}
