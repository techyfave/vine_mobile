/**
 * The realtime side of a live service: one WebSocket per room, authenticated with a
 * single-use 30-second ticket from POST /realtime/ticket (never a JWT in the URL).
 *
 * The socket reconnects on its own — phones hop between Wi-Fi and cellular — and every
 * reconnect takes a fresh ticket. While the socket is down, sends fall back to the REST
 * endpoints, which broadcast to the room the same way, so the flow never stalls.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '@/api/client';
import { unwrap } from '@/api/errors';
import { REALTIME_URL } from '@/config';

import type { LiveRoom } from './api';

export type ChatAuthor = { id: string; username: string; name: string };
export type ChatMessage = { id: string; author: ChatAuthor; body: string; created_at: string };
export type LiveStats = { viewers: number; reactions: Record<string, number> };

/** Server → client frames (mirrors the comment at the top of apps/streaming/consumers.py). */
export type ServerEvent =
  | { type: 'room.state'; room: LiveRoom; stats: LiveStats; can_moderate: boolean; can_manage: boolean }
  | { type: 'room.status' | 'room.updated'; room: LiveRoom }
  | ({ type: 'room.stats' } & LiveStats)
  | { type: 'chat.message'; message: ChatMessage }
  | { type: 'chat.removed'; id: string }
  | { type: 'prayer.shared'; prayer: Record<string, unknown> }
  | { type: 'prayer.removed'; id: string }
  | { type: 'note.published'; note: Record<string, unknown> }
  | { type: 'error'; action?: string; detail: string; code?: string };

export type SocketStatus = 'connecting' | 'open' | 'closed';
export type Send = (payload: Record<string, unknown>) => void;

const MAX_BACKOFF_MS = 15_000;

/**
 * Stay connected to a room while `enabled` (the viewer is on the screen and the service is live).
 * Every frame the server sends goes to `onEvent`.
 */
export function useLiveSocket(
  roomId: string | undefined,
  enabled: boolean,
  onEvent: (event: ServerEvent) => void,
): { status: SocketStatus; send: Send } {
  const [status, setStatus] = useState<SocketStatus>('closed');
  const ws = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  });

  useEffect(() => {
    if (!roomId || !enabled) return;
    let gone = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;

    async function connect() {
      setStatus('connecting');
      try {
        // The ticket endpoint answers with a plain dict (no schema type is generated).
        const { ticket } = unwrap(await api.POST('/api/v1/realtime/ticket')) as unknown as {
          ticket: string;
          expires_in: number;
        };
        if (gone) return;
        const socket = new WebSocket(`${REALTIME_URL}/ws/live/${roomId}/?ticket=${ticket}`);
        ws.current = socket;

        socket.onopen = () => {
          attempt = 0;
          setStatus('open');
        };
        socket.onmessage = (e) => {
          try {
            onEventRef.current(JSON.parse(e.data as string) as ServerEvent);
          } catch {
            // A malformed frame is the server's bug, not worth a crash.
          }
        };
        socket.onclose = (e) => {
          ws.current = null;
          if (!gone) setStatus('closed');
          // 4401/4404 mean auth or a room that no longer exists — retrying won't help.
          if (gone || e.code === 4401 || e.code === 4404) return;
          retry = setTimeout(connect, Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt++));
        };
        socket.onerror = () => {
          socket.close();
        };
      } catch {
        // Ticket request failed (offline, waking server): retry like a dropped socket.
        if (!gone) retry = setTimeout(connect, Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt++));
      }
    }

    void connect();
    return () => {
      gone = true;
      if (retry) clearTimeout(retry);
      ws.current?.close();
      ws.current = null;
      setStatus('closed');
    };
  }, [roomId, enabled]);

  const send = useCallback((payload: Record<string, unknown>) => {
    ws.current?.send(JSON.stringify(payload));
  }, []);

  return { status, send };
}

/**
 * Room chat + reactions for one service: history over REST, live frames over the socket, and
 * sends over whichever is up. Returned `messages` are oldest-first for display.
 */
export function useLiveRealtime(roomId: string | undefined, enabled: boolean) {
  const qc = useQueryClient();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [stats, setStats] = useState<LiveStats | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  // History: newest-first REST page, stored oldest-first.
  useEffect(() => {
    if (!roomId || !enabled) return;
    let gone = false;
    (async () => {
      try {
        const page = unwrap(
          await api.GET('/api/v1/live/{room_id}/chat', {
            params: { path: { room_id: roomId }, query: { limit: 50 } },
          }),
        ) as unknown as { results: ChatMessage[] };
        if (!gone) setMessages(page.results.slice().reverse());
      } catch {
        // Chat history failing shouldn't take the room down with it.
      }
    })();
    return () => {
      gone = true;
      setMessages([]);
      setStats(null);
    };
  }, [roomId, enabled]);

  const handleEvent = useCallback(
    (event: ServerEvent) => {
      switch (event.type) {
        case 'room.state':
          setStats(event.stats);
          break;
        case 'room.stats':
          setStats({ viewers: event.viewers, reactions: event.reactions });
          break;
        case 'chat.message':
          setMessages((prev) =>
            prev.some((m) => m.id === event.message.id) ? prev : [...prev.slice(-199), event.message],
          );
          break;
        case 'chat.removed':
          setMessages((prev) => prev.filter((m) => m.id !== event.id));
          break;
        case 'room.status':
        case 'room.updated':
          qc.setQueryData(['live', 'room', roomId], event.room);
          break;
        case 'prayer.shared':
        case 'prayer.removed':
          qc.invalidateQueries({ queryKey: ['live', 'prayers', roomId] });
          break;
        case 'note.published':
          qc.invalidateQueries({ queryKey: ['live', 'notes', roomId] });
          break;
        case 'error':
          setSendError(event.detail);
          break;
      }
    },
    [qc, roomId],
  );

  const sendChat = useCallback(
    async (body: string, send: Send, socketOpen: boolean) => {
      setSendError(null);
      if (socketOpen) {
        send({ type: 'chat.send', body });
      } else {
        // Socket down: REST still lands the message, and everyone else sees it via broadcast.
        const message = unwrap(
          await api.POST('/api/v1/live/{room_id}/chat', { params: { path: { room_id: roomId! } }, body: { body } }),
        ) as unknown as ChatMessage;
        setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      }
    },
    [roomId],
  );

  const sendReaction = useCallback(
    (kind: string, send: Send, socketOpen: boolean) => {
      if (socketOpen) send({ type: 'react', kind });
      else void api.POST('/api/v1/live/{room_id}/react', { params: { path: { room_id: roomId! } }, body: { kind } });
    },
    [roomId],
  );

  return { messages, stats, sendError, clearSendError: () => setSendError(null), handleEvent, sendChat, sendReaction };
}
