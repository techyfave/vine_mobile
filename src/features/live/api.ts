/** Live services: the Watch tab feed and one room's state. */
import { useQuery } from '@tanstack/react-query';

import { api } from '@/api/client';
import { unwrap } from '@/api/errors';

/**
 * One live service ("room"), as the API returns it. The streaming endpoints answer with plain
 * dicts so no schema type is generated — keep this in step with `_room_out` in apps/streaming/api.py.
 */
export type LiveRoom = {
  id: string;
  status: 'scheduled' | 'live' | 'ended';
  title: string;
  description: string;
  playback_url: string;
  widgets: string[];
  slow_mode_seconds: number;
  started_at: string | null;
  ended_at: string | null;
  scheduled_at: string | null;
  page: { slug: string; name: string };
  event_id: string | null;
  peak_viewers: number;
  replay_url: string | null;
  reaction_kinds: string[];
  can_manage: boolean;
  can_moderate: boolean;
  can_view_responses: boolean;
  can_give?: boolean;
};

export type LiveWhen = 'upcoming' | 'live' | 'past' | 'all';

/** Services across the Pages the viewer follows or belongs to. */
export function useLiveFeed(when: LiveWhen) {
  return useQuery({
    queryKey: ['live', 'feed', when],
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/live/feed', { params: { query: { when } } })) as unknown as LiveRoom[],
  });
}

export function useLiveRoom(id: string | undefined) {
  return useQuery({
    queryKey: ['live', 'room', id],
    enabled: Boolean(id),
    // A scheduled service can go live at any moment; poll while the screen is open. The
    // realtime milestone replaces this with the room's WebSocket events.
    refetchInterval: (q) => (q.state.data?.status === 'ended' ? false : 15_000),
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/live/{room_id}', { params: { path: { room_id: id! } } })) as unknown as LiveRoom,
  });
}
