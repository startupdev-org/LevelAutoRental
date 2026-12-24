import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Footer } from './Footer';
import { Header } from './Header';
import { FloatingContact } from '../ui/FloatingContact';
import { CookieConsentBanner } from '../ui/CookieConsentBanner';
import { RouteLoader } from './RouteLoader';
import { Toaster } from 'sonner';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const location = useLocation();
  const [canShowCookieBanner, setCanShowCookieBanner] = useState(false);

  // Check if current route is an auth page, admin page, or dashboard page
  const isAuthPage = location.pathname.startsWith('/auth');
  const isAdminPage = location.pathname.startsWith('/admin');
  const isDashboardPage = location.pathname.startsWith('/dashboard');

  useEffect(() => {
    if (isAdminPage || canShowCookieBanner) return;
    const timer = setTimeout(() => {
      setCanShowCookieBanner(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, [isAdminPage, canShowCookieBanner]);

  return (
    <>
      {/* Toast Notifications - Hidden on admin pages (admin has its own NotificationToaster) */}
      {!isAdminPage && (
      <Toaster 
        position="bottom-right"
        toastOptions={{
          duration: 6000,
          classNames: {
            toast: 'bg-white border border-gray-200 text-gray-900 shadow-lg rounded-xl',
            success: 'bg-white border border-green-200 text-gray-900',
            title: 'text-green-800 font-semibold',
            description: 'text-green-700',
          },
        }}
      />
      )}
      
      {/* Logo overlay for 0.5s on every page change */}
      <RouteLoader />

      {/* Skip to content link for accessibility */}
      <a
        href="#main-content"
        className="absolute left-[-9999px] w-1 h-1 focus:left-4 focus:top-4 focus:z-[100] focus:w-auto focus:h-auto focus:px-4 focus:py-2 focus:bg-theme-500 focus:text-white focus:rounded-lg focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-theme-500 focus:ring-offset-2"
      >
        Skip to content
      </a>
      
      {/* Content is conditionally rendered based on showContent state */}
      <div className="min-h-screen flex flex-col bg-gray-50">
        <Header />
        <main
          id="main-content"
          className="flex-1"
          tabIndex={-1}
        >
          {children}
        </main>
        {!isAuthPage && !isDashboardPage && <Footer />}
      </div>
      
      {/* Floating Contact Component - Hidden on admin and dashboard pages */}
      {!isAdminPage && !isDashboardPage && <FloatingContact />}

      {/* Cookie Consent Banner - Hidden on admin pages; appears 5s after the site opens */}
      {!isAdminPage && <CookieConsentBanner readyToAutoShow={canShowCookieBanner} />}
    </>
  );
};