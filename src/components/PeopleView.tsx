import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Download,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ActiveTab, Bus, Gender, Person, Room, TripSettings } from '../types';
import {
  cleanIdInput,
  cleanPhoneInput,
  findDuplicateNationalIds,
  parseBulkPeopleText,
} from '../utils/digits';
import { exportPeopleCsv } from '../utils/csv';

interface PeopleViewProps {
  people: Person[];
  buses: Bus[];
  rooms: Room[];
  settings: TripSettings;
  onAddPerson: (draft: {
    name: string;
    nationalId: string;
    phone: string;
    group: string;
    gender: Gender;
    nationality: string;
  }) => void;
  onBulkAddPeople: (
    drafts: Array<{
      name: string;
      nationalId: string;
      phone: string;
      group: string;
      gender: Gender;
    }>
  ) => void;
  onUpdatePerson: (id: string, patch: Partial<Person>) => void;
  onDeletePerson: (id: string) => void;
  onAutoDistributeAll: () => void;
  onLoadSample: () => void;
  onRequestClearAll: () => void;
  onUpdateSettings: (patch: Partial<TripSettings>) => void;
  onNavigateTab: (tab: ActiveTab) => void;
}

export function PeopleView({
  people,
  buses,
  rooms,
  settings,
  onAddPerson,
  onBulkAddPeople,
  onUpdatePerson,
  onDeletePerson,
  onAutoDistributeAll,
  onLoadSample,
  onRequestClearAll,
  onUpdateSettings,
  onNavigateTab,
}: PeopleViewProps) {
  const [name, setName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [formError, setFormError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    nationalId: string;
    phone: string;
    gender: Gender;
  }>({ name: '', nationalId: '', phone: '', gender: 'male' });

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const nameInputRef = useRef<HTMLInputElement>(null);

  const busMap = useMemo(() => new Map(buses.map((b) => [b.id, b.label])), [buses]);
  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r.label])), [rooms]);
  const duplicateIds = useMemo(() => findDuplicateNationalIds(people), [people]);
  const parsedBulkPreview = useMemo(() => parseBulkPeopleText(bulkText), [bulkText]);

  const filteredPeople = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return people;
    return people.filter((person) => {
      const busLabel = person.busId ? busMap.get(person.busId) ?? '' : '';
      const roomLabel = person.roomId ? roomMap.get(person.roomId) ?? '' : '';
      return (
        person.name.toLowerCase().includes(q) ||
        person.nationalId.includes(q) ||
        person.phone.includes(q) ||
        busLabel.toLowerCase().includes(q) ||
        roomLabel.toLowerCase().includes(q)
      );
    });
  }, [people, searchQuery, busMap, roomMap]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('اكتب الاسم أولاً.');
      nameInputRef.current?.focus();
      return;
    }

    onAddPerson({
      name: cleanName,
      nationalId: cleanIdInput(nationalId),
      phone: cleanPhoneInput(phone),
      group: '',
      gender,
      nationality: '',
    });

    setName('');
    setNationalId('');
    setPhone('');
    setFormError('');
    nameInputRef.current?.focus();
  };

  const handleStartEdit = (person: Person) => {
    setEditingId(person.id);
    setEditDraft({
      name: person.name,
      nationalId: person.nationalId,
      phone: person.phone,
      gender: person.gender === 'female' ? 'female' : 'male',
    });
  };

  const handleSaveEdit = (id: string) => {
    const cleanName = editDraft.name.trim();
    if (!cleanName) return;
    onUpdatePerson(id, {
      name: cleanName,
      nationalId: cleanIdInput(editDraft.nationalId),
      phone: cleanPhoneInput(editDraft.phone),
      gender: editDraft.gender,
    });
    setEditingId(null);
  };

  const handleImportBulk = () => {
    if (parsedBulkPreview.length === 0) return;
    onBulkAddPeople(parsedBulkPreview);
    setBulkText('');
    setShowBulkModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Simple Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex-1 min-w-0 max-w-md">
          <input
            type="text"
            aria-label="عنوان الرحلة"
            value={settings.tripTitle}
            onChange={(e) => onUpdateSettings({ tripTitle: e.target.value })}
            placeholder="عنوان الرحلة (مثال: رحلة مكة)"
            className="w-full bg-transparent border-0 border-b border-white/[0.12] focus:border-teal-400 pb-1.5 font-display text-2xl sm:text-3xl font-extrabold text-white placeholder:text-slate-600 focus:outline-none transition-colors"
          />
          <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-slate-400 tabular-nums">
            <span>{people.length} شخص</span>
            <span className="text-slate-700" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigateTab('buses')}
              className="hover:text-teal-300 transition-colors cursor-pointer"
            >
              {buses.length} باص
            </button>
            <span className="text-slate-700" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigateTab('rooms')}
              className="hover:text-sky-300 transition-colors cursor-pointer"
            >
              {rooms.length} غرفة
            </button>
            {duplicateIds.size > 0 && (
              <>
                <span className="text-slate-700" aria-hidden="true">·</span>
                <span className="text-amber-300 font-medium">
                  {duplicateIds.size} هوية مكررة
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-white hover:bg-white/[0.11] transition-all cursor-pointer whitespace-nowrap"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-teal-300 shrink-0" />
            <span>لصق قائمة</span>
          </button>

          {people.length > 0 && (
            <>
              <button
                type="button"
                onClick={onAutoDistributeAll}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:bg-white/[0.11] transition-all cursor-pointer whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>توزيع</span>
              </button>

              <button
                type="button"
                onClick={onRequestClearAll}
                aria-label="مسح الكل"
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-all cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>مسح</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Essential Add-Person Bar: Name, ID, Phone */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-3">
              <label htmlFor="person-name" className="block text-xs font-medium text-slate-400 mb-1.5">
                الاسم
              </label>
              <input
                ref={nameInputRef}
                id="person-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="الاسم الكامل"
                className="saas-input w-full h-11 px-3.5 rounded-xl text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">النوع</span>
              <div className="grid grid-cols-2 gap-1 p-1 h-11 rounded-xl bg-slate-950/60 border border-white/[0.1]">
                <button
                  type="button"
                  onClick={() => setGender('male')}
                  className={`rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    gender === 'male'
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  رجل
                </button>
                <button
                  type="button"
                  onClick={() => setGender('female')}
                  className={`rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    gender === 'female'
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  امرأة
                </button>
              </div>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="person-id" className="block text-xs font-medium text-slate-400 mb-1.5">
                رقم الهوية
              </label>
              <input
                id="person-id"
                type="text"
                inputMode="numeric"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="10XXXXXXXX"
                className="saas-input w-full h-11 px-3.5 rounded-xl text-sm font-mono tabular-nums ltr-num text-right"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="person-phone" className="block text-xs font-medium text-slate-400 mb-1.5">
                رقم الجوال
              </label>
              <input
                id="person-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="05XXXXXXXX"
                className="saas-input w-full h-11 px-3.5 rounded-xl text-sm font-mono tabular-nums ltr-num text-right"
              />
            </div>

            <div className="lg:col-span-2">
              <button
                type="submit"
                className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-bold hover:from-teal-300 hover:to-cyan-300 transition-all whitespace-nowrap cursor-pointer active:scale-[0.98]"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          {formError && <p className="text-xs font-medium text-rose-400">{formError}</p>}
        </form>
      </section>

      {/* Roster Table or Simple Empty State */}
      {people.length === 0 ? (
        <section className="glass-panel rounded-2xl px-6 py-14 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-400/12 border border-teal-400/20 text-teal-300 flex items-center justify-center mb-4">
            <Users className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-white">القائمة فارغة</h2>
          <p className="mt-1.5 text-sm text-slate-400">
            أضف أول شخص بالأعلى أو الصق قائمة جاهزة من Excel أو واتساب.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-bold hover:from-teal-300 hover:to-cyan-300 cursor-pointer"
            >
              <ClipboardPaste className="w-4 h-4 shrink-0" />
              <span>لصق قائمة</span>
            </button>
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center px-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm font-medium text-slate-200 hover:bg-white/[0.1] cursor-pointer"
            >
              تجربة بيانات نموذجية
            </button>
          </div>
        </section>
      ) : (
        <section className="glass-panel rounded-2xl overflow-hidden">
          <div className="p-3.5 sm:p-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم أو الهوية أو الجوال..."
                className="saas-input w-full h-9 pr-9 pl-3 rounded-xl text-xs sm:text-sm"
              />
            </div>

            <button
              type="button"
              onClick={() => exportPeopleCsv(people, buses, rooms)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-slate-300 hover:bg-white/[0.09] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>تصدير Excel</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="bg-white/[0.02] border-b border-white/[0.07] text-[11px] font-semibold text-slate-400">
                  <th className="py-3 px-4 w-11 text-center">#</th>
                  <th className="py-3 px-4 min-w-[200px]">الاسم</th>
                  <th className="py-3 px-4 min-w-[130px]">رقم الهوية</th>
                  <th className="py-3 px-4 min-w-[125px]">رقم الجوال</th>
                  <th className="py-3 px-4 min-w-[120px]">الباص / الغرفة</th>
                  <th className="py-3 px-3 w-24 text-center">تعديل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredPeople.map((person, index) => {
                  const isEditing = editingId === person.id;
                  const cleanId = cleanIdInput(person.nationalId);
                  const isDuplicate = cleanId.length > 0 && duplicateIds.has(cleanId);
                  const busLabel = person.busId ? busMap.get(person.busId) : undefined;
                  const roomLabel = person.roomId ? roomMap.get(person.roomId) : undefined;

                  if (isEditing) {
                    return (
                      <tr key={person.id} className="bg-teal-500/[0.07]">
                        <td className="py-3 px-4 text-center font-mono tabular-nums text-xs text-slate-400">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editDraft.name}
                              onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                              className="saas-input flex-1 h-9 px-3 rounded-lg text-sm"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditDraft({
                                  ...editDraft,
                                  gender: editDraft.gender === 'female' ? 'male' : 'female',
                                })
                              }
                              className={`px-2.5 h-9 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                                editDraft.gender === 'female'
                                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                                  : 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                              }`}
                            >
                              {editDraft.gender === 'female' ? 'امرأة' : 'رجل'}
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={editDraft.nationalId}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, nationalId: e.target.value })
                            }
                            className="saas-input w-full h-9 px-3 rounded-lg text-sm font-mono tabular-nums ltr-num text-right"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={editDraft.phone}
                            onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })}
                            className="saas-input w-full h-9 px-3 rounded-lg text-sm font-mono tabular-nums ltr-num text-right"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                          {busLabel ?? '—'} · {roomLabel ?? '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(person.id)}
                              aria-label="حفظ"
                              className="p-2 rounded-lg bg-teal-400 text-slate-950 hover:bg-teal-300 cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="إلغاء"
                              className="p-2 rounded-lg border border-white/[0.1] bg-white/[0.04] text-slate-300 hover:bg-white/[0.09] cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={person.id}
                      className={`transition-colors hover:bg-white/[0.03] ${
                        isDuplicate ? 'bg-amber-500/[0.05]' : ''
                      }`}
                    >
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-xs text-slate-500">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4 font-semibold text-white">
                        <div className="flex items-center gap-2">
                          <span>{person.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePerson(person.id, {
                                gender: person.gender === 'female' ? 'male' : 'female',
                                seatNumber: null,
                              })
                            }
                            title="تغيير النوع (ينقل المقعد تلقائياً للقسم المناسب)"
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                              person.gender === 'female'
                                ? 'bg-rose-500/15 border-rose-400/30 text-rose-300 hover:bg-rose-500/25'
                                : person.gender === 'male'
                                  ? 'bg-sky-500/15 border-sky-400/30 text-sky-300 hover:bg-sky-500/25'
                                  : 'bg-white/[0.04] border-white/[0.1] text-slate-400 hover:text-white'
                            }`}
                          >
                            {person.gender === 'female'
                              ? 'امرأة'
                              : person.gender === 'male'
                                ? 'رجل'
                                : 'تحديد'}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-200">
                        {person.nationalId ? (
                          <div>
                            <span className="ltr-num inline-block">{person.nationalId}</span>
                            {isDuplicate && (
                              <span className="block text-[10px] font-sans text-amber-300 mt-0.5">
                                مكرر
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-600 font-sans text-xs">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-300">
                        {person.phone ? (
                          <span className="ltr-num inline-block">{person.phone}</span>
                        ) : (
                          <span className="text-slate-600 font-sans text-xs">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className={busLabel ? 'text-teal-300 font-medium' : 'text-slate-500'}>
                            {busLabel ?? '—'}
                          </span>
                          <span className="text-slate-700">·</span>
                          <span className={roomLabel ? 'text-sky-300 font-medium' : 'text-slate-500'}>
                            {roomLabel ?? '—'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(person)}
                            aria-label={`تعديل ${person.name}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePerson(person.id)}
                            aria-label={`حذف ${person.name}`}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Bulk Paste Modal */}
      {showBulkModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowBulkModal(false)}
        >
          <div
            className="w-full max-w-xl glass-panel rounded-2xl border border-white/[0.12] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
              <div>
                <h3 id="bulk-modal-title" className="font-display text-base font-bold text-white">
                  لصق قائمة أسماء
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  كل شخص في سطر: الاسم، رقم الهوية، رقم الجوال
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto">
              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`محمد عبدالله العتيبي، 1048293152، 0504819201\nخالد سعد القحطاني\t1038475629\t0558392014`}
                className="saas-input w-full p-3 rounded-xl text-sm leading-relaxed"
              />

              <div className="text-xs text-teal-300 font-medium tabular-nums">
                تم التعرف على {parsedBulkPreview.length} شخص
              </div>

              {parsedBulkPreview.length > 0 && (
                <div className="border border-white/[0.08] rounded-xl overflow-hidden max-h-44 overflow-y-auto bg-black/25">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-white/[0.04] border-b border-white/[0.08] text-slate-400 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">الاسم</th>
                        <th className="py-2 px-3">الهوية</th>
                        <th className="py-2 px-3">الجوال</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {parsedBulkPreview.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-3 font-medium text-white">{item.name}</td>
                          <td className="py-1.5 px-3 font-mono tabular-nums ltr-num text-right text-slate-300">
                            {item.nationalId || '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono tabular-nums ltr-num text-right text-slate-300">
                            {item.phone || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.08] bg-white/[0.02] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] text-xs font-medium text-slate-200 hover:bg-white/[0.09] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleImportBulk}
                disabled={parsedBulkPreview.length === 0}
                className="px-4 py-2 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-xs font-bold hover:from-teal-300 hover:to-cyan-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
              >
                إضافة وتوزيع ({parsedBulkPreview.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
