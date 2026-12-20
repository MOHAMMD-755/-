import type { AppStateData, Person, TripSettings } from '../types';
import { generateId } from './digits';
import { distributePeopleToBuses, distributePeopleToRooms } from './distribute';

const STORAGE_KEY = 'masar_manifest_state_v1';

export const DEFAULT_SETTINGS: TripSettings = {
  tripTitle: 'كشف الرحلة والتنظيم',
  organizationName: '',
  hotelName: '',
  tripDate: '',
  origin: '',
  destination: '',
  supervisorName: '',
  supervisorPhone: '',
  busCapacity: 49,
  busLabelPrefix: 'باص',
  busStrategy: 'sequential',
  busKeepGroups: true,
  roomCapacity: 4,
  roomLabelPrefix: 'غرفة',
  roomStrategy: 'sequential',
  roomKeepGroups: true,
  roomSeparateByGender: false,
};

export function loadAppState(): AppStateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        people: [],
        buses: [],
        rooms: [],
        settings: DEFAULT_SETTINGS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppStateData>;
    return {
      people: Array.isArray(parsed.people) ? parsed.people : [],
      buses: Array.isArray(parsed.buses) ? parsed.buses : [],
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return {
      people: [],
      buses: [],
      rooms: [],
      settings: DEFAULT_SETTINGS,
    };
  }
}

export function saveAppState(state: AppStateData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function createSampleState(): AppStateData {
  const settings: TripSettings = {
    ...DEFAULT_SETTINGS,
    tripTitle: 'رحلة مكة المكرمة',
    organizationName: 'مجموعة التنظيم',
    hotelName: 'أبراج الصفوة',
    tripDate: new Date().toISOString().slice(0, 10),
    origin: 'الرياض',
    destination: 'مكة المكرمة',
    supervisorName: 'فهد الدوسري',
    supervisorPhone: '0551234567',
    busCapacity: 49,
    roomCapacity: 3,
    roomSeparateByGender: false,
  };

  const rawSamples: Array<{
    name: string;
    nationalId: string;
    phone: string;
    group: string;
    gender: Person['gender'];
    nationality: string;
  }> = [
    { name: 'محمد عبدالله العتيبي', nationalId: '1048293152', phone: '0504819201', group: 'عائلة العتيبي', gender: 'male', nationality: 'سعودي' },
    { name: 'خالد محمد العتيبي', nationalId: '1092837461', phone: '0504819202', group: 'عائلة العتيبي', gender: 'male', nationality: 'سعودي' },
    { name: 'سعود ناصر القحطاني', nationalId: '1038475629', phone: '0558392014', group: '', gender: 'male', nationality: 'سعودي' },
    { name: 'عبدالرحمن سعد الشمري', nationalId: '1065748392', phone: '0547182930', group: '', gender: 'male', nationality: 'سعودي' },
    { name: 'فهد إبراهيم الحربي', nationalId: '1073829104', phone: '0562918374', group: 'مجموعة الحربي', gender: 'male', nationality: 'سعودي' },
    { name: 'سلطان فهد الحربي', nationalId: '1102938475', phone: '0562918375', group: 'مجموعة الحربي', gender: 'male', nationality: 'سعودي' },
    { name: 'عمر يوسف الغامدي', nationalId: '1084756391', phone: '0539182746', group: '', gender: 'male', nationality: 'سعودي' },
    { name: 'تركي صالح الزهراني', nationalId: '1059283741', phone: '0598172635', group: '', gender: 'male', nationality: 'سعودي' },
    { name: 'نورة عبدالله العتيبي', nationalId: '1029384756', phone: '0501928374', group: 'عائلة العتيبي', gender: 'female', nationality: 'سعودية' },
    { name: 'سارة محمد القحطاني', nationalId: '1047586930', phone: '0557483921', group: '', gender: 'female', nationality: 'سعودية' },
    { name: 'مريم علي الشهري', nationalId: '1081927364', phone: '0546372819', group: '', gender: 'female', nationality: 'سعودية' },
    { name: 'فاطمة حمد العنزي', nationalId: '1061827394', phone: '0582937461', group: '', gender: 'female', nationality: 'سعودية' },
    { name: 'أمل حسن المالكي', nationalId: '1072938461', phone: '0538475620', group: '', gender: 'female', nationality: 'سعودية' },
    { name: 'هند سالم البقمي', nationalId: '1094857362', phone: '0512938475', group: '', gender: 'female', nationality: 'سعودية' },
  ];

  const now = Date.now();
  const basePeople: Person[] = rawSamples.map((item, idx) => ({
    id: generateId('person'),
    name: item.name,
    nationalId: item.nationalId,
    phone: item.phone,
    group: item.group,
    gender: item.gender,
    nationality: item.nationality,
    seatNumber: null,
    busId: null,
    busLocked: false,
    roomId: null,
    roomLocked: false,
    notes: '',
    createdAt: now + idx,
  }));

  const busResult = distributePeopleToBuses(basePeople, [], settings, true);
  const roomResult = distributePeopleToRooms(busResult.people, [], settings, true);

  return {
    people: roomResult.people,
    buses: busResult.buses.map((b, i) => ({
      ...b,
      busNumber: String(i + 1),
      driverName: i === 0 ? 'سالم الحربي' : 'منصور العلي',
      driverNationality: 'سعودي',
      driverId: i === 0 ? '1055443322' : '1066554433',
      driverPhone: i === 0 ? '0503331122' : '0504442233',
      assistantName: i === 0 ? 'سعيد القحطاني' : '',
      origin: 'الرياض',
      destination: 'مكة المكرمة',
      plateNumber: i === 0 ? 'أ ب ج 1024' : 'د هـ و 2048',
    })),
    rooms: roomResult.rooms.map((r, i) => {
      const floorNum = Math.floor(i / 3) + 1;
      const roomNum = floorNum * 100 + (i % 3) + 1;
      return {
        ...r,
        label: String(roomNum),
        building: 'المبنى الرئيسي',
        floor: String(floorNum),
      };
    }),
    settings,
  };
}
