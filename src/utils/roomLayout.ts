import type { Room } from '../types';

export function getRoomTypeLabel(capacity: number): string {
  switch (Math.floor(capacity)) {
    case 1:
      return 'فردية';
    case 2:
      return 'ثنائية';
    case 3:
      return 'ثلاثية';
    case 4:
      return 'رباعية';
    case 5:
      return 'خماسية';
    case 6:
      return 'سداسية';
    default:
      return `لـ ${capacity} أشخاص`;
  }
}

const FLOOR_WORD_MAP: Record<string, string> = {
  '0': 'الدور الأرضي',
  '1': 'الدور الأول',
  '2': 'الدور الثاني',
  '3': 'الدور الثالث',
  '4': 'الدور الرابع',
  '5': 'الدور الخامس',
  '6': 'الدور السادس',
  '7': 'الدور السابع',
  '8': 'الدور الثامن',
  '9': 'الدور التاسع',
  '10': 'الدور العاشر',
};

export function formatFloorLabel(rawFloor: string): string {
  const trimmed = rawFloor.trim();
  if (!trimmed) return 'الدور الأول';
  if (FLOOR_WORD_MAP[trimmed]) return FLOOR_WORD_MAP[trimmed];
  if (trimmed.includes('دور') || trimmed.includes('الأرضي') || trimmed.includes('الملحق')) {
    return trimmed;
  }
  return `الدور ${trimmed}`;
}

export function extractRoomNumber(room: Room): string {
  const trimmed = room.label.trim();
  const numMatch = trimmed.match(/\d+/);
  if (numMatch) return numMatch[0];
  return trimmed;
}

export interface FloorGroup {
  key: string;
  label: string;
  rooms: Room[];
}

export function groupRoomsByFloor(rooms: Room[]): FloorGroup[] {
  const map = new Map<string, FloorGroup>();

  for (const room of rooms) {
    const label = formatFloorLabel(room.floor);
    const key = label;
    const existing = map.get(key);
    if (existing) {
      existing.rooms.push(room);
    } else {
      map.set(key, { key, label, rooms: [room] });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const firstA = a.rooms[0]?.floor.trim() ?? '';
    const firstB = b.rooms[0]?.floor.trim() ?? '';
    const numA = parseInt(firstA, 10);
    const numB = parseInt(firstB, 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB)) return numA - numB;
    return a.label.localeCompare(b.label, 'ar');
  });
}
