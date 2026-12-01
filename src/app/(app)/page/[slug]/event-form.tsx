import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { type PageEvent, useEvent, useSaveEvent } from '@/features/pages/api';
import { useKeyboardHeight } from '@/lib/keyboard';
import { AppText, Button, Card, ErrorText, Input } from '@/ui/components';
import { DateTimeField } from '@/ui/DateTimeField';
import { colors, space } from '@/ui/theme';

const HOUR = 60 * 60 * 1000;

/** Next Sunday 10:00, a sensible first guess for a new event. */
function defaultStart(): Date {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  d.setHours(10, 0, 0, 0);
  return d;
}

/** "2027-01-03T10:00:00+01:00": the device's local time with its offset, as the API requires. */
function toApi(d: Date): string {
  const pad = (n: number) => String(Math.abs(n)).padStart(2, '0');
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00` +
    `${sign}${pad(Math.trunc(offset / 60))}:${pad(offset % 60)}`
  );
}

/** Create an event, or edit one (`?id=`). */
export default function EventForm() {
  const { slug, id } = useLocalSearchParams<{ slug: string; id?: string }>();
  const existing = useEvent(slug, id);
  if (id && !existing.data) return <ActivityIndicator color={colors.primary} style={{ marginTop: space.xl }} />;
  return <Form slug={slug} event={existing.data} />;
}

function Form({ slug, event }: { slug: string; event?: PageEvent }) {
  const save = useSaveEvent(slug, event?.id);
  const keyboard = useKeyboardHeight();
  const [title, setTitle] = useState(event?.title ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [location, setLocation] = useState(event?.location ?? '');
  const [online, setOnline] = useState(event?.is_online ?? false);
  const [link, setLink] = useState(event?.stream_link ?? '');
  const [start, setStart] = useState(() => (event ? new Date(event.start_datetime) : defaultStart()));
  const [end, setEnd] = useState(() => (event ? new Date(event.end_datetime) : new Date(defaultStart().getTime() + 2 * HOUR)));
  const [error, setError] = useState<string>();

  // Moving the start keeps the event's length, so the end never lands before it.
  function changeStart(next: Date) {
    setEnd((e) => new Date(next.getTime() + Math.max(e.getTime() - start.getTime(), HOUR)));
    setStart(next);
  }

  function submit() {
    setError(undefined);
    const streamLink = online ? link.trim() : ''; // '' clears a saved link
    if (!title.trim()) return setError('Give the event a name.');
    if (end <= start) return setError('The event has to end after it starts.');
    if (streamLink && !streamLink.startsWith('https://')) return setError('The stream link must start with https://');
    save.mutate(
      {
        title: title.trim(),
        description: description.trim(),
        location: location.trim(),
        is_online: online,
        stream_link: streamLink,
        start_datetime: toApi(start),
        end_datetime: toApi(end),
      },
      {
        onSuccess: () => router.back(),
        onError: (err) => setError(errorMessage(err)),
      },
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: keyboard + space.xl }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: event ? 'Edit event' : 'New event' }} />
      <Card style={{ gap: space.md }}>
        <Input placeholder="Event name" value={title} onChangeText={setTitle} maxLength={255} />
        <Input
          placeholder="What's happening? (optional)"
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={5000}
          style={{ minHeight: 100, textAlignVertical: 'top' }}
        />
      </Card>

      <View style={{ gap: space.sm }}>
        <DateTimeField label="Starts" value={start} onChange={changeStart} />
        <DateTimeField label="Ends" value={end} onChange={setEnd} />
      </View>

      <Card style={{ gap: space.md }}>
        <Input placeholder="Where (optional)" value={location} onChangeText={setLocation} maxLength={512} />
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold">Online event</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              People can join from anywhere.
            </AppText>
          </View>
          <Switch value={online} onValueChange={setOnline} trackColor={{ true: colors.ink }} />
        </View>
        {online ? (
          <Input
            placeholder="Stream link (https://…)"
            value={link}
            onChangeText={setLink}
            autoCapitalize="none"
            keyboardType="url"
            maxLength={200}
          />
        ) : null}
      </Card>

      <ErrorText>{error}</ErrorText>
      <Button title={event ? 'Save changes' : 'Create event'} variant="accent" onPress={submit} loading={save.isPending} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
