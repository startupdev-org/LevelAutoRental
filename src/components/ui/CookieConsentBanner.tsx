import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { Cookie, X } from 'lucide-react';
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
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-[60] bg-[#16171E] text-white border border-white/15 rounded-2xl shadow-2xl p-5"
        >
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-red-600/20 flex items-center justify-center flex-shrink-0">
                <Cookie className="w-4 h-4 text-red-400" />
              </div>
              <h2 className="text-sm font-semibold text-white">
                {t('cookieConsent.title')}
              </h2>
            </div>
            {isManuallyOpened && consent !== null && (
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close"
                className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs sm:text-sm text-gray-300 leading-relaxed mb-3">
            {t('cookieConsent.description')}{' '}
            <Link
              to="/terms"
              onClick={() => {
                if (consent !== null) handleClose();
              }}
              className="text-red-400 hover:text-red-300 underline underline-offset-2"
            >
              {t('cookieConsent.learnMore')}
            </Link>
          </p>

          {isManuallyOpened && consent !== null && (
            <p className="text-xs text-gray-400 mb-3">
              {consent === 'yes'
                ? t('cookieConsent.statusAccepted')
                : t('cookieConsent.statusRefused')}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleChoice(false)}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/25 transition-colors"
            >
              {t('cookieConsent.refuse')}
            </button>
            <button
              type="button"
              onClick={() => handleChoice(true)}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-700 text-white border border-red-500 transition-colors"
            >
              {t('cookieConsent.accept')}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
