import {
  broadcastCrossTabUpdate,
  subscribeCrossTabUpdates,
  type CrossTabSyncTopic
} from './asyncStorage';

export function publishCrossTabChange<T = unknown>(topic: string, payload?: T): void {
  broadcastCrossTabUpdate(topic as CrossTabSyncTopic, payload);
}

export function subscribeCrossTabChanges(callback: (msg: { key?: string; scope?: string; topic?: string; payload?: unknown }) => void): () => void {
  return subscribeCrossTabUpdates((msg: { topic: string; payload?: unknown }) => {
    callback({
      key: msg.topic,
      scope: 'other',
      topic: msg.topic,
      payload: msg.payload
    });
  });
}
