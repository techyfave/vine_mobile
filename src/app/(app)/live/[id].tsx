import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { useLiveRoom } from '@/features/live/api';
import { serviceWhen } from '@/features/live/components';
import { routes } from '@/lib/routes';
import { AppText, Card } from '@/ui/components';
import { colors, fonts, radius, space } from '@/ui/theme';

/** One service: the live stream while it's on, the replay afterwards, details otherwise. */
export default function LiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = useLiveRoom(id);
  const r = room.data;

  const source = useMemo(() => {
    const uri = r?.status === 'live' ? r.playback_url : r?.status === 'ended' ? r.replay_url : null;
    return uri ? { uri, contentType: 'hls' as const } : null;
  }, [r?.status, r?.playback_url, r?.replay_url]);
  const player = useVideoPlayer(source, (p) => {
    if (source) p.play();
  });

  if (!r) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Watch' }} />
        {room.isError ? (
          <AppText color={colors.textMuted} style={{ textAlign: 'center' }}>
            This service isn&apos;t available.
          </AppText>
        ) : (
          <ActivityIndicator color={colors.primary} />
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: space.xxxl }}
    >
      <Stack.Screen options={{ title: r.status === 'ended' ? 'Replay' : 'Live' }} />
      {source ? (
        <VideoView
          player={player}
          style={styles.video}
          contentFit="contain"
          nativeControls
          allowsPictureInPicture
          fullscreenOptions={{ enable: true }}
        />
      ) : (
        <View style={[styles.video, styles.videoEmpty]}>
          <AppText color={colors.inkMuted}>
            {r.status === 'ended' ? 'The replay is being prepared' : 'The stream hasn’t started yet'}
          </AppText>
        </View>
      )}

      <View style={{ gap: space.xs }}>
        {r.status === 'live' ? (
          <AppText variant="caption" color={colors.lift}>
            ● Live now{r.peak_viewers ? ` · ${r.peak_viewers} watching` : ''}
          </AppText>
        ) : null}
        <AppText variant="title">{r.title}</AppText>
        <AppText variant="caption" color={colors.textMuted}>
          {[r.page.name, serviceWhen(r)].filter(Boolean).join(' · ')}
        </AppText>
      </View>

      {r.description ? (
        <Card>
          <AppText>{r.description}</AppText>
        </Card>
      ) : null}

      <AppText
        variant="bodyBold"
        color={colors.link}
        onPress={() => router.push(routes.page(r.page.slug))}
        style={styles.pageLink}
      >
        {r.page.name} →
      </AppText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', backgroundColor: colors.background, flex: 1, justifyContent: 'center', padding: space.lg },
  pageLink: { fontFamily: fonts.medium },
  video: { aspectRatio: 16 / 9, backgroundColor: colors.ink, borderRadius: radius.lg, width: '100%' },
  videoEmpty: { alignItems: 'center', justifyContent: 'center' },
});
