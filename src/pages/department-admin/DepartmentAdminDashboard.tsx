import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { databaseService, COLLECTIONS, Query } from '../../services/database';
import { profilesService } from '../../services/database/profiles';
import { studentsService } from '../../services/database/students';
import { labService } from '../../services/lab/labService';
import {
  UserProfile,
  Department,
  Program,
  LearningModule,
  Assignment,
  Submission,
  LabAttempt,
  LabAttemptInput,
} from '../../types';
import { useWorkflowRealtime } from '../../hooks/useWorkflowRealtime';
import { MobileTabBar, WorkflowFeedControl, DashboardNavItem } from '../../components/dashboard/WorkflowFeedPanel';
import {
  Building2,
  Users,
  BookOpen,
  BarChart3,
  LayoutDashboard,
  LogOut,
  Loader2,
  CheckCircle2,
  UserPlus,
  Download,
  X,
} from 'lucide-react';

type DeptTab = 'overview' | 'students' | 'instructors' | 'reports';

interface DepartmentAdminDashboardProps {
  departmentId?: string;
}

const navItems: DashboardNavItem<DeptTab>[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'instructors', label: 'Instructors & Courses', icon: BookOpen },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

export const DepartmentAdminDashboard: React.FC<DepartmentAdminDashboardProps> = ({ departmentId }) => {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();

  const effectiveDepartmentId = departmentId || profile?.departmentId || '';
  const institutionId = profile?.institutionId || '';

  const [activeTab, setActiveTab] = useState<DeptTab>('overview');
  const [department, setDepartment] = useState<Department | null>(null);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [instructors, setInstructors] = useState<UserProfile[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [courses, setCourses] = useState<LearningModule[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [progressByUser, setProgressByUser] = useState<Record<string, number>>({});
  const [labAttemptsByUser, setLabAttemptsByUser] = useState<Record<string, Array<LabAttempt | LabAttemptInput>>>({});
  const [attendanceToday, setAttendanceToday] = useState<Record<string, boolean>>({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<UserProfile | null>(null);
  const [markingAttendanceId, setMarkingAttendanceId] = useState<string | null>(null);

  const [instructorForm, setInstructorForm] = useState({
    name: '',
    email: '',
    phone: '',
  });
  const [creatingInstructor, setCreatingInstructor] = useState(false);

  const [courseAssignForm, setCourseAssignForm] = useState({
    instructorId: '',
    courseId: '',
  });
  const [assigningCourse, setAssigningCourse] = useState(false);

  const todayDate = new Date().toISOString().split('T')[0];

  const loadData = useCallback(async () => {
    if (!profile || profile.role !== 'department_admin') {
      setLoading(false);
      return;
    }

    if (!effectiveDepartmentId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [
        deptDoc,
        deptProfiles,
        instPrograms,
        allCourses,
        progressDocs,
        allLabAttempts,
        allAttendance,
        allAssignments,
        allSubmissions,
      ] = await Promise.all([
        databaseService.getDocument<Department>(COLLECTIONS.DEPARTMENTS, effectiveDepartmentId).catch(() => null),
        databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES, [
          Query.equal('departmentId', effectiveDepartmentId),
        ]),
        institutionId
          ? databaseService.listDocuments<Program>(COLLECTIONS.PROGRAMS, [
              Query.equal('institutionId', institutionId),
            ])
          : Promise.resolve([] as Program[]),
        databaseService.listDocuments<LearningModule>(COLLECTIONS.LEARNING_MODULES),
        databaseService.listDocuments<any>(COLLECTIONS.LEARNING_PROGRESS),
        labService.listAllLabAttempts(),
        databaseService.listDocuments<any>(COLLECTIONS.ATTENDANCE, [
          Query.equal('departmentId', effectiveDepartmentId),
        ]),
        institutionId
          ? databaseService.listDocuments<Assignment>(COLLECTIONS.ASSIGNMENTS, [
              Query.equal('institutionId', institutionId),
            ])
          : databaseService.listDocuments<Assignment>(COLLECTIONS.ASSIGNMENTS),
        databaseService.listDocuments<Submission>(COLLECTIONS.SUBMISSIONS),
      ]);

      setDepartment(deptDoc);
      setStudents(deptProfiles.filter((p) => p.role === 'student'));
      setInstructors(deptProfiles.filter((p) => p.role === 'instructor'));
      setPrograms(instPrograms.filter((p) => !p.departmentId || p.departmentId === effectiveDepartmentId));
      setCourses(allCourses);
      setAssignments(allAssignments);
      setSubmissions(allSubmissions);

      const progAgg: Record<string, number[]> = {};
      progressDocs.forEach((doc) => {
        if (!progAgg[doc.userId]) progAgg[doc.userId] = [];
        progAgg[doc.userId].push(Number(doc.progressPercent) || 0);
      });
      const avgProg: Record<string, number> = {};
      Object.entries(progAgg).forEach(([uid, vals]) => {
        avgProg[uid] = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
      });
      setProgressByUser(avgProg);

      const labsMap: Record<string, Array<LabAttempt | LabAttemptInput>> = {};
      allLabAttempts.forEach((attempt) => {
        if (!labsMap[attempt.userId]) labsMap[attempt.userId] = [];
        labsMap[attempt.userId].push(attempt);
      });
      setLabAttemptsByUser(labsMap);

      const todayMap: Record<string, boolean> = {};
      allAttendance
        .filter((a) => a.date === todayDate)
        .forEach((a) => {
          todayMap[a.userId] = Boolean(a.present);
        });
      setAttendanceToday(todayMap);
    } catch (err) {
      console.error('Failed to load department data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load department data.');
    } finally {
      setLoading(false);
    }
  }, [effectiveDepartmentId, institutionId, profile, todayDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { connected, events, unreadCount, clearUnread, refreshFeed } = useWorkflowRealtime({
    scope: {
      userId: user?.$id,
      role: 'department_admin',
      name: profile?.fullName || user?.email,
      institutionId,
      departmentId: effectiveDepartmentId,
    },
    onSync: () => {
      loadData();
    },
  });

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const handleMarkAttendance = async (student: UserProfile, present: boolean) => {
    if (!effectiveDepartmentId) return;
    setMarkingAttendanceId(student.userId);
    setError(null);
    setSuccessMsg(null);
    try {
      await studentsService.recordAttendance(student.userId, effectiveDepartmentId, todayDate, present);
      setAttendanceToday((prev) => ({ ...prev, [student.userId]: present }));
      setSuccessMsg(`Marked ${student.fullName} as ${present ? 'Present' : 'Absent'} for ${todayDate}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record attendance.');
    } finally {
      setMarkingAttendanceId(null);
    }
  };

  const handleAddInstructor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveDepartmentId) return;
    setCreatingInstructor(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await profilesService.createManagedProfile({
        fullName: instructorForm.name.trim(),
        email: instructorForm.email.trim(),
        phone: instructorForm.phone.trim(),
        role: 'instructor',
        departmentId: effectiveDepartmentId,
      });
      setInstructorForm({ name: '', email: '', phone: '' });
      setSuccessMsg('Department instructor added successfully.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create instructor.');
    } finally {
      setCreatingInstructor(false);
    }
  };

  const handleAssignInstructorToCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseAssignForm.instructorId || !courseAssignForm.courseId) return;
    setAssigningCourse(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await databaseService.createDocument(COLLECTIONS.ASSIGNMENTS, {
        title: 'Department Course Assignment',
        description: `Assigned by Department Admin (${department?.name || effectiveDepartmentId}).`,
        courseId: courseAssignForm.courseId,
        instructorId: courseAssignForm.instructorId,
        institutionId,
        departmentId: effectiveDepartmentId,
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      });
      setCourseAssignForm({ instructorId: '', courseId: '' });
      setSuccessMsg('Instructor assigned to course.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign instructor to course.');
    } finally {
      setAssigningCourse(false);
    }
  };

  const handleExportReport = () => {
    const rows = [
      ['Name', 'Email', 'Course Progress %', 'Workshop Lab Attempts', 'Best Lab Score %', 'Attendance Today'],
      ...students.map((s) => {
        const attempts = labAttemptsByUser[s.userId] || [];
        const bestLab = attempts.reduce((m, a) => Math.max(m, a.score), 0);
        const att =
          attendanceToday[s.userId] === undefined
            ? 'Unmarked'
            : attendanceToday[s.userId]
              ? 'Present'
              : 'Absent';
        return [
          `"${(s.fullName || '').replace(/"/g, '""')}"`,
          `"${(s.email || '').replace(/"/g, '""')}"`,
          String(progressByUser[s.userId] ?? 0),
          String(attempts.length),
          String(bestLab),
          att,
        ];
      }),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `department-report-${effectiveDepartmentId || 'export'}-${todayDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSuccessMsg('Department CSV report downloaded.');
  };

  if (profile && profile.role !== 'department_admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
        <div className="max-w-md text-center rounded-2xl border border-slate-800 bg-slate-900 p-8">
          <h1 className="text-2xl font-bold mb-2">403 Unauthorized</h1>
          <p className="text-slate-400 text-sm">
            Only Department Administrators can access this workspace.
          </p>
        </div>
      </div>
    );
  }

  const avgDepartmentProgress =
    students.length > 0
      ? Math.round(
          students.reduce((sum, s) => sum + (progressByUser[s.userId] ?? 0), 0) / students.length
        )
      : 0;

  const totalLabAttempts = Object.values(labAttemptsByUser).reduce((s, arr) => s + arr.length, 0);
  const avgLabScore =
    totalLabAttempts > 0
      ? Math.round(
          Object.values(labAttemptsByUser)
            .flat()
            .reduce((s, a) => s + a.score, 0) / totalLabAttempts
        )
      : 0;

  const displayName = profile?.fullName || user?.name || user?.email || 'Department Admin';

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 p-6 md:block">
        <div className="mb-8 flex items-center gap-3">
          <Building2 className="h-8 w-8 text-brand-teal" />
          <div>
            <h1 className="text-lg font-bold">AutoFix AI</h1>
            <p className="text-xs text-slate-400">Department Admin</p>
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
            <h2 className="text-xl font-bold capitalize">
              {navItems.find((i) => i.id === activeTab)?.label || activeTab}
            </h2>
            <p className="text-xs text-slate-400">
              {department?.name || (effectiveDepartmentId ? `Department: ${effectiveDepartmentId}` : 'No department linked')}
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
          {!effectiveDepartmentId && (
            <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              Your profile is not linked to a department yet. Ask your TVET Admin or Global Admin to assign a department ID.
            </div>
          )}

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
                    <StatCard label="Department Students" value={students.length} />
                    <StatCard label="Department Instructors" value={instructors.length} />
                    <StatCard label="Active Programs" value={programs.length} />
                    <StatCard label="Avg Course Progress" value={`${avgDepartmentProgress}%`} />
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-3 text-lg font-bold">Programs in {department?.name || 'Department'}</h3>
                      {programs.length === 0 ? (
                        <p className="text-sm text-slate-400">No programs assigned to this department yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {programs.map((prog) => (
                            <div
                              key={prog.$id}
                              className="flex items-center justify-between rounded-xl bg-slate-800/60 px-4 py-3"
                            >
                              <span className="font-medium text-sm">{prog.name}</span>
                              <span className="rounded-full bg-brand-teal/10 px-3 py-1 text-xs font-bold text-brand-teal">
                                {prog.level}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-3 text-lg font-bold">3D Workshop & Lab Performance</h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="rounded-xl bg-slate-800/60 p-4">
                          <p className="text-xs text-slate-400">Total Lab Attempts</p>
                          <p className="mt-1 text-2xl font-bold text-white">{totalLabAttempts}</p>
                        </div>
                        <div className="rounded-xl bg-slate-800/60 p-4">
                          <p className="text-xs text-slate-400">Average Lab Score</p>
                          <p className="mt-1 text-2xl font-bold text-brand-teal">{avgLabScore}%</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'students' && (
                <div className="space-y-6">
                  <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
                      <h3 className="text-lg font-bold">Department Student Roster</h3>
                      <span className="text-xs text-slate-400">Attendance date: {todayDate}</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[780px] text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-300">
                          <tr>
                            <th className="px-6 py-3 font-semibold">Student</th>
                            <th className="px-6 py-3 font-semibold">Email</th>
                            <th className="px-6 py-3 font-semibold">Course Progress</th>
                            <th className="px-6 py-3 font-semibold">3D Labs</th>
                            <th className="px-6 py-3 font-semibold">Attendance</th>
                            <th className="px-6 py-3 font-semibold">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {students.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                                No students enrolled in this department yet.
                              </td>
                            </tr>
                          ) : (
                            students.map((student) => {
                              const pct = progressByUser[student.userId] ?? 0;
                              const attempts = labAttemptsByUser[student.userId] || [];
                              const att = attendanceToday[student.userId];
                              return (
                                <tr key={student.$id} className="hover:bg-slate-800/40">
                                  <td className="px-6 py-4 font-medium">{student.fullName}</td>
                                  <td className="px-6 py-4 text-slate-400">{student.email}</td>
                                  <td className="px-6 py-4">
                                    <div className="flex items-center gap-2">
                                      <div className="h-2 w-24 rounded-full bg-slate-800 overflow-hidden">
                                        <div
                                          className="h-full bg-brand-teal"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                      <span className="text-xs text-slate-300">{pct}%</span>
                                    </div>
                                  </td>
                                  <td className="px-6 py-4 text-slate-300 text-xs">
                                    {attempts.length > 0
                                      ? `${attempts.length} run(s) • Best ${Math.max(...attempts.map((a) => a.score))}%`
                                      : 'No attempts'}
                                  </td>
                                  <td className="px-6 py-4">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={markingAttendanceId === student.userId}
                                        onClick={() => handleMarkAttendance(student, true)}
                                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                          att === true
                                            ? 'bg-brand-teal text-slate-950'
                                            : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                                        }`}
                                      >
                                        Present
                                      </button>
                                      <button
                                        type="button"
                                        disabled={markingAttendanceId === student.userId}
                                        onClick={() => handleMarkAttendance(student, false)}
                                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                          att === false
                                            ? 'bg-red-500/80 text-white'
                                            : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                                        }`}
                                      >
                                        Absent
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-6 py-4">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedStudent(student)}
                                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800"
                                    >
                                      View Details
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

                  {selectedStudent && (
                    <div className="rounded-2xl border border-brand-teal/30 bg-slate-900 p-6">
                      <div className="mb-4 flex items-center justify-between">
                        <div>
                          <h3 className="text-lg font-bold">{selectedStudent.fullName}</h3>
                          <p className="text-xs text-slate-400">{selectedStudent.email}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(null)}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="rounded-xl bg-slate-800/60 p-4">
                          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                            Workshop Lab Attempts
                          </h4>
                          {(labAttemptsByUser[selectedStudent.userId] || []).length === 0 ? (
                            <p className="text-xs text-slate-400">No 3D workshop attempts recorded.</p>
                          ) : (
                            <ul className="space-y-2 text-xs">
                              {(labAttemptsByUser[selectedStudent.userId] || []).map((a, idx) => (
                                <li key={`${a.exerciseId}-${idx}`} className="flex justify-between">
                                  <span>{a.exerciseId}</span>
                                  <span className={a.passed ? 'text-brand-teal font-bold' : 'text-amber-300'}>
                                    {a.score}% ({a.mistakes} mistakes)
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="rounded-xl bg-slate-800/60 p-4">
                          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                            Assignment Submissions
                          </h4>
                          {submissions.filter((s) => s.studentId === selectedStudent.userId).length === 0 ? (
                            <p className="text-xs text-slate-400">No submissions yet.</p>
                          ) : (
                            <ul className="space-y-2 text-xs">
                              {submissions
                                .filter((s) => s.studentId === selectedStudent.userId)
                                .map((sub) => (
                                  <li key={sub.$id} className="flex justify-between">
                                    <span>
                                      {assignments.find((a) => a.$id === sub.assignmentId)?.title || sub.assignmentId}
                                    </span>
                                    <span className="text-brand-teal font-semibold">
                                      {sub.status === 'graded' ? `Graded (${sub.grade})` : 'Pending'}
                                    </span>
                                  </li>
                                ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'instructors' && (
                <div className="space-y-6">
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-4 text-lg font-bold">Add Department Instructor</h3>
                      <form onSubmit={handleAddInstructor} className="space-y-4">
                        <input
                          required
                          type="text"
                          placeholder="Full name"
                          value={instructorForm.name}
                          onChange={(e) => setInstructorForm((p) => ({ ...p, name: e.target.value }))}
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        />
                        <input
                          required
                          type="email"
                          placeholder="Email address"
                          value={instructorForm.email}
                          onChange={(e) => setInstructorForm((p) => ({ ...p, email: e.target.value }))}
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        />
                        <input
                          type="tel"
                          placeholder="Phone number (optional)"
                          value={instructorForm.phone}
                          onChange={(e) => setInstructorForm((p) => ({ ...p, phone: e.target.value }))}
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        />
                        <button
                          type="submit"
                          disabled={creatingInstructor || !effectiveDepartmentId}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          {creatingInstructor ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                          Add Instructor
                        </button>
                      </form>
                    </div>

                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-4 text-lg font-bold">Assign Instructor to Course</h3>
                      <form onSubmit={handleAssignInstructorToCourse} className="space-y-4">
                        <select
                          required
                          value={courseAssignForm.instructorId}
                          onChange={(e) =>
                            setCourseAssignForm((p) => ({ ...p, instructorId: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        >
                          <option value="">Select instructor</option>
                          {instructors.map((inst) => (
                            <option key={inst.$id} value={inst.userId}>
                              {inst.fullName}
                            </option>
                          ))}
                        </select>

                        <select
                          required
                          value={courseAssignForm.courseId}
                          onChange={(e) =>
                            setCourseAssignForm((p) => ({ ...p, courseId: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        >
                          <option value="">Select course</option>
                          {courses.map((c) => (
                            <option key={c.$id} value={c.$id}>
                              {c.title}
                            </option>
                          ))}
                        </select>

                        <button
                          type="submit"
                          disabled={assigningCourse || !effectiveDepartmentId}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          {assigningCourse ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          Assign to Course
                        </button>
                      </form>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                    <div className="border-b border-slate-800 px-6 py-4">
                      <h3 className="text-lg font-bold">Department Instructors</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-300">
                          <tr>
                            <th className="px-6 py-3 font-semibold">Name</th>
                            <th className="px-6 py-3 font-semibold">Email</th>
                            <th className="px-6 py-3 font-semibold">Assigned Courses</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {instructors.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="px-6 py-10 text-center text-slate-400">
                                No instructors assigned to this department yet.
                              </td>
                            </tr>
                          ) : (
                            instructors.map((inst) => {
                              const instAssignments = assignments.filter((a) => a.instructorId === inst.userId);
                              const courseNames = Array.from(
                                new Set(
                                  instAssignments.map(
                                    (a) => courses.find((c) => c.$id === a.courseId)?.title || a.courseId
                                  )
                                )
                              );
                              return (
                                <tr key={inst.$id} className="hover:bg-slate-800/40">
                                  <td className="px-6 py-4 font-medium">{inst.fullName}</td>
                                  <td className="px-6 py-4 text-slate-400">{inst.email}</td>
                                  <td className="px-6 py-4 text-slate-300">
                                    {courseNames.length > 0 ? courseNames.join(', ') : 'Unassigned'}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'reports' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
                    <div>
                      <h3 className="text-lg font-bold">Department Performance & Attendance Report</h3>
                      <p className="text-xs text-slate-400">
                        Live summary combining module completion, 3D workshop scores, and daily attendance.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportReport}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-4 py-2.5 text-sm font-bold text-slate-950"
                    >
                      <Download className="h-4 w-4" />
                      Export CSV Report
                    </button>
                  </div>

                  <div className="grid gap-6 sm:grid-cols-3">
                    <StatCard label="Avg Progress" value={`${avgDepartmentProgress}%`} />
                    <StatCard label="3D Lab Attempts" value={totalLabAttempts} />
                    <StatCard label="Avg Lab Score" value={`${avgLabScore}%`} />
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

const StatCard: React.FC<{ label: string; value: number | string }> = ({ label, value }) => (
  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
    <p className="text-sm font-medium text-slate-400">{label}</p>
    <p className="mt-3 text-4xl font-bold text-white">{value}</p>
  </div>
);

export default DepartmentAdminDashboard;
