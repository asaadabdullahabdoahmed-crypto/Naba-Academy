import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ArrowRight,
  ArrowLeft,
  Calendar,
} from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { createAssignment, publishAssignment } from '../../services/academicWorkflowClient';

interface InstructorAssignmentsPageProps {
  locale: Locale;
}

export const InstructorAssignmentsPage: React.FC<InstructorAssignmentsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('ALL');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentId, setAssignmentId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [saving, setSaving] = useState(false);

  // Honest data-driven container: empty until real backend data is connected
  const assignments: any[] = [];

  return (
    <PortalPage
      title={isAr ? 'إدارة الواجبات والتكليفات الدراسية' : 'Coursework & Assignments Management'}
      subtitle={
        isAr
          ? 'إنشاء التكليفات الأكاديمية، تحديد مواعيد التسليم، وإدارة تسليمات الطلاب'
          : 'Create coursework items, set submission deadlines, and evaluate student submissions'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'التكليفات والواجبات' : 'Assignments' },
      ]}
      locale={locale}
      actions={
        <div className="flex items-center gap-2">
          <Link
            to={`/${locale}/instructor/grading`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] rounded-lg text-xs font-bold transition-colors shadow-xs"
          >
            <span>{isAr ? 'مركز رصد الدرجات' : 'Grade Center'}</span>
          </Link>
          <button
            type="button"
            disabled={saving || selectedCourse === 'ALL' || !assignmentTitle.trim() || !dueAt}
            onClick={async()=>{setSaving(true);try{const result=await createAssignment({sectionId:selectedCourse,titleAr:assignmentTitle,titleEn:assignmentTitle,briefAr:assignmentTitle,briefEn:assignmentTitle,dueAt:new Date(dueAt).toISOString(),maxPoints:100,allowLate:false});setAssignmentId(result.id);toast.success(isAr?'تم إنشاء التكليف.':'Assignment created.')}catch(error){toast.error(error instanceof Error?error.message:'Unable to create assignment')}finally{setSaving(false)}}}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#082B50] text-white rounded-lg text-xs font-semibold border border-[#DCE3EB] disabled:opacity-50"
          >
            <Plus size={14} className="text-[#D6A53A]/60" />
            <span>{saving ? (isAr?'جاري الحفظ…':'Saving…') : (isAr?'إنشاء واجب جديد':'New Assignment')}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Search & Filter */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[#607086]" />
            <input
              aria-label={isAr ? 'البحث في التكليفات' : 'Search assignments'}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isAr ? 'بحث بعنوان الواجب أو المقرر...' : 'Search by assignment title or course...'}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg ps-9 pe-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </div>

          <input
             aria-label={isAr ? 'معرّف الشعبة' : 'Section UUID'}
            value={selectedCourse === 'ALL' ? '' : selectedCourse}
            onChange={(event) => setSelectedCourse(event.target.value.trim() || 'ALL')}
            placeholder={isAr ? 'معرّف الشعبة UUID' : 'Section UUID'}
            className="w-full sm:w-56 bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
          />
        </div>
        <div className="grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:grid-cols-3">
          <input aria-label={isAr?'عنوان التكليف':'Assignment title'} value={assignmentTitle} onChange={(event)=>setAssignmentTitle(event.target.value)} placeholder={isAr?'عنوان التكليف':'Assignment title'} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"/>
          <input aria-label={isAr?'موعد تسليم التكليف':'Assignment due date'} type="datetime-local" value={dueAt} onChange={(event)=>setDueAt(event.target.value)} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"/>
          {assignmentId && <button type="button" onClick={async()=>{try{await publishAssignment(assignmentId);toast.success(isAr?'تم نشر التكليف.':'Assignment published.')}catch(error){toast.error(error instanceof Error?error.message:'Unable to publish assignment')}}} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs font-bold text-[#082B50]">{isAr?'نشر التكليف':'Publish assignment'}</button>}
        </div>

        {/* Content Container or Honest Empty State */}
        {assignments.length > 0 ? (
          <div className="space-y-3">
            {/* Populated when real assignments exist */}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-12 text-center shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
              <FileText size={28} />
            </div>
            <h3 className="text-base font-bold text-[#102033] mb-1">
              {isAr ? 'لا توجد تكليفات أو واجبات منشورة حالياً' : 'No assignments published currently.'}
            </h3>
            <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed mb-6">
              {isAr
                ? 'ستظهر هنا كافة الواجبات والأنشطة الأكاديمية للشُعب المكلفة فور إضافتها للتقويم الفصلي.'
                : 'Assignments and coursework published for your sections will appear here.'}
            </p>
            <Link
              to={`/${locale}/instructor/dashboard`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] rounded-lg text-xs font-bold transition-colors"
            >
              <span>{isAr ? 'العودة للوحة التحكم' : 'Return to Dashboard'}</span>
            </Link>
          </div>
        )}
      </div>
    </PortalPage>
  );
};
