/** 송영 출퇴근 실험 — 서버 계약(.unlazy/transport-attend/CONTRACT.md)의 모양 그대로. */

export type AttendMethod = 'HOME' | 'PHOTO' | 'FREE' | 'VEHICLE_QR' | 'TRIP';
export type CheckMethod = Exclude<AttendMethod, 'TRIP'>;

export interface AttendCenter {
  latitude: number;
  longitude: number;
  radiusM: number;
  label: string | null;
}

export interface AttendSettings {
  homeOn: boolean;
  photoOn: boolean;
  freeOn: boolean;
  vehicleQrOn: boolean;
  tripOn: boolean;
  homeRadiusM: number;
  areaKm: number;
  tripAttendance: boolean;
  freeMemberIds: number[];
  members: { id: number; name: string; position: string | null }[];
  center: AttendCenter | null;
  driveUrl: string;
  driveQrSvg: string;
  homeCount: number;
  elderCount: number;
  updatedAt: string | null;
  updatedByName: string | null;
}

export type AttendSettingsInput = Pick<
  AttendSettings,
  'homeOn' | 'photoOn' | 'freeOn' | 'vehicleQrOn' | 'tripOn' | 'homeRadiusM' | 'areaKm' | 'tripAttendance' | 'freeMemberIds'
>;

export interface HomeRow {
  elderlyId: number;
  elderlyName: string;
  registered: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  source: 'DRIVER' | 'TRIP' | 'ADMIN' | null;
  setByName: string | null;
  setAt: string | null;
}

export interface VehicleQr {
  vehicleId: number;
  vehicleNo: string;
  label: string | null;
  active: boolean;
  url: string;
  qrSvg: string;
}

export interface CheckRow {
  id: number;
  memberId: number;
  memberName: string;
  at: string;
  mode: 'IN' | 'OUT';
  method: AttendMethod;
  result: string;
  ok: boolean;
  distanceM: number | null;
  detail: string | null;
  hasPhoto: boolean;
  latitude: number | null;
  longitude: number | null;
  locationSource: 'LIVE' | 'PHOTO' | null;
  tripId: number | null;
}

export interface TripSummary {
  id: number;
  memberId: number;
  memberName: string;
  direction: 'PICKUP' | 'DROPOFF';
  vehicleId: number | null;
  vehicleNo: string | null;
  vehicleLabel: string | null;
  runDate: string;
  startedAt: string;
  endedAt: string | null;
  active: boolean;
  pointCount: number;
  distanceM: number;
  stopCount: number;
  start: [number, number] | null;
  end: [number, number] | null;
}

export interface StopRow {
  id: number;
  elderlyId: number;
  elderlyName: string;
  kind: 'BOARD' | 'ALIGHT';
  at: string;
  latitude: number | null;
  longitude: number | null;
}

export interface TripDetail extends TripSummary {
  /** [위도, 경도, 'HH:mm:ss'] */
  points: [number, number, string][];
  stops: StopRow[];
}

export interface AttendDay {
  date: string;
  center: AttendCenter | null;
  checks: CheckRow[];
  trips: TripSummary[];
  homes: HomeRow[];
}

export interface DriveMe {
  name: string;
  today: string;
  checkInTime: string | null;
  checkInMethod: string | null;
  checkOutTime: string | null;
  checkOutMethod: string | null;
  methods: { home: boolean; photo: boolean; free: boolean; vehicleQr: boolean; trip: boolean };
  homeRadiusM: number;
  areaKm: number;
  tripAttendance: boolean;
  vehicle: { id: number; vehicleNo: string; label: string | null } | null;
  vehicleError: 'BAD_QR' | null;
  activeTrip: TripSummary | null;
  activeStops: StopRow[];
  todayTrips: TripSummary[];
  elders: { id: number; name: string; hasHome: boolean }[];
  vehicles: { id: number; vehicleNo: string; label: string | null }[];
}

export interface CheckInput {
  method: CheckMethod;
  mode: 'IN' | 'OUT';
  latitude?: number;
  longitude?: number;
  accuracyM?: number;
  vehicleToken?: string;
  photo?: { dataBase64: string; latitude?: number; longitude?: number; takenAt?: string };
}

export interface CheckResult {
  result: string;
  mode: 'IN' | 'OUT';
  time: string;
  distanceM: number | null;
  detail: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  nearest: { name: string; distanceM: number } | null;
}

export interface TripPoint {
  latitude: number;
  longitude: number;
  accuracyM: number;
  /** epoch ms */
  at: number;
}

export interface TripStartInput {
  direction: 'PICKUP' | 'DROPOFF';
  vehicleId?: number;
  latitude?: number;
  longitude?: number;
  accuracyM?: number;
  checkIn: boolean;
}

export interface TripEndInput {
  latitude?: number;
  longitude?: number;
  accuracyM?: number;
  checkOut: boolean;
}

export interface TripWithAttendance {
  trip: TripSummary;
  attendance: CheckResult | null;
}
