import { selectAssignedCourse } from '../../services/courseWorkspace';
import React, { useEffect, useMemo, useState } from 'react';
import { HelpCircle, Plus, Search, Layers } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import type { AcademicSection } from '../../contracts/academicOperations';
import { listAllMySections } from '../../services/academicOperationsClient';
import { addBankQuestion, createQuestionBank, listQuestionBanks, type InstructorQuestionBank } from '../../services/assessmentClient';

interface InstructorQuestionBankPageProps {
  locale: Locale;
}

export const InstructorQuestionBankPage: React.FC<InstructorQuestionBankPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [banks, setBanks] = useState<InstructorQuestionBank[]>([]);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [sectionId, setSectionId] = useState('');
  const [bankId, setBankId] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [textAr, setTextAr] = useState('');
  const [textEn, setTextEn] = useState('');
  const [points, setPoints] = useState(1);
  const [saving, setSaving] = useState(false);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    const controller = new AbortController();
    listAllMySections(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setSections(items);
        setSectionId((current) => selectAssignedCourse(items, current));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : text('Unable to load assigned sections.', 'تعذر تحميل الشعب المسندة.'));
      });
    return () => controller.abort();
  }, [retry, isAr, toast]);

  useEffect(() => {
    if (!sectionId) {
      setBanks([]);
      setBankId('');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    listQuestionBanks(sectionId)
      .then((items) => {
        if (!active) return;
        setBanks(items);
        setBankId((current) => items.some((bank) => bank.id === current) ? current : items[0]?.id ?? '');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setBanks([]);
        toast.error(error instanceof Error ? error.message : text('Unable to load question banks.', 'تعذر تحميل بنوك الأسئلة.'));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sectionId, retry, isAr, toast]);

  const selectedBank = useMemo(() => banks.find((bank) => bank.id === bankId) ?? null, [bankId, banks]);
  const questions = useMemo(() => (selectedBank?.questions ?? []).filter((question) => {
    const matchesType = selectedType === 'ALL' || question.questionType === selectedType;
    const query = searchTerm.trim().toLocaleLowerCase();
    const matchesSearch = !query || question.textAr.toLocaleLowerCase().includes(query) || question.textEn.toLocaleLowerCase().includes(query);
    return matchesType && matchesSearch;
  }), [searchTerm, selectedBank, selectedType]);

  const handleCreateBank = async () => {
    if (!sectionId || !titleAr || !titleEn) {
      toast.error(isAr ? 'يرجى إدخال معرّف الشعبة وعناوين البنك.' : 'Enter section ID and bank titles.');
      return;
    }
    setSaving(true);
    try {
      const bank = await createQuestionBank({ sectionId, titleAr, titleEn });
      setBankId(bank.id);
      setTitleAr('');
      setTitleEn('');
      setRetry((value) => value + 1);
      toast.success(isAr ? 'تم إنشاء بنك الأسئلة.' : 'Question bank created.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إنشاء البنك.' : 'Unable to create question bank.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddQuestion = async () => {
    if (!bankId || !textAr || !textEn) {
      toast.error(isAr ? 'أنشئ البنك وأدخل نص السؤال أولاً.' : 'Create the bank and enter question text first.');
      return;
    }
    setSaving(true);
    try {
      await addBankQuestion(bankId, {
        questionType: 'short_answer',
        textAr,
        textEn,
        points,
        displayOrder: Math.max(0, ...(selectedBank?.questions ?? []).map((question) => question.displayOrder)) + 1,
        correctAnswer: {},
      });
      toast.success(isAr ? 'تمت إضافة السؤال.' : 'Question added.');
      setTextAr('');
      setTextEn('');
      setRetry((value) => value + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر إضافة السؤال.' : 'Unable to add question.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'بنك الأسئلة الأكاديمي' : 'Question Bank Repository'}
      subtitle={
        isAr
          ? 'إدارة بنود التقييم ونماذج الأسئلة المعتمدة للمقررات الدراسية'
          : 'Manage assessment items and question templates for assigned courses'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'بنك الأسئلة' : 'Question Bank' },
      ]}
      locale={locale}
      courseWorkspace={{ sectionId: sectionId }}
      actions={
        <button
          type="button"
          onClick={() => setShowCreate((value) => !value)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#082B50] text-white rounded-lg text-xs font-semibold border border-[#082B50]"
        >
          <Plus size={14} className="text-[#D6A53A]/60" />
          <span>{isAr ? 'إضافة سؤال جديد' : 'New Question Item'}</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Search & Domain Supported Question Type Filter */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[#607086]" />
            <input
              aria-label={isAr ? 'البحث في بنك الأسئلة' : 'Search question bank'}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isAr ? 'بحث بنص السؤال...' : 'Search question statement...'}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg ps-9 pe-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </div>

          <select
            aria-label={isAr ? 'نوع السؤال' : 'Question type'}
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="w-full sm:w-56 bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
          >
            <option value="ALL">{isAr ? 'كافة أنواع الأسئلة' : 'All Question Types'}</option>
            <option value="multiple_choice">{isAr ? 'اختيار من متعدد' : 'Multiple Choice'}</option>
            <option value="true_false">{isAr ? 'صح / خطأ' : 'True / False'}</option>
            <option value="short_answer">{isAr ? 'إجابة قصيرة' : 'Short Answer'}</option>
          </select>
        </div>

        {showCreate && (
          <div className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-5 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              {text('Assigned section', 'الشعبة المسندة')}
              <select aria-label={text('Assigned section', 'الشعبة المسندة')} value={sectionId} onChange={(event) => setSectionId(event.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE3EB] px-3 py-2">
                <option value="">{text('Select a section', 'اختر شعبة')}</option>
                {sections.map((section) => <option key={section.id} value={section.id}>{section.course.code} · {section.code}</option>)}
              </select>
            </label>
            <input aria-label={text('Bank name Arabic', 'اسم البنك بالعربية')} value={titleAr} onChange={(event) => setTitleAr(event.target.value)} placeholder={isAr ? 'اسم البنك بالعربية' : 'Bank name (Arabic)'} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
            <input aria-label={text('Bank name English', 'اسم البنك بالإنجليزية')} value={titleEn} onChange={(event) => setTitleEn(event.target.value)} placeholder={isAr ? 'اسم البنك بالإنجليزية' : 'Bank name (English)'} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
            <button type="button" onClick={handleCreateBank} disabled={saving} className="rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white">
              {isAr ? 'إنشاء بنك الأسئلة' : 'Create Question Bank'}
            </button>
            {bankId && (
              <>
                <textarea value={textAr} onChange={(event) => setTextAr(event.target.value)} placeholder={isAr ? 'نص السؤال بالعربية' : 'Question text (Arabic)'} className="min-h-20 rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
                <textarea value={textEn} onChange={(event) => setTextEn(event.target.value)} placeholder={isAr ? 'نص السؤال بالإنجليزية' : 'Question text (English)'} className="min-h-20 rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
                <input type="number" min={0} value={points} onChange={(event) => setPoints(Number(event.target.value) || 0)} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
                <button type="button" onClick={handleAddQuestion} disabled={saving} className="rounded-lg border border-[#082B50] px-4 py-2 text-xs font-bold text-[#082B50]">
                  {isAr ? 'إضافة إجابة قصيرة' : 'Add Short Answer'}
                </button>
              </>
            )}
          </div>
        )}

        {banks.length > 0 && (
          <label className="block rounded-2xl border border-[#DCE3EB] bg-white p-4 text-xs font-semibold">
            {text('Question bank', 'بنك الأسئلة')}
            <select aria-label={text('Question bank', 'بنك الأسئلة')} value={bankId} onChange={(event) => setBankId(event.target.value)} className="mt-2 min-h-10 w-full rounded-lg border border-[#DCE3EB] px-3">
              {banks.map((bank) => <option key={bank.id} value={bank.id}>{isAr ? bank.titleAr : bank.titleEn}</option>)}
            </select>
          </label>
        )}

        {loading ? (
          <p role="status" className="rounded-2xl border border-[#DCE3EB] bg-white p-5 text-sm text-[#607086]">
            {text('Loading assigned question banks…', 'جارٍ تحميل بنوك الأسئلة المسندة…')}
          </p>
        ) : questions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-12 text-center shadow-xs flex flex-col items-center justify-center">
            <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] border border-[#DCE3EB] flex items-center justify-center text-[#082B50] mb-4">
              <HelpCircle size={32} />
            </div>
            <h3 className="text-base font-bold text-[#082B50] mb-2">
              {banks.length === 0
                ? text('No question banks were returned for your assigned sections.', 'لم تُرجع الخدمة بنوك أسئلة للشعب المسندة إليك.')
                : text('No questions match the selected bank and filters.', 'لا توجد أسئلة تطابق البنك والتصفية المحددين.')}
            </h3>
            <p className="text-xs text-[#607086] max-w-md leading-relaxed mb-6">
              {isAr
                ? 'يمكنك إنشاء بنك للشعبة المسندة وإضافة الأسئلة؛ لا تُعرض سجلات افتراضية.'
                : 'Create a question bank for an assigned section and add items. No sample records are displayed.'}
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EFF3F8] text-[11px] font-medium text-[#607086] border border-[#DCE3EB]">
              <Layers size={13} className="text-[#082B50]" />
              <span>{isAr ? 'الأنواع المعتمدة: اختيار من متعدد، صح/خطأ، إجابة قصيرة' : 'Supported: Multiple Choice, True/False, Short Answer'}</span>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((question) => (
              <article key={question.id} className="rounded-xl border border-[#DCE3EB] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#102033]">{isAr ? question.textAr : question.textEn}</h3>
                  <span className="shrink-0 rounded-full bg-[#EFF3F8] px-2 py-1 text-[11px] text-[#475569]">{question.questionType} · {question.points} {text('points', 'درجة')}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </PortalPage>
  );
};
