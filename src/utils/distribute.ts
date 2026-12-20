import type { Bus, DistributionStrategy, Gender, Person, Room, TripSettings } from '../types';
import { generateId } from './digits';

interface UnitSlot {
  id: string;
  capacity: number;
  count: number;
  genderLock: Gender | null;
}

function buildPersonClusters(
  people: Person[],
  keepGroups: boolean
): Person[][] {
  if (!keepGroups) {
    return people.map((p) => [p]);
  }

  const clusters: Person[][] = [];
  const groupIndexMap = new Map<string, number>();

  for (const person of people) {
    const key = person.group.trim().toLowerCase();
    if (!key) {
      clusters.push([person]);
      continue;
    }
    const existingIdx = groupIndexMap.get(key);
    if (existingIdx !== undefined) {
      clusters[existingIdx].push(person);
    } else {
      groupIndexMap.set(key, clusters.length);
      clusters.push([person]);
    }
  }

  return clusters;
}

function pickBestUnit(
  slots: UnitSlot[],
  clusterSize: number,
  strategy: DistributionStrategy,
  genderConstraint: Gender | null
): UnitSlot | null {
  const compatible = slots.filter((slot) => {
    if (genderConstraint && genderConstraint !== 'unspecified') {
      if (slot.genderLock && slot.genderLock !== genderConstraint) {
        return false;
      }
    }
    return slot.count + clusterSize <= slot.capacity;
  });

  if (compatible.length === 0) return null;

  if (strategy === 'balanced') {
    return [...compatible].sort((a, b) => a.count - b.count)[0];
  }

  return compatible[0];
}

function createBus(index: number, capacity: number, prefix: string): Bus {
  const safePrefix = prefix.trim() || 'باص';
  return {
    id: generateId('bus'),
    label: `${safePrefix} ${index}`,
    plateNumber: '',
    driverName: '',
    driverPhone: '',
    departureInfo: '',
    capacity,
  };
}

function createRoom(index: number, capacity: number, prefix: string, note = ''): Room {
  const safePrefix = prefix.trim() || 'غرفة';
  return {
    id: generateId('room'),
    label: `${safePrefix} ${index}`,
    building: '',
    floor: '',
    capacity,
    notes: note,
  };
}

export function distributePeopleToBuses(
  people: Person[],
  existingBuses: Bus[],
  settings: TripSettings,
  forceUnlock = false
): { people: Person[]; buses: Bus[] } {
  const defaultCapacity = Math.max(1, Math.min(120, Math.floor(settings.busCapacity) || 49));
  const prefix = settings.busLabelPrefix || 'باص';

  const workingBuses: Bus[] = existingBuses.map((bus) => ({
    ...bus,
    capacity: Math.max(1, Math.min(120, Math.floor(bus.capacity) || defaultCapacity)),
  }));

  const updatedPeople: Person[] = people.map((p) => ({ ...p }));
  const lockedPeople = forceUnlock ? [] : updatedPeople.filter((p) => p.busLocked && p.busId);
  const unlockedPeople = forceUnlock ? updatedPeople : updatedPeople.filter((p) => !p.busLocked || !p.busId);

  // Ensure every bus referenced by locked people exists
  const busIdSet = new Set(workingBuses.map((b) => b.id));
  for (const person of lockedPeople) {
    if (person.busId && !busIdSet.has(person.busId)) {
      const recreated = createBus(workingBuses.length + 1, defaultCapacity, prefix);
      recreated.id = person.busId;
      workingBuses.push(recreated);
      busIdSet.add(recreated.id);
    }
  }

  // Compute minimum buses required for balanced distribution
  const lockedCounts = new Map<string, number>();
  for (const p of lockedPeople) {
    if (p.busId) lockedCounts.set(p.busId, (lockedCounts.get(p.busId) ?? 0) + 1);
  }

  const totalCapacityExisting = workingBuses.reduce((sum, b) => sum + b.capacity, 0);
  let neededExtra = updatedPeople.length - totalCapacityExisting;
  while (neededExtra > 0) {
    const bus = createBus(workingBuses.length + 1, defaultCapacity, prefix);
    workingBuses.push(bus);
    neededExtra -= bus.capacity;
  }

  const slots: UnitSlot[] = workingBuses.map((b) => ({
    id: b.id,
    capacity: b.capacity,
    count: lockedCounts.get(b.id) ?? 0,
    genderLock: null,
  }));

  // If balanced strategy, ensure enough buses exist for average load within capacity
  if (settings.busStrategy === 'balanced' && updatedPeople.length > 0) {
    const targetBuses = Math.ceil(updatedPeople.length / defaultCapacity);
    while (slots.length < targetBuses) {
      const bus = createBus(workingBuses.length + 1, defaultCapacity, prefix);
      workingBuses.push(bus);
      slots.push({ id: bus.id, capacity: bus.capacity, count: 0, genderLock: null });
    }
  }

  const clusters = buildPersonClusters(unlockedPeople, settings.busKeepGroups);

  for (const cluster of clusters) {
    if (cluster.length === 1) {
      const person = cluster[0];
      let target = pickBestUnit(slots, 1, settings.busStrategy, null);
      if (!target) {
        const newBus = createBus(workingBuses.length + 1, defaultCapacity, prefix);
        workingBuses.push(newBus);
        target = { id: newBus.id, capacity: newBus.capacity, count: 0, genderLock: null };
        slots.push(target);
      }
      person.busId = target.id;
      if (forceUnlock) person.busLocked = false;
      target.count += 1;
      continue;
    }

    // Try placing the entire group/family cluster on the same bus
    const target = pickBestUnit(slots, cluster.length, settings.busStrategy, null);
    if (target) {
      for (const person of cluster) {
        person.busId = target.id;
        if (forceUnlock) person.busLocked = false;
      }
      target.count += cluster.length;
    } else if (cluster.length <= defaultCapacity) {
      // Create a fresh bus for this cluster if it fits within a bus capacity
      const newBus = createBus(workingBuses.length + 1, defaultCapacity, prefix);
      workingBuses.push(newBus);
      const newSlot: UnitSlot = { id: newBus.id, capacity: newBus.capacity, count: 0, genderLock: null };
      slots.push(newSlot);
      for (const person of cluster) {
        person.busId = newSlot.id;
        if (forceUnlock) person.busLocked = false;
      }
      newSlot.count += cluster.length;
    } else {
      // Oversized cluster: place members sequentially across available seats
      for (const person of cluster) {
        let singleTarget = pickBestUnit(slots, 1, settings.busStrategy, null);
        if (!singleTarget) {
          const newBus = createBus(workingBuses.length + 1, defaultCapacity, prefix);
          workingBuses.push(newBus);
          singleTarget = { id: newBus.id, capacity: newBus.capacity, count: 0, genderLock: null };
          slots.push(singleTarget);
        }
        person.busId = singleTarget.id;
        if (forceUnlock) person.busLocked = false;
        singleTarget.count += 1;
      }
    }
  }

  // Drop completely empty trailing buses if they have no passengers and no custom driver/plate info
  const usedCounts = new Map<string, number>();
  for (const p of updatedPeople) {
    if (p.busId) usedCounts.set(p.busId, (usedCounts.get(p.busId) ?? 0) + 1);
  }

  const finalBuses = workingBuses.filter((bus) => {
    const count = usedCounts.get(bus.id) ?? 0;
    if (count > 0) return true;
    return Boolean(bus.driverName.trim() || bus.driverPhone.trim() || bus.plateNumber.trim());
  });

  // Ensure if there are zero people we still keep at least no stale empty buses unless edited
  return {
    people: updatedPeople,
    buses: finalBuses,
  };
}

export function distributePeopleToRooms(
  people: Person[],
  existingRooms: Room[],
  settings: TripSettings,
  forceUnlock = false
): { people: Person[]; rooms: Room[] } {
  const defaultCapacity = Math.max(1, Math.min(30, Math.floor(settings.roomCapacity) || 4));
  const prefix = settings.roomLabelPrefix || 'غرفة';

  const workingRooms: Room[] = existingRooms.map((room) => ({
    ...room,
    capacity: Math.max(1, Math.min(30, Math.floor(room.capacity) || defaultCapacity)),
  }));

  const updatedPeople: Person[] = people.map((p) => ({ ...p }));
  const lockedPeople = forceUnlock ? [] : updatedPeople.filter((p) => p.roomLocked && p.roomId);
  const unlockedPeople = forceUnlock ? updatedPeople : updatedPeople.filter((p) => !p.roomLocked || !p.roomId);

  const roomIdSet = new Set(workingRooms.map((r) => r.id));
  for (const person of lockedPeople) {
    if (person.roomId && !roomIdSet.has(person.roomId)) {
      const recreated = createRoom(workingRooms.length + 1, defaultCapacity, prefix);
      recreated.id = person.roomId;
      workingRooms.push(recreated);
      roomIdSet.add(recreated.id);
    }
  }

  const lockedByRoom = new Map<string, Person[]>();
  for (const p of lockedPeople) {
    if (!p.roomId) continue;
    const list = lockedByRoom.get(p.roomId) ?? [];
    list.push(p);
    lockedByRoom.set(p.roomId, list);
  }

  const slots: UnitSlot[] = workingRooms.map((room) => {
    const members = lockedByRoom.get(room.id) ?? [];
    let genderLock: Gender | null = null;
    if (settings.roomSeparateByGender) {
      const knownGender = members.find((m) => m.gender === 'male' || m.gender === 'female')?.gender;
      if (knownGender) genderLock = knownGender;
    }
    return {
      id: room.id,
      capacity: room.capacity,
      count: members.length,
      genderLock,
    };
  });

  // Partition unlocked people by gender first if gender separation is active
  const buckets: Array<{ genderConstraint: Gender | null; list: Person[] }> = settings.roomSeparateByGender
    ? [
        { genderConstraint: 'male', list: unlockedPeople.filter((p) => p.gender === 'male') },
        { genderConstraint: 'female', list: unlockedPeople.filter((p) => p.gender === 'female') },
        { genderConstraint: null, list: unlockedPeople.filter((p) => p.gender === 'unspecified') },
      ]
    : [{ genderConstraint: null, list: unlockedPeople }];

  for (const bucket of buckets) {
    if (bucket.list.length === 0) continue;

    // For balanced strategy, pre-create enough rooms for this bucket
    if (settings.roomStrategy === 'balanced') {
      const compatibleSlots = slots.filter(
        (s) =>
          !bucket.genderConstraint ||
          s.genderLock === bucket.genderConstraint ||
          (s.genderLock === null && s.count === 0)
      );
      const existingCap = compatibleSlots.reduce((sum, s) => sum + (s.capacity - s.count), 0);
      let extraNeeded = bucket.list.length - existingCap;
      while (extraNeeded > 0) {
        const note =
          bucket.genderConstraint === 'male'
            ? 'رجال'
            : bucket.genderConstraint === 'female'
              ? 'نساء'
              : '';
        const newRoom = createRoom(workingRooms.length + 1, defaultCapacity, prefix, note);
        workingRooms.push(newRoom);
        slots.push({
          id: newRoom.id,
          capacity: newRoom.capacity,
          count: 0,
          genderLock: bucket.genderConstraint,
        });
        extraNeeded -= newRoom.capacity;
      }
    }

    const clusters = buildPersonClusters(bucket.list, settings.roomKeepGroups);

    for (const cluster of clusters) {
      const effectiveGender: Gender | null = bucket.genderConstraint;
      const roomNote =
        effectiveGender === 'male' ? 'رجال' : effectiveGender === 'female' ? 'نساء' : '';

      const assignCluster = (slot: UnitSlot) => {
        for (const person of cluster) {
          person.roomId = slot.id;
          if (forceUnlock) person.roomLocked = false;
        }
        slot.count += cluster.length;
        if (effectiveGender && !slot.genderLock) {
          slot.genderLock = effectiveGender;
        }
      };

      if (cluster.length === 1) {
        let target = pickBestUnit(slots, 1, settings.roomStrategy, effectiveGender);
        if (!target) {
          const newRoom = createRoom(workingRooms.length + 1, defaultCapacity, prefix, roomNote);
          workingRooms.push(newRoom);
          target = {
            id: newRoom.id,
            capacity: newRoom.capacity,
            count: 0,
            genderLock: effectiveGender,
          };
          slots.push(target);
        }
        assignCluster(target);
        continue;
      }

      const target = pickBestUnit(slots, cluster.length, settings.roomStrategy, effectiveGender);
      if (target) {
        assignCluster(target);
      } else if (cluster.length <= defaultCapacity) {
        const newRoom = createRoom(workingRooms.length + 1, defaultCapacity, prefix, roomNote);
        workingRooms.push(newRoom);
        const newSlot: UnitSlot = {
          id: newRoom.id,
          capacity: newRoom.capacity,
          count: 0,
          genderLock: effectiveGender,
        };
        slots.push(newSlot);
        assignCluster(newSlot);
      } else {
        for (const person of cluster) {
          let singleTarget = pickBestUnit(slots, 1, settings.roomStrategy, effectiveGender);
          if (!singleTarget) {
            const newRoom = createRoom(workingRooms.length + 1, defaultCapacity, prefix, roomNote);
            workingRooms.push(newRoom);
            singleTarget = {
              id: newRoom.id,
              capacity: newRoom.capacity,
              count: 0,
              genderLock: effectiveGender,
            };
            slots.push(singleTarget);
          }
          person.roomId = singleTarget.id;
          if (forceUnlock) person.roomLocked = false;
          singleTarget.count += 1;
          if (effectiveGender && !singleTarget.genderLock) {
            singleTarget.genderLock = effectiveGender;
          }
        }
      }
    }
  }

  const usedCounts = new Map<string, number>();
  for (const p of updatedPeople) {
    if (p.roomId) usedCounts.set(p.roomId, (usedCounts.get(p.roomId) ?? 0) + 1);
  }

  const finalRooms = workingRooms.filter((room) => {
    const count = usedCounts.get(room.id) ?? 0;
    if (count > 0) return true;
    return Boolean(room.building.trim() || room.floor.trim());
  });

  return {
    people: updatedPeople,
    rooms: finalRooms,
  };
}

export function getUnassignedBusCount(people: Person[], buses: Bus[]): number {
  const validIds = new Set(buses.map((b) => b.id));
  return people.filter((p) => !p.busId || !validIds.has(p.busId)).length;
}

export function getUnassignedRoomCount(people: Person[], rooms: Room[]): number {
  const validIds = new Set(rooms.map((r) => r.id));
  return people.filter((p) => !p.roomId || !validIds.has(p.roomId)).length;
}
