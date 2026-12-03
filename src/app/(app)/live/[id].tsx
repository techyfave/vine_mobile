import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { fetchIngest, useEndLive, useLiveRoom } from '@/features/live/api';
import { LiveInteraction } from '@/features/live/chat';
import { serviceWhen } from '@/features/live/components';
import { useLiveRealtime, useLiveSocket } from '@/features/live/socket';
import { NotesCard, PrayerCard, ResponsesCard, VisitorCard } from '@/features/live/widgets';
import { GIVING_ENABLED } from '@/config';
import { trackEvent } from '@/lib/events';
import { routes } from '@/lib/routes';
import { AppText, Button, Card } from '@/ui/components';
import { colors, fonts, radius, space } from '@/ui/theme';

/** One service: the live stream while it's on, the replay afterwards, details otherwise. */
export default function LiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = useLiveRoom(id);
  const endLive = useEndLive();
  const [ingest, setIngest] = useState<{ rtmps_url: string; stream_key: string } | null>(null);
  const [ingestBusy, setIngestBusy] = useState(false);
  const r = room.data;

  // Chat and reactions only exist while the service is on the air.
  const interactive = Boolean(
    r?.status === 'live' && (r.widgets.includes('chat') || r.widgets.includes('reactions')),
  );
  const rt = useLiveRealtime(id, interactive && Boolean(r?.widgets.includes('chat')));
  const socket = useLiveSocket(id, interactive, rt.handleEvent);

  // Count the open once per room, at the status the viewer first landed on.
  const tracked = useRef(false);
  useEffect(() => {
    if (r && !tracked.current) {
      tracked.current = true;
      if (r.status === 'live') trackEvent('live_opened', { room: r.id });
      else if (r.status === 'ended' && r.replay_url) trackEvent('replay_opened', { room: r.id });
    }
  }, [r]);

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
            ● Live now{rt.stats?.viewers || r.peak_viewers ? ` · ${rt.stats?.viewers ?? r.peak_viewers} watching` : ''}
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

      {interactive ? (
        <LiveInteraction
          showChat={r.widgets.includes('chat')}
          showReactions={r.widgets.includes('reactions')}
          reactionKinds={r.reaction_kinds}
          messages={rt.messages}
          stats={rt.stats}
          status={socket.status}
          sendError={rt.sendError}
          onSendChat={(body) => {
            rt.sendChat(body, socket.send, socket.status === 'open').catch((err) =>
              Alert.alert("Couldn't send", errorMessage(err)),
            );
          }}
          onReact={(kind) => rt.sendReaction(kind, socket.send, socket.status === 'open')}
        />
      ) : null}

      {GIVING_ENABLED && r.widgets.includes('give') && r.can_give && r.status !== 'ended' ? (
        <Button title={`Give to ${r.page.name}`} variant="outline" onPress={() => router.push(routes.give(r.page.slug, r.id))} />
      ) : null}

      {r.widgets.includes('prayer') && r.status !== 'ended' ? <PrayerCard room={r} /> : null}
      {r.widgets.includes('sermon_notes') ? <NotesCard room={r} /> : null}
      {r.widgets.includes('visitor_form') && r.status !== 'ended' ? <VisitorCard room={r} /> : null}
      {r.can_view_responses ? <ResponsesCard room={r} /> : null}

      {r.can_manage ? <ManageCard room={r} ingest={ingest} ingestBusy={ingestBusy} onIngest={showIngest} onEnd={confirmEnd} ending={endLive.isPending} /> : null}
    </ScrollView>
  );

  async function showIngest() {
    setIngestBusy(true);
    try {
      setIngest(await fetchIngest(id));
    } catch (err) {
      Alert.alert('Encoder details unavailable', errorMessage(err));
    } finally {
      setIngestBusy(false);
    }
  }

  function confirmEnd() {
    Alert.alert('End the service?', 'The stream stops for everyone watching. The replay will appear here when it’s ready.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End service',
        style: 'destructive',
        onPress: () => id && endLive.mutate(id, { onError: (err) => Alert.alert("Couldn't end the service", errorMessage(err)) }),
      },
    ]);
  }
}

/** Edit, encoder details and ending — only for people who manage the Page's services. */
function ManageCard({
  room,
  ingest,
  ingestBusy,
  ending,
  onIngest,
  onEnd,
}: {
  room: NonNullable<ReturnType<typeof useLiveRoom>['data']>;
  ingest: { rtmps_url: string; stream_key: string } | null;
  ingestBusy: boolean;
  ending: boolean;
  onIngest: () => void;
  onEnd: () => void;
}) {
  return (
    <Card style={{ gap: space.md }}>
      <AppText variant="heading">Running the service</AppText>
      {room.status !== 'ended' ? (
        <>
          <Button title="Encoder details" variant="outline" size="sm" loading={ingestBusy} onPress={onIngest} />
          {ingest ? (
            <View style={{ gap: space.xs }}>
              <AppText variant="caption" color={colors.textMuted}>
                Server (RTMPS)
              </AppText>
              <AppText selectable>{ingest.rtmps_url}</AppText>
              <AppText variant="caption" color={colors.textMuted} style={{ marginTop: space.xs }}>
                Stream key
              </AppText>
              <AppText selectable>{ingest.stream_key}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Paste these into the encoder (OBS, StreamYard, the church’s usual tool). The service goes live
                automatically once video starts flowing.
              </AppText>
            </View>
          ) : null}
          <Button
            title="Edit details"
            variant="outline"
            size="sm"
            onPress={() => router.push(routes.pageLiveForm(room.page.slug, room.id))}
          />
        </>
      ) : null}
      {room.status === 'live' ? <Button title="End the service" variant="danger" size="sm" loading={ending} onPress={onEnd} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', backgroundColor: colors.background, flex: 1, justifyContent: 'center', padding: space.lg },
  pageLink: { fontFamily: fonts.medium },
  video: { aspectRatio: 16 / 9, backgroundColor: colors.ink, borderRadius: radius.lg, width: '100%' },
  videoEmpty: { alignItems: 'center', justifyContent: 'center' },
});
