import { useCallback, useEffect, useRef, useState } from 'react';
import {
  workflowRealtime,
  WorkflowEvent,
  WorkflowScope,
} from '../services/realtime/workflowRealtime';

interface UseWorkflowRealtimeOptions {
  scope: WorkflowScope;
  /** Collections that should trigger `onSync` when a matching remote event arrives */
  watchCollections?: string[];
  /** Called (debounced) when a matching remote event affects watched collections */
  onSync?: (event: WorkflowEvent) => void;
}

export function useWorkflowRealtime({
  scope,
  watchCollections,
  onSync,
}: UseWorkflowRealtimeOptions) {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<WorkflowEvent[]>([]);
  const [onlineRoles, setOnlineRoles] = useState<Record<string, number>>({});
  const [unreadCount, setUnreadCount] = useState(0);

  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  const watchRef = useRef(watchCollections);
  watchRef.current = watchCollections;

  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    workflowRealtime.setScope(scope);
  }, [
    scope.userId,
    scope.role,
    scope.name,
    scope.institutionId,
    scope.departmentId,
    scope.garageId,
  ]);

  useEffect(() => {
    const unsubscribe = workflowRealtime.subscribe(
      (event) => {
        if (!workflowRealtime.matchesScope(event, scopeRef.current)) return;

        // Ignore self-triggered refresh storms for events originated by the exact same user
        const isSelf = Boolean(scopeRef.current.userId && event.actorId === scopeRef.current.userId);
        if (!isSelf) {
          setUnreadCount((c) => c + 1);
        }

        const watched = watchRef.current;
        const collectionMatches =
          !watched || watched.length === 0 || watched.includes(event.collection);

        if (collectionMatches && !isSelf && onSyncRef.current) {
          if (debounceRef.current) clearTimeout(debounceRef.current);
          debounceRef.current = setTimeout(() => {
            onSyncRef.current?.(event);
          }, 220);
        }
      },
      (state) => {
        setConnected(state.connected);
        setEvents(state.events);
        setOnlineRoles(state.onlineRoles);
      }
    );

    return () => {
      unsubscribe();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const clearUnread = useCallback(() => setUnreadCount(0), []);

  const refreshFeed = useCallback(() => {
    workflowRealtime.fetchHttpSnapshot();
  }, []);

  return {
    connected,
    events,
    onlineRoles,
    unreadCount,
    clearUnread,
    refreshFeed,
    publishEvent: workflowRealtime.publishEvent.bind(workflowRealtime),
  };
}
