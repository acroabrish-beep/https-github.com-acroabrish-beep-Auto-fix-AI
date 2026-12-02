import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { profilesService, ManagedProfileRole } from '../../services/database/profiles';
import { databaseService, COLLECTIONS, Query } from '../../services/database';
import { runAdminAction } from '../../services/ai/adminActions';
import { Permission, Role } from 'appwrite';
import { UserProfile, Department, Program, LearningModule, Assignment } from '../../types';
import { useWorkflowRealtime } from '../../hooks/useWorkflowRealtime';
import { MobileTabBar, WorkflowFeedControl, DashboardNavItem } from '../../components/dashboard/WorkflowFeedPanel';
import {
  GraduationCap,
  Users,
  BookOpen,
  LayoutDashboard,
  UserPlus,
  Plus,
  LogOut,
  Loader2,
  CheckCircle2,
} from 'lucide-react';

type SchoolTab = 'overview' | 'instructors' | 'students' | 'academics' | 'courses';

interface Counts {
  students: number;
  instructors: number;
  courses: number;
  departments: number;
  programs: number;
}

const navItems: DashboardNavItem<SchoolTab>[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'instructors', label: 'Manage Staff', icon: UserPlus },
  { id: 'students', label: 'Manage Students', icon: Users },
  { id: 'academics', label: 'Manage Academics', icon: BookOpen },
  { id: 'courses', label: 'Manage Courses', icon: BookOpen },
];

export const SchoolDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();

  const institutionId = profile?.institutionId;

  const [activeTab, setActiveTab] = useState<SchoolTab>('overview');
  const [counts, setCounts] = useState<Counts>({
    students: 0,
    instructors: 0,
    courses: 0,
    departments: 0,
    programs: 0,
  });
  const [instructors, setInstructors] = useState<UserProfile[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [studentProgress, setStudentProgress] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [staffForm, setStaffForm] = useState<{
    name: string;
    email: string;
    phone: string;
    role: ManagedProfileRole;
    departmentId: string;
  }>({
    name: '',
    email: '',
    phone: '',
    role: 'instructor',
    departmentId: '',
  });

  const [courses, setCourses] = useState<LearningModule[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [instructorAssignment, setInstructorAssignment] = useState({
    instructorId: '',
    courseId: '',
  });
  const [assigningInstructor, setAssigningInstructor] = useState(false);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [departmentName, setDepartmentName] = useState('');
  const [programForm, setProgramForm] = useState({
    name: '',
    departmentId: '',
    level: 'beginner',
  });
  const [academicsError, setAcademicsError] = useState<string | null>(null);
  const [academicsSuccess, setAcademicsSuccess] = useState<string | null>(null);
  const [creatingAcademic, setCreatingAcademic] = useState(false);

  const loadCounts = async () => {
    if (!institutionId) return;

    const [studentCount, instructorCount, courseCount, deptCount, progCount] = await Promise.all([
      databaseService.countDocuments(COLLECTIONS.PROFILES, [
        Query.equal('institutionId', institutionId),
        Query.equal('role', 'student'),
      ]),
      databaseService.countDocuments(COLLECTIONS.PROFILES, [
        Query.equal('institutionId', institutionId),
        Query.equal('role', 'instructor'),
      ]),
      databaseService.countDocuments(COLLECTIONS.LEARNING_MODULES),
      databaseService.countDocuments(COLLECTIONS.DEPARTMENTS, [
        Query.equal('institutionId', institutionId),
      ]),
      databaseService.countDocuments(COLLECTIONS.PROGRAMS, [
        Query.equal('institutionId', institutionId),
      ]),
    ]);

    setCounts({
      students: studentCount,
      instructors: instructorCount,
      courses: courseCount,
      departments: deptCount,
      programs: progCount,
    });
  };

  const loadInstructors = async () => {
    if (!institutionId) return;
    const [instResult, deptAdmins, assignDocs] = await Promise.all([
      databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES, [
        Query.equal('institutionId', institutionId),
        Query.equal('role', 'instructor'),
      ]),
      databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES, [
        Query.equal('institutionId', institutionId),
        Query.equal('role', 'department_admin'),
      ]),
      databaseService.listDocuments<Assignment>(COLLECTIONS.ASSIGNMENTS, [
        Query.equal('institutionId', institutionId),
      ]),
    ]);
    setInstructors([...instResult, ...deptAdmins]);
    setAssignments(assignDocs);
  };

  const loadStudents = async () => {
    if (!institutionId) return;
    const [result, progressDocs] = await Promise.all([
      databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES, [
        Query.equal('institutionId', institutionId),
        Query.equal('role', 'student'),
      ]),
      databaseService.listDocuments<any>(COLLECTIONS.LEARNING_PROGRESS),
    ]);
    setStudents(result);

    const byUser: Record<string, number[]> = {};
    progressDocs.forEach((doc) => {
      if (!byUser[doc.userId]) byUser[doc.userId] = [];
      byUser[doc.userId].push(Number(doc.progressPercent) || 0);
    });
    const avgMap: Record<string, number> = {};
    Object.entries(byUser).forEach(([uid, vals]) => {
      avgMap[uid] = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
    });
    setStudentProgress(avgMap);
  };

  const loadCourses = async () => {
    const result = await databaseService.listDocuments<LearningModule>(COLLECTIONS.LEARNING_MODULES);
    setCourses(result);
  };

  const loadDepartments = async () => {
    if (!institutionId) return;
    const result = await databaseService.listDocuments<Department>(COLLECTIONS.DEPARTMENTS, [
      Query.equal('institutionId', institutionId),
    ]);
    setDepartments(result);
  };

  const loadPrograms = async () => {
    if (!institutionId) return;
    const result = await databaseService.listDocuments<Program>(COLLECTIONS.PROGRAMS, [
      Query.equal('institutionId', institutionId),
    ]);
    setPrograms(result);
  };

  const loadData = useCallback(async () => {
    if (!institutionId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (activeTab === 'overview') {
        await loadCounts();
      } else if (activeTab === 'instructors') {
        await Promise.all([loadInstructors(), loadCourses(), loadDepartments()]);
      } else if (activeTab === 'students') {
        await Promise.all([loadStudents(), loadDepartments()]);
      } else if (activeTab === 'academics') {
        await Promise.all([loadDepartments(), loadPrograms(), loadCourses(), loadInstructors()]);
      } else if (activeTab === 'courses') {
        await Promise.all([loadCourses(), loadPrograms()]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load school data.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, institutionId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { connected, events, unreadCount, clearUnread, refreshFeed } = useWorkflowRealtime({
    scope: {
      userId: user?.$id,
      role: 'tvet_admin',
      name: profile?.fullName || user?.email,
      institutionId,
    },
    onSync: () => {
      loadData();
    },
  });

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const handleAddStaff = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!institutionId) {
      setFormError('Your account is not linked to a school.');
      return;
    }

    setCreating(true);
    try {
      await profilesService.createManagedProfile({
        role: staffForm.role,
        fullName: staffForm.name,
        email: staffForm.email,
        phone: staffForm.phone,
        departmentId: staffForm.departmentId || undefined,
      });

      setStaffForm({ name: '', email: '', phone: '', role: 'instructor', departmentId: '' });
      setFormSuccess(`${staffForm.role === 'department_admin' ? 'Department Admin' : 'Instructor'} created successfully.`);
      await Promise.all([loadInstructors(), loadCounts()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create staff profile.');
    } finally {
      setCreating(false);
    }
  };

  const handleUserDepartmentChange = async (target: UserProfile, departmentId: string) => {
    setError(null);
    setFormSuccess(null);
    try {
      await runAdminAction('assign_user_scope', {
        userId: target.userId,
        profileId: target.$id,
        departmentId,
      });
      setFormSuccess(`Updated department for ${target.fullName}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update department.');
    }
  };

  const handleAssignDepartmentHead = async (deptId: string, headId: string) => {
    setAcademicsError(null);
    setAcademicsSuccess(null);
    try {
      await runAdminAction('assign_department_head', {
        departmentId: deptId,
        headId,
      });
      setAcademicsSuccess('Department head assigned.');
      await loadDepartments();
    } catch (err) {
      setAcademicsError(err instanceof Error ? err.message : 'Failed to assign department head.');
    }
  };

  const handleAddDepartment = async (event: React.FormEvent) => {
    event.preventDefault();
    setAcademicsError(null);
    setAcademicsSuccess(null);

    if (!institutionId || !departmentName.trim()) return;

    setCreatingAcademic(true);
    try {
      await databaseService.createDocument(
        COLLECTIONS.DEPARTMENTS,
        {
          name: departmentName.trim(),
          institutionId,
          headId: '',
        },
        [Permission.read(Role.users())]
      );
      setDepartmentName('');
      setAcademicsSuccess('Department created successfully.');
      await loadDepartments();
    } catch (err) {
      setAcademicsError(err instanceof Error ? err.message : 'Failed to create department.');
    } finally {
      setCreatingAcademic(false);
    }
  };

  const handleAddProgram = async (event: React.FormEvent) => {
    event.preventDefault();
    setAcademicsError(null);
    setAcademicsSuccess(null);

    if (!institutionId || !programForm.name.trim() || !programForm.departmentId) return;

    setCreatingAcademic(true);
    try {
      await databaseService.createDocument(
        COLLECTIONS.PROGRAMS,
        {
          name: programForm.name.trim(),
          departmentId: programForm.departmentId,
          institutionId,
          level: programForm.level,
        },
        [Permission.read(Role.users())]
      );
      setProgramForm({ name: '', departmentId: '', level: 'beginner' });
      setAcademicsSuccess('Program created successfully.');
      await loadPrograms();
    } catch (err) {
      setAcademicsError(err instanceof Error ? err.message : 'Failed to create program.');
    } finally {
      setCreatingAcademic(false);
    }
  };

  const handleAssignCourseProgram = async (courseId: string, programId: string) => {
    setError(null);
    setFormSuccess(null);
    try {
      await databaseService.updateDocument(COLLECTIONS.LEARNING_MODULES, courseId, {
        programId: programId || null,
      });
      setFormSuccess('Course program assignment updated.');
      await loadCourses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign course.');
    }
  };

  const handleAssignInstructorCourse = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!institutionId || !instructorAssignment.instructorId || !instructorAssignment.courseId) return;

    setAssigningInstructor(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const targetInst = instructors.find((i) => i.userId === instructorAssignment.instructorId);
      await databaseService.createDocument(COLLECTIONS.ASSIGNMENTS, {
        title: 'Instructor Course Assignment',
        description: `Instructor assigned to course by TVET Admin.`,
        courseId: instructorAssignment.courseId,
        instructorId: instructorAssignment.instructorId,
        institutionId,
        departmentId: targetInst?.departmentId || '',
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      });
      setInstructorAssignment({ instructorId: '', courseId: '' });
      setFormSuccess('Instructor assigned to course successfully.');
      await loadInstructors();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to assign instructor.');
    } finally {
      setAssigningInstructor(false);
    }
  };

  const displayName = profile?.fullName || user?.name || user?.email || 'TVET Admin';

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 p-6 md:block">
        <div className="mb-8 flex items-center gap-3">
          <GraduationCap className="h-8 w-8 text-brand-teal" />
          <div>
            <h1 className="text-lg font-bold">AutoFix AI</h1>
            <p className="text-xs text-slate-400">TVET Admin</p>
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
            <p className="text-xs text-slate-400">
              {institutionId ? `Institution: ${institutionId}` : 'No institution linked'}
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
          {!institutionId && (
            <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              Your profile is not linked to a school yet. Ask a global admin to assign an
              institution ID.
            </div>
          )}

          {error && (
            <div className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}

          {formSuccess && activeTab !== 'instructors' && (
            <div className="mb-6 flex items-center gap-2 rounded-2xl border border-brand-teal/30 bg-brand-teal/10 p-4 text-sm text-brand-teal">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {formSuccess}
            </div>
          )}

          {loading ? (
            <div className="flex min-h-[300px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-brand-teal" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
                  <StatCard label="Total Students" value={counts.students} />
                  <StatCard label="Total Instructors" value={counts.instructors} />
                  <StatCard label="Departments" value={counts.departments} />
                  <StatCard label="Programs" value={counts.programs} />
                  <StatCard label="Active Courses" value={counts.courses} />
                </div>
              )}

              {activeTab === 'instructors' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                    <h3 className="mb-4 text-lg font-bold">Add Instructor or Department Admin</h3>

                    {formError && (
                      <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
                        {formError}
                      </div>
                    )}
                    {formSuccess && (
                      <div className="mb-4 flex items-center gap-2 rounded-xl border border-brand-teal/30 bg-brand-teal/10 p-3 text-sm text-brand-teal">
                        <CheckCircle2 className="h-4 w-4" />
                        {formSuccess}
                      </div>
                    )}

                    <form onSubmit={handleAddStaff} className="grid gap-4 md:grid-cols-2">
                      <input
                        required
                        type="text"
                        placeholder="Full name"
                        value={staffForm.name}
                        onChange={(e) =>
                          setStaffForm((prev) => ({ ...prev, name: e.target.value }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <input
                        required
                        type="email"
                        placeholder="Email address"
                        value={staffForm.email}
                        onChange={(e) =>
                          setStaffForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <input
                        type="tel"
                        placeholder="Phone number"
                        value={staffForm.phone}
                        onChange={(e) =>
                          setStaffForm((prev) => ({ ...prev, phone: e.target.value }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <select
                        value={staffForm.role}
                        onChange={(e) =>
                          setStaffForm((prev) => ({ ...prev, role: e.target.value as ManagedProfileRole }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      >
                        <option value="instructor">Instructor</option>
                        <option value="department_admin">Department Admin</option>
                      </select>
                      <select
                        value={staffForm.departmentId}
                        onChange={(e) =>
                          setStaffForm((prev) => ({ ...prev, departmentId: e.target.value }))
                        }
                        className="md:col-span-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      >
                        <option value="">Assign Department (Optional)</option>
                        {departments.map((d) => (
                          <option key={d.$id} value={d.$id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <div className="md:col-span-2">
                        <button
                          type="submit"
                          disabled={creating || !institutionId}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          {creating ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserPlus className="h-4 w-4" />
                          )}
                          Add Staff Member
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                    <div className="border-b border-slate-800 px-6 py-4">
                      <h3 className="text-lg font-bold">Instructors & Department Heads</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-300">
                          <tr>
                            <th className="px-6 py-3 font-semibold">Name</th>
                            <th className="px-6 py-3 font-semibold">Email</th>
                            <th className="px-6 py-3 font-semibold">Role</th>
                            <th className="px-6 py-3 font-semibold">Department</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {instructors.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="px-6 py-10 text-center text-slate-400">
                                No staff members found.
                              </td>
                            </tr>
                          ) : (
                            instructors.map((inst) => (
                              <tr key={inst.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{inst.fullName}</td>
                                <td className="px-6 py-4 text-slate-400">{inst.email}</td>
                                <td className="px-6 py-4 text-xs uppercase text-brand-teal font-semibold">
                                  {inst.role}
                                </td>
                                <td className="px-6 py-4">
                                  <select
                                    value={inst.departmentId || ''}
                                    onChange={(e) => handleUserDepartmentChange(inst, e.target.value)}
                                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                                  >
                                    <option value="">Unassigned</option>
                                    {departments.map((d) => (
                                      <option key={d.$id} value={d.$id}>
                                        {d.name}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                    <h3 className="mb-4 text-lg font-bold">Assign Instructor to Course</h3>
                    <form onSubmit={handleAssignInstructorCourse} className="grid gap-4 md:grid-cols-2">
                      <select
                        required
                        value={instructorAssignment.instructorId}
                        onChange={(e) =>
                          setInstructorAssignment((prev) => ({ ...prev, instructorId: e.target.value }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      >
                        <option value="">Select instructor</option>
                        {instructors
                          .filter((i) => i.role === 'instructor')
                          .map((instructor) => (
                            <option key={instructor.$id} value={instructor.userId}>
                              {instructor.fullName}
                            </option>
                          ))}
                      </select>
                      <select
                        required
                        value={instructorAssignment.courseId}
                        onChange={(e) =>
                          setInstructorAssignment((prev) => ({ ...prev, courseId: e.target.value }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      >
                        <option value="">Select course</option>
                        {courses.map((course) => (
                          <option key={course.$id} value={course.$id}>
                            {course.title}
                          </option>
                        ))}
                      </select>
                      <div className="md:col-span-2">
                        <button
                          type="submit"
                          disabled={assigningInstructor || !institutionId}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          {assigningInstructor && <Loader2 className="h-4 w-4 animate-spin" />}
                          Assign Instructor
                        </button>
                      </div>
                    </form>

                    {assignments.length > 0 && (
                      <div className="mt-6 border-t border-slate-800 pt-4">
                        <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                          Active Course Assignments ({assignments.length})
                        </h4>
                        <div className="space-y-2">
                          {assignments.slice(0, 8).map((a) => (
                            <div
                              key={a.$id}
                              className="flex items-center justify-between rounded-xl bg-slate-800/50 px-4 py-2 text-xs"
                            >
                              <span className="font-medium text-white">
                                {instructors.find((i) => i.userId === a.instructorId)?.fullName || a.instructorId}
                              </span>
                              <span className="text-brand-teal">
                                {courses.find((c) => c.$id === a.courseId)?.title || a.courseId}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'students' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">Students</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Name</th>
                          <th className="px-6 py-3 font-semibold">Email</th>
                          <th className="px-6 py-3 font-semibold">Department</th>
                          <th className="px-6 py-3 font-semibold">Progress</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {students.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-6 py-10 text-center text-slate-400">
                              No students found.
                            </td>
                          </tr>
                        ) : (
                          students.map((student) => {
                            const pct = studentProgress[student.userId] ?? 0;
                            return (
                              <tr key={student.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{student.fullName}</td>
                                <td className="px-6 py-4 text-slate-400">{student.email}</td>
                                <td className="px-6 py-4">
                                  <select
                                    value={student.departmentId || ''}
                                    onChange={(e) => handleUserDepartmentChange(student, e.target.value)}
                                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                                  >
                                    <option value="">Unassigned</option>
                                    {departments.map((d) => (
                                      <option key={d.$id} value={d.$id}>
                                        {d.name}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-2">
                                    <div className="h-2 w-24 rounded-full bg-slate-800 overflow-hidden">
                                      <div className="h-full bg-brand-teal" style={{ width: `${pct}%` }} />
                                    </div>
                                    <span className="text-xs text-slate-300">{pct}%</span>
                                  </div>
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

              {activeTab === 'academics' && (
                <div className="space-y-6">
                  {academicsError && (
                    <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                      {academicsError}
                    </div>
                  )}
                  {academicsSuccess && (
                    <div className="rounded-2xl border border-brand-teal/30 bg-brand-teal/10 p-4 text-sm text-brand-teal">
                      {academicsSuccess}
                    </div>
                  )}

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-4 text-lg font-bold">Add Department</h3>
                      <form onSubmit={handleAddDepartment} className="flex gap-3">
                        <input
                          required
                          type="text"
                          placeholder="Department name"
                          value={departmentName}
                          onChange={(e) => setDepartmentName(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        />
                        <button
                          type="submit"
                          disabled={creatingAcademic || !institutionId}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                          Add
                        </button>
                      </form>
                    </div>

                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-4 text-lg font-bold">Add Program</h3>
                      <form onSubmit={handleAddProgram} className="space-y-3">
                        <input
                          required
                          type="text"
                          placeholder="Program name"
                          value={programForm.name}
                          onChange={(e) =>
                            setProgramForm((prev) => ({ ...prev, name: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        />
                        <select
                          required
                          value={programForm.departmentId}
                          onChange={(e) =>
                            setProgramForm((prev) => ({ ...prev, departmentId: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        >
                          <option value="">Select department</option>
                          {departments.map((department) => (
                            <option key={department.$id} value={department.$id}>
                              {department.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={programForm.level}
                          onChange={(e) =>
                            setProgramForm((prev) => ({ ...prev, level: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        >
                          <option value="beginner">Beginner</option>
                          <option value="intermediate">Intermediate</option>
                          <option value="advanced">Advanced</option>
                        </select>
                        <button
                          type="submit"
                          disabled={creatingAcademic || !institutionId}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                          Add Program
                        </button>
                      </form>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                    <div className="border-b border-slate-800 px-6 py-4">
                      <h3 className="text-lg font-bold">Departments & Department Heads</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-300">
                          <tr>
                            <th className="px-6 py-3 font-semibold">Name</th>
                            <th className="px-6 py-3 font-semibold">Department Head</th>
                            <th className="px-6 py-3 font-semibold">Programs</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {departments.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="px-6 py-10 text-center text-slate-400">
                                No departments found.
                              </td>
                            </tr>
                          ) : (
                            departments.map((department) => (
                              <tr key={department.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{department.name}</td>
                                <td className="px-6 py-4">
                                  <select
                                    value={department.headId || ''}
                                    onChange={(e) => handleAssignDepartmentHead(department.$id, e.target.value)}
                                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                                  >
                                    <option value="">Unassigned</option>
                                    {instructors.map((inst) => (
                                      <option key={inst.$id} value={inst.userId}>
                                        {inst.fullName} ({inst.role})
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-6 py-4 text-slate-400">
                                  {programs.filter((program) => program.departmentId === department.$id).length}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'courses' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">Assign Courses to Programs</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Course</th>
                          <th className="px-6 py-3 font-semibold">Level</th>
                          <th className="px-6 py-3 font-semibold">Program</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {courses.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="px-6 py-10 text-center text-slate-400">
                              No courses found.
                            </td>
                          </tr>
                        ) : (
                          courses.map((course) => (
                            <tr key={course.$id} className="hover:bg-slate-800/40">
                              <td className="px-6 py-4 font-medium">{course.title}</td>
                              <td className="px-6 py-4 text-slate-400 capitalize">{course.level}</td>
                              <td className="px-6 py-4">
                                <select
                                  value={course.programId || ''}
                                  onChange={(e) =>
                                    handleAssignCourseProgram(course.$id, e.target.value)
                                  }
                                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                                >
                                  <option value="">Unassigned</option>
                                  {programs.map((program) => (
                                    <option key={program.$id} value={program.$id}>
                                      {program.name}
                                    </option>
                                  ))}
                                </select>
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

const StatCard: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
    <p className="text-sm font-medium text-slate-400">{label}</p>
    <p className="mt-3 text-4xl font-bold text-white">{value}</p>
  </div>
);

export default SchoolDashboard;
