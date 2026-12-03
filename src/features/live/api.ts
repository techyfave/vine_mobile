/** Live services: the Watch tab feed, a Page's services, and one room's state. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, type Schemas } from '@/api/client';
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

/** A Page's services, including its HQ's — for the Page's Live tab. */
export function usePageLive(slug: string, when: Exclude<LiveWhen, 'all'>, enabled = true) {
  return useQuery({
    queryKey: ['live', 'page', slug, when],
    enabled,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/live/', { params: { query: { page_slug: slug, when } } }),
      ) as unknown as LiveRoom[],
  });
}

export type LiveWidget = NonNullable<Schemas['LiveCreateSchema']['widgets']>[number];
export type LiveFields = Omit<Schemas['LiveCreateSchema'], 'page_slug' | 'event_id'>;

/** Schedule a service (no id) or update an existing one. */
export function useSaveLive(slug: string, id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: LiveFields) =>
      unwrap(
        id
          ? await api.PATCH('/api/v1/live/{room_id}', { params: { path: { room_id: id } }, body })
          : await api.POST('/api/v1/live/', { body: { ...body, page_slug: slug } }),
      ) as unknown as LiveRoom,
    onSuccess: (room) => {
      qc.setQueryData(['live', 'room', room.id], room);
      qc.invalidateQueries({ queryKey: ['live'] });
    },
  });
}

export function useEndLive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await api.POST('/api/v1/live/{room_id}/end', { params: { path: { room_id: id } } })) as unknown as LiveRoom,
    onSuccess: (room) => {
      qc.setQueryData(['live', 'room', room.id], room);
      qc.invalidateQueries({ queryKey: ['live'] });
    },
  });
}

/** RTMPS URL and stream key for the encoder. Fetched on demand — every view is audited server-side. */
export async function fetchIngest(id: string): Promise<{ rtmps_url: string; stream_key: string }> {
  return unwrap(await api.GET('/api/v1/live/{room_id}/ingest', { params: { path: { room_id: id } } })) as unknown as {
    rtmps_url: string;
    stream_key: string;
  };
}
