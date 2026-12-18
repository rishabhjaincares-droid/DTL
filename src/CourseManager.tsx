import { useState, useEffect, useMemo } from 'react';
import { Badge, Panel, Magnet, Select } from './ui';
import {
  type TeacherCourse,
  type StudentCourse,
  type PendingRequest,
  type CourseRosterStudent,
  joinCourse,
  fetchPendingRequests,
  fetchCourseStudents,
  respondCourseRequest,
  approveAllCourseRequests,
  regenerateCourseCode,
  toggleCourseOpen,
  createCourse
} from './backend';
import {
  KeyRound,
  Users,
  Copy,
  Check,
  RefreshCw,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  BookOpen,
  Plus,
  ShieldCheck,
  X
} from 'lucide-react';

// ==========================================
// STUDENT VIEW: Join Class Modal & Status
// ==========================================

export function StudentClassList({
  courses = [],
  onJoined,
  notify
}: {
  courses: StudentCourse[];
  onJoined: () => void;
  notify: (msg: string) => void;
}) {
  const [openJoin, setOpenJoin] = useState(false);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await joinCourse(code.trim());
      notify(`Request sent for ${res.subject}. Awaiting teacher approval.`);
      setCode('');
      setOpenJoin(false);
      onJoined();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join class.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen size={16} className="text-indigo-600 dark:text-indigo-400" />
            My Enrolled Classes & Subjects
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Join physical classroom subjects using the code provided by your professors.
          </p>
        </div>
        <Magnet>
          <button
            onClick={() => { setOpenJoin(true); setError(''); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-all"
          >
            <Plus size={14} />
            <span>Join Class</span>
          </button>
        </Magnet>
      </div>

      {courses.length === 0 ? (
        <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-center space-y-2 bg-slate-50/50 dark:bg-white/5">
          <KeyRound className="mx-auto text-slate-400" size={24} />
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            No classes joined yet
          </p>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            Ask your subject professors for their Course Join Code and click &quot;Join Class&quot; to submit an enrollment request.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {courses.map(course => (
            <div
              key={course.courseId}
              className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-white dark:bg-[#101625] shadow-2xs space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    {course.subject}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {course.className} · {course.teacherName}
                  </p>
                </div>
                {course.status === 'approved' && (
                  <Badge tone="green">Enrolled</Badge>
                )}
                {course.status === 'pending' && (
                  <Badge tone="amber">Pending</Badge>
                )}
                {course.status === 'rejected' && (
                  <Badge tone="red">Declined</Badge>
                )}
              </div>

              {course.status === 'pending' && (
                <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20 px-2.5 py-1.5 rounded-lg">
                  <Clock size={12} />
                  <span>Waiting for teacher to approve your request.</span>
                </div>
              )}
              {course.status === 'approved' && (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 px-2.5 py-1.5 rounded-lg">
                  <ShieldCheck size={12} />
                  <span>Active · Assignments & attendance synced.</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Join Dialog Modal */}
      {openJoin && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0c111d] border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/50 dark:border-indigo-800/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <KeyRound size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Join a Class</h3>
                  <p className="text-[11px] text-slate-500">Enter the code from your professor</p>
                </div>
              </div>
              <button
                onClick={() => setOpenJoin(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleJoin} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Class Join Code
                </label>
                <input
                  type="text"
                  placeholder="e.g. DBMS-2A-MC"
                  value={code}
                  onChange={e => setCode(e.target.value.toUpperCase())}
                  className="w-full text-center font-mono font-bold tracking-wider uppercase text-base px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  autoFocus
                />
              </div>

              {error && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  {error}
                </p>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Once submitted, your request will appear on the teacher&apos;s pending list. After the professor accepts your request, all class assignments and grades will sync to your dashboard.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpenJoin(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !code.trim()}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition-all shadow-sm"
                >
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// TEACHER VIEW: Codes & Pending Approvals
// ==========================================

export function TeacherCourseManager({
  courses = [],
  notify,
  onRefresh
}: {
  courses: TeacherCourse[];
  notify: (msg: string) => void;
  onRefresh: () => void;
}) {
  const [pending, setPending] = useState<PendingRequest[]>([]);
  const [loadingPending, setLoadingPending] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Create class modal state
  const [openCreate, setOpenCreate] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Per-course roster viewer state
  const [expandedRosterId, setExpandedRosterId] = useState<string | null>(null);
  const [rosterByCourse, setRosterByCourse] = useState<Record<string, CourseRosterStudent[]>>({});
  const [loadingRosterId, setLoadingRosterId] = useState<string | null>(null);

  async function toggleRoster(courseId: string) {
    if (expandedRosterId === courseId) {
      setExpandedRosterId(null);
      return;
    }
    setExpandedRosterId(courseId);
    setLoadingRosterId(courseId);
    try {
      const students = await fetchCourseStudents(courseId);
      setRosterByCourse(prev => ({ ...prev, [courseId]: students }));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load course roster.');
    } finally {
      setLoadingRosterId(null);
    }
  }

  // Class section filter
  const [selectedClass, setSelectedClass] = useState('All classes');
  const classOptions = useMemo(() => {
    return ['All classes', ...Array.from(new Set(courses.map(c => c.className))).filter(Boolean)];
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return selectedClass === 'All classes'
      ? courses
      : courses.filter(c => c.className === selectedClass);
  }, [courses, selectedClass]);

  const fetchRequests = async () => {
    setLoadingPending(true);
    try {
      const data = await fetchPendingRequests();
      setPending(data);
    } catch {
      // Ignore background fetch failure
    } finally {
      setLoadingPending(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubject.trim() || !newClassName.trim()) return;
    setCreating(true);
    setCreateError('');
    try {
      const created = await createCourse(newSubject.trim(), newClassName.trim());
      notify(`Created class "${created.className} · ${created.subject}" with join code ${created.joinCode}!`);
      setNewSubject('');
      setNewClassName('');
      setOpenCreate(false);
      onRefresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create class.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCopy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
      notify(`Code ${code} copied to clipboard!`);
    } catch {
      notify(`Class code: ${code}`);
    }
  }

  async function handleRegenerate(courseId: string) {
    if (!window.confirm('Regenerate join code? The previous code will stop working.')) return;
    try {
      const res = await regenerateCourseCode(courseId);
      notify(`New code generated: ${res.joinCode}`);
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to regenerate code.');
    }
  }

  async function handleToggleOpen(courseId: string, currentOpen: boolean) {
    try {
      const res = await toggleCourseOpen(courseId, !currentOpen);
      notify(res.isOpen ? 'Class enrollment is now open.' : 'Class enrollment locked.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update enrollment status.');
    }
  }

  async function handleRespond(courseId: string, studentId: string, action: 'approve' | 'reject') {
    setProcessingId(studentId);
    try {
      await respondCourseRequest(courseId, studentId, action);
      notify(action === 'approve' ? 'Student approved and added to class roster!' : 'Request declined.');
      setPending(prev => prev.filter(p => !(p.courseId === courseId && p.studentId === studentId)));
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not respond to request.');
    } finally {
      setProcessingId(null);
    }
  }

  async function handleApproveAll() {
    if (pending.length === 0) return;
    setProcessingId('all');
    try {
      const res = await approveAllCourseRequests();
      notify(`Approved all ${res.approvedCount} pending student requests!`);
      setPending([]);
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to approve all requests.');
      await fetchRequests();
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Pending Student Queue */}
      {pending.length > 0 && (
        <div className="p-4 rounded-2xl border-2 border-indigo-500/30 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-indigo-600 animate-pulse" />
              <strong className="text-sm font-bold text-slate-900 dark:text-white">
                Pending Student Join Requests ({pending.length})
              </strong>
            </div>
            <Magnet>
              <button
                disabled={processingId !== null}
                onClick={handleApproveAll}
                className="px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-all"
              >
                Approve All ({pending.length})
              </button>
            </Magnet>
          </div>

          <div className="divide-y divide-slate-200/60 dark:divide-white/10">
            {pending.map(req => (
              <div
                key={`${req.courseId}-${req.studentId}`}
                className="py-2.5 flex items-center justify-between gap-3 flex-wrap"
              >
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    {req.studentName}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    Requested to join: <strong className="text-indigo-600 dark:text-indigo-400">{req.subject}</strong> ({req.className})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={processingId === req.studentId}
                    onClick={() => handleRespond(req.courseId, req.studentId, 'approve')}
                    className="flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors"
                  >
                    <CheckCircle2 size={13} />
                    <span>Approve</span>
                  </button>
                  <button
                    disabled={processingId === req.studentId}
                    onClick={() => handleRespond(req.courseId, req.studentId, 'reject')}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 text-xs font-medium transition-colors"
                  >
                    <XCircle size={13} />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Course Codes Display Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound size={16} className="text-indigo-600 dark:text-indigo-400" />
              Class Join Codes & Enrollment Controls
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Share codes with physical classroom sections. Create custom classes just like Google Classroom.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Select
              label="Filter by class section"
              value={selectedClass}
              onChange={setSelectedClass}
              options={classOptions}
            />
            <button
              onClick={fetchRequests}
              title="Refresh pending requests"
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-500 transition-colors"
            >
              <RefreshCw size={14} className={loadingPending ? 'animate-spin' : ''} />
            </button>
            <Magnet>
              <button
                onClick={() => { setOpenCreate(true); setCreateError(''); }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-all"
              >
                <Plus size={14} />
                <span>Create Class</span>
              </button>
            </Magnet>
          </div>
        </div>

        {filteredCourses.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-center space-y-2 bg-slate-50/50 dark:bg-white/5">
            <KeyRound className="mx-auto text-slate-400" size={24} />
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              No classes matching &quot;{selectedClass}&quot;
            </p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Click &quot;Create Class&quot; to add a new class section and subject code.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCourses.map(course => (
              <div
                key={course.id}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#101625] shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {course.subject}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Section: <strong className="text-slate-700 dark:text-slate-200">{course.className}</strong> · {course.enrolledCount} enrolled
                    </p>
                  </div>
                  <Badge tone={course.isOpen ? 'green' : 'neutral'}>
                    {course.isOpen ? 'Open' : 'Locked'}
                  </Badge>
                </div>

                {/* Big Join Code Box */}
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200/60 dark:border-white/5">
                  <div className="font-mono font-extrabold tracking-widest text-indigo-600 dark:text-indigo-400 text-sm select-all">
                    {course.joinCode}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleCopy(course.joinCode)}
                      title="Copy code to clipboard"
                      className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-indigo-600 transition-colors"
                    >
                      {copiedCode === course.joinCode ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                      <span>{copiedCode === course.joinCode ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      onClick={() => handleRegenerate(course.id)}
                      title="Generate a new code"
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/10 transition-colors"
                    >
                      <RefreshCw size={13} />
                    </button>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center justify-between gap-2 text-[11px] pt-1">
                  <button
                    onClick={() => handleToggleOpen(course.id, course.isOpen)}
                    className="flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {course.isOpen ? <Lock size={12} /> : <Unlock size={12} />}
                    <span>{course.isOpen ? 'Lock enrollment' : 'Open enrollment'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleRoster(course.id)}
                    className="flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <Users size={12} />
                    <span>{expandedRosterId === course.id ? 'Hide roster' : `View roster (${course.enrolledCount})`}</span>
                  </button>
                </div>
                {course.pendingCount > 0 && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                    {course.pendingCount} pending approval
                  </div>
                )}

                {expandedRosterId === course.id && (
                  <div className="mt-2 pt-2.5 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
                    {loadingRosterId === course.id ? (
                      <p className="text-[11px] text-slate-400">Loading roster…</p>
                    ) : (rosterByCourse[course.id] || []).length === 0 ? (
                      <p className="text-[11px] text-slate-400">No students enrolled in this course yet.</p>
                    ) : (
                      <ul className="space-y-1 max-h-40 overflow-y-auto pr-1">
                        {(rosterByCourse[course.id] || []).map(st => (
                          <li
                            key={st.id}
                            className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-lg bg-slate-50 dark:bg-black/20"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{st.name}</span>
                            <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                              {st.rollNo} · {st.className}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Class Modal */}
      {openCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0c111d] border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/50 dark:border-indigo-800/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Plus size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Create a New Class</h3>
                  <p className="text-[11px] text-slate-500">Add a course section and get an instant join code</p>
                </div>
              </div>
              <button
                onClick={() => setOpenCreate(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateCourse} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Class / Section Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. CS 2B, CS 3A, or Lab Batch 1"
                  value={newClassName}
                  onChange={e => setNewClassName(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Subject Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Database Systems, Machine Learning"
                  value={newSubject}
                  onChange={e => setNewSubject(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              {createError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  {createError}
                </p>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                A unique, secure join code will be generated automatically for this class section. Students who use this code will be placed in your pending queue for approval.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpenCreate(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newSubject.trim() || !newClassName.trim()}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition-all shadow-sm"
                >
                  {creating ? 'Creating...' : 'Create & Generate Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
