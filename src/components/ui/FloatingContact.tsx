import { motion, AnimatePresence } from 'framer-motion';
import { ChevronUp } from 'lucide-react';
import React, { useState } from 'react';
import { ContactMethod, trackContact } from '../../lib/metaPixel';

interface FloatingContactProps {
  className?: string;
}

export const FloatingContact: React.FC<FloatingContactProps> = ({ className }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const contactMethods: Array<{ name: string; icon: string; href: string; method: ContactMethod; delay: number }> = [
    {
      name: '+373 62 000 112',
      icon: '/social/mobile.png',
      href: 'tel:+37362000112',
      method: 'phone',
      delay: 0.1
    },
    {
      name: 'Telegram',
      icon: '/social/telegram.png',
      href: 'https://t.me/Level_Auto_Rental',
      method: 'telegram',
      delay: 0.2
    },
    {
      name: 'WhatsApp',
      icon: '/social/whatsapp.png',
      href: 'https://wa.me/37362000112',
      method: 'whatsapp',
      delay: 0.3
    }
  ];

  return (
    <div className={`fixed bottom-6 right-6 z-50 ${className}`}>
      {/* Contact Methods Container - Expandable */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-[70px] right-0 bg-white rounded-xl shadow-lg border border-gray-200 min-w-[200px]"
          >
            <div className="space-y-1">
              {contactMethods.map((method, index) => (
                <motion.a
                  key={method.name}
                  href={method.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackContact(method.method)}
                  initial={{ opacity: 1, x: 0 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 1, x: 0 }}
                  transition={{ 
                    delay: 0.1 + (index * 0.1),
                    duration: 0.2
                  }}
                  className="flex items-center space-x-3 p-2 hover:bg-gray-50 transition-colors duration-200 border-b border-gray-200 last:border-b-0 p-3 px-5"
                >
                  <div className="relative">
                    <img
                      src={method.icon}
                      alt={method.name}
                      className="w-8 h-8 object-contain"
                    />
                  </div>
                  <span className="text-sm font-medium text-gray-700">
                    {method.name}
                  </span>
                </motion.a>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Main Chat Icon - Fixed Position */}
      <div className="relative">
        <motion.button
          onClick={() => setIsExpanded(!isExpanded)}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="relative flex items-center justify-center w-14 h-14 rounded-full shadow-lg bg-theme-500 hover:bg-theme-600 transition-colors duration-200 z-10"
        >
        <div className="relative w-7 h-7">
          <motion.div
            key={isExpanded ? "arrow" : "chat"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            {isExpanded ? (
              <ChevronUp className="w-7 h-7 text-white font-bold" strokeWidth={3} />
            ) : (
              <img 
                src="/social/chat.png"
                alt="Chat"
                className="w-7 h-7 object-contain scale-x-[-1]"
              />
            )}
          </motion.div>
        </div>
        </motion.button>
      </div>
    </div>
  );
};
