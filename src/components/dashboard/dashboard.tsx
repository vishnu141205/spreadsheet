'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/store/auth-context';
import { useSpreadsheet } from '@/store/spreadsheet-context';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Document } from '@/types';

export function Dashboard() {
  const { user, signOutUser } = useAuth();
  const { createDocument, getDocuments } = useSpreadsheet();
  const router = useRouter();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const formatDate = (timestamp: any) => {
    try {
      if (timestamp && typeof timestamp.toDate === 'function') {
        // Firestore Timestamp
        return timestamp.toDate().toLocaleDateString();
      } else if (typeof timestamp === 'number') {
        // Unix timestamp
        return new Date(timestamp).toLocaleDateString();
      } else if (timestamp instanceof Date) {
        return timestamp.toLocaleDateString();
      } else {
        return 'Unknown date';
      }
    } catch {
      return 'Invalid date';
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const loadDocuments = async () => {
    try {
      setLoading(true);
      const docs = await getDocuments();
      setDocuments(docs);
    } catch (error) {
      console.error('Failed to load documents:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDocument = async () => {
    const title = prompt('Enter document name:');
    if (!title) return;

    try {
      setCreating(true);
      const docId = await createDocument(title);
      router.push(`/editor/${docId}`);
    } catch (error) {
      console.error('Failed to create document:', error);
      alert('Failed to create document');
    } finally {
      setCreating(false);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Spreadsheet</h1>
            <p className="mt-1 text-sm text-gray-600">Welcome, {user.displayName}</p>
          </div>
          <button
            onClick={signOutUser}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
        {/* Create Button */}
        <div className="mb-8">
          <button
            onClick={handleCreateDocument}
            disabled={creating}
            className="inline-flex items-center px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <span className="mr-2">+</span>
            {creating ? 'Creating...' : 'New Document'}
          </button>
        </div>

        {/* Documents Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-gray-500">Loading documents...</div>
          </div>
        ) : documents.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500 text-lg">No documents yet</p>
            <p className="text-gray-400 mt-2">Create one to get started</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {documents.map((doc) => (
              <Link
                key={doc.id}
                href={`/editor/${doc.id}`}
                className="bg-white rounded-lg shadow hover:shadow-md transition p-6 cursor-pointer border border-gray-200 hover:border-indigo-300"
              >
                <h3 className="text-lg font-semibold text-gray-900 truncate">
                  {doc.title}
                </h3>
                <p className="mt-2 text-sm text-gray-600">
                  Modified {formatDate(doc.updatedAt)}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {doc.collaborators.length} collaborator{doc.collaborators.length !== 1 ? 's' : ''}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
