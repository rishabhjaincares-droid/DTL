import { useEffect, useMemo, useState } from 'react';
import { subjects } from './data';
import {
  arrayBufferToBase64,
  deleteStudyMaterial,
  downloadStudyMaterial,
  fetchStudyMaterials,
  uploadStudyMaterial,
  type StudyMaterial,
  type TeacherCourse
} from './backend';
import { Badge, Heading, Magnet, Panel, Select } from './ui';
import { BookOpen, CloudUpload, Download, FileText, Search, Trash2 } from 'lucide-react';

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TeacherStudyMaterials({
  classes = ['CS 2A'],
  courses = [],
  notify
}: {
  classes?: string[];
  courses?: TeacherCourse[];
  notify: (msg: string) => void;
}) {
  const normCls = (v?: string) => (v || 'CS2A').replace(/\s+/g, '').toUpperCase();

  const availableClasses = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of [...courses.map(c => c.className), ...classes]) {
      const clean = (raw || '').trim();
      if (!clean) continue;
      const key = normCls(clean);
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    }
    return list.length ? list : ['CS 2A'];
  }, [classes, courses]);

  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [className, setClassName] = useState(availableClasses[0] || 'CS 2A');

  const uploadSubjects = useMemo(() => {
    const forClass = courses
      .filter(c => normCls(c.className) === normCls(className))
      .map(c => c.subject)
      .filter(Boolean);
    if (forClass.length) return Array.from(new Set(forClass));
    const teacherAll = courses.map(c => c.subject).filter(Boolean);
    return teacherAll.length ? Array.from(new Set(teacherAll)) : subjects;
  }, [courses, className]);

  const [subject, setSubject] = useState(uploadSubjects[0] || subjects[0]);
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [subjectFilter, setSubjectFilter] = useState('All subjects');
  const [classFilter, setClassFilter] = useState('All classes');

  const filterSubjects = useMemo(() => {
    const list = Array.from(
      new Set([...courses.map(c => c.subject), ...materials.map(m => m.subject)].filter(Boolean))
    );
    return list.length ? list : uploadSubjects;
  }, [courses, materials, uploadSubjects]);

  useEffect(() => {
    if (availableClasses.length && !availableClasses.some(c => normCls(c) === normCls(className))) {
      setClassName(availableClasses[0]);
    }
  }, [availableClasses, className]);

  useEffect(() => {
    if (uploadSubjects.length && !uploadSubjects.includes(subject)) {
      setSubject(uploadSubjects[0]);
    }
  }, [uploadSubjects, subject]);

  async function load() {
    setLoading(true);
    try {
      const list = await fetchStudyMaterials();
      setMaterials(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load study materials.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const acceptFile = (candidate: File | undefined) => {
    if (!candidate) return;
    if (candidate.size === 0) {
      notify('Selected file is empty.');
      return;
    }
    if (candidate.size > 8 * 1024 * 1024) {
      notify('Choose a file smaller than 8 MB.');
      return;
    }
    setFile(candidate);
    if (!title.trim()) {
      setTitle(candidate.name.replace(/\.[^.]+$/, ''));
    }
  };

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      notify('Choose a file before uploading.');
      return;
    }
    if (!title.trim()) {
      notify('Enter a title for the study material.');
      return;
    }
    setUploading(true);
    try {
      const buffer = await file.arrayBuffer();
      const contentBase64 = arrayBufferToBase64(buffer);
      const created = await uploadStudyMaterial({
        title: title.trim(),
        subject,
        className,
        description: description.trim(),
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        contentBase64
      });
      setMaterials(prev => [created, ...prev]);
      setTitle('');
      setDescription('');
      setFile(null);
      notify(`Uploaded "${created.title}" for ${created.className}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(item: StudyMaterial) {
    try {
      await deleteStudyMaterial(item.id);
      setMaterials(prev => prev.filter(m => m.id !== item.id));
      notify(`Removed "${item.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete material.');
    }
  }

  const filtered = materials.filter(
    m =>
      (subjectFilter === 'All subjects' || m.subject === subjectFilter) &&
      (classFilter === 'All classes' || m.className === classFilter)
  );

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="STUDY MATERIALS"
        title="Share notes, slides & resources."
        subtitle="Upload study materials by subject and class. Only students approved in that class can view and download them."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Panel title="Upload study material" subtitle="PDF, slides, documents, or notes · Maximum size 8 MB">
            <form onSubmit={e => void handleUpload(e)} className="space-y-4">
              <label
                className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-indigo-200 dark:border-indigo-500/30 hover:border-indigo-400 dark:hover:border-indigo-400 bg-slate-50/70 dark:bg-white/5 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 rounded-2xl cursor-pointer transition-colors text-center"
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  acceptFile(e.dataTransfer.files[0]);
                }}
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3 shadow-xs">
                  <CloudUpload size={24} />
                </div>
                <strong className="block text-xs font-bold text-slate-900 dark:text-white">
                  {file ? file.name : 'Drop your study material here, or browse files'}
                </strong>
                <small className="block text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                  PDF, PPTX, DOCX, TXT, Markdown, CSV or ZIP
                </small>
                <input
                  aria-label="Upload study material file"
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv,.zip"
                  className="hidden"
                  onChange={e => acceptFile(e.target.files?.[0])}
                />
              </label>

              {file && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                  <span className="font-medium">
                    {file.name} ({formatBytes(file.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="text-rose-600 dark:text-rose-400 font-bold hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Title *</label>
                <input
                  required
                  maxLength={120}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Unit 3 Lecture Notes — Graph Algorithms"
                  className="w-full text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Class *</label>
                  <Select
                    label="Material class"
                    value={className}
                    onChange={setClassName}
                    options={availableClasses}
                    className="w-full text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Subject *</label>
                  <Select
                    label="Material subject"
                    value={uploadSubjects.includes(subject) ? subject : uploadSubjects[0]}
                    onChange={setSubject}
                    options={uploadSubjects}
                    className="w-full text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Description (optional)</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Add chapter references, study tips, or instructions..."
                  className="w-full text-xs resize-none"
                />
              </div>

              <div className="flex items-center justify-end pt-3 border-t border-slate-100 dark:border-white/10">
                <Magnet padding={8} magnetStrength={2}>
                  <button
                    disabled={uploading}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors"
                  >
                    {uploading ? 'Uploading…' : '↑ Upload material'}
                  </button>
                </Magnet>
              </div>
            </form>
          </Panel>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <Panel
            title="Uploaded materials"
            subtitle="Shared with your enrolled students"
            action={<Badge tone="purple">{filtered.length} files</Badge>}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
              <Select
                label="Subject filter"
                value={subjectFilter}
                onChange={setSubjectFilter}
                options={['All subjects', ...filterSubjects]}
                className="w-full text-xs"
              />
              <Select
                label="Class filter"
                value={classFilter}
                onChange={setClassFilter}
                options={['All classes', ...availableClasses]}
                className="w-full text-xs"
              />
            </div>

            {loading ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">Loading study materials…</p>
            ) : !filtered.length ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">
                No study materials uploaded for this filter yet.
              </p>
            ) : (
              <div className="space-y-3">
                {filtered.map(item => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#101625] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </strong>
                        <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.subject} · {item.className}
                        </small>
                      </div>
                      <Badge tone="blue">{formatBytes(item.fileSize)}</Badge>
                    </div>
                    {item.description && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{item.description}</p>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/5 text-[11px]">
                      <span className="text-slate-400 dark:text-slate-500 truncate max-w-[180px]">{item.fileName}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadStudyMaterial(item.id, item.fileName).catch(err =>
                              notify(err instanceof Error ? err.message : 'Download failed.')
                            )
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-white/10 transition-colors"
                          aria-label={'Download ' + item.title}
                        >
                          <Download size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                          aria-label={'Delete ' + item.title}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function StudentStudyMaterials({ notify }: { notify: (msg: string) => void }) {
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All subjects');
  const [teacherFilter, setTeacherFilter] = useState('All teachers');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchStudyMaterials()
      .then(list => {
        if (active) setMaterials(list);
      })
      .catch(err => {
        if (active) notify(err instanceof Error ? err.message : 'Could not load study materials.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const subjectOptions = ['All subjects', ...Array.from(new Set(materials.map(m => m.subject)))];
  const teacherOptions = ['All teachers', ...Array.from(new Set(materials.map(m => m.teacherName)))];

  const filtered = materials.filter(m => {
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      m.title.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.teacherName.toLowerCase().includes(q) ||
      m.fileName.toLowerCase().includes(q);
    const matchesSubject = subjectFilter === 'All subjects' || m.subject === subjectFilter;
    const matchesTeacher = teacherFilter === 'All teachers' || m.teacherName === teacherFilter;
    return matchesQuery && matchesSubject && matchesTeacher;
  });

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="STUDY MATERIALS"
        title="Notes & resources from your teachers."
        subtitle="Download lecture notes, slides, and practice sheets shared by your assigned teachers."
      />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-2.5 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="Search study materials"
            placeholder="Search by title, subject, or teacher"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full pl-8 text-xs"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select label="Subject" value={subjectFilter} onChange={setSubjectFilter} options={subjectOptions} />
          <Select label="Teacher" value={teacherFilter} onChange={setTeacherFilter} options={teacherOptions} />
        </div>
      </div>

      <Panel
        title="Available materials"
        subtitle="Only resources from teachers whose classes you are enrolled in appear here"
        action={<Badge tone="purple">{filtered.length} files</Badge>}
      >
        {loading ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-8 text-center">Loading study materials…</p>
        ) : !filtered.length ? (
          <div className="py-10 text-center space-y-2">
            <BookOpen size={24} className="mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {materials.length
                ? 'No study materials match your current filters.'
                : 'No study materials have been uploaded by your assigned teachers yet.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map(item => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#101625] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <FileText size={16} />
                      </span>
                      <div className="min-w-0">
                        <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </strong>
                        <small className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.subject} · {item.className}
                        </small>
                      </div>
                    </div>
                    <Badge tone="green">{formatBytes(item.fileSize)}</Badge>
                  </div>

                  {item.description && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{item.description}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10">
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
                      {item.teacherName}
                    </span>
                    <small className="block text-[10px] text-slate-400 dark:text-slate-500 truncate">
                      {item.fileName}
                    </small>
                  </div>
                  <Magnet padding={6} magnetStrength={2}>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadStudyMaterial(item.id, item.fileName).catch(err =>
                          notify(err instanceof Error ? err.message : 'Download failed.')
                        )
                      }
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 shrink-0"
                    >
                      <Download size={13} />
                      <span>Download</span>
                    </button>
                  </Magnet>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
