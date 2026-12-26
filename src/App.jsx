import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from './utils/router';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Stats from './components/Stats';
import DoctorDirectory from './components/DoctorDirectory';
import Appointment from './components/Appointment';
import Dashboard from './components/Dashboard';
import SmartDevices from './components/SmartDevices';
import Emergency, { FloatingAIButton } from './components/Emergency';
import AIInsights from './components/AIInsights';
import HospitalCommunity from './components/HospitalCommunity';
import Contact from './components/Contact';
import Footer from './components/Footer';
import SanjeevanAIChat from './components/SanjeevanAIChat';
import AuthModal from './components/AuthModal';
import Preloader from './components/Preloader';

export default function App() {
  const { pathname } = useRouter();
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('swasthya-dark-mode');
    if (saved !== null) return saved === 'true';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [chatOpen, setChatOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulate initial loading for premium feel
    const timer = setTimeout(() => {
      setLoading(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    localStorage.setItem('swasthya-dark-mode', darkMode);
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const renderPage = () => {
    switch (pathname) {
      case '/dashboard':
        return (
          <div className="pt-16">
            <Dashboard darkMode={darkMode} />
          </div>
        );
      case '/health-pulse':
        return (
          <div className="pt-16">
            <AIInsights darkMode={darkMode} />
          </div>
        );
      case '/devices':
        return (
          <div className="pt-16">
            <SmartDevices darkMode={darkMode} />
          </div>
        );
      case '/booking':
        return (
          <div className="pt-16">
            <DoctorDirectory darkMode={darkMode} />
            <Appointment darkMode={darkMode} />
          </div>
        );
      case '/community':
        return (
          <div className="pt-16">
            <HospitalCommunity darkMode={darkMode} />
          </div>
        );
      case '/contact':
        return (
          <div className="pt-16">
            <Contact darkMode={darkMode} />
          </div>
        );
      case '/':
      default:
        return (
          <>
            <Hero darkMode={darkMode} />
            <Stats darkMode={darkMode} />
            <Emergency darkMode={darkMode} />
          </>
        );
    }
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 ${darkMode ? 'bg-[#0a0f1e] text-slate-100' : 'bg-white text-slate-900'}`}>
      <AnimatePresence mode="wait">
        {loading ? (
          <Preloader key="loader" darkMode={darkMode} />
        ) : (
          <div key="content" className="min-h-screen flex flex-col">
            <Navbar
              darkMode={darkMode}
              setDarkMode={setDarkMode}
              chatOpen={chatOpen}
              setChatOpen={setChatOpen}
              setAuthOpen={setAuthOpen}
            />
            <main className="flex-1">
              <AnimatePresence mode="wait">
                <motion.div
                  key={pathname}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                >
                  {renderPage()}
                </motion.div>
              </AnimatePresence>
            </main>
            <Footer darkMode={darkMode} />
            <FloatingAIButton setChatOpen={setChatOpen} />
            <SanjeevanAIChat darkMode={darkMode} chatOpen={chatOpen} setChatOpen={setChatOpen} />
            <AuthModal darkMode={darkMode} isOpen={authOpen} onClose={() => setAuthOpen(false)} />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
