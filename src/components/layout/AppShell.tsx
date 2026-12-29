import React, { useState, useCallback, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Header } from './Header';
import { Footer } from './Footer';
import { MobileDrawer } from './MobileDrawer';
import { BackButton } from './BackButton';
import {
  AuthModal,
  GlobalSearchModal,
  NotificationsDrawer,
  ShareTripModal,
  ToastContainer,
} from './Overlays';
import { VoiceAssistantPanel } from '../voice/VoiceAssistantPanel';

const HIDE_BACK_BAR_PATHS = new Set([
  '/',
  '/globe',
  '/login',
  '/signup',
  '/forgot-password',
  '/verify-email',
]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const showBackBar = !HIDE_BACK_BAR_PATHS.has(pathname);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0b1f3a]">
      <Header onOpenMobile={() => setMobileOpen(true)} />
      {showBackBar && <BackButton variant="bar" />}
      <MobileDrawer open={mobileOpen} onClose={closeMobile} />
      <main className="flex-1">{children}</main>
      <Footer />
      <AuthModal />
      <GlobalSearchModal />
      <NotificationsDrawer />
      <ShareTripModal />
      <VoiceAssistantPanel />
      <ToastContainer />
    </div>
  );
}
