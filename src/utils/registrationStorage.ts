import type {
  RegistrationRecord,
  SeatSelectionMode,
  TravelerDraft,
  TripCapacityMode,
  TripRecord,
} from '../types';
import { cleanIdInput, cleanPhoneInput, generateId } from './digits';

const TRIPS_KEY = 'masar_trips_v1';
const ORGANIZER_PHONE_KEY = 'masar_organizer_phone_v1';
const VISITOR_PROFILE_KEY = 'masar_visitor_profile_v1';
const REGISTRATIONS_KEY = 'masar_visitor_registrations_v1';

export interface VisitorProfile {
  peopleCount: number;
  roomsCount: number;
  busSeatsCount: number;
  travelers: TravelerDraft[];
  notes: string;
}

export interface SharedTripPayload {
  trips: Array<{
    id: string;
    title: string;
    destination: string;
    hotelName: string;
    date: string;
    description?: string;
    price?: string;
    imageUrl?: string;
    capacityMode?: TripCapacityMode;
    maxPassengers?: number;
    hasMeals?: boolean;
    mealsNote?: string;
    secondCity?: string;
    secondCityNote?: string;
    busCapacity: number;
    roomCapacity: number;
    takenSeats: number[];
    maleCount?: number;
    femaleCount?: number;
    isOpen: boolean;
  }>;
  organizerPhone: string;
}

export function isSafeImageUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^\/api\/trip-images\/[a-f0-9]{16,32}\.(jpg|png|webp)$/.test(trimmed)) return true;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function compressImageFileToDataUrl(file: File, maxWidth = 1080): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('اختر ملف صورة صالح (JPG أو PNG أو WebP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
      el.src = objectUrl;
    });
    const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر معالجة الصورة.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadTripImageToServer(
  adminToken: string,
  dataUrl: string
): Promise<string> {
  const res = await fetch('/api/trips/image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ dataUrl }),
  });
  const data = (await res.json()) as { imageUrl?: string; error?: string };
  if (!res.ok || !data.imageUrl) {
    throw new Error(data.error || 'تعذر رفع الصورة.');
  }
  return data.imageUrl;
}

export async function fetchPublicTripsFromServer(): Promise<{
  trips: TripRecord[];
  organizerPhone: string;
} | null> {
  try {
    const res = await fetch('/api/trips');
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SharedTripPayload>;
    if (!Array.isArray(data.trips)) return null;
    return {
      trips: data.trips.map((t) => ({
        ...t,
        description: t.description ?? '',
        price: t.price ?? '',
        imageUrl: t.imageUrl ?? '',
        capacityMode: t.capacityMode === 'unlimited' ? 'unlimited' : 'limited',
        maxPassengers:
          typeof t.maxPassengers === 'number' ? t.maxPassengers : t.busCapacity || 49,
        hasMeals: Boolean(t.hasMeals),
        mealsNote: typeof t.mealsNote === 'string' ? t.mealsNote : '',
        secondCity: typeof t.secondCity === 'string' ? t.secondCity : '',
        secondCityNote: typeof t.secondCityNote === 'string' ? t.secondCityNote : '',
        maleCount: typeof t.maleCount === 'number' ? t.maleCount : 0,
        femaleCount: typeof t.femaleCount === 'number' ? t.femaleCount : 0,
        ownerUid: 'server',
      })),
      organizerPhone: typeof data.organizerPhone === 'string' ? data.organizerPhone : '',
    };
  } catch {
    return null;
  }
}

export async function fetchAdminTripsFromServer(adminToken: string): Promise<{
  trips: TripRecord[];
  organizerPhone: string;
} | null> {
  try {
    const res = await fetch('/api/admin/trips', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SharedTripPayload>;
    if (!Array.isArray(data.trips)) return null;
    return {
      trips: data.trips.map((t) => ({
        ...t,
        description: t.description ?? '',
        price: t.price ?? '',
        imageUrl: t.imageUrl ?? '',
        capacityMode: t.capacityMode === 'unlimited' ? 'unlimited' : 'limited',
        maxPassengers:
          typeof t.maxPassengers === 'number' ? t.maxPassengers : t.busCapacity || 49,
        hasMeals: Boolean(t.hasMeals),
        mealsNote: typeof t.mealsNote === 'string' ? t.mealsNote : '',
        secondCity: typeof t.secondCity === 'string' ? t.secondCity : '',
        secondCityNote: typeof t.secondCityNote === 'string' ? t.secondCityNote : '',
        maleCount: typeof t.maleCount === 'number' ? t.maleCount : 0,
        femaleCount: typeof t.femaleCount === 'number' ? t.femaleCount : 0,
        ownerUid: 'server',
      })),
      organizerPhone: typeof data.organizerPhone === 'string' ? data.organizerPhone : '',
    };
  } catch {
    return null;
  }
}

export async function saveTripsToServer(
  adminToken: string,
  trips: TripRecord[],
  organizerPhone: string
): Promise<boolean> {
  try {
    const res = await fetch('/api/trips', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        trips: trips.map((t) => ({
          id: t.id,
          title: t.title,
          destination: t.destination,
          hotelName: t.hotelName,
          date: t.date,
          description: t.description ?? '',
          price: t.price ?? '',
          imageUrl: t.imageUrl ?? '',
          capacityMode: t.capacityMode === 'unlimited' ? 'unlimited' : 'limited',
          maxPassengers:
            typeof t.maxPassengers === 'number' ? t.maxPassengers : t.busCapacity || 49,
          hasMeals: Boolean(t.hasMeals),
          mealsNote: t.mealsNote ?? '',
          secondCity: t.secondCity ?? '',
          secondCityNote: t.secondCityNote ?? '',
          busCapacity: t.busCapacity,
          roomCapacity: t.roomCapacity,
          takenSeats: t.takenSeats,
          maleCount: t.maleCount ?? 0,
          femaleCount: t.femaleCount ?? 0,
          isOpen: t.isOpen,
        })),
        organizerPhone: cleanPhoneInput(organizerPhone),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const DEMO_TRIPS = [
  {
    title: 'رحلة مكة المكرمة والعمرة',
    destination: 'مكة المكرمة',
    hotelName: 'أبراج الصفوة',
    price: '380 ريال للشخص',
    description: 'تشمل النقل بباص حديث مكيف، إقامة ليلتين قريب من الحرم، ووجبة إفطار يومية.',
  },
  {
    title: 'رحلة المدينة المنورة',
    destination: 'المدينة المنورة',
    hotelName: 'أنوار المدينة موفنبيك',
    price: '320 ريال للشخص',
    description: 'رحلة هادئة ومريحة تشمل جولة على المعالم التاريخية وإقامة فندقية مميزة.',
  },
  {
    title: 'رحلة أبها والسودة',
    destination: 'أبها',
    hotelName: 'فندق قصر أبها',
    price: '550 ريال للشخص',
    description: 'أجواء باردة وممتعة تشمل جولات سياحية في السودة والحبلة وقرية رجال ألمع.',
  },
  {
    title: 'رحلة العلا التاريخية',
    destination: 'العلا',
    hotelName: 'هابيتاس العلا',
    price: '690 ريال للشخص',
    description: 'استكشاف جبل الفيل والبلدة القديمة مع برنامج منظم ومرشد سياحي.',
  },
  {
    title: 'رحلة جدة البحرية',
    destination: 'جدة',
    hotelName: 'فندق هيلتون جدة',
    price: '290 ريال للشخص',
    description: 'عطلة نهاية أسبوع على الواجهة البحرية مع جولة في جدة التاريخية والبلد.',
  },
  {
    title: 'رحلة الطائف والهدا',
    destination: 'الطائف',
    hotelName: 'فندق إنتركونتيننتال الطائف',
    price: '260 ريال للشخص',
    description: 'زيارة مزارع الورد الطائفي والمنتزهات الجبلية مع سكن مريح ومواصلات.',
  },
];

export function createRandomDemoTrip(
  defaultBusCapacity = 49,
  defaultRoomCapacity = 4
): TripRecord {
  const sample = DEMO_TRIPS[Math.floor(Math.random() * DEMO_TRIPS.length)];
  const busCapacity = Math.max(20, Math.min(120, defaultBusCapacity || 49));
  const roomCapacity = Math.max(1, Math.min(10, defaultRoomCapacity || 4));
  const isUnlimited = Math.random() < 0.4;
  const maxPassengers = isUnlimited
    ? busCapacity
    : [30, 40, 49, 60][Math.floor(Math.random() * 4)];

  const daysAhead = 5 + Math.floor(Math.random() * 40);
  const targetDate = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const maleCount = 4 + Math.floor(Math.random() * 8);
  const femaleCount = 3 + Math.floor(Math.random() * 7);
  const takenSeats: number[] = [];
  for (let i = 1; i <= maleCount && i <= busCapacity; i += 1) {
    takenSeats.push(i);
  }
  for (let i = 0; i < femaleCount && busCapacity - i > maleCount; i += 1) {
    takenSeats.push(busCapacity - i);
  }
  takenSeats.sort((a, b) => a - b);

  return {
    id: generateId('trip'),
    title: `${sample.title} (تجريبية)`,
    destination: sample.destination,
    hotelName: sample.hotelName,
    date: targetDate,
    description: sample.description,
    price: sample.price,
    imageUrl: '',
    capacityMode: isUnlimited ? 'unlimited' : 'limited',
    maxPassengers,
    hasMeals: Math.random() < 0.7,
    mealsNote: 'فطور وعشاء',
    secondCity: Math.random() < 0.5 ? (sample.destination === 'مكة المكرمة' ? 'المدينة المنورة' : 'الطائف') : '',
    secondCityNote: 'يوم إضافي اختياري',
    busCapacity,
    roomCapacity,
    takenSeats,
    maleCount,
    femaleCount,
    isOpen: true,
    ownerUid: 'server',
  };
}

function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function loadLocalTrips(): TripRecord[] {
  try {
    const raw = localStorage.getItem(TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TripRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalTrips(trips: TripRecord[]): void {
  try {
    localStorage.setItem(TRIPS_KEY, JSON.stringify(trips));
  } catch {
    // ignore quota errors
  }
}

export function loadOrganizerPhone(): string {
  try {
    return localStorage.getItem(ORGANIZER_PHONE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveOrganizerPhone(phone: string): void {
  try {
    localStorage.setItem(ORGANIZER_PHONE_KEY, phone);
  } catch {
    // ignore
  }
}

export function loadVisitorProfile(): VisitorProfile | null {
  try {
    const raw = localStorage.getItem(VISITOR_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VisitorProfile>;
    if (!Array.isArray(parsed.travelers) || parsed.travelers.length === 0) return null;
    return {
      peopleCount: Math.max(1, Math.min(20, Number(parsed.peopleCount) || parsed.travelers.length)),
      roomsCount: Math.max(0, Math.min(10, Number(parsed.roomsCount) ?? 1)),
      busSeatsCount: Math.max(
        1,
        Math.min(20, Number(parsed.busSeatsCount) || parsed.travelers.length)
      ),
      travelers: parsed.travelers.slice(0, 20).map((t) => ({
        name: typeof t?.name === 'string' ? t.name : '',
        nationalId: typeof t?.nationalId === 'string' ? t.nationalId : '',
        phone: typeof t?.phone === 'string' ? t.phone : '',
        gender: t?.gender === 'male' || t?.gender === 'female' ? t.gender : 'male',
      })),
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
    };
  } catch {
    return null;
  }
}

export function saveVisitorProfile(profile: VisitorProfile): void {
  try {
    localStorage.setItem(VISITOR_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function clearVisitorProfile(): void {
  try {
    localStorage.removeItem(VISITOR_PROFILE_KEY);
  } catch {
    // ignore
  }
}

export function loadLocalRegistrations(): RegistrationRecord[] {
  try {
    const raw = localStorage.getItem(REGISTRATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RegistrationRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalRegistrations(items: RegistrationRecord[]): void {
  try {
    localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function buildShortRegistrationUrl(onlyTripId?: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('register', '1');
  if (onlyTripId) params.set('trip', onlyTripId);
  return `${base}?${params.toString()}`;
}

export function buildRegistrationShareUrl(
  trips: TripRecord[],
  organizerPhone: string,
  onlyTripId?: string
): string {
  // Always produce clean short URLs — trips and photos are served from /api/trips
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('register', '1');
  if (onlyTripId) params.set('trip', onlyTripId);
  const openTrips = trips.filter((t) => t.isOpen && (!onlyTripId || t.id === onlyTripId));
  // Keep compact fallback payload only when there are no server-hosted image URLs
  const hasServerImages = openTrips.some((t) => (t.imageUrl ?? '').startsWith('/api/trip-images/'));
  if (!hasServerImages && openTrips.length > 0 && openTrips.length <= 2) {
    const payload: SharedTripPayload = {
      trips: openTrips.map((t) => ({
        id: t.id,
        title: t.title,
        destination: t.destination,
        hotelName: t.hotelName,
        date: t.date,
        description: (t.description ?? '').slice(0, 120),
        price: (t.price ?? '').slice(0, 30),
        imageUrl: (t.imageUrl ?? '').startsWith('http') ? t.imageUrl : '',
        capacityMode: t.capacityMode === 'unlimited' ? 'unlimited' : 'limited',
        maxPassengers:
          typeof t.maxPassengers === 'number' ? t.maxPassengers : t.busCapacity || 49,
        hasMeals: Boolean(t.hasMeals),
        mealsNote: (t.mealsNote ?? '').slice(0, 60),
        secondCity: (t.secondCity ?? '').slice(0, 60),
        secondCityNote: (t.secondCityNote ?? '').slice(0, 60),
        busCapacity: t.busCapacity,
        roomCapacity: t.roomCapacity,
        takenSeats: t.takenSeats,
        maleCount: typeof t.maleCount === 'number' ? t.maleCount : 0,
        femaleCount: typeof t.femaleCount === 'number' ? t.femaleCount : 0,
        isOpen: t.isOpen,
      })),
      organizerPhone: cleanPhoneInput(organizerPhone),
    };
    const encoded = utf8ToBase64Url(JSON.stringify(payload));
    if (encoded.length < 1500) {
      params.set('d', encoded);
    }
  }
  return `${base}?${params.toString()}`;
}

export function decodeSharedPayload(encoded: string | null): SharedTripPayload | null {
  if (!encoded) return null;
  try {
    const parsed = JSON.parse(base64UrlToUtf8(encoded)) as Partial<SharedTripPayload>;
    if (!Array.isArray(parsed.trips)) return null;
    return {
      trips: parsed.trips.map((t) => ({
        id: String(t.id ?? generateId('trip')),
        title: String(t.title ?? ''),
        destination: String(t.destination ?? ''),
        hotelName: String(t.hotelName ?? ''),
        date: String(t.date ?? ''),
        description: typeof t.description === 'string' ? t.description.slice(0, 500) : '',
        price: typeof t.price === 'string' ? t.price.slice(0, 60) : '',
        imageUrl: isSafeImageUrl(t.imageUrl) ? String(t.imageUrl).trim() : '',
        capacityMode: t.capacityMode === 'unlimited' ? 'unlimited' : 'limited',
        maxPassengers:
          typeof t.maxPassengers === 'number'
            ? Math.max(1, Math.min(5000, t.maxPassengers))
            : Math.max(1, Math.min(120, Number(t.busCapacity) || 49)),
        hasMeals: Boolean(t.hasMeals),
        mealsNote: typeof t.mealsNote === 'string' ? t.mealsNote.slice(0, 120) : '',
        secondCity: typeof t.secondCity === 'string' ? t.secondCity.slice(0, 120) : '',
        secondCityNote:
          typeof t.secondCityNote === 'string' ? t.secondCityNote.slice(0, 120) : '',
        busCapacity: Math.max(1, Math.min(120, Number(t.busCapacity) || 49)),
        roomCapacity: Math.max(1, Math.min(30, Number(t.roomCapacity) || 4)),
        takenSeats: Array.isArray(t.takenSeats)
          ? t.takenSeats.filter((n): n is number => typeof n === 'number')
          : [],
        maleCount: typeof t.maleCount === 'number' ? Math.max(0, t.maleCount) : 0,
        femaleCount: typeof t.femaleCount === 'number' ? Math.max(0, t.femaleCount) : 0,
        isOpen: t.isOpen !== false,
      })),
      organizerPhone: typeof parsed.organizerPhone === 'string' ? parsed.organizerPhone : '',
    };
  } catch {
    return null;
  }
}

export function formatRegistrationMessage(
  reg: RegistrationRecord,
  tripTitle: string,
  secondCityName?: string
): string {
  const seatText =
    reg.seatMode === 'selected' && reg.selectedSeats.length > 0
      ? `مقاعد محددة: ${reg.selectedSeats.join(', ')}`
      : 'توزيع عشوائي';

  const lines = [
    `طلب تسجيل رحلة: ${tripTitle}`,
    `الأشخاص: ${reg.peopleCount} | الغرف: ${reg.roomsCount} | مقاعد الباص: ${reg.busSeatsCount}`,
    `المقاعد: ${seatText}`,
  ];

  if (typeof reg.includeMeals === 'boolean') {
    lines.push(`الوجبات: ${reg.includeMeals ? 'مع وجبات' : 'بدون وجبات'}`);
  }
  if (typeof reg.includeSecondCity === 'boolean') {
    const cityLabel = secondCityName ? ` (${secondCityName})` : '';
    lines.push(`المدينة الثانية${cityLabel}: ${reg.includeSecondCity ? 'مع' : 'بدون'}`);
  }

  lines.push(
    `--- المسافرون ---`,
    ...reg.travelers.map(
      (t, i) =>
        `${i + 1}. ${t.name}${
          t.gender === 'male' ? ' (رجل)' : t.gender === 'female' ? ' (امرأة)' : ''
        }${t.nationalId ? ` | هوية: ${t.nationalId}` : ''}${
          t.phone ? ` | جوال: ${t.phone}` : ''
        }`
    )
  );

  if (reg.notes.trim()) {
    lines.push(`ملاحظة: ${reg.notes.trim()}`);
  }

  const compact = {
    tripId: reg.tripId,
    peopleCount: reg.peopleCount,
    roomsCount: reg.roomsCount,
    busSeatsCount: reg.busSeatsCount,
    seatMode: reg.seatMode,
    selectedSeats: reg.selectedSeats,
    travelers: reg.travelers,
    includeMeals: reg.includeMeals,
    includeSecondCity: reg.includeSecondCity,
    notes: reg.notes,
  };
  lines.push(`#MASAR:${utf8ToBase64Url(JSON.stringify(compact))}`);
  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = cleanPhoneInput(phone).replace(/\D/g, '');
  let intl = digits;
  if (digits.startsWith('05') && digits.length === 10) {
    intl = `966${digits.slice(1)}`;
  } else if (digits.startsWith('00')) {
    intl = digits.slice(2);
  }
  const encodedMsg = encodeURIComponent(message);
  return intl ? `https://wa.me/${intl}?text=${encodedMsg}` : `https://wa.me/?text=${encodedMsg}`;
}

export function parseRegistrationImportText(rawText: string): RegistrationRecord | null {
  const text = rawText.trim();
  if (!text) return null;

  const markerMatch = text.match(/#MASAR:([A-Za-z0-9\-_]+)/);
  if (markerMatch) {
    try {
      const parsed = JSON.parse(base64UrlToUtf8(markerMatch[1])) as Partial<{
        tripId: string;
        peopleCount: number;
        roomsCount: number;
        busSeatsCount: number;
        seatMode: SeatSelectionMode;
        selectedSeats: number[];
        travelers: TravelerDraft[];
        includeMeals: boolean;
        includeSecondCity: boolean;
        notes: string;
      }>;
      if (Array.isArray(parsed.travelers) && parsed.travelers.length > 0) {
        const travelers: TravelerDraft[] = parsed.travelers
          .slice(0, 20)
          .map((t) => ({
            name: String(t?.name ?? '').trim(),
            nationalId: cleanIdInput(String(t?.nationalId ?? '')),
            phone: cleanPhoneInput(String(t?.phone ?? '')),
            gender:
              t?.gender === 'male' || t?.gender === 'female'
                ? t.gender
                : ('unspecified' as const),
          }))
          .filter((t) => t.name.length > 0);
        if (travelers.length === 0) return null;

        return {
          id: generateId('reg'),
          tripId: typeof parsed.tripId === 'string' ? parsed.tripId : '',
          primaryName: travelers[0].name,
          primaryNationalId: travelers[0].nationalId,
          contactPhone: travelers[0].phone,
          peopleCount: Math.max(1, Math.min(20, Number(parsed.peopleCount) || travelers.length)),
          roomsCount: Math.max(0, Math.min(10, Number(parsed.roomsCount) ?? 1)),
          busSeatsCount: Math.max(1, Math.min(20, Number(parsed.busSeatsCount) || travelers.length)),
          seatMode: parsed.seatMode === 'selected' ? 'selected' : 'random',
          selectedSeats: Array.isArray(parsed.selectedSeats)
            ? parsed.selectedSeats.filter((n): n is number => typeof n === 'number')
            : [],
          travelers,
          ...(typeof parsed.includeMeals === 'boolean'
            ? { includeMeals: parsed.includeMeals }
            : {}),
          ...(typeof parsed.includeSecondCity === 'boolean'
            ? { includeSecondCity: parsed.includeSecondCity }
            : {}),
          notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 300) : '',
          status: 'pending',
          createdAt: Date.now(),
        };
      }
    } catch {
      // fall through to null
    }
  }

  return null;
}
