const arabicRoles: Readonly<Record<string, string>> = {
  system_admin: 'مدير النظام',
  college_dean: 'عميد الكلية',
  department_head: 'رئيس القسم',
  instructor: 'مدرس',
  student: 'طالب',
};

const arabicScopes: Readonly<Record<string, string>> = {
  global: 'عام',
  college: 'الكلية',
  department: 'القسم',
  program: 'البرنامج الأكاديمي',
  course_offering: 'طرح المقرر',
};

export const roleLabel = (code: string, isAr: boolean): string => isAr ? arabicRoles[code] ?? code : code;
export const scopeLabel = (code: string, isAr: boolean): string => isAr ? arabicScopes[code] ?? code : code;

/** Deduplicate display roles without changing authorization assignments. */
export function uniqueDisplayRoles<T extends { code: string }>(roles: readonly T[]): T[] {
  const seen = new Set<string>();
  return roles.filter(role => {
    if (seen.has(role.code)) return false;
    seen.add(role.code);
    return true;
  });
}
