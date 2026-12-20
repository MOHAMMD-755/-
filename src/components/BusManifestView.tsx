import { useState } from 'react';
import {
  Bus as BusIcon,
  Download,
  LayoutGrid,
  Lock,
  Plus,
  Printer,
  Settings2,
  Shuffle,
  Table2,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { Bus, Person, TripSettings } from '../types';
import { exportBusManifestCsv } from '../utils/csv';
import { buildSeatMap, isSeatAllowedForGender } from '../utils/busLayout';
import { getGenderLabel } from '../utils/digits';
import { BusPassengerTableSheet, BusSeatMapSheet } from './BusTemplateSheets';

interface BusManifestViewProps {
  people: Person[];
  buses: Bus[];
  settings: TripSettings;
  onUpdateSettings: (patch: Partial<TripSettings>) => void;
  onRedistribute: (forceUnlock?: boolean) => void;
  onAddBus: () => void;
  onUpdateBus: (busId: string, patch: Partial<Bus>) => void;
  onDeleteBus: (busId: string) => void;
  onUpdatePerson: (id: string, patch: Partial<Person>) => void;
  onMovePersonBus: (personId: string, targetBusId: string) => void;
  onAssignPersonSeat: (personId: string, busId: string, targetSeat: number) => void;
  onTogglePersonBusLock: (personId: string) => void;
  onOpenPrintForBuses: (busId?: string) => void;
  onGoToPeople: () => void;
}

type BusViewMode = 'map' | 'table';

export function BusManifestView({
  people,
  buses,
  settings,
  onUpdateSettings,
  onRedistribute,
  onAddBus,
  onUpdateBus,
  onDeleteBus,
  onUpdatePerson,
  onMovePersonBus,
  onAssignPersonSeat,
  onTogglePersonBusLock,
  onOpenPrintForBuses,
  onGoToPeople,
}: BusManifestViewProps) {
  const [editingBusId, setEditingBusId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<BusViewMode>('map');
  const [selectedSlot, setSelectedSlot] = useState<{ busId: string; seat: number } | null>(null);

  const validBusIds = new Set(buses.map((b) => b.id));
  const unassignedPeople = people.filter((p) => !p.busId || !validBusIds.has(p.busId));
  const lockedCount = people.filter((p) => p.busLocked).length;

  return (
    <div className="space-y-5">
      {/* Simple Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            كشف الباصات
          </h1>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {buses.length} باص · {people.length - unassignedPeople.length} راكب موزع
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === 'map'
                  ? 'bg-teal-400/20 text-teal-200 border border-teal-400/30'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>المقاعد</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-teal-400/20 text-teal-200 border border-teal-400/30'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Table2 className="w-3.5 h-3.5 shrink-0" />
              <span>كشف ركاب</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onAddBus}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-teal-300 shrink-0" />
            <span>باص</span>
          </button>

          {people.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => exportBusManifestCsv(people, buses)}
                aria-label="تصدير Excel"
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-medium text-slate-300 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenPrintForBuses('all')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-xs font-bold hover:from-teal-300 hover:to-cyan-300 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>طباعة</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Minimal 1-Row Controls */}
      <section className="glass-panel rounded-2xl p-4">
        <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label htmlFor="bus-origin" className="block text-[11px] text-slate-400 mb-1">
              من
            </label>
            <input
              id="bus-origin"
              type="text"
              value={settings.origin ?? ''}
              onChange={(e) => onUpdateSettings({ origin: e.target.value })}
              placeholder="الرياض"
              className="saas-input w-full h-9 px-3 rounded-xl text-sm"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="bus-dest" className="block text-[11px] text-slate-400 mb-1">
              إلى
            </label>
            <input
              id="bus-dest"
              type="text"
              value={settings.destination}
              onChange={(e) => onUpdateSettings({ destination: e.target.value })}
              placeholder="مكة المكرمة"
              className="saas-input w-full h-9 px-3 rounded-xl text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="bus-cap" className="block text-[11px] text-slate-400 mb-1">
              السعة
            </label>
            <input
              id="bus-cap"
              type="number"
              min={1}
              max={120}
              value={settings.busCapacity}
              onChange={(e) =>
                onUpdateSettings({
                  busCapacity: Math.max(1, Math.min(120, Number(e.target.value) || 49)),
                })
              }
              className="saas-input w-full h-9 px-2.5 rounded-xl text-sm font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="button"
              disabled={people.length === 0}
              onClick={() => onRedistribute(false)}
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-white/[0.08] border border-white/[0.12] text-white text-xs font-semibold hover:bg-teal-400/20 hover:border-teal-400/40 hover:text-teal-200 disabled:bg-white/[0.03] disabled:text-slate-600 disabled:cursor-not-allowed transition-all whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              <span>توزيع</span>
            </button>
          </div>
        </div>

        {lockedCount > 0 && people.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex justify-end">
            <button
              type="button"
              onClick={() => onRedistribute(true)}
              className="text-xs font-medium text-teal-300 hover:underline cursor-pointer"
            >
              إلغاء تثبيت الكل وإعادة التوزيع
            </button>
          </div>
        )}
      </section>

      {people.length === 0 ? (
        <section className="glass-panel rounded-2xl px-6 py-14 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-400/12 border border-teal-400/20 text-teal-300 flex items-center justify-center mb-3.5">
            <BusIcon className="w-6 h-6" />
          </div>
          <h3 className="font-display text-lg font-bold text-white">لا يوجد ركاب</h3>
          <p className="mt-1 text-sm text-slate-400">أضف الأسماء أولاً ليتم توزيعهم على الباص.</p>
          <button
            type="button"
            onClick={onGoToPeople}
            className="mt-5 inline-flex items-center px-5 py-2 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-bold cursor-pointer"
          >
            إضافة أسماء
          </button>
        </section>
      ) : (
        <div className="space-y-5">
          {unassignedPeople.length > 0 && (
            <section className="rounded-2xl bg-amber-500/[0.08] border border-amber-400/25 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold text-amber-200">
                يوجد {unassignedPeople.length} راكب غير موزع على الباصات
              </div>
              <button
                type="button"
                onClick={() => onRedistribute(false)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 cursor-pointer"
              >
                توزيع الآن
              </button>
            </section>
          )}

          {buses.map((bus, busIndex) => {
            const members = people.filter((p) => p.busId === bus.id);
            const { seatMap, totalSeats: busMaxSeat, zones } = buildSeatMap(members, bus);
            const isEditing = editingBusId === bus.id;
            const activeSeat =
              selectedSlot && selectedSlot.busId === bus.id ? selectedSlot.seat : null;
            const activeOccupant = activeSeat ? seatMap.get(activeSeat) : undefined;
            const activeSeatIsFemale = activeSeat !== null && activeSeat > zones.dividerSeat;

            return (
              <article key={bus.id} className="glass-panel rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-teal-400/12 border border-teal-400/20 text-teal-300 flex items-center justify-center shrink-0">
                      <BusIcon className="w-4 h-4" />
                    </div>
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="font-display text-lg font-bold text-white">{bus.label}</h2>
                      <span className="text-xs font-mono text-teal-300 tabular-nums">
                        {members.length}/{bus.capacity}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingBusId(isEditing ? null : bus.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer ${
                        isEditing
                          ? 'border-teal-400/40 bg-teal-400/15 text-teal-200'
                          : 'border-white/[0.1] bg-white/[0.04] text-slate-300 hover:text-white'
                      }`}
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>السائق</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenPrintForBuses(bus.id)}
                      aria-label={`طباعة ${bus.label}`}
                      className="p-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-300 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>

                    {buses.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteBus(bus.id)}
                        aria-label={`حذف ${bus.label}`}
                        className="p-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="px-4 sm:px-5 py-3.5 bg-slate-950/50 border-b border-white/[0.07] grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">اسم الباص</label>
                      <input
                        type="text"
                        value={bus.label}
                        onChange={(e) => onUpdateBus(bus.id, { label: e.target.value })}
                        className="saas-input w-full h-9 px-2.5 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">رقم الباص</label>
                      <input
                        type="text"
                        value={bus.busNumber ?? ''}
                        onChange={(e) => onUpdateBus(bus.id, { busNumber: e.target.value })}
                        placeholder={String(busIndex + 1)}
                        className="saas-input w-full h-9 px-2.5 rounded-lg text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">اسم السائق</label>
                      <input
                        type="text"
                        value={bus.driverName}
                        onChange={(e) => onUpdateBus(bus.id, { driverName: e.target.value })}
                        placeholder="الاسم"
                        className="saas-input w-full h-9 px-2.5 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">هوية السائق</label>
                      <input
                        type="text"
                        value={bus.driverId ?? ''}
                        onChange={(e) => onUpdateBus(bus.id, { driverId: e.target.value })}
                        placeholder="اختياري"
                        className="saas-input w-full h-9 px-2.5 rounded-lg text-xs font-mono ltr-num text-right"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] text-slate-400 mb-1">جوال السائق</label>
                      <input
                        type="text"
                        value={bus.driverPhone}
                        onChange={(e) => onUpdateBus(bus.id, { driverPhone: e.target.value })}
                        placeholder="05XXXXXXXX"
                        className="saas-input w-full h-9 px-2.5 rounded-lg text-xs font-mono ltr-num text-right"
                      />
                    </div>
                  </div>
                )}

                <div className="p-4 sm:p-5">
                  {viewMode === 'map' ? (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                      <div className="xl:col-span-8 overflow-x-auto">
                        <div className="min-w-[500px] max-w-[680px] mx-auto">
                          <BusSeatMapSheet
                            bus={bus}
                            busIndex={busIndex}
                            members={members}
                            settings={settings}
                            interactive
                            selectedSeat={activeSeat}
                            onSelectSeat={(seatNumber) =>
                              setSelectedSlot(
                                activeSeat === seatNumber ? null : { busId: bus.id, seat: seatNumber }
                              )
                            }
                          />
                        </div>
                      </div>

                      {/* Slim Seat Panel */}
                      <div className="xl:col-span-4 rounded-2xl bg-slate-950/55 border border-white/[0.08] p-4 space-y-3.5">
                        <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-white">
                              {activeSeat ? `مقعد ${activeSeat}` : 'اختر مقعداً'}
                            </h3>
                            {activeSeat && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  activeSeatIsFemale
                                    ? 'bg-rose-500/15 text-rose-300'
                                    : 'bg-sky-500/15 text-sky-300'
                                }`}
                              >
                                {activeSeatIsFemale ? 'قسم النساء' : 'قسم الرجال'}
                              </span>
                            )}
                          </div>
                          {activeSeat && (
                            <button
                              type="button"
                              onClick={() => setSelectedSlot(null)}
                              aria-label="إغلاق"
                              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {!activeSeat ? (
                          <p className="text-xs text-slate-400 leading-relaxed">
                            اضغط على أي مقعد في المخطط لنقل الراكب أو تبديل مكانه أو إضافة ملاحظة.
                          </p>
                        ) : activeOccupant ? (
                          <div className="space-y-3">
                            <div>
                              <div className="text-sm font-bold text-white">
                                {activeOccupant.name}
                              </div>
                              {(activeOccupant.nationalId || activeOccupant.phone) && (
                                <div className="mt-0.5 text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-2 tabular-nums">
                                  {activeOccupant.nationalId && (
                                    <span className="ltr-num">{activeOccupant.nationalId}</span>
                                  )}
                                  {activeOccupant.phone && (
                                    <span className="ltr-num">{activeOccupant.phone}</span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="block text-[11px] text-slate-400 mb-1">
                                تغيير المقعد
                              </label>
                              <select
                                value={activeSeat}
                                onChange={(e) => {
                                  const nextSeat = Number(e.target.value);
                                  if (nextSeat && nextSeat !== activeSeat) {
                                    onAssignPersonSeat(activeOccupant.id, bus.id, nextSeat);
                                    setSelectedSlot({ busId: bus.id, seat: nextSeat });
                                  }
                                }}
                                className="saas-input w-full h-9 px-2.5 rounded-lg text-xs font-mono"
                              >
                                {Array.from({ length: busMaxSeat }, (_, i) => i + 1)
                                  .filter((n) =>
                                    isSeatAllowedForGender(
                                      n,
                                      activeOccupant.gender,
                                      zones.dividerSeat
                                    )
                                  )
                                  .map((n) => (
                                    <option key={n} value={n}>
                                      مقعد {n} {seatMap.has(n) && n !== activeSeat ? '(تبديل)' : ''}
                                    </option>
                                  ))}
                              </select>
                              {activeOccupant.gender !== 'unspecified' && (
                                <p className="mt-1 text-[10px] text-slate-500">
                                  يظهر فقط مقاعد قسم{' '}
                                  {activeOccupant.gender === 'male'
                                    ? `الرجال (1–${zones.dividerSeat})`
                                    : `النساء (${zones.womenStartSeat}–${busMaxSeat})`}
                                </p>
                              )}
                            </div>

                            {buses.length > 1 && (
                              <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                  نقل لباص آخر
                                </label>
                                <select
                                  value={bus.id}
                                  onChange={(e) => {
                                    onMovePersonBus(activeOccupant.id, e.target.value);
                                    setSelectedSlot(null);
                                  }}
                                  className="saas-input w-full h-9 px-2.5 rounded-lg text-xs"
                                >
                                  {buses.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <div>
                              <label className="block text-[11px] text-slate-400 mb-1">ملاحظة</label>
                              <input
                                type="text"
                                value={activeOccupant.notes}
                                onChange={(e) =>
                                  onUpdatePerson(activeOccupant.id, { notes: e.target.value })
                                }
                                placeholder="اختياري"
                                className="saas-input w-full h-9 px-2.5 rounded-lg text-xs"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => onTogglePersonBusLock(activeOccupant.id)}
                              className={`w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                                activeOccupant.busLocked
                                  ? 'border-teal-400/50 bg-teal-400/15 text-teal-200'
                                  : 'border-white/[0.1] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                              }`}
                            >
                              {activeOccupant.busLocked ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>مثبت</span>
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>تثبيت المقعد</span>
                                </>
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <p className="text-xs text-slate-400">اختر راكباً لهذا المقعد:</p>
                            <select
                              value=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  onAssignPersonSeat(e.target.value, bus.id, activeSeat);
                                }
                              }}
                              className="saas-input w-full h-9 px-2.5 rounded-xl text-xs"
                            >
                              <option value="">اختر شخصاً...</option>
                              {unassignedPeople.filter((p) =>
                                isSeatAllowedForGender(activeSeat, p.gender, zones.dividerSeat)
                              ).length > 0 && (
                                <optgroup label="غير موزعين">
                                  {unassignedPeople
                                    .filter((p) =>
                                      isSeatAllowedForGender(
                                        activeSeat,
                                        p.gender,
                                        zones.dividerSeat
                                      )
                                    )
                                    .map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name}
                                        {p.gender !== 'unspecified'
                                          ? ` (${getGenderLabel(p.gender)})`
                                          : ''}
                                      </option>
                                    ))}
                                </optgroup>
                              )}
                              <optgroup label="ركاب هذا الباص">
                                {members
                                  .filter((p) =>
                                    isSeatAllowedForGender(
                                      activeSeat,
                                      p.gender,
                                      zones.dividerSeat
                                    )
                                  )
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                      {p.gender !== 'unspecified'
                                        ? ` (${getGenderLabel(p.gender)})`
                                        : ''}
                                    </option>
                                  ))}
                              </optgroup>
                            </select>
                            <p className="text-[10px] text-slate-500">
                              مخصص لقسم {activeSeatIsFemale ? 'النساء (الخلف)' : 'الرجال (الأمام)'} فقط.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <BusPassengerTableSheet
                      bus={bus}
                      busIndex={busIndex}
                      members={members}
                      settings={settings}
                      dark
                    />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
