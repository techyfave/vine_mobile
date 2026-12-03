import { router } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';

import { useLiveFeed } from '@/features/live/api';
import { LiveCard } from '@/features/live/components';
import { icons } from '@/ui/assets';
import { AppText, Card, RingButton, Skeleton } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';
import { ScreenTitle } from '@/ui/TopBar';

/** Services from the Pages you follow or belong to: live now, coming up, and replays. */
export default function Watch() {
  const live = useLiveFeed('live');
  const upcoming = useLiveFeed('upcoming');
  const past = useLiveFeed('past');
  const loading = live.isLoading || upcoming.isLoading || past.isLoading;
  const refetch = () => {
    live.refetch();
    upcoming.refetch();
    past.refetch();
  };
  const nothingScheduled = live.data && !live.data.length && !upcoming.data?.length && !past.data?.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenTitle
        title="Watch"
        right={<RingButton icon={icons.search} label="Search" onPress={() => router.push('/search')} />}
      />
      <ScrollView
        contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: space.xxxl }}
        refreshControl={
          <RefreshControl
            refreshing={!loading && (live.isRefetching || upcoming.isRefetching || past.isRefetching)}
            onRefresh={refetch}
            tintColor={colors.primary}
          />
        }
      >
        {loading ? (
          <View style={{ gap: space.sm }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={96} round={radius.lg} />
            ))}
          </View>
        ) : (
          <>
            {live.data?.length ? <Section title="Live now" rooms={live.data} /> : null}
            {upcoming.data?.length ? <Section title="Coming up" rooms={upcoming.data} /> : null}
            {past.data?.length ? <Section title="Watch again" rooms={past.data} /> : null}
            {nothingScheduled ? (
              <Card style={{ alignItems: 'center', gap: space.sm }}>
                <AppText variant="heading">Nothing on yet</AppText>
                <AppText color={colors.textMuted} style={{ textAlign: 'center' }}>
                  When a Page you follow goes live or plans a service, it will show up here.
                </AppText>
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title, rooms }: { title: string; rooms: ReturnType<typeof useLiveFeed>['data'] }) {
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="heading">{title}</AppText>
      {rooms?.map((room) => <LiveCard key={room.id} room={room} />)}
    </View>
  );
}
