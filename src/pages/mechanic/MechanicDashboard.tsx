import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useDiagnostics } from '../../hooks/useDiagnostics';
import { DiagnosticForm } from '../../components/diagnostics/DiagnosticForm';
import { DiagnosticResult } from '../../components/diagnostics/DiagnosticResult';
import { databaseService, COLLECTIONS, Query } from '../../services/database';
import { ServiceRequest } from '../../types';
import { useWorkflowRealtime } from '../../hooks/useWorkflowRealtime';
import {
  MobileTabBar,
  WorkflowFeedControl,
  DashboardNavItem,
} from '../../components/dashboard/WorkflowFeedPanel';
import {
  Wrench,
  ClipboardList,
  Bot,
  History,
  LogOut,
  Loader2,
  Save,
  CheckCircle2,
  UserCheck,
  Car,
} from 'lucide-react';

type MechanicTab = 'tasks' | 'diagnostic' | 'history';

const navItems: DashboardNavItem<MechanicTab>[] = [
  { id: 'tasks', label: 'My Tasks', icon: ClipboardList },
  { id: 'diagnostic', label: 'AI Diagnostic', icon: Bot },
  { id: 'history', label: 'History', icon: History },
];

export const MechanicDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const {
    analyzeSymptoms,
    currentSession,
    loading: diagnosticLoading,
    error: diagnosticError,
    setCurrentSession,
  } = useDiagnostics();

  const garageId = profile?.garageId;

  const [activeTab, setActiveTab] = useState<MechanicTab>('tasks');
  const [tasks, setTasks] = useState<ServiceRequest[]>([]);
  const [history, setHistory] = useState<ServiceRequest[]>([]);
  const [vehicleMap, setVehicleMap] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [taskStatus, setTaskStatus] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [costDrafts, setCostDrafts] = useState<Record<string, string>>({});
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);

  const loadAllTasksAndHistory = useCallback(async () => {
    if (!garageId) {
      setLoading(false);
      return;
    }

    const [requestsResult, vehicles] = await Promise.all([
      databaseService.listDocuments<ServiceRequest>(COLLECTIONS.SERVICE_REQUESTS, [
        Query.equal('garageId', garageId),
      ]),
      databaseService.listDocuments<any>(COLLECTIONS.VEHICLES),
    ]);

    const vMap: Record<string, any> = {};
    vehicles.forEach((v) => {
      vMap[v.$id] = v;
    });
    setVehicleMap(vMap);

    const activeList = requestsResult.filter(
      (request) => request.status === 'pending' || request.status === 'in_progress'
    );
    setTasks(activeList);
    setHistory(requestsResult.filter((request) => request.status === 'completed'));

    setTaskStatus((prev) => {
      const next: Record<string, string> = { ...prev };
      activeList.forEach((task) => {
        if (!next[task.$id]) {
          next[task.$id] = task.status;
        }
      });
      return next;
    });
  }, [garageId]);

  const loadData = useCallback(async () => {
    if (!garageId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await loadAllTasksAndHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load mechanic data.');
    } finally {
      setLoading(false);
    }
  }, [garageId, loadAllTasksAndHistory]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { connected, events, unreadCount, clearUnread, refreshFeed } = useWorkflowRealtime({
    scope: {
      userId: user?.$id,
      role: 'mechanic',
      name: profile?.fullName || user?.name || user?.email,
      garageId,
    },
    watchCollections: ['service_requests', 'vehicles'],
    onSync: () => {
      loadData();
    },
  });

  const handleClaimJob = async (task: ServiceRequest) => {
    if (!user) return;
    setSavingTaskId(task.$id);
    setError(null);
    setSaveSuccess(null);
    try {
      await databaseService.updateDocument(COLLECTIONS.SERVICE_REQUESTS, task.$id, {
        assignedMechanicId: user.$id,
        status: 'in_progress',
      });
      setTaskStatus((prev) => ({ ...prev, [task.$id]: 'in_progress' }));
      setSaveSuccess(`Claimed "${task.title}" and moved to In Progress.`);
      await loadAllTasksAndHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim job.');
    } finally {
      setSavingTaskId(null);
    }
  };

  const handleTaskUpdate = async (task: ServiceRequest) => {
    setSavingTaskId(task.$id);
    setError(null);
    setSaveSuccess(null);

    try {
      const nextStatus = taskStatus[task.$id] || task.status;
      const draft = (noteDrafts[task.$id] || '').trim();
      const author = profile?.fullName || user?.name || user?.email || 'Mechanic';
      const timestamp = new Date().toLocaleString();

      const updatedNotes = draft
        ? task.notes
          ? `${task.notes}\n[${timestamp}] ${author}: ${draft}`
          : `[${timestamp}] ${author}: ${draft}`
        : task.notes || '';

      const payload: Record<string, any> = {
        status: nextStatus,
        notes: updatedNotes,
      };

      if (!task.assignedMechanicId && user?.$id) {
        payload.assignedMechanicId = user.$id;
      }

      const costValue = (costDrafts[task.$id] || '').trim();
      if (nextStatus === 'completed' && costValue) {
        payload.finalCost = costValue;
      }

      await databaseService.updateDocument(COLLECTIONS.SERVICE_REQUESTS, task.$id, payload);

      setNoteDrafts((prev) => ({ ...prev, [task.$id]: '' }));
      setSaveSuccess(`Saved update for "${task.title}" — Garage Admin and Vehicle Owner synced.`);
      await loadAllTasksAndHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    } finally {
      setSavingTaskId(null);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const vehicleLabel = (vehicleId?: string) => {
    if (!vehicleId) return '—';
    const v = vehicleMap[vehicleId];
    return v ? `${v.make} ${v.model} (${v.year})` : vehicleId;
  };

  const displayName = profile?.fullName || user?.name || user?.email || 'Mechanic';
  const assignedToMe = tasks.filter((t) => t.assignedMechanicId === user?.$id);
  const unassignedQueue = tasks.filter((t) => !t.assignedMechanicId);
  const otherAssigned = tasks.filter(
    (t) => Boolean(t.assignedMechanicId) && t.assignedMechanicId !== user?.$id
  );

  const renderTaskCard = (task: ServiceRequest, allowClaim = false) => (
    <div key={task.$id} className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold">{task.title}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
            <Car className="h-4 w-4 text-brand-teal" />
            {vehicleLabel(task.vehicleId)}
          </p>
          {task.description && (
            <p className="mt-1 text-xs text-slate-400">{task.description}</p>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Created:{' '}
            {task.createdAt
              ? new Date(task.createdAt).toLocaleDateString()
              : new Date(task.$createdAt).toLocaleDateString()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {allowClaim && (
            <button
              type="button"
              disabled={savingTaskId === task.$id}
              onClick={() => handleClaimJob(task)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-teal px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Claim Job
            </button>
          )}
          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-300">
            {task.status}
          </span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
              Status
            </label>
            <select
              value={taskStatus[task.$id] || task.status}
              onChange={(e) =>
                setTaskStatus((prev) => ({
                  ...prev,
                  [task.$id]: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
            >
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {(taskStatus[task.$id] || task.status) === 'completed' && (
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
                Estimated / Final Cost (Optional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 150.00"
                value={costDrafts[task.$id] || ''}
                onChange={(e) =>
                  setCostDrafts((prev) => ({ ...prev, [task.$id]: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
            Append Work Log Note
          </label>
          <textarea
            value={noteDrafts[task.$id] || ''}
            onChange={(e) =>
              setNoteDrafts((prev) => ({
                ...prev,
                [task.$id]: e.target.value,
              }))
            }
            placeholder="Log inspection or repair step (appended to existing log)..."
            className="min-h-[90px] w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
          />
        </div>
      </div>

      {task.notes && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            Work Order History Log
          </p>
          <pre className="whitespace-pre-wrap rounded-xl bg-slate-800/60 p-4 text-sm text-slate-300">
            {task.notes}
          </pre>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={savingTaskId === task.$id}
          onClick={() => handleTaskUpdate(task)}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
        >
          {savingTaskId === task.$id ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save Update
        </button>
        <button
          type="button"
          onClick={() => navigate('/workshop')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-800"
        >
          <Wrench className="h-4 w-4 text-brand-teal" />
          Inspect in 3D Workshop
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 p-6 md:block">
        <div className="mb-8 flex items-center gap-3">
          <Wrench className="h-8 w-8 text-brand-teal" />
          <div>
            <h1 className="text-lg font-bold">AutoFix AI</h1>
            <p className="text-xs text-slate-400">Mechanic</p>
          </div>
        </div>

        <nav className="space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => navigate('/workshop')}
            className="mt-4 flex w-full items-center gap-3 rounded-xl border border-brand-teal/40 bg-brand-teal/15 px-4 py-3 text-sm font-semibold text-brand-teal transition-colors hover:bg-brand-teal/25"
          >
            <Wrench className="h-4 w-4" />
            3D TVET Workshop
          </button>
        </nav>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-6 py-4 backdrop-blur">
          <div>
            <h2 className="text-xl font-bold capitalize">
              {navItems.find((i) => i.id === activeTab)?.label || activeTab}
            </h2>
            <p className="text-xs text-slate-400">
              {garageId ? `Garage: ${garageId}` : 'No garage linked'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <WorkflowFeedControl
              connected={connected}
              events={events}
              unreadCount={unreadCount}
              onClearUnread={clearUnread}
              onRefresh={() => {
                refreshFeed();
                loadData();
              }}
            />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">{displayName}</p>
              <p className="text-xs text-slate-400">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <MobileTabBar items={navItems} activeTab={activeTab} onSelect={setActiveTab} />

        <main className="flex-1 overflow-y-auto p-6">
          {!garageId && activeTab !== 'diagnostic' && (
            <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              Your profile is not linked to a garage yet. Ask a garage admin to assign a
              garage ID.
            </div>
          )}

          {error && (
            <div className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}

          {saveSuccess && (
            <div className="mb-6 flex items-center gap-2 rounded-2xl border border-brand-teal/30 bg-brand-teal/10 p-4 text-sm text-brand-teal">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}

          {loading && activeTab !== 'diagnostic' ? (
            <div className="flex min-h-[300px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-brand-teal" />
            </div>
          ) : (
            <>
              {activeTab === 'tasks' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">Assigned to Me</p>
                      <p className="mt-2 text-3xl font-bold text-white">{assignedToMe.length}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">Unassigned Queue</p>
                      <p className="mt-2 text-3xl font-bold text-brand-teal">{unassignedQueue.length}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">In Progress (Garage)</p>
                      <p className="mt-2 text-3xl font-bold text-white">
                        {tasks.filter((t) => t.status === 'in_progress').length}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">Completed Jobs</p>
                      <p className="mt-2 text-3xl font-bold text-white">{history.length}</p>
                    </div>
                  </div>

                  {tasks.length === 0 ? (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">
                      No pending tasks in your garage queue.
                    </div>
                  ) : (
                    <>
                      {assignedToMe.length > 0 && (
                        <div className="space-y-4">
                          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                            Assigned to Me ({assignedToMe.length})
                          </h3>
                          {assignedToMe.map((task) => renderTaskCard(task, false))}
                        </div>
                      )}

                      {unassignedQueue.length > 0 && (
                        <div className="space-y-4">
                          <h3 className="text-sm font-bold uppercase tracking-wider text-brand-teal">
                            Unassigned Garage Queue ({unassignedQueue.length})
                          </h3>
                          {unassignedQueue.map((task) => renderTaskCard(task, true))}
                        </div>
                      )}

                      {otherAssigned.length > 0 && (
                        <div className="space-y-4">
                          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                            Other Team Bays ({otherAssigned.length})
                          </h3>
                          {otherAssigned.map((task) => renderTaskCard(task, false))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {activeTab === 'diagnostic' && (
                <div className="space-y-6">
                  {diagnosticError && (
                    <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                      {diagnosticError}
                    </div>
                  )}

                  {currentSession ? (
                    <DiagnosticResult response={currentSession.result} />
                  ) : (
                    <DiagnosticForm onSubmit={analyzeSymptoms} loading={diagnosticLoading} />
                  )}

                  {currentSession && (
                    <button
                      type="button"
                      onClick={() => setCurrentSession(null)}
                      className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
                    >
                      New Diagnosis
                    </button>
                  )}
                </div>
              )}

              {activeTab === 'history' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">Completed Service Requests</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Title</th>
                          <th className="px-6 py-3 font-semibold">Vehicle</th>
                          <th className="px-6 py-3 font-semibold">Final Cost</th>
                          <th className="px-6 py-3 font-semibold">Created</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {history.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-6 py-10 text-center text-slate-400">
                              No completed requests.
                            </td>
                          </tr>
                        ) : (
                          history.map((request) => (
                            <tr key={request.$id} className="hover:bg-slate-800/40">
                              <td className="px-6 py-4 font-medium">{request.title}</td>
                              <td className="px-6 py-4 text-slate-300">
                                {vehicleLabel(request.vehicleId)}
                              </td>
                              <td className="px-6 py-4 text-brand-teal">
                                {request.finalCost ? `$${request.finalCost}` : '—'}
                              </td>
                              <td className="px-6 py-4 text-slate-400">
                                {request.createdAt
                                  ? new Date(request.createdAt).toLocaleDateString()
                                  : new Date(request.$createdAt).toLocaleDateString()}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default MechanicDashboard;
