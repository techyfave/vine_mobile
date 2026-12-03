/**
 * Live chat + reactions panel for a room that's on the air. Sits under the player:
 * recent messages scroll inside a fixed-height box, the composer sends over the
 * socket (or REST when it's down), and the reaction row taps through the same way.
 */
import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { AppText, Card, Icon } from '@/ui/components';
import { icons } from '@/ui/assets';
import { colors, fonts, radius, space, stroke } from '@/ui/theme';

import type { ChatMessage, LiveStats, SocketStatus } from './socket';

const REACTION_EMOJI: Record<string, string> = { amen: '🙏', pray: '🙏', praise: '🙌', heart: '❤️' };

export function LiveInteraction({
  showChat,
  showReactions,
  reactionKinds,
  messages,
  stats,
  status,
  sendError,
  onSendChat,
  onReact,
}: {
  showChat: boolean;
  showReactions: boolean;
  reactionKinds: string[];
  messages: ChatMessage[];
  stats: LiveStats | null;
  status: SocketStatus;
  sendError: string | null;
  onSendChat: (body: string) => void;
  onReact: (kind: string) => void;
}) {
  const { user } = useAuth();
  const [draft, setDraft] = useState('');
  const list = useRef<FlatList<ChatMessage>>(null);

  const send = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    onSendChat(body);
  };

  return (
    <Card style={{ gap: space.md }}>
      {showReactions && reactionKinds.length ? (
        <View style={styles.reactions}>
          {reactionKinds.map((kind) => (
            <Pressable key={kind} onPress={() => onReact(kind)} style={styles.reaction}>
              <AppText style={styles.reactionEmoji}>{REACTION_EMOJI[kind] ?? '❤️'}</AppText>
              {stats?.reactions?.[kind] ? (
                <AppText variant="caption" color={colors.textMuted}>
                  {stats.reactions[kind]}
                </AppText>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}

      {showChat ? (
        <>
          <FlatList
            ref={list}
            data={messages}
            keyExtractor={(m) => m.id}
            style={styles.list}
            contentContainerStyle={{ gap: space.xs }}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
            renderItem={({ item: m }) => (
              <View style={styles.message}>
                <AppText variant="caption" color={m.author.id === user?.id ? colors.lift : colors.textMuted}>
                  {m.author.name}
                </AppText>
                <AppText>{m.body}</AppText>
              </View>
            )}
            ListEmptyComponent={
              <AppText variant="caption" color={colors.textMuted} style={{ textAlign: 'center' }}>
                {status === 'open' ? 'Say hi — you’re early' : 'Chat is quiet so far'}
              </AppText>
            }
          />
          {sendError ? (
            <AppText variant="caption" color={colors.danger}>
              {sendError}
            </AppText>
          ) : null}
          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={status === 'open' ? 'Say something kind…' : 'Reconnecting…'}
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
              maxLength={500}
              returnKeyType="send"
              onSubmitEditing={send}
            />
            <Pressable onPress={send} disabled={!draft.trim()} hitSlop={8}>
              <Icon source={icons.shared} size={22} tint={draft.trim() ? colors.primary : colors.inkMuted} />
            </Pressable>
          </View>
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  composer: {
    alignItems: 'center',
    borderColor: colors.outline,
    borderRadius: radius.pill,
    borderWidth: stroke,
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  input: { color: colors.ink, flex: 1, fontFamily: fonts.regular, fontSize: 15, paddingVertical: space.sm },
  list: { maxHeight: 220 },
  message: { gap: 2 },
  reaction: { alignItems: 'center', gap: 2, paddingHorizontal: space.sm },
  reactionEmoji: { fontSize: 22 },
  reactions: { flexDirection: 'row', justifyContent: 'space-around' },
});
