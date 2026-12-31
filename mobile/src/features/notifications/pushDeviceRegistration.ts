import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { api } from '@/lib/api';

interface DeviceRegistrationResponse {
  device: {
    id: string;
    platform: 'android';
    lastRegisteredAt: string;
  };
}

let registeredUserId: string | null = null;
let registeredDeviceId: string | null = null;
let registrationInFlight: Promise<void> | null = null;

export async function registerCurrentAndroidDevice(userId: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  const task = registerCurrentAndroidDeviceInternal(userId);
  registrationInFlight = task;
  try {
    await task;
  } finally {
    if (registrationInFlight === task) registrationInFlight = null;
  }
}

export async function registerAndroidDeviceToken(userId: string, token: string): Promise<void> {
  if (Platform.OS !== 'android' || !token.trim()) return;
  const task = registerToken(userId, token.trim());
  registrationInFlight = task;
  try {
    await task;
  } finally {
    if (registrationInFlight === task) registrationInFlight = null;
  }
}

export async function unregisterCurrentDevice(userId: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await registrationInFlight;
  } catch {
    // Continue: registration may fail when permission or Firebase setup is unavailable.
  }
  if (!registeredDeviceId || registeredUserId !== userId) return;
  const id = registeredDeviceId;
  await api.delete(`/device-tokens/${id}`);
  registeredDeviceId = null;
  registeredUserId = null;
}

async function registerCurrentAndroidDeviceInternal(userId: string): Promise<void> {
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Insurance Manager',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#2159D1',
  });

  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') permission = await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') return;

  const nativeToken = await Notifications.getDevicePushTokenAsync();
  await registerToken(userId, nativeToken.data);
}

async function registerToken(userId: string, token: string): Promise<void> {
  const { data } = await api.post<DeviceRegistrationResponse>('/device-tokens', { token, platform: 'android' });
  registeredUserId = userId;
  registeredDeviceId = data.device.id;
}
