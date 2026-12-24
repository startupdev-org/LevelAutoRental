import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import {
  AdsConsentState,
  getAdsConsent,
  setAdsConsent,
  subscribeConsent,
  subscribeOpenCookiePreferences,
} from '../../lib/metaPixel';

interface CookieConsentBannerProps {
  readyToAutoShow?: boolean;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  readyToAutoShow = true,
}) => {
  const { t } = useTranslation();
  const [consent, setConsent] = useState<AdsConsentState>(() => getAdsConsent());
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isManuallyOpened, setIsManuallyOpened] = useState<boolean>(false);

  useEffect(() => {
    if (readyToAutoShow && getAdsConsent() === null) {
      setIsOpen(true);
    }
  }, [readyToAutoShow]);

  useEffect(() => {
    const unsubscribeConsent = subscribeConsent((nextState) => {
      setConsent(nextState);
    });
    const unsubscribeOpen = subscribeOpenCookiePreferences(() => {
      setIsManuallyOpened(true);
      setIsOpen(true);
    });

    return () => {
      unsubscribeConsent();
      unsubscribeOpen();
    };
  }, []);

  const handleChoice = (accepted: boolean) => {
    setAdsConsent(accepted);
    setIsOpen(false);
    setIsManuallyOpened(false);
  };

  const handleClose = () => {
    setIsOpen(false);
    setIsManuallyOpened(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-live="polite"
          aria-label={t('cookieConsent.title')}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed inset-x-0 bottom-0 z-[60] bg-white border-t border-gray-200 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
            <div className="flex-1 min-w-0 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900 leading-tight mb-1">
                  {t('cookieConsent.title')}
                </p>
                <p className="text-sm text-gray-500 leading-normal">
                  {t('cookieConsent.description')}{' '}
                  <Link
                    to="/terms"
                    onClick={() => {
                      if (consent !== null) handleClose();
                    }}
                    className="text-gray-900 underline underline-offset-2 hover:text-theme-500"
                  >
                    {t('cookieConsent.learnMore')}
                  </Link>
                </p>
              </div>
              {isManuallyOpened && (
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close"
                  className="md:hidden p-1 text-gray-400 hover:text-gray-900"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => handleChoice(true)}
                className="flex-1 md:flex-none px-4 py-2 rounded-md text-sm font-medium text-white bg-theme-500 border border-theme-500 hover:bg-theme-600 hover:border-theme-600"
              >
                {t('cookieConsent.ok')}
              </button>
              {isManuallyOpened && (
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close"
                  className="hidden md:inline-flex p-2 text-gray-400 hover:text-gray-900"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
