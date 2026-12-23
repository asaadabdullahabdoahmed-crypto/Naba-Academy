import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import * as Icons from 'lucide-react';
import { PORTAL_CONFIGS, NavItem } from '../../config/portalNavigation';
import { useTranslation } from '../../i18n/useTranslation';
import { NabaLogo } from '../common/NabaLogo';

interface SidebarProps {
  portalKey: string;
  locale: 'ar' | 'en';
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  portalKey,
  locale,
  isOpenMobile,
  onCloseMobile,
}) => {
  const location = useLocation();
  const { t, d, isAr } = useTranslation();
  const config = PORTAL_CONFIGS[portalKey] || PORTAL_CONFIGS.student;
  const settingsUnavailable = portalKey === 'instructor' || portalKey === 'admin';


  const visibleItems = config.items.filter(item =>
    item.availability !== 'pending' &&
    (portalKey !== 'admin' ||
      ['adm-dash', 'adm-dept'].includes(item.id))
  );

  const currentPath = location.pathname;

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-[#061E38]/60 backdrop-blur-xs z-40 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Aside Container - Deep Navy Institutional Sidebar */}
      <aside
        id="portal-navigation"
        className={`portal-sidebar fixed top-0 bottom-0 start-0 z-40 w-64 bg-[#09294D] text-white border-e border-[#061C35] flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 shadow-lg ${
          isOpenMobile
            ? 'translate-x-0'
            : isAr
            ? 'translate-x-full lg:translate-x-0'
            : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="portal-sidebar__brand p-4 border-b border-white/10 bg-[#061E38] flex items-center justify-between">
          <Link to={`/${locale}`} className="flex items-center gap-2 group">
            <NabaLogo size="sm" variant="light" showSubtitle={true} />
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors lg:hidden shrink-0"
            aria-label={d.common.closeMenu}
          >
            <Icons.X size={18} />
          </button>
        </div>

        {/* Portal Role Badge Banner */}
        <div className="portal-sidebar__role px-4 py-2.5 bg-white/5 border-b border-white/10 flex flex-col items-start gap-1.5 text-xs shrink-0">
          <span className="font-semibold text-white/90 whitespace-normal break-words">{t(config.nameKey)}</span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E0F2FE]/15 text-[#E0F2FE] border border-[#E0F2FE]/30">
            {t(config.badgeKey)}
          </span>
        </div>

        {/* Navigation List */}
        <nav aria-label={isAr ? 'التنقل الرئيسي' : 'Primary navigation'} className="portal-sidebar__nav flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-1 scrollbar-thin">
          {visibleItems.map((item: NavItem) => {
            const translated = t(item.titleKey);
            const label = portalKey === 'admin' && item.id === 'adm-dept'
              ? (isAr ? 'إدارة الكليات' : 'Manage colleges')
              : translated === item.titleKey ? (isAr ? item.titleAr : item.titleEn) : translated;
            const targetUrl = `/${locale}${item.path}`;
            const isActive =
              currentPath === targetUrl ||
              (item.path !== config.basePath && currentPath.startsWith(targetUrl + '/'));

            const IconComponent =
              (Icons as unknown as Record<string, React.ComponentType<{ size?: number; className?: string }>>)[
                item.icon
              ] || Icons.Circle;

            return (
              <Link
                key={item.id}
                to={targetUrl}
                onClick={onCloseMobile}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  isActive
                    ? 'bg-[#0284C7] text-white shadow-xs font-bold border-s-4 border-[#E0F2FE]'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <IconComponent
                    size={17}
                    className={`shrink-0 transition-colors ${
                      isActive ? 'text-white' : 'text-white/70 group-hover:text-white'
                    }`}
                  />
                  <span className="min-w-0 whitespace-normal break-words leading-5">{label}</span>
                </div>

                {(item.badge || item.availability === 'pending') && (
                  <span
                    className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                      isActive
                        ? 'bg-white/20 text-[#E0F2FE]'
                        : item.availability === 'pending'
                          ? 'bg-amber-100/15 text-amber-100'
                          : 'bg-white/10 text-white/90'
                    }`}
                  >
                    {item.availability === 'pending' ? t('common.unavailable') : item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Helper / Settings Area */}
        {!settingsUnavailable && (
        <div className="portal-sidebar__footer shrink-0 p-3 border-t border-white/10 bg-[#061E38]/70">
          <Link
            to={`/${locale}/${portalKey}/settings`}
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-white/80 hover:bg-white/10 hover:text-white transition-colors"
          >
            <Icons.Settings size={16} className="text-[#7DD3FC]" />
            <span>{isAr ? 'الإعدادات' : 'Settings'}</span>
            {settingsUnavailable && (
              <span className="ms-auto rounded-md bg-amber-100/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-100">
                {t('common.unavailable')}
              </span>
            )}
          </Link>
        </div>
        )}
      </aside>
    </>
  );
};
