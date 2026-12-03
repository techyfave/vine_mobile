/**
 * The around-the-service widgets: prayer requests, sermon notes, the visitor card, and the
 * care team's responses inbox. Each shows up only when the Page turned that widget on for the
 * service (room.widgets), and the server stays the permission source — the app just hides
 * controls it would refuse.
 */
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { AppText, Button, Card } from '@/ui/components';
import { colors, fonts, radius, space, stroke } from '@/ui/theme';

import {
  submitResponse,
  useCreatePrayer,
  useNotes,
  usePrayers,
  usePublishNote,
  useResponses,
  useUpdatePrayer,
  useUpdateResponse,
  type LivePrayer,
  type LiveRoom,
  type VisitorResponse,
} from './api';

const KIND_LABEL: Record<VisitorResponse['kind'], string> = {
  first_time: 'First time here',
  prayer: 'Prayer request',
  decision: 'Made a decision',
  connect: 'Want to connect',
};

/** Prayer requests: everyone can ask; shared requests and your own show in the list. */
export function PrayerCard({ room }: { room: LiveRoom }) {
  const prayers = usePrayers(room.id, true);
  const create = useCreatePrayer(room.id);
  const update = useUpdatePrayer(room.id);
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [shareRoom, setShareRoom] = useState(false);
  const rows = prayers.data ?? [];

  const ask = () => {
    create.mutate(
      { body: body.trim(), share_with: shareRoom ? 'room' : 'care_team' },
      {
        onSuccess: () => {
          setBody('');
          setShareRoom(false);
          setOpen(false);
        },
        onError: (err) => Alert.alert("Couldn't send the request", errorMessage(err)),
      },
    );
  };

  return (
    <Card style={{ gap: space.md }}>
      <AppText variant="heading">Prayer</AppText>
      {rows.length ? (
        rows.map((p: LivePrayer) => (
          <View key={p.id} style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" color={colors.textMuted}>
                {p.mine ? 'You' : p.author.name}
                {p.share_with === 'care_team' ? ' · care team only' : ''}
                {p.status === 'prayed' ? ' · prayed' : ''}
              </AppText>
              <AppText>{p.body}</AppText>
            </View>
            {room.can_view_responses && p.status === 'open' ? (
              <Button
                title="Prayed"
                variant="outline"
                size="sm"
                onPress={() => update.mutate({ prayerId: p.id, status: 'prayed' })}
              />
            ) : null}
          </View>
        ))
      ) : (
        <AppText variant="caption" color={colors.textMuted}>
          No requests yet.
        </AppText>
      )}
      {open ? (
        <View style={{ gap: space.sm }}>
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="What can we pray for?"
            placeholderTextColor={colors.inkMuted}
            multiline
            maxLength={1000}
            style={styles.textarea}
          />
          <Pressable onPress={() => setShareRoom((v) => !v)} style={styles.checkRow}>
            <View style={[styles.checkbox, shareRoom && styles.checkboxOn]} />
            <AppText variant="caption" color={colors.textMuted}>
              Share with everyone watching (otherwise only the care team sees it)
            </AppText>
          </Pressable>
          <Button title="Send request" size="sm" loading={create.isPending} disabled={!body.trim()} onPress={ask} />
        </View>
      ) : (
        <Button title="Ask for prayer" variant="outline" size="sm" onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}

/** Sermon notes and scripture the Page publishes during the service. */
export function NotesCard({ room }: { room: LiveRoom }) {
  const notes = useNotes(room.id, true);
  const publish = usePublishNote(room.id);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [refs, setRefs] = useState('');
  const rows = notes.data ?? [];

  const post = () => {
    const scripture_refs = refs
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean)
      .map((ref) => ({ ref, translation: '' }));
    publish.mutate(
      { title: title.trim(), body: body.trim(), scripture_refs },
      {
        onSuccess: () => {
          setTitle('');
          setBody('');
          setRefs('');
          setOpen(false);
        },
        onError: (err) => Alert.alert("Couldn't publish the note", errorMessage(err)),
      },
    );
  };

  return (
    <Card style={{ gap: space.md }}>
      <AppText variant="heading">Sermon notes</AppText>
      {rows.length ? (
        rows.map((n) => (
          <View key={n.id} style={{ gap: space.xs }}>
            {n.title ? <AppText variant="bodyBold">{n.title}</AppText> : null}
            {n.scripture_refs?.length ? (
              <AppText variant="caption" color={colors.lift}>
                {n.scripture_refs.map((r) => (r.translation ? `${r.ref} (${r.translation})` : r.ref)).join(' · ')}
              </AppText>
            ) : null}
            {n.body ? <AppText>{n.body}</AppText> : null}
          </View>
        ))
      ) : (
        <AppText variant="caption" color={colors.textMuted}>
          Nothing published yet.
        </AppText>
      )}
      {room.can_manage ? (
        open ? (
          <View style={{ gap: space.sm }}>
            <TextInput value={title} onChangeText={setTitle} placeholder="Title (optional)" placeholderTextColor={colors.inkMuted} style={styles.input} />
            <TextInput
              value={refs}
              onChangeText={setRefs}
              placeholder="Scripture references, comma separated (e.g. John 3:16-18, Romans 8:28)"
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
            />
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="Note text"
              placeholderTextColor={colors.inkMuted}
              multiline
              maxLength={10000}
              style={styles.textarea}
            />
            <Button
              title="Publish for everyone"
              size="sm"
              loading={publish.isPending}
              disabled={!title.trim() && !body.trim() && !refs.trim()}
              onPress={post}
            />
          </View>
        ) : (
          <Button title="Publish a note" variant="outline" size="sm" onPress={() => setOpen(true)} />
        )
      ) : null}
    </Card>
  );
}

/** The "new here?" card visitors fill in so the church can follow up. */
export function VisitorCard({ room }: { room: LiveRoom }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [kind, setKind] = useState<VisitorResponse['kind']>('first_time');
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      setDone(await submitResponse(room.id, { kind, ...form, consent }));
      setOpen(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const canSend = consent && Boolean(form.name.trim()) && Boolean(form.email.trim() || form.phone.trim());

  return (
    <Card style={{ gap: space.md }}>
      <AppText variant="heading">New here?</AppText>
      {done ? (
        <AppText color={colors.textMuted}>{done}</AppText>
      ) : open ? (
        <View style={{ gap: space.sm }}>
          <View style={styles.kinds}>
            {(Object.keys(KIND_LABEL) as VisitorResponse['kind'][]).map((k) => (
              <Pressable key={k} onPress={() => setKind(k)} style={[styles.kind, kind === k && styles.kindOn]}>
                <AppText variant="caption" color={kind === k ? colors.white : colors.ink}>
                  {KIND_LABEL[k]}
                </AppText>
              </Pressable>
            ))}
          </View>
          <TextInput value={form.name} onChangeText={(v) => setForm((f) => ({ ...f, name: v }))} placeholder="Your name" placeholderTextColor={colors.inkMuted} style={styles.input} />
          <TextInput
            value={form.email}
            onChangeText={(v) => setForm((f) => ({ ...f, email: v }))}
            placeholder="Email"
            placeholderTextColor={colors.inkMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            style={styles.input}
          />
          <TextInput
            value={form.phone}
            onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
            placeholder="Phone"
            placeholderTextColor={colors.inkMuted}
            keyboardType="phone-pad"
            style={styles.input}
          />
          <TextInput
            value={form.message}
            onChangeText={(v) => setForm((f) => ({ ...f, message: v }))}
            placeholder="Anything you'd like us to know? (optional)"
            placeholderTextColor={colors.inkMuted}
            multiline
            maxLength={2000}
            style={styles.textarea}
          />
          <Pressable onPress={() => setConsent((v) => !v)} style={styles.checkRow}>
            <View style={[styles.checkbox, consent && styles.checkboxOn]} />
            <AppText variant="caption" color={colors.textMuted}>
              {room.page.name} can contact me about this
            </AppText>
          </Pressable>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          <Button title="Send" size="sm" loading={busy} disabled={!canSend} onPress={send} />
        </View>
      ) : (
        <>
          <AppText variant="caption" color={colors.textMuted}>
            Say hello — {room.page.name} would love to follow up.
          </AppText>
          <Button title="Say hello" variant="outline" size="sm" onPress={() => setOpen(true)} />
        </>
      )}
    </Card>
  );
}

/** The care team's inbox: every visitor card for this service, with follow-up status. */
export function ResponsesCard({ room }: { room: LiveRoom }) {
  const responses = useResponses(room.id, true);
  const update = useUpdateResponse(room.id);
  const rows = responses.data ?? [];

  const next: Record<VisitorResponse['status'], { label: string; status: VisitorResponse['status'] }[]> = {
    new: [
      { label: 'Mark contacted', status: 'contacted' },
      { label: 'Close', status: 'closed' },
    ],
    contacted: [{ label: 'Close', status: 'closed' }],
    closed: [{ label: 'Reopen', status: 'new' }],
  };

  return (
    <Card style={{ gap: space.md }}>
      <AppText variant="heading">Visitor responses</AppText>
      {rows.length ? (
        rows.map((r) => (
          <View key={r.id} style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" color={colors.lift}>
                {KIND_LABEL[r.kind]} · {r.status}
              </AppText>
              <AppText variant="bodyBold">{r.name}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {[r.email, r.phone].filter(Boolean).join(' · ')}
              </AppText>
              {r.message ? <AppText>{r.message}</AppText> : null}
            </View>
            <View style={{ gap: space.xs }}>
              {next[r.status].map((a) => (
                <Button
                  key={a.status}
                  title={a.label}
                  variant="outline"
                  size="sm"
                  loading={update.isPending}
                  onPress={() => update.mutate({ responseId: r.id, status: a.status })}
                />
              ))}
            </View>
          </View>
        ))
      ) : (
        <AppText variant="caption" color={colors.textMuted}>
          No responses yet — they land here when a visitor fills in the card.
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  checkbox: {
    borderColor: colors.outline,
    borderRadius: 4,
    borderWidth: stroke,
    height: 16,
    width: 16,
  },
  checkboxOn: { backgroundColor: colors.ink },
  checkRow: { alignItems: 'center', flexDirection: 'row', gap: space.sm },
  input: {
    borderColor: colors.outline,
    borderRadius: radius.md,
    borderWidth: stroke,
    color: colors.ink,
    fontFamily: fonts.regular,
    fontSize: 15,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  kind: { borderColor: colors.outline, borderRadius: radius.pill, borderWidth: stroke, paddingHorizontal: space.sm, paddingVertical: space.xs },
  kindOn: { backgroundColor: colors.ink },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  row: { flexDirection: 'row', gap: space.sm },
  textarea: {
    borderColor: colors.outline,
    borderRadius: radius.md,
    borderWidth: stroke,
    color: colors.ink,
    fontFamily: fonts.regular,
    fontSize: 15,
    minHeight: 72,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    textAlignVertical: 'top',
  },
});
