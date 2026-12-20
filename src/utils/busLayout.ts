import type { Bus, Gender, Person } from '../types';

/**
 * Exact 49-seat coach layout matching the reference bus diagram (viewed from top, LTR columns):
 * Left pair | Aisle | Right pair (near doors 1 & 2 and restroom)
 */
export interface BusLayoutRow {
  left: [number, number];
  right: [number, number] | 'restroom' | 'door2';
}

export const BUS_49_ROWS: BusLayoutRow[] = [
  { left: [1, 2], right: [3, 4] },
  { left: [5, 6], right: [7, 8] },
  { left: [9, 10], right: [11, 12] },
  { left: [13, 14], right: [15, 16] },
  { left: [17, 18], right: [19, 20] },
  { left: [21, 22], right: 'restroom' },
  { left: [23, 24], right: 'door2' },
  { left: [25, 26], right: [27, 28] },
  { left: [29, 30], right: [31, 32] },
  { left: [33, 34], right: [35, 36] },
  { left: [37, 38], right: [39, 40] },
  { left: [41, 42], right: [43, 44] },
];

export const BUS_49_BACK_BENCH: [number, number, number, number, number] = [45, 46, 47, 48, 49];

export const BUS_49_TOTAL_SEATS = 49;

export interface BusGenderZones {
  totalSeats: number;
  maleCount: number;
  femaleCount: number;
  /** Last seat number belonging to the men's front section (1..dividerSeat). 0 means all seats are women's. */
  dividerSeat: number;
  /** First seat number belonging to the women's back section (womenStartSeat..totalSeats). > totalSeats means all seats are men's. */
  womenStartSeat: number;
}

/**
 * Computes the dynamic midpoint divider between Men (front) and Women (back)
 * based on the current count of men and women.
 * Seats 1..dividerSeat are strictly for men; seats (dividerSeat+1)..totalSeats are strictly for women.
 */
export function computeBusGenderZones(
  totalSeats: number,
  maleCount: number,
  femaleCount: number,
  maxMaleSeat = 0,
  minFemaleSeat = totalSeats + 1
): BusGenderZones {
  const safeTotal = Math.max(1, totalSeats);
  const safeMales = Math.max(0, maleCount);
  const safeFemales = Math.max(0, femaleCount);

  let dividerSeat: number;

  if (safeMales === 0 && safeFemales === 0) {
    dividerSeat = Math.floor(safeTotal / 2);
  } else if (safeMales > 0 && safeFemales > 0) {
    const remaining = Math.max(0, safeTotal - safeMales - safeFemales);
    const idealMid = safeMales + Math.floor(remaining / 2);
    const minDivider = Math.max(safeMales, maxMaleSeat);
    const maxDivider = Math.min(safeTotal - safeFemales, minFemaleSeat - 1);
    if (minDivider <= maxDivider) {
      dividerSeat = Math.max(minDivider, Math.min(maxDivider, idealMid));
    } else {
      dividerSeat = Math.max(1, Math.min(safeTotal - 1, idealMid));
    }
  } else if (safeMales > 0) {
    // Only men so far: keep at least half the bus ready for men, and expand if men exceed half
    const half = Math.floor(safeTotal / 2);
    const desired = Math.max(half, safeMales, maxMaleSeat);
    dividerSeat = safeMales >= safeTotal ? safeTotal : Math.min(safeTotal - 1, desired);
  } else {
    // Only women so far: keep front half open for men unless women need more room from the back
    const half = Math.floor(safeTotal / 2);
    const desired = Math.min(half, safeTotal - safeFemales, minFemaleSeat - 1);
    dividerSeat = safeFemales >= safeTotal ? 0 : Math.max(1, desired);
  }

  return {
    totalSeats: safeTotal,
    maleCount: safeMales,
    femaleCount: safeFemales,
    dividerSeat,
    womenStartSeat: dividerSeat + 1,
  };
}

export function getSeatGenderZone(seatNumber: number, dividerSeat: number): 'male' | 'female' {
  return seatNumber <= dividerSeat ? 'male' : 'female';
}

export function isSeatAllowedForGender(
  seatNumber: number,
  gender: Gender,
  dividerSeat: number
): boolean {
  if (gender === 'male') return seatNumber <= dividerSeat;
  if (gender === 'female') return seatNumber > dividerSeat;
  return true;
}

/**
 * Maps every passenger assigned to a bus onto an exact seat number (1..totalSeats).
 * Enforces: Men always in the front (1..dividerSeat) filling forward;
 * Women always in the back ((dividerSeat+1)..totalSeats) filling from seat 49 backward.
 */
export function buildSeatMap(
  members: Person[],
  bus: Bus
): {
  seatMap: Map<number, Person>;
  overflow: Person[];
  totalSeats: number;
  zones: BusGenderZones;
} {
  const totalSeats = Math.max(BUS_49_TOTAL_SEATS, bus.capacity || BUS_49_TOTAL_SEATS);
  const maleCount = members.filter((m) => m.gender === 'male').length;
  const femaleCount = members.filter((m) => m.gender === 'female').length;
  const zones = computeBusGenderZones(totalSeats, maleCount, femaleCount);

  const seatMap = new Map<number, Person>();
  const unseatedMales: Person[] = [];
  const unseatedFemales: Person[] = [];
  const unseatedUnspecified: Person[] = [];

  for (const person of members) {
    const requested = person.seatNumber;
    const validNum =
      typeof requested === 'number' &&
      Number.isInteger(requested) &&
      requested >= 1 &&
      requested <= totalSeats;
    const zoneOk = validNum && isSeatAllowedForGender(requested, person.gender, zones.dividerSeat);

    if (validNum && zoneOk && !seatMap.has(requested)) {
      seatMap.set(requested, person);
    } else if (person.gender === 'male') {
      unseatedMales.push(person);
    } else if (person.gender === 'female') {
      unseatedFemales.push(person);
    } else {
      unseatedUnspecified.push(person);
    }
  }

  const overflow: Person[] = [];

  // 1. Place men from the FRONT (1 -> dividerSeat)
  let maleCursor = 1;
  for (const person of unseatedMales) {
    while (maleCursor <= zones.dividerSeat && seatMap.has(maleCursor)) {
      maleCursor += 1;
    }
    if (maleCursor <= zones.dividerSeat) {
      seatMap.set(maleCursor, person);
      maleCursor += 1;
    } else {
      overflow.push(person);
    }
  }

  // 2. Place women from the BACK (totalSeats -> womenStartSeat)
  let femaleCursor = totalSeats;
  for (const person of unseatedFemales) {
    while (femaleCursor >= zones.womenStartSeat && seatMap.has(femaleCursor)) {
      femaleCursor -= 1;
    }
    if (femaleCursor >= zones.womenStartSeat) {
      seatMap.set(femaleCursor, person);
      femaleCursor -= 1;
    } else {
      overflow.push(person);
    }
  }

  // 3. Place unspecified passengers in any remaining open seat
  let cursor = 1;
  for (const person of unseatedUnspecified) {
    while (cursor <= totalSeats && seatMap.has(cursor)) {
      cursor += 1;
    }
    if (cursor <= totalSeats) {
      seatMap.set(cursor, person);
      cursor += 1;
    } else {
      overflow.push(person);
    }
  }

  return { seatMap, overflow, totalSeats, zones };
}

/**
 * Extracts a short bus number from a bus record (e.g. "باص 1" -> "1") or explicit `busNumber`.
 */
export function getBusDisplayNumber(bus: Bus, fallbackIndex?: number): string {
  if (bus.busNumber && bus.busNumber.trim()) return bus.busNumber.trim();
  const match = bus.label.match(/\d+/);
  if (match) return match[0];
  return fallbackIndex !== undefined ? String(fallbackIndex + 1) : bus.label;
}

/**
 * Short display name tailored to fit crisply inside a bus seat diagram cell.
 * Example: "محمد عبدالله العتيبي" -> "محمد العتيبي" (keeps first + last name if > 2 words).
 */
export function formatSeatShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return `${parts[0]} ${parts[parts.length - 1]}`;
}
