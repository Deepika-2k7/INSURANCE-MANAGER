import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Href, useRouter } from 'expo-router';
import { useAuth } from '@/features/auth/AuthProvider';
import { registerAndroidDeviceToken, registerCurrentAndroidDevice } from './pushDeviceRegistration';

type NotificationDestination = '/payments' | '/policies' | '/notifications';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function destinationFor(response: Notifications.NotificationResponse): NotificationDestination {
  const data = response.notification.request.content.data;
  const type = typeof data?.type === 'string' ? data.type : '';
  if (type === 'PAYMENT_CONFIRMATION') return '/payments';
  if (type.startsWith('PREMIUM_')) return '/policies';
  return '/notifications';
}

function responseKey(response: Notifications.NotificationResponse): string {
  return `${response.notification.request.identifier}:${response.actionIdentifier}`;
}

export function PushNotificationCoordinator() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [pendingDestination, setPendingDestination] = useState<NotificationDestination | null>(null);
  const handledResponse = useRef('');

  useEffect(() => {
    if (Platform.OS !== 'android' || !user) return undefined;
    let active = true;
    const register = (token?: Notifications.DevicePushToken) => {
      const operation = token
        ? registerAndroidDeviceToken(user.id, token.data)
        : registerCurrentAndroidDevice(user.id);
      void operation.catch(() => {
        // Token registration is best effort. The in-app notification APIs remain available.
      });
    };
    register();
    const subscription = Notifications.addPushTokenListener((token) => {
      if (active) register(token);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [user]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    function handleResponse(response: Notifications.NotificationResponse) {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const key = responseKey(response);
      if (handledResponse.current === key) return;
      handledResponse.current = key;
      setPendingDestination(destinationFor(response));
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handleResponse(response);
    }).catch(() => undefined);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!user || isLoading || !pendingDestination) return;
    router.push(pendingDestination as Href);
    setPendingDestination(null);
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  }, [isLoading, pendingDestination, router, user]);

  return null;
}
