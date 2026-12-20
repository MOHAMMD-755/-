import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Shuffle,
  Trash2,
  Upload,
  UserCheck,
  UtensilsCrossed,
  X,
  MapPin,
} from 'lucide-react';
import type {
  Bus,
  Person,
  RegistrationRecord,
  TripCapacityMode,
  TripRecord,
  TripSettings,
} from '../types';
import { buildSeatMap } from '../utils/busLayout';
import { generateId } from '../utils/digits';
import {
  buildShortRegistrationUrl,
  compressImageFileToDataUrl,
  createRandomDemoTrip,
  fetchAdminTripsFromServer,
  isSafeImageUrl,
  loadLocalRegistrations,
  loadLocalTrips,
  loadOrganizerPhone,
  parseRegistrationImportText,
  saveLocalRegistrations,
  saveLocalTrips,
  saveOrganizerPhone,
  saveTripsToServer,
  uploadTripImageToServer,
} from '../utils/registrationStorage';

interface RegistrationAdminViewProps {
  people: Person[];
  buses: Bus[];
  settings: TripSettings;
  adminToken: string;
  onAcceptRegistration: (
    reg: RegistrationRecord,
    trip: TripRecord
  ) => { takenSeats: number[]; maleCount: number; femaleCount: number };
  onOpenPreview: (tripId?: string) => void;
  onShowToast: (msg: string) => void;
}

interface TripFormDraft {
  id: string | null;
  title: string;
  destination: string;
  hotelName: string;
  date: string;
  price: string;
  description: string;
  imageUrl: string;
  capacityMode: TripCapacityMode;
  maxPassengers: number;
  hasMeals: boolean;
  mealsNote: string;
  secondCity: string;
  secondCityNote: string;
  busCapacity: number;
  roomCapacity: number;
}

function emptyDraft(settings: TripSettings): TripFormDraft {
  const defaultCap = settings.busCapacity || 49;
  return {
    id: null,
    title: '',
    destination: '',
    hotelName: '',
    date: '',
    price: '',
    description: '',
    imageUrl: '',
    capacityMode: 'limited',
    maxPassengers: defaultCap,
    hasMeals: false,
    mealsNote: '',
    secondCity: '',
    secondCityNote: '',
    busCapacity: defaultCap,
    roomCapacity: settings.roomCapacity || 4,
  };
}

export function RegistrationAdminView({
  people,
  buses,
  settings,
  adminToken,
  onAcceptRegistration,
  onOpenPreview,
  onShowToast,
}: RegistrationAdminViewProps) {
  const [trips, setTrips] = useState<TripRecord[]>(() => loadLocalTrips());
  const [organizerPhone, setOrganizerPhone] = useState<string>(() => loadOrganizerPhone());
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>(() =>
    loadLocalRegistrations()
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [syncReady, setSyncReady] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<TripFormDraft>(() => emptyDraft(settings));
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [importText, setImportText] = useState('');

  // Load persisted trips from server once when admin opens this view
  useEffect(() => {
    let active = true;
    const load = async () => {
      const serverData = await fetchAdminTripsFromServer(adminToken);
      if (!active) return;
      if (serverData && (serverData.trips.length > 0 || serverData.organizerPhone)) {
        setTrips(serverData.trips);
        if (serverData.organizerPhone) setOrganizerPhone(serverData.organizerPhone);
      }
      setSyncReady(true);
    };
    void load();
    return () => {
      active = false;
    };
  }, [adminToken]);

  // Persist locally & sync to server whenever trips or organizer WhatsApp number change
  useEffect(() => {
    saveLocalTrips(trips);
    saveOrganizerPhone(organizerPhone);
    if (!syncReady) return;
    const timer = window.setTimeout(() => {
      void saveTripsToServer(adminToken, trips, organizerPhone);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [trips, organizerPhone, adminToken, syncReady]);

  useEffect(() => {
    saveLocalRegistrations(registrations);
  }, [registrations]);

  const getCurrentBusStats = (): {
    takenSeats: number[];
    maleCount: number;
    femaleCount: number;
  } => {
    const firstBus = buses[0];
    if (!firstBus) return { takenSeats: [], maleCount: 0, femaleCount: 0 };
    const members = people.filter((p) => p.busId === firstBus.id);
    const { seatMap } = buildSeatMap(members, firstBus);
    return {
      takenSeats: Array.from(seatMap.keys()).sort((a, b) => a - b),
      maleCount: members.filter((p) => p.gender === 'male').length,
      femaleCount: members.filter((p) => p.gender === 'female').length,
    };
  };

  const copyLink = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      onShowToast('تم نسخ رابط التسجيل');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onShowToast('تعذر النسخ التلقائي');
    }
  };

  const handleOpenNewTrip = () => {
    setDraft(emptyDraft(settings));
    setFormOpen(true);
  };

  const handleOpenEditTrip = (trip: TripRecord) => {
    setDraft({
      id: trip.id,
      title: trip.title,
      destination: trip.destination,
      hotelName: trip.hotelName,
      date: trip.date,
      price: trip.price ?? '',
      description: trip.description ?? '',
      imageUrl: trip.imageUrl ?? '',
      capacityMode: trip.capacityMode === 'unlimited' ? 'unlimited' : 'limited',
      maxPassengers:
        typeof trip.maxPassengers === 'number' ? trip.maxPassengers : trip.busCapacity || 49,
      hasMeals: Boolean(trip.hasMeals),
      mealsNote: trip.mealsNote ?? '',
      secondCity: trip.secondCity ?? '',
      secondCityNote: trip.secondCityNote ?? '',
      busCapacity: trip.busCapacity || 49,
      roomCapacity: trip.roomCapacity || 4,
    });
    setFormOpen(true);
  };

  const handleCreateDemoTrip = () => {
    const demo = createRandomDemoTrip(settings.busCapacity || 49, settings.roomCapacity || 4);
    setTrips((prev) => [demo, ...prev]);
    onShowToast(`تم إنشاء رحلة تجريبية: ${demo.title}`);
  };

  const handlePublishCurrentTrip = () => {
    const stats = getCurrentBusStats();
    const defaultCap = settings.busCapacity || 49;
    const created: TripRecord = {
      id: generateId('trip'),
      title: settings.tripTitle.trim() || 'رحلة جديدة',
      destination: settings.destination.trim(),
      hotelName: (settings.hotelName ?? '').trim(),
      date: settings.tripDate.trim(),
      price: '',
      description: '',
      imageUrl: '',
      capacityMode: 'limited',
      maxPassengers: defaultCap,
      hasMeals: false,
      mealsNote: '',
      secondCity: '',
      secondCityNote: '',
      busCapacity: defaultCap,
      roomCapacity: settings.roomCapacity || 4,
      takenSeats: stats.takenSeats,
      maleCount: stats.maleCount,
      femaleCount: stats.femaleCount,
      isOpen: true,
      ownerUid: 'server',
    };
    setTrips((prev) => [created, ...prev]);
    onShowToast('تمت إضافة الرحلة من الكشف الحالي');
  };

  const handlePickImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingImage(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      const uploadedUrl = await uploadTripImageToServer(adminToken, compressed);
      setDraft((prev) => ({ ...prev, imageUrl: uploadedUrl }));
      onShowToast('تم رفع صورة الرحلة');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر رفع الصورة.';
      onShowToast(msg);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveTripDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (!title) return;

    const cleanImage = isSafeImageUrl(draft.imageUrl) ? draft.imageUrl.trim() : '';

    if (draft.id) {
      setTrips((prev) =>
        prev.map((t) =>
          t.id === draft.id
            ? {
                ...t,
                title,
                destination: draft.destination.trim(),
                hotelName: draft.hotelName.trim(),
                date: draft.date.trim(),
                price: draft.price.trim(),
                description: draft.description.trim(),
                imageUrl: cleanImage,
                capacityMode: draft.capacityMode,
                maxPassengers: Math.max(
                  1,
                  Math.min(5000, Number(draft.maxPassengers) || draft.busCapacity || 49)
                ),
                hasMeals: draft.hasMeals,
                mealsNote: draft.hasMeals ? draft.mealsNote.trim() : '',
                secondCity: draft.secondCity.trim(),
                secondCityNote: draft.secondCity.trim() ? draft.secondCityNote.trim() : '',
                busCapacity: Math.max(1, Math.min(120, Number(draft.busCapacity) || 49)),
                roomCapacity: Math.max(1, Math.min(30, Number(draft.roomCapacity) || 4)),
              }
            : t
        )
      );
      onShowToast('تم تحديث بيانات الرحلة');
    } else {
      const created: TripRecord = {
        id: generateId('trip'),
        title,
        destination: draft.destination.trim(),
        hotelName: draft.hotelName.trim(),
        date: draft.date.trim(),
        price: draft.price.trim(),
        description: draft.description.trim(),
        imageUrl: cleanImage,
        capacityMode: draft.capacityMode,
        maxPassengers: Math.max(
          1,
          Math.min(5000, Number(draft.maxPassengers) || draft.busCapacity || 49)
        ),
        hasMeals: draft.hasMeals,
        mealsNote: draft.hasMeals ? draft.mealsNote.trim() : '',
        secondCity: draft.secondCity.trim(),
        secondCityNote: draft.secondCity.trim() ? draft.secondCityNote.trim() : '',
        busCapacity: Math.max(1, Math.min(120, Number(draft.busCapacity) || 49)),
        roomCapacity: Math.max(1, Math.min(30, Number(draft.roomCapacity) || 4)),
        takenSeats: [],
        maleCount: 0,
        femaleCount: 0,
        isOpen: true,
        ownerUid: 'server',
      };
      setTrips((prev) => [created, ...prev]);
      onShowToast('تمت إضافة الرحلة الجديدة');
    }

    setFormOpen(false);
    setDraft(emptyDraft(settings));
  };

  const handleToggleOpen = (tripId: string) => {
    setTrips((prev) => prev.map((t) => (t.id === tripId ? { ...t, isOpen: !t.isOpen } : t)));
  };

  const handleSyncSeats = (tripId: string) => {
    const stats = getCurrentBusStats();
    setTrips((prev) =>
      prev.map((t) =>
        t.id === tripId
          ? {
              ...t,
              takenSeats: stats.takenSeats,
              maleCount: stats.maleCount,
              femaleCount: stats.femaleCount,
            }
          : t
      )
    );
    onShowToast('تم تحديث المقاعد والحد الفاصل');
  };

  const handleDeleteTrip = (tripId: string) => {
    setTrips((prev) => prev.filter((t) => t.id !== tripId));
    onShowToast('تم حذف الرحلة');
  };

  const handleImportFromWhatsApp = () => {
    const parsed = parseRegistrationImportText(importText);
    if (!parsed) {
      onShowToast('تأكد من نسخ رسالة التسجيل كاملة كما أرسلها الزائر');
      return;
    }
    const stats = getCurrentBusStats();
    const targetTrip: TripRecord =
      trips.find((t) => t.id === parsed.tripId) ??
      trips[0] ?? {
        id: 'default',
        title: settings.tripTitle || 'رحلة',
        destination: settings.destination || '',
        hotelName: settings.hotelName || '',
        date: settings.tripDate || '',
        busCapacity: settings.busCapacity || 49,
        roomCapacity: settings.roomCapacity || 4,
        takenSeats: stats.takenSeats,
        maleCount: stats.maleCount,
        femaleCount: stats.femaleCount,
        isOpen: true,
        ownerUid: 'server',
      };

    const updatedStats = onAcceptRegistration(parsed, targetTrip);
    setTrips((prev) =>
      prev.map((t) => (t.id === targetTrip.id ? { ...t, ...updatedStats } : t))
    );
    setRegistrations((prev) => [{ ...parsed, status: 'accepted' }, ...prev]);
    setImportText('');
    onShowToast(`تمت إضافة ${parsed.primaryName} (${parsed.travelers.length} أشخاص) للكشف`);
  };

  const handleAcceptLocalReg = (reg: RegistrationRecord) => {
    const stats = getCurrentBusStats();
    const trip: TripRecord =
      trips.find((t) => t.id === reg.tripId) ??
      trips[0] ?? {
        id: 'default',
        title: settings.tripTitle || 'رحلة',
        destination: settings.destination || '',
        hotelName: settings.hotelName || '',
        date: settings.tripDate || '',
        busCapacity: settings.busCapacity || 49,
        roomCapacity: settings.roomCapacity || 4,
        takenSeats: stats.takenSeats,
        maleCount: stats.maleCount,
        femaleCount: stats.femaleCount,
        isOpen: true,
        ownerUid: 'server',
      };
    const updatedStats = onAcceptRegistration(reg, trip);
    setTrips((prev) => prev.map((t) => (t.id === trip.id ? { ...t, ...updatedStats } : t)));
    setRegistrations((prev) =>
      prev.map((r) => (r.id === reg.id ? { ...r, status: 'accepted' } : r))
    );
    onShowToast(`تمت إضافة ${reg.primaryName} لكشف الباص والسكن`);
  };

  const handleDeleteReg = (id: string) => {
    setRegistrations((prev) => prev.filter((r) => r.id !== id));
  };

  const generalUrl = buildShortRegistrationUrl();
  const openCount = trips.filter((t) => t.isOpen).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            الرحلات ورابط التسجيل
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            أضف أكثر من رحلة بصورة وتفاصيلها — تُعرض تلقائياً لكل زائر في رابط واحد قصير
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={openCount === 0}
            onClick={() => void copyLink(generalUrl, 'general')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-xs font-bold hover:from-teal-300 hover:to-cyan-300 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            {copiedKey === 'general' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>نسخ رابط الزوار</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenPreview()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-teal-300" />
            <span>معاينة</span>
          </button>
        </div>
      </div>

      {/* Organizer WhatsApp Number */}
      <section className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex-1 max-w-xs">
          <label htmlFor="org-wa" className="block text-[11px] text-slate-400 mb-1">
            رقم الواتساب لاستقبال تسجيلات الزوار
          </label>
          <input
            id="org-wa"
            type="tel"
            value={organizerPhone}
            onChange={(e) => setOrganizerPhone(e.target.value)}
            placeholder="05XXXXXXXX"
            className="saas-input w-full h-9 px-3 rounded-xl text-sm font-mono tabular-nums ltr-num text-right"
          />
        </div>
        <p className="text-[11px] text-slate-400">
          يُضاف الرقم تلقائياً لزر واتساب داخل صفحة كل رحلة لتصلك بيانات الزوار مباشرة.
        </p>
      </section>

      {/* Trips Manager */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-sm font-bold text-white">الرحلات</h2>
            <span className="text-xs font-mono text-teal-300 tabular-nums">{trips.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateDemoTrip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/30 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>رحلة تجريبية</span>
            </button>
            <button
              type="button"
              onClick={handlePublishCurrentTrip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-teal-300" />
              <span>من الكشف الحالي</span>
            </button>
            <button
              type="button"
              onClick={handleOpenNewTrip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-400/20 border border-teal-400/40 text-xs font-bold text-teal-200 hover:bg-teal-400/30 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة رحلة جديدة</span>
            </button>
          </div>
        </div>

        {/* Add / Edit Trip Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveTripDraft}
            className="rounded-2xl bg-slate-950/70 border border-teal-400/25 p-4 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
              <h3 className="font-display text-sm font-bold text-white">
                {draft.id ? 'تعديل الرحلة' : 'رحلة جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="إغلاق"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Cover Image Upload / Preview */}
              <div className="md:col-span-4 space-y-2">
                <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-white/[0.1] bg-slate-900/80 flex items-center justify-center relative">
                  {draft.imageUrl && isSafeImageUrl(draft.imageUrl) ? (
                    <>
                      <img
                        src={draft.imageUrl}
                        alt={draft.title || 'صورة الرحلة'}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, imageUrl: '' }))}
                        aria-label="إزالة الصورة"
                        className="absolute top-2 left-2 p-1.5 rounded-lg bg-slate-950/80 text-white hover:bg-rose-500/80 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-slate-500 text-xs">
                      <ImageIcon className="w-6 h-6" />
                      <span>صورة الرحلة</span>
                    </div>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handlePickImageFile(e)}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:bg-white/[0.12] disabled:opacity-50 cursor-pointer"
                >
                  {uploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-300" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-teal-300" />
                  )}
                  <span>{uploadingImage ? 'جاري الرفع...' : 'رفع صورة من جهازك'}</span>
                </button>

                <input
                  type="url"
                  value={draft.imageUrl.startsWith('/api/') ? '' : draft.imageUrl}
                  onChange={(e) => setDraft((prev) => ({ ...prev, imageUrl: e.target.value }))}
                  placeholder="أو الصق رابط صورة (https://...)"
                  className="saas-input w-full h-8 px-2.5 rounded-lg text-[11px] font-mono text-left"
                  dir="ltr"
                />
              </div>

              {/* Trip Details Fields */}
              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">اسم الرحلة *</label>
                  <input
                    type="text"
                    required
                    value={draft.title}
                    onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="مثال: رحلة مكة المكرمة"
                    className="saas-input w-full h-10 px-3 rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">الوجهة</label>
                  <input
                    type="text"
                    value={draft.destination}
                    onChange={(e) => setDraft((prev) => ({ ...prev, destination: e.target.value }))}
                    placeholder="مكة المكرمة"
                    className="saas-input w-full h-9 px-3 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">الفندق</label>
                  <input
                    type="text"
                    value={draft.hotelName}
                    onChange={(e) => setDraft((prev) => ({ ...prev, hotelName: e.target.value }))}
                    placeholder="أبراج الصفوة"
                    className="saas-input w-full h-9 px-3 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">تاريخ الرحلة</label>
                  <input
                    type="date"
                    value={draft.date}
                    onChange={(e) => setDraft((prev) => ({ ...prev, date: e.target.value }))}
                    className="saas-input w-full h-9 px-3 rounded-xl text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    السعر (اختياري)
                  </label>
                  <input
                    type="text"
                    value={draft.price}
                    onChange={(e) => setDraft((prev) => ({ ...prev, price: e.target.value }))}
                    placeholder="مثال: 350 ريال للشخص"
                    className="saas-input w-full h-9 px-3 rounded-xl text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">
                    وصف مختصر (اختياري)
                  </label>
                  <textarea
                    rows={2}
                    value={draft.description}
                    onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="مثال: شاملة المواصلات والسكن ليومين ووجبة إفطار"
                    className="saas-input w-full p-2.5 rounded-xl text-xs leading-relaxed"
                  />
                </div>

                <div className="sm:col-span-2 space-y-2 pt-1">
                  <label className="block text-[11px] text-slate-400">عدد المسجلين في الرحلة</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, capacityMode: 'limited' }))}
                      className={`h-9 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                        draft.capacityMode === 'limited'
                          ? 'bg-teal-400/20 border-teal-400/60 text-teal-200'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                      }`}
                    >
                      عدد محدد
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, capacityMode: 'unlimited' }))}
                      className={`h-9 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                        draft.capacityMode === 'unlimited'
                          ? 'bg-sky-400/20 border-sky-400/60 text-sky-200'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                      }`}
                    >
                      عدد مفتوح
                    </button>
                  </div>

                  {draft.capacityMode === 'limited' ? (
                    <div className="pt-1">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        الحد الأقصى للأشخاص
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={draft.maxPassengers}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            maxPassengers: Math.max(1, Math.min(5000, Number(e.target.value) || 49)),
                          }))
                        }
                        className="saas-input w-full h-9 px-3 rounded-xl text-xs font-mono tabular-nums"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-sky-300/90">
                      التسجيل مفتوح لأي عدد من الأشخاص بدون حد أقصى.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">مقاعد الباص</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={draft.busCapacity}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        busCapacity: Math.max(1, Math.min(120, Number(e.target.value) || 49)),
                      }))
                    }
                    className="saas-input w-full h-9 px-3 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">أشخاص الغرفة</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={draft.roomCapacity}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        roomCapacity: Math.max(1, Math.min(30, Number(e.target.value) || 4)),
                      }))
                    }
                    className="saas-input w-full h-9 px-3 rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>

                {/* Meals option */}
                <div className="sm:col-span-2 rounded-xl bg-white/[0.025] border border-white/[0.08] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                      <UtensilsCrossed className="w-3.5 h-3.5 text-amber-300" />
                      <span>خيار الوجبات</span>
                    </div>
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-950/60 border border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, hasMeals: false }))}
                        className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-all ${
                          !draft.hasMeals
                            ? 'bg-white/[0.12] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        لا توجد
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, hasMeals: true }))}
                        className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-all ${
                          draft.hasMeals
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        متاحة
                      </button>
                    </div>
                  </div>
                  {draft.hasMeals && (
                    <input
                      type="text"
                      value={draft.mealsNote}
                      onChange={(e) => setDraft((prev) => ({ ...prev, mealsNote: e.target.value }))}
                      placeholder="وصف أو سعر الوجبات (اختياري) — مثال: فطور وعشاء +150 ريال"
                      className="saas-input w-full h-9 px-3 rounded-xl text-xs"
                    />
                  )}
                </div>

                {/* Second City option */}
                <div className="sm:col-span-2 rounded-xl bg-white/[0.025] border border-white/[0.08] p-3 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                    <MapPin className="w-3.5 h-3.5 text-sky-300" />
                    <span>مدينة ثانية بعد الأولى (اختياري)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={draft.secondCity}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, secondCity: e.target.value }))
                      }
                      placeholder="مثال: الطائف (اتركه فارغاً إن لم توجد)"
                      className="saas-input w-full h-9 px-3 rounded-xl text-xs"
                    />
                    <input
                      type="text"
                      disabled={!draft.secondCity.trim()}
                      value={draft.secondCityNote}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, secondCityNote: e.target.value }))
                      }
                      placeholder="تفاصيل أو سعر إضافي (اختياري)"
                      className="saas-input w-full h-9 px-3 rounded-xl text-xs disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={!draft.title.trim() || uploadingImage}
                className="px-5 h-9 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-xs font-bold hover:from-teal-300 hover:to-cyan-300 disabled:opacity-50 cursor-pointer"
              >
                {draft.id ? 'حفظ التعديلات' : 'إضافة الرحلة'}
              </button>
            </div>
          </form>
        )}

        {/* Trips Cards Grid */}
        {trips.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            اضغط «إضافة رحلة جديدة» لإنشاء رحلة بصورة وتفاصيلها وإرسال رابطها للزوار.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {trips.map((trip) => {
              const directUrl = buildShortRegistrationUrl(trip.id);
              const hasImg = Boolean(trip.imageUrl && isSafeImageUrl(trip.imageUrl));
              const isUnlimited = trip.capacityMode === 'unlimited';
              const tripMax =
                typeof trip.maxPassengers === 'number' ? trip.maxPassengers : trip.busCapacity;
              const remainingSeats = Math.max(0, tripMax - trip.takenSeats.length);

              return (
                <article
                  key={trip.id}
                  className="rounded-2xl border border-white/[0.08] bg-white/[0.02] overflow-hidden flex flex-col"
                >
                  {/* Cover Photo */}
                  <div className="aspect-[16/8] w-full bg-gradient-to-br from-slate-900 via-[#0a1a2a] to-slate-900 relative overflow-hidden">
                    {hasImg ? (
                      <img
                        src={trip.imageUrl}
                        alt={trip.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-600">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent" />

                    <button
                      type="button"
                      onClick={() => handleToggleOpen(trip.id)}
                      className={`absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer backdrop-blur-md ${
                        trip.isOpen
                          ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35'
                          : 'bg-slate-900/80 text-slate-300 border border-white/[0.15]'
                      }`}
                    >
                      {trip.isOpen ? 'مفتوح للتسجيل' : 'مغلق'}
                    </button>

                    {trip.price && (
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-md border border-white/[0.12] text-[11px] font-bold text-teal-200">
                        {trip.price}
                      </span>
                    )}

                    <div className="absolute bottom-2.5 right-3 left-3 flex items-end justify-between gap-2">
                      <h3 className="font-display text-base font-extrabold text-white drop-shadow truncate">
                        {trip.title}
                      </h3>
                      <span
                        className={`text-[10px] font-bold tabular-nums shrink-0 ${
                          isUnlimited ? 'text-sky-300' : 'text-slate-200/90 font-mono'
                        }`}
                      >
                        {isUnlimited ? 'عدد مفتوح' : `متاح ${remainingSeats}/${tripMax}`}
                      </span>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-slate-400 truncate">
                        {[
                          trip.destination,
                          trip.secondCity ? `← ${trip.secondCity}` : '',
                          trip.date,
                          trip.hotelName ? `فندق ${trip.hotelName}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'جاهزة للتسجيل'}
                      </div>
                      {trip.description && (
                        <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                          {trip.description}
                        </p>
                      )}
                      {(trip.hasMeals || trip.secondCity) && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] pt-0.5">
                          {trip.hasMeals && (
                            <span className="inline-flex items-center gap-1 text-amber-300/90">
                              <UtensilsCrossed className="w-3 h-3" />
                              {trip.mealsNote ? `وجبات (${trip.mealsNote})` : 'خيار وجبات'}
                            </span>
                          )}
                          {trip.secondCity && (
                            <span className="inline-flex items-center gap-1 text-sky-300/90">
                              <MapPin className="w-3 h-3" />
                              اختياري: {trip.secondCity}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => void copyLink(directUrl, trip.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] text-[11px] font-semibold text-slate-200 hover:bg-white/[0.12] cursor-pointer"
                      >
                        {copiedKey === trip.id ? (
                          <Check className="w-3 h-3 text-teal-300" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>نسخ الرابط</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEditTrip(trip)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.04] text-[11px] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>تعديل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSyncSeats(trip.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.04] text-[11px] text-slate-300 hover:text-white cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>المقاعد ({trip.takenSeats.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteTrip(trip.id)}
                        aria-label={`حذف ${trip.title}`}
                        className="mr-auto p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Paste Visitor Registration Message */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ClipboardPaste className="w-4 h-4 text-teal-300" />
          <h2 className="font-display text-sm font-bold text-white">
            استيراد تسجيل زائر (من واتساب)
          </h2>
        </div>
        <textarea
          rows={3}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder="الصق هنا الرسالة التي أرسلها الزائر من صفحة التسجيل..."
          className="saas-input w-full p-3 rounded-xl text-xs leading-relaxed"
        />
        <button
          type="button"
          disabled={!importText.trim()}
          onClick={handleImportFromWhatsApp}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-400 text-slate-950 text-xs font-bold hover:bg-teal-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>إضافة للكشف مباشرة</span>
        </button>
      </section>

      {/* Registrations saved on this device */}
      {registrations.length > 0 && (
        <section className="glass-panel rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-white/[0.07] flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-white">
              التسجيلات المحفوظة على هذا الجهاز
            </h2>
            <span className="text-xs font-mono text-teal-300">{registrations.length}</span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {registrations.map((reg) => (
              <div key={reg.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{reg.primaryName}</span>
                    {reg.status === 'accepted' && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                        تمت الإضافة
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">
                    {reg.peopleCount} أشخاص · {reg.roomsCount} غرف · {reg.busSeatsCount} مقاعد ·{' '}
                    <span className="text-teal-300">
                      {reg.seatMode === 'random'
                        ? 'عشوائي'
                        : `مقاعد ${reg.selectedSeats.join('، ')}`}
                    </span>
                    {typeof reg.includeMeals === 'boolean' && (
                      <span> · {reg.includeMeals ? 'مع وجبات' : 'بدون وجبات'}</span>
                    )}
                    {typeof reg.includeSecondCity === 'boolean' && (
                      <span>
                        {' '}
                        · {reg.includeSecondCity ? 'مع المدينة الثانية' : 'بدون المدينة الثانية'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {reg.status !== 'accepted' && (
                    <button
                      type="button"
                      onClick={() => handleAcceptLocalReg(reg)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-400 text-slate-950 text-xs font-bold hover:bg-teal-300 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>إضافة للكشف</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteReg(reg.id)}
                    aria-label="حذف"
                    className="p-1.5 rounded-xl text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
