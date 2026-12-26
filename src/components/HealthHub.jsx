import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Dashboard from './Dashboard';
import SmartDevices from './SmartDevices';
import AIInsights from './AIInsights';

const VIEWS = [
    { id: 'all', label: 'All Overview' },
    { id: 'dashboard', label: 'Vitals Dashboard' },
    { id: 'devices', label: 'Smart Devices' },
    { id: 'pulse', label: 'AI Health Pulse' },
];

export default function HealthHub({ darkMode, initialView = 'all' }) {
    const [view, setView] = useState(initialView);

    return (
        <div className={`min-h-screen ${darkMode ? 'bg-[#06090f]' : 'bg-slate-50'}`}>
            {/* Compact Top Control Bar */}
            <div className={`border-b ${darkMode ? 'bg-[#0a0f1e]/80 border-slate-800/80' : 'bg-white/80 border-slate-200/80'} backdrop-blur-md`}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-6">
                    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                        <div>
                            <span
                                className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold uppercase tracking-widest mb-3 ${
                                    darkMode
                                        ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                                        : 'bg-blue-50 text-blue-600 border border-blue-200'
                                }`}
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                                Unified Health Center
                            </span>
                            <h1
                                className={`text-3xl sm:text-4xl font-extrabold font-sora tracking-tight ${
                                    darkMode ? 'text-white' : 'text-slate-900'
                                }`}
                            >
                                Health Hub
                            </h1>
                            <p
                                className={`mt-2 text-sm sm:text-base max-w-2xl ${
                                    darkMode ? 'text-slate-400' : 'text-slate-600'
                                }`}
                            >
                                Vitals dashboard, connected smart devices, and AI health pulse in one place.
                            </p>
                        </div>

                        {/* Segmented View Pills */}
                        <div
                            className={`flex flex-wrap gap-1.5 p-1.5 rounded-2xl w-fit ${
                                darkMode
                                    ? 'bg-slate-900 border border-slate-800'
                                    : 'bg-slate-100 border border-slate-200'
                            }`}
                        >
                            {VIEWS.map((tab) => {
                                const active = view === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        onClick={() => setView(tab.id)}
                                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                                            active
                                                ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-md shadow-blue-500/20'
                                                : darkMode
                                                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>

            {/* Active View Content */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={view}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22 }}
                >
                    {view === 'all' && (
                        <>
                            <Dashboard darkMode={darkMode} />
                            <SmartDevices darkMode={darkMode} />
                            <AIInsights darkMode={darkMode} />
                        </>
                    )}
                    {view === 'dashboard' && <Dashboard darkMode={darkMode} />}
                    {view === 'devices' && <SmartDevices darkMode={darkMode} />}
                    {view === 'pulse' && <AIInsights darkMode={darkMode} />}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
