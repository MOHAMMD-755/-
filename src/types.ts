export type Gender = 'unspecified' | 'male' | 'female';

export interface Person {
  id: string;
  name: string;
  nationalId: string;
  phone: string;
  group: string;
  gender: Gender;
  nationality?: string;
  seatNumber?: number | null;
  busId: string | null;
  busLocked: boolean;
  roomId: string | null;
  roomLocked: boolean;
  notes: string;
  createdAt: number;
}

export interface Bus {
  id: string;
  label: string;
  busNumber?: string;
  plateNumber: string;
  driverName: string;
  driverNationality?: string;
  driverId?: string;
  driverPhone: string;
  assistantName?: string;
  origin?: string;
  destination?: string;
  departureInfo: string;
  capacity: number;
}

export interface Room {
  id: string;
  label: string;
  building: string;
  floor: string;
  capacity: number;
  notes: string;
}

export type DistributionStrategy = 'sequential' | 'balanced';

export interface TripSettings {
  tripTitle: string;
  organizationName: string;
  hotelName?: string;
  tripDate: string;
  origin?: string;
  destination: string;
  supervisorName: string;
  supervisorPhone: string;
  busCapacity: number;
  busLabelPrefix: string;
  busStrategy: DistributionStrategy;
  busKeepGroups: boolean;
  roomCapacity: number;
  roomLabelPrefix: string;
  roomStrategy: DistributionStrategy;
  roomKeepGroups: boolean;
  roomSeparateByGender: boolean;
}

export type ActiveTab = 'people' | 'buses' | 'rooms' | 'register' | 'print';

export type PrintScope = 'buses' | 'rooms' | 'combined' | 'master';

export interface PrintOptions {
  scope: PrintScope;
  selectedBusId: string;
  selectedRoomId: string;
  pageBreakPerUnit: boolean;
  showBusSeatMap?: boolean;
  showBusTable?: boolean;
  showNationalId: boolean;
  showPhone: boolean;
  showGroup: boolean;
  showSignatureColumn: boolean;
  showEmptyRows: boolean;
  showHeaderMeta: boolean;
}

export interface AppStateData {
  people: Person[];
  buses: Bus[];
  rooms: Room[];
  settings: TripSettings;
}

export type SeatSelectionMode = 'random' | 'selected';
export type RegistrationStatus = 'pending' | 'accepted' | 'rejected';

export interface TravelerDraft {
  name: string;
  nationalId: string;
  phone: string;
  gender?: Gender;
}

export type TripCapacityMode = 'limited' | 'unlimited';

export interface TripRecord {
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
  ownerUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RegistrationRecord {
  id: string;
  tripId: string;
  primaryName: string;
  primaryNationalId: string;
  contactPhone: string;
  peopleCount: number;
  roomsCount: number;
  busSeatsCount: number;
  seatMode: SeatSelectionMode;
  selectedSeats: number[];
  travelers: TravelerDraft[];
  includeMeals?: boolean;
  includeSecondCity?: boolean;
  notes: string;
  status: RegistrationStatus;
  createdAt?: unknown;
}

