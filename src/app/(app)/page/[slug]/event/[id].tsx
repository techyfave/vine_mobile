import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { errorMessage } from '@/api/errors';
import { can, useDeleteEvent, useEvent, usePage, usePageMe } from '@/features/pages/api';
import { eventWhen, isHappeningNow, PageRow } from '@/features/pages/components';
import { routes } from '@/lib/routes';
import { AppText, Button, Card } from '@/ui/components';
import { enter } from '@/ui/motion';
import { colors, radius, space } from '@/ui/theme';

/** One event: when, where, the stream link, and edit/delete for people who manage the Page's events. */
export default function EventScreen() {
  const { slug, id } = useLocalSearchParams<{ slug: string; id: string }>();
  const event = useEvent(slug, id);
  const page = usePage(slug);
  const me = usePageMe(slug);
  const remove = useDeleteEvent(slug);
  const manages = can(me.data, 'events.manage');
  const e = event.data;

  if (!e) {
    return event.isError ? (
      <AppText color={colors.textMuted} style={{ textAlign: 'center', marginTop: space.xl }}>
        This event isn&apos;t available.
      </AppText>
    ) : (
      <ActivityIndicator color={colors.primary} style={{ marginTop: space.xl }} />
    );
  }

  const live = isHappeningNow(e);
  const confirmDelete = () =>
    Alert.alert(`Delete "${e.title}"?`, 'It will be removed from the Page. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(e.id, {
            onSuccess: () => router.back(),
            onError: (err) => Alert.alert("Couldn't delete", errorMessage(err)),
          }),
      },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: space.xxxl }}>
      <Stack.Screen options={{ title: 'Event' }} />
      <Animated.View entering={enter.rise()} style={styles.hero}>
        {live ? (
          <View style={styles.livePill}>
            <AppText variant="caption" color={colors.ink}>
              ● Happening now
            </AppText>
          </View>
        ) : null}
        <AppText variant="title" color={colors.white}>
          {e.title}
        </AppText>
        <AppText color={colors.inkMuted}>{eventWhen(e)}</AppText>
        {e.is_online || e.location ? (
          <AppText color={colors.inkMuted}>{[e.is_online ? 'Online' : '', e.location].filter(Boolean).join(' · ')}</AppText>
        ) : null}
      </Animated.View>

      {e.stream_link ? (
        <Button title={live ? 'Watch now' : 'Open stream link'} variant="accent" onPress={() => Linking.openURL(e.stream_link)} />
      ) : null}

      {e.description ? (
        <Card>
          <AppText>{e.description}</AppText>
        </Card>
      ) : null}

      {page.data ? <PageRow page={page.data} subtitle="Hosted by" /> : null}

      {manages ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button style={{ flex: 1 }} title="Edit" variant="outline" onPress={() => router.push(routes.pageEventForm(slug, e.id))} />
          <Button style={{ flex: 1 }} title="Delete" variant="danger" loading={remove.isPending} onPress={confirmDelete} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.ink, borderRadius: radius.xl, padding: space.lg, gap: space.sm },
  livePill: { alignSelf: 'flex-start', backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 },
});
