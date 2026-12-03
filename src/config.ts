import Constants from 'expo-constants';

/**
 * API base URL, in order of preference:
 * 1. EXPO_PUBLIC_API_URL (set per environment, e.g. in EAS env vars for preview/production builds).
 * 2. In development: the same computer that serves the app (Metro), on port 8000. A phone on the
 *    same Wi-Fi then reaches the local API with no setup, because "localhost" on a phone is the phone.
 * 3. app.json `extra.apiUrl`: the staging API. Release builds and over-the-air updates (EAS Update)
 *    fall back to this, because build-profile env vars in eas.json don't apply to updates.
 */
function devServerApiUrl(): string | undefined {
  if (!__DEV__) return undefined;
  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.1.20:8081"
  const host = hostUri?.split(':')[0];
  return host ? `http://${host}:8000` : undefined;
}

export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ||
  devServerApiUrl() ||
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ||
  'http://localhost:8000';

/**
 * Realtime (WebSocket) base URL, same precedence as API_URL. The realtime process is a separate
 * ASGI service (Dockerfile `realtime` command), so it has its own host — derive it, never assume
 * the API origin can answer WebSockets.
 */
function devServerRealtimeUrl(): string | undefined {
  if (!__DEV__) return undefined;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `ws://${host}:8001` : undefined;
}

export const REALTIME_URL: string =
  process.env.EXPO_PUBLIC_REALTIME_URL ||
  devServerRealtimeUrl() ||
  (Constants.expoConfig?.extra?.realtimeUrl as string | undefined) ||
  'ws://localhost:8001';

/**
 * Giving ships release-gated: the screens exist but stay hidden until the flag flips
 * (EXPO_PUBLIC_GIVING_ENABLED at build time, or app.json extra for published updates).
 */
export const GIVING_ENABLED: boolean =
  process.env.EXPO_PUBLIC_GIVING_ENABLED === 'true' ||
  Boolean(Constants.expoConfig?.extra?.givingEnabled);
