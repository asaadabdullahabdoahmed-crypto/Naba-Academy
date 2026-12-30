import { LessonArticle } from '../../components/academic/LearningWorkspace';
import { LessonMediaUploadForm } from '../../components/academic/LessonMedia';
import { selectAssignedCourse } from '../../services/courseWorkspace';
import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Plus } from 'lucide-react';
import {
  AcademicDataStateMessage,
  getAcademicDataState,
  type AcademicDataState,
} from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import type { AcademicSection } from '../../contracts/academicOperations';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { listAllMySections } from '../../services/academicOperationsClient';
import {
  createLearningLesson,
  createLearningModule,
  getInstructorLearningLessons,
  getInstructorLearningModules,
  publishLearningLesson,
  publishLearningModule,
  type InstructorLearningLesson,
  type InstructorLearningModule,
} from '../../services/remainingAcademicClient';

interface InstructorContentPageProps {
  locale: Locale;
}

export const InstructorContentPage: React.FC<InstructorContentPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [sectionState, setSectionState] = useState<AcademicDataState>('loading');
  const [sectionRetry, setSectionRetry] = useState(0);
  const [modules, setModules] = useState<InstructorLearningModule[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState('');
  const [moduleState, setModuleState] = useState<AcademicDataState>('loading');
  const [moduleRetry, setModuleRetry] = useState(0);
  const [lessons, setLessons] = useState<InstructorLearningLesson[]>([]);
  const [lessonState, setLessonState] = useState<AcademicDataState>('loading');
  const [lessonRetry, setLessonRetry] = useState(0);
  const [moduleTitleAr, setModuleTitleAr] = useState('');
  const [moduleTitleEn, setModuleTitleEn] = useState('');
  const [lessonTitleAr, setLessonTitleAr] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [creation,setCreation]=useState<'unit'|'text'|'file'|null>(()=>{
    const value=new URLSearchParams(window.location.search).get('create');
    return value==='unit'||value==='text'||value==='file'?value:null;
  });
  const text = (en: string, ar: string) => isAr ? ar : en;

  const selectedModule = useMemo(
    () => modules.find((module) => module.id === selectedModuleId) ?? null,
    [modules, selectedModuleId],
  );

  useEffect(() => {
    const controller = new AbortController();
    setSectionState('loading');
    listAllMySections(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setSections(result);
        setSelectedSectionId((current) =>
          selectAssignedCourse(result, current),
        );
        setSectionState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSections([]);
        setSectionState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [sectionRetry]);

  useEffect(() => {
    if (!selectedSectionId) {
      setModules([]);
      setSelectedModuleId('');
      setModuleState('ready');
      return;
    }
    const controller = new AbortController();
    setModules([]);
    setSelectedModuleId('');
    setModuleState('loading');
    getInstructorLearningModules(selectedSectionId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setModules(result);
        setSelectedModuleId(result[0]?.id ?? '');
        setModuleState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setModules([]);
        setModuleState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [moduleRetry, selectedSectionId]);

  useEffect(() => {
    if (!selectedModuleId) {
      setLessons([]);
      setLessonState('ready');
      return;
    }
    const controller = new AbortController();
    setLessons([]);
    setLessonState('loading');
    getInstructorLearningLessons(selectedModuleId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setLessons(result);
        setLessonState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLessons([]);
        setLessonState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [lessonRetry, selectedModuleId]);

  const handleCreateModule = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedSectionId || !moduleTitleAr.trim() || !moduleTitleEn.trim() || saving) return;
    setSaving(true);
    try {
      const displayOrder = Math.max(0, ...modules.map((module) => module.displayOrder)) + 1;
      const created = await createLearningModule(
        selectedSectionId,
        moduleTitleAr.trim(),
        moduleTitleEn.trim(),
        displayOrder,
      );
      setModules((current) => [...current, {
        id: created.id,
        sectionId: selectedSectionId,
        titleAr: moduleTitleAr.trim(),
        titleEn: moduleTitleEn.trim(),
        displayOrder,
        status: 'draft',
      }]);
      setSelectedModuleId(created.id);
      setModuleTitleAr('');
      setModuleTitleEn('');
      toast.success(text('Module saved as a draft.', 'تم حفظ الوحدة كمسودة.'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to create module.', 'تعذر إنشاء الوحدة.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePublishModule = async (moduleId: string) => {
    if (saving) return;
    setSaving(true);
    try {
      await publishLearningModule(moduleId);
      setModules((current) => current.map((module) =>
        module.id === moduleId ? { ...module, status: 'published' } : module,
      ));
      toast.success(text('Module published.', 'تم نشر الوحدة.'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to publish module.', 'تعذر نشر الوحدة.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLesson = async (event: React.FormEvent) => {
    event.preventDefault();
    if (
      !selectedModule ||
      selectedModule.status !== 'published' ||
      !lessonTitleAr.trim() ||
      !lessonTitleEn.trim() ||
      !lessonContent.trim() ||
      saving
    ) return;
    setSaving(true);
    try {
      const displayOrder = Math.max(0, ...lessons.map((lesson) => lesson.displayOrder)) + 1;
      const created = await createLearningLesson(selectedModule.id, {
        titleAr: lessonTitleAr.trim(),
        titleEn: lessonTitleEn.trim(),
        contentType: 'text',
        textContent: lessonContent.trim(),
        displayOrder,
      });
      setLessons((current) => [...current, {
        id: created.id,
        moduleId: selectedModule.id,
        titleAr: lessonTitleAr.trim(),
        titleEn: lessonTitleEn.trim(),
        contentType: 'text',
        displayOrder,
        status: 'draft',
      }]);
      setLessonTitleAr('');
      setLessonTitleEn('');
      setLessonContent('');
      toast.success(text('Lesson saved as a draft.', 'تم حفظ الدرس كمسودة.'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to create lesson.', 'تعذر إنشاء الدرس.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePublishLesson = async (lessonId: string) => {
    if (saving) return;
    setSaving(true);
    try {
      await publishLearningLesson(lessonId);
      setLessons((current) => current.map((lesson) =>
        lesson.id === lessonId ? { ...lesson, status: 'published' } : lesson,
      ));
      toast.success(text('Lesson published.', 'تم نشر الدرس.'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text('Unable to publish lesson.', 'تعذر نشر الدرس.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalPage
      title={text('Course Content & Syllabus Builder', 'الدروس')}
      subtitle={text(
        'Manage published course modules and text lessons for sections assigned to you.',
        'أنشئ وحدة، انشرها، ثم أضف الدروس وانشرها للطلاب.',
      )}
      breadcrumbs={[
        { label: text('Faculty Portal', 'بوابة المحاضر'), path: `/${locale}/instructor/dashboard` },
        { label: text('Content Builder', 'المحتوى والدروس') },
      ]}
      locale={locale}
      courseWorkspace={{ sectionId: selectedSectionId, onCreate: kind=>{
        if(kind!=='unit'&&kind!=='text'&&kind!=='file')return false;
        if(saving)return true;
        setCreation(current=>current===kind?null:kind);
        window.requestAnimationFrame(()=>document.getElementById('course-create-panel')?.scrollIntoView?.({behavior:'smooth',block:'start'}));
        return true;
      } }}
    >
      <div className="space-y-5">
        <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
          {sectionState !== 'ready' ? (
            <AcademicDataStateMessage
              state={sectionState}
              locale={locale}
              resource={text('assigned course sections', 'المقررات المسندة')}
              onRetry={sectionState === 'error' ? () => setSectionRetry((value) => value + 1) : undefined}
            />
          ) : sections.length === 0 ? (
            <p role="status" className="text-sm text-[#64748B]">
              {text('No active course sections are assigned to your instructor account.', 'لا توجد مقررات مسندة إليك.')}
            </p>
          ) : (
            <div className="max-w-2xl">
              <label htmlFor="content-section" className="mb-2 block text-sm font-semibold text-[#1E293B]">
                {text('Assigned course section', 'المقرر')}
              </label>
              <select
                id="content-section"
                disabled={saving}
                value={selectedSectionId}
                onChange={(event) => setSelectedSectionId(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#1E293B] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              >
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.course.code} · {isAr ? section.course.nameAr : section.course.nameEn} · {section.term.code}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        {sectionState === 'ready' && sections.length > 0 && (
          <>
            <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <BookOpen size={18} className="text-[#0F766E]" aria-hidden="true" />
                <h2 className="font-bold text-[#09294D]">{text('Learning modules', 'الوحدات التعليمية')}</h2>
              </div>
              {moduleState !== 'ready' ? (
                <AcademicDataStateMessage
                  state={moduleState}
                  locale={locale}
                  resource={text('learning modules', 'الوحدات التعليمية')}
                  onRetry={moduleState === 'error' ? () => setModuleRetry((value) => value + 1) : undefined}
                />
              ) : (
                <>
                  {modules.length === 0 ? (
                    <p role="status" className="py-4 text-sm text-[#64748B]">
                      {text('No modules have been created for this section yet.', 'أضف أول وحدة لهذا المقرر.')}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#E2E8F0]">
                      {modules.map((module) => (
                        <li key={module.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <button
                            type="button"
                            aria-pressed={selectedModuleId === module.id}
                            disabled={saving}
                            onClick={() => setSelectedModuleId(module.id)}
                            className="min-h-11 min-w-0 flex-1 text-start font-semibold text-[#09294D] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
                          >
                            {isAr ? module.titleAr : module.titleEn}
                            <span className="ms-2 text-xs font-normal text-[#64748B]">
                              {module.status === 'published' ? text('Published', 'منشورة') : text('Draft', 'مسودة')}
                            </span>
                          </button>
                          {module.status === 'draft' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handlePublishModule(module.id)}
                              className="min-h-10 rounded-lg border border-[#0F766E] px-3 py-2 text-xs font-bold text-[#0F766E] disabled:opacity-60"
                            >
                              {text('Publish module', 'نشر الوحدة')}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {creation==='unit'&&<form id="course-create-panel" onSubmit={handleCreateModule} className="mt-4 grid gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
                    <label className="text-sm font-semibold text-[#334155]">
                      {text('Arabic module title', 'عنوان الوحدة بالعربية')}
                      <input
                        required
                        maxLength={255}
                        value={moduleTitleAr}
                        onChange={(event) => setModuleTitleAr(event.target.value)}
                        className="mt-1 min-h-11 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm font-normal"
                      />
                    </label>
                    <label className="text-sm font-semibold text-[#334155]">
                      {text('English module title', 'عنوان الوحدة بالإنجليزية')}
                      <input
                        required
                        maxLength={255}
                        value={moduleTitleEn}
                        onChange={(event) => setModuleTitleEn(event.target.value)}
                        className="mt-1 min-h-11 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm font-normal"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={saving || !moduleTitleAr.trim() || !moduleTitleEn.trim()}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2 sm:justify-self-start"
                    >
                      <Plus size={16} aria-hidden="true" />
                      {text('Create module', 'إنشاء وحدة')}
                    </button>
                  </form>}
                </>
              )}
            </section>

            {selectedModule && (
              <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                  <CheckCircle2 size={18} className="text-[#0F766E]" aria-hidden="true" />
                  <h2 className="font-bold text-[#09294D]">
                    {text('Lessons in', 'الدروس في')} {isAr ? selectedModule.titleAr : selectedModule.titleEn}
                  </h2>
                </div>
                {selectedModule.status !== 'published' && (
                  <p role="status" className="py-4 text-sm text-[#64748B]">
                    {text('Publish this module before adding student-visible lessons.', 'انشر هذه الوحدة قبل إضافة دروس ظاهرة للطلاب.')}
                  </p>
                )}
                {selectedModule.status === 'published' && lessonState !== 'ready' ? (
                  <AcademicDataStateMessage
                    state={lessonState}
                    locale={locale}
                    resource={text('lessons', 'الدروس')}
                    onRetry={lessonState === 'error' ? () => setLessonRetry((value) => value + 1) : undefined}
                  />
                ) : selectedModule.status === 'published' ? (
                  <>
                    {lessons.length === 0 ? (
                      <p role="status" className="py-4 text-sm text-[#64748B]">
                        {text('No lessons have been added to this module yet.', 'لم تتم إضافة دروس لهذه الوحدة بعد.')}
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#E2E8F0]">
                        {lessons.map((lesson) => (
                          <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <span className="font-semibold text-[#334155]">
                              {isAr ? lesson.titleAr : lesson.titleEn}
                              <span className="ms-2 text-xs font-normal text-[#64748B]">
                                {lesson.status === 'published' ? text('Published', 'منشور') : text('Draft', 'مسودة')}
                              </span>
                            </span>
                            {lesson.status === 'draft' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handlePublishLesson(lesson.id)}
                                className="min-h-10 rounded-lg border border-[#0F766E] px-3 py-2 text-xs font-bold text-[#0F766E] disabled:opacity-60"
                              >
                                {text('Publish lesson', 'نشر الدرس')}
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    <p className="my-4 rounded-xl bg-slate-50 p-3 text-sm leading-7 text-slate-600">
                      {text('1. Add text or a file. 2. Publish the lesson. 3. Open it with an enrolled student account.', '١. أضف الشرح أو الملف. ٢. انشر الدرس. ٣. افتحه بحساب طالب مسجل بالمقرر.')}
                    </p>
                    {creation==='file'&&<div id="course-create-panel"><LessonMediaUploadForm
                      key={selectedModule.id}
                      moduleId={selectedModule.id}
                      displayOrder={Math.max(0,...lessons.map(item=>item.displayOrder))+1}
                      locale={locale}
                      disabled={saving}
                      onBusyChange={setSaving}
                      onCreated={created=>setLessons(current=>[...current,created])}
                    /></div>}
                    {creation==='text'&&<form id="course-create-panel" onSubmit={handleCreateLesson} className="mt-4 grid gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
                      <label className="text-sm font-semibold text-[#334155]">
                        {text('Arabic lesson title', 'عنوان الدرس بالعربية')}
                        <input
                          required
                          maxLength={255}
                          value={lessonTitleAr}
                          onChange={(event) => setLessonTitleAr(event.target.value)}
                          className="mt-1 min-h-11 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm font-normal"
                        />
                      </label>
                      <label className="text-sm font-semibold text-[#334155]">
                        {text('English lesson title', 'عنوان الدرس بالإنجليزية')}
                        <input
                          required
                          maxLength={255}
                          value={lessonTitleEn}
                          onChange={(event) => setLessonTitleEn(event.target.value)}
                          className="mt-1 min-h-11 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm font-normal"
                        />
                      </label>
                      <label className="text-sm font-semibold text-[#334155] sm:col-span-2">
                        {text('Text lesson content', 'محتوى الدرس النصي')}
                        <textarea
                          required
                          rows={5}
                          value={lessonContent}
                          onChange={(event) => setLessonContent(event.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#CBD5E1] p-3 text-sm font-normal leading-6"
                        />
                      </label>
                      <p className="text-xs leading-6 text-slate-600 sm:col-span-2">
                        {text('Use # for a heading, blank lines between paragraphs, and three backticks around a code example. Examples are displayed as text.', 'استخدم # قبل العنوان، وسطرًا فارغًا بين الفقرات، وثلاث علامات backtick قبل المثال البرمجي وبعده. تُعرض الأمثلة كنص دون تنفيذ.')}
                      </p>
                      {lessonContent.trim() && <details className="rounded-xl border border-slate-300 p-4 sm:col-span-2">
                        <summary className="min-h-11 cursor-pointer content-center font-bold text-[#09294D]">{text('Preview explanation', 'معاينة الشرح')}</summary>
                        <LessonArticle content={lessonContent} locale={locale} />
                      </details>}
                      <button
                        type="submit"
                        disabled={saving || !lessonTitleAr.trim() || !lessonTitleEn.trim() || !lessonContent.trim()}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2 sm:justify-self-start"
                      >
                        <Plus size={16} aria-hidden="true" />
                        {text('Create text lesson', 'إنشاء درس نصي')}
                      </button>
                    </form>}
                  </>
                ) : null}
              </section>
            )}
          </>
        )}
      </div>
    </PortalPage>
  );
};
