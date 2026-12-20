import { Building2, Lock, Plus, Printer, Settings2, Trash2 } from 'lucide-react';
import type { Person, PrintOptions, Room, TripSettings } from '../types';
import { extractRoomNumber, getRoomTypeLabel, groupRoomsByFloor } from '../utils/roomLayout';

interface HousingHotelSheetProps {
  rooms: Room[];
  people: Person[];
  settings: TripSettings;
  dark?: boolean;
  options?: PrintOptions;
  selectedBed?: { roomId: string; bedIndex: number; personId?: string } | null;
  onSelectBed?: (roomId: string, bedIndex: number, person?: Person) => void;
  editingRoomId?: string | null;
  onToggleEditRoom?: (roomId: string) => void;
  onUpdateRoom?: (roomId: string, patch: Partial<Room>) => void;
  onDeleteRoom?: (roomId: string) => void;
  onPrintRoom?: (roomId: string) => void;
  renderRoomEditor?: (room: Room) => React.ReactNode;
}

export function HousingHotelSheet({
  rooms,
  people,
  settings,
  dark = false,
  options,
  selectedBed = null,
  onSelectBed,
  editingRoomId = null,
  onToggleEditRoom,
  onUpdateRoom,
  onDeleteRoom,
  onPrintRoom,
  renderRoomEditor,
}: HousingHotelSheetProps) {
  const floorGroups = groupRoomsByFloor(rooms);
  const hotelName = settings.hotelName?.trim();
  const displayTitle = hotelName ? `فندق ${hotelName}` : 'كشف السكن';

  if (!dark) {
    const showId = options?.showNationalId ?? true;
    const showPhone = options?.showPhone ?? true;
    const showEmpty = options?.showEmptyRows ?? true;

    return (
      <div className="space-y-4">
        {floorGroups.map((floor) => {
          const floorOccupied = floor.rooms.reduce(
            (sum, room) => sum + people.filter((p) => p.roomId === room.id).length,
            0
          );
          const floorCapacity = floor.rooms.reduce((sum, room) => sum + room.capacity, 0);

          return (
            <section
              key={floor.key}
              className="border border-slate-300 rounded-lg overflow-hidden bg-white"
            >
              <div className="px-3.5 py-2 bg-slate-900 text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="inline-block w-1.5 h-3.5 rounded-sm bg-teal-400" />
                  <h2 className="font-display text-xs font-bold">{floor.label}</h2>
                </div>
                <div className="text-[10px] font-mono text-slate-300 tabular-nums">
                  {floor.rooms.length} غرفة · {floorOccupied}/{floorCapacity}
                </div>
              </div>

              <table className="w-full text-[10.5px] text-right border-collapse table-fixed">
                <thead>
                  <tr className="bg-slate-100/90 text-slate-700 border-b border-slate-300">
                    <th className="py-2 px-2 w-[78px] text-center font-bold border-l border-slate-200">
                      رقم الغرفة
                    </th>
                    <th className="py-2 px-3 font-bold border-l border-slate-200">أسماء الزوار</th>
                    <th className="py-2 px-2 w-[82px] text-center font-bold border-l border-slate-200">
                      نوع الغرفة
                    </th>
                    <th className="py-2 px-2.5 w-[138px] font-bold">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300/90">
                  {floor.rooms.map((room) => {
                    const members = people.filter((p) => p.roomId === room.id);
                    const emptyCount = showEmpty ? Math.max(0, room.capacity - members.length) : 0;
                    const rowCount = Math.max(1, members.length + emptyCount);
                    const slots = Array.from({ length: rowCount }, (_, i) => members[i] ?? null);
                    const roomNum = extractRoomNumber(room);
                    const typeLabel = getRoomTypeLabel(room.capacity);

                    return (
                      <tr
                        key={room.id}
                        className="print-avoid-break even:bg-slate-50/55 align-middle"
                      >
                        <td className="py-2 px-2 text-center border-l border-slate-200 align-middle">
                          <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums leading-none">
                            {roomNum}
                          </span>
                        </td>

                        <td className="p-0 border-l border-slate-200 align-middle">
                          <div className="divide-y divide-slate-200/75">
                            {slots.map((person, idx) => (
                              <div
                                key={person ? person.id : `empty-${room.id}-${idx}`}
                                className="px-2.5 py-1.5 min-h-[24px] flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5"
                              >
                                <span className="font-mono text-[9.5px] text-teal-700/80 tabular-nums w-3 shrink-0">
                                  {idx + 1}.
                                </span>
                                {person ? (
                                  <>
                                    <span className="font-semibold text-slate-900 leading-snug">
                                      {person.name}
                                    </span>
                                    {showId && person.nationalId && (
                                      <span className="text-[9.5px] font-mono text-slate-500 tabular-nums ltr-num">
                                        {person.nationalId}
                                      </span>
                                    )}
                                    {showPhone && person.phone && (
                                      <span className="text-[9.5px] font-mono text-slate-500 tabular-nums ltr-num">
                                        {person.phone}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-[9.5px] text-slate-300 select-none">—</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="py-2 px-2 text-center border-l border-slate-200 align-middle">
                          <div className="font-bold text-slate-800">{typeLabel}</div>
                          <div className="mt-0.5 text-[9.5px] font-mono text-slate-500 tabular-nums">
                            {members.length}/{room.capacity}
                          </div>
                        </td>

                        <td className="py-2 px-2.5 text-[10px] text-slate-600 align-middle leading-relaxed break-words">
                          {room.notes}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Hotel Title Bar */}
      <div className="flex items-center gap-3 px-1">
        <div className="w-9 h-9 rounded-xl bg-sky-400/12 border border-sky-400/20 text-sky-300 flex items-center justify-center shrink-0">
          <Building2 className="w-4 h-4" />
        </div>
        <h2 className="font-display text-lg font-extrabold text-white truncate">{displayTitle}</h2>
      </div>

      {/* Floor-Grouped 4-Column Tables */}
      {floorGroups.map((floor) => {
        const floorOccupied = floor.rooms.reduce(
          (sum, room) => sum + people.filter((p) => p.roomId === room.id).length,
          0
        );
        const floorCapacity = floor.rooms.reduce((sum, room) => sum + room.capacity, 0);

        return (
          <section key={floor.key} className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-gradient-to-l from-sky-500/12 via-white/[0.03] to-transparent border-b border-white/[0.08] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-block w-1.5 h-3.5 rounded-full bg-sky-400" />
                <h3 className="font-display text-sm font-bold text-white">{floor.label}</h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-sky-300">
                {floorOccupied}/{floorCapacity}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="bg-white/[0.025] border-b border-white/[0.07] text-slate-400">
                    <th className="py-2.5 px-3 w-[96px] text-center font-semibold">رقم الغرفة</th>
                    <th className="py-2.5 px-3 min-w-[210px] font-semibold">أسماء الزوار</th>
                    <th className="py-2.5 px-3 w-[96px] text-center font-semibold">نوع الغرفة</th>
                    <th className="py-2.5 px-3 min-w-[140px] font-semibold">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {floor.rooms.map((room) => {
                    const members = people.filter((p) => p.roomId === room.id);
                    const totalSlots = Math.max(room.capacity, members.length);
                    const isOver = members.length > room.capacity;
                    const roomNum = extractRoomNumber(room);
                    const typeLabel = getRoomTypeLabel(room.capacity);
                    const isEditing = editingRoomId === room.id;

                    return (
                      <RoomRowsGroup
                        key={room.id}
                        room={room}
                        roomNum={roomNum}
                        typeLabel={typeLabel}
                        members={members}
                        totalSlots={totalSlots}
                        isOver={isOver}
                        selectedBed={selectedBed}
                        onSelectBed={onSelectBed}
                        isEditing={isEditing}
                        onToggleEditRoom={onToggleEditRoom}
                        onUpdateRoom={onUpdateRoom}
                        onDeleteRoom={onDeleteRoom}
                        onPrintRoom={onPrintRoom}
                        canDelete={rooms.length > 1}
                        renderRoomEditor={renderRoomEditor}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}

interface RoomRowsGroupProps {
  room: Room;
  roomNum: string;
  typeLabel: string;
  members: Person[];
  totalSlots: number;
  isOver: boolean;
  selectedBed: { roomId: string; bedIndex: number; personId?: string } | null;
  onSelectBed?: (roomId: string, bedIndex: number, person?: Person) => void;
  isEditing: boolean;
  onToggleEditRoom?: (roomId: string) => void;
  onUpdateRoom?: (roomId: string, patch: Partial<Room>) => void;
  onDeleteRoom?: (roomId: string) => void;
  onPrintRoom?: (roomId: string) => void;
  canDelete: boolean;
  renderRoomEditor?: (room: Room) => React.ReactNode;
}

function RoomRowsGroup({
  room,
  roomNum,
  typeLabel,
  members,
  totalSlots,
  isOver,
  selectedBed,
  onSelectBed,
  isEditing,
  onToggleEditRoom,
  onUpdateRoom,
  onDeleteRoom,
  onPrintRoom,
  canDelete,
  renderRoomEditor,
}: RoomRowsGroupProps) {
  return (
    <>
      <tr className="group/row hover:bg-white/[0.02] transition-colors align-top">
        <td className="py-3 px-2.5 text-center align-middle">
          <div className="flex flex-col items-center gap-1.5">
            <div
              className={`min-w-[52px] px-2 py-1 rounded-xl border font-mono text-sm font-extrabold tabular-nums ${
                isOver
                  ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  : 'bg-sky-400/10 border-sky-400/25 text-sky-200'
              }`}
            >
              {roomNum}
            </div>
            <div className="flex items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover/row:opacity-100 focus-within:opacity-100 transition-opacity">
              {onToggleEditRoom && (
                <button
                  type="button"
                  onClick={() => onToggleEditRoom(room.id)}
                  aria-label={`تعديل ${room.label}`}
                  className={`p-1 rounded-lg cursor-pointer ${
                    isEditing
                      ? 'bg-sky-400/20 text-sky-200'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <Settings2 className="w-3 h-3" />
                </button>
              )}
              {onPrintRoom && (
                <button
                  type="button"
                  onClick={() => onPrintRoom(room.id)}
                  aria-label={`طباعة ${room.label}`}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <Printer className="w-3 h-3" />
                </button>
              )}
              {onDeleteRoom && canDelete && (
                <button
                  type="button"
                  onClick={() => onDeleteRoom(room.id)}
                  aria-label={`حذف ${room.label}`}
                  className="p-1 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </td>

        <td className="py-2.5 px-3 align-middle">
          <div className="space-y-1.5">
            {Array.from({ length: totalSlots }, (_, idx) => {
              const bedNumber = idx + 1;
              const person = members[idx];
              const isSelected =
                selectedBed !== null &&
                selectedBed.roomId === room.id &&
                selectedBed.bedIndex === bedNumber;

              return (
                <button
                  key={`${room.id}-slot-${bedNumber}`}
                  type="button"
                  onClick={() => onSelectBed?.(room.id, bedNumber, person)}
                  className={`w-full rounded-xl border px-3 py-1.5 text-right flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : person
                        ? 'bg-slate-900/60 border-white/[0.07] hover:border-sky-400/45 text-white'
                        : 'bg-white/[0.015] border-dashed border-white/[0.12] hover:border-sky-400/45 text-slate-500 hover:text-sky-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 w-3 shrink-0">
                      {bedNumber}
                    </span>
                    {person ? (
                      <span className="text-xs font-semibold text-white truncate">
                        {person.name}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <Plus className="w-3 h-3" />
                        <span>إضافة</span>
                      </span>
                    )}
                  </div>
                  {person?.roomLocked && <Lock className="w-3 h-3 text-amber-300/90 shrink-0" />}
                </button>
              );
            })}
          </div>
        </td>

        <td className="py-3 px-2 text-center align-middle">
          <div className="text-xs font-bold text-slate-100">{typeLabel}</div>
          <div className={`mt-0.5 text-[10px] font-mono tabular-nums ${isOver ? 'text-rose-300' : 'text-slate-500'}`}>
            {members.length}/{room.capacity}
          </div>
        </td>

        <td className="py-3 px-3 align-middle">
          {onUpdateRoom ? (
            <input
              type="text"
              value={room.notes}
              onChange={(e) => onUpdateRoom(room.id, { notes: e.target.value })}
              placeholder="ملاحظة..."
              aria-label={`ملاحظات ${room.label}`}
              className="w-full h-9 px-2.5 rounded-xl bg-transparent border border-transparent hover:border-white/[0.08] focus:bg-slate-950/60 focus:border-sky-400/50 focus:outline-none text-xs text-slate-200 placeholder:text-slate-600"
            />
          ) : (
            <span className="text-xs text-slate-400">{room.notes || '—'}</span>
          )}
        </td>
      </tr>

      {isEditing && renderRoomEditor && (
        <tr className="bg-slate-950/50">
          <td colSpan={4} className="p-3">
            {renderRoomEditor(room)}
          </td>
        </tr>
      )}
    </>
  );
}
