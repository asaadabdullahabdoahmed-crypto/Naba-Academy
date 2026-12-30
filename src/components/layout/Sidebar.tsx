import {CompactPortalNavigation} from './CompactPortalNavigation';
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { PORTAL_CONFIGS, getVisiblePortalItems } from '../../config/portalNavigation';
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


  const visibleItems = getVisiblePortalItems(portalKey);

  const currentPath = location.pathname;

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-[#061E38]/60 backdrop-blur-xs z-[60] lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Aside Container - Deep Navy Institutional Sidebar */}
      <aside
        id="portal-navigation"
        className={`portal-sidebar fixed top-0 bottom-0 start-0 z-[70] lg:z-40 w-64 bg-[#09294D] text-white border-e border-[#061C35] flex flex-col transition-transform duration-200 ease-in-out lg:translate-x-0 shadow-lg ${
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
            <X size={18} />
          </button>
        </div>

        {/* Portal Role Badge Banner */}
        <div className="portal-sidebar__role px-4 py-2.5 bg-white/5 border-b border-white/10 flex flex-col items-start gap-1.5 text-xs shrink-0">
          <span className="font-semibold text-white/90 whitespace-normal break-words">{t(config.nameKey)}</span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E0F2FE]/15 text-[#E0F2FE] border border-[#E0F2FE]/30">
            {t(config.badgeKey)}
          </span>
        </div>

        <CompactPortalNavigation portalKey={portalKey} locale={locale} items={visibleItems}
          currentPath={currentPath} onNavigate={onCloseMobile} translate={t}
          settingsPath={settingsUnavailable?undefined:`/${locale}/${portalKey}/settings`} />
      </aside>
    </>
  );
};
