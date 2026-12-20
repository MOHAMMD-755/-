import { Fragment } from 'react';
import { Bath, DoorOpen, UserCheck } from 'lucide-react';
import type { Bus, Person, TripSettings } from '../types';
import {
  BUS_49_BACK_BENCH,
  BUS_49_ROWS,
  buildSeatMap,
  formatSeatShortName,
  getBusDisplayNumber,
  getSeatGenderZone,
} from '../utils/busLayout';
import { getGenderLabel } from '../utils/digits';

interface BusSeatMapSheetProps {
  bus: Bus;
  busIndex: number;
  members: Person[];
  settings: TripSettings;
  interactive?: boolean;
  selectedSeat?: number | null;
  onSelectSeat?: (seatNumber: number, occupant?: Person) => void;
}

export function BusSeatMapSheet({
  bus,
  busIndex,
  members,
  settings,
  interactive = false,
  selectedSeat = null,
  onSelectSeat,
}: BusSeatMapSheetProps) {
  const { seatMap, overflow, zones } = buildSeatMap(members, bus);
  const origin = (bus.origin ?? '').trim() || (settings.origin ?? '').trim();
  const destination = (bus.destination ?? '').trim() || (settings.destination ?? '').trim();
  const busNumber = getBusDisplayNumber(bus, busIndex);
  const isDark = interactive;

  const getRowSeatRange = (rowIdx: number): { min: number; max: number } => {
    const row = BUS_49_ROWS[rowIdx];
    const nums =
      Array.isArray(row.right) ? [...row.left, ...row.right] : [...row.left];
    return { min: Math.min(...nums), max: Math.max(...nums) };
  };

  const dividerRowIndex = BUS_49_ROWS.findIndex((_, idx) => {
    const { max } = getRowSeatRange(idx);
    return max > zones.dividerSeat;
  });
  const showDividerBeforeBackBench =
    dividerRowIndex === -1 && zones.dividerSeat < 49 && zones.dividerSeat >= 44;

  const renderDividerBanner = () => {
    if (zones.dividerSeat <= 0 || zones.dividerSeat >= zones.totalSeats) return null;
    return (
      <div
        dir="rtl"
        className={`my-2 flex items-center gap-2 px-1 ${
          isDark ? 'text-[10px]' : 'text-[9px]'
        }`}
      >
        <div
          className={`flex-1 h-[1.5px] ${
            isDark
              ? 'bg-gradient-to-l from-rose-400/70 via-amber-300/60 to-sky-400/70'
              : 'bg-rose-500/70'
          }`}
        />
        <span
          className={`px-2.5 py-0.5 rounded-full font-bold whitespace-nowrap border ${
            isDark
              ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          الحد الفاصل · الرجال (1–{zones.dividerSeat}) | النساء ({zones.womenStartSeat}–{zones.totalSeats})
        </span>
        <div
          className={`flex-1 h-[1.5px] ${
            isDark
              ? 'bg-gradient-to-r from-rose-400/70 via-amber-300/60 to-sky-400/70'
              : 'bg-rose-500/70'
          }`}
        />
      </div>
    );
  };

  const renderSeat = (seatNumber: number, isBackBench = false) => {
    const person = seatMap.get(seatNumber);
    const isSelected = interactive && selectedSeat === seatNumber;
    const isClickable = interactive && typeof onSelectSeat === 'function';
    const zone = getSeatGenderZone(seatNumber, zones.dividerSeat);
    const isFemaleZone = zone === 'female';

    const baseClasses = isDark
      ? `group relative flex flex-col justify-between rounded-xl border transition-all duration-150 overflow-hidden ${
          isBackBench ? 'h-[58px]' : 'h-[56px]'
        } ${
          isSelected
            ? 'bg-teal-500/25 border-teal-400 ring-2 ring-teal-400/50 shadow-[0_0_20px_-4px_rgba(45,212,191,0.5)]'
            : person
              ? isFemaleZone
                ? 'bg-rose-950/45 border-rose-400/35 hover:border-rose-300/70 hover:bg-rose-950/65'
                : 'bg-sky-950/45 border-sky-400/35 hover:border-sky-300/70 hover:bg-sky-950/65'
              : isFemaleZone
                ? 'bg-rose-950/15 border-dashed border-rose-400/25 hover:border-rose-400/55 hover:bg-rose-500/[0.08]'
                : 'bg-sky-950/15 border-dashed border-sky-400/25 hover:border-sky-400/55 hover:bg-sky-500/[0.08]'
        }`
      : `relative flex flex-col justify-between rounded-lg border overflow-hidden ${
          isBackBench ? 'h-[50px]' : 'h-[48px]'
        } ${
          person
            ? isFemaleZone
              ? 'bg-rose-50/45 border-rose-300'
              : 'bg-sky-50/40 border-sky-300'
            : isFemaleZone
              ? 'bg-rose-50/20 border-dashed border-rose-200'
              : 'bg-sky-50/20 border-dashed border-sky-200'
        }`;

    const inner = (
      <>
        <div
          className={`flex items-center justify-between px-2 pt-1 ${
            isDark ? 'text-[10px]' : 'text-[9.5px]'
          }`}
        >
          <span
            className={`font-mono font-bold tabular-nums leading-none ${
              isDark
                ? isSelected
                  ? 'text-teal-200'
                  : isFemaleZone
                    ? person
                      ? 'text-rose-300'
                      : 'text-rose-400/60'
                    : person
                      ? 'text-sky-300'
                      : 'text-sky-400/60'
                : isFemaleZone
                  ? person
                    ? 'text-rose-700'
                    : 'text-rose-400'
                  : person
                    ? 'text-sky-700'
                    : 'text-sky-400'
            }`}
          >
            {seatNumber}
          </span>
          {person?.busLocked && isDark && (
            <span className="text-[9px] text-amber-300/90 leading-none">مثبت</span>
          )}
        </div>

        <div
          dir="rtl"
          className={`px-1.5 pb-1.5 text-center leading-tight flex-1 flex items-center justify-center overflow-hidden ${
            isDark
              ? person
                ? 'text-[11px] font-semibold text-white'
                : 'text-[10px] text-slate-500 group-hover:text-teal-300/90'
              : person
                ? 'text-[10.5px] font-semibold text-slate-900'
                : 'text-[9px] text-slate-400'
          }`}
          title={
            person
              ? `${person.name}${person.nationalId ? ` — ${person.nationalId}` : ''}`
              : `مقعد ${seatNumber} (فارغ)`
          }
        >
          {person ? (
            <span className="line-clamp-2 break-words">{formatSeatShortName(person.name)}</span>
          ) : isDark ? (
            <span>متاح</span>
          ) : null}
        </div>
      </>
    );

    if (isClickable) {
      return (
        <button
          key={seatNumber}
          type="button"
          onClick={() => onSelectSeat(seatNumber, person)}
          className={`${baseClasses} w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400`}
        >
          {inner}
        </button>
      );
    }

    return (
      <div key={seatNumber} className={baseClasses}>
        {inner}
      </div>
    );
  };

  return (
    <div
      dir="rtl"
      className={
        isDark
          ? 'text-slate-100 select-none'
          : 'bg-white text-slate-900 p-4 rounded-xl border border-slate-200 select-none'
      }
    >
      {/* Modern Header Metadata Strip */}
      <div
        className={
          isDark
            ? 'flex flex-wrap items-center justify-between gap-3 mb-4 px-1 text-xs'
            : 'flex items-start justify-between gap-4 pb-3 mb-4 border-b-2 border-teal-700'
        }
      >
        <div>
          {!isDark && (
            <h2 className="font-display text-lg font-extrabold text-slate-900 leading-tight">
              مخطط مقاعد الباص
            </h2>
          )}
          <div
            className={`flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums ${
              isDark ? 'text-slate-300' : 'mt-1 text-xs text-slate-600'
            }`}
          >
            <span className={isDark ? 'font-semibold text-white' : 'font-semibold text-slate-900'}>
              باص رقم {busNumber}
            </span>
            {(origin || destination) && (
              <>
                <span aria-hidden="true" className={isDark ? 'text-slate-600' : 'text-slate-300'}>
                  ·
                </span>
                <span>
                  {origin || '—'} ← {destination || '—'}
                </span>
              </>
            )}
            {settings.tripDate && (
              <>
                <span aria-hidden="true" className={isDark ? 'text-slate-600' : 'text-slate-300'}>
                  ·
                </span>
                <span className="font-mono">{settings.tripDate}</span>
              </>
            )}
          </div>
        </div>

        <div
          className={`tabular-nums text-left shrink-0 ${
            isDark ? 'text-xs text-teal-300 font-mono' : 'text-xs text-slate-700'
          }`}
        >
          <span className="font-bold text-sm font-mono">{members.length}</span>
          <span className={isDark ? 'text-slate-400 mr-1' : 'text-slate-500 mr-1'}>
            / 49 راكب
          </span>
        </div>
      </div>

      {/* Compact Gender Zone Legend */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 mb-3 px-1 text-[11px] tabular-nums ${
          isDark ? 'text-slate-300' : 'text-slate-700'
        }`}
      >
        <div className="flex flex-wrap items-center gap-3">
          {zones.dividerSeat >= 1 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2.5 h-2.5 rounded-sm border ${
                  isDark ? 'bg-sky-500/35 border-sky-400/60' : 'bg-sky-100 border-sky-400'
                }`}
              />
              <span>
                الرجال (الأمام): مقعد 1–{zones.dividerSeat} ({zones.maleCount})
              </span>
            </span>
          )}
          {zones.womenStartSeat <= zones.totalSeats && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2.5 h-2.5 rounded-sm border ${
                  isDark ? 'bg-rose-500/35 border-rose-400/60' : 'bg-rose-100 border-rose-400'
                }`}
              />
              <span>
                النساء (الخلف): مقعد {zones.womenStartSeat}–{zones.totalSeats} ({zones.femaleCount})
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Modern Coach Chassis Outline */}
      <div
        dir="ltr"
        className={`relative rounded-[28px] border p-3.5 sm:p-5 ${
          isDark
            ? 'bg-gradient-to-b from-slate-900/90 via-[#0a1020]/90 to-slate-900/90 border-white/[0.1] shadow-inner'
            : 'bg-slate-50/40 border-slate-300'
        }`}
      >
        {/* Subtle Front Windshield Curve */}
        <div
          aria-hidden="true"
          className={`mx-auto mb-3 h-2 w-2/3 rounded-b-full ${
            isDark
              ? 'bg-gradient-to-r from-transparent via-teal-400/35 to-transparent'
              : 'bg-gradient-to-r from-transparent via-teal-600/25 to-transparent'
          }`}
        />

        {/* Right-edge Door 1 Indicator */}
        <div
          className={`absolute -right-px top-7 flex items-center gap-1 px-1.5 py-2.5 rounded-l-lg border border-r-0 text-[10px] font-bold ${
            isDark
              ? 'bg-amber-400/15 border-amber-400/35 text-amber-300'
              : 'bg-amber-50 border-amber-300 text-amber-800'
          }`}
          style={{ writingMode: 'vertical-rl' }}
        >
          <DoorOpen className="w-3 h-3 shrink-0" />
          <span dir="rtl">باب 1</span>
        </div>

        {/* Cockpit: Driver (Left) & Assistant (Right) */}
        <div className="grid grid-cols-[2fr_0.85fr_2fr] gap-2 items-stretch mb-4 pr-6 sm:pr-7">
          <div
            dir="rtl"
            className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 ${
              isDark
                ? 'bg-slate-800/70 border-teal-400/25'
                : 'bg-teal-50/60 border-teal-200'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                isDark ? 'bg-teal-400/15 text-teal-300' : 'bg-teal-100 text-teal-700'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className={`text-[10px] font-semibold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                السائق
              </div>
              <div className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {bus.driverName || 'غير محدد'}
              </div>
            </div>
          </div>

          <div />

          <div
            dir="rtl"
            className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 ${
              isDark
                ? 'bg-slate-800/50 border-white/[0.08]'
                : 'bg-slate-100/80 border-slate-200'
            }`}
          >
            <div className="min-w-0 flex-1 text-center">
              <div className={`text-[10px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                مساعد السائق
              </div>
              <div className={`text-xs font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {bus.assistantName || '—'}
              </div>
            </div>
          </div>
        </div>

        {/* 12 Paired Seat Rows */}
        <div className="space-y-1.5 pr-6 sm:pr-7 relative">
          {BUS_49_ROWS.map((row, rowIdx) => (
            <div key={rowIdx}>
              {rowIdx === dividerRowIndex && renderDividerBanner()}
              <div className="grid grid-cols-[2fr_0.85fr_2fr] gap-2 items-stretch">
                {/* Left 2 seats */}
                <div className="grid grid-cols-2 gap-1.5">
                  {renderSeat(row.left[0])}
                  {renderSeat(row.left[1])}
                </div>

                {/* Aisle */}
                <div />

                {/* Right 2 seats / Restroom / Door 2 */}
                {row.right === 'restroom' ? (
                  <div
                    dir="rtl"
                    className={`rounded-xl border flex items-center justify-center gap-2 text-xs font-bold ${
                      isDark
                        ? 'bg-slate-800/35 border-white/[0.08] text-slate-400'
                        : 'bg-slate-100 border-slate-300 text-slate-600'
                    }`}
                  >
                    <Bath className="w-4 h-4 shrink-0" />
                    <span>دورة مياه</span>
                  </div>
                ) : row.right === 'door2' ? (
                  <div className="relative flex items-center">
                    <div
                      className={`w-full h-full rounded-xl border border-dashed flex items-center justify-center text-[10px] font-medium ${
                        isDark
                          ? 'border-amber-400/20 text-amber-300/60'
                          : 'border-slate-200 text-slate-400'
                      }`}
                    >
                      <span dir="rtl">ممر الباب</span>
                    </div>
                    <div
                      className={`absolute -right-[38px] sm:-right-[48px] flex items-center gap-1 px-1.5 py-2 rounded-l-lg border border-r-0 text-[10px] font-bold ${
                        isDark
                          ? 'bg-amber-400/15 border-amber-400/35 text-amber-300'
                          : 'bg-amber-50 border-amber-300 text-amber-800'
                      }`}
                      style={{ writingMode: 'vertical-rl' }}
                    >
                      <DoorOpen className="w-3 h-3 shrink-0" />
                      <span dir="rtl">باب 2</span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {renderSeat(row.right[0])}
                    {renderSeat(row.right[1])}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Back Bench: 5 continuous seats (45..49) */}
        <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] pr-6 sm:pr-7">
          {showDividerBeforeBackBench && renderDividerBanner()}
          <div className="grid grid-cols-5 gap-1.5">
            {BUS_49_BACK_BENCH.map((seatNum) => renderSeat(seatNum, true))}
          </div>
        </div>
      </div>

      {/* Overflow passengers warning */}
      {overflow.length > 0 && (
        <div
          className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs border ${
            isDark
              ? 'bg-amber-500/10 border-amber-400/25 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="font-bold">ركاب فوق 49 مقعداً: </span>
          {overflow.map((p) => p.name).join('، ')}
        </div>
      )}
    </div>
  );
}

interface BusPassengerTableSheetProps {
  bus: Bus;
  busIndex: number;
  members: Person[];
  settings: TripSettings;
  dark?: boolean;
}

export function BusPassengerTableSheet({
  bus,
  busIndex,
  members,
  settings,
  dark = false,
}: BusPassengerTableSheetProps) {
  const { seatMap, totalSeats, zones } = buildSeatMap(members, bus);
  const origin = (bus.origin ?? '').trim() || (settings.origin ?? '').trim();
  const destination = (bus.destination ?? '').trim() || (settings.destination ?? '').trim();
  const busNumber = getBusDisplayNumber(bus, busIndex);
  const seatNumbers = Array.from({ length: totalSeats }, (_, i) => i + 1);

  if (dark) {
    return (
      <div dir="rtl" className="text-slate-100 space-y-4">
        {/* Sleek Dark Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
            <div className="text-slate-400">خط الرحلة</div>
            <div className="mt-1 font-semibold text-white truncate">
              {origin || '—'} ← {destination || '—'}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
            <div className="text-slate-400">الباص / عدد الركاب</div>
            <div className="mt-1 font-mono font-semibold text-teal-300 tabular-nums">
              باص {busNumber} · {members.length} / {totalSeats}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
            <div className="text-slate-400">السائق</div>
            <div className="mt-1 font-semibold text-white truncate">
              {bus.driverName || 'غير محدد'}
              {bus.driverNationality ? ` (${bus.driverNationality})` : ''}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
            <div className="text-slate-400">هوية / جوال السائق</div>
            <div className="mt-1 font-mono text-slate-200 tabular-nums truncate">
              {bus.driverId || '—'} · {bus.driverPhone || '—'}
            </div>
          </div>
        </div>

        {/* Modern Dark Passenger Table */}
        <div className="rounded-xl border border-white/[0.08] overflow-hidden bg-slate-900/50">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-white/[0.04] border-b border-white/[0.08] text-slate-300">
                  <th className="py-2.5 px-2.5 w-14 text-center font-semibold">المقعد</th>
                  <th className="py-2.5 px-3 min-w-[180px] font-semibold">الاسم</th>
                  <th className="py-2.5 px-2.5 w-20 text-center font-semibold">الجنس</th>
                  <th className="py-2.5 px-2.5 w-24 text-center font-semibold">الجنسية</th>
                  <th className="py-2.5 px-2.5 min-w-[125px] text-center font-semibold">رقم الهوية</th>
                  <th className="py-2.5 px-2.5 min-w-[115px] text-center font-semibold">رقم الجوال</th>
                  <th className="py-2.5 px-3 min-w-[120px] font-semibold">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {seatNumbers.map((seat) => {
                  const person = seatMap.get(seat);
                  const isDividerStart =
                    seat === zones.womenStartSeat && zones.dividerSeat >= 1 && zones.womenStartSeat <= totalSeats;
                  const isFemaleZone = seat > zones.dividerSeat;
                  return (
                    <Fragment key={seat}>
                      {seat === 1 && zones.dividerSeat >= 1 && (
                        <tr className="bg-sky-500/10">
                          <td
                            colSpan={7}
                            className="py-1.5 px-3 text-[11px] font-bold text-sky-300"
                          >
                            قسم الرجال (الأمام) — مقعد 1 إلى {zones.dividerSeat}
                          </td>
                        </tr>
                      )}
                      {isDividerStart && (
                        <tr className="bg-rose-500/12 border-t-2 border-rose-400/50">
                          <td
                            colSpan={7}
                            className="py-1.5 px-3 text-[11px] font-bold text-rose-300"
                          >
                            الحد الفاصل · قسم النساء (الخلف) — مقعد {zones.womenStartSeat} إلى{' '}
                            {totalSeats}
                          </td>
                        </tr>
                      )}
                      <tr
                        className={
                          person
                            ? 'hover:bg-white/[0.03] transition-colors'
                            : 'opacity-45 hover:opacity-70 transition-opacity'
                        }
                      >
                        <td
                          className={`py-2 px-2.5 text-center font-mono tabular-nums font-semibold ${
                            isFemaleZone ? 'text-rose-300' : 'text-sky-300'
                          }`}
                        >
                          {seat}
                        </td>
                        <td className="py-2 px-3 font-medium text-white">
                          {person?.name ?? <span className="text-slate-600">—</span>}
                        </td>
                        <td className="py-2 px-2.5 text-center text-slate-300">
                          {person && person.gender !== 'unspecified'
                            ? getGenderLabel(person.gender)
                            : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-center text-slate-300">
                          {person?.nationality || '—'}
                        </td>
                        <td className="py-2 px-2.5 text-center font-mono tabular-nums text-slate-200">
                          {person?.nationalId ? (
                            <span className="ltr-num inline-block">{person.nationalId}</span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-center font-mono tabular-nums text-slate-200">
                          {person?.phone ? (
                            <span className="ltr-num inline-block">{person.phone}</span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-400 truncate max-w-[150px]">
                          {person?.notes || '—'}
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Modern Executive White A4 Print Mode (Inspired by the user's template, clean modern styling)
  return (
    <div dir="rtl" className="bg-white text-slate-900">
      {/* Clean Modern Header */}
      <div className="pb-2.5 mb-2 border-b-2 border-teal-700">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 leading-tight">
              كشف ركاب
            </h2>
            <p className="text-[10.5px] text-slate-600 mt-0.5">
              {settings.tripTitle || 'كشف الرحلة والتنظيم'}
            </p>
          </div>
          <div className="text-left text-[10px] text-slate-600 tabular-nums space-y-0.5">
            {settings.tripDate && (
              <div>
                التاريخ: <span className="font-mono font-semibold text-slate-900">{settings.tripDate}</span>
              </div>
            )}
            <div>
              باص رقم <span className="font-mono font-bold text-slate-900">{busNumber}</span>
              <span className="mx-1.5 text-slate-300">·</span>
              عدد الركاب <span className="font-mono font-bold text-teal-700">{members.length}</span>
            </div>
          </div>
        </div>

        {/* Clean Route & Driver Metadata Strip */}
        <div className="mt-2 grid grid-cols-6 gap-1.5 text-[9.5px] bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5">
          <div>
            <span className="text-slate-500">من: </span>
            <span className="font-semibold text-slate-900">{origin || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500">إلى: </span>
            <span className="font-semibold text-slate-900">{destination || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500">السائق: </span>
            <span className="font-semibold text-slate-900">{bus.driverName || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500">الجنسية: </span>
            <span className="font-medium text-slate-800">{bus.driverNationality || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500">الهوية: </span>
            <span className="font-mono tabular-nums text-slate-900 ltr-num inline-block">
              {bus.driverId || '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500">الجوال: </span>
            <span className="font-mono tabular-nums text-slate-900 ltr-num inline-block">
              {bus.driverPhone || '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Crisp Single-Page 49-Row Table */}
      <table className="w-full border-collapse text-[9.5px] leading-tight">
        <thead>
          <tr className="bg-slate-900 text-white">
            <th className="py-1 px-1 w-[7%] text-center font-semibold border border-slate-800">
              المقعد
            </th>
            <th className="py-1 px-1.5 w-[31%] text-right font-semibold border border-slate-800">
              الاسم
            </th>
            <th className="py-1 px-1 w-[8%] text-center font-semibold border border-slate-800">
              الجنس
            </th>
            <th className="py-1 px-1 w-[11%] text-center font-semibold border border-slate-800">
              الجنسية
            </th>
            <th className="py-1 px-1 w-[16%] text-center font-semibold border border-slate-800">
              رقم الهوية
            </th>
            <th className="py-1 px-1 w-[15%] text-center font-semibold border border-slate-800">
              رقم الجوال
            </th>
            <th className="py-1 px-1 w-[12%] text-right font-semibold border border-slate-800">
              ملاحظات
            </th>
          </tr>
        </thead>
        <tbody>
          {seatNumbers.map((seat) => {
            const person = seatMap.get(seat);
            const isFemaleZone = seat > zones.dividerSeat;
            const isDividerStart =
              seat === zones.womenStartSeat &&
              zones.dividerSeat >= 1 &&
              zones.womenStartSeat <= totalSeats;
            return (
              <tr
                key={seat}
                className={`h-[16.5px] even:bg-slate-50/75 ${
                  isDividerStart ? 'border-t-2 border-t-rose-600' : ''
                }`}
              >
                <td
                  className={`border border-slate-300 py-[1px] px-1 text-center font-mono tabular-nums font-bold ${
                    isFemaleZone
                      ? 'bg-rose-50/60 text-rose-800'
                      : 'bg-sky-50/40 text-sky-800'
                  }`}
                >
                  {seat}
                </td>
                <td className="border border-slate-300 py-[1px] px-1.5 font-medium text-slate-900 whitespace-nowrap overflow-hidden text-ellipsis max-w-[180px]">
                  {person?.name ?? ''}
                </td>
                <td className="border border-slate-300 py-[1px] px-1 text-center text-slate-700 whitespace-nowrap">
                  {person && person.gender !== 'unspecified' ? getGenderLabel(person.gender) : ''}
                </td>
                <td className="border border-slate-300 py-[1px] px-1 text-center text-slate-700 whitespace-nowrap">
                  {person?.nationality ?? ''}
                </td>
                <td className="border border-slate-300 py-[1px] px-1 text-center font-mono tabular-nums text-slate-900">
                  {person?.nationalId ? (
                    <span className="ltr-num inline-block">{person.nationalId}</span>
                  ) : (
                    ''
                  )}
                </td>
                <td className="border border-slate-300 py-[1px] px-1 text-center font-mono tabular-nums text-slate-900">
                  {person?.phone ? <span className="ltr-num inline-block">{person.phone}</span> : ''}
                </td>
                <td className="border border-slate-300 py-[1px] px-1 text-slate-700 truncate max-w-[90px]">
                  {person?.notes ?? ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
