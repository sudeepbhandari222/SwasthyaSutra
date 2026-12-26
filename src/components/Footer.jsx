import { Link } from '../utils/router';

const links = {
    Platform: [
        { label: 'Health Hub', to: '/dashboard' },
        { label: 'Health Pulse', to: '/health-pulse' },
        { label: 'Smart Devices', to: '/devices' },
        { label: 'Appointments', to: '/booking' },
    ],
    Services: [
        { label: 'Hospital Community', to: '/community' },
        { label: 'AI Diagnostics', to: '/health-pulse' },
        { label: 'Doctor Directory', to: '/booking' },
        { label: 'Emergency Care', to: '/' },
    ],
    Company: [
        { label: 'Home', to: '/' },
        { label: 'Community Hub', to: '/community' },
        { label: 'Contact', to: '/contact' },
        { label: 'Support', to: '/contact' },
    ],
    Legal: [
        { label: 'Privacy Policy', to: null },
        { label: 'Terms of Use', to: null },
        { label: 'HIPAA Compliance', to: null },
        { label: 'Cookie Policy', to: null },
    ],
};

export default function Footer({ darkMode }) {
    return (
        <footer className={`py-16 border-t ${darkMode ? 'bg-[#030711] border-slate-800' : 'bg-slate-900 border-slate-800'}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-10 mb-12">
                    {/* Brand */}
                    <div className="lg:col-span-1">
                        <div className="flex items-center gap-2 mb-4">
                            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center">
                                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth="2.5">
                                    <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </div>
                            <span className="font-sora font-bold text-lg text-white">SwasthyaSutra</span>
                        </div>
                        <p className="text-slate-400 text-sm leading-relaxed mb-5">
                            AI-powered Smart Healthcare Platform for modern, connected health management.
                        </p>
                        <div className="flex gap-3">
                            {['twitter', 'linkedin', 'instagram', 'github'].map((s) => (
                                <a key={s} href="#" className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-blue-500/20 border border-slate-700 hover:border-blue-500/40 flex items-center justify-center transition-all duration-200">
                                    <span className="text-slate-400 text-xs capitalize">{s[0].toUpperCase()}</span>
                                </a>
                            ))}
                        </div>
                    </div>

                    {/* Links */}
                    {Object.entries(links).map(([group, items]) => (
                        <div key={group}>
                            <h4 className="text-white font-semibold text-sm mb-4">{group}</h4>
                            <ul className="space-y-2.5">
                                {items.map((item) => (
                                    <li key={item.label}>
                                        {item.to ? (
                                            <Link to={item.to} className="text-slate-400 hover:text-white text-sm transition-colors duration-150">
                                                {item.label}
                                            </Link>
                                        ) : (
                                            <a href="#" className="text-slate-400 hover:text-white text-sm transition-colors duration-150">
                                                {item.label}
                                            </a>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>

                {/* Bottom bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8 border-t border-slate-800">
                    <p className="text-slate-500 text-sm">
                        © 2026 SwasthyaSutra · Built by{' '}
                        <a
                            href="https://sudeep-portfolio-delta.vercel.app/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-300 hover:text-white underline underline-offset-4 transition-colors"
                        >
                            Sudeep Bhandari
                        </a>{' '}
                        &amp; Saurav Bhusal
                    </p>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                        All systems operational
                    </div>
                </div>
            </div>
        </footer>
    );
}
