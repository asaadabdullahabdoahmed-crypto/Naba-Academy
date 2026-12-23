import { getDemoDisplayName } from '../../services/demoDisplayName';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  Globe,
  Bell,
  ChevronDown,
  GraduationCap,
  Users,
  Shield,
  Briefcase,
  Layers,
  BookOpen,
  User,
  LogOut,
} from 'lucide-react';
import { Locale } from '../../i18n/dictionaries';
import { useTranslation } from '../../i18n/useTranslation';
import { NabaLogo } from '../common/NabaLogo';

import { useAuth } from '../../context/AuthContext';
import { canAccessPortal } from '../../security/portal-access';
import { ApiError } from '../../services/apiClient';
import { getNotifications, markNotificationRead } from '../../services/remainingAcademicClient';

interface TopbarProps {
  locale: Locale;
  isMobileSidebarOpen: boolean;
  onToggleMobileSidebar?: () => void;
  onOpenRouteVerifier: () => void;
  currentPortalKey?: string;
}

export const Topbar: React.FC<TopbarProps> = ({
  locale,
  isMobileSidebarOpen,
  onToggleMobileSidebar,
  currentPortalKey = 'student',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, d, isAr } = useTranslation();
  const { user, logout } = useAuth();
  const [isPortalDropdownOpen, setIsPortalDropdownOpen] = useState(false);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    status: string;
    readAt: string | null;
  }>>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setNotificationsError(null);
      return;
    }
    let active = true;
    setNotificationsLoading(true);
    setNotificationsError(null);
    void getNotifications()
      .then((items) => {
        if (active) setNotifications(items);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 503) {
          setNotificationsError(isAr
            ? 'خدمة الإشعارات الأكاديمية غير مفعّلة في هذه البيئة.'
            : 'Academic notifications are disabled in this environment.');
        } else if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          setNotificationsError(isAr
            ? 'لا يمكن الوصول إلى الإشعارات بهذه الجلسة.'
            : 'Notifications are not available for this session.');
        } else {
          setNotificationsError(isAr
            ? 'تعذر تحميل الإشعارات.'
            : 'Unable to load notifications.');
        }
      })
      .finally(() => {
        if (active) setNotificationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAr, user]);

  const markRead = async (notificationId: string) => {
    try {
      await markNotificationRead(notificationId);
      setNotifications((current) => current.map((item) => item.id === notificationId
        ? { ...item, readAt: new Date().toISOString() }
        : item));
    } catch (error) {
      setNotificationsError(error instanceof Error
        ? error.message
        : (isAr ? 'تعذر تحديث حالة الإشعار.' : 'Unable to update notification status.'));
    }
  };

  const handleLogout = async () => {
    setIsUserDropdownOpen(false);
    try {
      await logout();
    } catch {
      // Continue navigation even if network error
    }
    navigate(`/${locale}/auth/login`, { replace: true });
  };

  const handleLanguageSwitch = () => {
    const nextLocale: Locale = isAr ? 'en' : 'ar';
    const pathParts = location.pathname.split('/');
    if (pathParts[1] === 'ar' || pathParts[1] === 'en') {
      pathParts[1] = nextLocale;
      navigate(pathParts.join('/'));
    } else {
      navigate(`/${nextLocale}`);
    }
  };

  const portalsList = [
    { key: 'public', titleKey: 'portals.public', path: `/${locale}`, icon: BookOpen },
    { key: 'student', titleKey: 'portals.student', path: `/${locale}/student/dashboard`, icon: GraduationCap },
    { key: 'instructor', titleKey: 'portals.instructor', path: `/${locale}/instructor/dashboard`, icon: Users },
    { key: 'department', titleKey: 'portals.department', path: `/${locale}/department/dashboard`, icon: Layers },
    { key: 'admin', titleKey: 'portals.admin', path: `/${locale}/admin/dashboard`, icon: Shield },
    { key: 'alumni', titleKey: 'portals.alumni', path: `/${locale}/alumni/dashboard`, icon: Briefcase },
  ] as const;

  const currentPortalObj = portalsList.find((p) => p.key === currentPortalKey) || portalsList[1];

  return (
    <header className="portal-topbar sticky top-0 z-50 h-16 bg-white border-b border-[#CBD5E1] shadow-xs">
      <div className="portal-topbar__inner h-full px-4 md:px-6 flex items-center justify-between gap-4">
        {/* Left Side: Brand Logo & Mobile Toggle */}
        <div className="portal-topbar__brand flex items-center gap-3 md:gap-4">
          {onToggleMobileSidebar && (
            <button
              type="button"
              onClick={onToggleMobileSidebar}
              className="min-h-11 min-w-11 rounded-lg text-[#1E293B] hover:bg-[#F1F5F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] lg:hidden"
              aria-label={isAr ? 'فتح أو إغلاق التنقل' : 'Open or close navigation'}
              aria-controls="portal-navigation"
              aria-expanded={isMobileSidebarOpen}
            >
              <Menu size={20} />
            </button>
          )}

          {/* Logo Brand Link */}
          <Link
            to={`/${locale}`}
            className="flex items-center gap-2 group focus:outline-hidden"
            aria-label={isAr ? 'الصفحة الرئيسية لأكاديمية نبا' : 'NABA Academy home'}
          >
            <NabaLogo size="sm" variant="dark" showText={false} showSubtitle={false} />
          </Link>
        </div>

        {/* Center / Portal Switcher */}
        <div className="hidden lg:flex items-center gap-2.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsPortalDropdownOpen(!isPortalDropdownOpen)}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#E0F2FE] hover:bg-sky-100 border border-[#CBD5E1] text-[#09294D] rounded-lg text-xs font-semibold transition-colors"
            >
              <currentPortalObj.icon size={15} className="text-[#09294D]" />
              <span>{t(currentPortalObj.titleKey)}</span>
              <ChevronDown size={14} className="text-[#64748B]" />
            </button>

            {isPortalDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setIsPortalDropdownOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute top-full mt-1.5 start-0 z-30 w-56 bg-white rounded-xl border border-[#CBD5E1] shadow-lg py-1.5 animate-in fade-in slide-in-from-top-1">
                  <div className="px-3 py-1.5 text-[11px] font-bold text-[#64748B] border-b border-[#CBD5E1] uppercase">
                    {d.common.selectPortal}
                  </div>
                  {portalsList
                    .filter((portal) => portal.key === 'public' || canAccessPortal(user?.roles ?? [], portal.key))
                    .map((portal) => (
                    <Link
                      key={portal.key}
                      to={portal.path}
                      onClick={() => setIsPortalDropdownOpen(false)}
                      className={`flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors ${
                        currentPortalKey === portal.key
                          ? 'bg-[#E0F2FE] text-[#09294D] font-bold'
                          : 'text-[#1E293B] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <portal.icon size={15} className="text-[#09294D]" />
                      <span>{t(portal.titleKey)}</span>
                    </Link>
                    ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="portal-topbar__controls flex items-center gap-2 md:gap-3">
          {/* Language Switch */}
          <button
            type="button"
            onClick={handleLanguageSwitch}
            aria-label={d.common.switchLanguage}
            className="flex min-h-10 items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#1E293B] hover:bg-[#F1F5F9] border border-[#CBD5E1] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
          >
            <Globe size={14} className="text-[#09294D]" />
            <span className="hidden sm:inline">{isAr ? 'English' : 'العربية'}</span>
          </button>

          {/* Notifications Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className="relative min-h-10 min-w-10 rounded-lg text-[#64748B] hover:text-[#1E293B] hover:bg-[#F1F5F9] border border-[#CBD5E1] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
              aria-expanded={isNotifOpen}
              aria-controls="notification-panel"
              aria-label={d.common.notifications}
            >
              <Bell size={16} />
            </button>

            {isNotifOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setIsNotifOpen(false)} aria-hidden="true" />
                <div id="notification-panel" role="region" aria-label={d.common.notifications} className="absolute top-full mt-1.5 end-0 z-30 w-[min(20rem,calc(100vw-2rem))] bg-white rounded-xl border border-[#CBD5E1] shadow-xl p-3">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#CBD5E1]">
                    <span className="text-xs font-bold text-[#1E293B]">{d.common.notifications}</span>
                  </div>
                  {notificationsLoading ? (
                    <div className="p-4 text-center text-xs leading-6 text-[#64748B]" role="status">
                      {isAr ? 'جارٍ تحميل الإشعارات…' : 'Loading notifications…'}
                    </div>
                  ) : notificationsError ? (
                    <div className="p-4 text-center text-xs leading-6 text-[#64748B]" role="status">
                      {notificationsError}
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="p-4 text-center text-xs leading-6 text-[#64748B]" role="status">
                      {isAr ? 'لا توجد إشعارات جديدة.' : 'No notifications.'}
                    </div>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto" role="list">
                      {notifications.map((notification) => (
                        <div key={notification.id} role="listitem" className="rounded-lg border border-[#E2E8F0] p-3">
                          <p className="text-xs font-bold text-[#1E293B]">{notification.title}</p>
                          <p className="mt-1 text-[11px] leading-5 text-[#64748B]">{notification.body}</p>
                          {!notification.readAt ? (
                            <button
                              type="button"
                              onClick={() => void markRead(notification.id)}
                              className="mt-2 min-h-8 rounded-md border border-[#CBD5E1] px-2 text-[11px] font-semibold text-[#09294D]"
                            >
                              {isAr ? 'تعيين كمقروء' : 'Mark as read'}
                            </button>
                          ) : (
                            <p className="mt-2 text-[10px] text-[#64748B]">
                              {isAr ? 'تمت القراءة' : 'Read'}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* User Profile Avatar & Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
              className="w-10 h-10 rounded-full bg-[#09294D] text-white flex items-center justify-center border border-[#061C35] hover:ring-2 hover:ring-[#0284C7]/30 transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
              aria-label={isAr ? 'قائمة الملف الشخصي' : 'Profile menu'}
              aria-expanded={isUserDropdownOpen}
              aria-controls="profile-panel"
            >
              <User size={16} />
            </button>

            {isUserDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setIsUserDropdownOpen(false)}
                  aria-hidden="true"
                />
                <div id="profile-panel" role="region" aria-label={isAr ? 'الملف الشخصي' : 'Profile'} className="absolute top-full mt-1.5 end-0 z-30 w-56 bg-white rounded-xl border border-[#CBD5E1] shadow-xl py-2">
                  <div className="px-4 py-2 border-b border-[#CBD5E1]">
                    <p className="text-xs font-bold text-[#1E293B] truncate">
                      {user
                        ? getDemoDisplayName(user, isAr)
                        : t(currentPortalObj.titleKey)}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                      {user ? user.email : (isAr ? 'جلسة مستخدم نشطة' : 'Active user session')}
                    </p>
                  </div>

                  <div className="lg:hidden border-b border-[#CBD5E1] py-1">
                    <p className="px-4 py-2 text-xs font-bold text-[#64748B]">{d.common.selectPortal}</p>
                    {portalsList.filter(portal => portal.key !== 'public' && canAccessPortal(user?.roles ?? [], portal.key)).map(portal => (
                      <Link key={portal.key} to={portal.path} onClick={() => setIsUserDropdownOpen(false)}
                        aria-current={currentPortalKey === portal.key ? 'page' : undefined}
                        className={`flex min-h-11 items-center gap-2 px-4 text-sm ${currentPortalKey === portal.key ? 'bg-sky-50 font-bold text-[#09294D]' : 'hover:bg-slate-50'}`}>
                        <portal.icon size={17} aria-hidden="true"/>
                        <span>{t(portal.titleKey)}</span>
                      </Link>
                    ))}
                  </div>
                  <div className="py-1">
                    <Link
                      to={`/${locale}/${currentPortalKey}/profile`}
                      onClick={() => setIsUserDropdownOpen(false)}
                      className="block px-4 py-2 text-xs font-semibold text-[#09294D] hover:bg-[#F1F5F9]"
                    >
                      {isAr ? 'الملف الشخصي' : 'Profile'}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-red-50 transition-colors"
                    >
                      <LogOut size={14} />
                      <span>{d.common.logout}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
