import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { LiveRoom } from '@/features/live/api';
import { Chip } from '@/features/pages/components';
import { routes } from '@/lib/routes';
import { AppText, Card, PressableScale } from '@/ui/components';
import { formatTime } from '@/ui/DateTimeField';
import { colors, space } from '@/ui/theme';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Sun 7 Dec · 9:00 AM" for whatever time the service has (scheduled, started or ended). */
export function serviceWhen(room: Pick<LiveRoom, 'scheduled_at' | 'started_at' | 'ended_at'>): string {
  const iso = room.scheduled_at ?? room.started_at ?? room.ended_at;
  if (!iso) return '';
  const d = new Date(iso);
  return `${WEEKDAY[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]} · ${formatTime(d)}`;
}

/** One service in a list: status, title, hosting Page. */
export function LiveCard({ room }: { room: LiveRoom }) {
  const label = room.status === 'live' ? 'Live now' : room.status === 'ended' ? 'Replay' : 'Upcoming';
  const when = serviceWhen(room);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${room.title}, ${label}${when ? `, ${when}` : ''}`}
      onPress={() => router.push(routes.live(room.id))}
    >
      <Card style={styles.card}>
        <View style={styles.head}>
          <Chip label={room.status === 'live' ? '● Live' : label} tone={room.status === 'live' ? 'warm' : 'muted'} />
          {when ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={styles.when}>
              {when}
            </AppText>
          ) : null}
        </View>
        <AppText variant="heading" numberOfLines={2}>
          {room.title}
        </AppText>
        <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
          {room.page.name}
        </AppText>
      </Card>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs },
  head: { alignItems: 'center', flexDirection: 'row', gap: space.sm },
  when: { flexShrink: 1 },
});
