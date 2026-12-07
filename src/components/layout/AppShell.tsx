import React, { useState } from 'react';
import { Topbar } from './Topbar';
import { Sidebar } from './Sidebar';
import { RouteVerificationDrawer } from '../ui/RouteVerificationDrawer';
import { Locale } from '../../i18n/dictionaries';

interface AppShellProps {
  locale: Locale;
  portalKey: 'student' | 'instructor' | 'department' | 'admin' | 'alumni';
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  locale,
  portalKey,
  children,
}) => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isRouteVerifierOpen, setIsRouteVerifierOpen] = useState(false);

  return (
    <div className="app-shell min-h-screen bg-[#F1F5F9] text-[#1E293B] flex font-sans">
      {/* Role-Specific Full-Height Deep Navy Sidebar */}
      <Sidebar
        portalKey={portalKey}
        locale={locale}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Viewport */}
      <div className="app-shell__main flex-1 flex flex-col min-w-0 lg:ps-64 transition-all duration-200">
        <a
          href="#main-content"
          className="sr-only z-[60] rounded bg-white p-3 text-[#09294D] focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
        >
          {locale === 'ar' ? 'انتقل إلى المحتوى الرئيسي' : 'Skip to main content'}
        </a>
        {/* Global Portal Topbar */}
        <Topbar
          locale={locale}
          currentPortalKey={portalKey}
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          onOpenRouteVerifier={() => setIsRouteVerifierOpen(true)}
        />

        <main id="main-content" className="app-shell__content flex-1 min-w-0 p-4 md:p-6 lg:p-8">
          <div className="app-shell__container max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Hidden Dev Route Verification Drawer (Alt+R) */}
      <RouteVerificationDrawer
        isOpen={isRouteVerifierOpen}
        onClose={() => setIsRouteVerifierOpen(false)}
        locale={locale}
      />
    </div>
  );
};
