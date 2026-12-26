import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { INITIAL_HOSPITALS } from '../data/hospitalsData';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const HAS_LIVE_API_KEY = Boolean(
    GEMINI_API_KEY &&
    GEMINI_API_KEY.trim() !== '' &&
    GEMINI_API_KEY !== 'YOUR_API_KEY_HERE'
);

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];
const HOSPITALS_KEY = 'swasthya-hospitals-v1';

const WELCOME_MESSAGE = {
    role: 'assistant',
    text: "Hello! 👋 I'm SanjeevanAI, your personal health & hospital resource assistant by SwasthyaSutra.\n\nAsk me about:\n• Live vacant beds, ICU rooms & hospital redirects\n• Available vaccinations & modern medicines\n• Symptoms, first aid & wellness tips\n• Booking doctors or using your Health Hub",
};

const QUICK_PROMPTS = [
    { label: 'Vacant ICU beds', prompt: 'Which hospitals have vacant ICU beds right now?' },
    { label: 'Find vaccines', prompt: 'Which vaccines are available across hospitals?' },
    { label: 'Fever advice', prompt: 'I have a fever, what should I do?' },
    { label: 'Heart & BP tips', prompt: 'Tips for healthy blood pressure and heart rate' },
];

const SYSTEM_PROMPT = `You are SanjeevanAI, a friendly, concise, and knowledgeable healthcare assistant developed by SwasthyaSutra (Nepal). You help users with general health guidance, wellness tips, and live hospital resource information (beds, ICU rooms, vaccinations, and modern medicine).

Important guidelines:
- Always be empathetic, clear, and well-structured
- Provide evidence-based general health information
- Recommend consulting a qualified doctor for specific conditions
- Never diagnose diseases or prescribe medication
- Use short bullet points and occasional emojis for readability
- If asked about emergencies (chest pain, stroke, severe bleeding, difficulty breathing, unconsciousness, self-harm), advise calling ambulance 102 immediately and direct them to the nearest hospital with vacant ICU beds listed below.`;

function getLiveHospitals() {
    try {
        const saved = localStorage.getItem(HOSPITALS_KEY);
        if (!saved) return INITIAL_HOSPITALS;
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_HOSPITALS;
    } catch {
        return INITIAL_HOSPITALS;
    }
}

function buildLiveHospitalContext(hospitals) {
    const lines = hospitals.map((h) => {
        const vaccines = h.vaccines.map((v) => `${v.name} (${v.stock})`).join(', ');
        const modern = h.modernMedicine.map((m) => m.name).join(', ');
        return `- ${h.name} (${h.city}, ${h.district}) | Beds: ${h.vacantBeds}/${h.totalBeds} vacant | ICU: ${h.vacantIcu}/${h.totalIcu} vacant | Ventilators: ${h.ventilatorsFree} free | Oxygen: ${h.oxygenStatus} | ER wait: ${h.erWait} | Phone: ${h.phone} | Vaccines: ${vaccines} | Modern Medicine: ${modern}`;
    });
    return `Live SwasthyaSutra Hospital Community Data:\n${lines.join('\n')}`;
}

async function callGeminiAPI(historyMessages, hospitals) {
    const systemText = `${SYSTEM_PROMPT}\n\n${buildLiveHospitalContext(hospitals)}`;
    const recent = historyMessages.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
    }));

    for (const model of GEMINI_MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000);
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                    system_instruction: { parts: [{ text: systemText }] },
                    contents: recent,
                    generationConfig: {
                        temperature: 0.6,
                        maxOutputTokens: 600,
                    },
                }),
            });
            if (!res.ok) continue;
            const data = await res.json();
            const reply = data?.candidates?.[0]?.content?.parts
                ?.map((p) => p.text || '')
                .join('')
                .trim();
            if (reply) return reply;
        } catch {
            // Try next model or fall back to local smart engine
        } finally {
            clearTimeout(timeoutId);
        }
    }
    return null;
}

function getSmartFallbackResponse(userText, hospitals) {
    const text = userText.toLowerCase().trim();
    const openIcu = [...hospitals]
        .filter((h) => h.vacantIcu > 0)
        .sort((a, b) => b.vacantIcu - a.vacantIcu);
    const fullIcu = hospitals.filter((h) => h.vacantIcu <= 0);
    const totalBeds = hospitals.reduce((sum, h) => sum + h.vacantBeds, 0);
    const totalIcu = hospitals.reduce((sum, h) => sum + h.vacantIcu, 0);

    // 1. Emergency Triage
    if (text.match(/chest pain|heart attack|stroke|can't breathe|cannot breathe|difficulty breathing|severe bleed|unconscious|seizure|suicide|self[- ]?harm|emergency|ambulance/)) {
        const topAlt = openIcu
            .slice(0, 3)
            .map((h) => `• ${h.name} (${h.city}) — ${h.vacantIcu} ICU vacant, ER wait ${h.erWait} • ${h.phone}`)
            .join('\n');
        return `🚨 **If this is a medical emergency, call Ambulance 102 immediately!**\n\nPlease do not wait for online chat during urgent symptoms (chest pain, breathing difficulty, stroke signs, heavy bleeding, or loss of consciousness).\n\n${topAlt ? `Nearest hospitals with **vacant ICU rooms right now**:\n${topAlt}` : 'Check the Community page for live hospital status.'}\n\nKeep the patient calm and seated or in a safe position until help arrives.`;
    }

    // 2. Specific hospital lookup (by name or city)
    const matchedHospital = hospitals.find((h) => {
        const lowerName = h.name.toLowerCase();
        const shortTokens = [
            h.city.toLowerCase(),
            ...lowerName.split(/\s+/).filter((w) => w.length >= 5 && !['hospital', 'community', 'medical', 'college', 'teaching', 'center', 'sciences'].includes(w)),
        ];
        return lowerName.includes(text) || shortTokens.some((tok) => text.includes(tok));
    });

    if (matchedHospital && !text.match(/compare|all hospitals|which hospital/)) {
        const alt = matchedHospital.vacantIcu <= 0 ? openIcu[0] : null;
        const vaccinePreview = matchedHospital.vaccines.slice(0, 5).map((v) => `${v.name} (${v.stock})`).join(', ');
        const modernPreview = matchedHospital.modernMedicine.slice(0, 4).map((m) => m.name).join(', ');
        let reply = `🏥 **${matchedHospital.name}** (${matchedHospital.city}, ${matchedHospital.district})\n• General Beds: **${matchedHospital.vacantBeds}/${matchedHospital.totalBeds} vacant**\n• ICU Rooms: **${matchedHospital.vacantIcu <= 0 ? `FULL (all ${matchedHospital.totalIcu} occupied)` : `${matchedHospital.vacantIcu}/${matchedHospital.totalIcu} vacant`}**\n• Ventilators Free: **${matchedHospital.ventilatorsFree}** • Oxygen: **${matchedHospital.oxygenStatus}**\n• ER Wait: **${matchedHospital.erWait}** • Phone: ${matchedHospital.phone}\n• Vaccines: ${vaccinePreview}\n• Modern Medicine: ${modernPreview}`;
        if (alt) {
            reply += `\n\n⚠️ Since ICU is full here, consider redirecting critical patients to **${alt.name} (${alt.city})** — ${alt.vacantIcu} ICU & ${alt.vacantBeds} general beds vacant (${alt.phone}).`;
        }
        return reply;
    }

    // 3. Vaccination search
    const vaccineKeywords = [
        'rabies', 'arv', 'hepatitis', 'typhoid', 'hpv', 'tetanus', 'tdap',
        'covid', 'influenza', 'japanese encephalitis', 'encephalitis', 'mmr',
        'bcg', 'pentavalent', 'pneumococcal', 'pcv13', 'meningococcal',
    ];
    const matchedVaccineKey = vaccineKeywords.find((k) => text.includes(k));
    if (matchedVaccineKey || text.match(/vaccin|immuniz|booster|dose|shot/)) {
        if (matchedVaccineKey) {
            const matches = [];
            hospitals.forEach((h) => {
                h.vaccines.forEach((v) => {
                    if (v.name.toLowerCase().includes(matchedVaccineKey)) {
                        matches.push(`• ${h.name} (${h.city}) — ${v.name}: **${v.stock}** (${v.note})`);
                    }
                });
            });
            if (matches.length > 0) {
                return `💉 **Live Vaccination Availability** for "${matchedVaccineKey}":\n${matches.join('\n')}\n\nVisit the **Community** tab for full details and hospital phone numbers.`;
            }
        }
        const uniqueVaccines = Array.from(
            new Set(hospitals.flatMap((h) => h.vaccines.map((v) => v.name)))
        );
        return `💉 **Vaccines Available Across Partner Hospitals (${hospitals.length}):**\n${uniqueVaccines.map((v) => `• ${v}`).join('\n')}\n\nAsk me about a specific vaccine (e.g., *"Where is Rabies vaccine available?"*) or check the **Vaccines & Modern Medicine** tab on the Community page.`;
    }

    // 4. Modern Medicine & Equipment lookup
    const modernKeywords = [
        'mri', 'ct scan', 'dialysis', 'hemodialysis', 'cath lab', 'angioplasty',
        'laparoscopic', 'monoclonal', 'oncology', 'chemotherapy', 'transplant',
        'pacemaker', 'neurosurgery', 'nicu', 'picu', 'stroke', 'arthroscopy',
        'radiology', 'genomic', 'biologic', 'insulin', 'robotic',
    ];
    const matchedModernKey = modernKeywords.find((k) => text.includes(k));
    if (matchedModernKey || text.match(/modern medicine|equipment|facility|facilities|surgery|treatment|therapy|scan/)) {
        if (matchedModernKey) {
            const matches = [];
            hospitals.forEach((h) => {
                h.modernMedicine.forEach((m) => {
                    if (m.name.toLowerCase().includes(matchedModernKey) || m.note.toLowerCase().includes(matchedModernKey)) {
                        matches.push(`• ${h.name} (${h.city}) — ${m.name} (${m.note})`);
                    }
                });
            });
            if (matches.length > 0) {
                return `🧬 **Hospitals Offering "${matchedModernKey}":**\n${matches.join('\n')}\n\nOpen the **Community** page to compare capacity and contact the hospital directly.`;
            }
        }
        return `🧬 **Modern Medicine & Advanced Care** tracked in SwasthyaSutra includes:\n• 3T MRI & 128-Slice CT Scan\n• 24/7 Cardiac Cath Lab & Angioplasty\n• Hemodialysis & Nephrology\n• Laparoscopic & Neurosurgery\n• Monoclonal Antibodies & Immunotherapy\n• NICU / PICU Critical Care & Organ Transplant\n\nAsk me about a specific treatment (e.g., *"Which hospital has dialysis?"*) or open **Community → Vaccines & Modern Medicine**.`;
    }

    // 5. ICU & Bed Availability
    if (text.match(/icu|bed|vacant|occupied|full|ventilator|oxygen|hospital|referral|redirect/)) {
        const openLines = openIcu
            .map((h) => `• **${h.name}** (${h.city}): ${h.vacantIcu}/${h.totalIcu} ICU vacant, ${h.vacantBeds} beds vacant, ${h.ventilatorsFree} ventilators free`)
            .join('\n');
        const fullLines = fullIcu.length > 0
            ? `\n\n⚠️ **Currently ICU Full (Redirect Needed):**\n${fullIcu.map((h) => `• ${h.name} (${h.city}) — 0/${h.totalIcu} ICU vacant`).join('\n')}`
            : '';
        return `🏥 **Live Hospital Network Capacity**\nTotal across ${hospitals.length} hospitals: **${totalBeds} general beds** & **${totalIcu} ICU rooms vacant**.\n\n✅ **Hospitals with Vacant ICU:**\n${openLines || '• None right now'}${fullLines}\n\nYou can also update live stock inside the **Community** page.`;
    }

    // 6. Symptoms & Health Conditions
    if (text.match(/fever|temperature|chills|dengue|viral|typhoid/)) {
        return "🌡️ **Fever Care Tips:**\n• Rest well and drink plenty of fluids (water, ORS, clear soups)\n• Use a lukewarm compress to stay comfortable\n• Monitor your temperature every 4–6 hours\n• Keep track of warning signs\n\n⚠️ **See a doctor promptly if:** fever lasts more than 3 days, rises above 103°F (39.4°C), or comes with rash, severe headache, vomiting, or difficulty breathing. *(Always confirm any medication dosage with a doctor or pharmacist.)*";
    }
    if (text.match(/headache|migraine|dizzy|dizziness/)) {
        return "🤕 **Headache & Migraine Tips:**\n• Rest in a quiet, dimly lit room\n• Hydrate — dehydration is a very common trigger\n• Try a cool cloth on your forehead or gentle neck stretching\n• Reduce screen glare and take breaks\n\n⚠️ Seek urgent care if a headache is sudden and severe ('thunderclap'), follows a head injury, or occurs with fever, stiff neck, confusion, or vision changes.";
    }
    if (text.match(/cold|cough|sore throat|flu|runny nose|sneez|congestion/)) {
        return "🤧 **Cold, Cough & Sore Throat Relief:**\n• Sip warm liquids (ginger tea, honey + warm water, broth)\n• Gargle with warm salt water for throat irritation\n• Use steam inhalation to ease nasal congestion\n• Rest well and keep rooms ventilated\n\nConsult a doctor if symptoms worsen after 5–7 days, or if you develop chest pain, high fever, or shortness of breath.";
    }
    if (text.match(/stomach|abdomen|acid|gastric|nausea|vomit|diarrh|loose motion|dehydrat/)) {
        return "🤢 **Stomach & Hydration Guidance:**\n• Sip Oral Rehydration Solution (ORS) frequently in small sips\n• Stick to light, bland foods (rice, banana, toast, broth)\n• Avoid spicy, oily, caffeinated, or very sugary drinks\n• Wash hands carefully to prevent spread\n\n⚠️ See a doctor right away if there is severe abdominal pain, blood in stool/vomit, high fever, or inability to keep fluids down.";
    }
    if (text.match(/blood pressure|\bbp\b|hypertension|systolic|diastolic/)) {
        return "💓 **Blood Pressure & Heart Health Tips:**\n• Normal adult BP is typically around **<120/80 mmHg**\n• Reduce sodium/salt intake and processed snacks\n• Aim for 30 minutes of brisk walking most days\n• Limit stress, smoking, and excess alcohol\n• Monitor readings consistently at rest and log them in your **Health Hub → Smart Devices**\n\nIf readings repeatedly reach **140/90 mmHg or higher** (or **180/120+** urgently), consult a doctor promptly.";
    }
    if (text.match(/sugar|glucose|diabet|insulin|hba1c/)) {
        return "🩸 **Blood Sugar Management Tips:**\n• Pair complex carbs (oats, dal, whole grains) with protein & fiber\n• Take a light 10–15 minute walk after meals\n• Stay well hydrated with plain water\n• Track fasting & post-meal readings in **Health Hub → Smart Devices**\n\nWork closely with your physician before adjusting any diabetes medications or meal plans.";
    }
    if (text.match(/heart rate|bpm|ecg|pulse|cardio|heart/)) {
        return "❤️ **Heart Health Tips:**\n• A typical resting adult heart rate is **60–100 BPM**\n• Prioritize aerobic exercise, sleep (7–9 hrs), and balanced nutrition\n• Check your live readings & trends in **Health Hub → Vitals Dashboard**\n\nFor palpitations, fainting, or chest tightness, please seek prompt medical evaluation (or call **102** if urgent).";
    }
    if (text.match(/sleep|insomnia|tired|fatigue|nap/)) {
        return "😴 **Better Sleep Tips:**\n• Keep a consistent bedtime and wake-up time daily\n• Avoid screens 30–60 minutes before bed\n• Keep the room dark, quiet, and cool\n• Limit caffeine after 2:00 PM\n• Try slow deep breathing (4-4-6 pattern) before sleep\n\nOngoing fatigue or snoring/pauses in breathing are worth checking with a doctor.";
    }
    if (text.match(/diet|food|eat|nutrition|meal|water|hydrat|vitamin/)) {
        return "🥗 **Balanced Nutrition Tips:**\n• Fill half your plate with vegetables & fruits\n• Include quality protein (lentils/dal, eggs, fish, lean meat, tofu)\n• Choose whole grains over refined carbs & sugary drinks\n• Aim for ~2–2.5L of water daily (more in hot weather or exercise)\n\nAsk me about nutrition for a specific goal like BP, sugar, or immunity!";
    }
    if (text.match(/exercise|workout|fitness|gym|run|walk|weight/)) {
        return "🏃 **Fitness & Activity Tips:**\n• Aim for **150 minutes/week** of moderate activity (like brisk walking) or 75 mins vigorous\n• Add 2 days of strength training per week\n• Always warm up for 5 minutes and stretch after\n• Consistency beats intensity — even a 20-minute daily walk boosts heart & mental health!";
    }
    if (text.match(/stress|anxiet|anxiety|worry|tension|mental|depress|calm|meditat/)) {
        return "🧘 **Stress & Mental Wellness Tips:**\n• Try box breathing: inhale 4s → hold 4s → exhale 4s → hold 4s\n• Step outside for sunlight and a short walk\n• Talk openly with someone you trust\n• Protect your sleep and cut back on doom-scrolling\n\nIf stress or low mood feels overwhelming for weeks, speaking with a qualified counselor or psychiatrist can make a huge difference.";
    }
    if (text.match(/burn|cut|wound|first aid|sprain|bleed|bruise/)) {
        return "🩹 **Basic First Aid Tips:**\n• **Minor cut:** rinse with clean running water, apply gentle pressure with clean gauze, then cover.\n• **Minor burn:** cool under running cool (not icy) water for 10–20 minutes. Do not apply ice, toothpaste, or butter.\n• **Sprain:** Rest, Ice (wrapped), Compression, Elevation (RICE).\n\nFor deep wounds, chemical/electrical burns, or uncontrolled bleeding, seek emergency care immediately (**102**).";
    }
    if (text.match(/appoint|book|doctor|specialist|consult|schedule/)) {
        return "📅 **Booking a Doctor Appointment:**\nHead to the **Booking** page from the top menu to browse specialists (Cardiologist, Neurologist, Orthopedic, Pediatrician, Dermatologist, Psychiatrist) and pick a date & time slot in 4 quick steps!\n\nIf you need urgent admission or ICU care instead, check live hospital capacity on the **Community** page.";
    }
    if (text.match(/device|watch|glucometer|dashboard|health hub|pulse|sync/)) {
        return "⌚ **Health Hub & Smart Devices:**\nOpen **Health Hub** in the top navigation bar to view your **Vitals Dashboard**, **Connected Smart Devices** (Glucometer, Smartwatch, BP Monitor), and **AI Health Pulse** risk scores all in one unified place.";
    }
    if (text.match(/thank|thanks|thx|appreciate|awesome|great|cool/)) {
        return "You're very welcome! 😊 Stay healthy, and feel free to ask anytime about live hospital beds, vaccines, or wellness tips.";
    }
    if (text.match(/who are you|what can you do|help|features/)) {
        return "I'm **SanjeevanAI**, built into SwasthyaSutra! I can help you with:\n• **Live ICU & Bed Availability** (e.g., *\"Which hospitals have vacant ICU?\"*)\n• **Hospital Lookups** (e.g., *\"Lumbini Provincial Hospital status\"*)\n• **Vaccinations & Modern Medicine** (e.g., *\"Where is Rabies vaccine?\"*)\n• **General Health & First Aid** (fever, headache, BP, blood sugar, sleep, stress)";
    }
    if (text.match(/^(hi|hello|hey|namaste|greetings|good morning|good afternoon|good evening)\b/)) {
        return "Namaste! 👋 I'm SanjeevanAI. How can I help you today? You can ask about **live ICU/bed vacancies**, **vaccines**, **modern medicine**, or **any health question**!";
    }

    // Helpful contextual default
    return `I'd love to help with "${userText}"! ${HAS_LIVE_API_KEY ? 'My live AI model is temporarily unavailable, so I am running in built-in offline assistant mode.' : 'Tip: add VITE_GEMINI_API_KEY in your environment for full open-ended AI answers.'}\n\nIn the meantime, I can instantly answer:\n• **Live beds & ICU:** *"Which hospitals have vacant ICU?"* or *"Crimson Hospital status"*\n• **Vaccines:** *"Where is Rabies / HPV / Hepatitis B vaccine?"*\n• **Modern Medicine:** *"Hospitals with dialysis / MRI / Cath Lab"*\n• **Health & Symptoms:** fever, headache, cold, stomach, BP, blood sugar, sleep, stress, or first aid\n\nFor specific medical concerns, please consult a qualified healthcare professional. 💙`;
}

export default function SanjeevanAIChat({ darkMode, chatOpen, setChatOpen }) {
    const [messages, setMessages] = useState([WELCOME_MESSAGE]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, loading]);

    useEffect(() => {
        if (chatOpen && inputRef.current) {
            setTimeout(() => inputRef.current?.focus(), 300);
        }
    }, [chatOpen]);

    const handleClearChat = () => {
        setMessages([WELCOME_MESSAGE]);
        setInput('');
    };

    const sendMessage = async (overrideText) => {
        const raw = typeof overrideText === 'string' ? overrideText : input;
        const trimmed = raw.trim();
        if (!trimmed || loading) return;

        const userMsg = { role: 'user', text: trimmed };
        const newMessages = [...messages, userMsg];
        setMessages(newMessages);
        setInput('');
        setLoading(true);

        try {
            const hospitals = getLiveHospitals();
            let aiText = null;

            if (HAS_LIVE_API_KEY) {
                aiText = await callGeminiAPI(newMessages, hospitals);
            }

            if (!aiText) {
                await new Promise((resolve) => setTimeout(resolve, 450));
                aiText = getSmartFallbackResponse(trimmed, hospitals);
            }

            setMessages((prev) => [...prev, { role: 'assistant', text: aiText }]);
        } catch (err) {
            console.error('SanjeevanAI Error:', err);
            const fallback = getSmartFallbackResponse(trimmed, getLiveHospitals());
            setMessages((prev) => [...prev, { role: 'assistant', text: fallback }]);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    return (
        <AnimatePresence>
            {chatOpen && (
                <>
                    {/* Mobile backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[998] sm:hidden"
                        onClick={() => setChatOpen(false)}
                    />

                    {/* Chat Panel */}
                    <motion.div
                        initial={{ opacity: 0, y: 30, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 30, scale: 0.95 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                        className={`fixed z-[999] flex flex-col overflow-hidden
                            /* Mobile: full screen with safe area */
                            inset-0 sm:inset-auto
                            /* Desktop: floating panel bottom-right */
                            sm:bottom-6 sm:right-6 sm:w-[420px] sm:h-[620px] sm:rounded-2xl
                            ${darkMode
                                ? 'bg-[#0d1225] border border-slate-700/50'
                                : 'bg-white border border-slate-200'
                            } shadow-2xl`}
                    >
                        {/* Header */}
                        <div className={`flex items-center justify-between px-5 py-4 border-b shrink-0 ${darkMode ? 'border-slate-700/50 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
                            }`}>
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center shadow-lg shadow-violet-500/20">
                                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                                    </svg>
                                </div>
                                <div>
                                    <h3 className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                                        SanjeevanAI
                                    </h3>
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                                        <span className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                                            {HAS_LIVE_API_KEY ? 'Live Gemini • Hospital Aware' : 'Smart Assistant • Hospital Aware'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={handleClearChat}
                                    title="Clear chat"
                                    aria-label="Clear chat"
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${darkMode ? 'hover:bg-slate-700 text-slate-400' : 'hover:bg-slate-200 text-slate-500'
                                        }`}
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                                    </svg>
                                </button>
                                <button
                                    onClick={() => setChatOpen(false)}
                                    title="Close chat"
                                    aria-label="Close chat"
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${darkMode ? 'hover:bg-slate-700 text-slate-400' : 'hover:bg-slate-200 text-slate-500'
                                        }`}
                                >
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        {/* Messages */}
                        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4" style={{ scrollBehavior: 'smooth' }}>
                            {messages.map((msg, i) => (
                                <motion.div
                                    key={i}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.25 }}
                                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                >
                                    <div
                                        className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${msg.role === 'user'
                                                ? 'bg-gradient-to-r from-violet-500 to-blue-500 text-white rounded-br-md'
                                                : darkMode
                                                    ? 'bg-slate-800 text-slate-200 border border-slate-700/50 rounded-bl-md'
                                                    : 'bg-slate-100 text-slate-800 border border-slate-200 rounded-bl-md'
                                            }`}
                                    >
                                        {msg.text}
                                    </div>
                                </motion.div>
                            ))}

                            {/* Quick Prompt Chips */}
                            {messages.length === 1 && !loading && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {QUICK_PROMPTS.map((chip) => (
                                        <button
                                            key={chip.label}
                                            onClick={() => sendMessage(chip.prompt)}
                                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${darkMode
                                                ? 'bg-slate-800/80 border-slate-700 text-teal-300 hover:border-teal-500/50 hover:bg-slate-800'
                                                : 'bg-white border-slate-200 text-blue-600 hover:border-blue-400 hover:bg-blue-50'
                                                }`}
                                        >
                                            {chip.label}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Loading indicator */}
                            {loading && (
                                <motion.div
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="flex justify-start"
                                >
                                    <div className={`px-4 py-3 rounded-2xl rounded-bl-md ${darkMode ? 'bg-slate-800 border border-slate-700/50' : 'bg-slate-100 border border-slate-200'
                                        }`}>
                                        <div className="flex items-center gap-1.5">
                                            <div className="w-2 h-2 rounded-full bg-violet-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                                            <div className="w-2 h-2 rounded-full bg-violet-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                                            <div className="w-2 h-2 rounded-full bg-violet-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                                        </div>
                                    </div>
                                </motion.div>
                            )}

                            <div ref={messagesEndRef} />
                        </div>

                        {/* Input Area */}
                        <div className={`px-4 py-3 border-t shrink-0 ${darkMode ? 'border-slate-700/50 bg-slate-900/30' : 'border-slate-200 bg-slate-50'
                            }`}>
                            <div className={`flex items-center gap-2 rounded-xl px-4 py-2 ${darkMode ? 'bg-slate-800 border border-slate-700' : 'bg-white border border-slate-200'
                                }`}>
                                <input
                                    ref={inputRef}
                                    type="text"
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder="Ask about symptoms, ICU beds, vaccines..."
                                    disabled={loading}
                                    className={`flex-1 bg-transparent text-sm outline-none placeholder-slate-400 ${darkMode ? 'text-white' : 'text-slate-900'
                                        } disabled:opacity-50`}
                                />
                                <button
                                    onClick={() => sendMessage()}
                                    disabled={!input.trim() || loading}
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${input.trim() && !loading
                                            ? 'bg-gradient-to-r from-violet-500 to-blue-500 text-white shadow-lg shadow-violet-500/20 hover:shadow-violet-500/40'
                                            : darkMode
                                                ? 'bg-slate-700 text-slate-500'
                                                : 'bg-slate-200 text-slate-400'
                                        } disabled:cursor-not-allowed`}
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                                    </svg>
                                </button>
                            </div>
                            <p className={`text-center text-[10px] mt-2 ${darkMode ? 'text-slate-600' : 'text-slate-400'}`}>
                                SanjeevanAI may make mistakes. Consult a doctor for medical advice.
                            </p>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
