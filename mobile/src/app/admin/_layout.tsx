import { Redirect, Stack } from 'expo-router';
import { LoadingView } from '@/features/auth/LoadingView';
import { useAuth } from '@/features/auth/AuthProvider';
import { canAccessAdministrativeFeatures } from '@/features/auth/permissions';

export default function AdminLayout() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingView />;
  if (!user) return <Redirect href="/login" />;
  if (!canAccessAdministrativeFeatures(user.role)) return <Redirect href="/dashboard" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
