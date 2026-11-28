import { syncBatch } from "./client.js";

const QUEUE_KEY = "sahayak_sync_queue_v1";

function makeUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function loadSyncQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveSyncQueue(items) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function enqueueSyncOperation(type, payload) {
  const queue = loadSyncQueue();
  const op = {
    id: makeUuid(),
    type,
    payload,
    retryCount: 0,
    queuedAt: new Date().toISOString(),
  };
  queue.push(op);
  saveSyncQueue(queue);
  return queue;
}

export async function flushSyncQueue() {
  const queue = loadSyncQueue();
  if (!queue.length) return { synced: 0, remaining: 0 };
  const res = await syncBatch(queue);
  const statusById = new Map((res.results || []).map((r) => [r.id, r.status]));
  const remaining = [];
  let syncedCount = 0;

  for (const op of queue) {
    const st = statusById.get(op.id);
    if (st === "synced" || st === "duplicate") {
      syncedCount += 1;
    } else {
      remaining.push({ ...op, retryCount: (op.retryCount || 0) + 1 });
    }
  }
  saveSyncQueue(remaining);
  return { synced: syncedCount, remaining: remaining.length, serverTime: res.server_time };
}
