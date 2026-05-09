export type UserRole = 'guard' | 'supervisor';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface Premise {
  id: string;
  name: string;
  address: string;
  description: string;
  createdAt: string;
}

export interface Checkpoint {
  id: string;
  premiseId: string;
  name: string;
  qrCode: string;
  nfcTagId?: string;
  nfcProgrammed?: boolean;
  location?: {
    lat: number;
    lng: number;
  };
  createdAt: string;
}

export interface PatrolSession {
  id: string;
  guardId: string;
  premiseId: string;
  startTime: string;
  endTime?: string;
  status: 'active' | 'completed' | 'alarm';
  scannedCheckpoints: string[];
  lastScanTimestamp?: string;
}

export interface ScanEvent {
  id: string;
  sessionId: string;
  checkpointId: string;
  guardId: string;
  timestamp: string;
  scanType: 'qr' | 'nfc';
  location?: {
    lat: number;
    lng: number;
  };
  isGpsVerified: boolean;
}

export interface Shift {
  id: string;
  guardId: string;
  startTime: string;
  endTime?: string;
  status: 'active' | 'completed';
}
