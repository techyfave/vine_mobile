import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import {
  can,
  type Member,
  type RoleAssignment,
  useGrantRole,
  useMembers,
  usePage,
  usePageMe,
  useRevokeRole,
  useRoles,
  useTransferOwnership,
} from '@/features/pages/api';
import { routes } from '@/lib/routes';
import { ActionSheet } from '@/ui/ActionSheet';
import { AppText, Avatar, Button, Card, Input, Skeleton } from '@/ui/components';
import { colors, radius, space, stroke } from '@/ui/theme';

/** What each role lets someone do, in plain words. Roles not listed (older ones) show no hint. */
const ROLE_HINTS: Record<string, string> = {
  owner: 'Created or was handed the Page. Can do everything.',
  org_admin: 'Runs the whole organization: the HQ and every branch.',
  page_admin: 'Edits the Page, posts, and manages members and the team.',
  volunteer: 'Helps keep live chat friendly.',
  care_team: 'Sees prayer requests and visitor cards from live.',
  finance_admin: 'Sees giving and donors, and handles refunds.',
  moderator: 'Approves members and keeps posts friendly.',
};

/** Role order on the screen: most responsibility first. */
const ORDER = ['owner', 'org_admin', 'page_admin', 'finance_admin', 'care_team', 'volunteer', 'moderator'];

/**
 * The people who help run a Page. Roles are given to existing members and the server decides who may
 * give which role; the owner can also hand the whole Page to someone else.
 */
export default function Team() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = usePage(slug);
  const me = usePageMe(slug);
  const myId = useAuth().user?.id;
  const roles = useRoles(slug, can(me.data, 'page.members.view'));
  const grant = useGrantRole(slug);
  const revoke = useRevokeRole(slug);
  const transfer = useTransferOwnership(slug);
  const [rolePicker, setRolePicker] = useState(false);
  const [picking, setPicking] = useState<{ role: string; label: string } | 'owner' | null>(null);

  const grantable = me.data?.grantable_roles ?? [];
  const isOwner = Boolean(me.data?.roles.includes('owner'));
  const grantableSlugs = new Set(grantable.map((r) => r.slug));
  const fail = (title: string) => (err: unknown) => Alert.alert(title, errorMessage(err));

  const groups = useMemo(() => {
    const byRole = new Map<string, RoleAssignment[]>();
    for (const a of roles.data ?? []) byRole.set(a.role, [...(byRole.get(a.role) ?? []), a]);
    return [...byRole.entries()].sort(([a], [b]) => rank(a) - rank(b));
  }, [roles.data]);

  const onRow = (a: RoleAssignment) => {
    if (!grantableSlugs.has(a.role) || a.user_id === myId) {
      router.push(routes.profile(a.username));
      return;
    }
    Alert.alert(a.name, `${a.role_label} on ${page.data?.name ?? 'this Page'}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'View profile', onPress: () => router.push(routes.profile(a.username)) },
      {
        text: `Remove as ${a.role_label}`,
        style: 'destructive',
        onPress: () => revoke.mutate(a.id, { onError: fail("Couldn't remove") }),
      },
    ]);
  };

  function picked(member: Member) {
    const target = picking;
    setPicking(null);
    if (!target) return;
    if (target === 'owner') {
      Alert.alert(
        `Hand ${page.data?.name ?? 'this Page'} to ${member.name}?`,
        'They become the owner. You stay on as an admin, and only they can hand it back.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Hand over',
            style: 'destructive',
            onPress: () =>
              transfer.mutate(member.user_id, {
                onSuccess: () => Alert.alert('Done', `${member.name} now owns the Page.`),
                onError: fail("Couldn't hand over"),
              }),
          },
        ],
      );
      return;
    }
    grant.mutate({ user_id: member.user_id, role: target.role as Schemas['RoleGrantSchema']['role'] }, { onError: fail("Couldn't add") });
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: 'Team' }} />
      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.lg, paddingBottom: space.xxxl }}>
        <AppText color={colors.textMuted}>
          The people who help run {page.data?.name ?? 'this Page'}. Roles go to members of the Page.
        </AppText>

        {grantable.length ? (
          <Button title="Add to the team" variant="accent" loading={grant.isPending} onPress={() => setRolePicker(true)} />
        ) : null}

        {roles.isLoading ? (
          <View style={{ gap: space.sm }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={64} round={radius.lg} />
            ))}
          </View>
        ) : roles.isError ? (
          <AppText color={colors.textMuted}>{errorMessage(roles.error)}</AppText>
        ) : (
          groups.map(([role, people]) => (
            <View key={role} style={{ gap: space.sm }}>
              <View>
                <AppText variant="label">{people[0]?.role_label}</AppText>
                {ROLE_HINTS[role] ? (
                  <AppText variant="caption" color={colors.textMuted}>
                    {ROLE_HINTS[role]}
                  </AppText>
                ) : null}
              </View>
              {people.map((a) => (
                <Pressable key={a.id} accessibilityRole="button" onPress={() => onRow(a)} style={styles.row}>
                  <Avatar uri={a.profile_picture} size={40} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyBold" numberOfLines={1}>
                      {a.name}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                      @{a.username}
                    </AppText>
                  </View>
                </Pressable>
              ))}
            </View>
          ))
        )}

        {isOwner ? (
          <Card style={{ gap: space.sm }}>
            <AppText variant="label">Hand over the Page</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              Make another member the owner. You stay on as an admin.
            </AppText>
            <Button title="Choose new owner" variant="outline" size="sm" loading={transfer.isPending} onPress={() => setPicking('owner')} />
          </Card>
        ) : null}
      </ScrollView>

      <ActionSheet
        visible={rolePicker}
        title="Which role?"
        onClose={() => setRolePicker(false)}
        actions={[...grantable]
          .sort((a, b) => rank(a.slug) - rank(b.slug))
          .map((r) => ({
            label: r.label,
            hint: ROLE_HINTS[r.slug],
            onPress: () => {
              setRolePicker(false);
              setPicking({ role: r.slug, label: r.label });
            },
          }))}
      />
      <MemberPicker
        slug={slug}
        title={picking === 'owner' ? 'New owner' : picking ? `Add ${picking.label}` : ''}
        visible={picking !== null}
        exclude={myId}
        onPick={picked}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}

function rank(role: string) {
  const i = ORDER.indexOf(role);
  return i === -1 ? ORDER.length : i;
}

/** Search the Page's members and pick one. */
function MemberPicker({
  slug,
  title,
  visible,
  exclude,
  onPick,
  onClose,
}: {
  slug: string;
  title: string;
  visible: boolean;
  exclude?: string;
  onPick: (m: Member) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const members = useMembers(slug, 'approved', visible);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const list = (members.data ?? []).filter(
    (m) => m.user_id !== exclude && (!needle || m.name.toLowerCase().includes(needle) || m.username.toLowerCase().includes(needle)),
  );
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background, padding: space.md, paddingBottom: insets.bottom, gap: space.md }}>
        <View style={styles.pickerHead}>
          <AppText variant="title">{title}</AppText>
          <Button title="Cancel" variant="ghost" size="sm" onPress={onClose} />
        </View>
        <Input placeholder="Search members" value={q} onChangeText={setQ} autoCapitalize="none" />
        <FlatList
          data={list}
          keyExtractor={(m) => m.user_id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: space.sm, paddingBottom: space.xl }}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => onPick(item)} style={styles.row}>
              <Avatar uri={item.profile_picture} size={40} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyBold" numberOfLines={1}>
                  {item.name}
                </AppText>
                <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                  @{item.username}
                </AppText>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <AppText color={colors.textMuted} style={{ textAlign: 'center', marginTop: space.xl }}>
              {members.isLoading ? 'Loading members…' : needle ? 'No members match.' : 'No other members yet.'}
            </AppText>
          }
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space.md,
    borderWidth: stroke,
    borderColor: colors.outline,
  },
  pickerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
