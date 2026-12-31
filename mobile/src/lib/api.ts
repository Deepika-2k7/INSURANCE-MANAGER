import axios from 'axios';
import { getAccessToken } from './secureTokenStorage';

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = null;
  };
}

const configuredBaseUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const normalizedConfiguredBaseUrl = configuredBaseUrl?.replace(/\/+$/, '');
export const API_BASE_URL = normalizedConfiguredBaseUrl
  ? /\/api$/i.test(normalizedConfiguredBaseUrl) ? normalizedConfiguredBaseUrl : `${normalizedConfiguredBaseUrl}/api`
  : 'http://10.0.2.2:4000/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401 && error.config?.headers?.Authorization) {
    const sentAuthorization = String(error.config.headers.Authorization);
    const currentToken = await getAccessToken().catch(() => null);
    if (currentToken && sentAuthorization === `Bearer ${currentToken}`) unauthorizedHandler?.();
  }
  return Promise.reject(error);
});
