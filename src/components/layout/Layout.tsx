import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Footer } from './Footer';
import { Header } from './Header';
import Loader from './Loader';
import { FloatingContact } from '../ui/FloatingContact';
import { CookieConsentBanner } from '../ui/CookieConsentBanner';
import { LanguageCurrencyModal } from '../modals/LanguageCurrencyModal';
import { Toaster } from 'sonner';

interface LayoutProps {
  children: React.ReactNode;
  initialLoading?: boolean;
}

function hasCompletedLanguageCurrencySetup(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem('languageCurrencySetupCompleted') === 'true';
  } catch {
    return false;
  }
}

export const Layout: React.FC<LayoutProps> = ({ children, initialLoading = false }) => {
  const location = useLocation();
  const [isPageTransitioning, setIsPageTransitioning] = useState(false);
  const [showLoader, setShowLoader] = useState(false);
  const [showContent, setShowContent] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [setupDone, setSetupDone] = useState<boolean>(() => hasCompletedLanguageCurrencySetup());
  const [showLanguageCurrencyModal, setShowLanguageCurrencyModal] = useState(false);
  const [canShowCookieBanner, setCanShowCookieBanner] = useState(false);

  // Check if current route is an auth page, admin page, or dashboard page
  const isAuthPage = location.pathname.startsWith('/auth');
  const isAdminPage = location.pathname.startsWith('/admin');
  const isDashboardPage = location.pathname.startsWith('/dashboard');

  useEffect(() => {
    // Hide content immediately and show loader
    setShowContent(false);
    setShowLoader(true);
    setIsPageTransitioning(false); // Start with opacity 100

    // Show content again when loader starts fading (to prevent flash)
    const showContentTimer = setTimeout(() => {
      setShowContent(true);
    }, 200); // Show content after a brief delay to ensure loader is visible

    // Start fade out after holding for a smoother experience (matching initial loader)
    const fadeTimer = setTimeout(() => {
      setIsPageTransitioning(true); // Start fade out
    }, 1500);

    // Hide loader after fade completes
    const hideTimer = setTimeout(() => {
      setShowLoader(false);
    }, 1800); // 1500ms + 300ms fade duration

    return () => {
      clearTimeout(showContentTimer);
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!initialLoading && !showLoader && !initialLoadComplete) {
      setInitialLoadComplete(true);
    }
  }, [initialLoading, showLoader, initialLoadComplete]);

  useEffect(() => {
    if (!initialLoadComplete || isAdminPage || setupDone) return;
    const timer = setTimeout(() => {
      setShowLanguageCurrencyModal(true);
    }, 300);
    return () => clearTimeout(timer);
  }, [initialLoadComplete, isAdminPage, setupDone]);

  useEffect(() => {
    if (!initialLoadComplete || !setupDone || isAdminPage || canShowCookieBanner) return;
    const timer = setTimeout(() => {
      setCanShowCookieBanner(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, [initialLoadComplete, setupDone, isAdminPage, canShowCookieBanner]);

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
      
      {/* Show loader during page transitions - overlays on top with high z-index */}
      {showLoader && <Loader isTransitioning={isPageTransitioning} />}
      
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
        {showContent && (
          <main
            id="main-content"
            className="flex-1"
            tabIndex={-1}
          >
            {children}
          </main>
        )}
        {!isAuthPage && !isDashboardPage && <Footer />}
      </div>
      
      {/* Floating Contact Component - Hidden on admin and dashboard pages */}
      {!isAdminPage && !isDashboardPage && <FloatingContact />}

      {/* Language & Currency Selector Modal - Shown first on initial visit */}
      {!isAdminPage && (
        <LanguageCurrencyModal
          isOpen={showLanguageCurrencyModal}
          onClose={() => {
            setShowLanguageCurrencyModal(false);
            setSetupDone(true);
          }}
        />
      )}

      {/* Cookie Consent Banner - Hidden on admin pages; appears 5s after language/currency selection */}
      {!isAdminPage && <CookieConsentBanner readyToAutoShow={canShowCookieBanner} />}
    </>
  );
};