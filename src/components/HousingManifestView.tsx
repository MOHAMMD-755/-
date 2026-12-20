import { useState } from 'react';
import {
  Building2,
  Download,
  Lock,
  Plus,
  Printer,
  Shuffle,
  Unlock,
  X,
} from 'lucide-react';
import type { Person, Room, TripSettings } from '../types';
import { exportRoomManifestCsv } from '../utils/csv';
import { HousingHotelSheet } from './HousingTemplateSheets';

interface HousingManifestViewProps {
  people: Person[];
  rooms: Room[];
  settings: TripSettings;
  onUpdateSettings: (patch: Partial<TripSettings>) => void;
  onRedistribute: (forceUnlock?: boolean) => void;
  onAddRoom: () => void;
  onUpdateRoom: (roomId: string, patch: Partial<Room>) => void;
  onDeleteRoom: (roomId: string) => void;
  onUpdatePerson: (id: string, patch: Partial<Person>) => void;
  onMovePersonRoom: (personId: string, targetRoomId: string) => void;
  onTogglePersonRoomLock: (personId: string) => void;
  onOpenPrintForRooms: (roomId?: string) => void;
  onGoToPeople: () => void;
}

export function HousingManifestView({
  people,
  rooms,
  settings,
  onUpdateSettings,
  onRedistribute,
  onAddRoom,
  onUpdateRoom,
  onDeleteRoom,
  onUpdatePerson,
  onMovePersonRoom,
  onTogglePersonRoomLock,
  onOpenPrintForRooms,
  onGoToPeople,
}: HousingManifestViewProps) {
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [selectedBed, setSelectedBed] = useState<{
    roomId: string;
    bedIndex: number;
    personId?: string;
  } | null>(null);

  const validRoomIds = new Set(rooms.map((r) => r.id));
  const unassignedPeople = people.filter((p) => !p.roomId || !validRoomIds.has(p.roomId));
  const lockedCount = people.filter((p) => p.roomLocked).length;

  const selectedRoom = selectedBed ? rooms.find((r) => r.id === selectedBed.roomId) ?? null : null;
  const selectedPerson = selectedBed?.personId
    ? people.find((p) => p.id === selectedBed.personId) ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Simple Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            كشف السكن
          </h1>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {rooms.length} غرفة · {people.length - unassignedPeople.length} نزيل موزع
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddRoom}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span>غرفة</span>
          </button>

          {people.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => exportRoomManifestCsv(people, rooms)}
                aria-label="تصدير Excel"
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-medium text-slate-300 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenPrintForRooms('all')}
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
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-7">
            <label htmlFor="hotel-name" className="block text-[11px] text-slate-400 mb-1">
              اسم الفندق / السكن
            </label>
            <input
              id="hotel-name"
              type="text"
              value={settings.hotelName ?? ''}
              onChange={(e) => onUpdateSettings({ hotelName: e.target.value })}
              placeholder="مثال: أبراج الصفوة"
              className="saas-input w-full h-9 px-3 rounded-xl text-sm"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="room-cap" className="block text-[11px] text-slate-400 mb-1">
              أشخاص لكل غرفة
            </label>
            <input
              id="room-cap"
              type="number"
              min={1}
              max={30}
              value={settings.roomCapacity}
              onChange={(e) =>
                onUpdateSettings({
                  roomCapacity: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                })
              }
              className="saas-input w-full h-9 px-3 rounded-xl text-sm font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="button"
              disabled={people.length === 0}
              onClick={() => onRedistribute(false)}
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-white/[0.08] border border-white/[0.12] text-white text-xs font-semibold hover:bg-sky-400/20 hover:border-sky-400/40 hover:text-sky-200 disabled:bg-white/[0.03] disabled:text-slate-600 disabled:cursor-not-allowed transition-all whitespace-nowrap cursor-pointer"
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
              className="text-xs font-medium text-sky-300 hover:underline cursor-pointer"
            >
              إلغاء تثبيت الكل وإعادة التوزيع
            </button>
          </div>
        )}
      </section>

      {people.length === 0 ? (
        <section className="glass-panel rounded-2xl px-6 py-14 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-sky-400/12 border border-sky-400/20 text-sky-300 flex items-center justify-center mb-3.5">
            <Building2 className="w-6 h-6" />
          </div>
          <h3 className="font-display text-lg font-bold text-white">لا يوجد نزلاء</h3>
          <p className="mt-1 text-sm text-slate-400">أضف الأسماء أولاً ليتم توزيعهم على الغرف.</p>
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
                يوجد {unassignedPeople.length} شخص غير موزع على الغرف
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

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-8">
              <HousingHotelSheet
                rooms={rooms}
                people={people}
                settings={settings}
                dark
                selectedBed={selectedBed}
                editingRoomId={editingRoomId}
                onToggleEditRoom={(roomId) =>
                  setEditingRoomId(editingRoomId === roomId ? null : roomId)
                }
                onUpdateRoom={onUpdateRoom}
                onDeleteRoom={onDeleteRoom}
                onPrintRoom={(roomId) => onOpenPrintForRooms(roomId)}
                onSelectBed={(roomId, bedIndex, person) => {
                  const isSame =
                    selectedBed?.roomId === roomId && selectedBed?.bedIndex === bedIndex;
                  setSelectedBed(
                    isSame ? null : { roomId, bedIndex, personId: person?.id }
                  );
                }}
                renderRoomEditor={(room) => (
                  <div className="rounded-xl bg-slate-950/60 border border-white/[0.08] p-3 grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">رقم الغرفة</label>
                      <input
                        type="text"
                        value={room.label}
                        onChange={(e) => onUpdateRoom(room.id, { label: e.target.value })}
                        className="saas-input w-full h-8 px-2 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">الدور</label>
                      <input
                        type="text"
                        value={room.floor}
                        onChange={(e) => onUpdateRoom(room.id, { floor: e.target.value })}
                        placeholder="1، 2..."
                        className="saas-input w-full h-8 px-2 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">السعة</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={room.capacity}
                        onChange={(e) =>
                          onUpdateRoom(room.id, {
                            capacity: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                          })
                        }
                        className="saas-input w-full h-8 px-2 rounded-lg text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                )}
              />
            </div>

            {/* Slim Side Inspector */}
            <aside className="xl:col-span-4 xl:sticky xl:top-6 glass-panel rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                <h3 className="font-display text-sm font-bold text-white">
                  {selectedRoom && selectedBed
                    ? `غرفة ${selectedRoom.label}`
                    : 'اختر اسماً أو فراغاً'}
                </h3>
                {selectedBed && (
                  <button
                    type="button"
                    onClick={() => setSelectedBed(null)}
                    aria-label="إغلاق"
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {!selectedBed || !selectedRoom ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  اضغط على أي اسم لنقله لغرفة أخرى، أو على أي خانة «إضافة» لتسكين شخص.
                </p>
              ) : selectedPerson ? (
                <div className="space-y-3">
                  <div>
                    <div className="text-sm font-bold text-white">{selectedPerson.name}</div>
                    {(selectedPerson.nationalId || selectedPerson.phone) && (
                      <div className="mt-0.5 text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-2 tabular-nums">
                        {selectedPerson.nationalId && (
                          <span className="ltr-num">{selectedPerson.nationalId}</span>
                        )}
                        {selectedPerson.phone && (
                          <span className="ltr-num">{selectedPerson.phone}</span>
                        )}
                      </div>
                    )}
                  </div>

                  {rooms.length > 1 && (
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        نقل إلى غرفة أخرى
                      </label>
                      <select
                        value={selectedRoom.id}
                        onChange={(e) => {
                          onMovePersonRoom(selectedPerson.id, e.target.value);
                          setSelectedBed(null);
                        }}
                        className="saas-input w-full h-9 px-2.5 rounded-lg text-xs"
                      >
                        {rooms.map((opt) => (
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
                      value={selectedPerson.notes}
                      onChange={(e) =>
                        onUpdatePerson(selectedPerson.id, { notes: e.target.value })
                      }
                      placeholder="اختياري"
                      className="saas-input w-full h-9 px-2.5 rounded-lg text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => onTogglePersonRoomLock(selectedPerson.id)}
                    className={`w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                      selectedPerson.roomLocked
                        ? 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                        : 'border-white/[0.1] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    {selectedPerson.roomLocked ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>مثبت</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>تثبيت في الغرفة</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-400">اختر شخصاً لتسكينه هنا:</p>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        onMovePersonRoom(e.target.value, selectedRoom.id);
                        setSelectedBed({
                          roomId: selectedRoom.id,
                          bedIndex: selectedBed.bedIndex,
                          personId: e.target.value,
                        });
                      }
                    }}
                    className="saas-input w-full h-9 px-2.5 rounded-xl text-xs"
                  >
                    <option value="">اختر شخصاً...</option>
                    {unassignedPeople.length > 0 && (
                      <optgroup label="غير موزعين">
                        {unassignedPeople.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {people.some((p) => p.roomId && p.roomId !== selectedRoom.id) && (
                      <optgroup label="من غرف أخرى">
                        {people
                          .filter((p) => p.roomId && p.roomId !== selectedRoom.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
