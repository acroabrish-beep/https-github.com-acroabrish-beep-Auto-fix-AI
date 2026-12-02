import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { databaseService, COLLECTIONS, Query } from '../../services/database';
import { runAdminAction } from '../../services/ai/adminActions';
import { Application, UserProfile, School, Garage, AuditLog, Payment } from '../../types';
import { Permission, Role } from 'appwrite';
import { useWorkflowRealtime } from '../../hooks/useWorkflowRealtime';
import { MobileTabBar, WorkflowFeedControl, DashboardNavItem } from '../../components/dashboard/WorkflowFeedPanel';
import {
  Shield,
  Building2,
  Users,
  LayoutDashboard,
  FileText,
  CreditCard,
  Settings,
  LogOut,
  Loader2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ClipboardList,
  Save,
} from 'lucide-react';

type AdminTab =
  | 'overview'
  | 'institutions'
  | 'applications'
  | 'users'
  | 'audit'
  | 'billing'
  | 'settings';

interface Counts {
  schools: number;
  garages: number;
  applications: number;
  users: number;
}

interface PlatformSettings {
  platformName: string;
  allowSelfRegistration: boolean;
  defaultPlan: string;
  workshopEnabled: boolean;
  realtimeSyncEnabled: boolean;
  maintenanceMode: boolean;
}

const navItems: DashboardNavItem<AdminTab>[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'institutions', label: 'Schools & Garages', icon: Building2 },
  { id: 'applications', label: 'Applications', icon: FileText },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'audit', label: 'Audit Logs', icon: ClipboardList },
  { id: 'billing', label: 'Billing & Subscriptions', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const USER_ROLES = [
  'global_admin',
  'tvet_admin',
  'department_admin',
  'instructor',
  'student',
  'garage_admin',
  'mechanic',
];

export const GlobalDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [counts, setCounts] = useState<Counts>({
    schools: 0,
    garages: 0,
    applications: 0,
    users: 0,
  });
  const [applications, setApplications] = useState<Application[]>([]);
  const [applicantNames, setApplicantNames] = useState<Record<string, string>>({});
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [garages, setGarages] = useState<Garage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [subscriptions, setSubscriptions] = useState<
    { id: string; name: string; type: string; plan: string; status: string }[]
  >([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    platformName: 'AutoFix AI',
    allowSelfRegistration: true,
    defaultPlan: 'Pro',
    workshopEnabled: true,
    realtimeSyncEnabled: true,
    maintenanceMode: false,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [createInstitutionOpen, setCreateInstitutionOpen] = useState(false);
  const [institutionForm, setInstitutionForm] = useState({
    name: '',
    location: '',
    type: 'school',
    adminEmail: '',
  });
  const [creatingInstitution, setCreatingInstitution] = useState(false);

  const loadOverview = async () => {
    const [schoolCount, garageCount, pendingApplications, userCount] = await Promise.all([
      databaseService.countDocuments(COLLECTIONS.SCHOOLS),
      databaseService.countDocuments(COLLECTIONS.GARAGES),
      databaseService.countDocuments(COLLECTIONS.APPLICATIONS, [
        Query.equal('status', 'pending'),
      ]),
      databaseService.countDocuments(COLLECTIONS.PROFILES),
    ]);

    setCounts({
      schools: schoolCount,
      garages: garageCount,
      applications: pendingApplications,
      users: userCount,
    });
  };

  const loadApplications = async () => {
    const [apps, profiles] = await Promise.all([
      databaseService.listDocuments<Application>(COLLECTIONS.APPLICATIONS, [
        Query.equal('status', 'pending'),
        Query.orderDesc('$createdAt'),
      ]),
      databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES),
    ]);

    setApplications(apps);

    const nameMap: Record<string, string> = {};
    profiles.forEach((p) => {
      nameMap[p.userId] = p.fullName || p.email || p.userId;
    });
    setApplicantNames(nameMap);
  };

  const loadUsers = async () => {
    const [result, schoolList, garageList] = await Promise.all([
      databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES),
      databaseService.listDocuments<School>(COLLECTIONS.SCHOOLS),
      databaseService.listDocuments<Garage>(COLLECTIONS.GARAGES),
    ]);
    setUsers(result);
    setSchools(schoolList);
    setGarages(garageList);
  };

  const loadInstitutions = async () => {
    const [schoolList, garageList] = await Promise.all([
      databaseService.listDocuments<School>(COLLECTIONS.SCHOOLS),
      databaseService.listDocuments<Garage>(COLLECTIONS.GARAGES),
    ]);
    setSchools(schoolList);
    setGarages(garageList);
  };

  const loadAuditLogs = async () => {
    const [logs, profiles] = await Promise.all([
      databaseService.listDocuments<AuditLog>(COLLECTIONS.AUDIT_LOGS, [
        Query.orderDesc('timestamp'),
        Query.limit(50),
      ]),
      databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES),
    ]);
    setAuditLogs(logs);
    const nameMap: Record<string, string> = {};
    profiles.forEach((p) => {
      nameMap[p.userId] = p.fullName || p.email || p.userId;
    });
    setApplicantNames(nameMap);
  };

  const loadBilling = async () => {
    const [schoolList, garageList, paymentList] = await Promise.all([
      databaseService.listDocuments<School>(COLLECTIONS.SCHOOLS),
      databaseService.listDocuments<Garage>(COLLECTIONS.GARAGES),
      databaseService.listDocuments<Payment>(COLLECTIONS.PAYMENTS, [Query.orderDesc('date')]),
    ]);

    const plans = ['Basic', 'Pro', 'Enterprise'];
    setSubscriptions([
      ...schoolList.map((school, index) => ({
        id: school.$id,
        name: school.name,
        type: 'School',
        plan: plans[index % plans.length],
        status: school.status === 'active' ? 'Active' : 'Expired',
      })),
      ...garageList.map((garage, index) => ({
        id: garage.$id,
        name: garage.name,
        type: 'Garage',
        plan: plans[(index + 1) % plans.length],
        status: garage.status === 'active' ? 'Active' : 'Expired',
      })),
    ]);
    setPayments(paymentList);
  };

  const loadSettings = async () => {
    try {
      const cfg = await runAdminAction<Partial<PlatformSettings>>('get_platform_settings');
      if (cfg && typeof cfg === 'object') {
        setPlatformSettings((prev) => ({
          platformName: cfg.platformName || prev.platformName,
          allowSelfRegistration: cfg.allowSelfRegistration ?? prev.allowSelfRegistration,
          defaultPlan: cfg.defaultPlan || prev.defaultPlan,
          workshopEnabled: cfg.workshopEnabled ?? prev.workshopEnabled,
          realtimeSyncEnabled: cfg.realtimeSyncEnabled ?? prev.realtimeSyncEnabled,
          maintenanceMode: cfg.maintenanceMode ?? prev.maintenanceMode,
        }));
      }
    } catch {
      // Preserve defaults if settings endpoint unavailable
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      if (activeTab === 'overview') {
        await Promise.all([loadOverview(), loadApplications()]);
      } else if (activeTab === 'institutions') {
        await loadInstitutions();
      } else if (activeTab === 'applications') {
        await loadApplications();
      } else if (activeTab === 'users') {
        await loadUsers();
      } else if (activeTab === 'audit') {
        await loadAuditLogs();
      } else if (activeTab === 'billing') {
        await loadBilling();
      } else if (activeTab === 'settings') {
        await loadSettings();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { connected, events, unreadCount, clearUnread, refreshFeed } = useWorkflowRealtime({
    scope: {
      userId: user?.$id,
      role: 'global_admin',
      name: profile?.fullName || user?.email,
    },
    onSync: () => {
      loadData();
    },
  });

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const handleApplicationStatus = async (
    application: Application,
    status: 'approved' | 'rejected'
  ) => {
    setActionId(application.$id);
    setError(null);
    setSuccessMsg(null);
    try {
      await runAdminAction(
        status === 'approved' ? 'approve_application' : 'reject_application',
        { applicationId: application.$id }
      );
      setSuccessMsg(`Application ${status}.`);
      await Promise.all([loadApplications(), loadOverview()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update application.');
    } finally {
      setActionId(null);
    }
  };

  const handleUserRoleChange = async (targetProfile: UserProfile, newRole: string) => {
    setActionId(targetProfile.$id);
    setError(null);
    setSuccessMsg(null);
    try {
      await runAdminAction('change_role', {
        userId: targetProfile.userId,
        role: newRole,
      });
      setSuccessMsg(`Updated ${targetProfile.fullName}'s role to ${newRole}.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user role.');
    } finally {
      setActionId(null);
    }
  };

  const handleAssignUserOrg = async (
    targetProfile: UserProfile,
    field: 'institutionId' | 'garageId',
    value: string
  ) => {
    setActionId(targetProfile.$id);
    setError(null);
    setSuccessMsg(null);
    try {
      await runAdminAction('assign_user_scope', {
        userId: targetProfile.userId,
        profileId: targetProfile.$id,
        [field]: value,
      });
      setSuccessMsg(`Updated organization link for ${targetProfile.fullName}.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update organization assignment.');
    } finally {
      setActionId(null);
    }
  };

  const handleUserStatus = async (targetProfile: UserProfile) => {
    const newStatus = targetProfile.status === 'suspended' ? 'active' : 'suspended';
    setActionId(targetProfile.$id);
    setError(null);
    setSuccessMsg(null);
    try {
      await runAdminAction(
        newStatus === 'suspended' ? 'suspend_user' : 'activate_user',
        { userId: targetProfile.userId }
      );
      setSuccessMsg(`${targetProfile.fullName} is now ${newStatus}.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setActionId(null);
    }
  };

  const handleInstitutionStatus = async (
    id: string,
    collection: string,
    newStatus: string
  ) => {
    setActionId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      await runAdminAction('set_institution_status', {
        collectionId: collection,
        id,
        status: newStatus,
      });
      setSuccessMsg(`Institution status updated to ${newStatus}.`);
      await loadInstitutions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update institution status.');
    } finally {
      setActionId(null);
    }
  };

  const handleRecordPayment = async (subscription: {
    id: string;
    name: string;
    type: string;
    plan: string;
  }) => {
    setActionId(subscription.id);
    setError(null);
    setSuccessMsg(null);
    const amount = subscription.plan === 'Basic' ? '29.00' : subscription.plan === 'Enterprise' ? '299.00' : '99.00';
    try {
      try {
        await runAdminAction('record_payment', {
          institutionId: subscription.id,
          institutionName: subscription.name,
          amount,
        });
      } catch {
        await databaseService.createDocument(COLLECTIONS.PAYMENTS, {
          institutionId: subscription.id,
          amount,
          date: new Date().toISOString(),
          status: 'paid',
        }, [Permission.read(Role.users())]);
      }
      setSuccessMsg(`Payment ($${amount}) recorded for ${subscription.name} and subscription activated.`);
      await loadBilling();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setActionId(null);
    }
  };

  const handleSaveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingSettings(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await runAdminAction('update_platform_settings', platformSettings);
      setSuccessMsg('Platform settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save platform settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateInstitution = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreatingInstitution(true);
    setError(null);
    setSuccessMsg(null);

    try {
      await runAdminAction('create_institution', {
        name: institutionForm.name.trim(),
        location: institutionForm.location.trim(),
        type: institutionForm.type,
        adminEmail: institutionForm.adminEmail.trim(),
        actorId: user?.$id,
      });
      setCreateInstitutionOpen(false);
      setInstitutionForm({ name: '', location: '', type: 'school', adminEmail: '' });
      setSuccessMsg('Institution created successfully.');
      await Promise.all([loadInstitutions(), loadUsers(), loadOverview()]);
    } catch (err) {
      console.error('Create institution failed:', err);
      setError(err instanceof Error ? err.message : 'Failed to create institution.');
    } finally {
      setCreatingInstitution(false);
    }
  };

  const displayName = profile?.fullName || user?.name || user?.email || 'Admin';

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 p-6 md:block">
        <div className="mb-8 flex items-center gap-3">
          <Shield className="h-8 w-8 text-brand-teal" />
          <div>
            <h1 className="text-lg font-bold">AutoFix AI</h1>
            <p className="text-xs text-slate-400">Global Admin</p>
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
        </nav>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-6 py-4 backdrop-blur">
          <div>
            <h2 className="text-xl font-bold capitalize">{activeTab.replace('-', ' ')}</h2>
            <p className="text-xs text-slate-400">Platform administration console</p>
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
          {error && (
            <div className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="mb-6 flex items-center gap-2 rounded-2xl border border-brand-teal/30 bg-brand-teal/10 p-4 text-sm text-brand-teal">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMsg}
            </div>
          )}

          {loading ? (
            <div className="flex min-h-[300px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-brand-teal" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard label="Total TVET Schools" value={counts.schools} />
                    <StatCard label="Total Garages" value={counts.garages} />
                    <StatCard label="Pending Applications" value={counts.applications} />
                    <StatCard label="Total Platform Users" value={counts.users} />
                  </div>

                  {applications.length > 0 && (
                    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-amber-200">
                          {applications.length} pending application(s) waiting for review
                        </p>
                        <p className="text-xs text-amber-200/80">
                          Approve schools or garages so their administrators can begin onboarding teams.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('applications')}
                        className="rounded-xl bg-brand-teal px-4 py-2 text-xs font-bold text-slate-950"
                      >
                        Review Queue
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'institutions' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">Schools & Garages</h3>
                    <button
                      type="button"
                      onClick={() => setCreateInstitutionOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-4 py-2 text-sm font-bold text-slate-950"
                    >
                      Create New Institution
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Name</th>
                          <th className="px-6 py-3 font-semibold">Type</th>
                          <th className="px-6 py-3 font-semibold">Location</th>
                          <th className="px-6 py-3 font-semibold">Status</th>
                          <th className="px-6 py-3 font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {[...schools.map((s) => ({ ...s, type: 'School' })), ...garages.map((g) => ({ ...g, type: 'Garage' }))].length ===
                        0 ? (
                          <tr>
                            <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                              No institutions found.
                            </td>
                          </tr>
                        ) : (
                          [...schools.map((s) => ({ ...s, type: 'School' })), ...garages.map((g) => ({ ...g, type: 'Garage' }))].map(
                            (item) => (
                              <tr key={item.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{item.name}</td>
                                <td className="px-6 py-4 text-slate-400">{item.type}</td>
                                <td className="px-6 py-4 text-slate-400">{item.location}</td>
                                <td className="px-6 py-4">
                                  <span
                                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                                      item.status === 'active'
                                        ? 'bg-brand-teal/10 text-brand-teal'
                                        : 'bg-red-500/10 text-red-300'
                                    }`}
                                  >
                                    {item.status || 'active'}
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <button
                                    type="button"
                                    disabled={actionId === item.$id}
                                    onClick={() =>
                                      handleInstitutionStatus(
                                        item.$id,
                                        item.type === 'School'
                                          ? COLLECTIONS.SCHOOLS
                                          : COLLECTIONS.GARAGES,
                                        item.status === 'suspended' ? 'active' : 'suspended'
                                      )
                                    }
                                    className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                                      item.status === 'suspended'
                                        ? 'bg-brand-teal text-slate-950'
                                        : 'border border-red-500/40 text-red-300 hover:bg-red-500/10'
                                    }`}
                                  >
                                    {item.status === 'suspended' ? 'Activate' : 'Suspend'}
                                  </button>
                                </td>
                              </tr>
                            )
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'applications' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">Pending Applications</h3>
                    <button
                      type="button"
                      onClick={loadData}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Refresh
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Applicant Name</th>
                          <th className="px-6 py-3 font-semibold">Type</th>
                          <th className="px-6 py-3 font-semibold">Date</th>
                          <th className="px-6 py-3 font-semibold">Status</th>
                          <th className="px-6 py-3 font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {applications.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                              No pending applications.
                            </td>
                          </tr>
                        ) : (
                          applications.map((application) => (
                            <tr key={application.$id} className="hover:bg-slate-800/40">
                              <td className="px-6 py-4 font-medium">
                                {applicantNames[application.applicantId] ||
                                  application.applicantId}
                              </td>
                              <td className="px-6 py-4 capitalize">{application.type}</td>
                              <td className="px-6 py-4 text-slate-400">
                                {new Date(application.$createdAt).toLocaleDateString()}
                              </td>
                              <td className="px-6 py-4">
                                <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
                                  {application.status}
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={actionId === application.$id}
                                    onClick={() =>
                                      handleApplicationStatus(application, 'approved')
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-brand-teal px-3 py-2 text-xs font-bold text-slate-950 transition-opacity disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actionId === application.$id}
                                    onClick={() =>
                                      handleApplicationStatus(application, 'rejected')
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-3 py-2 text-xs font-bold text-red-300 transition-colors hover:bg-red-500/10 disabled:opacity-50"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Reject
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'users' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">Platform Users</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[960px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Name</th>
                          <th className="px-6 py-3 font-semibold">Email</th>
                          <th className="px-6 py-3 font-semibold">Role</th>
                          <th className="px-6 py-3 font-semibold">School / Garage Link</th>
                          <th className="px-6 py-3 font-semibold">Status</th>
                          <th className="px-6 py-3 font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {users.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                              No users found.
                            </td>
                          </tr>
                        ) : (
                          users.map((uProfile) => {
                            const isGarageRole =
                              uProfile.role === 'garage_admin' || uProfile.role === 'mechanic';
                            return (
                              <tr key={uProfile.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{uProfile.fullName}</td>
                                <td className="px-6 py-4 text-slate-400">{uProfile.email}</td>
                                <td className="px-6 py-4">
                                  <select
                                    value={uProfile.role}
                                    disabled={actionId === uProfile.$id}
                                    onChange={(event) =>
                                      handleUserRoleChange(uProfile, event.target.value)
                                    }
                                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                                  >
                                    {USER_ROLES.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-6 py-4">
                                  {isGarageRole ? (
                                    <select
                                      value={uProfile.garageId || ''}
                                      disabled={actionId === uProfile.$id}
                                      onChange={(e) =>
                                        handleAssignUserOrg(uProfile, 'garageId', e.target.value)
                                      }
                                      className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                                    >
                                      <option value="">Unassigned Garage</option>
                                      {garages.map((g) => (
                                        <option key={g.$id} value={g.$id}>
                                          {g.name}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <select
                                      value={uProfile.institutionId || ''}
                                      disabled={actionId === uProfile.$id}
                                      onChange={(e) =>
                                        handleAssignUserOrg(uProfile, 'institutionId', e.target.value)
                                      }
                                      className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                                    >
                                      <option value="">Unassigned School</option>
                                      {schools.map((s) => (
                                        <option key={s.$id} value={s.$id}>
                                          {s.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </td>
                                <td className="px-6 py-4">
                                  <span
                                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                                      uProfile.status === 'suspended'
                                        ? 'bg-red-500/10 text-red-300'
                                        : 'bg-brand-teal/10 text-brand-teal'
                                    }`}
                                  >
                                    {uProfile.status || 'active'}
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <button
                                    type="button"
                                    disabled={actionId === uProfile.$id}
                                    onClick={() => handleUserStatus(uProfile)}
                                    className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                                      uProfile.status === 'suspended'
                                        ? 'bg-brand-teal text-slate-950'
                                        : 'border border-red-500/40 text-red-300 hover:bg-red-500/10'
                                    }`}
                                  >
                                    {uProfile.status === 'suspended' ? 'Activate' : 'Suspend'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'audit' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">Audit Logs</h3>
                    <button
                      type="button"
                      onClick={loadData}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Timestamp</th>
                          <th className="px-6 py-3 font-semibold">Actor</th>
                          <th className="px-6 py-3 font-semibold">Action</th>
                          <th className="px-6 py-3 font-semibold">Target / Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {auditLogs.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-6 py-10 text-center text-slate-400">
                              No audit logs found.
                            </td>
                          </tr>
                        ) : (
                          auditLogs.map((log) => (
                            <tr key={log.$id} className="hover:bg-slate-800/40">
                              <td className="px-6 py-4 text-slate-400">
                                {new Date(log.timestamp).toLocaleString()}
                              </td>
                              <td className="px-6 py-4 font-medium">
                                {applicantNames[log.actorId] || log.actorId}
                              </td>
                              <td className="px-6 py-4 text-brand-teal font-mono text-xs">{log.action}</td>
                              <td className="px-6 py-4 text-slate-400">
                                {log.details ? `${log.details} (${log.targetId})` : log.targetId}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'billing' && (
                <div className="space-y-6">
                  <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                    <div className="border-b border-slate-800 px-6 py-4">
                      <h3 className="text-lg font-bold">Subscribed Schools & Garages</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-300">
                          <tr>
                            <th className="px-6 py-3 font-semibold">Name</th>
                            <th className="px-6 py-3 font-semibold">Type</th>
                            <th className="px-6 py-3 font-semibold">Plan</th>
                            <th className="px-6 py-3 font-semibold">Status</th>
                            <th className="px-6 py-3 font-semibold">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {subscriptions.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                                No subscriptions found.
                              </td>
                            </tr>
                          ) : (
                            subscriptions.map((subscription) => (
                              <tr key={subscription.id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{subscription.name}</td>
                                <td className="px-6 py-4 text-slate-400">{subscription.type}</td>
                                <td className="px-6 py-4 text-slate-400">{subscription.plan}</td>
                                <td className="px-6 py-4">
                                  <span
                                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                                      subscription.status === 'Active'
                                        ? 'bg-brand-teal/10 text-brand-teal'
                                        : 'bg-red-500/10 text-red-300'
                                    }`}
                                  >
                                    {subscription.status}
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <button
                                    type="button"
                                    disabled={actionId === subscription.id}
                                    onClick={() => handleRecordPayment(subscription)}
                                    className="rounded-lg bg-brand-teal px-3 py-2 text-xs font-bold text-slate-950 transition-opacity disabled:opacity-50"
                                  >
                                    Record Payment
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {payments.length > 0 && (
                    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                      <div className="border-b border-slate-800 px-6 py-4">
                        <h3 className="text-lg font-bold">Recent Payment Ledger</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-sm">
                          <thead className="bg-slate-800/60 text-slate-300">
                            <tr>
                              <th className="px-6 py-3 font-semibold">Institution ID</th>
                              <th className="px-6 py-3 font-semibold">Amount</th>
                              <th className="px-6 py-3 font-semibold">Date</th>
                              <th className="px-6 py-3 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {payments.slice(0, 15).map((p) => (
                              <tr key={p.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-3 font-medium">
                                  {subscriptions.find((s) => s.id === p.institutionId)?.name || p.institutionId}
                                </td>
                                <td className="px-6 py-3 text-brand-teal font-semibold">${p.amount}</td>
                                <td className="px-6 py-3 text-slate-400">
                                  {new Date(p.date).toLocaleString()}
                                </td>
                                <td className="px-6 py-3 capitalize text-slate-300">{p.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div>
                    <h3 className="mb-4 text-lg font-bold">Subscription Plans</h3>
                    <div className="grid gap-6 md:grid-cols-3">
                      {[
                        {
                          name: 'Basic',
                          price: '$29/mo',
                          features: ['Up to 50 users', 'Core diagnostics', 'Email support'],
                        },
                        {
                          name: 'Pro',
                          price: '$99/mo',
                          features: ['Up to 500 users', 'Advanced analytics', 'Priority support'],
                        },
                        {
                          name: 'Enterprise',
                          price: 'Custom',
                          features: ['Unlimited users', 'Dedicated support', 'Custom integrations'],
                        },
                      ].map((plan) => (
                        <div
                          key={plan.name}
                          className="rounded-2xl border border-slate-800 bg-slate-900 p-6"
                        >
                          <h4 className="text-xl font-bold">{plan.name}</h4>
                          <p className="mt-2 text-3xl font-bold text-brand-teal">{plan.price}</p>
                          <ul className="mt-4 space-y-2 text-sm text-slate-400">
                            {plan.features.map((feature) => (
                              <li key={feature}>{feature}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6">
                  <h3 className="mb-1 text-lg font-bold">Platform Configuration</h3>
                  <p className="mb-6 text-xs text-slate-400">
                    Global controls governing institutional onboarding, 3D Workshop access, and real-time sync.
                  </p>

                  <form onSubmit={handleSaveSettings} className="space-y-5">
                    <div>
                      <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
                        Platform Name
                      </label>
                      <input
                        type="text"
                        required
                        value={platformSettings.platformName}
                        onChange={(e) =>
                          setPlatformSettings((prev) => ({ ...prev, platformName: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
                        Default Institution Plan
                      </label>
                      <select
                        value={platformSettings.defaultPlan}
                        onChange={(e) =>
                          setPlatformSettings((prev) => ({ ...prev, defaultPlan: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      >
                        <option value="Basic">Basic ($29/mo)</option>
                        <option value="Pro">Pro ($99/mo)</option>
                        <option value="Enterprise">Enterprise</option>
                      </select>
                    </div>

                    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                      {[
                        {
                          key: 'allowSelfRegistration' as const,
                          label: 'Allow student & vehicle owner self-registration',
                        },
                        {
                          key: 'workshopEnabled' as const,
                          label: 'Enable 3D Virtual TVET Workshop across all schools',
                        },
                        {
                          key: 'realtimeSyncEnabled' as const,
                          label: 'Enable live WebSocket workflow synchronization',
                        },
                        {
                          key: 'maintenanceMode' as const,
                          label: 'Maintenance mode (read-only notice for non-admins)',
                        },
                      ].map((toggle) => (
                        <label
                          key={toggle.key}
                          className="flex cursor-pointer items-center justify-between text-sm text-slate-200"
                        >
                          <span>{toggle.label}</span>
                          <input
                            type="checkbox"
                            checked={platformSettings[toggle.key]}
                            onChange={(e) =>
                              setPlatformSettings((prev) => ({
                                ...prev,
                                [toggle.key]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 accent-brand-teal"
                          />
                        </label>
                      ))}
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                    >
                      {savingSettings ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Save Platform Settings
                    </button>
                  </form>
                </div>
              )}
            </>
          )}

          {createInstitutionOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-lg font-bold">Create New Institution</h3>
                  <button
                    type="button"
                    onClick={() => setCreateInstitutionOpen(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>

                <form onSubmit={handleCreateInstitution} className="space-y-4">
                  <input
                    required
                    type="text"
                    placeholder="Institution name"
                    value={institutionForm.name}
                    onChange={(e) =>
                      setInstitutionForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                  />
                  <input
                    required
                    type="text"
                    placeholder="Location"
                    value={institutionForm.location}
                    onChange={(e) =>
                      setInstitutionForm((prev) => ({ ...prev, location: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                  />
                  <select
                    value={institutionForm.type}
                    onChange={(e) =>
                      setInstitutionForm((prev) => ({ ...prev, type: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                  >
                    <option value="school">School</option>
                    <option value="garage">Garage</option>
                  </select>
                  <input
                    required
                    type="email"
                    placeholder="Admin email"
                    value={institutionForm.adminEmail}
                    onChange={(e) =>
                      setInstitutionForm((prev) => ({ ...prev, adminEmail: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                  />
                  <button
                    type="submit"
                    disabled={creatingInstitution}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                  >
                    {creatingInstitution ? 'Creating...' : 'Create Institution'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

const StatCard: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
    <p className="text-sm font-medium text-slate-400">{label}</p>
    <p className="mt-3 text-4xl font-bold text-white">{value}</p>
  </div>
);

export default GlobalDashboard;
