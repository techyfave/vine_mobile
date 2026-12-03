import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { timeAgo } from '@/lib/time';
import { AppText, Button, Card, ErrorText, Input } from '@/ui/components';
import { colors, space } from '@/ui/theme';

export default function Settings() {
  const { signOut } = useAuth();
  const qc = useQueryClient();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();

  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => unwrap(await api.GET('/api/v1/auth/sessions/')),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) =>
      unwrap(await api.DELETE('/api/v1/auth/sessions/{session_id}/', { params: { path: { session_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sessions'] }),
  });

  async function deleteAccount() {
    setError(undefined);
    try {
      unwrap(await api.POST('/api/v1/auth/account/delete/', { body: { password, confirm } }));
      await signOut();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space.md, gap: space.md }}>
      <Card style={{ gap: space.md }}>
        <AppText variant="heading">Where you&apos;re signed in</AppText>
        {sessions.data?.map((s) => (
          <View key={s.id} style={styles.session}>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyBold">
                {s.device_name || s.platform}
                {s.is_current ? ' · this device' : ''}
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Active {timeAgo(s.last_used_at)}
              </AppText>
            </View>
            {!s.is_current ? <Button title="Sign out" size="sm" variant="outline" onPress={() => revoke.mutate(s.id)} /> : null}
          </View>
        ))}
      </Card>

      <ChangeEmail />
      <ChangePassword />

      <Card style={{ gap: space.md }}>
        <AppText variant="heading">Delete account</AppText>
        <AppText color={colors.textMuted}>
          Your account is deactivated straight away and permanently deleted after 30 days.
        </AppText>
        <Input placeholder="Your password" value={password} onChangeText={setPassword} secureTextEntry />
        <AppText variant="caption" color={colors.textMuted}>
          Signed up with Apple or Google? Leave the password empty and type DELETE below.
        </AppText>
        <Input placeholder="Type DELETE" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
        <ErrorText>{error}</ErrorText>
        <Button
          title="Delete my account"
          variant="danger"
          disabled={!password && confirm !== 'DELETE'}
          onPress={() =>
            Alert.alert('Delete account?', 'This cannot be undone after 30 days.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: deleteAccount },
            ])
          }
        />
      </Card>
      <AboutApp />
    </ScrollView>
  );
}

/** Two steps: send a code to the new address, then confirm it there. */
function ChangeEmail() {
  const { user, reloadUser } = useAuth();
  const [step, setStep] = useState<'idle' | 'code'>('idle');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  const call = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      <AppText variant="heading">Change email</AppText>
      <AppText variant="caption" color={colors.textMuted}>
        Currently signed in as {user?.email}
      </AppText>
      {done ? (
        <AppText color={colors.textMuted}>{done}</AppText>
      ) : step === 'idle' ? (
        <>
          <Input
            placeholder="New email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Input placeholder="Your password (skip if you signed up with Apple/Google)" value={password} onChangeText={setPassword} secureTextEntry />
          <ErrorText>{error}</ErrorText>
          <Button
            title="Send code to new email"
            variant="outline"
            size="sm"
            loading={busy}
            disabled={!email.trim()}
            onPress={() =>
              call(async () => {
                unwrap(
                  await api.POST('/api/v1/auth/email/change/request/', {
                    body: { new_email: email.trim(), password },
                  }),
                );
                setStep('code');
              })
            }
          />
        </>
      ) : (
        <>
          <AppText variant="caption" color={colors.textMuted}>
            Enter the 6-digit code sent to {email.trim()}.
          </AppText>
          <Input
            placeholder="123456"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
          />
          <ErrorText>{error}</ErrorText>
          <Button
            title="Confirm new email"
            size="sm"
            loading={busy}
            disabled={code.length !== 6}
            onPress={() =>
              call(async () => {
                unwrap(await api.POST('/api/v1/auth/email/change/confirm/', { body: { code } }));
                await reloadUser();
                setDone(`Email changed to ${email.trim()}.`);
              })
            }
          />
        </>
      )}
    </Card>
  );
}

/** New password; this device stays signed in and every other one is signed out. */
function ChangePassword() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  const mismatch = confirm.length > 0 && next !== confirm;

  const change = async () => {
    setBusy(true);
    setError(undefined);
    try {
      unwrap(
        await api.POST('/api/v1/auth/password/change/', {
          body: { current_password: current, new_password: next },
        }),
      );
      setDone(true);
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      <AppText variant="heading">Change password</AppText>
      {done ? (
        <AppText color={colors.textMuted}>Password changed — your other devices were signed out.</AppText>
      ) : (
        <>
          <Input placeholder="Current password" value={current} onChangeText={setCurrent} secureTextEntry />
          <Input placeholder="New password (10+ characters)" value={next} onChangeText={setNext} secureTextEntry />
          <Input placeholder="Repeat new password" value={confirm} onChangeText={setConfirm} secureTextEntry />
          {mismatch ? <ErrorText>Passwords don&apos;t match</ErrorText> : null}
          <AppText variant="caption" color={colors.textMuted}>
            Signed up with Apple or Google? Use &quot;Forgot password&quot; on the sign-in screen to set one first.
          </AppText>
          <ErrorText>{error}</ErrorText>
          <Button
            title="Change password"
            variant="outline"
            size="sm"
            loading={busy}
            disabled={!current || next.length < 10 || !confirm || mismatch}
            onPress={change}
          />
        </>
      )}
    </Card>
  );
}

/** Which build and update this phone is running, plus a manual "check for updates". */
function AboutApp() {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const updateId = Updates.updateId ? Updates.updateId.slice(0, 8) : 'built-in';
  const published = Updates.createdAt ? Updates.createdAt.toLocaleString() : null;

  async function check() {
    if (!Updates.isEnabled) {
      setStatus('Updates are off in development builds. Metro serves the latest code.');
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const found = await Updates.checkForUpdateAsync();
      if (!found.isAvailable) {
        setStatus("You're on the latest update.");
        return;
      }
      setStatus('Downloading the new update…');
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch (err) {
      setStatus(`Couldn't check: ${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ gap: space.sm }}>
      <AppText variant="heading">About this app</AppText>
      <AppText variant="caption" color={colors.textMuted}>
        Version {Application.nativeApplicationVersion ?? '?'} ({Application.nativeBuildVersion ?? '?'}) · {Updates.channel || 'no channel'}
      </AppText>
      <AppText variant="caption" color={colors.textMuted}>
        Update {updateId}
        {published ? ` · published ${published}` : ''}
      </AppText>
      {status ? <AppText variant="caption">{status}</AppText> : null}
      <Button title="Check for updates" size="sm" variant="outline" loading={busy} onPress={check} />
    </Card>
  );
}

const styles = StyleSheet.create({
  session: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
