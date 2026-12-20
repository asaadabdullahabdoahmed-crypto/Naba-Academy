import React from 'react';
import { useLocation } from 'react-router-dom';
import { Download, FileText, BarChart2, BellRing, FileCheck2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import type { DepartmentReport } from '../../types';

interface DepartmentReportsPageProps {
  locale: Locale;
}

export const DepartmentReportsPage: React.FC<DepartmentReportsPageProps> = ({ locale }) => {
  const { isAr } = useTranslation();
  const location = useLocation();
  const path = location.pathname;

  const isGrades = path.includes('/department/grades');
  const isAttendance = path.includes('/department/attendance');
  const isNotifications = path.includes('/department/notifications');

  // Domain reports from backend (empty state when not connected)
  const reports: DepartmentReport[] = [];

  let pageTitle = isAr ? 'التقارير المؤسسية وإحصاءات الأداء' : 'Institutional Performance Reports';
  let pageSubtitle = isAr
    ? 'تقارير نسب الإنجاز، توزيع الدرجات، ومؤشرات الأداء السنوية للقسم'
    : 'Comprehensive grade distributions, faculty workloads, and annual departmental analytics';
  let breadcrumbLabel = isAr ? 'التقارير' : 'Reports';
  let EmptyIcon = FileText;
  let emptyTitle = isAr ? 'مصدر التقارير الأكاديمية غير متصل' : 'Academic reporting data is not connected';
  let emptyDesc = isAr
    ? 'لا توجد واجهة خلفية متصلة لتقارير القسم؛ لا تعني هذه الحالة عدم وجود تقارير أو نتائج محفوظة.'
    : 'No department reporting API is connected. This state does not indicate that reports or academic results are absent.';

  if (isGrades) {
    pageTitle = isAr ? 'اعتماد الدرجات والنتائج النهائية' : 'Final Grade Approvals & Results';
    pageSubtitle = isAr
      ? 'مراجعة واعتماد كشوف درجات مقررات القسم قبل إرسالها لعمادة القبول والتسجيل'
      : 'Review and certify course grade sheets prior to official transmission to the University Registrar';
    breadcrumbLabel = isAr ? 'اعتماد الدرجات' : 'Grade Approvals';
    EmptyIcon = FileCheck2;
    emptyTitle = isAr ? 'واجهة اعتماد كشوف الدرجات غير متصلة' : 'Grade-roster certification is not connected';
    emptyDesc = isAr
      ? 'لا توجد واجهة متصلة لاستعراض كشوف الدرجات واعتمادها؛ لا يمكن استنتاج حالة الدرجات من غياب البيانات.'
      : 'No connected API provides grade rosters for review and certification; their status cannot be inferred from missing data.';
  } else if (isAttendance) {
    pageTitle = isAr ? 'متابعة الحرمان والغياب الأكاديمي' : 'Attendance Tracking & Denial Sanctions';
    pageSubtitle = isAr
      ? 'تدقيق نسب الغياب وتأكيد قرارات الحرمان من دخول الاختبارات النهائية'
      : 'Audit attendance thresholds and confirm examination denial notices for excessive absences';
    breadcrumbLabel = isAr ? 'الحرمان والغياب' : 'Attendance & Denials';
    EmptyIcon = AlertTriangle;
    emptyTitle = isAr ? 'تقارير الغياب والحرمان غير متصلة' : 'Attendance and examination-denial reports are not connected';
    emptyDesc = isAr
      ? 'لا توجد واجهة متصلة لحساب نسب الغياب أو مراجعة قرارات الحرمان؛ لا تُعرض سجلات افتراضية.'
      : 'No connected API provides absence thresholds or denial records. No sample records are displayed.';
  } else if (isNotifications) {
    pageTitle = isAr ? 'التعاميم والقرارات الإدارية للقسم' : 'Department Circulars & Official Notices';
    pageSubtitle = isAr
      ? 'القرارات الصادرة من مجلس القسم والتعاميم الأكاديمية الواردة من عمادة الكلية'
      : 'Decisions issued by the Department Council and academic circulars from the College Deanship';
    breadcrumbLabel = isAr ? 'التعاميم والقرارات' : 'Notifications & Circulars';
    EmptyIcon = BellRing;
    emptyTitle = isAr ? 'واجهة تعاميم القسم غير متصلة' : 'Department circulars are not connected';
    emptyDesc = isAr
      ? 'لا توجد واجهة متصلة لاستعراض تعاميم القسم وقراراته؛ لا تعني هذه الحالة عدم وجود تعاميم.'
      : 'No connected API provides department circulars or decisions. This does not imply that none exist.';
  }

  return (
    <PortalPage
      title={pageTitle}
      subtitle={pageSubtitle}
      breadcrumbs={[
        { label: isAr ? 'بوابة رئيس القسم' : 'Department Portal', path: `/${locale}/department/dashboard` },
        { label: breadcrumbLabel },
      ]}
      locale={locale}
    >
      <div className="space-y-6">
        {reports.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#DCE3EB] p-10 md:p-14 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
              <EmptyIcon size={24} />
            </div>
            <h3 className="text-sm font-bold text-[#102033] mb-1">
              {emptyTitle}
            </h3>
            <p className="text-xs text-[#607086] max-w-md mx-auto leading-relaxed">
              {emptyDesc}
            </p>
            <div className="mt-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EFF3F8] text-[11px] text-[#607086] border border-[#DCE3EB]">
              <ShieldCheck size={13} className="text-[#D6A53A]" />
              <span>{isAr ? 'حوكمة أكاديمية موثقة' : 'Verified Academic Governance'}</span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {reports.map((r, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-[#DCE3EB] p-5 shadow-xs flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center">
                    <FileText size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#102033]">{r.title}</h4>
                    <p className="text-xs text-[#607086] mt-0.5">{r.date} • {r.size}</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#DCE3EB] text-[#607086] cursor-not-allowed rounded-lg text-xs font-bold transition-colors"
                >
                  <Download size={13} />
                  <span>PDF</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </PortalPage>
  );
};
