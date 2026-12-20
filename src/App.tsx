import { useEffect, useRef, useState } from 'react';
import { SidebarNav } from './components/SidebarNav';
import { PeopleView } from './components/PeopleView';
import { BusManifestView } from './components/BusManifestView';
import { HousingManifestView } from './components/HousingManifestView';
import { PrintPreviewView } from './components/PrintPreviewView';
import { PrintableDocument } from './components/PrintableDocument';
import { ConfirmModal } from './components/ConfirmModal';
import { RegistrationAdminView } from './components/RegistrationAdminView';
import { VisitorRegistrationPage } from './components/VisitorRegistrationPage';
import { AdminGate } from './components/AdminGate';
import type {
  ActiveTab,
  AppStateData,
  Bus,
  Gender,
  Person,
  PrintOptions,
  RegistrationRecord,
  Room,
  TripRecord,
  TripSettings,
} from './types';
import { generateId } from './utils/digits';
import { distributePeopleToBuses, distributePeopleToRooms } from './utils/distribute';
import { buildSeatMap, computeBusGenderZones, isSeatAllowedForGender } from './utils/busLayout';
import { createSampleState, loadAppState, saveAppState } from './utils/storage';

const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  scope: 'combined',
  selectedBusId: 'all',
  selectedRoomId: 'all',
  pageBreakPerUnit: true,
  showBusSeatMap: true,
  showBusTable: true,
  showNationalId: true,
  showPhone: true,
  showGroup: false,
  showSignatureColumn: false,
  showEmptyRows: true,
  showHeaderMeta: false,
};

export default function App() {
  const [state, setState] = useState<AppStateData>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('people');
  const [printOptions, setPrintOptions] = useState<PrintOptions>(DEFAULT_PRINT_OPTIONS);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [previewRegistration, setPreviewRegistration] = useState<{ tripId?: string } | null>(null);

  const urlParams = new URLSearchParams(window.location.search);
  const sharedTripId = urlParams.get('trip');
  const sharedDataParam = urlParams.get('d');
  const isSharedRegisterMode =
    urlParams.get('register') === '1' || Boolean(sharedTripId) || Boolean(sharedDataParam);
  const initialAdminRequested = !isSharedRegisterMode && urlParams.get('admin') === '1';

  // Held strictly in React memory — never persisted to localStorage/sessionStorage
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [showAdminLogin, setShowAdminLogin] = useState<boolean>(initialAdminRequested);

  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!adminToken) return;
    saveAppState(state);
  }, [state, adminToken]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  };

  const handleUpdateSettings = (patch: Partial<TripSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  };

  const handleAddPerson = (draft: {
    name: string;
    nationalId: string;
    phone: string;
    group: string;
    gender: Gender;
    nationality?: string;
  }) => {
    setState((prev) => {
      const newPerson: Person = {
        id: generateId('person'),
        name: draft.name,
        nationalId: draft.nationalId,
        phone: draft.phone,
        group: draft.group,
        gender: draft.gender,
        nationality: draft.nationality ?? '',
        seatNumber: null,
        busId: null,
        busLocked: false,
        roomId: null,
        roomLocked: false,
        notes: '',
        createdAt: Date.now(),
      };

      const withNew = [...prev.people, newPerson];
      const busResult = distributePeopleToBuses(withNew, prev.buses, prev.settings, false);
      const roomResult = distributePeopleToRooms(
        busResult.people,
        prev.rooms,
        prev.settings,
        false
      );

      return {
        ...prev,
        people: roomResult.people,
        buses: busResult.buses,
        rooms: roomResult.rooms,
      };
    });
    showToast(`تمت إضافة «${draft.name}» وتوزيعه تلقائياً`);
  };

  const handleBulkAddPeople = (
    drafts: Array<{
      name: string;
      nationalId: string;
      phone: string;
      group: string;
      gender: Gender;
    }>
  ) => {
    setState((prev) => {
      const now = Date.now();
      const newPeople: Person[] = drafts.map((draft, idx) => ({
        id: generateId('person'),
        name: draft.name,
        nationalId: draft.nationalId,
        phone: draft.phone,
        group: draft.group,
        gender: draft.gender,
        busId: null,
        busLocked: false,
        roomId: null,
        roomLocked: false,
        notes: '',
        createdAt: now + idx,
      }));

      const combined = [...prev.people, ...newPeople];
      const busResult = distributePeopleToBuses(combined, prev.buses, prev.settings, false);
      const roomResult = distributePeopleToRooms(
        busResult.people,
        prev.rooms,
        prev.settings,
        false
      );

      return {
        ...prev,
        people: roomResult.people,
        buses: busResult.buses,
        rooms: roomResult.rooms,
      };
    });
    showToast(`تمت إضافة ${drafts.length} شخص وتوزيعهم على الباصات والسكن`);
  };

  const handleUpdatePerson = (id: string, patch: Partial<Person>) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const handleDeletePerson = (id: string) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.filter((p) => p.id !== id),
    }));
    showToast('تم حذف الشخص من القائمة');
  };

  const handleAutoDistributeAll = () => {
    setState((prev) => {
      const busResult = distributePeopleToBuses(prev.people, prev.buses, prev.settings, false);
      const roomResult = distributePeopleToRooms(
        busResult.people,
        prev.rooms,
        prev.settings,
        false
      );
      return {
        ...prev,
        people: roomResult.people,
        buses: busResult.buses,
        rooms: roomResult.rooms,
      };
    });
    showToast('تم إعادة توزيع الأسماء على الباصات والسكن');
  };

  const handleRedistributeBuses = (forceUnlock = false) => {
    setState((prev) => {
      const busResult = distributePeopleToBuses(
        prev.people,
        forceUnlock ? [] : prev.buses.map((b) => ({ ...b, capacity: prev.settings.busCapacity })),
        prev.settings,
        forceUnlock
      );
      return {
        ...prev,
        people: busResult.people,
        buses: busResult.buses,
      };
    });
    setPrintOptions((prev) => ({ ...prev, selectedBusId: 'all' }));
    showToast('تم تحديث توزيع الباصات بنجاح');
  };

  const handleRedistributeRooms = (forceUnlock = false) => {
    setState((prev) => {
      const roomResult = distributePeopleToRooms(
        prev.people,
        forceUnlock ? [] : prev.rooms.map((r) => ({ ...r, capacity: prev.settings.roomCapacity })),
        prev.settings,
        forceUnlock
      );
      return {
        ...prev,
        people: roomResult.people,
        rooms: roomResult.rooms,
      };
    });
    setPrintOptions((prev) => ({ ...prev, selectedRoomId: 'all' }));
    showToast('تم تحديث توزيع السكن بنجاح');
  };

  const handleAddBus = () => {
    setState((prev) => {
      const prefix = prev.settings.busLabelPrefix.trim() || 'باص';
      const newBus: Bus = {
        id: generateId('bus'),
        label: `${prefix} ${prev.buses.length + 1}`,
        plateNumber: '',
        driverName: '',
        driverPhone: '',
        departureInfo: '',
        capacity: prev.settings.busCapacity,
      };
      return { ...prev, buses: [...prev.buses, newBus] };
    });
    showToast('تمت إضافة باص جديد');
  };

  const handleUpdateBus = (busId: string, patch: Partial<Bus>) => {
    setState((prev) => ({
      ...prev,
      buses: prev.buses.map((b) => (b.id === busId ? { ...b, ...patch } : b)),
    }));
  };

  const handleDeleteBus = (busId: string) => {
    setState((prev) => {
      const remainingBuses = prev.buses.filter((b) => b.id !== busId);
      const updatedPeople = prev.people.map((p) =>
        p.busId === busId ? { ...p, busId: null, busLocked: false } : p
      );
      return { ...prev, buses: remainingBuses, people: updatedPeople };
    });
    setPrintOptions((prev) =>
      prev.selectedBusId === busId ? { ...prev, selectedBusId: 'all' } : prev
    );
    showToast('تم حذف الباص');
  };

  const handleMovePersonBus = (personId: string, targetBusId: string) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) =>
        p.id === personId ? { ...p, busId: targetBusId, seatNumber: null, busLocked: true } : p
      ),
    }));
    showToast('تم نقل الراكب وتثبيته في الباص الجديد');
  };

  const handleAssignPersonSeat = (personId: string, busId: string, targetSeat: number) => {
    const bus = state.buses.find((b) => b.id === busId);
    const movingPerson = state.people.find((p) => p.id === personId);
    if (!bus || !movingPerson) return;

    const members = state.people.filter((p) => p.busId === busId);
    const { seatMap, zones } = buildSeatMap(members, bus);
    const occupant = seatMap.get(targetSeat);

    if (!isSeatAllowedForGender(targetSeat, movingPerson.gender, zones.dividerSeat)) {
      showToast(
        movingPerson.gender === 'female'
          ? `لا يمكن وضع النساء في الأمام (مخصص للرجال 1–${zones.dividerSeat})`
          : `لا يمكن وضع الرجال في الخلف (مخصص للنساء ${zones.womenStartSeat}–${zones.totalSeats})`
      );
      return;
    }

    const currentSeatById = new Map<string, number>();
    seatMap.forEach((p, s) => currentSeatById.set(p.id, s));
    const movingOldSeat =
      movingPerson.busId === busId ? currentSeatById.get(personId) ?? null : null;

    if (
      occupant &&
      occupant.id !== personId &&
      movingOldSeat !== null &&
      !isSeatAllowedForGender(movingOldSeat, occupant.gender, zones.dividerSeat)
    ) {
      showToast('لا يمكن تبديل مقعد رجل مع امرأة بين القسمين.');
      return;
    }

    setState((prev) => {
      const updatedPeople = prev.people.map((p) => {
        if (p.id === personId) {
          return { ...p, busId, seatNumber: targetSeat, busLocked: true };
        }
        if (occupant && p.id === occupant.id && occupant.id !== personId) {
          return {
            ...p,
            busId: movingPerson.busId ?? busId,
            seatNumber: movingOldSeat,
            busLocked: true,
          };
        }
        if (p.busId === busId && currentSeatById.has(p.id) && p.seatNumber == null) {
          return { ...p, seatNumber: currentSeatById.get(p.id) };
        }
        return p;
      });

      return { ...prev, people: updatedPeople };
    });
    showToast(`تم تعيين المقعد رقم ${targetSeat}`);
  };

  const handleTogglePersonBusLock = (personId: string) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) =>
        p.id === personId ? { ...p, busLocked: !p.busLocked } : p
      ),
    }));
  };

  const handleAddRoom = () => {
    setState((prev) => {
      const prefix = prev.settings.roomLabelPrefix.trim() || 'غرفة';
      const newRoom: Room = {
        id: generateId('room'),
        label: `${prefix} ${prev.rooms.length + 1}`,
        building: '',
        floor: '',
        capacity: prev.settings.roomCapacity,
        notes: '',
      };
      return { ...prev, rooms: [...prev.rooms, newRoom] };
    });
    showToast('تمت إضافة وحدة سكنية جديدة');
  };

  const handleUpdateRoom = (roomId: string, patch: Partial<Room>) => {
    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
    }));
  };

  const handleDeleteRoom = (roomId: string) => {
    setState((prev) => {
      const remainingRooms = prev.rooms.filter((r) => r.id !== roomId);
      const updatedPeople = prev.people.map((p) =>
        p.roomId === roomId ? { ...p, roomId: null, roomLocked: false } : p
      );
      return { ...prev, rooms: remainingRooms, people: updatedPeople };
    });
    setPrintOptions((prev) =>
      prev.selectedRoomId === roomId ? { ...prev, selectedRoomId: 'all' } : prev
    );
    showToast('تم حذف الوحدة السكنية');
  };

  const handleMovePersonRoom = (personId: string, targetRoomId: string) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) =>
        p.id === personId ? { ...p, roomId: targetRoomId, roomLocked: true } : p
      ),
    }));
    showToast('تم نقل الشخص وتثبيته في الغرفة الجديدة');
  };

  const handleTogglePersonRoomLock = (personId: string) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) =>
        p.id === personId ? { ...p, roomLocked: !p.roomLocked } : p
      ),
    }));
  };

  const handleLoadSample = () => {
    setState(createSampleState());
    setPrintOptions((prev) => ({ ...prev, selectedBusId: 'all', selectedRoomId: 'all' }));
    showToast('تم تحميل 14 اسماً تجريبياً وتوزيعهم تلقائياً');
  };

  const handleConfirmClearAll = () => {
    setState((prev) => ({
      ...prev,
      people: [],
      buses: [],
      rooms: [],
    }));
    setPrintOptions((prev) => ({ ...prev, selectedBusId: 'all', selectedRoomId: 'all' }));
    setConfirmClearOpen(false);
    showToast('تم مسح جميع البيانات');
  };

  const handleOpenPrintForBuses = (busId = 'all') => {
    setPrintOptions((prev) => ({
      ...prev,
      scope: 'buses',
      selectedBusId: busId,
    }));
    setActiveTab('print');
  };

  const handleOpenPrintForRooms = (roomId = 'all') => {
    setPrintOptions((prev) => ({
      ...prev,
      scope: 'rooms',
      selectedRoomId: roomId,
    }));
    setActiveTab('print');
  };

  const handleQuickPrint = () => {
    if (activeTab === 'buses') {
      setPrintOptions((prev) => ({ ...prev, scope: 'buses', selectedBusId: 'all' }));
      setActiveTab('print');
      return;
    }
    if (activeTab === 'rooms') {
      setPrintOptions((prev) => ({ ...prev, scope: 'rooms', selectedRoomId: 'all' }));
      setActiveTab('print');
      return;
    }
    if (activeTab === 'print') {
      window.print();
      return;
    }
    setActiveTab('print');
  };

  const handleAcceptRegistration = (
    reg: RegistrationRecord,
    trip: TripRecord
  ): { takenSeats: number[]; maleCount: number; femaleCount: number } => {
    const now = Date.now();
    const prev = state;

    const targetBus: Bus =
      prev.buses[0] ?? {
        id: generateId('bus'),
        label: `${prev.settings.busLabelPrefix.trim() || 'باص'} 1`,
        busNumber: '1',
        plateNumber: '',
        driverName: '',
        driverPhone: '',
        departureInfo: '',
        capacity: trip.busCapacity || prev.settings.busCapacity || 49,
      };
    const nextBuses = prev.buses.length > 0 ? prev.buses : [targetBus];

    const requestedRooms = Math.max(0, reg.roomsCount);
    const createdRooms: Room[] = [];
    if (requestedRooms > 0) {
      const capPerRoom = Math.max(1, Math.ceil(reg.travelers.length / requestedRooms));
      for (let rIdx = 0; rIdx < requestedRooms; rIdx += 1) {
        const totalIdx = prev.rooms.length + rIdx;
        const floorNum = Math.floor(totalIdx / 4) + 1;
        const roomNum = floorNum * 100 + (totalIdx % 4) + 1;
        createdRooms.push({
          id: generateId('room'),
          label: String(roomNum),
          building: '',
          floor: String(floorNum),
          capacity: Math.max(capPerRoom, Math.min(2, trip.roomCapacity || 2)),
          notes: reg.notes ? reg.notes.slice(0, 80) : '',
        });
      }
    }
    const nextRooms = [...prev.rooms, ...createdRooms];

    // Precompute dynamic gender divider after adding this group
    const existingBusMembers = prev.people.filter((p) => p.busId === targetBus.id);
    const totalMales =
      existingBusMembers.filter((p) => p.gender === 'male').length +
      reg.travelers.filter((t) => t.gender === 'male').length;
    const totalFemales =
      existingBusMembers.filter((p) => p.gender === 'female').length +
      reg.travelers.filter((t) => t.gender === 'female').length;
    const zones = computeBusGenderZones(
      Math.max(49, targetBus.capacity || 49),
      totalMales,
      totalFemales
    );

    const maleSeatPool =
      reg.seatMode === 'selected'
        ? reg.selectedSeats.filter((s) => s <= zones.dividerSeat)
        : [];
    const femaleSeatPool =
      reg.seatMode === 'selected'
        ? reg.selectedSeats.filter((s) => s > zones.dividerSeat)
        : [];
    let malePoolIdx = 0;
    let femalePoolIdx = 0;

    const groupLabel = reg.travelers.length > 1 ? reg.primaryName : '';
    const newPeople: Person[] = reg.travelers.map((t, idx) => {
      const gender: Gender =
        t.gender === 'male' || t.gender === 'female' ? t.gender : 'unspecified';
      let chosenSeat: number | null = null;
      if (reg.seatMode === 'selected') {
        if (gender === 'male' && malePoolIdx < maleSeatPool.length) {
          chosenSeat = maleSeatPool[malePoolIdx++];
        } else if (gender === 'female' && femalePoolIdx < femaleSeatPool.length) {
          chosenSeat = femaleSeatPool[femalePoolIdx++];
        } else if (gender === 'unspecified' && idx < reg.selectedSeats.length) {
          chosenSeat = reg.selectedSeats[idx];
        }
      }
      const assignedRoom =
        createdRooms.length > 0 ? createdRooms[idx % createdRooms.length] : null;
      return {
        id: generateId('person'),
        name: t.name,
        nationalId: t.nationalId,
        phone: t.phone,
        group: groupLabel,
        gender,
        nationality: '',
        seatNumber: chosenSeat,
        busId: chosenSeat !== null ? targetBus.id : null,
        busLocked: chosenSeat !== null,
        roomId: assignedRoom ? assignedRoom.id : null,
        roomLocked: Boolean(assignedRoom),
        notes: idx === 0 ? reg.notes : '',
        createdAt: now + idx,
      };
    });

    const mergedPeople = [...prev.people, ...newPeople];
    const busResult = distributePeopleToBuses(mergedPeople, nextBuses, prev.settings, false);
    const roomResult =
      requestedRooms > 0
        ? { people: busResult.people, rooms: nextRooms }
        : distributePeopleToRooms(busResult.people, nextRooms, prev.settings, false);

    setState({
      ...prev,
      people: roomResult.people,
      buses: busResult.buses,
      rooms: roomResult.rooms,
    });

    const firstBus = busResult.buses[0];
    if (firstBus) {
      const members = roomResult.people.filter((p) => p.busId === firstBus.id);
      const { seatMap } = buildSeatMap(members, firstBus);
      return {
        takenSeats: Array.from(new Set([...trip.takenSeats, ...seatMap.keys()])).sort(
          (a, b) => a - b
        ),
        maleCount: members.filter((p) => p.gender === 'male').length,
        femaleCount: members.filter((p) => p.gender === 'female').length,
      };
    }

    return {
      takenSeats: Array.from(new Set([...trip.takenSeats, ...reg.selectedSeats])).sort(
        (a, b) => a - b
      ),
      maleCount: totalMales,
      femaleCount: totalFemales,
    };
  };

  const handleOpenAdminLogin = () => {
    setShowAdminLogin(true);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('admin', '1');
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // ignore history errors
    }
  };

  const handleCloseAdminLogin = () => {
    setShowAdminLogin(false);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('admin');
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // ignore history errors
    }
  };

  const handleAdminAuthenticated = (token: string) => {
    setAdminToken(token);
    setShowAdminLogin(false);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('admin', '1');
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // ignore history errors
    }
  };

  const handleLockAdmin = () => {
    const token = adminToken;
    setAdminToken(null);
    setShowAdminLogin(false);
    setPreviewRegistration(null);
    if (token) {
      void fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // ignore network errors on logout
      });
    }
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('admin');
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // ignore history errors
    }
  };

  // Visitors opening a shared link always see ONLY the registration page
  if (isSharedRegisterMode) {
    return (
      <VisitorRegistrationPage
        initialTripId={sharedTripId}
        sharedData={sharedDataParam}
      />
    );
  }

  // Organizer password gate (first-run setup or login)
  if (!adminToken && showAdminLogin) {
    return (
      <AdminGate
        onAuthenticated={handleAdminAuthenticated}
        onCancel={handleCloseAdminLogin}
      />
    );
  }

  // Default published view for anyone visiting "/" without organizer authentication
  if (!adminToken) {
    return (
      <VisitorRegistrationPage
        initialTripId={sharedTripId}
        onOpenAdmin={handleOpenAdminLogin}
      />
    );
  }

  if (previewRegistration) {
    return (
      <VisitorRegistrationPage
        initialTripId={previewRegistration.tripId ?? null}
        isPreview
        onExitPreview={() => setPreviewRegistration(null)}
      />
    );
  }

  return (
    <div className="min-h-screen ambient-canvas text-slate-100 relative">
      <div aria-hidden="true" className="no-print pointer-events-none fixed inset-0 subtle-grid z-0" />

      <div className="relative z-10 flex flex-col lg:flex-row min-h-screen">
        <SidebarNav
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          onQuickPrint={handleQuickPrint}
          onLockAdmin={handleLockAdmin}
          peopleCount={state.people.length}
        />

        <div className="no-print flex-1 min-w-0 flex flex-col pb-24 lg:pb-8">
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-6 pb-8">
            {activeTab === 'people' && (
              <PeopleView
                people={state.people}
                buses={state.buses}
                rooms={state.rooms}
                settings={state.settings}
                onAddPerson={handleAddPerson}
                onBulkAddPeople={handleBulkAddPeople}
                onUpdatePerson={handleUpdatePerson}
                onDeletePerson={handleDeletePerson}
                onAutoDistributeAll={handleAutoDistributeAll}
                onLoadSample={handleLoadSample}
                onRequestClearAll={() => setConfirmClearOpen(true)}
                onUpdateSettings={handleUpdateSettings}
                onNavigateTab={setActiveTab}
              />
            )}

            {activeTab === 'buses' && (
              <BusManifestView
                people={state.people}
                buses={state.buses}
                settings={state.settings}
                onUpdateSettings={handleUpdateSettings}
                onRedistribute={handleRedistributeBuses}
                onAddBus={handleAddBus}
                onUpdateBus={handleUpdateBus}
                onDeleteBus={handleDeleteBus}
                onUpdatePerson={handleUpdatePerson}
                onMovePersonBus={handleMovePersonBus}
                onAssignPersonSeat={handleAssignPersonSeat}
                onTogglePersonBusLock={handleTogglePersonBusLock}
                onOpenPrintForBuses={handleOpenPrintForBuses}
                onGoToPeople={() => setActiveTab('people')}
              />
            )}

            {activeTab === 'rooms' && (
              <HousingManifestView
                people={state.people}
                rooms={state.rooms}
                settings={state.settings}
                onUpdateSettings={handleUpdateSettings}
                onRedistribute={handleRedistributeRooms}
                onAddRoom={handleAddRoom}
                onUpdateRoom={handleUpdateRoom}
                onDeleteRoom={handleDeleteRoom}
                onUpdatePerson={handleUpdatePerson}
                onMovePersonRoom={handleMovePersonRoom}
                onTogglePersonRoomLock={handleTogglePersonRoomLock}
                onOpenPrintForRooms={handleOpenPrintForRooms}
                onGoToPeople={() => setActiveTab('people')}
              />
            )}

            {activeTab === 'register' && (
              <RegistrationAdminView
                people={state.people}
                buses={state.buses}
                settings={state.settings}
                adminToken={adminToken}
                onAcceptRegistration={handleAcceptRegistration}
                onOpenPreview={(tripId) => setPreviewRegistration({ tripId })}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'print' && (
              <PrintPreviewView
                people={state.people}
                buses={state.buses}
                rooms={state.rooms}
                settings={state.settings}
                options={printOptions}
                onUpdateSettings={handleUpdateSettings}
                onUpdateOptions={(patch) => setPrintOptions((prev) => ({ ...prev, ...patch }))}
                onPrint={() => window.print()}
                onGoToPeople={() => setActiveTab('people')}
              />
            )}
          </main>
        </div>
      </div>

      {/* Dedicated hidden-on-screen container used exclusively when printing crisp white A4 PDF */}
      <div className="print-only-container hidden">
        <PrintableDocument
          people={state.people}
          buses={state.buses}
          rooms={state.rooms}
          settings={state.settings}
          options={printOptions}
        />
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print animate-toast-enter fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl bg-slate-900/95 backdrop-blur-md border border-teal-400/30 text-white text-sm font-medium shadow-2xl shadow-black/60 whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      <ConfirmModal
        open={confirmClearOpen}
        title="مسح جميع البيانات"
        description="هل أنت متأكد من حذف جميع الأسماء والباصات والغرف؟ لا يمكن التراجع عن هذه الخطوة بعد التأكيد."
        confirmLabel="نعم، امسح الكل"
        danger
        onConfirm={handleConfirmClearAll}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
