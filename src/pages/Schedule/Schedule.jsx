import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import html2canvas from 'html2canvas';
import {
    Calendar,
    Download,
    Clock,
    MapPin,
    X,
    ChevronDown,
    Image as ImageIcon,
    FileText,
    ExternalLink,
    User as UserIcon,
    Users,
    Loader2,
    Plus,
    LayoutGrid,
    List,
    CheckCircle2,
    AlertCircle,
    AlertTriangle,
    BookOpen,
    Sparkles,
    ArrowUpRight,
    RefreshCw,
    Search,
    Trash2,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { normalizeScheduleBlocks } from '../../context/PensumContext';

const WEEK_DAYS = [
    { index: 1, label: 'Lunes', short: 'Lun' },
    { index: 2, label: 'Martes', short: 'Mar' },
    { index: 3, label: 'Miércoles', short: 'Mié' },
    { index: 4, label: 'Jueves', short: 'Jue' },
    { index: 5, label: 'Viernes', short: 'Vie' },
    { index: 6, label: 'Sábado', short: 'Sáb' },
];

const HOUR_ROW_HEIGHT = 64; // px por hora en la grilla proporcional
const MAX_MOCKUP_CREDITS = 25;

const timeToMinutes = (hhmm = '08:00') => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

const formatHoursCount = (hours) => {
    const rounded = Math.round(hours * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
};

const extractBlobApiError = async (err, fallback) => {
    const rawData = err?.response?.data;
    if (rawData instanceof Blob) {
        try {
            const text = await rawData.text();
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed.message)) return parsed.message.join(' · ');
            if (typeof parsed.message === 'string') return parsed.message;
        } catch {
            return fallback;
        }
    }
    return extractApiError(err, fallback);
};

const Schedule = () => {
    const { user } = useAuth();
    const { theme } = useTheme();
    const navigate = useNavigate();

    const userRole = String(user?.role || 'STUDENT').toUpperCase();
    const isTeacher = userRole === 'TEACHER';

    const scheduleRef = useRef(null);
    const exportMenuRef = useRef(null);

    // Estado de horario oficial (Estudiante inscrito o Docente)
    const [academicTerm, setAcademicTerm] = useState(null);
    const [officialSections, setOfficialSections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [noActiveTermMsg, setNoActiveTermMsg] = useState('');

    // Estado de Maqueta / Simulador (solo STUDENT sin inscripción activa aún)
    const [availableSections, setAvailableSections] = useState([]);
    const [isAlreadyEnrolled, setIsAlreadyEnrolled] = useState(false);
    const [mockupMode, setMockupMode] = useState(false);
    const [mockupSelected, setMockupSelected] = useState({}); // { [subjectId]: formattedSection }
    const [mockupSearch, setMockupSearch] = useState('');
    const [mockupSemesterFilter, setMockupSemesterFilter] = useState('ALL');

    // UI y exportación
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'agenda'
    const [selectedEntry, setSelectedEntry] = useState(null);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [exportBusy, setExportBusy] = useState(''); // '' | 'pdf' | 'preview' | 'png'
    const [feedback, setFeedback] = useState(null);

    const showFeedback = useCallback((type, text) => {
        setFeedback({ type, text });
    }, []);

    useEffect(() => {
        if (!feedback) return;
        const timer = setTimeout(() => setFeedback(null), 6000);
        return () => clearTimeout(timer);
    }, [feedback]);

    // Cerrar menú de exportación al hacer clic fuera
    useEffect(() => {
        if (!showExportMenu) return undefined;
        const handleClickOutside = (e) => {
            if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
                setShowExportMenu(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showExportMenu]);

    const fetchScheduleData = useCallback(async () => {
        setLoading(true);
        setNoActiveTermMsg('');
        try {
            if (isTeacher) {
                const { data } = await nautilusApi.get('/schedules/teacher/me');
                setAcademicTerm(data?.academicTerm || null);
                setOfficialSections(Array.isArray(data?.sections) ? data.sections : []);
                setAvailableSections([]);
                setMockupMode(false);
            } else {
                const { data: enrolledRes } = await nautilusApi.get('/schedules/student/enrolled');
                const enrolledList = Array.isArray(enrolledRes?.sections)
                    ? enrolledRes.sections
                    : [];
                setAcademicTerm(enrolledRes?.academicTerm || null);
                setOfficialSections(enrolledList);

                if (enrolledList.length > 0) {
                    setIsAlreadyEnrolled(true);
                    setAvailableSections([]);
                    setMockupMode(false);
                } else {
                    // Consultar oferta elegible para habilitar la Maqueta de Horario
                    const { data: availRes } = await nautilusApi.get(
                        '/schedules/student/available'
                    );
                    const availList = Array.isArray(availRes?.sections) ? availRes.sections : [];
                    const already = Boolean(availRes?.isAlreadyEnrolled);
                    setIsAlreadyEnrolled(already);
                    setAvailableSections(availList);
                    setMockupMode(!already && availList.length > 0);
                }
            }
        } catch (err) {
            if (err?.response?.status === 404) {
                setNoActiveTermMsg(
                    extractApiError(err, 'Actualmente no existe un período académico activo.')
                );
                setAcademicTerm(null);
                setOfficialSections([]);
                setAvailableSections([]);
            } else {
                showFeedback(
                    'error',
                    extractApiError(err, 'No se pudo cargar el horario académico.')
                );
            }
        } finally {
            setLoading(false);
        }
    }, [isTeacher, showFeedback]);

    useEffect(() => {
        fetchScheduleData();
    }, [fetchScheduleData]);

    // Secciones activas a renderizar (oficiales o las elegidas en el simulador)
    const activeSections = useMemo(() => {
        if (!isTeacher && mockupMode) {
            return Object.values(mockupSelected);
        }
        return officialSections;
    }, [isTeacher, mockupMode, mockupSelected, officialSections]);

    // Aplanar bloques de horario con coordenadas exactas
    const scheduleBlocksFlat = useMemo(() => {
        const entries = [];
        activeSections.forEach((sec) => {
            const blocks = normalizeScheduleBlocks(sec.blocks || []);
            blocks.forEach((block) => {
                const startMin = timeToMinutes(block.startTime);
                const endMin = Math.max(startMin + 30, timeToMinutes(block.endTime));
                entries.push({
                    blockKey: `${sec.sectionId}-${block.id}`,
                    section: sec,
                    block,
                    dayIndex: block.dayIndex,
                    dayLabel: block.dayLabel,
                    dayShort: block.dayShort,
                    startTime: block.startTime,
                    endTime: block.endTime,
                    classroom: block.classroom,
                    startMin,
                    endMin,
                    durationHours: (endMin - startMin) / 60,
                    colorHex: sec.colorHex || '#3B82F6',
                });
            });
        });
        return entries.sort((a, b) => a.dayIndex - b.dayIndex || a.startMin - b.startMin);
    }, [activeSections]);

    // Detección de choques de horario entre los bloques visibles
    const { conflictKeys, conflictMessages } = useMemo(() => {
        const keys = new Set();
        const messages = [];

        for (let i = 0; i < scheduleBlocksFlat.length; i += 1) {
            for (let j = i + 1; j < scheduleBlocksFlat.length; j += 1) {
                const a = scheduleBlocksFlat[i];
                const b = scheduleBlocksFlat[j];
                if (
                    a.dayIndex === b.dayIndex &&
                    a.section.sectionId !== b.section.sectionId &&
                    a.startMin < b.endMin &&
                    b.startMin < a.endMin
                ) {
                    keys.add(a.blockKey);
                    keys.add(b.blockKey);
                    messages.push(
                        `${a.dayLabel}: ${a.section.subject?.code} (Sec. ${a.section.sectionCode}, ${a.startTime}–${a.endTime}) choca con ${b.section.subject?.code} (Sec. ${b.section.sectionCode}, ${b.startTime}–${b.endTime}).`
                    );
                }
            }
        }

        return { conflictKeys: keys, conflictMessages: messages };
    }, [scheduleBlocksFlat]);

    // Rango horario dinámico de la grilla (mínimo 07:00–19:00, se expande hasta 22:00 si hay nocturno)
    const { startHour, displayHours } = useMemo(() => {
        let minH = 7;
        let maxH = 19;

        scheduleBlocksFlat.forEach((entry) => {
            const sH = Math.floor(entry.startMin / 60);
            const eH = Math.ceil(entry.endMin / 60);
            if (sH < minH) minH = Math.max(6, sH);
            if (eH > maxH) maxH = Math.min(22, eH);
        });

        const hours = [];
        for (let h = minH; h < maxH; h += 1) {
            hours.push(h);
        }
        return { startHour: minH, displayHours: hours };
    }, [scheduleBlocksFlat]);

    // Métricas ejecutivas
    const summaryStats = useMemo(() => {
        const totalCredits = activeSections.reduce(
            (acc, s) => acc + Number(s.subject?.credits || 0),
            0
        );
        const totalStudents = activeSections.reduce(
            (acc, s) => acc + Number(s.enrolledCount || 0),
            0
        );
        const totalHours = scheduleBlocksFlat.reduce((acc, e) => acc + e.durationHours, 0);
        const uniqueDays = new Set(scheduleBlocksFlat.map((e) => e.dayIndex)).size;

        return {
            sectionsCount: activeSections.length,
            totalCredits,
            totalStudents,
            totalHours,
            uniqueDays,
            conflictsCount: conflictMessages.length,
        };
    }, [activeSections, scheduleBlocksFlat, conflictMessages.length]);

    // Agrupar oferta elegible por asignatura para el panel lateral de Maqueta
    const mockupCatalogGrouped = useMemo(() => {
        const map = new Map();
        availableSections.forEach((sec) => {
            const subj = sec.subject;
            if (!subj) return;
            if (!map.has(subj.id)) {
                map.set(subj.id, { subject: subj, sections: [] });
            }
            map.get(subj.id).sections.push(sec);
        });

        const q = mockupSearch.trim().toLowerCase();
        return Array.from(map.values())
            .filter(({ subject }) => {
                if (
                    mockupSemesterFilter !== 'ALL' &&
                    Number(subject.semester) !== Number(mockupSemesterFilter)
                ) {
                    return false;
                }
                if (!q) return true;
                return (
                    (subject.code || '').toLowerCase().includes(q) ||
                    (subject.name || '').toLowerCase().includes(q)
                );
            })
            .sort(
                (a, b) =>
                    a.subject.semester - b.subject.semester ||
                    a.subject.code.localeCompare(b.subject.code)
            );
    }, [availableSections, mockupSearch, mockupSemesterFilter]);

    const mockupSemesters = useMemo(() => {
        const set = new Set(
            availableSections.map((s) => Number(s.subject?.semester || 1))
        );
        return Array.from(set).sort((a, b) => a - b);
    }, [availableSections]);

    const handleToggleMockupSection = (sec) => {
        const subjId = sec.subject?.id;
        if (!subjId) return;

        setMockupSelected((prev) => {
            const existing = prev[subjId];
            if (existing && existing.sectionId === sec.sectionId) {
                const next = { ...prev };
                delete next[subjId];
                return next;
            }

            if (!existing) {
                const currentUc = Object.values(prev).reduce(
                    (acc, item) => acc + Number(item.subject?.credits || 0),
                    0
                );
                const nextUc = currentUc + Number(sec.subject?.credits || 0);
                if (nextUc > MAX_MOCKUP_CREDITS) {
                    showFeedback(
                        'error',
                        `Superas el límite reglamentario de ${MAX_MOCKUP_CREDITS} UC en la maqueta (${nextUc} UC).`
                    );
                    return prev;
                }
            }

            return { ...prev, [subjId]: sec };
        });
    };

    // --- EXPORTACIONES (PDF OFICIAL DEL SERVIDOR + PNG HD) ---

    const handleOfficialPdf = async (mode = 'download') => {
        setShowExportMenu(false);
        setExportBusy(mode === 'preview' ? 'preview' : 'pdf');
        const endpoint = isTeacher
            ? '/schedules/teacher/me/pdf'
            : '/schedules/student/enrolled/pdf';

        try {
            const response = await nautilusApi.get(endpoint, { responseType: 'blob' });
            const pdfBlob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(pdfBlob);
            const safeTerm = (academicTerm?.name || 'UMC').replace(/\s+/g, '_');
            const filename = isTeacher
                ? `horario_docente_${user?.nationalId || 'UMC'}_${safeTerm}.pdf`
                : `horario_estudiante_${user?.nationalId || 'UMC'}_${safeTerm}.pdf`;

            if (mode === 'preview') {
                window.open(url, '_blank', 'noopener,noreferrer');
                setTimeout(() => window.URL.revokeObjectURL(url), 60000);
            } else {
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', filename);
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.URL.revokeObjectURL(url);
                showFeedback('success', `PDF oficial descargado: ${filename}`);
            }
        } catch (err) {
            const msg = await extractBlobApiError(
                err,
                'No se pudo generar el PDF oficial del horario.'
            );
            showFeedback('error', msg);
        } finally {
            setExportBusy('');
        }
    };

    const handleExportPng = async () => {
        if (!scheduleRef.current) return;
        setShowExportMenu(false);
        setExportBusy('png');
        try {
            const canvas = await html2canvas(scheduleRef.current, {
                scale: 2,
                useCORS: true,
                backgroundColor: theme === 'dark' ? '#112250' : '#F5F4F0',
            });
            const link = document.createElement('a');
            link.download = `horario_${mockupMode ? 'maqueta_' : ''}${user?.code || 'UMC'}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
            showFeedback('success', 'Imagen PNG HD exportada correctamente.');
        } catch {
            showFeedback('error', 'No se pudo exportar la captura en PNG.');
        } finally {
            setExportBusy('');
        }
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto py-20 flex flex-col items-center justify-center gap-3">
                <Loader2 size={28} className="animate-spin theme-text-accent" />
                <p className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                    Cargando horario académico...
                </p>
            </div>
        );
    }

    const canDownloadOfficialPdf = !mockupMode && officialSections.length > 0;
    const totalGridHeight = displayHours.length * HOUR_ROW_HEIGHT;

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-12 w-full">
            {/* 1. Cabecera Ejecutiva (z-40 para que el menú desplegable flote por encima de la grilla) */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 relative z-40">
                <div>
                    <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
                        <span className="glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.2em] theme-text-accent inline-flex items-center gap-1.5">
                            <Sparkles size={11} />
                            <span>
                                {isTeacher
                                    ? 'Horario Docente • UMC'
                                    : mockupMode
                                        ? 'Simulador de Maqueta • UMC'
                                        : 'Horario Oficial • UMC'}
                            </span>
                        </span>
                        {academicTerm && (
                            <span className="glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-widest text-emerald-400">
                                Período {academicTerm.name}
                            </span>
                        )}
                    </div>

                    <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary flex items-center gap-3 tracking-tight">
                        <Calendar className="theme-text-accent shrink-0" size={26} />
                        <span>
                            {isTeacher
                                ? 'Mi Horario de Cátedras'
                                : mockupMode
                                    ? 'Planificador de Maqueta'
                                    : 'Mi Horario de Clases'}
                        </span>
                    </h2>
                    <p className="theme-text-secondary font-normal text-xs sm:text-sm mt-1">
                        {isTeacher
                            ? 'Consulta tus bloques asignados del período activo y descarga el PDF oficial UMC.'
                            : mockupMode
                                ? 'Prueba combinaciones de secciones elegibles antes de formalizar tu inscripción única (sin choques y hasta 25 UC).'
                                : 'Visualiza tus bloques semanales en grilla o agenda y exporta tu comprobante oficial en PDF.'}
                    </p>
                </div>

                {/* Controles: Vista Grilla/Agenda, Refrescar y Menú Descarga */}
                <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-end">
                    <div className="glass-pill p-1 rounded-xl flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`px-3 py-1.5 rounded-lg text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                                viewMode === 'grid'
                                    ? 'apple-btn-primary'
                                    : 'theme-text-secondary hover:theme-text-primary'
                            }`}
                        >
                            <LayoutGrid size={13} />
                            <span>Grilla</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('agenda')}
                            className={`px-3 py-1.5 rounded-lg text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                                viewMode === 'agenda'
                                    ? 'apple-btn-primary'
                                    : 'theme-text-secondary hover:theme-text-primary'
                            }`}
                        >
                            <List size={13} />
                            <span>Agenda</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={fetchScheduleData}
                        className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                        title="Recargar horario"
                    >
                        <RefreshCw size={15} />
                    </button>

                    {activeSections.length > 0 && (
                        <div className="relative" ref={exportMenuRef}>
                            <button
                                type="button"
                                disabled={Boolean(exportBusy)}
                                onClick={() => setShowExportMenu((prev) => !prev)}
                                className="apple-btn-primary px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {exportBusy ? (
                                    <Loader2 size={15} className="animate-spin" />
                                ) : (
                                    <Download size={15} />
                                )}
                                <span>{exportBusy ? 'Exportando...' : 'Exportar'}</span>
                                <ChevronDown size={14} />
                            </button>

                            {showExportMenu && (
                                <div className="absolute right-0 mt-2 w-60 nautilus-modal rounded-2xl p-2 space-y-1 z-[100]">
                                    {canDownloadOfficialPdf && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => handleOfficialPdf('download')}
                                                className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs theme-text-primary hover:bg-current/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                                            >
                                                <FileText
                                                    size={15}
                                                    className="theme-text-accent shrink-0"
                                                />
                                                <div>
                                                    <p className="font-semibold">PDF Oficial UMC</p>
                                                    <p className="text-[10px] theme-text-secondary font-normal">
                                                        Grilla de 17 bloques + resumen
                                                    </p>
                                                </div>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => handleOfficialPdf('preview')}
                                                className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs theme-text-primary hover:bg-current/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                                            >
                                                <ExternalLink
                                                    size={15}
                                                    className="theme-text-accent shrink-0"
                                                />
                                                <div>
                                                    <p className="font-semibold">Vista Previa PDF</p>
                                                    <p className="text-[10px] theme-text-secondary font-normal">
                                                        Abrir en nueva pestaña
                                                    </p>
                                                </div>
                                            </button>
                                        </>
                                    )}

                                    <button
                                        type="button"
                                        onClick={handleExportPng}
                                        className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs theme-text-primary hover:bg-current/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                                    >
                                        <ImageIcon
                                            size={15}
                                            className="text-emerald-400 shrink-0"
                                        />
                                        <div>
                                            <p className="font-semibold">Imagen PNG HD (2x)</p>
                                            <p className="text-[10px] theme-text-secondary font-normal">
                                                Captura visual de la vista actual
                                            </p>
                                        </div>
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Banner de Feedback */}
            {feedback && (
                <div
                    className={`glass-panel rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3 border ${
                        feedback.type === 'success'
                            ? 'border-emerald-400/40 bg-emerald-500/10'
                            : 'border-rose-400/40 bg-rose-500/10'
                    }`}
                >
                    <div className="flex items-center gap-3 text-xs theme-text-primary">
                        {feedback.type === 'success' ? (
                            <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                        ) : (
                            <AlertCircle size={18} className="text-rose-400 shrink-0" />
                        )}
                        <span>{feedback.text}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setFeedback(null)}
                        className="apple-btn-glass w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Estado: Sin Período Activo */}
            {noActiveTermMsg ? (
                <div className="glass-panel rounded-[2.25rem] p-12 text-center space-y-3">
                    <Calendar size={42} className="mx-auto theme-text-accent opacity-60" />
                    <h3 className="text-lg font-semibold theme-text-primary">
                        Sin período académico activo
                    </h3>
                    <p className="text-xs theme-text-secondary font-normal max-w-md mx-auto">
                        {noActiveTermMsg}
                    </p>
                </div>
            ) : !mockupMode && officialSections.length === 0 ? (
                <div className="glass-panel rounded-[2.25rem] p-12 text-center space-y-4">
                    <BookOpen size={46} className="mx-auto theme-text-accent opacity-60" />
                    <div>
                        <h3 className="text-lg font-semibold theme-text-primary">
                            {isTeacher
                                ? 'No tienes secciones asignadas en este período'
                                : isAlreadyEnrolled
                                    ? 'No tienes materias activas actualmente'
                                    : 'No hay secciones disponibles para planificar'}
                        </h3>
                        <p className="text-xs theme-text-secondary font-normal mt-1 max-w-md mx-auto">
                            {isTeacher
                                ? 'Cuando Control de Estudios te asigne cátedras en el semestre activo, tu horario aparecerá aquí automáticamente.'
                                : 'Revisa la oferta disponible en Inscripciones cuando se habiliten las secciones de tu carrera.'}
                        </p>
                    </div>
                    {!isTeacher && (
                        <Link
                            to="/app/inscripciones"
                            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-xs uppercase tracking-wider"
                        >
                            <Plus size={15} />
                            <span>Ir a Inscripciones</span>
                        </Link>
                    )}
                </div>
            ) : (
                <>
                    {/* 2. Banda de Resumen Ejecutivo */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="apple-card p-5 rounded-2xl">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                {isTeacher
                                    ? 'Secciones Asignadas'
                                    : mockupMode
                                        ? 'Maqueta (UC)'
                                        : 'Asignaturas Inscritas'}
                            </p>
                            <p className="text-2xl font-semibold theme-text-primary mt-1">
                                {summaryStats.sectionsCount}
                                {!isTeacher && (
                                    <span className="text-xs font-normal theme-text-accent ml-2">
                                        {mockupMode
                                            ? `${summaryStats.totalCredits} / ${MAX_MOCKUP_CREDITS} UC`
                                            : `${summaryStats.totalCredits} UC`}
                                    </span>
                                )}
                            </p>
                        </div>

                        <div className="apple-card p-5 rounded-2xl">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                {isTeacher ? 'Estudiantes Totales' : 'Carga Horaria'}
                            </p>
                            <p className="text-2xl font-semibold theme-text-primary mt-1">
                                {isTeacher
                                    ? summaryStats.totalStudents
                                    : formatHoursCount(summaryStats.totalHours)}
                                <span className="text-xs font-normal theme-text-secondary ml-1.5">
                                    {isTeacher ? 'inscritos' : '/ semana'}
                                </span>
                            </p>
                        </div>

                        <div className="apple-card p-5 rounded-2xl">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                {isTeacher ? 'Horas Semanales' : 'Días con Clases'}
                            </p>
                            <p className="text-2xl font-semibold theme-text-primary mt-1">
                                {isTeacher
                                    ? formatHoursCount(summaryStats.totalHours)
                                    : summaryStats.uniqueDays}
                                <span className="text-xs font-normal theme-text-secondary ml-1.5">
                                    {isTeacher ? `(${summaryStats.uniqueDays} días)` : 'días'}
                                </span>
                            </p>
                        </div>

                        <div
                            className={`apple-card p-5 rounded-2xl border ${
                                summaryStats.conflictsCount > 0
                                    ? 'border-rose-400/40 bg-rose-500/10'
                                    : 'border-emerald-400/30 bg-emerald-500/5'
                            }`}
                        >
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Estado de Bloques
                            </p>
                            <p
                                className={`text-sm font-semibold mt-2 flex items-center gap-1.5 ${
                                    summaryStats.conflictsCount > 0
                                        ? 'text-rose-300'
                                        : 'text-emerald-400'
                                }`}
                            >
                                {summaryStats.conflictsCount > 0 ? (
                                    <>
                                        <AlertTriangle size={16} />
                                        <span>{summaryStats.conflictsCount} Choque(s)</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 size={16} />
                                        <span>Sin Choques</span>
                                    </>
                                )}
                            </p>
                        </div>
                    </div>

                    {/* Alertas de choques en Maqueta */}
                    {conflictMessages.length > 0 && (
                        <div className="glass-panel rounded-2xl p-4 border border-rose-400/40 bg-rose-500/10 space-y-1.5">
                            <p className="text-xs font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-2">
                                <AlertTriangle size={15} />
                                <span>Choques de horario detectados</span>
                            </p>
                            {conflictMessages.map((msg, idx) => (
                                <p key={idx} className="text-xs theme-text-primary font-normal">
                                    • {msg}
                                </p>
                            ))}
                        </div>
                    )}

                    {/* 3. Panel de Maqueta (solo cuando STUDENT aún no está inscrito) */}
                    {mockupMode && (
                        <div className="glass-panel rounded-[2.25rem] p-5 md:p-6 space-y-4">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div>
                                    <h3 className="text-sm font-semibold uppercase tracking-wider theme-text-primary">
                                        Oferta Elegible para Maqueta ({mockupCatalogGrouped.length}{' '}
                                        materias)
                                    </h3>
                                    <p className="text-xs theme-text-secondary font-normal mt-0.5">
                                        Haz clic en una sección para añadirla o quitarla de tu borrador. Cuando tengas tu combinación ideal, formalízala en Inscripción.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {Object.keys(mockupSelected).length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setMockupSelected({})}
                                            className="apple-btn-glass px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider text-rose-300 flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <Trash2 size={13} />
                                            <span>Limpiar</span>
                                        </button>
                                    )}
                                    <Link
                                        to="/app/inscripciones"
                                        className="apple-btn-primary px-4 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5"
                                    >
                                        <span>Ir a Inscripción</span>
                                        <ArrowUpRight size={14} />
                                    </Link>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2.5">
                                <div className="flex-1 relative">
                                    <Search
                                        size={15}
                                        className="absolute left-3.5 top-1/2 -translate-y-1/2 theme-text-secondary"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Filtrar asignatura por código o nombre..."
                                        className="nautilus-input w-full pl-10 pr-4 py-2.5 rounded-xl text-xs outline-none"
                                        value={mockupSearch}
                                        onChange={(e) => setMockupSearch(e.target.value)}
                                    />
                                </div>
                                <select
                                    className="nautilus-input sm:w-48 px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
                                    value={mockupSemesterFilter}
                                    onChange={(e) => setMockupSemesterFilter(e.target.value)}
                                >
                                    <option value="ALL" className="bg-[#112250] text-[#F5F4F0]">
                                        Todos los semestres
                                    </option>
                                    {mockupSemesters.map((s) => (
                                        <option
                                            key={s}
                                            value={s}
                                            className="bg-[#112250] text-[#F5F4F0]"
                                        >
                                            Semestre {s}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                                {mockupCatalogGrouped.map(({ subject, sections }) => {
                                    const chosen = mockupSelected[subject.id];
                                    return (
                                        <div
                                            key={subject.id}
                                            className={`apple-card rounded-2xl p-4 space-y-2.5 border ${
                                                chosen
                                                    ? 'border-emerald-400/50 bg-emerald-500/5'
                                                    : 'border-current/10'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="glass-pill text-[10px] px-2 py-0.5 rounded-md theme-text-accent font-semibold">
                                                    {subject.code}
                                                </span>
                                                <span className="text-[10px] theme-text-secondary">
                                                    S{subject.semester} · {subject.credits} UC
                                                </span>
                                            </div>
                                            <p className="text-xs font-semibold theme-text-primary leading-snug line-clamp-1">
                                                {subject.name}
                                            </p>
                                            <div className="flex flex-wrap gap-1.5 pt-1">
                                                {sections.map((sec) => {
                                                    const isSelected =
                                                        chosen?.sectionId === sec.sectionId;
                                                    const seatsLeft = Math.max(
                                                        0,
                                                        (sec.capacity || 0) -
                                                            (sec.enrolledCount || 0)
                                                    );
                                                    return (
                                                        <button
                                                            key={sec.sectionId}
                                                            type="button"
                                                            onClick={() =>
                                                                handleToggleMockupSection(sec)
                                                            }
                                                            className={`px-2.5 py-1 rounded-lg text-[10px] uppercase tracking-wider cursor-pointer transition-all flex items-center gap-1 ${
                                                                isSelected
                                                                    ? 'apple-btn-primary'
                                                                    : 'glass-pill theme-text-secondary hover:theme-text-primary'
                                                            }`}
                                                            title={`${
                                                                sec.teacher?.fullName ||
                                                                'Docente por asignar'
                                                            } · ${seatsLeft} cupos disp.`}
                                                        >
                                                            <span
                                                                className="w-2 h-2 rounded-full"
                                                                style={{
                                                                    backgroundColor:
                                                                        sec.colorHex || '#3B82F6',
                                                                }}
                                                            />
                                                            <span>Sec. {sec.sectionCode}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* 4. Contenedor del Horario (Grilla o Agenda — capturable en PNG) */}
                    <div
                        ref={scheduleRef}
                        className="glass-panel rounded-[2.25rem] p-4 md:p-6 relative z-10 overflow-hidden"
                    >
                        {activeSections.length === 0 ? (
                            <div className="py-16 text-center space-y-2">
                                <Calendar
                                    size={38}
                                    className="mx-auto theme-text-accent opacity-50"
                                />
                                <p className="text-sm font-semibold theme-text-primary">
                                    Selecciona secciones arriba para armar tu maqueta
                                </p>
                                <p className="text-xs theme-text-secondary font-normal">
                                    Los bloques horarios aparecerán en tiempo real sobre la grilla semanal.
                                </p>
                            </div>
                        ) : viewMode === 'grid' ? (
                            /* --- VISTA GRILLA SEMANAL PROPORCIONAL --- */
                            <div className="overflow-x-auto custom-scrollbar">
                                <div className="min-w-[820px]">
                                    {/* Encabezado de Días */}
                                    <div className="grid grid-cols-[72px_repeat(6,minmax(0,1fr))] border-b border-current/15 pb-3 mb-2">
                                        <div className="text-[10px] uppercase tracking-widest theme-text-secondary text-center self-center">
                                            Hora
                                        </div>
                                        {WEEK_DAYS.map((day) => (
                                            <div
                                                key={day.index}
                                                className="text-xs uppercase tracking-widest theme-text-primary text-center font-semibold"
                                            >
                                                {day.label}
                                            </div>
                                        ))}
                                    </div>

                                    {/* Cuerpo de la Grilla */}
                                    <div
                                        className="grid grid-cols-[72px_repeat(6,minmax(0,1fr))] relative"
                                        style={{ height: `${totalGridHeight}px` }}
                                    >
                                        {/* Columna de Horas */}
                                        <div className="relative border-r border-current/10">
                                            {displayHours.map((hour, idx) => (
                                                <div
                                                    key={hour}
                                                    style={{
                                                        top: `${idx * HOUR_ROW_HEIGHT}px`,
                                                        height: `${HOUR_ROW_HEIGHT}px`,
                                                    }}
                                                    className="absolute left-0 right-0 pr-2.5 pt-1 text-right text-[11px] theme-text-secondary font-normal border-t border-current/10"
                                                >
                                                    {`${String(hour).padStart(2, '0')}:00`}
                                                </div>
                                            ))}
                                        </div>

                                        {/* Columnas por Día */}
                                        {WEEK_DAYS.map((day) => {
                                            const dayBlocks = scheduleBlocksFlat.filter(
                                                (b) => b.dayIndex === day.index
                                            );

                                            return (
                                                <div
                                                    key={day.index}
                                                    className="relative border-r border-current/10 last:border-r-0"
                                                >
                                                    {/* Líneas horizontales por hora */}
                                                    {displayHours.map((hour, idx) => (
                                                        <div
                                                            key={hour}
                                                            style={{
                                                                top: `${idx * HOUR_ROW_HEIGHT}px`,
                                                                height: `${HOUR_ROW_HEIGHT}px`,
                                                            }}
                                                            className="absolute left-0 right-0 border-t border-current/10 pointer-events-none"
                                                        />
                                                    ))}

                                                    {/* Bloques de clase */}
                                                    {dayBlocks.map((entry) => {
                                                        const topPx =
                                                            ((entry.startMin - startHour * 60) /
                                                                60) *
                                                            HOUR_ROW_HEIGHT;
                                                        const heightPx = Math.max(
                                                            38,
                                                            ((entry.endMin - entry.startMin) / 60) *
                                                                HOUR_ROW_HEIGHT -
                                                                4
                                                        );
                                                        const hasConflict = conflictKeys.has(
                                                            entry.blockKey
                                                        );

                                                        return (
                                                            <button
                                                                key={entry.blockKey}
                                                                type="button"
                                                                onClick={() =>
                                                                    setSelectedEntry(entry)
                                                                }
                                                                style={{
                                                                    top: `${topPx + 2}px`,
                                                                    height: `${heightPx}px`,
                                                                    borderLeftColor: hasConflict
                                                                        ? '#FB7185'
                                                                        : entry.colorHex,
                                                                    backgroundColor: hasConflict
                                                                        ? 'rgba(244, 63, 94, 0.24)'
                                                                        : `${entry.colorHex}26`,
                                                                }}
                                                                className={`absolute left-1 right-1 rounded-xl border border-current/15 border-l-4 px-2 py-1.5 text-left overflow-hidden flex flex-col justify-between cursor-pointer transition-transform hover:scale-[1.02] hover:z-20 shadow-sm ${
                                                                    hasConflict
                                                                        ? 'ring-1 ring-rose-400'
                                                                        : ''
                                                                }`}
                                                            >
                                                                <div className="min-w-0">
                                                                    <div className="flex items-center justify-between gap-1">
                                                                        <span className="text-[10px] font-semibold theme-text-primary truncate">
                                                                            {
                                                                                entry.section
                                                                                    .subject?.code
                                                                            }
                                                                        </span>
                                                                        <span className="text-[9px] theme-text-secondary shrink-0">
                                                                            {
                                                                                entry.section
                                                                                    .sectionCode
                                                                            }
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-[10px] theme-text-primary font-normal leading-tight line-clamp-2 mt-0.5">
                                                                        {entry.section.subject?.name}
                                                                    </p>
                                                                </div>

                                                                <div className="flex items-center justify-between gap-1 text-[9px] theme-text-secondary mt-0.5">
                                                                    <span className="truncate">
                                                                        {entry.startTime}–
                                                                        {entry.endTime}
                                                                    </span>
                                                                    <span className="truncate max-w-[65px] theme-text-accent font-medium">
                                                                        {entry.classroom}
                                                                    </span>
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            /* --- VISTA AGENDA POR DÍA --- */
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {WEEK_DAYS.map((day) => {
                                    const dayBlocks = scheduleBlocksFlat.filter(
                                        (b) => b.dayIndex === day.index
                                    );
                                    if (dayBlocks.length === 0) return null;

                                    return (
                                        <div
                                            key={day.index}
                                            className="apple-card rounded-2xl p-4 space-y-3 border border-current/10"
                                        >
                                            <div className="flex items-center justify-between pb-2 border-b border-current/10">
                                                <h4 className="text-xs uppercase tracking-widest font-semibold theme-text-primary">
                                                    {day.label}
                                                </h4>
                                                <span className="glass-pill text-[10px] px-2.5 py-0.5 rounded-full theme-text-accent">
                                                    {dayBlocks.length}{' '}
                                                    {dayBlocks.length === 1 ? 'bloque' : 'bloques'}
                                                </span>
                                            </div>

                                            <div className="space-y-2.5">
                                                {dayBlocks.map((entry) => {
                                                    const hasConflict = conflictKeys.has(
                                                        entry.blockKey
                                                    );
                                                    return (
                                                        <button
                                                            key={entry.blockKey}
                                                            type="button"
                                                            onClick={() => setSelectedEntry(entry)}
                                                            style={{
                                                                borderLeftColor: hasConflict
                                                                    ? '#FB7185'
                                                                    : entry.colorHex,
                                                            }}
                                                            className="w-full text-left glass-pill p-3.5 rounded-xl border-l-4 space-y-1.5 cursor-pointer hover:border-current/35 transition-all"
                                                        >
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-[10px] font-semibold uppercase tracking-wider theme-text-accent">
                                                                    {entry.section.subject?.code} ·
                                                                    Sec. {entry.section.sectionCode}
                                                                </span>
                                                                <span className="text-[11px] font-semibold theme-text-primary flex items-center gap-1">
                                                                    <Clock size={11} />
                                                                    {entry.startTime}–
                                                                    {entry.endTime}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs font-semibold theme-text-primary leading-snug">
                                                                {entry.section.subject?.name}
                                                            </p>
                                                            <div className="flex items-center justify-between gap-2 text-[11px] theme-text-secondary font-normal">
                                                                <span className="flex items-center gap-1 truncate">
                                                                    <MapPin
                                                                        size={11}
                                                                        className="theme-text-accent shrink-0"
                                                                    />
                                                                    {entry.classroom}
                                                                </span>
                                                                <span className="truncate">
                                                                    {isTeacher
                                                                        ? `${entry.section.enrolledCount}/${entry.section.capacity} alumnos`
                                                                        : entry.section.teacher
                                                                              ?.fullName ||
                                                                          'Por asignar'}
                                                                </span>
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* 5. Modal Portalizado de Detalle de Sección */}
            {selectedEntry &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-center justify-center p-4"
                        onClick={() => setSelectedEntry(null)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div
                                className="h-2 w-full"
                                style={{ backgroundColor: selectedEntry.colorHex }}
                            />
                            <div className="p-6 md:p-7 border-b border-current/10 flex justify-between items-start gap-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                        <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-md theme-text-accent font-semibold">
                                            {selectedEntry.section.subject?.code}
                                        </span>
                                        <span className="glass-pill text-[10px] uppercase px-2 py-0.5 rounded-md theme-text-secondary">
                                            Sección {selectedEntry.section.sectionCode}
                                        </span>
                                        <span className="glass-pill text-[10px] uppercase px-2 py-0.5 rounded-md theme-text-secondary">
                                            {selectedEntry.section.subject?.credits} UC
                                        </span>
                                    </div>
                                    <h3 className="text-xl font-semibold theme-text-primary leading-snug">
                                        {selectedEntry.section.subject?.name}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedEntry(null)}
                                    className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="p-6 md:p-7 space-y-5 overflow-y-auto custom-scrollbar text-xs">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="apple-card p-4 rounded-2xl">
                                        <p className="text-[10px] uppercase theme-text-secondary flex items-center gap-1.5">
                                            <UserIcon size={12} className="theme-text-accent" />
                                            Docente Titular
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1">
                                            {selectedEntry.section.teacher?.fullName ||
                                                'Por asignar'}
                                        </p>
                                    </div>

                                    <div className="apple-card p-4 rounded-2xl">
                                        <p className="text-[10px] uppercase theme-text-secondary flex items-center gap-1.5">
                                            <Users size={12} className="theme-text-accent" />
                                            Cupo / Inscritos
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1">
                                            {selectedEntry.section.enrolledCount ?? 0} /{' '}
                                            {selectedEntry.section.capacity ?? 40} estudiantes
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                        Todos los Bloques de esta Sección
                                    </p>
                                    {normalizeScheduleBlocks(
                                        selectedEntry.section.blocks || []
                                    ).map((b) => (
                                        <div
                                            key={b.id}
                                            className="glass-pill px-4 py-3 rounded-xl flex items-center justify-between gap-2"
                                        >
                                            <span className="flex items-center gap-2">
                                                <Clock
                                                    size={13}
                                                    className="theme-text-accent shrink-0"
                                                />
                                                <strong className="theme-text-primary">
                                                    {b.dayLabel}
                                                </strong>
                                                <span className="theme-text-secondary font-normal">
                                                    {b.startTime} – {b.endTime}
                                                </span>
                                            </span>
                                            <span className="theme-text-accent flex items-center gap-1">
                                                <MapPin size={12} /> {b.classroom}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex gap-3 pt-2 border-t border-current/10">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedEntry(null)}
                                        className="apple-btn-glass flex-1 py-3 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
                                    >
                                        Cerrar
                                    </button>
                                    {!mockupMode ? (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const id = selectedEntry.section.sectionId;
                                                setSelectedEntry(null);
                                                navigate('/app/aula-virtual', {
                                                    state: { sectionId: id },
                                                });
                                            }}
                                            className="apple-btn-primary flex-1 py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                                        >
                                            <span>Ir al Aula Virtual</span>
                                            <ArrowUpRight size={15} />
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleToggleMockupSection(selectedEntry.section);
                                                setSelectedEntry(null);
                                            }}
                                            className="flex-1 py-3 rounded-2xl text-xs uppercase tracking-wider font-semibold bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                        >
                                            <Trash2 size={14} />
                                            <span>Quitar de Maqueta</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default Schedule;
