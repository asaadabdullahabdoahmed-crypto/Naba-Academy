import { selectAssignedCourse } from '../../services/courseWorkspace';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Users,
} from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import type { AcademicSection, AcademicSectionStudent } from '../../contracts/academicOperations';
import { listAllMySections, listAllStudentsInSection } from '../../services/academicOperationsClient';
import { getAcademicDataState, type AcademicDataState } from '../../components/academic/AcademicDataState';

interface InstructorStudentsPageProps {
  locale: Locale;
}

export const InstructorStudentsPage: React.FC<InstructorStudentsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [roster, setRoster] = useState<Array<{ student: AcademicSectionStudent; section: AcademicSection }>>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSection, setSelectedSection] = useState('ALL');
  const [state, setState] = useState<AcademicDataState>('loading');
  const [retry, setRetry] = useState(0);
  const text = (en: string, ar: string) => isAr ? ar : en;

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    listAllMySections(controller.signal)
      .then(async (mySections) => {
        const sectionRosters = await Promise.all(mySections.map(async (section) => ({
          section,
          students: await listAllStudentsInSection(section.id, controller.signal),
        })));
        if (controller.signal.aborted) return;
        setSections(mySections);
        setSelectedSection(current =>
          selectAssignedCourse(
            mySections,
            current === 'ALL' ? '' : current,
            false,
          ) || 'ALL',
        );
        setRoster(sectionRosters.flatMap(({ section, students }) => students.map((student) => ({ student, section }))));
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSections([]);
        setRoster([]);
        setState(getAcademicDataState(error));
      });
    return () => controller.abort();
  }, [retry]);

  const visibleRoster = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    return roster.filter(({ student, section }) => {
      if (selectedSection !== 'ALL' && section.id !== selectedSection) return false;
      return !query || [
        student.nameAr,
        student.nameEn,
        student.studentUserId,
        section.code,
        section.course.code,
        section.course.nameAr,
        section.course.nameEn,
      ].some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [roster, searchTerm, selectedSection]);

  return (
    <PortalPage
      title={isAr ? 'قوائم الطلاب والشُعب' : 'Master Students Directory'}
      subtitle={
        isAr
          ? 'استعراض سجلات جميع الطلاب المسجلين في الشُعب المكلفة، وسجلات الحضور'
          : 'Directory of all students enrolled across your assigned course sections'
      }
      breadcrumbs={[
        { label: isAr ? 'بوابة المحاضر' : 'Faculty Portal', path: `/${locale}/instructor/dashboard` },
        { label: isAr ? 'قوائم الطلاب' : 'Students' },
      ]}
      locale={locale}
      courseWorkspace={{
        sectionId: selectedSection === 'ALL' ? '' : selectedSection,
      }}
    >
      <div className="space-y-4">
        {/* Search & Course Filter */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[#607086]" />
            <input
              aria-label={isAr ? 'البحث عن الطلاب' : 'Search students'}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isAr ? 'بحث بالاسم، الرقم الجامعي، أو البريد...' : 'Search by name, student ID, or email...'}
              className="w-full bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg ps-9 pe-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
            />
          </div>

          <select
            aria-label={isAr ? 'تصفية الشُعب والمقررات' : 'Filter sections and courses'}
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="w-full sm:w-56 bg-[#EFF3F8] border border-[#DCE3EB] rounded-lg px-3 py-2 text-xs text-[#102033] focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-[#082B50]"
          >
            <option value="ALL">{isAr ? 'كافة الشُعب والمقررات' : 'All Sections & Courses'}</option>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>{section.course.code} · {section.code}</option>
            ))}
          </select>
        </div>

        {/* Master Student Table or Honest Empty State */}
        <div className="bg-white rounded-2xl border border-[#DCE3EB] shadow-xs overflow-hidden">
          {state === 'loading' ? (
            <p role="status" className="p-6 text-sm text-[#607086]">{text('Loading assigned section rosters…', 'جارٍ تحميل قوائم الشعب المسندة…')}</p>
          ) : state !== 'ready' ? (
            <div role="alert" className="p-6 text-sm text-red-800">
              <p>{text('Student rosters could not be loaded. No conclusion can be drawn from this error.', 'تعذر تحميل قوائم الطلاب، ولا يمكن استنتاج حالة التسجيل من هذا الخطأ.')}</p>
              <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-2 font-bold underline">{text('Retry', 'إعادة المحاولة')}</button>
            </div>
          ) : visibleRoster.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-start text-xs">
                <thead className="bg-[#EFF3F8] border-b border-[#DCE3EB] text-[#607086] font-semibold text-[11px]">
                  <tr>
                    <th className="py-3 px-4 text-start">{isAr ? 'معرّف حساب الطالب' : 'Student Account ID'}</th>
                    <th className="py-3 px-4 text-start">{isAr ? 'اسم الطالب' : 'Student Name'}</th>
                    <th className="py-3 px-4 text-start">{isAr ? 'المقرر والشعبة' : 'Course & Section'}</th>
                    <th className="py-3 px-4 text-start">{isAr ? 'تاريخ التسجيل' : 'Enrolled At'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3EB]">
                  {visibleRoster.map(({ student, section }) => (
                    <tr key={student.enrollmentId}>
                      <td className="break-all px-4 py-3 font-mono text-[#607086]">{student.studentUserId}</td>
                      <td className="px-4 py-3 font-semibold text-[#102033]">{isAr ? student.nameAr : student.nameEn}</td>
                      <td className="px-4 py-3 text-[#102033]">{section.course.code} · {section.code} · {isAr ? section.course.nameAr : section.course.nameEn}</td>
                      <td className="px-4 py-3 text-[#607086]">{new Date(student.enrolledAt).toLocaleDateString(isAr ? 'ar' : 'en')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-16 px-4 text-center max-w-md mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-3 border border-[#DCE3EB]">
                <Users size={24} />
              </div>
              <h4 className="text-sm font-bold text-[#102033] mb-1">
                {isAr ? 'لم تُرجع الخدمة طلاباً للشعب المسندة والتصفية الحالية' : 'No students were returned for your assigned sections and current filters.'}
              </h4>
              <p className="text-xs text-[#607086] leading-relaxed mb-4">
                {isAr
                  ? 'تُعرض أسماء الطلاب ومعرّفات الحساب وتواريخ التسجيل الواردة من القوائم الأكاديمية.'
                  : 'Names, account IDs, and enrollment dates are shown from the academic section rosters.'}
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
      </div>
    </PortalPage>
  );
};
