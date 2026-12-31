import { Redirect, Stack } from 'expo-router';
import { LoadingView } from '@/features/auth/LoadingView';
import { useAuth } from '@/features/auth/AuthProvider';

export default function AuthenticatedLayout() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingView />;
  if (!user) return <Redirect href="/login" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
