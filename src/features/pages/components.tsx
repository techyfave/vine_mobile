import { Image } from 'expo-image';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { remoteImage } from '@/lib/media';
import { routes } from '@/lib/routes';
import { timeAgo } from '@/lib/time';
import { AppText, PressableScale } from '@/ui/components';
import { formatTime } from '@/ui/DateTimeField';
import { colors, radius, space, stroke } from '@/ui/theme';

import type { Announcement, PageCard, PageEvent } from './api';

/** A Page's logo: rounded square (people are circles, organizations are squares), initials when empty. */
export function PageLogo({ uri, name, size = 44 }: { uri?: string | null; name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <View style={[styles.logo, { width: size, height: size, borderRadius: size * 0.28 }]}>
      {uri ? (
        <Image source={remoteImage(uri)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : (
        <AppText variant={size > 60 ? 'title' : 'bodyBold'} color={colors.white}>
          {initials}
        </AppText>
      )}
    </View>
  );
}

export function VerifiedMark({ size = 14 }: { size?: number }) {
  return (
    <View style={[styles.verified, { width: size + 4, height: size + 4, borderRadius: size }]} accessibilityLabel="Verified">
      <AppText variant="caption" color={colors.white} style={{ fontSize: size * 0.75, lineHeight: size }}>
        ✓
      </AppText>
    </View>
  );
}

const TYPE_LABEL: Record<string, string> = {
  church: 'Church',
  ministry: 'Ministry',
  fellowship: 'Fellowship',
  organization: 'Organization',
  creator: 'Creator',
  business: 'Business',
};

export function pageTypeLabel(type: string): string {
  return TYPE_LABEL[type] ?? 'Page';
}

function audience(page: PageCard): string {
  const count = page.has_members ? page.member_count : page.follower_count;
  const noun = page.has_members ? 'member' : 'follower';
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** A Page in a list: tap to open it. `right` holds an action (Invite, a status chip...). */
export function PageRow({ page, subtitle, right }: { page: PageCard; subtitle?: string; right?: ReactNode }) {
  return (
    <Pressable
      style={styles.row}
      onPress={() => router.push(routes.page(page.slug))}
      accessibilityRole="link"
      accessibilityLabel={page.name}
    >
      <PageLogo uri={page.logo} name={page.name} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.nameRow}>
          <AppText variant="bodyBold" numberOfLines={1} style={{ flexShrink: 1 }}>
            {page.name}
          </AppText>
          {page.is_verified ? <VerifiedMark size={12} /> : null}
        </View>
        <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
          {subtitle ?? `${pageTypeLabel(page.page_type)} · ${audience(page)}`}
        </AppText>
      </View>
      {right}
    </Pressable>
  );
}

export function Chip({ label, tone = 'muted' }: { label: string; tone?: 'muted' | 'primary' | 'warm' }) {
  const t = {
    muted: { bg: colors.cardMuted, fg: colors.primary },
    primary: { bg: colors.primary, fg: colors.white },
    warm: { bg: colors.liftSoft, fg: colors.lift },
  }[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      <AppText variant="caption" color={t.fg}>
        {label}
      </AppText>
    </View>
  );
}

/** Pill tabs (Posts / Announcements / About / Branches). Scrolls sideways when they don't fit. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }} // keep its own height inside full-screen columns
      contentContainerStyle={styles.tabs}
      accessibilityRole="tablist"
    >
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <PressableScale
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(t.key)}
            style={[styles.tab, active && styles.tabActive]}
          >
            <AppText variant="label" style={{ fontSize: 14 }} color={active ? colors.accent : colors.ink}>
              {t.label}
            </AppText>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const COLLAPSED = 6;

/** An announcement: title, text (collapsed when long), who sent it, pinned marker. */
export function AnnouncementCard({ item, onPage }: { item: Announcement; onPage: string }) {
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const fromElsewhere = item.from_page.slug !== onPage;
  return (
    <View style={styles.announcement}>
      <View style={styles.announcementHead}>
        {item.pinned ? <Chip label="Pinned" tone="warm" /> : null}
        <AppText variant="caption" color={colors.textMuted} style={{ flexShrink: 1 }} numberOfLines={1}>
          {fromElsewhere ? (
            <>
              From{' '}
              <AppText variant="caption" color={colors.link} onPress={() => router.push(routes.page(item.from_page.slug))}>
                {item.from_page.name}
              </AppText>{' '}
              ·{' '}
            </>
          ) : null}
          {timeAgo(item.created_at)}
        </AppText>
      </View>
      <AppText variant="heading">{item.title}</AppText>
      <AppText
        numberOfLines={expanded ? undefined : COLLAPSED}
        onTextLayout={(e) => !expanded && setCanExpand(e.nativeEvent.lines.length >= COLLAPSED)}
      >
        {item.body}
      </AppText>
      {!expanded && canExpand ? (
        <AppText variant="bodyBold" color={colors.link} onPress={() => setExpanded(true)}>
          read more
        </AppText>
      ) : null}
    </View>
  );
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Sun 9:00 AM – 11:00 AM", or with both dates when it runs over several days. */
export function eventWhen(e: Pick<PageEvent, 'start_datetime' | 'end_datetime'>): string {
  const start = new Date(e.start_datetime);
  const end = new Date(e.end_datetime);
  const oneDay = start.toDateString() === end.toDateString();
  const day = (d: Date) => `${WEEKDAY[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
  return oneDay
    ? `${day(start)} · ${formatTime(start)} – ${formatTime(end)}`
    : `${day(start)}, ${formatTime(start)} – ${day(end)}, ${formatTime(end)}`;
}

export function isHappeningNow(e: Pick<PageEvent, 'start_datetime' | 'end_datetime'>): boolean {
  const now = Date.now();
  return new Date(e.start_datetime).getTime() <= now && now < new Date(e.end_datetime).getTime();
}

/** An event: a date tile, title, when, and where (or "Online"). */
export function EventCard({ event, onPress }: { event: PageEvent; onPress: () => void }) {
  const start = new Date(event.start_datetime);
  const live = isHappeningNow(event);
  const where = [event.is_online ? 'Online' : '', event.location].filter(Boolean).join(' · ');
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${event.title}, ${eventWhen(event)}`} onPress={onPress} style={styles.event}>
      <View style={[styles.dateTile, live && { backgroundColor: colors.accent }]}>
        <AppText variant="caption" color={live ? colors.ink : colors.accent}>
          {MONTH_SHORT[start.getMonth()]?.toUpperCase()}
        </AppText>
        <AppText variant="title" color={live ? colors.ink : colors.white} style={{ lineHeight: 28 }}>
          {start.getDate()}
        </AppText>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {live ? (
          <AppText variant="caption" color={colors.ink}>
            ● Happening now
          </AppText>
        ) : null}
        <AppText variant="heading" numberOfLines={2}>
          {event.title}
        </AppText>
        <AppText variant="caption" color={colors.textMuted}>
          {eventWhen(event)}
        </AppText>
        {where ? (
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
            {where}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  event: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card, borderRadius: radius.xl, padding: space.md, borderWidth: stroke, borderColor: colors.outline },
  dateTile: { width: 58, height: 64, borderRadius: radius.md, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  logo: { backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  verified: { backgroundColor: colors.link, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.md, borderWidth: stroke, borderColor: colors.outline },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2, alignSelf: 'flex-start' },
  tabs: { flexDirection: 'row', gap: space.sm },
  tab: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 7, backgroundColor: colors.card, borderWidth: stroke, borderColor: colors.outline },
  tabActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  announcement: { backgroundColor: colors.card, borderRadius: radius.xl, padding: space.lg, gap: space.sm, borderWidth: stroke, borderColor: colors.outline },
  announcementHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
