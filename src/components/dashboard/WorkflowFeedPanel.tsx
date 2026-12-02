import React, { useState } from 'react';
import { Bell, RefreshCw, Radio, X } from 'lucide-react';
import type { WorkflowEvent } from '../../services/realtime/workflowRealtime';

export interface DashboardNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: React.ElementType;
}

interface MobileTabBarProps<T extends string> {
  items: DashboardNavItem<T>[];
  activeTab: T;
  onSelect: (tab: T) => void;
}

export function MobileTabBar<T extends string>({
  items,
  activeTab,
  onSelect,
}: MobileTabBarProps<T>) {
  return (
    <div className="flex gap-2 overflow-x-auto border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 md:hidden">
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              active
                ? 'bg-brand-teal text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

interface WorkflowFeedControlProps {
  connected: boolean;
  events: WorkflowEvent[];
  unreadCount: number;
  onClearUnread: () => void;
  onRefresh: () => void;
}

export const WorkflowFeedControl: React.FC<WorkflowFeedControlProps> = ({
  connected,
  events,
  unreadCount,
  onClearUnread,
  onRefresh,
}) => {
  const [open, setOpen] = useState(false);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) onClearUnread();
  };

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={onRefresh}
        title="Sync latest data"
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Sync</span>
      </button>

      <button
        type="button"
        onClick={toggle}
        className="relative inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
      >
        <Radio
          className={`h-3.5 w-3.5 ${
            connected ? 'text-brand-teal' : 'text-amber-400'
          }`}
        />
        <Bell className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Live Feed</span>
        {unreadCount > 0 && (
          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-teal px-1 text-[10px] font-bold text-slate-950">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 sm:w-96 rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <div>
              <h4 className="text-sm font-bold text-white">Real-Time Workflow Feed</h4>
              <p className="text-[11px] text-slate-400">
                {connected ? 'Connected to live WebSocket sync' : 'Cross-tab sync active'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-80 divide-y divide-slate-800 overflow-y-auto">
            {events.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No workflow activity yet. Actions across roles appear here in real time.
              </div>
            ) : (
              events.slice(0, 20).map((evt) => (
                <div key={evt.id} className="px-4 py-3 text-xs hover:bg-slate-800/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand-teal">{evt.title}</span>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {new Date(evt.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {evt.summary && <p className="mt-1 text-slate-300">{evt.summary}</p>}
                  {(evt.actorName || evt.actorRole) && (
                    <p className="mt-1 text-[10px] text-slate-500">
                      By {evt.actorName || evt.actorRole} ({evt.actorRole || 'system'})
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
