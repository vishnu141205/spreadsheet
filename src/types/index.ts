// User types
export interface User {
  id: string;
  email: string;
  displayName: string;
  color: string; // User's assigned color for presence
}

// Cell types
export interface CellValue {
  value: string; // Displayed value
  formula?: string; // Formula if applicable
  rawValue?: number | string; // Computed value
}

export interface Cell extends CellValue {
  lastModifiedBy: string; // User ID
  lastModifiedAt: number; // Timestamp
  version: number; // For conflict resolution
  color?: string; // Font color
  bold?: boolean; // Bold formatting
  italic?: boolean; // Italic formatting
}

export interface CellUpdate {
  row: number;
  column: number;
  value: string;
  formula?: string;
}

// Document types
export interface Document {
  id: string;
  title: string;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
  cells: Record<string, Cell>; // Key format: "row_col"
  collaborators: string[]; // User IDs
  public: boolean;
}

export interface DocumentMetadata {
  id: string;
  title: string;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
  collaboratorCount: number;
}

// Presence types
export interface Presence {
  userId: string;
  documentId: string;
  displayName: string;
  color: string;
  cursor?: {
    row: number;
    column: number;
  };
  lastSeen: number;
}

// Sync state
export type SyncState = 'idle' | 'syncing' | 'synced' | 'error';

export interface SyncStatus {
  state: SyncState;
  error?: string;
  lastSync?: number;
}
