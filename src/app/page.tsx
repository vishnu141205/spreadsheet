'use client';

import { useAuth } from '@/store/auth-context';
import { SpreadsheetProvider } from '@/store/spreadsheet-context';
import { Dashboard } from '@/components/dashboard/dashboard';
import { AuthForm } from '@/components/auth/auth-form';

export default function Home() {
  const { user, isLoading } = useAuth();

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
    <SpreadsheetProvider>
      <Dashboard />
    </SpreadsheetProvider>
  );
}
