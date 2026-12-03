import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { Platform } from 'react-native';

import { api } from '@/api/client';

import { appVersion, getInstallationId } from './device';
import { routes } from './routes';

/**
 * Ask for notification permission and register this installation's Expo push token.
 * Safe to call on every launch: the backend registration is idempotent.
 * Needs a development build (not Expo Go) and an EAS projectId in app.json.
 */
export async function registerForPush(): Promise<boolean> {
  if (!Device.isDevice || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return false;

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') return false;

  const projectId = (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) || undefined;
  if (!projectId) return false;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

  const res = await api.PUT('/api/v1/auth/push-devices/', {
    body: {
      installation_id: await getInstallationId(),
      token,
      platform: Platform.OS,
      app_version: appVersion,
      locale: Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 20),
    },
  });
  return res.response.ok;
}

export async function unregisterPushDevice(): Promise<void> {
  const installationId = await getInstallationId();
  await api.DELETE('/api/v1/auth/push-devices/{installation_id}/', {
    params: { path: { installation_id: installationId } },
  });
}

/**
 * Where a push should open. The backend sends typed routing info, never a path
 * (see _push_data in core/services/notification_service.py). Anything we can't
 * map lands on the notifications list, which already knows how to open each row.
 */
function routeFor(data: Record<string, unknown>): Href {
  const get = (key: string) => (typeof data[key] === 'string' ? (data[key] as string) : null);
  const liveRoom = get('live_room_id');
  if (liveRoom) return routes.live(liveRoom);
  const post = get('post_id');
  if (post) return { pathname: '/post/[id]', params: { id: post } } as Href;
  const page = get('page_slug');
  if (page) return routes.page(page);
  return '/notifications';
}

/**
 * Open the screen a notification points at when it's tapped — both while the app is
 * running and when a tap cold-starts it. Returns a cleanup for the listener.
 */
export function listenForPushTaps(): () => void {
  const open = (response: Notifications.NotificationResponse | null) => {
    if (response) router.push(routeFor(response.notification.request.content.data as Record<string, unknown>));
  };
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  // The notification that cold-started the app never fires the listener.
  void Notifications.getLastNotificationResponseAsync().then((res) => {
    if (res) {
      open(res);
      void Notifications.clearLastNotificationResponseAsync();
    }
  });
  return () => sub.remove();
}
