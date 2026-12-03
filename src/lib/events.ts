/**
 * Product telemetry for the pilot funnel: what happened, never content. Events queue in
 * memory and flush to POST /events/ in small batches — best-effort, so a dead network or a
 * rejected batch never blocks or breaks the action that produced the event.
 */
import { api, type Schemas } from '@/api/client';

type ProductEvent = Schemas['ProductEventInSchema'];
export type EventName = ProductEvent['name'];

const FLUSH_AFTER_MS = 5_000;
const FLUSH_AT = 10;

let queue: ProductEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;

/** Record a funnel moment. Fire-and-forget — callers should not await it. */
export function trackEvent(name: EventName, properties: ProductEvent['properties'] = {}) {
  queue.push({ name, ts: new Date().toISOString(), properties });
  if (queue.length >= FLUSH_AT) void flush();
  else if (!timer) timer = setTimeout(() => void flush(), FLUSH_AFTER_MS);
}

/** Send whatever is queued (called on the debounce and when the queue fills). */
export async function flush() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (flushing || !queue.length) return;
  const batch = queue.splice(0, queue.length);
  flushing = true;
  try {
    await api.POST('/api/v1/events/', { body: { events: batch } });
  } catch {
    // Telemetry is best-effort: a dropped batch must never surface as an app error.
  } finally {
    flushing = false;
  }
}
