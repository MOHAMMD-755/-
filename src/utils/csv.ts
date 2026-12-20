import type { Bus, Person, Room } from '../types';
import { getGenderLabel } from './digits';
import { buildSeatMap } from './busLayout';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>): void {
  const bom = '\uFEFF';
  const csvContent = bom + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportPeopleCsv(people: Person[], buses: Bus[], rooms: Room[]): void {
  const busMap = new Map(buses.map((b) => [b.id, b.label]));
  const roomMap = new Map(rooms.map((r) => [r.id, r.label]));

  const rows: Array<Array<string | number>> = [
    ['م', 'الاسم الكامل', 'الجنس', 'الجنسية', 'رقم الهوية', 'رقم الجوال', 'المجموعة', 'الباص', 'السكن', 'ملاحظات'],
  ];

  people.forEach((p, idx) => {
    rows.push([
      idx + 1,
      p.name,
      p.gender === 'unspecified' ? '' : getGenderLabel(p.gender),
      p.nationality ?? '',
      p.nationalId,
      p.phone,
      p.group,
      p.busId ? busMap.get(p.busId) ?? '' : 'غير موزع',
      p.roomId ? roomMap.get(p.roomId) ?? '' : 'غير موزع',
      p.notes,
    ]);
  });

  downloadCsv('كشف_الاسماء_الشامل.csv', rows);
}

export function exportBusManifestCsv(people: Person[], buses: Bus[]): void {
  const rows: Array<Array<string | number>> = [
    ['الباص', 'المقعد', 'الاسم', 'الجنس', 'الجنسية', 'رقم الهوية', 'رقم الجوال', 'ملاحظات', 'السائق', 'رقم السائق'],
  ];

  for (const bus of buses) {
    const members = people.filter((p) => p.busId === bus.id);
    const { seatMap, totalSeats } = buildSeatMap(members, bus);
    for (let seat = 1; seat <= totalSeats; seat += 1) {
      const p = seatMap.get(seat);
      if (!p) continue;
      rows.push([
        bus.label,
        seat,
        p.name,
        p.gender === 'unspecified' ? '' : getGenderLabel(p.gender),
        p.nationality ?? '',
        p.nationalId,
        p.phone,
        p.notes,
        bus.driverName,
        bus.driverPhone,
      ]);
    }
  }

  downloadCsv('كشف_الباصات.csv', rows);
}

export function exportRoomManifestCsv(people: Person[], rooms: Room[]): void {
  const rows: Array<Array<string | number>> = [
    ['الوحدة / الغرفة', 'المبنى', 'الدور', 'م', 'الاسم الكامل', 'رقم الهوية', 'رقم الجوال', 'المجموعة', 'الجنس'],
  ];

  for (const room of rooms) {
    const members = people.filter((p) => p.roomId === room.id);
    members.forEach((p, idx) => {
      rows.push([
        room.label,
        room.building,
        room.floor,
        idx + 1,
        p.name,
        p.nationalId,
        p.phone,
        p.group,
        p.gender === 'unspecified' ? '' : getGenderLabel(p.gender),
      ]);
    });
  }

  downloadCsv('كشف_السكن.csv', rows);
}
