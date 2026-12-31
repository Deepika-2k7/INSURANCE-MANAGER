import { Redirect } from 'expo-router';
import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { LoadingView } from '@/features/auth/LoadingView';
import { useAuth } from '@/features/auth/AuthProvider';

export default function IndexRoute() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    // Route groups are URL-invisible: these are the actual login/dashboard paths.
    router.replace(user ? '/dashboard' : '/login');
  }, [isLoading, router, user]);

  return <LoadingView />;
}
