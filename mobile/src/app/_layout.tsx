import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { PushNotificationCoordinator } from '@/features/notifications/PushNotificationCoordinator';

export default function RootLayout() {
  return (
    <AuthProvider>
      <PushNotificationCoordinator />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F6F8FC' } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
        <Stack.Screen name="admin" />
      </Stack>
      <StatusBar style="dark" />
    </AuthProvider>
  );
}
