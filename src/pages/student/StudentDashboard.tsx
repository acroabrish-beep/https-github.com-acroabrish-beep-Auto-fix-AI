import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { learningService, databaseService, COLLECTIONS, Query } from '../../services/database';
import { profilesService } from '../../services/database/profiles';
import { labService } from '../../services/lab/labService';
import { downloadCourseMaterial } from '../../services/ai/courseMaterials';
import { storageService, BUCKETS } from '../../services/storage';
import { Permission, Role } from 'appwrite';
import { generateChatReply } from '../../services/ai/chat';
import { extractPdfText } from '../../services/ai/pdfExtract';
import {
  LearningModule,
  LearningProgress,
  Assignment,
  Submission,
  Certificate,
  CourseMaterial,
  LabAttempt,
  LabAttemptInput,
} from '../../types';
import { useWorkflowRealtime } from '../../hooks/useWorkflowRealtime';
import {
  MobileTabBar,
  WorkflowFeedControl,
  DashboardNavItem,
} from '../../components/dashboard/WorkflowFeedPanel';
import {
  BookOpen,
  ClipboardList,
  Bot,
  Award,
  LayoutDashboard,
  LogOut,
  Loader2,
  Send,
  X,
  AlertCircle,
  Mic,
  MicOff,
  Download,
  Wrench,
  Play,
  CheckCircle2,
  Plus,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

type StudentTab = 'courses' | 'assignments' | 'tutor' | 'certificates';

const navItems: DashboardNavItem<StudentTab>[] = [
  { id: 'courses', label: 'My Courses', icon: BookOpen },
  { id: 'assignments', label: 'Assignments', icon: ClipboardList },
  { id: 'tutor', label: 'AI Tutor', icon: Bot },
  { id: 'certificates', label: 'Certificates', icon: Award },
];

export const StudentDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { user, profile, signOut } = useAuth();

  const institutionId = profile?.institutionId;

  const [activeTab, setActiveTab] = useState<StudentTab>('courses');
  const [courses, setCourses] = useState<LearningModule[]>([]);
  const [availableCourses, setAvailableCourses] = useState<LearningModule[]>([]);
  const [progressByCourse, setProgressByCourse] = useState<Record<string, number>>({});
  const [labAttempts, setLabAttempts] = useState<Array<LabAttempt | LabAttemptInput>>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [materials, setMaterials] = useState<CourseMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Assignment submission state
  const [submittingAssignment, setSubmittingAssignment] = useState<Assignment | null>(null);
  const [submissionContent, setSubmissionContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // AI Tutor state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);

  // AI Study Tutor & Strict Document Grounding state
  const [aiLang, setAiLang] = useState<'en' | 'am' | 'om' | 'sid'>(() =>
    ['en', 'am', 'om', 'sid'].includes(i18n.language) ? (i18n.language as 'en' | 'am' | 'om' | 'sid') : 'en'
  );
  const [activeStudyMaterial, setActiveStudyMaterial] = useState<(CourseMaterial & { extractedText: string }) | null>(null);
  const [openingTutorMatId, setOpeningTutorMatId] = useState<string | null>(null);
  const [studyMaterialId, setStudyMaterialId] = useState<string | null>(null);
  const [studyAction, setStudyAction] = useState<'explain' | 'summarize' | 'practice' | null>(null);
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyResult, setStudyResult] = useState<string | null>(null);
  const [studyError, setStudyError] = useState<string | null>(null);

  const handleSwitchAiLang = (lang: 'en' | 'am' | 'om' | 'sid') => {
    setAiLang(lang);
    i18n.changeLanguage(lang);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const courseList = await learningService.listModules();

      let enrolledCourseIds: string[] = [];
      if (profile?.userId || user?.$id) {
        try {
          enrolledCourseIds = await profilesService.getEnrolledCourses();
        } catch {
          enrolledCourseIds = [];
        }
      }

      const enrolledCourses = enrolledCourseIds.length
        ? courseList.filter((course) => enrolledCourseIds.includes(course.$id))
        : courseList;

      const unenrolledCourses = enrolledCourseIds.length
        ? courseList.filter((course) => !enrolledCourseIds.includes(course.$id))
        : [];

      setCourses(enrolledCourses);
      setAvailableCourses(unenrolledCourses);

      let assignmentList: Assignment[] = [];
      if (institutionId) {
        const allAssignments = await databaseService.listDocuments<Assignment>(
          COLLECTIONS.ASSIGNMENTS,
          [Query.equal('institutionId', institutionId)]
        );
        assignmentList =
          enrolledCourseIds.length > 0
            ? allAssignments.filter((a) => enrolledCourseIds.includes(a.courseId || ''))
            : allAssignments;
      } else {
        assignmentList = await databaseService.listDocuments<Assignment>(COLLECTIONS.ASSIGNMENTS);
      }
      setAssignments(assignmentList);

      let materialList: CourseMaterial[] = [];
      if (institutionId) {
        const allMaterials = await databaseService.listDocuments<CourseMaterial>(
          COLLECTIONS.COURSE_MATERIALS,
          [Query.equal('institutionId', institutionId)]
        );
        materialList =
          enrolledCourseIds.length > 0
            ? allMaterials.filter((m) => enrolledCourseIds.includes(m.courseId || ''))
            : allMaterials;
      } else {
        materialList = await databaseService.listDocuments<CourseMaterial>(COLLECTIONS.COURSE_MATERIALS);
      }
      setMaterials(materialList);

      if (user) {
        const [submissionList, certificateList, progressList, allLabs] = await Promise.all([
          databaseService.listDocuments<Submission>(COLLECTIONS.SUBMISSIONS, [
            Query.equal('studentId', user.$id),
          ]),
          databaseService.listDocuments<Certificate>(COLLECTIONS.CERTIFICATES, [
            Query.equal('studentId', user.$id),
          ]),
          databaseService.listDocuments<LearningProgress>(COLLECTIONS.LEARNING_PROGRESS, [
            Query.equal('userId', user.$id),
          ]),
          labService.listAllLabAttempts(),
        ]);

        const progressMap: Record<string, number> = {};
        progressList.forEach((entry) => {
          progressMap[entry.moduleId] = entry.progressPercent || 0;
        });

        setProgressByCourse(progressMap);
        setSubmissions(submissionList);
        setCertificates(certificateList);
        setLabAttempts(allLabs.filter((attempt) => attempt.userId === user.$id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student data.');
    } finally {
      setLoading(false);
    }
  }, [institutionId, profile?.userId, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { connected, events, unreadCount, clearUnread, refreshFeed } = useWorkflowRealtime({
    scope: {
      userId: user?.$id,
      role: 'student',
      name: profile?.fullName || user?.name || user?.email,
      institutionId,
      departmentId: profile?.departmentId,
    },
    watchCollections: [
      'learning_modules',
      'assignments',
      'course_materials',
      'submissions',
      'certificates',
      'enrollments',
      'learning_progress',
      'lab_attempts',
    ],
    onSync: () => {
      loadData();
    },
  });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatMessages, chatLoading]);

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const getSubmission = (assignmentId: string) =>
    submissions.find((submission) => submission.assignmentId === assignmentId);

  const handleEnrollCourse = async (course: LearningModule) => {
    setEnrollingId(course.$id);
    setError(null);
    setNotice(null);
    try {
      await profilesService.enrollInCourse(course.$id);
      setNotice(`Enrolled in ${course.title}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enroll in course.');
    } finally {
      setEnrollingId(null);
    }
  };

  const handleDownloadMaterial = async (material: CourseMaterial) => {
    setDownloadingId(material.$id);
    setError(null);
    try {
      const downloaded = await downloadCourseMaterial(material.$id);
      const url = URL.createObjectURL(downloaded.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = downloaded.fileName || `${material.title}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      const directUrl = storageService.getFileView(BUCKETS.COURSE_MATERIALS, material.fileId);
      if (directUrl && directUrl !== '#') {
        const link = document.createElement('a');
        link.href = directUrl;
        link.download = material.title || 'course-material';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        setError('Unable to download this material file right now.');
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSubmitWork = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!submittingAssignment || !user || !submissionContent.trim()) return;

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await databaseService.createDocument(
        COLLECTIONS.SUBMISSIONS,
        {
          assignmentId: submittingAssignment.$id,
          institutionId: profile?.institutionId || '',
          studentId: user.$id,
          studentName: profile?.fullName || user.name || user.email,
          content: submissionContent.trim(),
          status: 'pending',
          grade: '',
          feedback: '',
          submittedAt: new Date().toISOString(),
        },
        [Permission.read(Role.users()), Permission.update(Role.users())]
      );

      setSubmissionContent('');
      setSubmittingAssignment(null);
      setNotice(`Work submitted for "${submittingAssignment.title}" — your instructor has been notified.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit work.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimCertificate = async (course: LearningModule) => {
    if (!user) return;

    const alreadyClaimed = certificates.some((certificate) => certificate.courseId === course.$id);
    if (alreadyClaimed) return;

    try {
      await databaseService.createDocument(
        COLLECTIONS.CERTIFICATES,
        {
          studentId: user.$id,
          studentName: profile?.fullName || user.name || user.email,
          courseId: course.$id,
          courseName: course.title,
          issueDate: new Date().toISOString(),
          certificateUrl: '',
        },
        [Permission.read(Role.users())]
      );
      setNotice(`Certificate issued for ${course.title}!`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim certificate.');
    }
  };

  const getSpeechLanguage = () => {
    const language = i18n.language || 'en';
    if (language === 'am') return 'am-ET';
    if (language === 'om') return 'om-ET';
    return 'en-US';
  };

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = getSpeechLanguage();
    window.speechSynthesis.speak(utterance);
  };

  const toggleListening = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError('Speech recognition is not supported in this browser.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    setVoiceError(null);
    const recognition = new SpeechRecognition();
    recognition.lang = getSpeechLanguage();
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results)
        .map((result: any) => result[0]?.transcript || '')
        .join('');
      setChatInput(transcript);
    };

    recognition.onerror = (event: any) => {
      setVoiceError(event?.error || 'Microphone permission denied or unavailable.');
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const getWorkshopUrlForMaterial = (material: CourseMaterial) => {
    const params = new URLSearchParams({
      materialId: material.$id,
      courseId: material.courseId || '',
      lang: aiLang,
    });
    const basePath = material.workshopTaskId ? `/workshop/${material.workshopTaskId}` : '/workshop';
    return `${basePath}?${params.toString()}`;
  };

  const openMaterialInAiTutor = async (material: CourseMaterial) => {
    setOpeningTutorMatId(material.$id);
    setChatError(null);
    try {
      const extracted = (
        material.extractedText ||
        (await extractPdfText(material.$id, material.fileId, BUCKETS.COURSE_MATERIALS))
      ).trim();
      const grounded = {
        ...material,
        extractedText: extracted || `${material.title}\n${material.description || ''}`,
      };
      setActiveStudyMaterial(grounded);
      setActiveTab('tutor');
      const introPrompt =
        aiLang === 'am'
          ? `ይህን የአስተማሪ ፋይል ("${material.title}") በአማርኛ በጥብቅ ከፋይሉ ብቻ አብራራልኝ።`
          : `Summarize the key steps and concepts strictly from "${material.title}".`;
      setChatMessages([
        {
          id: `doc-intro-${Date.now()}`,
          role: 'assistant',
          content: await generateChatReply(introPrompt, undefined, {
            language: aiLang,
            mode: 'teach',
            uploadedMaterial: {
              id: grounded.$id,
              title: grounded.title,
              courseId: grounded.courseId,
              workshopTaskId: grounded.workshopTaskId,
              extractedText: grounded.extractedText,
            },
            strictDocumentOnly: true,
          }),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load course file into AI Tutor.');
    } finally {
      setOpeningTutorMatId(null);
    }
  };

  const handleSendTutorMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatLoading) return;

    setChatInput('');
    setChatError(null);
    setChatLoading(true);
    setChatMessages((prev) => [
      ...prev,
      { id: `local-${Date.now()}-user`, role: 'user', content: text },
    ]);

    try {
      const reply = await generateChatReply(
        text,
        activeStudyMaterial
          ? `Strictly teach from uploaded instructor course document "${activeStudyMaterial.title}" in ${aiLang === 'am' ? 'Amharic (አማርኛ)' : 'English'}.`
          : `You are a TVET automotive instructor. Respond in ${aiLang === 'am' ? 'Amharic (አማርኛ)' : 'English'}.`,
        {
          language: aiLang,
          mode: 'teach',
          uploadedMaterial: activeStudyMaterial
            ? {
                id: activeStudyMaterial.$id,
                title: activeStudyMaterial.title,
                courseId: activeStudyMaterial.courseId,
                workshopTaskId: activeStudyMaterial.workshopTaskId,
                extractedText: activeStudyMaterial.extractedText,
              }
            : null,
          strictDocumentOnly: Boolean(activeStudyMaterial),
          history: chatMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }
      );
      setChatMessages((prev) => [
        ...prev,
        { id: `local-${Date.now()}-ai`, role: 'assistant', content: reply },
      ]);
      speakText(reply);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to get AI response.');
    } finally {
      setChatLoading(false);
    }
  };

  const runStudyAction = async (material: CourseMaterial, action: 'explain' | 'summarize' | 'practice') => {
    setStudyMaterialId(material.$id);
    setStudyAction(action);
    setStudyLoading(true);
    setStudyResult(null);
    setStudyError(null);

    try {
      const extractedText = (
        material.extractedText ||
        (await extractPdfText(material.$id, material.fileId, BUCKETS.COURSE_MATERIALS))
      ).trim();

      if (!extractedText) {
        throw new Error('The document contains no extractable text.');
      }

      const promptByAction = {
        explain:
          aiLang === 'am'
            ? `ይህን የአስተማሪ ፋይል ("${material.title}") በአማርኛ በጥብቅ ከተጫነው ሰነድ ብቻ አብራራ።`
            : `Explain the uploaded document "${material.title}" clearly step-by-step using only the provided document text.`,
        summarize:
          aiLang === 'am'
            ? `የ"${material.title}" ዋና ዋና ነጥቦችን በአማርኛ አሳጥረህ አቅርብ።`
            : `Summarize the key points of "${material.title}" using only the provided document text.`,
        practice:
          aiLang === 'am'
            ? `ከ"${material.title}" ሰነድ ብቻ 3 የተግባር ጥያቄዎችን ከመልሶቻቸው ጋር በአማርኛ አዘጋጅ።`
            : `Generate 3 practice questions with answers and brief explanations based strictly on "${material.title}".`,
      };

      const reply = await generateChatReply(promptByAction[action], undefined, {
        language: aiLang,
        mode: action === 'practice' ? 'quiz' : 'teach',
        uploadedMaterial: {
          id: material.$id,
          title: material.title,
          courseId: material.courseId,
          workshopTaskId: material.workshopTaskId,
          extractedText,
        },
        strictDocumentOnly: true,
      });
      setStudyResult(reply);
    } catch (err) {
      setStudyError(err instanceof Error ? err.message : 'Failed to analyze the document.');
    } finally {
      setStudyLoading(false);
    }
  };

  const displayName = profile?.fullName || user?.name || user?.email || 'Student';
  const averageProgress =
    courses.length > 0
      ? Math.round(
          courses.reduce((sum, course) => sum + (progressByCourse[course.$id] || 0), 0) /
            courses.length
        )
      : 0;
  const bestLabScore = labAttempts.reduce((max, attempt) => Math.max(max, attempt.score), 0);
  const pendingAssignmentCount = assignments.filter((a) => !getSubmission(a.$id)).length;

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900 p-6 md:block">
        <div className="mb-8 flex items-center gap-3">
          <LayoutDashboard className="h-8 w-8 text-brand-teal" />
          <div>
            <h1 className="text-lg font-bold">AutoFix AI</h1>
            <p className="text-xs text-slate-400">Student</p>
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
              {institutionId ? `Institution: ${institutionId}` : 'Student learning workspace'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-900 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => handleSwitchAiLang('en')}
                className={`rounded-lg px-2.5 py-1 transition-colors ${
                  aiLang === 'en' ? 'bg-brand-teal text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => handleSwitchAiLang('am')}
                className={`rounded-lg px-2.5 py-1 transition-colors ${
                  aiLang === 'am' ? 'bg-brand-teal text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                አማርኛ
              </button>
            </div>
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

          {notice && (
            <div className="mb-6 flex items-center gap-2 rounded-2xl border border-brand-teal/30 bg-brand-teal/10 p-4 text-sm text-brand-teal">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {loading ? (
            <div className="flex min-h-[300px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-brand-teal" />
            </div>
          ) : (
            <>
              {activeTab === 'courses' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">Active Courses</p>
                      <p className="mt-2 text-3xl font-bold text-white">{courses.length}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">Average Progress</p>
                      <p className="mt-2 text-3xl font-bold text-brand-teal">{averageProgress}%</p>
                    </div>
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">Pending Assignments</p>
                      <p className="mt-2 text-3xl font-bold text-white">{pendingAssignmentCount}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                      <p className="text-xs font-medium text-slate-400">Best 3D Lab Score</p>
                      <p className="mt-2 text-3xl font-bold text-white">
                        {labAttempts.length > 0 ? `${bestLabScore}%` : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                    {courses.length === 0 ? (
                      <div className="col-span-full rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">
                        No courses available yet.
                      </div>
                    ) : (
                      courses.map((course) => {
                        const progress = progressByCourse[course.$id] || 0;
                        return (
                          <div
                            key={course.$id}
                            className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900 p-6"
                          >
                            <div>
                              <div className="mb-4 flex items-center justify-between">
                                <BookOpen className="h-8 w-8 text-brand-teal" />
                                <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold uppercase text-slate-300">
                                  {course.level}
                                </span>
                              </div>
                              <h3 className="text-lg font-bold">{course.title}</h3>
                              <p className="mt-2 text-sm text-slate-400">{course.description}</p>
                            </div>

                            <div className="mt-5 space-y-3">
                              <div>
                                <div className="mb-1 flex justify-between text-xs text-slate-400">
                                  <span>Completion</span>
                                  <span>{progress}%</span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                                  <div
                                    className="h-full rounded-full bg-brand-teal transition-all"
                                    style={{ width: `${progress}%` }}
                                  />
                                </div>
                              </div>

                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => navigate(`/learning/${course.$id}`)}
                                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-teal px-3 py-2 text-xs font-bold text-slate-950"
                                >
                                  <Play className="h-3.5 w-3.5" />
                                  Open Course
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const courseMat = materials.find((m) => m.courseId === course.$id);
                                    if (courseMat) {
                                      navigate(getWorkshopUrlForMaterial(courseMat));
                                    } else {
                                      navigate(`/workshop?courseId=${encodeURIComponent(course.$id)}&lang=${aiLang}`);
                                    }
                                  }}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                                >
                                  <Wrench className="h-3.5 w-3.5" />
                                  3D Lab
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {availableCourses.length > 0 && (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-4 text-lg font-bold">Available Catalog Courses</h3>
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {availableCourses.map((course) => (
                          <div
                            key={course.$id}
                            className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-800/40 p-4"
                          >
                            <div>
                              <p className="text-sm font-bold text-white">{course.title}</p>
                              <p className="mt-1 text-xs text-slate-400">{course.description}</p>
                            </div>
                            <button
                              type="button"
                              disabled={enrollingId === course.$id}
                              onClick={() => handleEnrollCourse(course)}
                              className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-brand-teal/40 bg-brand-teal/15 px-3 py-2 text-xs font-bold text-brand-teal hover:bg-brand-teal/25 disabled:opacity-50"
                            >
                              {enrollingId === course.$id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              Enroll in Course
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {materials.length > 0 && (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <h3 className="mb-4 text-lg font-bold">Course Materials</h3>
                      <div className="space-y-4">
                        {materials.map((material) => (
                          <div key={material.$id} className="rounded-xl bg-slate-800/60 p-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <p className="text-sm font-medium">{material.title}</p>
                                <p className="text-xs text-slate-400">{material.description}</p>
                              </div>
                              <button
                                type="button"
                                disabled={downloadingId === material.$id}
                                onClick={() => handleDownloadMaterial(material)}
                                className="inline-flex items-center gap-2 rounded-lg bg-brand-teal px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"
                              >
                                {downloadingId === material.$id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" />
                                )}
                                Download Material
                              </button>
                            </div>

                            <div className="mt-4 flex flex-wrap gap-2">
                              {(['explain', 'summarize', 'practice'] as const).map((action) => (
                                <button
                                  key={action}
                                  type="button"
                                  disabled={studyLoading && studyMaterialId === material.$id}
                                  onClick={() => runStudyAction(material, action)}
                                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                                >
                                  {action === 'explain'
                                    ? aiLang === 'am' ? 'አብራራ (Explain)' : 'Explain'
                                    : action === 'summarize'
                                    ? aiLang === 'am' ? 'ማጠቃለያ (Summarize)' : 'Summarize'
                                    : aiLang === 'am' ? 'የልምምድ ጥያቄዎች' : 'Practice Questions'}
                                </button>
                              ))}
                              <button
                                type="button"
                                disabled={openingTutorMatId === material.$id}
                                onClick={() => openMaterialInAiTutor(material)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-brand-teal/40 bg-brand-teal/10 px-3 py-2 text-xs font-semibold text-brand-teal hover:bg-brand-teal/20 disabled:opacity-50"
                              >
                                {openingTutorMatId === material.$id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Bot className="h-3.5 w-3.5" />
                                )}
                                {aiLang === 'am' ? 'AI አሰልጣኝ (በዚህ ፋይል ብቻ)' : 'Ask AI Tutor (Strictly This File)'}
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate(getWorkshopUrlForMaterial(material))}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                {aiLang === 'am' ? 'በ3D Workshop ተለማመድ (AI መሪ)' : 'Practice in 3D Workshop (AI Guided)'}
                              </button>
                            </div>

                            {studyMaterialId === material.$id && (studyLoading || studyResult || studyError) && (
                              <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/60 p-4 text-sm text-slate-200">
                                {studyLoading && (
                                  <div className="flex items-center gap-2 text-slate-400">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Analyzing document ({studyAction})...
                                  </div>
                                )}
                                {studyError && <p className="text-red-300">{studyError}</p>}
                                {studyResult && <p className="whitespace-pre-wrap">{studyResult}</p>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {labAttempts.length > 0 && (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <div className="mb-4 flex items-center justify-between">
                        <h3 className="text-lg font-bold">Recent 3D Workshop Lab Results</h3>
                        <button
                          type="button"
                          onClick={() => navigate('/workshop')}
                          className="rounded-lg border border-brand-teal/40 px-3 py-1.5 text-xs font-bold text-brand-teal hover:bg-brand-teal/15"
                        >
                          Launch 3D Workshop
                        </button>
                      </div>
                      <div className="space-y-2">
                        {labAttempts.slice(0, 6).map((attempt, idx) => (
                          <div
                            key={`${attempt.exerciseId}-${attempt.completedAt}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-800/50 px-4 py-3 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-white">{attempt.exerciseId}</span>
                              <span className="ml-2 text-slate-400">Module: {attempt.moduleId}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-slate-400">{attempt.mistakes} mistakes</span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-bold ${
                                  attempt.passed
                                    ? 'bg-brand-teal/15 text-brand-teal'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {attempt.score}% {attempt.passed ? 'Passed' : 'Completed'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'assignments' && (
                <div className="space-y-6">
                  {submittingAssignment && (
                    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                      <div className="mb-4 flex items-center justify-between">
                        <div>
                          <h3 className="text-lg font-bold">
                            Submit Work: {submittingAssignment.title}
                          </h3>
                          {submittingAssignment.description && (
                            <p className="mt-1 text-xs text-slate-400">
                              {submittingAssignment.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSubmittingAssignment(null);
                            setSubmissionContent('');
                          }}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                      <form onSubmit={handleSubmitWork} className="space-y-4">
                        <textarea
                          required
                          value={submissionContent}
                          onChange={(e) => setSubmissionContent(e.target.value)}
                          placeholder="Enter your diagnostic explanation or submission notes..."
                          className="min-h-[150px] w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        />
                        <button
                          type="submit"
                          disabled={submitting || !submissionContent.trim()}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                        >
                          {submitting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                          Submit
                        </button>
                      </form>
                    </div>
                  )}

                  <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                    <div className="border-b border-slate-800 px-6 py-4">
                      <h3 className="text-lg font-bold">Assignments & Feedback</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[780px] text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-300">
                          <tr>
                            <th className="px-6 py-3 font-semibold">Assignment</th>
                            <th className="px-6 py-3 font-semibold">Course</th>
                            <th className="px-6 py-3 font-semibold">Due Date</th>
                            <th className="px-6 py-3 font-semibold">Status</th>
                            <th className="px-6 py-3 font-semibold">Grade & Feedback</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {assignments.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                                No assignments found.
                              </td>
                            </tr>
                          ) : (
                            assignments.map((assignment) => {
                              const submission = getSubmission(assignment.$id);
                              return (
                                <tr key={assignment.$id} className="hover:bg-slate-800/40">
                                  <td className="px-6 py-4">
                                    <p className="font-medium text-white">{assignment.title}</p>
                                    {assignment.description && (
                                      <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                                        {assignment.description}
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-6 py-4 text-slate-400">
                                    {courses.find((course) => course.$id === assignment.courseId)?.title ||
                                      assignment.courseId}
                                  </td>
                                  <td className="px-6 py-4 text-slate-400">{assignment.dueDate}</td>
                                  <td className="px-6 py-4">
                                    <span
                                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                                        submission?.status === 'graded'
                                          ? 'bg-brand-teal/15 text-brand-teal'
                                          : submission
                                          ? 'bg-amber-500/15 text-amber-300'
                                          : 'bg-slate-800 text-slate-300'
                                      }`}
                                    >
                                      {submission ? submission.status : 'not submitted'}
                                    </span>
                                  </td>
                                  <td className="px-6 py-4">
                                    {!submission && (
                                      <button
                                        type="button"
                                        onClick={() => setSubmittingAssignment(assignment)}
                                        className="rounded-lg bg-brand-teal px-3 py-2 text-xs font-bold text-slate-950"
                                      >
                                        Submit Work
                                      </button>
                                    )}
                                    {submission?.status === 'pending' && (
                                      <span className="text-xs text-slate-400">
                                        Awaiting instructor review
                                      </span>
                                    )}
                                    {submission?.status === 'graded' && (
                                      <div className="space-y-1">
                                        <span className="inline-block rounded-md bg-brand-teal/15 px-2 py-0.5 text-xs font-bold text-brand-teal">
                                          Grade: {submission.grade || 'Graded'}
                                        </span>
                                        {submission.feedback && (
                                          <p className="text-xs text-slate-300">
                                            “{submission.feedback}”
                                          </p>
                                        )}
                                      </div>
                                    )}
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

              {activeTab === 'tutor' && (
                <div className="flex h-[600px] flex-col rounded-2xl border border-slate-800 bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
                    <div>
                      <h3 className="text-lg font-bold">AI Tutor</h3>
                      <p className="text-xs text-slate-400">
                        {activeStudyMaterial
                          ? `Strict Course File Mode: "${activeStudyMaterial.title}" • Output in ${aiLang === 'am' ? 'Amharic (አማርኛ)' : 'English'}`
                          : 'Select an instructor course file below or ask a question in English or Amharic.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {materials.length > 0 && (
                        <select
                          value={activeStudyMaterial?.$id || ''}
                          onChange={(e) => {
                            const mat = materials.find((m) => m.$id === e.target.value);
                            if (mat) {
                              openMaterialInAiTutor(mat);
                            } else {
                              setActiveStudyMaterial(null);
                            }
                          }}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                        >
                          <option value="">General TVET Tutor (No File Lock)</option>
                          {materials.map((m) => (
                            <option key={m.$id} value={m.$id}>
                              File: {m.title}
                            </option>
                          ))}
                        </select>
                      )}
                      {activeStudyMaterial && (
                        <button
                          type="button"
                          onClick={() => navigate(getWorkshopUrlForMaterial(activeStudyMaterial))}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-teal px-3 py-1.5 text-xs font-bold text-slate-950"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          3D Workshop
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 space-y-4 overflow-y-auto p-6">
                    {chatMessages.length === 0 && !chatLoading && (
                      <div className="text-center text-slate-400">
                        Start a conversation with your AI tutor.
                      </div>
                    )}

                    {chatMessages.map((message) => (
                      <div
                        key={message.id}
                        className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                            message.role === 'user'
                              ? 'bg-brand-blue text-white'
                              : 'bg-slate-800 text-slate-100'
                          }`}
                        >
                          {message.content}
                        </div>
                      </div>
                    ))}

                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="rounded-2xl bg-slate-800 px-4 py-3 text-sm text-slate-100">
                          <Loader2 className="h-4 w-4 animate-spin" />
                        </div>
                      </div>
                    )}

                    {chatError && (
                      <div className="flex items-center gap-2 text-sm text-red-300">
                        <AlertCircle className="h-4 w-4" />
                        {chatError}
                      </div>
                    )}

                    {voiceError && <div className="text-xs text-red-300">{voiceError}</div>}
                    {isListening && <div className="text-xs text-brand-teal">Listening...</div>}

                    <div ref={chatEndRef} />
                  </div>

                  <form onSubmit={handleSendTutorMessage} className="border-t border-slate-800 p-4">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={toggleListening}
                        className={`inline-flex items-center justify-center rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                          isListening
                            ? 'border-red-500/40 bg-red-500/10 text-red-300'
                            : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                        aria-label={isListening ? 'Stop listening' : 'Start voice input'}
                      >
                        {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      </button>
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Ask your tutor a question..."
                        className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-teal"
                      />
                      <button
                        type="submit"
                        disabled={chatLoading || !chatInput.trim()}
                        className="inline-flex items-center gap-2 rounded-xl bg-brand-teal px-5 py-3 text-sm font-bold text-slate-950 transition-opacity disabled:opacity-50"
                      >
                        {chatLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                        Send
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {activeTab === 'certificates' && (
                <div className="space-y-6">
                  <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                    {certificates.length === 0 ? (
                      <div className="col-span-full rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">
                        No certificates claimed yet.
                      </div>
                    ) : (
                      certificates.map((certificate) => (
                        <div
                          key={certificate.$id}
                          className="rounded-2xl border border-brand-teal/30 bg-slate-900 p-6 text-center"
                        >
                          <Award className="mx-auto mb-4 h-10 w-10 text-brand-teal" />
                          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                            AutoFix AI Certified
                          </p>
                          <h3 className="mt-3 text-xl font-bold">{certificate.studentName}</h3>
                          <p className="mt-2 text-sm text-slate-300">{certificate.courseName}</p>
                          <p className="mt-4 text-xs text-slate-500">
                            Issued {new Date(certificate.issueDate).toLocaleDateString()}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                    <h3 className="mb-4 text-lg font-bold">Claim a Certificate</h3>
                    <div className="space-y-3">
                      {courses.map((course) => {
                        const claimed = certificates.some(
                          (certificate) => certificate.courseId === course.$id
                        );
                        return (
                          <div
                            key={course.$id}
                            className="flex items-center justify-between rounded-xl bg-slate-800/60 px-4 py-3"
                          >
                            <span className="text-sm font-medium">{course.title}</span>
                            <button
                              type="button"
                              disabled={claimed}
                              onClick={() => handleClaimCertificate(course)}
                              className="rounded-lg bg-brand-teal px-3 py-2 text-xs font-bold text-slate-950 transition-opacity disabled:opacity-50"
                            >
                              {claimed ? 'Claimed' : 'Claim Certificate'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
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

export default StudentDashboard;
