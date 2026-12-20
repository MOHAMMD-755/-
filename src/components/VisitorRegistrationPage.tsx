import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  Bus as BusIcon,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  DoorOpen,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Send,
  Shuffle,
  Trash2,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  Gender,
  RegistrationRecord,
  SeatSelectionMode,
  TravelerDraft,
  TripRecord,
} from '../types';
import {
  BUS_49_BACK_BENCH,
  BUS_49_ROWS,
  BUS_49_TOTAL_SEATS,
  computeBusGenderZones,
  getSeatGenderZone,
} from '../utils/busLayout';
import { cleanIdInput, cleanPhoneInput, generateId } from '../utils/digits';
import {
  buildWhatsAppUrl,
  clearVisitorProfile,
  decodeSharedPayload,
  fetchPublicTripsFromServer,
  formatRegistrationMessage,
  isSafeImageUrl,
  loadLocalRegistrations,
  loadLocalTrips,
  loadOrganizerPhone,
  loadVisitorProfile,
  saveLocalRegistrations,
  saveVisitorProfile,
} from '../utils/registrationStorage';

interface VisitorRegistrationPageProps {
  initialTripId?: string | null;
  sharedData?: string | null;
  isPreview?: boolean;
  onExitPreview?: () => void;
  onOpenAdmin?: () => void;
}

function getTripCapacityInfo(trip: TripRecord) {
  const isUnlimited = trip.capacityMode === 'unlimited';
  const maxPassengers =
    typeof trip.maxPassengers === 'number' && trip.maxPassengers > 0
      ? trip.maxPassengers
      : trip.busCapacity;
  const remaining = isUnlimited ? Infinity : Math.max(0, maxPassengers - trip.takenSeats.length);
  const isFull = !isUnlimited && remaining === 0;
  return { isUnlimited, maxPassengers, remaining, isFull };
}

function Stepper({
  label,
  icon: Icon,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  icon: typeof Users;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
        <Icon className="w-4 h-4 text-teal-300 shrink-0" />
        <span>{label}</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`تقليل ${label}`}
          className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.1] text-white flex items-center justify-center hover:bg-white/[0.12] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="font-mono text-xl font-bold text-white tabular-nums">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`زيادة ${label}`}
          className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.1] text-white flex items-center justify-center hover:bg-white/[0.12] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function VisitorRegistrationPage({
  initialTripId = null,
  sharedData = null,
  isPreview = false,
  onExitPreview,
  onOpenAdmin,
}: VisitorRegistrationPageProps) {
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [organizerPhone, setOrganizerPhone] = useState('');
  const [savedRegs, setSavedRegs] = useState<RegistrationRecord[]>([]);

  const [step, setStep] = useState<'trip' | 'details'>('trip');
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [peopleCount, setPeopleCount] = useState<number>(1);
  const [roomsCount, setRoomsCount] = useState<number>(1);
  const [busSeatsCount, setBusSeatsCount] = useState<number>(1);
  const [seatsTouched, setSeatsTouched] = useState(false);

  const [travelers, setTravelers] = useState<TravelerDraft[]>([
    { name: '', nationalId: '', phone: '', gender: 'male' },
  ]);
  const [seatMode, setSeatMode] = useState<SeatSelectionMode>('random');
  const [selectedMaleSeats, setSelectedMaleSeats] = useState<number[]>([]);
  const [selectedFemaleSeats, setSelectedFemaleSeats] = useState<number[]>([]);
  const [activeSeatZone, setActiveSeatZone] = useState<'male' | 'female'>('male');
  const [includeMeals, setIncludeMeals] = useState(false);
  const [includeSecondCity, setIncludeSecondCity] = useState(false);
  const [notes, setNotes] = useState('');
  const [profileRestored, setProfileRestored] = useState(false);

  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    record: RegistrationRecord;
    tripTitle: string;
    secondCityName?: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;

    const loadTrips = async () => {
      let availableTrips: TripRecord[] = [];
      let orgPhone = '';

      // 1. Live server catalog (supports multiple trips + uploaded cover photos)
      const serverData = await fetchPublicTripsFromServer();
      if (!active) return;

      if (serverData && serverData.trips.length > 0) {
        availableTrips = serverData.trips;
        orgPhone = serverData.organizerPhone;
      } else if (sharedData) {
        // 2. Legacy fallback payload embedded in ?d= link
        const decoded = decodeSharedPayload(sharedData);
        if (decoded && decoded.trips.length > 0) {
          availableTrips = decoded.trips.map((t) => ({
            ...t,
            ownerUid: 'local',
          }));
          orgPhone = decoded.organizerPhone;
        }
      } else {
        // 3. Local preview / offline fallback
        availableTrips = loadLocalTrips().filter((t) => t.isOpen);
        orgPhone = loadOrganizerPhone();
      }

      setTrips(availableTrips);
      setOrganizerPhone(orgPhone);
      if (initialTripId && availableTrips.some((t) => t.id === initialTripId)) {
        setSelectedTripId(initialTripId);
      } else if (availableTrips.length > 0) {
        const firstAvailable = availableTrips.find((t) => !getTripCapacityInfo(t).isFull);
        setSelectedTripId((firstAvailable ?? availableTrips[0]).id);
      }
    };

    void loadTrips();

    const saved = loadVisitorProfile();
    if (saved) {
      setPeopleCount(saved.peopleCount);
      setRoomsCount(saved.roomsCount);
      setBusSeatsCount(saved.busSeatsCount);
      setTravelers(saved.travelers);
      setNotes(saved.notes);
      setProfileRestored(true);
    }

    setSavedRegs(loadLocalRegistrations());
    return () => {
      active = false;
    };
  }, [initialTripId, sharedData, isPreview]);

  // Auto-save visitor info on their device every time it changes
  useEffect(() => {
    const hasAnyInput =
      travelers.some((t) => t.name.trim() || t.nationalId.trim() || t.phone.trim()) ||
      notes.trim().length > 0;
    if (!hasAnyInput) return;
    saveVisitorProfile({
      peopleCount,
      roomsCount,
      busSeatsCount,
      travelers,
      notes,
    });
  }, [peopleCount, roomsCount, busSeatsCount, travelers, notes]);

  const selectedTrip = trips.find((t) => t.id === selectedTripId) ?? null;
  const selectedTripCap = selectedTrip ? getTripCapacityInfo(selectedTrip) : null;
  const takenSet = new Set(selectedTrip?.takenSeats ?? []);
  const busCapacity = Math.max(BUS_49_TOTAL_SEATS, selectedTrip?.busCapacity || BUS_49_TOTAL_SEATS);

  const visitorMales = travelers.filter((t) => t.gender !== 'female').length;
  const visitorFemales = travelers.filter((t) => t.gender === 'female').length;

  // Dynamic midpoint divider based on BOTH already-registered passengers and this visitor's group
  const existingMales = selectedTrip?.maleCount ?? 0;
  const existingFemales = selectedTrip?.femaleCount ?? 0;
  const zones = computeBusGenderZones(
    busCapacity,
    existingMales + visitorMales,
    existingFemales + visitorFemales
  );

  // Target seat counts per gender scaled proportionally if busSeatsCount differs from peopleCount
  const neededMaleSeats =
    busSeatsCount === travelers.length
      ? visitorMales
      : visitorFemales === 0
        ? busSeatsCount
        : visitorMales === 0
          ? 0
          : Math.min(
              busSeatsCount,
              Math.max(1, Math.round((visitorMales / Math.max(1, travelers.length)) * busSeatsCount))
            );
  const neededFemaleSeats = Math.max(0, busSeatsCount - neededMaleSeats);

  // Keep activeSeatZone valid automatically
  const effectiveSeatZone: 'male' | 'female' =
    neededMaleSeats > 0 && neededFemaleSeats === 0
      ? 'male'
      : neededFemaleSeats > 0 && neededMaleSeats === 0
        ? 'female'
        : activeSeatZone;

  const totalSelectedSeats = selectedMaleSeats.length + selectedFemaleSeats.length;

  // Automatically drop any seats that no longer fit their allowed zone or count
  useEffect(() => {
    setSelectedMaleSeats((prev) => {
      const next = prev.filter((s) => s <= zones.dividerSeat && !takenSet.has(s)).slice(0, neededMaleSeats);
      return next.length === prev.length && next.every((v, i) => v === prev[i]) ? prev : next;
    });
    setSelectedFemaleSeats((prev) => {
      const next = prev.filter((s) => s > zones.dividerSeat && !takenSet.has(s)).slice(0, neededFemaleSeats);
      return next.length === prev.length && next.every((v, i) => v === prev[i]) ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zones.dividerSeat, neededMaleSeats, neededFemaleSeats, selectedTripId]);

  const handlePeopleCountChange = (next: number) => {
    setPeopleCount(next);
    if (!seatsTouched) {
      setBusSeatsCount(next);
    }
    setTravelers((prev) => {
      if (next > prev.length) {
        return [
          ...prev,
          ...Array.from({ length: next - prev.length }, () => ({
            name: '',
            nationalId: '',
            phone: '',
            gender: 'male' as Gender,
          })),
        ];
      }
      return prev.slice(0, next);
    });
  };

  const handleSeatsCountChange = (next: number) => {
    setSeatsTouched(true);
    setBusSeatsCount(next);
  };

  const handleTravelerChange = (idx: number, field: keyof TravelerDraft, value: string) => {
    setTravelers((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
    if (formError) setFormError('');
  };

  const handleTravelerGenderChange = (idx: number, gender: 'male' | 'female') => {
    setTravelers((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, gender } : item))
    );
    setActiveSeatZone(gender);
    if (formError) setFormError('');
  };

  const handleToggleSeat = (seatNum: number) => {
    if (takenSet.has(seatNum)) return;
    const zone = getSeatGenderZone(seatNum, zones.dividerSeat);

    if (zone !== effectiveSeatZone) {
      setFormError(
        zone === 'male'
          ? `المقعد ${seatNum} في قسم الرجال (الأمام). لا يمكن للنساء الحجز في الأمام.`
          : `المقعد ${seatNum} في قسم النساء (الخلف). لا يمكن للرجال الحجز في الخلف.`
      );
      return;
    }

    if (zone === 'male') {
      setSelectedMaleSeats((prev) => {
        if (prev.includes(seatNum)) return prev.filter((s) => s !== seatNum);
        if (prev.length >= neededMaleSeats) return prev;
        return [...prev, seatNum].sort((a, b) => a - b);
      });
    } else {
      setSelectedFemaleSeats((prev) => {
        if (prev.includes(seatNum)) return prev.filter((s) => s !== seatNum);
        if (prev.length >= neededFemaleSeats) return prev;
        return [...prev, seatNum].sort((a, b) => a - b);
      });
    }
    if (formError) setFormError('');
  };

  const handleClearMyInfo = () => {
    clearVisitorProfile();
    setPeopleCount(1);
    setRoomsCount(1);
    setBusSeatsCount(1);
    setSeatsTouched(false);
    setTravelers([{ name: '', nationalId: '', phone: '', gender: 'male' }]);
    setSeatMode('random');
    setSelectedMaleSeats([]);
    setSelectedFemaleSeats([]);
    setActiveSeatZone('male');
    setNotes('');
    setProfileRestored(false);
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleContinueToDetails = () => {
    if (!selectedTrip) {
      setFormError('اختر الرحلة أولاً.');
      return;
    }
    const tripCap = getTripCapacityInfo(selectedTrip);
    if (tripCap.isFull) {
      setFormError('اكتمل العدد في هذه الرحلة. اختر رحلة أخرى.');
      return;
    }
    setFormError('');
    setStep('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToTrips = () => {
    setFormError('');
    setStep('trip');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'trip') {
      handleContinueToDetails();
      return;
    }
    if (!selectedTrip) {
      setFormError('اختر الرحلة أولاً.');
      return;
    }
    const tripCap = getTripCapacityInfo(selectedTrip);
    if (tripCap.isFull) {
      setFormError('اكتمل العدد في هذه الرحلة.');
      return;
    }
    if (!tripCap.isUnlimited && peopleCount > tripCap.remaining) {
      setFormError(
        `المتبقي في هذه الرحلة ${tripCap.remaining} فقط. قلّل عدد الأشخاص أو اختر رحلة أخرى.`
      );
      return;
    }
    for (let i = 0; i < travelers.length; i += 1) {
      if (!travelers[i].name.trim()) {
        setFormError(`اكتب اسم المسافر رقم ${i + 1}.`);
        return;
      }
    }
    if (seatMode === 'selected') {
      if (selectedMaleSeats.length !== neededMaleSeats) {
        setFormError(
          `اختر ${neededMaleSeats} مقعد للرجال من القسم الأمامي (1–${zones.dividerSeat}).`
        );
        return;
      }
      if (selectedFemaleSeats.length !== neededFemaleSeats) {
        setFormError(
          `اختر ${neededFemaleSeats} مقعد للنساء من القسم الخلفي (${zones.womenStartSeat}–${busCapacity}).`
        );
        return;
      }
      if (selectedMaleSeats.some((s) => s > zones.dividerSeat)) {
        setFormError('لا يمكن للرجال اختيار مقاعد في قسم النساء بالخلف.');
        return;
      }
      if (selectedFemaleSeats.some((s) => s <= zones.dividerSeat)) {
        setFormError('لا يمكن للنساء اختيار مقاعد في قسم الرجال بالأمام.');
        return;
      }
    }

    const cleanTravelers: TravelerDraft[] = travelers.map((t, idx) => ({
      name: t.name.trim(),
      nationalId: cleanIdInput(t.nationalId),
      phone: idx === 0 ? cleanPhoneInput(t.phone) : '',
      gender: t.gender === 'female' ? 'female' : 'male',
    }));

    const combinedSelectedSeats =
      seatMode === 'selected'
        ? [...selectedMaleSeats, ...selectedFemaleSeats].sort((a, b) => a - b)
        : [];

    const secondCityName = selectedTrip.secondCity?.trim() || undefined;

    const record: RegistrationRecord = {
      id: generateId('reg'),
      tripId: selectedTrip.id,
      primaryName: cleanTravelers[0].name,
      primaryNationalId: cleanTravelers[0].nationalId,
      contactPhone: cleanTravelers[0].phone,
      peopleCount,
      roomsCount,
      busSeatsCount,
      seatMode,
      selectedSeats: combinedSelectedSeats,
      travelers: cleanTravelers,
      ...(selectedTrip.hasMeals ? { includeMeals } : {}),
      ...(secondCityName ? { includeSecondCity } : {}),
      notes: notes.trim(),
      status: 'pending',
      createdAt: Date.now(),
    };

    const nextRegs = [record, ...savedRegs];
    setSavedRegs(nextRegs);
    saveLocalRegistrations(nextRegs);

    const message = formatRegistrationMessage(record, selectedTrip.title, secondCityName);
    setSubmitted({ record, tripTitle: selectedTrip.title, secondCityName, message });
    setFormError('');
  };

  const handleDeleteSavedReg = (id: string) => {
    const next = savedRegs.filter((r) => r.id !== id);
    setSavedRegs(next);
    saveLocalRegistrations(next);
  };

  const renderSeatButton = (seatNum: number, isBackBench = false) => {
    const isTaken = takenSet.has(seatNum);
    const zone = getSeatGenderZone(seatNum, zones.dividerSeat);
    const isFemaleZone = zone === 'female';
    const isSelectedMale = selectedMaleSeats.includes(seatNum);
    const isSelectedFemale = selectedFemaleSeats.includes(seatNum);
    const isSelected = isSelectedMale || isSelectedFemale;
    const isWrongZone = zone !== effectiveSeatZone;
    const zoneLimitReached =
      !isSelected &&
      (zone === 'male'
        ? selectedMaleSeats.length >= neededMaleSeats
        : selectedFemaleSeats.length >= neededFemaleSeats);
    const disabled = isTaken || isWrongZone || zoneLimitReached;

    return (
      <button
        key={seatNum}
        type="button"
        disabled={disabled}
        onClick={() => handleToggleSeat(seatNum)}
        aria-label={`مقعد ${seatNum} ${isFemaleZone ? 'قسم النساء' : 'قسم الرجال'}`}
        title={
          isTaken
            ? 'محجوز'
            : isWrongZone
              ? isFemaleZone
                ? 'مخصص للنساء فقط (الخلف)'
                : 'مخصص للرجال فقط (الأمام)'
              : `مقعد ${seatNum}`
        }
        className={`rounded-xl border font-mono text-xs font-bold tabular-nums flex items-center justify-center transition-all ${
          isBackBench ? 'h-11' : 'h-10'
        } ${
          isTaken
            ? 'bg-slate-900/50 border-white/[0.05] text-slate-600 cursor-not-allowed line-through'
            : isSelectedMale
              ? 'bg-sky-400 border-sky-300 text-slate-950 shadow-[0_0_16px_-4px_rgba(56,189,248,0.75)] cursor-pointer'
              : isSelectedFemale
                ? 'bg-rose-400 border-rose-300 text-slate-950 shadow-[0_0_16px_-4px_rgba(251,113,133,0.75)] cursor-pointer'
                : isWrongZone
                  ? isFemaleZone
                    ? 'bg-rose-950/15 border-rose-400/15 text-rose-400/30 cursor-not-allowed'
                    : 'bg-sky-950/15 border-sky-400/15 text-sky-400/30 cursor-not-allowed'
                  : zoneLimitReached
                    ? 'bg-slate-900/40 border-white/[0.06] text-slate-500 cursor-not-allowed'
                    : isFemaleZone
                      ? 'bg-rose-950/35 border-rose-400/35 text-rose-100 hover:border-rose-300 hover:bg-rose-500/25 cursor-pointer'
                      : 'bg-sky-950/35 border-sky-400/35 text-sky-100 hover:border-sky-300 hover:bg-sky-500/25 cursor-pointer'
        }`}
      >
        {seatNum}
      </button>
    );
  };

  const getRowMaxSeat = (rowIdx: number): number => {
    const row = BUS_49_ROWS[rowIdx];
    const nums = Array.isArray(row.right) ? [...row.left, ...row.right] : [...row.left];
    return Math.max(...nums);
  };

  const dividerRowIndex = BUS_49_ROWS.findIndex((_, idx) => getRowMaxSeat(idx) > zones.dividerSeat);
  const showDividerBeforeBackBench =
    dividerRowIndex === -1 && zones.dividerSeat < busCapacity && zones.dividerSeat >= 44;

  const renderBusDivider = () => {
    if (zones.dividerSeat <= 0 || zones.dividerSeat >= busCapacity) return null;
    return (
      <div dir="rtl" className="my-2 flex items-center gap-1.5 px-0.5">
        <div className="flex-1 h-[1.5px] bg-gradient-to-l from-rose-400/70 to-sky-400/70" />
        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-rose-500/15 border border-rose-400/35 text-rose-200 whitespace-nowrap">
          فاصل · رجال 1–{zones.dividerSeat} | نساء {zones.womenStartSeat}–{busCapacity}
        </span>
        <div className="flex-1 h-[1.5px] bg-gradient-to-r from-rose-400/70 to-sky-400/70" />
      </div>
    );
  };

  return (
    <div dir="rtl" className="min-h-screen ambient-canvas text-slate-100 relative">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 subtle-grid z-0" />

      <div className="relative z-10 max-w-2xl mx-auto px-4 py-6 sm:py-10 space-y-5">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 p-[1px] shrink-0">
              <div className="w-full h-full rounded-[11px] bg-[#08101c] flex items-center justify-center">
                <BusIcon className="w-5 h-5 text-teal-300" />
              </div>
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
                تسجيل رحلة
              </h1>
              <p className="text-xs text-slate-400">
                تُحفظ بياناتك تلقائياً على جهازك في كل مرة تدخل
              </p>
            </div>
          </div>

          {isPreview && onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>رجوع</span>
            </button>
          )}
        </header>

        {trips.length === 0 ? (
          <div className="glass-panel rounded-2xl p-12 text-center space-y-2">
            <h2 className="font-display text-lg font-bold text-white">
              لا توجد رحلات متاحة حالياً
            </h2>
            <p className="text-xs text-slate-400">
              تواصل مع المنظم لإرسال رابط الرحلة الصحيح.
            </p>
          </div>
        ) : submitted ? (
          <section className="glass-panel rounded-2xl p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-teal-400/15 border border-teal-400/30 text-teal-300 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                تم حفظ تسجيلك على جهازك
              </h2>
              <p className="mt-1.5 text-sm text-slate-300">
                أرسل بياناتك الآن للمنظم عبر واتساب أو انسخها لإضافتها للكشف.
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 text-right space-y-2 text-sm max-w-sm mx-auto">
              <div className="flex justify-between">
                <span className="text-slate-400">الرحلة</span>
                <span className="font-semibold text-white">{submitted.tripTitle}</span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-400">الأشخاص / الغرف / المقاعد</span>
                <span className="font-mono text-white">
                  {submitted.record.peopleCount} / {submitted.record.roomsCount} /{' '}
                  {submitted.record.busSeatsCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">المقاعد</span>
                <span className="font-semibold text-white">
                  {submitted.record.seatMode === 'random'
                    ? 'توزيع عشوائي'
                    : submitted.record.selectedSeats.join('، ')}
                </span>
              </div>
              {typeof submitted.record.includeMeals === 'boolean' && (
                <div className="flex justify-between">
                  <span className="text-slate-400">الوجبات</span>
                  <span className="font-semibold text-white">
                    {submitted.record.includeMeals ? 'مع وجبات' : 'بدون وجبات'}
                  </span>
                </div>
              )}
              {typeof submitted.record.includeSecondCity === 'boolean' && (
                <div className="flex justify-between">
                  <span className="text-slate-400">
                    {submitted.secondCityName || 'المدينة الثانية'}
                  </span>
                  <span className="font-semibold text-white">
                    {submitted.record.includeSecondCity ? 'مع' : 'بدون'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <a
                href={buildWhatsAppUrl(organizerPhone, submitted.message)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-l from-emerald-400 to-teal-400 text-slate-950 text-sm font-bold hover:from-emerald-300 hover:to-teal-300"
              >
                <MessageCircle className="w-4 h-4" />
                <span>إرسال عبر واتساب</span>
              </a>

              <button
                type="button"
                onClick={() => void handleCopy(submitted.message, 'submitted')}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-white/[0.06] border border-white/[0.1] text-sm font-semibold text-slate-200 hover:bg-white/[0.12] cursor-pointer"
              >
                {copiedId === 'submitted' ? (
                  <Check className="w-4 h-4 text-teal-300" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>نسخ البيانات</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSubmitted(null)}
              className="text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              تعديل البيانات أو تسجيل طلب جديد
            </button>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step indicator */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleBackToTrips}
                className={`rounded-xl border px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                  step === 'trip'
                    ? 'bg-teal-400/15 border-teal-400/60 text-teal-200'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-mono flex items-center justify-center shrink-0 ${
                    step === 'trip'
                      ? 'bg-teal-400 text-slate-950 font-extrabold'
                      : 'bg-teal-400/20 text-teal-300'
                  }`}
                >
                  {step === 'details' ? <Check className="w-3 h-3 stroke-[3]" /> : '1'}
                </span>
                <span>اختيار الرحلة</span>
              </button>
              <button
                type="button"
                disabled={!selectedTrip || Boolean(selectedTripCap?.isFull)}
                onClick={handleContinueToDetails}
                className={`rounded-xl border px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-bold transition-all ${
                  step === 'details'
                    ? 'bg-teal-400/15 border-teal-400/60 text-teal-200 cursor-default'
                    : 'bg-white/[0.02] border-white/[0.07] text-slate-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer hover:text-slate-300'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-mono flex items-center justify-center shrink-0 ${
                    step === 'details'
                      ? 'bg-teal-400 text-slate-950 font-extrabold'
                      : 'bg-white/[0.08] text-slate-400'
                  }`}
                >
                  2
                </span>
                <span>البيانات والمقاعد</span>
              </button>
            </div>

            {step === 'trip' ? (
              <>
                {/* Step 1: Trip Selection */}
                <section className="glass-panel rounded-2xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-white">اختر الرحلة</h2>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        حدد الرحلة المناسبة لك ثم اضغط متابعة لإدخال بياناتك
                      </p>
                    </div>
                    {trips.length > 1 && (
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {trips.length} رحلات متاحة
                      </span>
                    )}
                  </div>
              <div className="grid grid-cols-1 gap-3">
                {trips.map((trip) => {
                  const active = trip.id === selectedTripId;
                  const hasImage = Boolean(trip.imageUrl && isSafeImageUrl(trip.imageUrl));
                  const cap = getTripCapacityInfo(trip);
                  return (
                    <button
                      key={trip.id}
                      type="button"
                      disabled={cap.isFull}
                      onClick={() => {
                        setSelectedTripId(trip.id);
                        setSelectedMaleSeats([]);
                        setSelectedFemaleSeats([]);
                        setIncludeMeals(false);
                        setIncludeSecondCity(false);
                        if (formError) setFormError('');
                      }}
                      className={`w-full rounded-2xl border overflow-hidden text-right transition-all ${
                        cap.isFull
                          ? 'bg-slate-900/40 border-white/[0.06] text-slate-500 opacity-65 cursor-not-allowed'
                          : active
                            ? 'bg-teal-500/12 border-teal-400/70 ring-1 ring-teal-400/40 text-white cursor-pointer'
                            : 'bg-white/[0.02] border-white/[0.08] text-slate-300 hover:bg-white/[0.05] hover:border-white/[0.16] cursor-pointer'
                      }`}
                    >
                      {hasImage && (
                        <div className="relative aspect-[16/7] w-full overflow-hidden bg-slate-900">
                          <img
                            src={trip.imageUrl}
                            alt={trip.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#08101c]/90 via-[#08101c]/15 to-transparent" />
                          {trip.price && (
                            <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur-md border border-teal-400/30 text-[11px] font-bold text-teal-200">
                              {trip.price}
                            </span>
                          )}
                          <span
                            className={`absolute top-2.5 right-2.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                              active
                                ? 'border-teal-300 bg-teal-400 text-slate-950'
                                : 'border-white/50 bg-slate-950/40'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </div>
                      )}

                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-display text-base font-extrabold text-white">
                              {trip.title}
                            </div>
                            {!hasImage && trip.price && (
                              <span className="inline-block mt-1 text-xs font-bold text-teal-300">
                                {trip.price}
                              </span>
                            )}
                          </div>
                          {!hasImage && (
                            <span
                              className={`w-5 h-5 mt-0.5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                                active
                                  ? 'border-teal-300 bg-teal-400 text-slate-950'
                                  : 'border-slate-500'
                              }`}
                            >
                              {active && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                          )}
                        </div>

                        {trip.description && (
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {trip.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-0.5">
                          {trip.destination && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-teal-400/80" />
                              {trip.destination}
                            </span>
                          )}
                          {trip.date && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Calendar className="w-3.5 h-3.5 text-teal-400/80" />
                              {trip.date}
                            </span>
                          )}
                          {trip.hotelName && (
                            <span className="inline-flex items-center gap-1">
                              <BedDouble className="w-3.5 h-3.5 text-sky-400/80" />
                              فندق {trip.hotelName}
                            </span>
                          )}
                          {trip.secondCity?.trim() && (
                            <span className="inline-flex items-center gap-1 text-sky-300/95">
                              <MapPin className="w-3.5 h-3.5" />
                              اختياري: {trip.secondCity.trim()}
                            </span>
                          )}
                          {trip.hasMeals && (
                            <span className="inline-flex items-center gap-1 text-amber-300/95">
                              <UtensilsCrossed className="w-3.5 h-3.5" />
                              خيار وجبات
                            </span>
                          )}
                          {cap.isUnlimited ? (
                            <span className="inline-flex items-center gap-1 font-medium text-sky-300/95">
                              <Users className="w-3.5 h-3.5" />
                              عدد مفتوح
                            </span>
                          ) : cap.isFull ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                              <Users className="w-3.5 h-3.5" />
                              اكتمل العدد
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-mono text-teal-300/90 tabular-nums">
                              <Users className="w-3.5 h-3.5" />
                              متاح {cap.remaining} من {cap.maxPassengers}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

                {formError && (
                  <div className="rounded-xl bg-rose-500/12 border border-rose-400/30 px-4 py-3 text-xs font-semibold text-rose-200">
                    {formError}
                  </div>
                )}

                <div className="space-y-2.5">
                  {selectedTrip && !selectedTripCap?.isFull && (
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-400 shrink-0">الرحلة المختارة:</span>
                      <span className="font-bold text-teal-200 truncate">{selectedTrip.title}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleContinueToDetails}
                    disabled={!selectedTrip || Boolean(selectedTripCap?.isFull)}
                    className="w-full h-12 rounded-2xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:from-teal-300 hover:to-cyan-300 transition-all cursor-pointer active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <span>
                      {selectedTripCap?.isFull ? 'اكتمل العدد في هذه الرحلة' : 'متابعة لإدخال البيانات'}
                    </span>
                    {!selectedTripCap?.isFull && <ArrowLeft className="w-4 h-4 shrink-0" />}
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Step 2: Selected trip confirmation banner */}
                {selectedTrip && (
                  <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 border-teal-400/30 bg-teal-500/[0.06]">
                    <div className="flex items-center gap-3 min-w-0">
                      {selectedTrip.imageUrl && isSafeImageUrl(selectedTrip.imageUrl) ? (
                        <img
                          src={selectedTrip.imageUrl}
                          alt={selectedTrip.title}
                          className="w-14 h-14 rounded-xl object-cover shrink-0 border border-white/10"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-teal-400/15 border border-teal-400/30 text-teal-300 flex items-center justify-center shrink-0">
                          <BusIcon className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-teal-300">الرحلة المختارة</div>
                        <div className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                          {selectedTrip.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                          {selectedTrip.date && (
                            <span className="font-mono">{selectedTrip.date}</span>
                          )}
                          {selectedTrip.destination && <span>{selectedTrip.destination}</span>}
                          {selectedTripCap && (
                            <span
                              className={
                                selectedTripCap.isUnlimited
                                  ? 'text-sky-300'
                                  : 'text-teal-200 font-mono tabular-nums'
                              }
                            >
                              {selectedTripCap.isUnlimited
                                ? 'عدد مفتوح'
                                : `متاح ${selectedTripCap.remaining} من ${selectedTripCap.maxPassengers}`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleBackToTrips}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.12] text-xs font-semibold text-slate-200 hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>تغيير</span>
                    </button>
                  </div>
                )}

                {profileRestored && (
                  <div className="rounded-xl bg-teal-400/10 border border-teal-400/20 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-teal-200">
                    <span>تم استرجاع بياناتك المحفوظة على هذا الجهاز تلقائياً.</span>
                    <button
                      type="button"
                      onClick={handleClearMyInfo}
                      className="text-teal-300 hover:underline font-semibold shrink-0 cursor-pointer"
                    >
                      مسح
                    </button>
                  </div>
                )}

            {/* 1. Counts */}
            <section className="glass-panel rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-sm font-bold text-white">1. الأعداد المطلوبة</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Stepper
                  label="كم شخص"
                  icon={Users}
                  value={peopleCount}
                  min={1}
                  max={20}
                  onChange={handlePeopleCountChange}
                />
                <Stepper
                  label="كم غرفة"
                  icon={BedDouble}
                  value={roomsCount}
                  min={0}
                  max={10}
                  onChange={setRoomsCount}
                />
                <Stepper
                  label="مقاعد الباص"
                  icon={BusIcon}
                  value={busSeatsCount}
                  min={1}
                  max={20}
                  onChange={handleSeatsCountChange}
                />
              </div>
            </section>

            {/* Optional Add-ons (Meals / Second City) */}
            {(selectedTrip?.hasMeals || selectedTrip?.secondCity?.trim()) && (
              <section className="glass-panel rounded-2xl p-5 space-y-4">
                <h2 className="font-display text-sm font-bold text-white">خيارات إضافية للرحلة</h2>

                {selectedTrip.hasMeals && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                        <UtensilsCrossed className="w-4 h-4 text-amber-300" />
                        <span>الوجبات</span>
                      </span>
                      {selectedTrip.mealsNote && (
                        <span className="text-[11px] text-amber-200/90">
                          {selectedTrip.mealsNote}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIncludeMeals(true)}
                        className={`h-11 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                          includeMeals
                            ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                            : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        مع وجبات
                      </button>
                      <button
                        type="button"
                        onClick={() => setIncludeMeals(false)}
                        className={`h-11 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                          !includeMeals
                            ? 'bg-teal-400/20 border-teal-400/60 text-teal-200'
                            : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        بدون وجبات
                      </button>
                    </div>
                  </div>
                )}

                {selectedTrip.secondCity?.trim() && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                        <MapPin className="w-4 h-4 text-sky-300" />
                        <span>المدينة الثانية: {selectedTrip.secondCity.trim()}</span>
                      </span>
                      {selectedTrip.secondCityNote && (
                        <span className="text-[11px] text-sky-200/90">
                          {selectedTrip.secondCityNote}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIncludeSecondCity(true)}
                        className={`h-11 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                          includeSecondCity
                            ? 'bg-sky-400/20 border-sky-400/60 text-sky-200'
                            : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        مع {selectedTrip.secondCity.trim()}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIncludeSecondCity(false)}
                        className={`h-11 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                          !includeSecondCity
                            ? 'bg-teal-400/20 border-teal-400/60 text-teal-200'
                            : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        بدون {selectedTrip.secondCity.trim()}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 2. Travelers */}
            <section className="glass-panel rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-sm font-bold text-white">
                2. بيانات المسافرين ({peopleCount})
              </h2>
              <div className="space-y-3">
                {travelers.map((t, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white/[0.025] border border-white/[0.07] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-teal-300">
                        {idx === 0
                          ? peopleCount > 1
                            ? 'المسافر 1 (رقم التواصل)'
                            : 'المسافر 1'
                          : `المسافر ${idx + 1}`}
                      </span>
                      <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-950/60 border border-white/[0.08]">
                        <button
                          type="button"
                          onClick={() => handleTravelerGenderChange(idx, 'male')}
                          className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            t.gender !== 'female'
                              ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                              : 'text-slate-400 hover:text-white border border-transparent'
                          }`}
                        >
                          رجل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTravelerGenderChange(idx, 'female')}
                          className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            t.gender === 'female'
                              ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                              : 'text-slate-400 hover:text-white border border-transparent'
                          }`}
                        >
                          امرأة
                        </button>
                      </div>
                    </div>
                    <div
                      className={`grid grid-cols-1 gap-2.5 ${
                        idx === 0 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                      }`}
                    >
                      <input
                        type="text"
                        value={t.name}
                        onChange={(e) => handleTravelerChange(idx, 'name', e.target.value)}
                        placeholder="الاسم الكامل *"
                        className="saas-input h-10 px-3 rounded-xl text-sm"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={t.nationalId}
                        onChange={(e) => handleTravelerChange(idx, 'nationalId', e.target.value)}
                        placeholder="رقم الهوية"
                        className="saas-input h-10 px-3 rounded-xl text-sm font-mono tabular-nums ltr-num text-right"
                      />
                      {idx === 0 && (
                        <input
                          type="tel"
                          inputMode="tel"
                          value={t.phone}
                          onChange={(e) => handleTravelerChange(idx, 'phone', e.target.value)}
                          placeholder="رقم الجوال"
                          className="saas-input h-10 px-3 rounded-xl text-sm font-mono tabular-nums ltr-num text-right"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. Bus Seats */}
            <section className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-white">3. مقاعد الباص</h2>
                {seatMode === 'selected' && (
                  <span className="text-xs font-mono font-semibold text-teal-300 tabular-nums">
                    {totalSelectedSeats} / {busSeatsCount}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSeatMode('random')}
                  className={`h-11 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    seatMode === 'random'
                      ? 'bg-teal-400/20 border-teal-400/60 text-teal-200'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-4 h-4 shrink-0" />
                  <span>عشوائي</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSeatMode('selected')}
                  className={`h-11 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    seatMode === 'selected'
                      ? 'bg-teal-400/20 border-teal-400/60 text-teal-200'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  <BusIcon className="w-4 h-4 shrink-0" />
                  <span>أختار بنفسي</span>
                </button>
              </div>

              {seatMode === 'selected' && (
                <div className="space-y-3">
                  {/* Mixed group switcher when both men and women are in this registration */}
                  {neededMaleSeats > 0 && neededFemaleSeats > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveSeatZone('male')}
                        className={`h-10 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          effectiveSeatZone === 'male'
                            ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                            : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>مقاعد الرجال (الأمام)</span>
                        <span className="font-mono text-[11px]">
                          {selectedMaleSeats.length}/{neededMaleSeats}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSeatZone('female')}
                        className={`h-10 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          effectiveSeatZone === 'female'
                            ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                            : 'bg-white/[0.02] border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>مقاعد النساء (الخلف)</span>
                        <span className="font-mono text-[11px]">
                          {selectedFemaleSeats.length}/{neededFemaleSeats}
                        </span>
                      </button>
                    </div>
                  )}

                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] px-3 py-2 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {effectiveSeatZone === 'male'
                        ? `الرجال في الأمام فقط (مقعد 1 إلى ${zones.dividerSeat})`
                        : `النساء في الخلف فقط (مقعد ${zones.womenStartSeat} إلى ${busCapacity})`}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      الحد الفاصل بعد مقعد {zones.dividerSeat}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-sky-950/60 border border-sky-400/50" />
                      الرجال (الأمام)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-rose-950/60 border border-rose-400/50" />
                      النساء (الخلف)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-slate-900 border border-white/5 opacity-60" />
                      محجوز / غير متاح
                    </span>
                  </div>

                  <div className="overflow-x-auto pb-1">
                    <div
                      dir="ltr"
                      className="min-w-[300px] max-w-[380px] mx-auto rounded-[24px] bg-slate-950/75 border border-white/[0.1] p-3 space-y-1.5"
                    >
                      <div className="mx-auto mb-2 h-1.5 w-1/2 rounded-b-full bg-sky-400/35" />
                      <div className="flex items-center justify-between text-[10px] text-slate-400 px-1 mb-1">
                        <span className="font-semibold text-sky-300">السائق (قسم الرجال)</span>
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <DoorOpen className="w-3 h-3" /> باب 1
                        </span>
                      </div>

                      {BUS_49_ROWS.map((row, rIdx) => (
                        <div key={rIdx}>
                          {rIdx === dividerRowIndex && renderBusDivider()}
                          <div className="grid grid-cols-[2fr_0.55fr_2fr] gap-1.5 items-center">
                            <div className="grid grid-cols-2 gap-1.5">
                              {renderSeatButton(row.left[0])}
                              {renderSeatButton(row.left[1])}
                            </div>
                            <div />
                            {row.right === 'restroom' ? (
                              <div className="h-10 rounded-xl bg-slate-800/40 border border-white/[0.08] flex items-center justify-center gap-1 text-[10px] text-slate-400">
                                <Bath className="w-3.5 h-3.5" />
                                <span dir="rtl">دورة</span>
                              </div>
                            ) : row.right === 'door2' ? (
                              <div className="h-10 rounded-xl border border-dashed border-amber-400/25 flex items-center justify-center gap-1 text-[10px] text-amber-300/70">
                                <DoorOpen className="w-3.5 h-3.5" />
                                <span dir="rtl">باب 2</span>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-1.5">
                                {renderSeatButton(row.right[0])}
                                {renderSeatButton(row.right[1])}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}

                      <div className="pt-2 border-t border-white/[0.07]">
                        {showDividerBeforeBackBench && renderBusDivider()}
                        <div className="grid grid-cols-5 gap-1.5">
                          {BUS_49_BACK_BENCH.map((s) => renderSeatButton(s, true))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="visitor-notes" className="block text-[11px] text-slate-400 mb-1">
                  ملاحظة (اختياري)
                </label>
                <input
                  id="visitor-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="مثال: غرفة قريبة من المصعد"
                  className="saas-input w-full h-10 px-3 rounded-xl text-sm"
                />
              </div>
            </section>

            {formError && (
              <div className="rounded-xl bg-rose-500/12 border border-rose-400/30 px-4 py-3 text-xs font-semibold text-rose-200">
                {formError}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackToTrips}
                className="h-12 px-4 rounded-2xl bg-white/[0.05] border border-white/[0.1] text-slate-200 text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-white/[0.1] transition-all cursor-pointer shrink-0"
              >
                <ArrowRight className="w-4 h-4 shrink-0" />
                <span>الرحلات</span>
              </button>
              <button
                type="submit"
                disabled={Boolean(selectedTripCap?.isFull)}
                className="flex-1 h-12 rounded-2xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:from-teal-300 hover:to-cyan-300 transition-all cursor-pointer active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{selectedTripCap?.isFull ? 'اكتمل العدد في هذه الرحلة' : 'حفظ وإرسال التسجيل'}</span>
              </button>
            </div>
              </>
            )}
          </form>
        )}

        {/* Saved registrations history on this device */}
        {savedRegs.length > 0 && (
          <section className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
              <h2 className="font-display text-xs font-bold text-slate-200">
                تسجيلاتي المحفوظة على هذا الجهاز
              </h2>
              <span className="text-xs font-mono text-teal-300">{savedRegs.length}</span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {savedRegs.map((reg) => {
                const tripObj = trips.find((t) => t.id === reg.tripId);
                const tripName = tripObj?.title ?? 'رحلة مسجلة';
                const secondCity = tripObj?.secondCity?.trim() || undefined;
                const msg = formatRegistrationMessage(reg, tripName, secondCity);
                return (
                  <div
                    key={reg.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{reg.primaryName}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {tripName} · {reg.peopleCount} أشخاص · {reg.roomsCount} غرف ·{' '}
                        {reg.seatMode === 'random'
                          ? 'عشوائي'
                          : `مقاعد ${reg.selectedSeats.join('، ')}`}
                        {typeof reg.includeMeals === 'boolean' && (
                          <span> · {reg.includeMeals ? 'مع وجبات' : 'بدون وجبات'}</span>
                        )}
                        {typeof reg.includeSecondCity === 'boolean' && (
                          <span>
                            {' '}
                            · {reg.includeSecondCity ? 'مع' : 'بدون'}{' '}
                            {secondCity ?? 'المدينة الثانية'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={buildWhatsAppUrl(organizerPhone, msg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                        aria-label="إرسال عبر واتساب"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg, reg.id)}
                        className="p-2 rounded-lg bg-white/[0.05] text-slate-300 hover:text-white cursor-pointer"
                        aria-label="نسخ"
                      >
                        {copiedId === reg.id ? (
                          <Check className="w-3.5 h-3.5 text-teal-300" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedReg(reg.id)}
                        className="p-2 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {onOpenAdmin && !sharedData && !isPreview && (
          <footer className="pt-2 pb-4 flex justify-center">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-300 hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>دخول المنظم</span>
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
