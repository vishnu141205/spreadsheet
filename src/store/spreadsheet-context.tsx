'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import {
  doc,
  getDoc,
  updateDoc,
  onSnapshot,
  writeBatch,
  Timestamp,
  query,
  collection,
  where,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import {
  ref,
  set,
  remove,
  onValue,
  off,
  Unsubscribe,
} from 'firebase/database';
import { db, firebaseError, rtdb } from '@/config/firebase';
import { useAuth } from './auth-context';
import { Document, Cell, CellUpdate, Presence, SyncStatus } from '@/types';
import { getCellKey } from '@/lib/cell-utils';
import { evaluateFormula, formatFormulaResult } from '@/lib/formula-parser';

interface SpreadsheetContextType {
  document: Document | null;
  isLoading: boolean;
  syncStatus: SyncStatus;
  presences: Presence[];
  updateCell: (row: number, column: number, value: string, formula?: string) => Promise<void>;
  updateCellFormatting?: (row: number, column: number, formatting: { color?: string; bold?: boolean; italic?: boolean }) => Promise<void>;
  createDocument: (title: string) => Promise<string>;
  getDocuments: () => Promise<Document[]>;
  deleteDocument: (docId: string) => Promise<void>;
}

const SpreadsheetContext = createContext<SpreadsheetContextType | undefined>(undefined);

export function SpreadsheetProvider({
  children,
  documentId,
}: {
  children: React.ReactNode;
  documentId?: string;
}) {
  const { user } = useAuth();
  const [document, setDocument] = useState<Document | null>(null);
  const [isLoading, setIsLoading] = useState(!!documentId);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'idle' });
  const [presences, setPresences] = useState<Presence[]>([]);

  const unsubscribeRef = useRef<Unsubscribe | null>(null);
  const presenceUnsubscribeRef = useRef<Unsubscribe | null>(null);

  const requireFirebase = useCallback(() => {
    if (!db || !rtdb) {
      throw new Error(firebaseError || 'Firebase is not configured for this environment');
    }
    return { db, rtdb };
  }, []);

  // Subscribe to document changes
  useEffect(() => {
    if (!documentId || !user || !db) {
      setIsLoading(false);
      if (documentId && user && firebaseError) {
        setSyncStatus({ state: 'error', error: firebaseError });
      }
      return;
    }

    const dbInstance = db;

    setIsLoading(true);
    const docRef = doc(dbInstance, 'documents', documentId);

    const unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as Document;
          setDocument(data);
          setSyncStatus({ state: 'synced', lastSync: Date.now() });
        }
        setIsLoading(false);
      },
      (error) => {
        console.error('Error subscribing to document:', error);
        setSyncStatus({ state: 'error', error: error.message });
        setIsLoading(false);
      }
    );

    unsubscribeRef.current = unsubscribe;
    return () => unsubscribe();
  }, [documentId, user]);

  // Subscribe to presence updates
  useEffect(() => {
    console.log('🔍 Presence subscription effect triggered:', { documentId, hasUser: !!user, hasRtdb: !!rtdb });
    
    if (!documentId || !user || !rtdb) {
      console.warn('⚠️ Missing requirements for presence subscription:', { documentId, user: !!user, rtdb: !!rtdb });
      return;
    }

    const rtdbInstance = rtdb;

    const presenceRef = ref(rtdbInstance, `documents/${documentId}/presence`);

    console.log('🔗 Subscribing to presence at path:', `documents/${documentId}/presence`);

    const unsubscribe = onValue(presenceRef, (snapshot) => {
      const presenceData = snapshot.val();
      const presenceArray: Presence[] = [];

      console.log('📡 Presence data received:', presenceData);
      console.log('👤 Current user ID:', user.id);

      if (presenceData) {
        Object.values(presenceData).forEach((presence: any) => {
          console.log('👥 Processing presence:', presence);
          if (presence.userId !== user.id) {
            presenceArray.push(presence);
          } else {
            console.log('⏭️ Skipping own presence');
          }
        });
      } else {
        console.log('❌ No presence data found in Firebase');
      }

      console.log('✅ Final presences array:', presenceArray);
      setPresences(presenceArray);
    }, (error) => {
      console.error('❌ Error subscribing to presence:', error);
    });

    presenceUnsubscribeRef.current = unsubscribe;
    return () => unsubscribe();
  }, [documentId, user]);

  // Update presence when user is active
  useEffect(() => {
    console.log('🔍 Presence effect triggered:', { documentId, hasUser: !!user, hasRtdb: !!rtdb });
    
    if (!documentId || !user || !rtdb) {
      console.warn('⚠️ Missing requirements for presence:', { documentId, user: !!user, rtdb: !!rtdb });
      return;
    }

    const rtdbInstance = rtdb;

    const presenceRef = ref(rtdbInstance, `documents/${documentId}/presence/${user.id}`);
    const presence: Presence = {
      userId: user.id,
      documentId,
      displayName: user.displayName,
      color: user.color,
      lastSeen: Date.now(),
    };

    console.log('🔵 Setting presence for user:', presence);
    set(presenceRef, presence).then(() => {
      console.log('✅ Presence written successfully');
    }).catch((error) => {
      console.error('❌ Failed to write presence:', error);
    });

    // Keep-alive: update presence every 5 seconds
    const interval = setInterval(() => {
      console.log('💓 Keep-alive update for:', user.displayName);
      set(presenceRef, { ...presence, lastSeen: Date.now() });
    }, 5000);

    return () => {
      console.log('🔴 Removing presence for:', user.displayName);
      clearInterval(interval);
      remove(presenceRef);
      if (presenceUnsubscribeRef.current) {
        off(presenceRef);
      }
    };
  }, [documentId, user]);

  const updateCell = useCallback(
    async (row: number, column: number, value: string, formula?: string) => {
      if (!document || !user) return;
      const services = requireFirebase();

      setSyncStatus({ state: 'syncing' });

      try {
        const cellKey = getCellKey(row, column);
        const cell: Cell = {
          value,
          lastModifiedBy: user.id,
          lastModifiedAt: Date.now(),
          version: (document.cells[cellKey]?.version || 0) + 1,
        };

        // Only add formula field if it exists
        if (formula) {
          cell.formula = formula;
        }

        // Evaluate formula if present
        if (formula) {
          const result = evaluateFormula(formula, row, column, document.cells);
          cell.rawValue = result instanceof Error ? value : result;
        } else {
          const num = parseFloat(value);
          cell.rawValue = isNaN(num) ? value : num;
        }

        const docRef = doc(services.db, 'documents', document.id);
        const updatePayload: any = {};
        updatePayload[`cells.${cellKey}`] = cell;
        updatePayload['updatedAt'] = Timestamp.now();

        await updateDoc(docRef, updatePayload);

        setSyncStatus({ state: 'synced', lastSync: Date.now() });
      } catch (error) {
        console.error('Error updating cell:', error);
        setSyncStatus({
          state: 'error',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    },
    [document, requireFirebase, user]
  );

  const updateCellFormatting = useCallback(
    async (row: number, column: number, formatting: { color?: string; bold?: boolean; italic?: boolean }) => {
      if (!document || !user) return;
      const services = requireFirebase();

      setSyncStatus({ state: 'syncing' });

      try {
        const cellKey = getCellKey(row, column);
        const existingCell = document.cells[cellKey];

        // Preserve existing cell data or create new cell
        const cell: Cell = existingCell
          ? {
              ...existingCell,
              lastModifiedBy: user.id,
              lastModifiedAt: Date.now(),
              version: (existingCell.version || 0) + 1,
            }
          : {
              value: '',
              lastModifiedBy: user.id,
              lastModifiedAt: Date.now(),
              version: 1,
            };

        // Update formatting properties if provided
        if (formatting.color !== undefined) {
          cell.color = formatting.color;
        }
        if (formatting.bold !== undefined) {
          cell.bold = formatting.bold;
        }
        if (formatting.italic !== undefined) {
          cell.italic = formatting.italic;
        }

        const docRef = doc(services.db, 'documents', document.id);
        const updatePayload: any = {};
        updatePayload[`cells.${cellKey}`] = cell;
        updatePayload['updatedAt'] = Timestamp.now();

        await updateDoc(docRef, updatePayload);

        setSyncStatus({ state: 'synced', lastSync: Date.now() });
      } catch (error) {
        console.error('Error updating cell formatting:', error);
        setSyncStatus({
          state: 'error',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    },
    [document, requireFirebase, user]
  );

  const createDocument = useCallback(
    async (title: string): Promise<string> => {
      if (!user) throw new Error('User not authenticated');
      const services = requireFirebase();

      const newDoc: Document = {
        id: `doc_${Date.now()}`,
        title,
        ownerId: user.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        cells: {},
        collaborators: [user.id],
        public: false,
      };

      const docRef = doc(services.db, 'documents', newDoc.id);
      await setDoc(docRef, {
        ...newDoc,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      return newDoc.id;
    },
    [requireFirebase, user]
  );

  const getDocuments = useCallback(async (): Promise<Document[]> => {
    if (!user) return [];
    const services = requireFirebase();

    const q = query(
      collection(services.db, 'documents'),
      where('collaborators', 'array-contains', user.id)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => doc.data() as Document);
  }, [requireFirebase, user]);

  const deleteDocument = useCallback(
    async (docId: string) => {
      if (!document || document.id !== docId || document.ownerId !== user?.id) {
        throw new Error('Not authorized to delete this document');
      }
      const services = requireFirebase();

      const docRef = doc(services.db, 'documents', docId);
      await updateDoc(docRef, { deleted: true });
    },
    [document, requireFirebase, user]
  );

  return (
    <SpreadsheetContext.Provider
      value={{
        document,
        isLoading,
        syncStatus,
        presences,
        updateCell,
        updateCellFormatting,
        createDocument,
        getDocuments,
        deleteDocument,
      }}
    >
      {children}
    </SpreadsheetContext.Provider>
  );
}

export function useSpreadsheet() {
  const context = useContext(SpreadsheetContext);
  if (context === undefined) {
    throw new Error('useSpreadsheet must be used within a SpreadsheetProvider');
  }
  return context;
}
