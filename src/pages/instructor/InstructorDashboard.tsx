import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { databaseService, COLLECTIONS, Query } from '../../services/database';
import { storageService, BUCKETS } from '../../services/storage';
import { labService } from '../../services/lab/labService';
import { Permission, Role } from 'appwrite';
import {
  createCourseMaterial,
  extractFileTextBeforeUpload,
  listCourseMaterials,
  validateMaterialFile,
} from '../../services/ai/courseMaterials';
import { PRACTICAL_TASKS } from '../../workshop/trades/automotiveData';
import {
  UserProfile,
  LearningModule,
  Assignment,
  Submission,
  CourseMaterial,
  Program,
  LabAttempt,
  LabAttemptInput,
} from '../../types';
import { useWorkflowRealtime } from '../../hooks/useWorkflowRealtime';
import { MobileTabBar, WorkflowFeedControl, DashboardNavItem } from '../../components/dashboard/WorkflowFeedPanel';
import {
  Users,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Loader2,
  Plus,
  CheckCircle2,
  Upload,
  Wrench,
} from 'lucide-react';

type InstructorTab = 'overview' | 'students' | 'assignments' | 'grading';

interface StudentProgress {
  profile: UserProfile;
  progress: number;
  labBest: number;
  labCount: number;
}

const navItems: DashboardNavItem<InstructorTab>[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'students', label: 'My Students', icon: Users },
  { id: 'assignments', label: 'Assignments & Materials', icon: ClipboardList },
  { id: 'grading', label: 'Grading & Labs', icon: GraduationCap },
];

export const InstructorDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();

  const institutionId = profile?.institutionId;

  const [activeTab, setActiveTab] = useState<InstructorTab>('overview');
  const [students, setStudents] = useState<StudentProgress[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [labAttempts, setLabAttempts] = useState<Array<LabAttempt | LabAttemptInput>>([]);
  const [gradeFilter, setGradeFilter] = useState<'all' | 'pending' | 'graded'>('all');
  const [gradeInputs, setGradeInputs] = useState<Record<string, string>>({});
  const [feedbackInputs, setFeedbackInputs] = useState<Record<string, string>>({});
  const [gradingId, setGradingId] = useState<string | null>(null);

  const [courses, setCourses] = useState<LearningModule[]>([]);
  const [materials, setMaterials] = useState<CourseMaterial[]>([]);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialDescription, setMaterialDescription] = useState('');
  const [materialCourseId, setMaterialCourseId] = useState('');
  const [materialWorkshopTaskId, setMaterialWorkshopTaskId] = useState('');
  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [materialExtractedText, setMaterialExtractedText] = useState('');
  const [extractingMaterial, setExtractingMaterial] = useState(false);
  const [uploadingMaterial, setUploadingMaterial] = useState(false);
  const [materialSuccess, setMaterialSuccess] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [gradeSuccess, setGradeSuccess] = useState<string | null>(null);

  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    description: '',
    courseId: '',
    dueDate: '',
  });

  const loadStudents = async () => {
    if (!institutionId) return;

    const [studentProfiles, progressDocs, allLabs] = await Promise.all([
      databaseService.listDocuments<UserProfile>(COLLECTIONS.PROFILES, [
        Query.equal('institutionId', institutionId),
        Query.equal('role', 'student'),
      ]),
      databaseService.listDocuments<any>(COLLECTIONS.LEARNING_PROGRESS),
      labService.listAllLabAttempts(),
    ]);

    setLabAttempts(allLabs);

    const progressByUser: Record<string, number[]> = {};
    progressDocs.forEach((doc) => {
      if (!progressByUser[doc.userId]) progressByUser[doc.userId] = [];
      progressByUser[doc.userId].push(doc.progressPercent || 0);
    });

    const labsByUser: Record<string, Array<LabAttempt | LabAttemptInput>> = {};
    allLabs.forEach((a) => {
      if (!labsByUser[a.userId]) labsByUser[a.userId] = [];
      labsByUser[a.userId].push(a);
    });

    setStudents(
      studentProfiles.map((studentProfile) => {
        const values = progressByUser[studentProfile.userId] || [];
        const average =
          values.length > 0
            ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
            : 0;
        const userLabs = labsByUser[studentProfile.userId] || [];
        const labBest = userLabs.reduce((m, a) => Math.max(m, a.score), 0);
        return {
          profile: studentProfile,
          progress: average,
          labBest,
          labCount: userLabs.length,
        };
      })
    );
  };

  const loadAssignments = async () => {
    if (!user) return;
    const queries = [Query.equal('instructorId', user.$id)];
    if (institutionId) {
      queries.push(Query.equal('institutionId', institutionId));
    }
    const result = await databaseService.listDocuments<Assignment>(COLLECTIONS.ASSIGNMENTS, queries);
    setAssignments(result);
  };

  const loadCourses = async () => {
    const [programs, allCourses, instructorAssignments] = await Promise.all([
      institutionId
        ? databaseService.listDocuments<Program>(COLLECTIONS.PROGRAMS, [
            Query.equal('institutionId', institutionId),
          ])
        : Promise.resolve([] as Program[]),
      databaseService.listDocuments<LearningModule>(COLLECTIONS.LEARNING_MODULES),
      user
        ? databaseService.listDocuments<Assignment>(COLLECTIONS.ASSIGNMENTS, [
            Query.equal('instructorId', user.$id),
          ])
        : Promise.resolve([] as Assignment[]),
    ]);

    const programIds = new Set(programs.map((p) => p.$id));
    const assignedCourseIds = new Set(instructorAssignments.map((a) => a.courseId || '').filter(Boolean));

    const institutionCourses = allCourses.filter(
      (c) => programIds.has(c.programId || '') || assignedCourseIds.has(c.$id)
    );
    // Ensure instructors always see available catalog courses if program mapping is incomplete
    setCourses(institutionCourses.length > 0 ? institutionCourses : allCourses);
  };

  const loadMaterials = async () => {
    if (!institutionId || !user) return;
    const result = await listCourseMaterials({ mine: true });
    setMaterials(result.filter((m) => !m.institutionId || m.institutionId === institutionId));
  };

  const loadSubmissions = async () => {
    if (!user) return;
    const assignmentList = await databaseService.listDocuments<Assignment>(COLLECTIONS.ASSIGNMENTS, [
      Query.equal('instructorId', user.$id),
    ]);
    const assignmentIds = new Set(assignmentList.map((assignment) => assignment.$id));
    const allSubmissions = await databaseService.listDocuments<Submission>(COLLECTIONS.SUBMISSIONS);
    const filtered = allSubmissions.filter((submission) => assignmentIds.has(submission.assignmentId));
    setSubmissions(filtered);

    const grades: Record<string, string> = {};
    const feedback: Record<string, string> = {};
    filtered.forEach((submission) => {
      grades[submission.$id] = submission.grade || '';
      feedback[submission.$id] = submission.feedback || '';
    });
    setGradeInputs(grades);
    setFeedbackInputs(feedback);
  };

  const loadData = useCallback(async () => {
    if (!institutionId && activeTab !== 'assignments' && activeTab !== 'grading' && activeTab !== 'overview') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (activeTab === 'overview') {
        await Promise.all([loadStudents(), loadAssignments(), loadSubmissions(), loadCourses()]);
      } else if (activeTab === 'students') {
        await loadStudents();
      } else if (activeTab === 'assignments') {
        await Promise.all([loadAssignments(), loadCourses(), loadMaterials()]);
      } else if (activeTab === 'grading') {
        await Promise.all([loadAssignments(), loadSubmissions(), loadStudents()]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load instructor data.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, institutionId, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { connected, events, unreadCount, clearUnread, refreshFeed } = useWorkflowRealtime({
    scope: {
      userId: user?.$id,
      role: 'instructor',
      name: profile?.fullName || user?.email,
      institutionId,
      departmentId: profile?.departmentId,
    },
    onSync: () => {
      loadData();
    },
  });

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const handleCreateAssignment = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!user) {
      setFormError('You must be signed in to create an assignment.');
      return;
    }

    setCreating(true);
    try {
      const permissions = [
        Permission.read(Role.users()),
        Permission.update(Role.user(user.$id)),
        Permission.delete(Role.user(user.$id)),
      ];

      await databaseService.createDocument(
        COLLECTIONS.ASSIGNMENTS,
        {
          title: assignmentForm.title,
          description: assignmentForm.description,
          courseId: assignmentForm.courseId,
          instructorId: user.$id,
          institutionId: institutionId || '',
          departmentId: profile?.departmentId || '',
          dueDate: assignmentForm.dueDate,
        },
        permissions
      );

      setAssignmentForm({ title: '', description: '', courseId: '', dueDate: '' });
      setFormSuccess('Assignment posted — students in your institution receive it live.');
      await loadAssignments();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create assignment.');
    } finally {
      setCreating(false);
    }
  };

  const handleSelectMaterialFile = async (file: File | null) => {
    setMaterialFile(file);
    setMaterialExtractedText('');
    if (!file) return;
    const uploadError = validateMaterialFile(file);
    if (uploadError) return;
    setExtractingMaterial(true);
    try {
      const extracted = await extractFileTextBeforeUpload(file);
      if (extracted) {
        setMaterialExtractedText(extracted);
      }
    } finally {
      setExtractingMaterial(false);
    }
  };

  const handleUploadMaterial = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!materialFile || !materialCourseId || !user) return;

    const uploadError = validateMaterialFile(materialFile);
    if (uploadError) {
      setError(`Invalid file: ${uploadError} (allowed: PDF, DOCX, PPTX, TXT up to 10MB).`);
      return;
    }

    setUploadingMaterial(true);
    setMaterialSuccess(null);
    setError(null);
    try {
      const [uploaded, extracted] = await Promise.all([
        storageService.uploadFile(
          BUCKETS.COURSE_MATERIALS,
          materialFile,
          [Permission.read(Role.users())]
        ),
        materialExtractedText
          ? Promise.resolve(materialExtractedText)
          : extractFileTextBeforeUpload(materialFile),
      ]);

      await createCourseMaterial({
        title: materialTitle.trim() || materialFile.name,
        description: materialDescription.trim(),
        fileId: uploaded.$id,
        bucketId: BUCKETS.COURSE_MATERIALS,
        courseId: materialCourseId,
        extractedText: extracted || undefined,
        fileName: materialFile.name,
        mimeType: materialFile.type || 'application/octet-stream',
        workshopTaskId: materialWorkshopTaskId || undefined,
      });

      setMaterialTitle('');
      setMaterialDescription('');
      setMaterialCourseId('');
      setMaterialWorkshopTaskId('');
      setMaterialFile(null);
      setMaterialExtractedText('');
      setMaterialSuccess(
        extracted
          ? `Course material uploaded with ${extracted.length.toLocaleString()} extracted characters synced for AI Tutor (English & Amharic).`
          : 'Course material uploaded and synced to enrolled students.'
      );
      await loadMaterials();
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Failed to upload course material.');
    } finally {
      setUploadingMaterial(false);
    }
  };

  const handleGradeSubmission = async (submission: Submission) => {
    setGradingId(submission.$id);
    setError(null);
    setGradeSuccess(null);
    try {
      await databaseService.updateDocument(COLLECTIONS.SUBMISSIONS, submission.$id, {
        grade: gradeInputs[submission.$id] || '',
        feedback: feedbackInputs[submission.$id] || '',
        status: 'graded',
      });
      setGradeSuccess(`Saved grade for ${submission.studentName}.`);
      await loadSubmissions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to grade submission.');
    } finally {
      setGradingId(null);
    }
  };

  const pendingSubmissionsCount = submissions.filter((s) => s.status !== 'graded').length;
  const visibleSubmissions = submissions.filter((s) =>
    gradeFilter === 'all' ? true : gradeFilter === 'pending' ? s.status !== 'graded' : s.status === 'graded'
  );

  const displayName = profile?.fullName || user?.name || user?.email || 'Instructor';

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 p-6 md:block">
        <div className="mb-8 flex items-center gap-3">
          <GraduationCap className="h-8 w-8 text-brand-teal" />
          <div>
            <h1 className="text-lg font-bold">AutoFix AI</h1>
            <p className="text-xs text-slate-400">Instructor</p>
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
          {!institutionId && activeTab !== 'assignments' && (
            <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              Your profile is not linked to a school yet. Ask a TVET admin to assign an
              institution ID.
            </div>
          )}

          {error && (
            <div className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex min-h-[300px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-brand-teal" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard label="Students Assigned" value={students.length} />
                  <StatCard label="Pending Submissions to Grade" value={pendingSubmissionsCount} />
                  <StatCard label="Active Assignments" value={assignments.length} />
                  <StatCard label="3D Lab Runs Recorded" value={labAttempts.length} />
                </div>
              )}

              {activeTab === 'students' && (
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="border-b border-slate-800 px-6 py-4">
                    <h3 className="text-lg font-bold">My Students</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="bg-slate-800/60 text-slate-300">
                        <tr>
                          <th className="px-6 py-3 font-semibold">Name</th>
                          <th className="px-6 py-3 font-semibold">Email</th>
                          <th className="px-6 py-3 font-semibold">Course Progress</th>
                          <th className="px-6 py-3 font-semibold">3D Workshop Best</th>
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
                          students.map((student) => (
                            <tr key={student.profile.$id} className="hover:bg-slate-800/40">
                              <td className="px-6 py-4 font-medium">{student.profile.fullName}</td>
                              <td className="px-6 py-4 text-slate-400">{student.profile.email}</td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                  <div className="h-2 w-24 rounded-full bg-slate-800 overflow-hidden">
                                    <div className="h-full bg-brand-teal" style={{ width: `${student.progress}%` }} />
                                  </div>
                                  <span className="text-xs text-slate-300">{student.progress}%</span>
                                </div>
                              </td>
                              <td className="px-6 py-4 text-xs text-slate-300">
                                {student.labCount > 0 ? `${student.labBest}% (${student.labCount} runs)` : '—'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'assignments' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                    <h3 className="mb-4 text-lg font-bold">Create Assignment</h3>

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

                    <form onSubmit={handleCreateAssignment} className="grid gap-4 md:grid-cols-2">
                      <input
                        required
                        type="text"
                        placeholder="Assignment title"
                        value={assignmentForm.title}
                        onChange={(e) =>
                          setAssignmentForm((prev) => ({ ...prev, title: e.target.value }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <select
                        required
                        value={assignmentForm.courseId}
                        onChange={(e) =>
                          setAssignmentForm((prev) => ({ ...prev, courseId: e.target.value }))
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
                      <input
                        required
                        type="date"
                        value={assignmentForm.dueDate}
                        onChange={(e) =>
                          setAssignmentForm((prev) => ({ ...prev, dueDate: e.target.value }))
                        }
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <textarea
                        required
                        placeholder="Assignment description"
                        value={assignmentForm.description}
                        onChange={(e) =>
                          setAssignmentForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                        className="md:col-span-2 min-h-[100px] rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <div className="md:col-span-2">
                        <button
                          type="submit"
                          disabled={creating || !user}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          {creating ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Plus className="h-4 w-4" />
                          )}
                          Create Assignment
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                    <h3 className="mb-4 text-lg font-bold">Upload Course Material</h3>
                    {materialSuccess && (
                      <div className="mb-4 flex items-center gap-2 rounded-xl border border-brand-teal/30 bg-brand-teal/10 p-3 text-sm text-brand-teal">
                        <CheckCircle2 className="h-4 w-4" />
                        {materialSuccess}
                      </div>
                    )}
                    <form onSubmit={handleUploadMaterial} className="grid gap-4 md:grid-cols-2">
                      <input
                        required
                        type="text"
                        placeholder="Material title"
                        value={materialTitle}
                        onChange={(e) => setMaterialTitle(e.target.value)}
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <select
                        required
                        value={materialCourseId}
                        onChange={(e) => setMaterialCourseId(e.target.value)}
                        className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      >
                        <option value="">Select course</option>
                        {courses.map((course) => (
                          <option key={course.$id} value={course.$id}>
                            {course.title}
                          </option>
                        ))}
                      </select>
                      <textarea
                        placeholder="Description"
                        value={materialDescription}
                        onChange={(e) => setMaterialDescription(e.target.value)}
                        className="md:col-span-2 min-h-[80px] rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <select
                        value={materialWorkshopTaskId}
                        onChange={(e) => setMaterialWorkshopTaskId(e.target.value)}
                        className="md:col-span-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      >
                        <option value="">Link 3D Workshop Practice Task (Optional — AI Guided)</option>
                        {PRACTICAL_TASKS.map((task) => (
                          <option key={task.id} value={task.id}>
                            3D Workshop: {task.title} ({task.category.replace('_', ' ')})
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="file"
                        accept=".pdf,.docx,.pptx,.txt"
                        onChange={(e) => handleSelectMaterialFile(e.target.files?.[0] || null)}
                        className="md:col-span-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white file:mr-4 file:rounded-lg file:border-0 file:bg-brand-teal file:px-3 file:py-2 file:text-sm file:font-bold file:text-slate-950"
                      />
                      {extractingMaterial && (
                        <div className="md:col-span-2 flex items-center gap-2 text-xs text-slate-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-teal" />
                          Reading uploaded document text for strictly grounded AI tutoring...
                        </div>
                      )}
                      {!extractingMaterial && materialExtractedText && (
                        <div className="md:col-span-2 rounded-xl border border-brand-teal/25 bg-slate-950/60 p-3 text-xs text-slate-300">
                          <p className="font-semibold text-brand-teal">
                            Ready for AI Tutor ({materialExtractedText.length.toLocaleString()} chars extracted)
                          </p>
                          <p className="mt-1 line-clamp-2 text-slate-400">{materialExtractedText}</p>
                        </div>
                      )}
                      <div className="md:col-span-2">
                        <button
                          type="submit"
                          disabled={uploadingMaterial || !materialFile || !materialCourseId}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          {uploadingMaterial ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Upload className="h-4 w-4" />
                          )}
                          Upload Material
                        </button>
                      </div>
                    </form>
                  </div>

                  {materials.length > 0 && (
                    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                      <div className="border-b border-slate-800 px-6 py-4">
                        <h3 className="text-lg font-bold">Uploaded Materials</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-sm">
                          <thead className="bg-slate-800/60 text-slate-300">
                            <tr>
                              <th className="px-6 py-3 font-semibold">Title</th>
                              <th className="px-6 py-3 font-semibold">Course</th>
                              <th className="px-6 py-3 font-semibold">3D Workshop & AI Grounding</th>
                              <th className="px-6 py-3 font-semibold">File ID</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {materials.map((material) => (
                              <tr key={material.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{material.title}</td>
                                <td className="px-6 py-4 text-slate-400">
                                  {courses.find((course) => course.$id === material.courseId)?.title ||
                                    material.courseId}
                                </td>
                                <td className="px-6 py-4 text-xs">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {material.extractedText ? (
                                      <span className="rounded-md bg-brand-teal/15 px-2 py-0.5 font-semibold text-brand-teal">
                                        AI Text Ready ({material.extractedText.length} chars)
                                      </span>
                                    ) : (
                                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-400">
                                        Summary Ready
                                      </span>
                                    )}
                                    {material.workshopTaskId && (
                                      <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-300">
                                        3D: {PRACTICAL_TASKS.find((t) => t.id === material.workshopTaskId)?.title || material.workshopTaskId}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-6 py-4 text-slate-400 font-mono text-xs">{material.fileId}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                    <div className="border-b border-slate-800 px-6 py-4">
                      <h3 className="text-lg font-bold">Assignments</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-300">
                          <tr>
                            <th className="px-6 py-3 font-semibold">Title</th>
                            <th className="px-6 py-3 font-semibold">Course</th>
                            <th className="px-6 py-3 font-semibold">Due Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {assignments.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="px-6 py-10 text-center text-slate-400">
                                No assignments created yet.
                              </td>
                            </tr>
                          ) : (
                            assignments.map((assignment) => (
                              <tr key={assignment.$id} className="hover:bg-slate-800/40">
                                <td className="px-6 py-4 font-medium">{assignment.title}</td>
                                <td className="px-6 py-4 text-slate-400">
                                  {courses.find((course) => course.$id === assignment.courseId)?.title ||
                                    assignment.courseId}
                                </td>
                                <td className="px-6 py-4 text-slate-400">{assignment.dueDate}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'grading' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex gap-2">
                      {(['all', 'pending', 'graded'] as const).map((filterKey) => (
                        <button
                          key={filterKey}
                          type="button"
                          onClick={() => setGradeFilter(filterKey)}
                          className={`rounded-xl px-4 py-2 text-xs font-bold capitalize ${
                            gradeFilter === filterKey
                              ? 'bg-brand-teal text-slate-950'
                              : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {filterKey}
                        </button>
                      ))}
                    </div>
                    {gradeSuccess && (
                      <div className="flex items-center gap-2 rounded-xl border border-brand-teal/30 bg-brand-teal/10 px-4 py-2 text-xs text-brand-teal">
                        <CheckCircle2 className="h-4 w-4" />
                        {gradeSuccess}
                      </div>
                    )}
                  </div>

                  {visibleSubmissions.length === 0 ? (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">
                      No submissions in this filter.
                    </div>
                  ) : (
                    visibleSubmissions.map((submission) => (
                      <div
                        key={submission.$id}
                        className="rounded-2xl border border-slate-800 bg-slate-900 p-6"
                      >
                        <div className="mb-4">
                          <h3 className="text-lg font-bold">{submission.studentName}</h3>
                          <p className="text-sm text-slate-400">
                            Assignment:{' '}
                            {assignments.find((assignment) => assignment.$id === submission.assignmentId)?.title ||
                              submission.assignmentId}
                          </p>
                          <p className="mt-2 rounded-xl bg-slate-800/50 p-3 text-sm text-slate-200">
                            {submission.content}
                          </p>
                        </div>

                        <div className="grid gap-4 md:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Grade (e.g. 85/100)"
                            value={gradeInputs[submission.$id] || ''}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [submission.$id]: e.target.value,
                              }))
                            }
                            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                          />
                          <input
                            type="text"
                            placeholder="Feedback"
                            value={feedbackInputs[submission.$id] || ''}
                            onChange={(e) =>
                              setFeedbackInputs((prev) => ({
                                ...prev,
                                [submission.$id]: e.target.value,
                              }))
                            }
                            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                          />
                        </div>

                        <div className="mt-4 flex items-center gap-3">
                          <button
                            type="button"
                            disabled={gradingId === submission.$id}
                            onClick={() => handleGradeSubmission(submission)}
                            className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 disabled:opacity-50"
                          >
                            {gradingId === submission.$id && <Loader2 className="h-4 w-4 animate-spin" />}
                            Save Grade
                          </button>
                          <span className="text-xs text-slate-400">
                            Status: {submission.status}
                          </span>
                        </div>
                      </div>
                    ))
                  )}

                  {labAttempts.length > 0 && (
                    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                      <div className="border-b border-slate-800 px-6 py-4">
                        <h3 className="text-lg font-bold">Student 3D Workshop Lab Results</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="bg-slate-800/60 text-slate-300">
                            <tr>
                              <th className="px-6 py-3 font-semibold">Student</th>
                              <th className="px-6 py-3 font-semibold">Exercise</th>
                              <th className="px-6 py-3 font-semibold">Score</th>
                              <th className="px-6 py-3 font-semibold">Mistakes</th>
                              <th className="px-6 py-3 font-semibold">Completed</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {labAttempts.slice(0, 20).map((attempt, idx) => (
                              <tr key={`${attempt.userId}-${attempt.exerciseId}-${idx}`} className="hover:bg-slate-800/40">
                                <td className="px-6 py-3 font-medium">
                                  {students.find((s) => s.profile.userId === attempt.userId)?.profile.fullName || attempt.userId}
                                </td>
                                <td className="px-6 py-3 text-slate-300">{attempt.exerciseId}</td>
                                <td className="px-6 py-3 font-bold text-brand-teal">{attempt.score}%</td>
                                <td className="px-6 py-3 text-slate-400">{attempt.mistakes}</td>
                                <td className="px-6 py-3 text-slate-400">
                                  {new Date(attempt.completedAt).toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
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

export default InstructorDashboard;
