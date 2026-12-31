# Insurance Manager mobile

Expo, React Native, TypeScript, and Expo Router foundation for Android.

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to the backend base URL ending in `/api`.
   - Android emulator: `http://10.0.2.2:4000/api`
   - Physical Android device: use the development machine's LAN address and ensure the device can reach it.
3. Start Expo with `npx expo start` and press `a` to open Android.

The project has a minimal bootstrap route only. Feature folders are ready for authentication, ADMIN and CLIENT dashboards, customer, policy, payment, reports, and notifications work.

`src/lib/api.ts` exports the shared Axios client and attaches the SecureStore access token to authenticated requests. `EXPO_PUBLIC_API_URL` is bundled into the mobile app and must contain only the non-secret backend URL.
