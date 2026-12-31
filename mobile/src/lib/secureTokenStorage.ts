import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const accessTokenKey = 'insurance-manager.access-token';
// Web preview is intentionally session-only. Never persist auth tokens in browser storage.
let webSessionToken: string | null = null;

export function getAccessToken(): Promise<string | null> {
  if (Platform.OS === 'web') return Promise.resolve(webSessionToken);
  return SecureStore.getItemAsync(accessTokenKey);
}

export function saveAccessToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    webSessionToken = token;
    return Promise.resolve();
  }
  return SecureStore.setItemAsync(accessTokenKey, token);
}

export function clearAccessToken(): Promise<void> {
  if (Platform.OS === 'web') {
    webSessionToken = null;
    return Promise.resolve();
  }
  return SecureStore.deleteItemAsync(accessTokenKey);
}
