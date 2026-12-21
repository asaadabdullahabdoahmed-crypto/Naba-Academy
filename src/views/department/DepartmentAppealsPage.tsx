import React, { useEffect, useState } from 'react';
import { Scale, ShieldCheck } from 'lucide-react';
import { AcademicDataStateMessage, getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import {
  listAppealsForReview,
  listViolationsForReview,
  reviewAcademicAppeal,
  reviewAcademicViolation,
  type AcademicIntegrityViolation,
  type AcademicGradeAppeal,
} from '../../services/academicWorkflowClient';

interface DepartmentAppealsPageProps {
  locale: Locale;
}

export const DepartmentAppealsPage: React.FC<DepartmentAppealsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const [activeTab, setActiveTab] = useState<'appeals' | 'violations'>('appeals');
  const { toast } = useToast();
  const [appeals, setAppeals] = useState<AcademicGradeAppeal[]>([]);
  const [violations, setViolations] = useState<AcademicIntegrityViolation[]>([]);
  const [state, setState] = useState<AcademicDataState>('loading');
  const [violationsState, setViolationsState] = useState<AcademicDataState>('loading');
  const [retry, setRetry] = useState(0);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    listAppealsForReview(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setAppeals(result);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setAppeals([]);
        setState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
      if (activeTab !== 'violations') return;
      const controller = new AbortController();
      setViolationsState('loading');
      listViolationsForReview(controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setViolations(result);
          setViolationsState('ready');
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setViolations([]);
          setViolationsState(getAcademicDataState(error));
        });
      return () => controller.abort();
  }, [activeTab, retry]);

  const review = async (appeal: AcademicGradeAppeal, status: 'accepted' | 'rejected' | 'resolved') => {
    if (savingId) return;
    setSavingId(appeal.id);
    try {
      const result = await reviewAcademicAppeal(appeal.id, status, decisionNotes[appeal.id]?.trim());
      setAppeals((current) => current.map((item) => item.id === appeal.id ? {
        ...item,
        status: result.status,
        decisionNotes: result.decisionNotes,
        resolvedAt: result.resolvedAt,
      } : item));
      toast.success(isAr ? 'تم حفظ قرار التظلم.' : 'Appeal decision saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر حفظ قرار التظلم.' : 'Unable to save the appeal decision.'));
    } finally {
      setSavingId(null);
    }
  };

  const reviewViolation = async (
    violation: AcademicIntegrityViolation,
    status: 'under_review' | 'confirmed' | 'dismissed' | 'resolved',
  ) => {
    if (savingId) return;
    setSavingId(violation.id);
    try {
      const result = await reviewAcademicViolation(
        violation.id,
        status,
        decisionNotes[violation.id]?.trim(),
      );
      setViolations((current) => current.map((item) => item.id === violation.id ? {
        ...item,
        status: result.status,
        decisionNotes: result.decisionNotes,
        resolvedAt: result.resolvedAt,
      } : item));
      toast.success(isAr ? 'تم حفظ قرار مراجعة المخالفة.' : 'Violation review decision saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (
        isAr ? 'تعذر حفظ قرار مراجعة المخالفة.' : 'Unable to save the violation review decision.'
      ));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <PortalPage
      title={isAr ? 'التظلمات واللجان الأكاديمية للقسم' : 'Academic Appeals & Department Inquiries'}
      subtitle={
        isAr
          ? 'النظر في تظلمات تقييم المقررات، أعذار الغياب، والتقارير الأكاديمية المحالة للجنة القسم'
          : 'Review course grade disputes, excused absences, and academic matters referred to the committee'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة رئيس القسم' : 'Department Portal', path: `/${locale}/department/dashboard` },
        { label: isAr ? 'التظلمات والمخالفات' : 'Appeals & Inquiries' },
      ]}
      locale={locale}
    >
      <div className="space-y-6">
        {/* Navigation Tabs */}
        <div className="flex border-b border-[#DCE3EB] gap-6 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('appeals')}
            className={`pb-3 border-b-2 transition-all ${
              activeTab === 'appeals'
                ? 'border-[#082B50] text-[#082B50]'
                : 'border-transparent text-[#607086] hover:text-[#102033]'
            }`}
          >
            {isAr ? 'تظلمات درجات المقررات' : 'Grade Appeals'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('violations')}
            className={`pb-3 border-b-2 transition-all ${
              activeTab === 'violations'
                ? 'border-[#082B50] text-[#082B50]'
                : 'border-transparent text-[#607086] hover:text-[#102033]'
            }`}
          >
            {isAr ? 'المخالفات والاستفسارات' : 'Violations & Inquiries'}
          </button>
        </div>

        {activeTab === 'violations' ? (
          violationsState === 'loading' || violationsState === 'error' || violationsState === 'forbidden' || violationsState === 'unauthenticated' || violationsState === 'disabled' ? (
            <div className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
              <AcademicDataStateMessage
                state={violationsState}
                locale={locale}
                resource={isAr ? 'المخالفات الأكاديمية' : 'academic violations'}
                onRetry={() => setRetry((value) => value + 1)}
              />
            </div>
          ) : violations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DCE3EB] p-10 md:p-14 text-center shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
                <Scale size={24} />
              </div>
              <h3 className="text-sm font-bold text-[#102033] mb-1">
                {isAr ? 'لا توجد مخالفات متاحة للمراجعة' : 'No violations available for review'}
              </h3>
              <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed">
                {isAr ? 'تعرض هذه القائمة المخالفات التي تقع ضمن صلاحيات القسم.' : 'This list includes violations within the department review scope.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {violations.map((violation) => (
                <div
                  key={violation.id}
                  className="bg-white rounded-2xl border border-[#DCE3EB] p-5 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-mono text-xs font-bold text-[#082B50]">{violation.id}</h3>
                    <span className="rounded-full bg-[#EFF3F8] px-3 py-1 text-xs font-semibold text-[#102033]">{violation.status}</span>
                  </div>
                  <dl className="grid gap-2 text-xs sm:grid-cols-2">
                    <div><dt className="font-semibold text-[#607086]">{isAr ? 'معرّف الطالب' : 'Student ID'}</dt><dd className="break-all font-mono text-[#102033]">{violation.studentUserId}</dd></div>
                    <div><dt className="font-semibold text-[#607086]">{isAr ? 'نوع المخالفة' : 'Violation type'}</dt><dd className="text-[#102033]">{violation.violationType}</dd></div>
                    {violation.sectionId && <div><dt className="font-semibold text-[#607086]">{isAr ? 'معرّف الشعبة' : 'Section ID'}</dt><dd className="break-all font-mono text-[#102033]">{violation.sectionId}</dd></div>}
                    <div><dt className="font-semibold text-[#607086]">{isAr ? 'تاريخ البلاغ' : 'Reported'}</dt><dd className="text-[#102033]">{new Date(violation.reportedAt).toLocaleString(locale)}</dd></div>
                    <div className="sm:col-span-2"><dt className="font-semibold text-[#607086]">{isAr ? 'الوصف' : 'Description'}</dt><dd className="whitespace-pre-wrap break-words text-[#102033]">{violation.description}</dd></div>
                    {violation.decisionNotes && <div className="sm:col-span-2"><dt className="font-semibold text-[#607086]">{isAr ? 'ملاحظات المراجعة' : 'Review notes'}</dt><dd className="whitespace-pre-wrap break-words text-[#102033]">{violation.decisionNotes}</dd></div>}
                  </dl>
                  {['reported', 'under_review'].includes(violation.status) && (
                    <div className="space-y-2 border-t border-[#DCE3EB] pt-3">
                      <label className="block text-xs font-semibold text-[#102033]" htmlFor={`violation-notes-${violation.id}`}>
                        {isAr ? 'ملاحظات المراجعة البشرية' : 'Human review notes'}
                      </label>
                      <textarea
                        id={`violation-notes-${violation.id}`}
                        value={decisionNotes[violation.id] ?? ''}
                        onChange={(event) => setDecisionNotes((current) => ({ ...current, [violation.id]: event.target.value }))}
                        rows={3}
                        className="w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        {(['under_review', 'confirmed', 'dismissed', 'resolved'] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            disabled={savingId !== null}
                            onClick={() => void reviewViolation(violation, status)}
                            className="min-h-10 rounded-lg border border-[#DCE3EB] bg-[#082B50] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            {savingId === violation.id ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (
                              status === 'under_review'
                                ? (isAr ? 'قيد المراجعة' : 'Mark under review')
                                : status === 'confirmed'
                                  ? (isAr ? 'تأكيد' : 'Confirm')
                                  : status === 'dismissed'
                                    ? (isAr ? 'استبعاد' : 'Dismiss')
                                    : (isAr ? 'إنهاء' : 'Resolve')
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        ) : state === 'loading'
          || state === 'error'
          || state === 'forbidden'
          || state === 'unauthenticated'
          || state === 'disabled' ? (
          <div className="rounded-2xl border border-[#DCE3EB] bg-white p-5 shadow-xs">
            <AcademicDataStateMessage
              state={state}
              locale={locale}
              resource={isAr ? 'التظلمات الأكاديمية' : 'academic appeals'}
              onRetry={() => setRetry((value) => value + 1)}
            />
          </div>
        ) : appeals.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-10 md:p-14 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
              <ShieldCheck size={24} />
            </div>
            <h3 className="text-sm font-bold text-[#102033] mb-1">
              {isAr ? 'لا توجد تظلمات درجات متاحة للمراجعة' : 'No grade appeals available for review'}
            </h3>
            <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed">
              {isAr ? 'تعرض هذه القائمة التظلمات التي تقع ضمن صلاحيات القسم.' : 'This list includes appeals within the department review scope.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {appeals.map((apl) => (
              <div
                key={apl.id}
                className="bg-white rounded-2xl border border-[#DCE3EB] p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mono text-xs font-bold text-[#082B50]">{apl.id}</h3>
                  <span className="rounded-full bg-[#EFF3F8] px-3 py-1 text-xs font-semibold text-[#102033]">{apl.status}</span>
                </div>
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div><dt className="font-semibold text-[#607086]">{isAr ? 'معرّف الطالب' : 'Student ID'}</dt><dd className="break-all font-mono text-[#102033]">{apl.studentUserId}</dd></div>
                  <div><dt className="font-semibold text-[#607086]">{isAr ? 'معرّف السجل الأكاديمي' : 'Academic Record ID'}</dt><dd className="break-all font-mono text-[#102033]">{apl.academicRecordId}</dd></div>
                  <div><dt className="font-semibold text-[#607086]">{isAr ? 'تاريخ التقديم' : 'Submitted'}</dt><dd className="text-[#102033]">{new Date(apl.submittedAt).toLocaleString(locale)}</dd></div>
                  <div className="sm:col-span-2"><dt className="font-semibold text-[#607086]">{isAr ? 'سبب التظلم' : 'Reason'}</dt><dd className="whitespace-pre-wrap break-words text-[#102033]">{apl.reason}</dd></div>
                  {apl.decisionNotes && <div className="sm:col-span-2"><dt className="font-semibold text-[#607086]">{isAr ? 'ملاحظات القرار' : 'Decision notes'}</dt><dd className="whitespace-pre-wrap break-words text-[#102033]">{apl.decisionNotes}</dd></div>}
                </dl>
                {['submitted', 'under_review'].includes(apl.status) && (
                  <div className="space-y-2 border-t border-[#DCE3EB] pt-3">
                    <label className="block text-xs font-semibold text-[#102033]" htmlFor={`appeal-notes-${apl.id}`}>
                      {isAr ? 'ملاحظات القرار' : 'Decision notes'}
                    </label>
                    <textarea
                      id={`appeal-notes-${apl.id}`}
                      value={decisionNotes[apl.id] ?? ''}
                      onChange={(event) => setDecisionNotes((current) => ({ ...current, [apl.id]: event.target.value }))}
                      rows={3}
                      className="w-full rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      {(['accepted', 'rejected', 'resolved'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          disabled={savingId !== null}
                          onClick={() => void review(apl, status)}
                          className="min-h-10 rounded-lg border border-[#DCE3EB] bg-[#082B50] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {savingId === apl.id ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (
                            status === 'accepted'
                              ? (isAr ? 'قبول' : 'Accept')
                              : status === 'rejected'
                                ? (isAr ? 'رفض' : 'Reject')
                                : (isAr ? 'إنهاء' : 'Resolve')
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalPage>
  );
};
