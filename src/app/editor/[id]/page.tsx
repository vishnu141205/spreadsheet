'use client';

import { use } from 'react';
import { useAuth } from '@/store/auth-context';
import { SpreadsheetProvider } from '@/store/spreadsheet-context';
import { SpreadsheetEditor } from '@/components/editor/spreadsheet-editor';
import { AuthForm } from '@/components/auth/auth-form';

interface EditorPageProps {
  params: Promise<{ id: string }>;
}

export default function EditorPage({ params }: EditorPageProps) {
  const { user, isLoading } = useAuth();
  
  // Unwrap params Promise using React.use()
  const { id: docId } = use(params);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthForm />;
  }

  return (
    <SpreadsheetProvider documentId={docId}>
      <SpreadsheetEditor />
    </SpreadsheetProvider>
  );
}
