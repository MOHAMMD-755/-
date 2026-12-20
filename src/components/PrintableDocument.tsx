import type { Bus, Person, PrintOptions, Room, TripSettings } from '../types';
import { BusPassengerTableSheet, BusSeatMapSheet } from './BusTemplateSheets';
import { HousingHotelSheet } from './HousingTemplateSheets';

interface PrintableDocumentProps {
  people: Person[];
  buses: Bus[];
  rooms: Room[];
  settings: TripSettings;
  options: PrintOptions;
  previewMode?: boolean;
}

function SheetHeader({
  title,
  settings,
  totalCount,
}: {
  title: string;
  settings: TripSettings;
  totalCount: number;
}) {
  return (
    <header className="pb-3 mb-4 border-b-2 border-teal-700 flex items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-lg font-extrabold text-slate-900 leading-tight">
          {title}
        </h1>
        {settings.tripTitle && (
          <p className="mt-0.5 text-xs text-slate-600">{settings.tripTitle}</p>
        )}
      </div>

      <div className="text-left text-[10.5px] text-slate-600 space-y-0.5 tabular-nums shrink-0">
        {settings.tripDate && (
          <div className="font-mono font-semibold text-slate-900">{settings.tripDate}</div>
        )}
        <div>
          الإجمالي: <span className="font-mono font-bold text-teal-700">{totalCount}</span> شخص
        </div>
      </div>
    </header>
  );
}

function SheetFrame({
  children,
  pageBreakBefore = false,
  previewMode = false,
  pageLabel,
}: {
  children: React.ReactNode;
  pageBreakBefore?: boolean;
  previewMode?: boolean;
  pageLabel?: string;
}) {
  return (
    <div
      className={`${pageBreakBefore ? 'print-page-break' : ''} ${
        previewMode ? 'space-y-1.5' : ''
      }`}
    >
      {previewMode && pageLabel && (
        <div className="no-print flex items-center justify-between px-1 text-[11px] text-slate-400">
          <span className="font-medium">{pageLabel}</span>
          <span className="font-mono text-[10px] text-slate-500">A4</span>
        </div>
      )}
      <div className="print-sheet bg-white text-slate-900 mx-auto w-full max-w-[210mm] min-h-[275mm] p-5 sm:p-7 rounded-xl border border-slate-200 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] print:rounded-none print:border-0 print:shadow-none print:p-0 print:min-h-0">
        {children}
      </div>
    </div>
  );
}

export function getEstimatedPageCount(
  buses: Bus[],
  rooms: Room[],
  options: PrintOptions
): number {
  const busCount = options.selectedBusId === 'all' ? buses.length : Math.min(1, buses.length);
  const showMap = options.showBusSeatMap ?? true;
  const showTable = options.showBusTable ?? true;
  const busPages = busCount * ((showMap ? 1 : 0) + (showTable ? 1 : 0));

  const roomCount = options.selectedRoomId === 'all' ? rooms.length : Math.min(1, rooms.length);
  const roomPages = roomCount > 0 ? Math.max(1, Math.ceil(roomCount / 8)) : 0;

  if (options.scope === 'buses') return Math.max(0, busPages);
  if (options.scope === 'rooms') return roomPages;
  return busPages + roomPages;
}

export function PrintableDocument({
  people,
  buses,
  rooms,
  settings,
  options,
  previewMode = false,
}: PrintableDocumentProps) {
  const visibleBuses =
    options.selectedBusId === 'all'
      ? buses
      : buses.filter((b) => b.id === options.selectedBusId);

  const visibleRooms =
    options.selectedRoomId === 'all'
      ? rooms
      : rooms.filter((r) => r.id === options.selectedRoomId);

  const roomTotalPeople = visibleRooms.reduce(
    (sum, room) => sum + people.filter((p) => p.roomId === room.id).length,
    0
  );

  const showSeatMap = options.showBusSeatMap ?? true;
  const showBusTable = options.showBusTable ?? true;

  const sheets: Array<{ key: string; label: string; content: React.ReactNode }> = [];

  if (options.scope === 'buses' || options.scope === 'combined') {
    for (const bus of visibleBuses) {
      const globalIndex = Math.max(0, buses.findIndex((b) => b.id === bus.id));
      const members = people.filter((p) => p.busId === bus.id);

      if (showSeatMap) {
        sheets.push({
          key: `bus-map-${bus.id}`,
          label: `${bus.label} — مخطط المقاعد`,
          content: (
            <div className="print-avoid-break">
              <BusSeatMapSheet
                bus={bus}
                busIndex={globalIndex}
                members={members}
                settings={settings}
              />
            </div>
          ),
        });
      }

      if (showBusTable) {
        sheets.push({
          key: `bus-table-${bus.id}`,
          label: `${bus.label} — كشف الركاب`,
          content: (
            <BusPassengerTableSheet
              bus={bus}
              busIndex={globalIndex}
              members={members}
              settings={settings}
            />
          ),
        });
      }
    }
  }

  if (options.scope === 'rooms' || options.scope === 'combined') {
    const hotelTitle = settings.hotelName?.trim()
      ? `فندق ${settings.hotelName.trim()}`
      : 'كشف السكن';

    sheets.push({
      key: 'rooms-manifest',
      label: hotelTitle,
      content: (
        <>
          <SheetHeader title={hotelTitle} settings={settings} totalCount={roomTotalPeople} />

          {visibleRooms.length === 0 ? (
            <p className="text-sm text-slate-500 py-12 text-center">لا توجد غرف للطباعة.</p>
          ) : (
            <HousingHotelSheet
              rooms={visibleRooms}
              people={people}
              settings={settings}
              options={options}
              dark={false}
            />
          )}
        </>
      ),
    });
  }

  if (sheets.length === 0) {
    return (
      <SheetFrame previewMode={previewMode}>
        <div className="py-16 text-center text-sm text-slate-500">
          اختر صفحة واحدة على الأقل للطباعة.
        </div>
      </SheetFrame>
    );
  }

  return (
    <div className={previewMode ? 'space-y-8' : ''}>
      {sheets.map((sheet, index) => (
        <SheetFrame
          key={sheet.key}
          pageBreakBefore={index > 0}
          previewMode={previewMode}
          pageLabel={`صفحة ${index + 1} من ${sheets.length} · ${sheet.label}`}
        >
          {sheet.content}
        </SheetFrame>
      ))}
    </div>
  );
}
