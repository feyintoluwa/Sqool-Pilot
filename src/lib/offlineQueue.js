const QUEUE_KEY = "sqool_offline_queue";

export function getQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

export function addToQueue(item) {
  // item: { id, label, data }
  const queue = getQueue();
  const entry = { ...item, id: item.id || `${Date.now()}-${Math.random()}`, timestamp: Date.now() };
  // Avoid duplicates by id
  const existing = queue.findIndex((q) => q.id === entry.id);
  if (existing >= 0) {
    queue[existing] = entry;
  } else {
    queue.push(entry);
  }
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new CustomEvent("offline-queue-update"));
  return entry.id;
}

export function removeFromQueue(id) {
  const queue = getQueue().filter((q) => q.id !== id);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new CustomEvent("offline-queue-update"));
}

export function clearQueue() {
  localStorage.removeItem(QUEUE_KEY);
  window.dispatchEvent(new CustomEvent("offline-queue-update"));
}