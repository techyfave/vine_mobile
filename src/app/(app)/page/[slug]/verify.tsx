import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { usePage, useSubmitVerification, useVerification, type Verification } from '@/features/pages/api';
import { useKeyboardHeight } from '@/lib/keyboard';
import { AppText, Button, Card, ErrorText, Input } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

/** The Page owner asks Vine to verify the Page (the check mark), and follows the review. */
export default function Verify() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const v = useVerification(slug);
  if (!v.data) {
    return v.isError ? (
      <AppText color={colors.textMuted} style={{ textAlign: 'center', margin: space.xl }}>
        {errorMessage(v.error)}
      </AppText>
    ) : (
      <ActivityIndicator color={colors.primary} style={{ marginTop: space.xl }} />
    );
  }
  return <VerifyBody slug={slug} v={v.data} />;
}

function VerifyBody({ slug, v }: { slug: string; v: Verification }) {
  const page = usePage(slug);
  const submit = useSubmitVerification(slug);
  const keyboard = useKeyboardHeight();
  const needsMore = v.request?.status === 'needs_more_info';
  const underReview = v.status === 'pending' && !needsMore;
  const [form, setForm] = useState({
    legal_name: v.request?.legal_name ?? page.data?.name ?? '',
    registration_number: '',
    country: '',
    website: page.data?.website ?? '',
    contact_email: '',
    contact_phone: page.data?.phone ?? '',
    notes: '',
  });
  const [error, setError] = useState<string>();
  const set = (k: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [k]: value }));

  function send() {
    setError(undefined);
    const body = { ...form, country: form.country.trim().toUpperCase(), website: form.website.trim() };
    if (body.legal_name.trim().length < 2) return setError('Enter the official name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.contact_email.trim())) return setError('Enter an email we can reach you at.');
    if (body.country && !/^[A-Z]{2}$/.test(body.country)) return setError('Use a two-letter country code, like NG, GB or US.');
    if (body.website && !body.website.startsWith('https://')) return setError('The website must start with https://');
    submit.mutate(body, { onError: (err) => setError(errorMessage(err)) });
  }

  if (v.status === 'verified') {
    return (
      <Status title="Verified" body={`${page.data?.name ?? 'This Page'} has the check mark, so people know it's the real one.`} verified />
    );
  }
  if (underReview) {
    return <Status title="Under review" body="We're checking your details. You'll get a notification when it's decided, usually within a few days." />;
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: keyboard + space.xl }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Verification' }} />
      <View style={styles.intro}>
        <Badge />
        <AppText variant="title" color={colors.white}>
          Get the check mark
        </AppText>
        <AppText color={colors.inkMuted}>
          Verification shows people this is the real {page.data?.name ?? 'Page'}. It&apos;s needed before a Page can receive giving.
        </AppText>
      </View>

      {v.status === 'rejected' || needsMore ? (
        <Card style={{ gap: space.xs }}>
          <AppText variant="label">{needsMore ? 'We need a bit more' : 'Not approved last time'}</AppText>
          {v.request?.reviewer_notes ? <AppText color={colors.textMuted}>{v.request.reviewer_notes}</AppText> : null}
        </Card>
      ) : null}

      <Card style={{ gap: space.md }}>
        <Input placeholder="Official (legal) name" value={form.legal_name} onChangeText={set('legal_name')} maxLength={255} />
        <Input placeholder="Registration number (optional)" value={form.registration_number} onChangeText={set('registration_number')} maxLength={64} />
        <Input placeholder="Country code, e.g. NG (optional)" value={form.country} onChangeText={set('country')} autoCapitalize="characters" maxLength={2} />
        <Input placeholder="Website (https://…, optional)" value={form.website} onChangeText={set('website')} autoCapitalize="none" keyboardType="url" maxLength={200} />
      </Card>
      <Card style={{ gap: space.md }}>
        <Input placeholder="Contact email" value={form.contact_email} onChangeText={set('contact_email')} autoCapitalize="none" keyboardType="email-address" maxLength={254} />
        <Input placeholder="Contact phone (optional)" value={form.contact_phone} onChangeText={set('contact_phone')} keyboardType="phone-pad" maxLength={50} />
        <Input
          placeholder="Anything that helps us check (optional)"
          value={form.notes}
          onChangeText={set('notes')}
          multiline
          maxLength={2000}
          style={{ minHeight: 90, textAlignVertical: 'top' }}
        />
      </Card>
      <AppText variant="caption" color={colors.textMuted}>
        Only the Vine team sees these details. They&apos;re used to check the Page and aren&apos;t shown on it.
      </AppText>
      <ErrorText>{error}</ErrorText>
      <Button title={needsMore ? 'Send again' : 'Request verification'} variant="accent" onPress={send} loading={submit.isPending} />
    </ScrollView>
  );
}

function Status({ title, body, verified }: { title: string; body: string; verified?: boolean }) {
  return (
    <View style={{ padding: space.md }}>
      <Stack.Screen options={{ title: 'Verification' }} />
      <View style={styles.intro}>
        {verified ? <Badge /> : <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start' }} />}
        <AppText variant="title" color={colors.white}>
          {title}
        </AppText>
        <AppText color={colors.inkMuted}>{body}</AppText>
      </View>
    </View>
  );
}

/** The check mark, lime on the dark card. */
function Badge() {
  return (
    <View style={styles.badge}>
      <AppText variant="label" color={colors.ink}>
        ✓
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  intro: { backgroundColor: colors.ink, borderRadius: radius.xl, padding: space.lg, gap: space.sm },
});
