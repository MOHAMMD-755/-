import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  RegistrationRecord,
  RegistrationStatus,
  SeatSelectionMode,
  TravelerDraft,
  TripRecord,
} from '../types';
import { cleanIdInput, cleanPhoneInput } from '../utils/digits';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.floor(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

function sanitizeSeatList(seats: number[], maxCount: number): number[] {
  const unique = new Set<number>();
  for (const s of seats) {
    const n = Math.floor(s);
    if (Number.isInteger(n) && n >= 1 && n <= 120) {
      unique.add(n);
    }
    if (unique.size >= maxCount) break;
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function mapTripDoc(id: string, data: Record<string, unknown>): TripRecord {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    destination: typeof data.destination === 'string' ? data.destination : '',
    hotelName: typeof data.hotelName === 'string' ? data.hotelName : '',
    date: typeof data.date === 'string' ? data.date : '',
    busCapacity: typeof data.busCapacity === 'number' ? data.busCapacity : 49,
    roomCapacity: typeof data.roomCapacity === 'number' ? data.roomCapacity : 4,
    takenSeats: Array.isArray(data.takenSeats)
      ? data.takenSeats.filter((n): n is number => typeof n === 'number')
      : [],
    isOpen: data.isOpen === true,
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : '',
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapRegistrationDoc(id: string, data: Record<string, unknown>): RegistrationRecord {
  const rawTravelers = Array.isArray(data.travelers) ? data.travelers : [];
  const travelers: TravelerDraft[] = rawTravelers
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      name: typeof item.name === 'string' ? item.name : '',
      nationalId: typeof item.nationalId === 'string' ? item.nationalId : '',
      phone: typeof item.phone === 'string' ? item.phone : '',
    }));

  const statusVal = data.status;
  const status: RegistrationStatus =
    statusVal === 'accepted' || statusVal === 'rejected' ? statusVal : 'pending';

  return {
    id,
    tripId: typeof data.tripId === 'string' ? data.tripId : '',
    primaryName: typeof data.primaryName === 'string' ? data.primaryName : '',
    primaryNationalId: typeof data.primaryNationalId === 'string' ? data.primaryNationalId : '',
    contactPhone: typeof data.contactPhone === 'string' ? data.contactPhone : '',
    peopleCount: typeof data.peopleCount === 'number' ? data.peopleCount : travelers.length || 1,
    roomsCount: typeof data.roomsCount === 'number' ? data.roomsCount : 1,
    busSeatsCount: typeof data.busSeatsCount === 'number' ? data.busSeatsCount : 1,
    seatMode: data.seatMode === 'selected' ? 'selected' : 'random',
    selectedSeats: Array.isArray(data.selectedSeats)
      ? data.selectedSeats.filter((n): n is number => typeof n === 'number')
      : [],
    travelers,
    notes: typeof data.notes === 'string' ? data.notes : '',
    status,
    createdAt: data.createdAt,
  };
}

export async function listOpenTrips(): Promise<TripRecord[]> {
  const path = 'trips';
  try {
    const q = query(collection(db, path), where('isOpen', '==', true), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapTripDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getPublicTrip(tripId: string): Promise<TripRecord | null> {
  if (!SAFE_ID_REGEX.test(tripId) || tripId.length > 128) return null;
  const path = `trips/${tripId}`;
  try {
    const snap = await getDoc(doc(db, 'trips', tripId));
    if (!snap.exists()) return null;
    return mapTripDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listOrganizerTrips(ownerUid: string): Promise<TripRecord[]> {
  const path = 'trips';
  try {
    const q = query(collection(db, path), where('ownerUid', '==', ownerUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapTripDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTrip(
  draft: {
    title: string;
    destination: string;
    hotelName: string;
    date: string;
    busCapacity: number;
    roomCapacity: number;
    takenSeats: number[];
    isOpen: boolean;
  },
  ownerUid: string
): Promise<TripRecord> {
  const id = makeSafeId('trip');
  const path = `trips/${id}`;
  const cleanTitle = draft.title.trim().slice(0, 120) || 'رحلة جديدة';
  const payload = {
    title: cleanTitle,
    destination: draft.destination.trim().slice(0, 100),
    hotelName: draft.hotelName.trim().slice(0, 100),
    date: draft.date.trim().slice(0, 20),
    busCapacity: clampInt(draft.busCapacity, 1, 120),
    roomCapacity: clampInt(draft.roomCapacity, 1, 30),
    takenSeats: sanitizeSeatList(draft.takenSeats, 120),
    isOpen: draft.isOpen,
    ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'trips', id), payload);
    return {
      id,
      title: payload.title,
      destination: payload.destination,
      hotelName: payload.hotelName,
      date: payload.date,
      busCapacity: payload.busCapacity,
      roomCapacity: payload.roomCapacity,
      takenSeats: payload.takenSeats,
      isOpen: payload.isOpen,
      ownerUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTrip(
  tripId: string,
  patch: Partial<{
    title: string;
    destination: string;
    hotelName: string;
    date: string;
    busCapacity: number;
    roomCapacity: number;
    takenSeats: number[];
    isOpen: boolean;
  }>
): Promise<void> {
  const path = `trips/${tripId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) cleanPatch.title = patch.title.trim().slice(0, 120) || 'رحلة';
  if (patch.destination !== undefined) cleanPatch.destination = patch.destination.trim().slice(0, 100);
  if (patch.hotelName !== undefined) cleanPatch.hotelName = patch.hotelName.trim().slice(0, 100);
  if (patch.date !== undefined) cleanPatch.date = patch.date.trim().slice(0, 20);
  if (patch.busCapacity !== undefined) cleanPatch.busCapacity = clampInt(patch.busCapacity, 1, 120);
  if (patch.roomCapacity !== undefined) cleanPatch.roomCapacity = clampInt(patch.roomCapacity, 1, 30);
  if (patch.takenSeats !== undefined) cleanPatch.takenSeats = sanitizeSeatList(patch.takenSeats, 120);
  if (patch.isOpen !== undefined) cleanPatch.isOpen = Boolean(patch.isOpen);

  try {
    await updateDoc(doc(db, 'trips', tripId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTrip(tripId: string): Promise<void> {
  const path = `trips/${tripId}`;
  try {
    await deleteDoc(doc(db, 'trips', tripId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitVisitorRegistration(input: {
  tripId: string;
  peopleCount: number;
  roomsCount: number;
  busSeatsCount: number;
  seatMode: SeatSelectionMode;
  selectedSeats: number[];
  travelers: TravelerDraft[];
  notes: string;
}): Promise<string> {
  if (!SAFE_ID_REGEX.test(input.tripId) || input.tripId.length > 128) {
    throw new Error('معرف الرحلة غير صالح.');
  }

  const regId = makeSafeId('reg');
  const path = `trips/${input.tripId}/registrations/${regId}`;

  const cleanTravelers: TravelerDraft[] = input.travelers.slice(0, 20).map((t) => ({
    name: t.name.trim().slice(0, 100),
    nationalId: cleanIdInput(t.nationalId).slice(0, 30),
    phone: cleanPhoneInput(t.phone).slice(0, 30),
  }));

  if (cleanTravelers.length === 0 || !cleanTravelers[0].name) {
    throw new Error('يرجى إدخال اسم المسافر الأول.');
  }

  const cleanSeats =
    input.seatMode === 'selected' ? sanitizeSeatList(input.selectedSeats, 20) : [];

  const payload = {
    tripId: input.tripId,
    primaryName: cleanTravelers[0].name,
    primaryNationalId: cleanTravelers[0].nationalId,
    contactPhone: cleanTravelers[0].phone,
    peopleCount: clampInt(input.peopleCount, 1, 20),
    roomsCount: clampInt(input.roomsCount, 0, 10),
    busSeatsCount: clampInt(input.busSeatsCount, 1, 20),
    seatMode: input.seatMode,
    selectedSeats: cleanSeats,
    travelers: cleanTravelers,
    notes: input.notes.trim().slice(0, 300),
    status: 'pending' as RegistrationStatus,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'trips', input.tripId, 'registrations', regId), payload);
    return regId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeTripRegistrations(
  tripId: string,
  onChange: (items: RegistrationRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `trips/${tripId}/registrations`;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapRegistrationDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          const tA = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const tB = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return tB - tA;
        });
      onChange(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function updateRegistrationStatus(
  tripId: string,
  registrationId: string,
  status: RegistrationStatus
): Promise<void> {
  const path = `trips/${tripId}/registrations/${registrationId}`;
  try {
    await updateDoc(doc(db, 'trips', tripId, 'registrations', registrationId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRegistration(tripId: string, registrationId: string): Promise<void> {
  const path = `trips/${tripId}/registrations/${registrationId}`;
  try {
    await deleteDoc(doc(db, 'trips', tripId, 'registrations', registrationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
