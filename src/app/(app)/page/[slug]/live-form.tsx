import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { type LiveRoom, type LiveWidget, useLiveRoom, useSaveLive } from '@/features/live/api';
import { useKeyboardHeight } from '@/lib/keyboard';
import { routes } from '@/lib/routes';
import { toApi } from '@/lib/time';
import { AppText, Button, Card, ErrorText, Input, PressableScale } from '@/ui/components';
import { DateTimeField } from '@/ui/DateTimeField';
import { colors, radius, space, stroke } from '@/ui/theme';

/** Next Sunday 10:00 — the usual service time, a sensible first guess. */
function defaultStart(): Date {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  d.setHours(10, 0, 0, 0);
  return d;
}

const WIDGETS: { slug: LiveWidget; label: string; hint: string }[] = [
  { slug: 'chat', label: 'Live chat', hint: 'Viewers can talk together during the service.' },
  { slug: 'reactions', label: 'Reactions', hint: 'Quick amen, pray and praise taps.' },
  { slug: 'prayer', label: 'Prayer requests', hint: 'People can send prayer requests to the care team or the room.' },
  { slug: 'sermon_notes', label: 'Sermon notes', hint: 'Notes and scripture people can read along.' },
  { slug: 'visitor_form', label: 'Visitor card', hint: 'Visitors can ask the church to follow up.' },
  { slug: 'give', label: 'Give', hint: 'People can give during the service.' },
];

const SLOW_MODES = [
  { label: 'Off', value: 0 },
  { label: '10s', value: 10 },
  { label: '30s', value: 30 },
  { label: '1 min', value: 60 },
];

/** Schedule a live service, or edit one (`?id=`). */
export default function LiveForm() {
  const { slug, id } = useLocalSearchParams<{ slug: string; id?: string }>();
  const existing = useLiveRoom(id);
  if (id && !existing.data) return <ActivityIndicator color={colors.primary} style={{ marginTop: space.xl }} />;
  return <Form slug={slug} room={existing.data} />;
}

function Form({ slug, room }: { slug: string; room?: LiveRoom }) {
  const save = useSaveLive(slug, room?.id);
  const keyboard = useKeyboardHeight();
  const [title, setTitle] = useState(room?.title ?? '');
  const [description, setDescription] = useState(room?.description ?? '');
  const [start, setStart] = useState(() => (room?.scheduled_at ? new Date(room.scheduled_at) : defaultStart()));
  const [enabled, setEnabled] = useState<Set<LiveWidget>>(
    () => new Set(room?.widgets?.length ? (room.widgets as LiveWidget[]) : WIDGETS.map((w) => w.slug)),
  );
  const [slowMode, setSlowMode] = useState(room?.slow_mode_seconds ?? 0);
  const [error, setError] = useState<string>();

  function toggle(slug: LiveWidget) {
    setEnabled((cur) => {
      const next = new Set(cur);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function submit() {
    setError(undefined);
    if (!title.trim()) return setError('Give the service a name.');
    save.mutate(
      {
        title: title.trim(),
        description: description.trim(),
        scheduled_at: toApi(start),
        widgets: WIDGETS.map((w) => w.slug).filter((w) => enabled.has(w)),
        slow_mode_seconds: slowMode,
      },
      {
        onSuccess: (saved) => (room ? router.back() : router.replace(routes.live(saved.id))),
        onError: (err) => setError(errorMessage(err)),
      },
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: keyboard + space.xl }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: room ? 'Edit service' : 'Schedule a service' }} />
      <Card style={{ gap: space.md }}>
        <Input placeholder="Service name" value={title} onChangeText={setTitle} maxLength={255} />
        <Input
          placeholder="What is it about? (optional)"
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={5000}
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
      </Card>

      <DateTimeField label="Starts" value={start} onChange={setStart} />

      <Card style={{ gap: space.md }}>
        <AppText variant="bodyBold">During the service</AppText>
        {WIDGETS.map((w) => (
          <View key={w.slug} style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyBold">{w.label}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {w.hint}
              </AppText>
            </View>
            <Switch value={enabled.has(w.slug)} onValueChange={() => toggle(w.slug)} trackColor={{ true: colors.ink }} />
          </View>
        ))}
      </Card>

      {enabled.has('chat') ? (
        <Card style={{ gap: space.sm }}>
          <AppText variant="bodyBold">Chat slow mode</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            How long each viewer waits between messages.
          </AppText>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {SLOW_MODES.map((m) => (
              <PressableScale
                key={m.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: slowMode === m.value }}
                onPress={() => setSlowMode(m.value)}
                style={[styles.pill, slowMode === m.value && styles.pillOn]}
              >
                <AppText variant="caption" color={slowMode === m.value ? colors.white : colors.primary}>
                  {m.label}
                </AppText>
              </PressableScale>
            ))}
          </View>
        </Card>
      ) : null}

      <ErrorText>{error}</ErrorText>
      <Button
        title={room ? 'Save changes' : 'Schedule the service'}
        variant="accent"
        onPress={submit}
        loading={save.isPending}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pill: { borderWidth: stroke, borderColor: colors.outline, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 },
  pillOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
