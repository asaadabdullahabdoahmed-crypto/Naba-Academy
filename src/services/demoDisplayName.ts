type DisplayUser = {
  id?: string;
  email?: string;
  nameAr?: string | null;
  nameEn?: string | null;
  primaryRole?: string | null;
};

const DEMO_EMAIL = 'asaadabdullahabdoahmed@gmail.com';

const names: Record<string, [string, string]> = {
  system_admin: ['مدير النظام', 'System Administrator'],
  college_dean: ['عميد الكلية', 'College Dean'],
  instructor: ['المدرس', 'Instructor'],
  student: ['أول طالب في النظام', 'First Student'],
};

export function getDemoDisplayName(
  user: DisplayUser | null | undefined,
  isAr: boolean,
  role?: string
): string {
  if (!user) return '';

  if (user.email?.toLowerCase() === DEMO_EMAIL) {
    const label = names[role || user.primaryRole || ''];
    if (label) return label[isAr ? 0 : 1];
  }

  return (
    (isAr
      ? user.nameAr || user.nameEn
      : user.nameEn || user.nameAr)
    || user.email
    || ''
  );
}
