import "server-only";
import { EventEmitter } from "node:events";
import type { OrderView } from "@/server/orders";

// Same-instance push for the café feed. Serverless instances don't share
// memory, so the SSE route also polls the database every 2 s; this emitter
// only makes the common case (verify and feed on one instance) instant.

const g = globalThis as unknown as { __splashFeed?: EventEmitter };
const bus = (g.__splashFeed ??= new EventEmitter().setMaxListeners(500));

export function emitOrderEvent(slug: string, order: OrderView) {
  bus.emit(`paid:${slug}`, order);
}

export function onOrderEvent(slug: string, fn: (o: OrderView) => void): () => void {
  bus.on(`paid:${slug}`, fn);
  return () => bus.off(`paid:${slug}`, fn);
}
