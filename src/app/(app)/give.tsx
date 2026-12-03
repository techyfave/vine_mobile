import { initPaymentSheet, initStripe, presentPaymentSheet } from '@stripe/stripe-react-native';
import * as Crypto from 'expo-crypto';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { startGift, useGivingOptions, type GivingOption } from '@/features/giving/api';
import { AppText, Button, Card } from '@/ui/components';
import { colors, fonts, radius, space, stroke } from '@/ui/theme';

const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
const PRESETS = [5, 10, 25, 50, 100];
const INTERVALS = [
  { label: 'Once', value: undefined },
  { label: 'Weekly', value: 'weekly' },
  { label: 'Monthly', value: 'monthly' },
] as const;

/**
 * The Give screen: pick a fund and amount, then the platform payment sheet takes it from
 * there. The backend creates the gift idempotently and hands back the PaymentSheet params
 * (Stripe Connect account included); the gift completes when the provider confirms it.
 */
export default function GiveScreen() {
  const { slug, room } = useLocalSearchParams<{ slug: string; room?: string }>();
  const options = useGivingOptions(slug);

  const wallets = useMemo(
    () => [options.data?.default, ...(options.data?.alternatives ?? [])].filter(Boolean) as GivingOption[],
    [options.data],
  );
  const [wallet, setWallet] = useState<GivingOption | null>(null);
  const w = wallet ?? options.data?.default ?? null;

  const decimals = w && !ZERO_DECIMAL.has(w.currency.toUpperCase()) ? 2 : 0;
  const factor = 10 ** decimals;
  const money = (minor: number) =>
    new Intl.NumberFormat(undefined, { style: 'currency', currency: w?.currency ?? 'USD' }).format(minor / factor);

  const [fundId, setFundId] = useState<string | null>(null);
  const fund = w?.funds.find((f) => f.id === fundId) ?? w?.funds[0] ?? null;
  const [amountMajor, setAmountMajor] = useState<string>('25');
  const [recurring, setRecurring] = useState<(typeof INTERVALS)[number]['value']>(undefined);
  const [busy, setBusy] = useState<'idle' | 'starting' | 'sheet'>('idle');
  const [done, setDone] = useState(false);

  const parsed = Number(amountMajor.replace(',', '.'));
  const amountMinor = Number.isFinite(parsed) ? Math.round(parsed * factor) : 0;

  async function give() {
    if (!w || !fund || !slug) return;
    setBusy('starting');
    try {
      const payment = await startGift({
        wallet_id: w.wallet_id,
        fund_id: fund.id,
        amount_minor: amountMinor,
        recurring,
        live_room_id: room,
        idempotency_key: Crypto.randomUUID().replaceAll('-', ''),
      });
      await initStripe({ publishableKey: payment.publishable_key, stripeAccountId: payment.stripe_account_id });
      const sheet = await initPaymentSheet({
        merchantDisplayName: w.page.name,
        customerId: payment.customer_id,
        customerEphemeralKeySecret: payment.customer_ephemeral_key_secret,
        paymentIntentClientSecret: payment.payment_intent_client_secret,
      });
      if (sheet.error) throw sheet.error;
      setBusy('sheet');
      const result = await presentPaymentSheet();
      if (result.error) {
        if (result.error.code !== 'Canceled') Alert.alert('Payment failed', result.error.message);
        return;
      }
      setDone(true);
    } catch (err) {
      Alert.alert("Couldn't start the gift", errorMessage(err));
    } finally {
      setBusy('idle');
    }
  }

  if (done) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Give' }} />
        <AppText variant="heading" style={{ textAlign: 'center' }}>
          Thank you for giving
        </AppText>
        <AppText color={colors.textMuted} style={{ textAlign: 'center' }}>
          {w ? `Your gift to ${w.page.name} is on its way — a receipt lands in your email.` : 'Your gift is on its way.'}
        </AppText>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: space.md, gap: space.md }}>
      <Stack.Screen options={{ title: 'Give' }} />
      {options.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: space.xxl }} />
      ) : !w ? (
        <Card>
          <AppText color={colors.textMuted}>This Page isn&apos;t set up to receive gifts yet.</AppText>
        </Card>
      ) : (
        <Card style={{ gap: space.md }}>
          <AppText variant="heading">Give to {w.page.name}</AppText>

          {wallets.length > 1 ? (
            <View style={styles.chips}>
              {wallets.map((o) => (
                <Pressable key={o.wallet_id} onPress={() => setWallet(o)} style={[styles.chip, o.wallet_id === w.wallet_id && styles.chipOn]}>
                  <AppText variant="caption" color={o.wallet_id === w.wallet_id ? colors.white : colors.ink}>
                    {o.page.name}
                  </AppText>
                </Pressable>
              ))}
            </View>
          ) : null}

          {w.funds.length ? (
            <View style={styles.chips}>
              {w.funds.map((f) => (
                <Pressable key={f.id} onPress={() => setFundId(f.id)} style={[styles.chip, f.id === fund?.id && styles.chipOn]}>
                  <AppText variant="caption" color={f.id === fund?.id ? colors.white : colors.ink}>
                    {f.name}
                  </AppText>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.chips}>
            {PRESETS.map((major) => (
              <Pressable
                key={major}
                onPress={() => setAmountMajor(String(major))}
                style={[styles.chip, amountMajor === String(major) && styles.chipOn]}
              >
                <AppText variant="caption" color={amountMajor === String(major) ? colors.white : colors.ink}>
                  {money(major * factor)}
                </AppText>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={amountMajor}
            onChangeText={setAmountMajor}
            placeholder="Custom amount"
            placeholderTextColor={colors.inkMuted}
            keyboardType="decimal-pad"
            style={styles.input}
          />

          <View style={styles.chips}>
            {INTERVALS.map((i) => (
              <Pressable key={i.label} onPress={() => setRecurring(i.value)} style={[styles.chip, recurring === i.value && styles.chipOn]}>
                <AppText variant="caption" color={recurring === i.value ? colors.white : colors.ink}>
                  {i.label}
                </AppText>
              </Pressable>
            ))}
          </View>

          <Button
            title={amountMinor > 0 ? `Give ${money(amountMinor)}${recurring ? ` ${recurring}` : ''}` : 'Give'}
            loading={busy !== 'idle'}
            disabled={!fund || amountMinor <= 0}
            onPress={give}
          />
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', backgroundColor: colors.background, flex: 1, gap: space.sm, justifyContent: 'center', padding: space.lg },
  chip: { borderColor: colors.outline, borderRadius: radius.pill, borderWidth: stroke, paddingHorizontal: space.md, paddingVertical: space.xs },
  chipOn: { backgroundColor: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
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
});
