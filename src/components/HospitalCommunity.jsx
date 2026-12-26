import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { INITIAL_HOSPITALS, INITIAL_COMMUNITY_POSTS } from '../data/hospitalsData';

const HOSPITALS_KEY = 'swasthya-hospitals-v1';
const POSTS_KEY = 'swasthya-community-posts-v1';
const LIKES_KEY = 'swasthya-community-liked-v1';

const CATEGORY_STYLES = {
  'ICU Alert': {
    bg: 'bg-red-500/10 border border-red-500/20',
    text: 'text-red-400',
    dot: 'bg-red-500',
  },
  'Bed Vacancy': {
    bg: 'bg-green-500/10 border border-green-500/20',
    text: 'text-green-400',
    dot: 'bg-green-500',
  },
  'Vaccine Stock': {
    bg: 'bg-teal-500/10 border border-teal-500/20',
    text: 'text-teal-400',
    dot: 'bg-teal-500',
  },
  'Modern Medicine': {
    bg: 'bg-violet-500/10 border border-violet-500/20',
    text: 'text-violet-400',
    dot: 'bg-violet-500',
  },
};

function loadFromStorage(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function getIcuStatus(hospital) {
  if (hospital.vacantIcu <= 0) {
    return {
      label: 'ICU Full',
      badge: 'bg-red-500/10 text-red-400 border border-red-500/25',
      dot: 'bg-red-500',
      bar: 'from-red-500 to-rose-400',
      key: 'full',
    };
  }
  const ratio = hospital.totalIcu > 0 ? hospital.vacantIcu / hospital.totalIcu : 0;
  if (ratio <= 0.25 || hospital.vacantIcu <= 3) {
    return {
      label: 'Limited ICU',
      badge: 'bg-amber-500/10 text-amber-400 border border-amber-500/25',
      dot: 'bg-amber-400',
      bar: 'from-amber-400 to-orange-400',
      key: 'limited',
    };
  }
  return {
    label: 'ICU Vacant',
    badge: 'bg-green-500/10 text-green-400 border border-green-500/25',
    dot: 'bg-green-400',
    bar: 'from-teal-400 to-green-400',
    key: 'available',
  };
}

function findBestRedirectHospital(sourceHospital, allHospitals) {
  const candidates = allHospitals.filter(
    (h) => h.id !== sourceHospital.id && h.vacantIcu > 0
  );
  if (candidates.length === 0) return null;
  // Prefer same city/district first, then highest vacant ICU / nearest distance
  return [...candidates].sort((a, b) => {
    const aSameCity = a.city === sourceHospital.city ? 1 : 0;
    const bSameCity = b.city === sourceHospital.city ? 1 : 0;
    if (aSameCity !== bSameCity) return bSameCity - aSameCity;
    const aSameDist = a.district === sourceHospital.district ? 1 : 0;
    const bSameDist = b.district === sourceHospital.district ? 1 : 0;
    if (aSameDist !== bSameDist) return bSameDist - aSameDist;
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    return b.vacantIcu - a.vacantIcu;
  })[0];
}

export default function HospitalCommunity({ darkMode }) {
  const [hospitals, setHospitals] = useState(() =>
    loadFromStorage(HOSPITALS_KEY, INITIAL_HOSPITALS)
  );
  const [posts, setPosts] = useState(() =>
    loadFromStorage(POSTS_KEY, INITIAL_COMMUNITY_POSTS)
  );
  const [likedPostIds, setLikedPostIds] = useState(() =>
    loadFromStorage(LIKES_KEY, [])
  );
  const [hasCustomData, setHasCustomData] = useState(() => {
    return (
      localStorage.getItem(HOSPITALS_KEY) !== null ||
      localStorage.getItem(POSTS_KEY) !== null
    );
  });

  const [activeTab, setActiveTab] = useState('board'); // 'board' | 'feed' | 'directory'
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('All Locations');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'icu-vacant' | 'icu-full' | 'high-beds'

  const [dirSearch, setDirSearch] = useState('');
  const [dirType, setDirType] = useState('all'); // 'all' | 'vaccines' | 'modern'

  const [selectedHospitalId, setSelectedHospitalId] = useState(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('stock'); // 'stock' | 'notice'

  // Update Stock Form State
  const [formHospitalId, setFormHospitalId] = useState(INITIAL_HOSPITALS[0].id);
  const [formVacantBeds, setFormVacantBeds] = useState(INITIAL_HOSPITALS[0].vacantBeds);
  const [formVacantIcu, setFormVacantIcu] = useState(INITIAL_HOSPITALS[0].vacantIcu);
  const [formVentilators, setFormVentilators] = useState(INITIAL_HOSPITALS[0].ventilatorsFree);
  const [formNewVaccine, setFormNewVaccine] = useState('');
  const [formNewMedicine, setFormNewMedicine] = useState('');
  const [formAutoPost, setFormAutoPost] = useState(true);

  // Post Notice Form State
  const [noticeHospitalId, setNoticeHospitalId] = useState(INITIAL_HOSPITALS[0].id);
  const [noticeCategory, setNoticeCategory] = useState('Bed Vacancy');
  const [noticeMessage, setNoticeMessage] = useState('');

  // Persist user changes
  useEffect(() => {
    if (!hasCustomData) return;
    try {
      localStorage.setItem(HOSPITALS_KEY, JSON.stringify(hospitals));
      localStorage.setItem(POSTS_KEY, JSON.stringify(posts));
    } catch {
      // Ignore storage quota errors
    }
  }, [hospitals, posts, hasCustomData]);

  useEffect(() => {
    try {
      localStorage.setItem(LIKES_KEY, JSON.stringify(likedPostIds));
    } catch {
      // Ignore storage errors
    }
  }, [likedPostIds]);

  const selectedHospital = useMemo(
    () => hospitals.find((h) => h.id === selectedHospitalId) || null,
    [hospitals, selectedHospitalId]
  );

  const cities = useMemo(
    () => ['All Locations', ...new Set(hospitals.map((h) => h.city))],
    [hospitals]
  );

  const summary = useMemo(() => {
    const vacantBeds = hospitals.reduce((acc, h) => acc + h.vacantBeds, 0);
    const vacantIcu = hospitals.reduce((acc, h) => acc + h.vacantIcu, 0);
    const fullIcuHospitals = hospitals.filter((h) => h.vacantIcu <= 0);
    const openIcuHospitals = hospitals
      .filter((h) => h.vacantIcu > 0)
      .sort((a, b) => b.vacantIcu - a.vacantIcu);
    return {
      totalHospitals: hospitals.length,
      vacantBeds,
      vacantIcu,
      fullIcuHospitals,
      openIcuHospitals,
    };
  }, [hospitals]);

  const filteredHospitals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hospitals.filter((h) => {
      if (cityFilter !== 'All Locations' && h.city !== cityFilter) return false;
      if (statusFilter === 'icu-vacant' && h.vacantIcu <= 0) return false;
      if (statusFilter === 'icu-full' && h.vacantIcu > 0) return false;
      if (statusFilter === 'high-beds' && h.vacantBeds < 30) return false;

      if (!q) return true;
      const inBasic =
        h.name.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.district.toLowerCase().includes(q) ||
        h.type.toLowerCase().includes(q);
      const inVaccines = h.vaccines.some((v) => v.name.toLowerCase().includes(q));
      const inModern = h.modernMedicine.some((m) => m.name.toLowerCase().includes(q));
      return inBasic || inVaccines || inModern;
    });
  }, [hospitals, search, cityFilter, statusFilter]);

  const directoryItems = useMemo(() => {
    const map = new Map();
    hospitals.forEach((h) => {
      if (dirType === 'all' || dirType === 'vaccines') {
        h.vaccines.forEach((v) => {
          const key = `vaccine:${v.name.toLowerCase()}`;
          if (!map.has(key)) {
            map.set(key, {
              id: key,
              kind: 'vaccine',
              name: v.name,
              hospitals: [],
            });
          }
          map.get(key).hospitals.push({
            id: h.id,
            name: h.name,
            city: h.city,
            stock: v.stock,
            note: v.note,
            vacantIcu: h.vacantIcu,
          });
        });
      }
      if (dirType === 'all' || dirType === 'modern') {
        h.modernMedicine.forEach((m) => {
          const key = `modern:${m.name.toLowerCase()}`;
          if (!map.has(key)) {
            map.set(key, {
              id: key,
              kind: 'modern',
              name: m.name,
              hospitals: [],
            });
          }
          map.get(key).hospitals.push({
            id: h.id,
            name: h.name,
            city: h.city,
            stock: m.available ? 'Available' : 'Unavailable',
            note: m.note,
            vacantIcu: h.vacantIcu,
          });
        });
      }
    });

    const q = dirSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((item) => {
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.hospitals.some(
            (h) =>
              h.name.toLowerCase().includes(q) ||
              h.city.toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) => b.hospitals.length - a.hospitals.length || a.name.localeCompare(b.name));
  }, [hospitals, dirSearch, dirType]);

  const openUpdateModalFor = (hospitalId, tab = 'stock') => {
    const target = hospitals.find((h) => h.id === hospitalId) || hospitals[0];
    if (target) {
      setFormHospitalId(target.id);
      setFormVacantBeds(target.vacantBeds);
      setFormVacantIcu(target.vacantIcu);
      setFormVentilators(target.ventilatorsFree);
      setNoticeHospitalId(target.id);
    }
    setFormNewVaccine('');
    setFormNewMedicine('');
    setModalTab(tab);
    setUpdateModalOpen(true);
  };

  const handleSelectStockHospital = (id) => {
    setFormHospitalId(id);
    const target = hospitals.find((h) => h.id === id);
    if (target) {
      setFormVacantBeds(target.vacantBeds);
      setFormVacantIcu(target.vacantIcu);
      setFormVentilators(target.ventilatorsFree);
    }
  };

  const handleUpdateStockSubmit = (e) => {
    e.preventDefault();
    const target = hospitals.find((h) => h.id === formHospitalId);
    if (!target) return;

    const nextBeds = Math.max(0, Math.min(target.totalBeds, Number(formVacantBeds) || 0));
    const nextIcu = Math.max(0, Math.min(target.totalIcu, Number(formVacantIcu) || 0));
    const nextVents = Math.max(0, Number(formVentilators) || 0);
    const trimmedVac = formNewVaccine.trim();
    const trimmedMed = formNewMedicine.trim();

    const updatedHospitals = hospitals.map((h) => {
      if (h.id !== target.id) return h;
      const nextVaccines =
        trimmedVac && !h.vaccines.some((v) => v.name.toLowerCase() === trimmedVac.toLowerCase())
          ? [{ name: trimmedVac, stock: 'Available', note: 'Just added via Community Hub' }, ...h.vaccines]
          : h.vaccines;
      const nextModern =
        trimmedMed && !h.modernMedicine.some((m) => m.name.toLowerCase() === trimmedMed.toLowerCase())
          ? [{ name: trimmedMed, available: true, note: 'Just added via Community Hub' }, ...h.modernMedicine]
          : h.modernMedicine;
      return {
        ...h,
        vacantBeds: nextBeds,
        vacantIcu: nextIcu,
        ventilatorsFree: nextVents,
        vaccines: nextVaccines,
        modernMedicine: nextModern,
        lastUpdated: 'Just now',
      };
    });

    setHospitals(updatedHospitals);
    setHasCustomData(true);

    if (formAutoPost) {
      const extras = [];
      if (trimmedVac) extras.push(`Added vaccine: ${trimmedVac}.`);
      if (trimmedMed) extras.push(`Added modern medicine: ${trimmedMed}.`);
      const category = nextIcu === 0 ? 'ICU Alert' : trimmedVac ? 'Vaccine Stock' : trimmedMed ? 'Modern Medicine' : 'Bed Vacancy';
      const newPost = {
        id: `post-${Date.now()}`,
        hospitalId: target.id,
        hospitalName: target.name,
        city: target.city,
        category,
        timestamp: 'Just now',
        message:
          nextIcu === 0
            ? `Status update: All ${target.totalIcu} ICU rooms are currently occupied (0 vacant). General beds vacant: ${nextBeds}. Free ventilators: ${nextVents}. ${extras.join(' ')} Please coordinate critical transfers with nearby hospitals.`
            : `Updated live resources: ${nextBeds}/${target.totalBeds} general beds vacant, ${nextIcu}/${target.totalIcu} ICU rooms vacant, ${nextVents} ventilators free. ${extras.join(' ')}`.trim(),
        likes: 1,
      };
      setPosts((prev) => [newPost, ...prev]);
    }

    setUpdateModalOpen(false);
  };

  const handlePostNoticeSubmit = (e) => {
    e.preventDefault();
    const target = hospitals.find((h) => h.id === noticeHospitalId);
    const trimmed = noticeMessage.trim();
    if (!target || !trimmed) return;

    const newPost = {
      id: `post-${Date.now()}`,
      hospitalId: target.id,
      hospitalName: target.name,
      city: target.city,
      category: noticeCategory,
      timestamp: 'Just now',
      message: trimmed,
      likes: 0,
    };

    setPosts((prev) => [newPost, ...prev]);
    setHasCustomData(true);
    setNoticeMessage('');
    setUpdateModalOpen(false);
    setActiveTab('feed');
  };

  const handleToggleLike = (postId) => {
    const alreadyLiked = likedPostIds.includes(postId);
    setLikedPostIds((prev) =>
      alreadyLiked ? prev.filter((id) => id !== postId) : [...prev, postId]
    );
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, likes: Math.max(0, p.likes + (alreadyLiked ? -1 : 1)) }
          : p
      )
    );
    setHasCustomData(true);
  };

  const handleResetDemo = () => {
    localStorage.removeItem(HOSPITALS_KEY);
    localStorage.removeItem(POSTS_KEY);
    localStorage.removeItem(LIKES_KEY);
    setHospitals(INITIAL_HOSPITALS);
    setPosts(INITIAL_COMMUNITY_POSTS);
    setLikedPostIds([]);
    setHasCustomData(false);
  };

  const cardSurface = darkMode
    ? 'bg-slate-900 border border-slate-800'
    : 'bg-white border border-slate-200';

  const inputSurface = darkMode
    ? 'bg-slate-800/80 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500'
    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-400';

  const selectedFormHospital = hospitals.find((h) => h.id === formHospitalId) || hospitals[0];

  return (
    <section
      id="community"
      className={`min-h-screen py-16 lg:py-24 ${darkMode ? 'bg-[#06090f]' : 'bg-slate-50'}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10"
        >
          <div>
            <span
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest mb-4 ${
                darkMode
                  ? 'bg-teal-500/10 text-teal-400 border border-teal-500/20'
                  : 'bg-teal-50 text-teal-600 border border-teal-200'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              Hospital Resource Network • Live
            </span>
            <h1
              className={`text-3xl sm:text-4xl lg:text-5xl font-extrabold font-sora tracking-tight ${
                darkMode ? 'text-white' : 'text-slate-900'
              }`}
            >
              Hospital Community Hub
            </h1>
            <p
              className={`mt-3 text-base max-w-2xl ${
                darkMode ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              A real-time network where hospitals share vacant general beds, ICU availability,
              vaccinations, and modern medicine — helping patients and teams route critical care faster.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {hasCustomData && (
              <button
                onClick={handleResetDemo}
                className={`px-4 py-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  darkMode
                    ? 'border-slate-700 text-slate-400 hover:text-white hover:border-slate-500 bg-slate-900'
                    : 'border-slate-300 text-slate-600 hover:text-slate-900 bg-white'
                }`}
              >
                Reset Demo
              </button>
            )}
            <button
              onClick={() => openUpdateModalFor(hospitals[0]?.id, 'stock')}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-teal-500 text-white text-sm font-semibold shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 hover:scale-[1.02] transition-all cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Share / Update Resources
            </button>
          </div>
        </motion.div>

        {/* Live KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-8">
          {[
            {
              label: 'Partner Hospitals',
              value: summary.totalHospitals,
              sub: 'Connected in live network',
              icon: '🏥',
              accent: darkMode ? 'text-blue-400' : 'text-blue-600',
              borderHover: 'hover:border-blue-500/40',
            },
            {
              label: 'Vacant General Beds',
              value: summary.vacantBeds,
              sub: 'Open across all wards',
              icon: '🛏️',
              accent: darkMode ? 'text-teal-400' : 'text-teal-600',
              borderHover: 'hover:border-teal-500/40',
            },
            {
              label: 'Vacant ICU Rooms',
              value: summary.vacantIcu,
              sub: 'Ready for critical care',
              icon: '🫀',
              accent: 'text-green-500',
              borderHover: 'hover:border-green-500/40',
            },
            {
              label: 'Hospitals at Full ICU',
              value: summary.fullIcuHospitals.length,
              sub:
                summary.fullIcuHospitals.length > 0
                  ? 'Redirect patients to open ICU'
                  : 'All hospitals have ICU open',
              icon: '🚨',
              accent:
                summary.fullIcuHospitals.length > 0
                  ? 'text-red-500'
                  : 'text-green-500',
              borderHover:
                summary.fullIcuHospitals.length > 0
                  ? 'hover:border-red-500/40'
                  : 'hover:border-green-500/40',
            },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: i * 0.06 }}
              className={`rounded-3xl p-5 sm:p-6 shadow-lg transition-all duration-300 ${cardSurface} ${stat.borderHover}`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-2xl">{stat.icon}</span>
                <span className={`w-2 h-2 rounded-full ${summary.fullIcuHospitals.length > 0 && stat.label.includes('Full') ? 'bg-red-500 animate-pulse' : 'bg-green-400 animate-pulse'}`} />
              </div>
              <div className={`text-3xl sm:text-4xl font-extrabold font-sora ${stat.accent}`}>
                {stat.value}
              </div>
              <div className={`text-sm font-semibold mt-1 ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                {stat.label}
              </div>
              <div className={`text-xs mt-0.5 ${darkMode ? 'text-slate-500' : 'text-slate-500'}`}>
                {stat.sub}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Live ICU Overflow & Redirect Alert Banner */}
        {summary.fullIcuHospitals.length > 0 && summary.openIcuHospitals.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2 }}
            className={`rounded-3xl p-5 sm:p-6 mb-8 border ${
              darkMode
                ? 'bg-gradient-to-r from-red-950/35 via-slate-900 to-teal-950/30 border-red-500/30'
                : 'bg-gradient-to-r from-red-50 via-white to-teal-50 border-red-200'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <span className="text-lg">⚠️</span>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-red-400">
                      ICU Overflow &amp; Redirect Alert
                    </span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-white text-slate-600 border border-slate-200'}`}>
                      Auto-matched referrals
                    </span>
                  </div>
                  <p className={`text-sm leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                    <strong>
                      {summary.fullIcuHospitals.map((h) => h.name).join(' & ')}
                    </strong>{' '}
                    currently {summary.fullIcuHospitals.length === 1 ? 'has' : 'have'} all ICU rooms occupied.
                    Available alternatives:{' '}
                    <strong className={darkMode ? 'text-teal-400' : 'text-teal-700'}>
                      {summary.openIcuHospitals
                        .slice(0, 2)
                        .map((h) => `${h.name} (${h.vacantIcu} ICU & ${h.vacantBeds} beds vacant)`)
                        .join(' • ')}
                    </strong>
                    .
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setActiveTab('board');
                  setStatusFilter('icu-vacant');
                }}
                className="shrink-0 px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-600 text-white text-xs font-bold transition-colors shadow-md shadow-teal-500/20 cursor-pointer"
              >
                Show Vacant ICU Only →
              </button>
            </div>
          </motion.div>
        )}

        {/* Section Tabs */}
        <div
          className={`flex flex-wrap gap-2 p-1.5 rounded-2xl mb-8 w-fit ${
            darkMode ? 'bg-slate-900 border border-slate-800' : 'bg-white border border-slate-200 shadow-sm'
          }`}
        >
          {[
            { id: 'board', label: 'Resource Board', count: hospitals.length },
            { id: 'feed', label: 'Community Feed', count: posts.length },
            { id: 'directory', label: 'Vaccines & Modern Medicine', count: null },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-md shadow-blue-500/20'
                    : darkMode
                      ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full ${
                      active
                        ? 'bg-white/20 text-white'
                        : darkMode
                          ? 'bg-slate-800 text-slate-400'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB CONTENT */}
        <AnimatePresence mode="wait">
          {activeTab === 'board' && (
            <motion.div
              key="board"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              {/* Search & Filters */}
              <div className={`rounded-3xl p-4 sm:p-5 mb-8 ${cardSurface} shadow-lg`}>
                <div className="flex flex-col md:flex-row gap-3 mb-4">
                  <div className="relative flex-1">
                    <svg
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search hospital, city, vaccine (e.g. Rabies, HPV), or modern medicine (e.g. MRI, Dialysis)..."
                      className={`w-full pl-11 pr-4 py-3 rounded-2xl border text-sm outline-none focus:ring-2 focus:ring-blue-500/25 transition-all ${inputSurface}`}
                    />
                  </div>
                  <select
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                    className={`px-4 py-3 rounded-2xl border text-sm outline-none focus:ring-2 focus:ring-blue-500/25 md:w-52 cursor-pointer ${inputSurface}`}
                  >
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: 'All Hospitals' },
                    { id: 'icu-vacant', label: 'ICU Vacant' },
                    { id: 'icu-full', label: 'ICU Full' },
                    { id: 'high-beds', label: 'High Bed Vacancy (30+)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setStatusFilter(f.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        statusFilter === f.id
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                          : darkMode
                            ? 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-blue-500/40 hover:text-blue-400'
                            : 'bg-slate-50 text-slate-600 border border-slate-200 hover:border-blue-400/40 hover:text-blue-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hospital Cards Grid */}
              {filteredHospitals.length === 0 ? (
                <div className={`rounded-3xl p-12 text-center ${cardSurface}`}>
                  <div className="text-4xl mb-3">🔍</div>
                  <h3 className={`text-lg font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                    No matching hospitals found
                  </h3>
                  <p className={`text-sm mt-1 mb-5 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                    Try clearing your search or choosing a different location/status filter.
                  </p>
                  <button
                    onClick={() => {
                      setSearch('');
                      setCityFilter('All Locations');
                      setStatusFilter('all');
                    }}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-6">
                  {filteredHospitals.map((h, i) => {
                    const icu = getIcuStatus(h);
                    const bedPct = h.totalBeds > 0 ? Math.round((h.vacantBeds / h.totalBeds) * 100) : 0;
                    const icuPct = h.totalIcu > 0 ? Math.round((h.vacantIcu / h.totalIcu) * 100) : 0;
                    const redirectTarget =
                      h.vacantIcu <= 0 ? findBestRedirectHospital(h, hospitals) : null;

                    return (
                      <motion.div
                        key={h.id}
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: i * 0.05 }}
                        className={`rounded-3xl p-6 flex flex-col justify-between transition-all duration-300 hover:shadow-2xl ${cardSurface} ${
                          h.vacantIcu <= 0
                            ? darkMode
                              ? 'hover:border-red-500/40'
                              : 'hover:border-red-300'
                            : darkMode
                              ? 'hover:border-teal-500/40'
                              : 'hover:border-teal-300'
                        }`}
                      >
                        <div>
                          {/* Card Top */}
                          <div className="flex items-start justify-between gap-3 mb-5">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className={`text-lg font-bold font-sora ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                                  {h.name}
                                </h3>
                              </div>
                              <p className={`text-xs mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                {h.type} • {h.city}, {h.district} • Updated {h.lastUpdated}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${icu.badge}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${icu.dot} ${
                                  h.vacantIcu <= 0 ? 'animate-pulse' : ''
                                }`}
                              />
                              {icu.label}
                            </span>
                          </div>

                          {/* Bed & ICU Bars */}
                          <div className="grid sm:grid-cols-2 gap-4 mb-5">
                            {/* General Beds */}
                            <div
                              className={`rounded-2xl p-3.5 ${
                                darkMode ? 'bg-slate-800/60' : 'bg-slate-50 border border-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
                                  General Beds
                                </span>
                                <span className={`font-bold ${darkMode ? 'text-blue-400' : 'text-blue-600'}`}>
                                  {h.vacantBeds} / {h.totalBeds} vacant
                                </span>
                              </div>
                              <div className={`h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-700' : 'bg-slate-200'}`}>
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-teal-400 transition-all duration-500"
                                  style={{ width: `${Math.max(4, bedPct)}%` }}
                                />
                              </div>
                            </div>

                            {/* ICU Rooms */}
                            <div
                              className={`rounded-2xl p-3.5 ${
                                darkMode ? 'bg-slate-800/60' : 'bg-slate-50 border border-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className={darkMode ? 'text-slate-400' : 'text-slate-500'}>
                                  ICU Rooms
                                </span>
                                <span
                                  className={`font-bold ${
                                    h.vacantIcu <= 0
                                      ? 'text-red-500'
                                      : h.vacantIcu <= 3
                                        ? 'text-amber-400'
                                        : 'text-green-500'
                                  }`}
                                >
                                  {h.vacantIcu <= 0
                                    ? `All ${h.totalIcu} Occupied`
                                    : `${h.vacantIcu} / ${h.totalIcu} vacant`}
                                </span>
                              </div>
                              <div className={`h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-700' : 'bg-slate-200'}`}>
                                <div
                                  className={`h-full rounded-full bg-gradient-to-r ${icu.bar} transition-all duration-500`}
                                  style={{ width: h.vacantIcu <= 0 ? '100%' : `${Math.max(6, icuPct)}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Quick Stat Pills */}
                          <div className="flex flex-wrap gap-2 mb-5">
                            {[
                              { label: 'Ventilators Free', value: h.ventilatorsFree },
                              { label: 'Oxygen', value: h.oxygenStatus },
                              { label: 'ER Wait', value: h.erWait },
                            ].map((pill) => (
                              <span
                                key={pill.label}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs ${
                                  darkMode
                                    ? 'bg-slate-800/80 text-slate-300 border border-slate-700/80'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                <span className={darkMode ? 'text-slate-500' : 'text-slate-500'}>
                                  {pill.label}:
                                </span>
                                <strong className={darkMode ? 'text-white' : 'text-slate-900'}>
                                  {pill.value}
                                </strong>
                              </span>
                            ))}
                          </div>

                          {/* Vaccines preview */}
                          <div className="mb-4">
                            <div className={`text-[11px] font-semibold uppercase tracking-wider mb-2 ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                              Vaccinations Available ({h.vaccines.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {h.vaccines.slice(0, 4).map((v) => (
                                <span
                                  key={v.name}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                                    v.stock === 'Low Stock'
                                      ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                      : 'bg-teal-500/10 text-teal-400 border border-teal-500/20'
                                  }`}
                                >
                                  {v.name}
                                </span>
                              ))}
                              {h.vaccines.length > 4 && (
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                                    darkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  +{h.vaccines.length - 4} more
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Modern Medicine preview */}
                          <div className="mb-5">
                            <div className={`text-[11px] font-semibold uppercase tracking-wider mb-2 ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                              Modern Medicine &amp; Facilities ({h.modernMedicine.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {h.modernMedicine.slice(0, 3).map((m) => (
                                <span
                                  key={m.name}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                                    darkMode
                                      ? 'bg-violet-500/10 text-violet-300 border border-violet-500/20'
                                      : 'bg-violet-50 text-violet-700 border border-violet-200'
                                  }`}
                                >
                                  {m.name}
                                </span>
                              ))}
                              {h.modernMedicine.length > 3 && (
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                                    darkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  +{h.modernMedicine.length - 3} more
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Inline Redirect Recommendation when ICU is Full */}
                          {redirectTarget && (
                            <div
                              className={`rounded-2xl p-3.5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border ${
                                darkMode
                                  ? 'bg-red-500/10 border-red-500/25'
                                  : 'bg-red-50 border-red-200'
                              }`}
                            >
                              <div className="text-xs leading-relaxed">
                                <span className="font-bold text-red-400">All ICU occupied.</span>{' '}
                                <span className={darkMode ? 'text-slate-300' : 'text-slate-700'}>
                                  Recommended alternative:{' '}
                                  <strong>{redirectTarget.name}</strong> ({redirectTarget.vacantIcu} ICU &amp;{' '}
                                  {redirectTarget.vacantBeds} beds vacant)
                                </span>
                              </div>
                              <button
                                onClick={() => setSelectedHospitalId(redirectTarget.id)}
                                className="shrink-0 px-3 py-1.5 rounded-lg bg-teal-500 text-white text-[11px] font-semibold hover:bg-teal-600 transition-colors cursor-pointer"
                              >
                                View Option
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-3 pt-4 border-t border-slate-700/20">
                          <button
                            onClick={() => setSelectedHospitalId(h.id)}
                            className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors shadow-md shadow-blue-600/20 cursor-pointer"
                          >
                            View Full Details
                          </button>
                          <button
                            onClick={() => openUpdateModalFor(h.id, 'stock')}
                            className={`flex-1 py-2.5 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                              darkMode
                                ? 'border-slate-700 text-slate-300 hover:bg-slate-800 hover:border-teal-500/40'
                                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            Update Status
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'feed' && (
            <motion.div
              key="feed"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              className="max-w-4xl mx-auto space-y-5"
            >
              <div className={`rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardSurface} shadow-lg`}>
                <div>
                  <h2 className={`text-lg font-bold font-sora ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                    Live Hospital Broadcast Feed
                  </h2>
                  <p className={`text-xs mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                    Real-time referral alerts, bed openings, vaccine shipments, and modern treatment updates.
                  </p>
                </div>
                <button
                  onClick={() => openUpdateModalFor(hospitals[0]?.id, 'notice')}
                  className="shrink-0 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-blue-500 text-white text-xs font-semibold shadow-md shadow-violet-500/20 hover:opacity-95 transition-opacity cursor-pointer"
                >
                  + Post Broadcast
                </button>
              </div>

              {posts.map((post, i) => {
                const cat = CATEGORY_STYLES[post.category] || CATEGORY_STYLES['Bed Vacancy'];
                const liked = likedPostIds.includes(post.id);
                return (
                  <motion.article
                    key={post.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: i * 0.05 }}
                    className={`rounded-3xl p-6 shadow-lg ${cardSurface}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center text-white font-bold text-sm shadow-md">
                          {post.hospitalName
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')}
                        </div>
                        <div>
                          <button
                            onClick={() => setSelectedHospitalId(post.hospitalId)}
                            className={`text-sm font-bold hover:text-blue-500 transition-colors text-left cursor-pointer ${
                              darkMode ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {post.hospitalName}
                          </button>
                          <div className={`text-xs ${darkMode ? 'text-slate-500' : 'text-slate-500'}`}>
                            {post.city} • {post.timestamp}
                          </div>
                        </div>
                      </div>

                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${cat.bg} ${cat.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${cat.dot}`} />
                        {post.category}
                      </span>
                    </div>

                    <p className={`text-sm leading-relaxed mb-4 ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                      {post.message}
                    </p>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-700/20">
                      <button
                        onClick={() => handleToggleLike(post.id)}
                        className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          liked
                            ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                            : darkMode
                              ? 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'
                              : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span>👍</span>
                        <span>Acknowledge ({post.likes})</span>
                      </button>

                      <button
                        onClick={() => setSelectedHospitalId(post.hospitalId)}
                        className={`text-xs font-semibold ${darkMode ? 'text-teal-400 hover:text-teal-300' : 'text-teal-600 hover:text-teal-700'} cursor-pointer`}
                      >
                        View Hospital Capacity →
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          )}

          {activeTab === 'directory' && (
            <motion.div
              key="directory"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              <div className={`rounded-3xl p-4 sm:p-5 mb-8 ${cardSurface} shadow-lg`}>
                <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
                  <div className="relative flex-1">
                    <svg
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                    <input
                      type="text"
                      value={dirSearch}
                      onChange={(e) => setDirSearch(e.target.value)}
                      placeholder="Find a vaccine or modern treatment (e.g. Rabies, HPV, Cath Lab, Dialysis, MRI)..."
                      className={`w-full pl-11 pr-4 py-3 rounded-2xl border text-sm outline-none focus:ring-2 focus:ring-blue-500/25 ${inputSurface}`}
                    />
                  </div>
                  <div className="flex gap-2">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'vaccines', label: 'Vaccinations' },
                      { id: 'modern', label: 'Modern Medicine' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setDirType(t.id)}
                        className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          dirType === t.id
                            ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-md'
                            : darkMode
                              ? 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-white'
                              : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {directoryItems.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-3xl p-5 flex flex-col ${cardSurface} shadow-lg`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-4">
                      <div>
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold mb-2 ${
                            item.kind === 'vaccine'
                              ? 'bg-teal-500/10 text-teal-400 border border-teal-500/20'
                              : 'bg-violet-500/10 text-violet-400 border border-violet-500/20'
                          }`}
                        >
                          {item.kind === 'vaccine' ? '💉 Vaccination' : '🧬 Modern Medicine'}
                        </span>
                        <h3 className={`text-base font-bold font-sora ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                          {item.name}
                        </h3>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                        {item.hospitals.length} {item.hospitals.length === 1 ? 'hospital' : 'hospitals'}
                      </span>
                    </div>

                    <div className="space-y-2.5 flex-1">
                      {item.hospitals.map((h) => (
                        <button
                          key={h.id}
                          onClick={() => setSelectedHospitalId(h.id)}
                          className={`w-full text-left p-3 rounded-2xl transition-all cursor-pointer ${
                            darkMode
                              ? 'bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60'
                              : 'bg-slate-50 hover:bg-blue-50/60 border border-slate-200/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                              {h.name}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                h.stock === 'Low Stock'
                                  ? 'bg-amber-500/10 text-amber-400'
                                  : 'bg-green-500/10 text-green-500'
                              }`}
                            >
                              {h.stock}
                            </span>
                          </div>
                          <div className={`text-[11px] mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                            {h.city} • {h.note}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Hospital Detail Modal */}
      <AnimatePresence>
        {selectedHospital && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedHospitalId(null)}
              className="absolute inset-0 bg-slate-900/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={`relative w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl shadow-2xl ${
                darkMode ? 'bg-[#0d1225] border border-slate-700/60' : 'bg-white'
              }`}
            >
              {/* Modal Header */}
              <div className="p-6 bg-gradient-to-br from-blue-600 to-teal-500 text-white relative">
                <button
                  onClick={() => setSelectedHospitalId(null)}
                  aria-label="Close details"
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
                <div className="text-xs uppercase tracking-widest opacity-85 mb-1">
                  {selectedHospital.type}
                </div>
                <h2 className="text-2xl font-bold font-sora pr-8">{selectedHospital.name}</h2>
                <p className="text-sm opacity-90 mt-1">
                  {selectedHospital.address} • Updated {selectedHospital.lastUpdated}
                </p>
              </div>

              <div className="p-6 space-y-6">
                {/* Key Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    {
                      label: 'General Beds',
                      val: `${selectedHospital.vacantBeds}/${selectedHospital.totalBeds}`,
                      color: 'text-blue-500',
                    },
                    {
                      label: 'ICU Vacant',
                      val: `${selectedHospital.vacantIcu}/${selectedHospital.totalIcu}`,
                      color: selectedHospital.vacantIcu <= 0 ? 'text-red-500' : 'text-green-500',
                    },
                    {
                      label: 'Ventilators',
                      val: `${selectedHospital.ventilatorsFree} free`,
                      color: darkMode ? 'text-teal-400' : 'text-teal-600',
                    },
                    {
                      label: 'Oxygen',
                      val: selectedHospital.oxygenStatus,
                      color: darkMode ? 'text-white' : 'text-slate-900',
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className={`rounded-2xl p-3 text-center ${
                        darkMode ? 'bg-slate-800/70 border border-slate-700/60' : 'bg-slate-50 border border-slate-200'
                      }`}
                    >
                      <div className={`text-lg font-extrabold font-sora ${s.color}`}>{s.val}</div>
                      <div className={`text-[11px] mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        {s.label}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Vaccinations List */}
                <div>
                  <h3 className={`text-sm font-bold uppercase tracking-wider mb-3 ${darkMode ? 'text-teal-400' : 'text-teal-600'}`}>
                    💉 Vaccinations Available ({selectedHospital.vaccines.length})
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {selectedHospital.vaccines.map((v) => (
                      <div
                        key={v.name}
                        className={`p-3 rounded-2xl border ${
                          darkMode ? 'bg-slate-800/50 border-slate-700/60' : 'bg-slate-50 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                            {v.name}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              v.stock === 'Low Stock'
                                ? 'bg-amber-500/10 text-amber-400'
                                : 'bg-green-500/10 text-green-500'
                            }`}
                          >
                            {v.stock}
                          </span>
                        </div>
                        <p className={`text-[11px] mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                          {v.note}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Modern Medicine List */}
                <div>
                  <h3 className={`text-sm font-bold uppercase tracking-wider mb-3 ${darkMode ? 'text-violet-400' : 'text-violet-600'}`}>
                    🧬 Modern Medicine &amp; Advanced Care ({selectedHospital.modernMedicine.length})
                  </h3>
                  <div className="space-y-2.5">
                    {selectedHospital.modernMedicine.map((m) => (
                      <div
                        key={m.name}
                        className={`p-3 rounded-2xl border flex items-start justify-between gap-3 ${
                          darkMode ? 'bg-slate-800/50 border-slate-700/60' : 'bg-slate-50 border-slate-200/80'
                        }`}
                      >
                        <div>
                          <div className={`text-xs font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                            {m.name}
                          </div>
                          <div className={`text-[11px] mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                            {m.note}
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-400">
                          Available
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex flex-wrap gap-3 pt-4 border-t border-slate-700/20">
                  <a
                    href={`tel:${selectedHospital.phone}`}
                    className="flex-1 min-w-[140px] py-3 px-4 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold text-center transition-colors"
                  >
                    Call {selectedHospital.phone}
                  </a>
                  <button
                    onClick={() => {
                      const id = selectedHospital.id;
                      setSelectedHospitalId(null);
                      openUpdateModalFor(id, 'stock');
                    }}
                    className="flex-1 min-w-[140px] py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-teal-500 text-white text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    Update This Hospital
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share / Update Resources Modal */}
      <AnimatePresence>
        {updateModalOpen && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setUpdateModalOpen(false)}
              className="absolute inset-0 bg-slate-900/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={`relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl ${
                darkMode ? 'bg-[#0d1225] border border-slate-700/60' : 'bg-white'
              }`}
            >
              <div className={`p-6 border-b flex items-center justify-between ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                <div>
                  <h2 className={`text-xl font-bold font-sora ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                    Share Hospital Update
                  </h2>
                  <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    Updates sync live across the Resource Board &amp; Community Feed
                  </p>
                </div>
                <button
                  onClick={() => setUpdateModalOpen(false)}
                  aria-label="Close update modal"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    darkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-6">
                {/* Modal Switch Tabs */}
                <div className={`grid grid-cols-2 gap-1.5 p-1 rounded-xl mb-6 ${darkMode ? 'bg-slate-800/80' : 'bg-slate-100'}`}>
                  <button
                    type="button"
                    onClick={() => setModalTab('stock')}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      modalTab === 'stock'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : darkMode
                          ? 'text-slate-400 hover:text-white'
                          : 'text-slate-600'
                    }`}
                  >
                    Update Hospital Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalTab('notice')}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      modalTab === 'notice'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : darkMode
                          ? 'text-slate-400 hover:text-white'
                          : 'text-slate-600'
                    }`}
                  >
                    Post Community Notice
                  </button>
                </div>

                {modalTab === 'stock' ? (
                  <form onSubmit={handleUpdateStockSubmit} className="space-y-4">
                    <div>
                      <label className={`block text-xs font-semibold mb-1.5 ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                        Select Hospital
                      </label>
                      <select
                        value={formHospitalId}
                        onChange={(e) => handleSelectStockHospital(e.target.value)}
                        className={`w-full px-4 py-3 rounded-xl border text-sm outline-none ${inputSurface}`}
                      >
                        {hospitals.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name} ({h.city})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className={`block text-[11px] font-semibold mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                          Vacant Beds (/{selectedFormHospital?.totalBeds})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={selectedFormHospital?.totalBeds || 999}
                          value={formVacantBeds}
                          onChange={(e) => setFormVacantBeds(e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none ${inputSurface}`}
                        />
                      </div>
                      <div>
                        <label className={`block text-[11px] font-semibold mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                          Vacant ICU (/{selectedFormHospital?.totalIcu})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={selectedFormHospital?.totalIcu || 100}
                          value={formVacantIcu}
                          onChange={(e) => setFormVacantIcu(e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none ${inputSurface}`}
                        />
                      </div>
                      <div>
                        <label className={`block text-[11px] font-semibold mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                          Ventilators Free
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={formVentilators}
                          onChange={(e) => setFormVentilators(e.target.value)}
                          className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none ${inputSurface}`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={`block text-xs font-semibold mb-1.5 ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                        Add New Vaccination (optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Dengue Vaccine, Pneumococcal PCV13"
                        value={formNewVaccine}
                        onChange={(e) => setFormNewVaccine(e.target.value)}
                        className={`w-full px-4 py-2.5 rounded-xl border text-sm outline-none ${inputSurface}`}
                      />
                    </div>

                    <div>
                      <label className={`block text-xs font-semibold mb-1.5 ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                        Add Modern Medicine / Facility (optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Robotic Surgery, PET-CT Scan"
                        value={formNewMedicine}
                        onChange={(e) => setFormNewMedicine(e.target.value)}
                        className={`w-full px-4 py-2.5 rounded-xl border text-sm outline-none ${inputSurface}`}
                      />
                    </div>

                    <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={formAutoPost}
                        onChange={(e) => setFormAutoPost(e.target.checked)}
                        className="w-4 h-4 rounded accent-blue-600"
                      />
                      <span className={`text-xs ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                        Also broadcast this update to the Community Feed
                      </span>
                    </label>

                    <button
                      type="submit"
                      className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-teal-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      Save &amp; Publish Update
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handlePostNoticeSubmit} className="space-y-4">
                    <div>
                      <label className={`block text-xs font-semibold mb-1.5 ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                        Hospital
                      </label>
                      <select
                        value={noticeHospitalId}
                        onChange={(e) => setNoticeHospitalId(e.target.value)}
                        className={`w-full px-4 py-3 rounded-xl border text-sm outline-none ${inputSurface}`}
                      >
                        {hospitals.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name} ({h.city})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={`block text-xs font-semibold mb-1.5 ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                        Update Category
                      </label>
                      <select
                        value={noticeCategory}
                        onChange={(e) => setNoticeCategory(e.target.value)}
                        className={`w-full px-4 py-3 rounded-xl border text-sm outline-none ${inputSurface}`}
                      >
                        <option value="ICU Alert">ICU Alert</option>
                        <option value="Bed Vacancy">Bed Vacancy</option>
                        <option value="Vaccine Stock">Vaccine Stock</option>
                        <option value="Modern Medicine">Modern Medicine</option>
                      </select>
                    </div>

                    <div>
                      <label className={`block text-xs font-semibold mb-1.5 ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                        Message for Hospitals &amp; Patients
                      </label>
                      <textarea
                        required
                        rows={4}
                        value={noticeMessage}
                        onChange={(e) => setNoticeMessage(e.target.value)}
                        placeholder="Share real-time ICU overflow, newly available beds, vaccination shipments, or specialty equipment status..."
                        className={`w-full px-4 py-3 rounded-xl border text-sm outline-none resize-none ${inputSurface}`}
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3.5 rounded-xl bg-gradient-to-r from-violet-500 to-blue-500 text-white font-bold text-sm shadow-lg shadow-violet-500/25 hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      Post to Community Feed
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
