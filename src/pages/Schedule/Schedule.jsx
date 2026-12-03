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
    ChevronUp,
    Image as ImageIcon,
    FileText,
    ExternalLink,
    User as UserIcon,
    Users,
    Loader2,
    Plus,
    Check,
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

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const WEEK_DAYS = [
    { index: 1, label: 'Lunes', short: 'Lun' },
    { index: 2, label: 'Martes', short: 'Mar' },
    { index: 3, label: 'Miércoles', short: 'Mié' },
    { index: 4, label: 'Jueves', short: 'Jue' },
    { index: 5, label: 'Viernes', short: 'Vie' },
    { index: 6, label: 'Sábado', short: 'Sáb' },
];

const HOUR_ROW_HEIGHT = 72; // px por hora para mayor legibilidad en la grilla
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
    const [expandedSubjectIds, setExpandedSubjectIds] = useState(() => new Set());

    // UI y exportación
    const [viewMode, setViewMode] = useState(() =>
        typeof window !== 'undefined' && window.innerWidth < 768 ? 'agenda' : 'grid'
    );
    const [agendaDayFilter, setAgendaDayFilter] = useState('ALL');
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
                    colorHex: sec.colorHex || '#3B507D',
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

    // Agrupar oferta elegible por asignatura para el panel de Maqueta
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

    // Conteo de bloques por día para la barra de navegación rápida en Agenda
    const blockCountByDay = useMemo(() => {
        const map = new Map();
        scheduleBlocksFlat.forEach((b) => {
            map.set(b.dayIndex, (map.get(b.dayIndex) || 0) + 1);
        });
        return map;
    }, [scheduleBlocksFlat]);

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

    // Clic sobre toda la tarjeta de una materia:
    // - Si tiene 1 sola sección: la agrega o quita directamente.
    // - Si tiene varias secciones: despliega/oculta las filas amplias de cada sección.
    const handleSubjectCardClick = (subject, sections) => {
        if (sections.length === 1) {
            handleToggleMockupSection(sections[0]);
            return;
        }
        setExpandedSubjectIds((prev) => {
            const next = new Set(prev);
            if (next.has(subject.id)) next.delete(subject.id);
            else next.add(subject.id);
            return next;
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
    const mockupCreditPercent = Math.min(
        100,
        Math.round((summaryStats.totalCredits / MAX_MOCKUP_CREDITS) * 100)
    );

    const visibleAgendaDays = WEEK_DAYS.filter((day) => {
        const count = blockCountByDay.get(day.index) || 0;
        if (agendaDayFilter !== 'ALL') {
            return Number(agendaDayFilter) === day.index;
        }
        return count > 0;
    });

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-12 w-full">
            {/* 1. Cabecera Ejecutiva */}
            <div className="glass-panel rounded-[2.25rem] p-5 sm:p-6 md:p-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 relative z-40">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="sch-pill-soft border px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.18em] inline-flex items-center gap-1.5 font-semibold">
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
                            <span className="sch-pill-strong border px-3 py-1 rounded-full text-[10px] uppercase tracking-widest font-semibold whitespace-nowrap">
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
                    <p className="theme-text-secondary font-normal text-xs sm:text-sm mt-1.5 max-w-2xl leading-relaxed">
                        {isTeacher
                            ? 'Consulta tus bloques asignados del período activo y descarga el PDF oficial UMC.'
                            : mockupMode
                                ? 'Prueba combinaciones de secciones elegibles antes de formalizar tu inscripción única (sin choques y hasta 25 UC).'
                                : 'Visualiza tus bloques semanales en grilla o agenda y exporta tu comprobante oficial en PDF.'}
                    </p>
                </div>

                {/* Controles: Vista Grilla/Agenda, Refrescar y Menú Descarga */}
                <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-between sm:justify-end">
                    <div className="glass-pill p-1 rounded-xl flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`px-3.5 py-2 rounded-lg text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all font-semibold ${
                                viewMode === 'grid'
                                    ? 'apple-btn-primary'
                                    : 'theme-text-secondary hover:theme-text-primary'
                            }`}
                        >
                            <LayoutGrid size={14} />
                            <span>Grilla</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('agenda')}
                            className={`px-3.5 py-2 rounded-lg text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all font-semibold ${
                                viewMode === 'agenda'
                                    ? 'apple-btn-primary'
                                    : 'theme-text-secondary hover:theme-text-primary'
                            }`}
                        >
                            <List size={14} />
                            <span>Agenda</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={fetchScheduleData}
                            className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                            title="Recargar horario"
                            aria-label="Recargar horario"
                        >
                            <RefreshCw size={16} />
                        </button>

                        {activeSections.length > 0 && (
                            <div className="relative" ref={exportMenuRef}>
                                <button
                                    type="button"
                                    disabled={Boolean(exportBusy)}
                                    onClick={() => setShowExportMenu((prev) => !prev)}
                                    className="apple-btn-primary px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-50 font-semibold"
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
                                    <div className="absolute right-0 mt-2 w-64 nautilus-modal rounded-2xl p-2 space-y-1 z-[100]">
                                        {canDownloadOfficialPdf && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOfficialPdf('download')}
                                                    className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs theme-text-primary hover:bg-current/10 flex items-center gap-3 cursor-pointer transition-colors"
                                                >
                                                    <FileText
                                                        size={16}
                                                        className="theme-text-accent shrink-0"
                                                    />
                                                    <div>
                                                        <p className="font-semibold">Descargar PDF</p>
                                                        <p className="text-[11px] theme-text-secondary font-normal">
                                                            Formato oficial UMC
                                                        </p>
                                                    </div>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => handleOfficialPdf('preview')}
                                                    className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs theme-text-primary hover:bg-current/10 flex items-center gap-3 cursor-pointer transition-colors"
                                                >
                                                    <ExternalLink
                                                        size={16}
                                                        className="theme-text-accent shrink-0"
                                                    />
                                                    <div>
                                                        <p className="font-semibold">Vista Previa PDF</p>
                                                        <p className="text-[11px] theme-text-secondary font-normal">
                                                            Abrir en nueva pestaña
                                                        </p>
                                                    </div>
                                                </button>
                                            </>
                                        )}

                                        <button
                                            type="button"
                                            onClick={handleExportPng}
                                            className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs theme-text-primary hover:bg-current/10 flex items-center gap-3 cursor-pointer transition-colors"
                                        >
                                            <ImageIcon
                                                size={16}
                                                className="theme-text-accent shrink-0"
                                            />
                                            <div>
                                                <p className="font-semibold">Imagen PNG HD</p>
                                                <p className="text-[11px] theme-text-secondary font-normal">
                                                    Captura de la vista actual
                                                </p>
                                            </div>
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Banner de Feedback (Paleta Oficial) */}
            {feedback && (
                <div
                    className={`glass-panel rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3 border ${
                        feedback.type === 'success' ? 'sch-feedback-ok' : 'sch-feedback-alert'
                    }`}
                >
                    <div className="flex items-center gap-3 text-xs sm:text-sm">
                        {feedback.type === 'success' ? (
                            <CheckCircle2 size={18} className="theme-text-accent shrink-0" />
                        ) : (
                            <AlertCircle size={18} className="theme-text-accent shrink-0" />
                        )}
                        <span className="font-medium">{feedback.text}</span>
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
                    <p className="text-xs sm:text-sm theme-text-secondary font-normal max-w-md mx-auto">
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
                        <p className="text-xs sm:text-sm theme-text-secondary font-normal mt-1 max-w-md mx-auto">
                            {isTeacher
                                ? 'Cuando Control de Estudios te asigne cátedras en el semestre activo, tu horario aparecerá aquí automáticamente.'
                                : 'Revisa la oferta disponible en Inscripciones cuando se habiliten las secciones de tu carrera.'}
                        </p>
                    </div>
                    {!isTeacher && (
                        <Link
                            to="/app/inscripciones"
                            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-xs uppercase tracking-wider font-semibold"
                        >
                            <Plus size={15} />
                            <span>Ir a Inscripciones</span>
                        </Link>
                    )}
                </div>
            ) : (
                <>
                    {/* 2. Banda de Resumen Ejecutivo */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div className="apple-card p-4 sm:p-5 rounded-2xl space-y-1">
                            <p className="text-[10px] sm:text-[11px] uppercase tracking-widest theme-text-secondary">
                                {isTeacher
                                    ? 'Secciones'
                                    : mockupMode
                                        ? 'Maqueta (UC)'
                                        : 'Asignaturas'}
                            </p>
                            <p className="text-xl sm:text-2xl font-semibold theme-text-primary flex items-baseline flex-wrap gap-x-2">
                                <span>{summaryStats.sectionsCount}</span>
                                {!isTeacher && (
                                    <span className="text-xs font-semibold theme-text-accent">
                                        {mockupMode
                                            ? `${summaryStats.totalCredits} / ${MAX_MOCKUP_CREDITS} UC`
                                            : `${summaryStats.totalCredits} UC`}
                                    </span>
                                )}
                            </p>
                        </div>

                        <div className="apple-card p-4 sm:p-5 rounded-2xl space-y-1">
                            <p className="text-[10px] sm:text-[11px] uppercase tracking-widest theme-text-secondary">
                                {isTeacher ? 'Estudiantes' : 'Carga Horaria'}
                            </p>
                            <p className="text-xl sm:text-2xl font-semibold theme-text-primary flex items-baseline flex-wrap gap-x-1.5">
                                <span>
                                    {isTeacher
                                        ? summaryStats.totalStudents
                                        : formatHoursCount(summaryStats.totalHours)}
                                </span>
                                <span className="text-xs font-normal theme-text-secondary">
                                    {isTeacher ? 'inscritos' : '/ sem'}
                                </span>
                            </p>
                        </div>

                        <div className="apple-card p-4 sm:p-5 rounded-2xl space-y-1">
                            <p className="text-[10px] sm:text-[11px] uppercase tracking-widest theme-text-secondary">
                                {isTeacher ? 'Horas Semanales' : 'Días con Clases'}
                            </p>
                            <p className="text-xl sm:text-2xl font-semibold theme-text-primary flex items-baseline flex-wrap gap-x-1.5">
                                <span>
                                    {isTeacher
                                        ? formatHoursCount(summaryStats.totalHours)
                                        : summaryStats.uniqueDays}
                                </span>
                                <span className="text-xs font-normal theme-text-secondary">
                                    {isTeacher ? `(${summaryStats.uniqueDays} días)` : 'de 6 días'}
                                </span>
                            </p>
                        </div>

                        <div
                            className={`rounded-2xl p-4 sm:p-5 border space-y-1 transition-colors ${
                                summaryStats.conflictsCount > 0
                                    ? 'sch-status-conflict'
                                    : 'sch-status-ok'
                            }`}
                        >
                            <p className="text-[10px] sm:text-[11px] uppercase tracking-widest opacity-80">
                                Estado de Bloques
                            </p>
                            <p className="text-sm sm:text-base font-semibold pt-1 flex items-center gap-2">
                                {summaryStats.conflictsCount > 0 ? (
                                    <>
                                        <AlertTriangle size={17} className="shrink-0" />
                                        <span>{summaryStats.conflictsCount} Choque(s)</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 size={17} className="shrink-0" />
                                        <span>Sin Choques</span>
                                    </>
                                )}
                            </p>
                        </div>
                    </div>

                    {/* Alertas de choques en Maqueta (Paleta Oficial) */}
                    {conflictMessages.length > 0 && (
                        <div className="sch-conflict-banner rounded-2xl p-4 sm:p-5 border space-y-2">
                            <p className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                                <AlertTriangle size={16} className="shrink-0" />
                                <span>Choques de horario detectados ({conflictMessages.length})</span>
                            </p>
                            <div className="space-y-1">
                                {conflictMessages.map((msg, idx) => (
                                    <p key={idx} className="text-xs sm:text-sm font-normal leading-relaxed">
                                        • {msg}
                                    </p>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 3. Panel de Maqueta Interactivo (solo cuando STUDENT aún no está inscrito) */}
                    {mockupMode && (
                        <div className="glass-panel rounded-[2.25rem] p-5 md:p-6 space-y-5">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <h3 className="text-base sm:text-lg font-semibold theme-text-primary tracking-tight">
                                        Oferta Elegible para Maqueta ({mockupCatalogGrouped.length}{' '}
                                        {mockupCatalogGrouped.length === 1 ? 'materia' : 'materias'})
                                    </h3>
                                    <p className="text-xs sm:text-sm theme-text-secondary font-normal">
                                        Toca cualquier materia para agregarla o desplegar sus secciones disponibles con horario y docente.
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {Object.keys(mockupSelected).length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setMockupSelected({})}
                                            className="apple-btn-glass px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider sch-action-subtle flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <Trash2 size={14} />
                                            <span>Limpiar</span>
                                        </button>
                                    )}
                                    <Link
                                        to="/app/inscripciones"
                                        className="apple-btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 font-semibold"
                                    >
                                        <span>Ir a Inscripción</span>
                                        <ArrowUpRight size={15} />
                                    </Link>
                                </div>
                            </div>

                            {/* Barra de progreso de créditos en Maqueta (Paleta Oficial) */}
                            <div className="sch-surface-soft rounded-2xl p-3.5 sm:p-4 space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="theme-text-secondary uppercase tracking-wider font-semibold">
                                        Créditos en maqueta ({summaryStats.sectionsCount}{' '}
                                        {summaryStats.sectionsCount === 1 ? 'materia' : 'materias'})
                                    </span>
                                    <span className="font-semibold theme-text-primary">
                                        {summaryStats.totalCredits} / {MAX_MOCKUP_CREDITS} UC
                                    </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-current/10 overflow-hidden">
                                    <div
                                        className="sch-progress-bar h-full rounded-full transition-all duration-300"
                                        style={{ width: `${mockupCreditPercent}%` }}
                                    />
                                </div>
                            </div>

                            {/* Filtro por Semestres en pestañas + Buscador */}
                            <div className="space-y-3">
                                {mockupSemesters.length > 1 && (
                                    <div className="flex flex-wrap items-center gap-1.5 sch-surface-soft p-2 rounded-2xl">
                                        <button
                                            type="button"
                                            onClick={() => setMockupSemesterFilter('ALL')}
                                            className={`px-3.5 py-1.5 rounded-xl text-xs uppercase tracking-wider font-semibold cursor-pointer transition-all ${
                                                mockupSemesterFilter === 'ALL'
                                                    ? 'apple-btn-primary'
                                                    : 'theme-text-secondary hover:theme-text-primary'
                                            }`}
                                        >
                                            Todos
                                        </button>
                                        {mockupSemesters.map((sem) => {
                                            const active =
                                                String(mockupSemesterFilter) === String(sem);
                                            return (
                                                <button
                                                    key={sem}
                                                    type="button"
                                                    onClick={() =>
                                                        setMockupSemesterFilter(String(sem))
                                                    }
                                                    className={`px-3.5 py-1.5 rounded-xl text-xs uppercase tracking-wider font-semibold cursor-pointer transition-all ${
                                                        active
                                                            ? 'apple-btn-primary'
                                                            : 'theme-text-secondary hover:theme-text-primary'
                                                    }`}
                                                >
                                                    Sem. {ROMANOS[sem - 1] || sem}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                <div className="relative">
                                    <Search
                                        size={16}
                                        className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Buscar asignatura por código o nombre..."
                                        className="nautilus-input w-full pl-11 pr-4 py-3 rounded-xl text-xs sm:text-sm outline-none"
                                        value={mockupSearch}
                                        onChange={(e) => setMockupSearch(e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* Tarjetas de Materias (100% clickeables y con filas amplias de secciones) */}
                            {mockupCatalogGrouped.length === 0 ? (
                                <div className="sch-surface-soft rounded-2xl p-8 text-center text-xs sm:text-sm theme-text-secondary">
                                    No se encontraron materias para este filtro.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
                                    {mockupCatalogGrouped.map(({ subject, sections }) => {
                                        const chosen = mockupSelected[subject.id];
                                        const hasSingleSection = sections.length === 1;
                                        const isExpanded =
                                            !hasSingleSection && expandedSubjectIds.has(subject.id);
                                        const singleSection = hasSingleSection ? sections[0] : null;
                                        const singleBlocks = singleSection
                                            ? normalizeScheduleBlocks(singleSection.blocks || [])
                                            : [];
                                        const singleSeats = singleSection
                                            ? Math.max(
                                                  0,
                                                  (singleSection.capacity || 0) -
                                                      (singleSection.enrolledCount || 0)
                                              )
                                            : 0;

                                        return (
                                            <div
                                                key={subject.id}
                                                className={`rounded-2xl border transition-all duration-200 overflow-hidden relative ${
                                                    chosen
                                                        ? 'sch-card-selected'
                                                        : 'sch-card-idle'
                                                }`}
                                            >
                                                {chosen && (
                                                    <span className="sch-accent-bar absolute left-0 top-3 bottom-3 w-1 rounded-r-full" />
                                                )}

                                                {/* Cabecera / Botón principal completo de la materia */}
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleSubjectCardClick(subject, sections)
                                                    }
                                                    className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-3.5 cursor-pointer"
                                                >
                                                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                                                        <div
                                                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                                                chosen
                                                                    ? 'sch-check-active'
                                                                    : 'sch-chip theme-text-accent'
                                                            }`}
                                                        >
                                                            {chosen ? (
                                                                <Check size={18} />
                                                            ) : hasSingleSection ? (
                                                                <Plus size={18} />
                                                            ) : isExpanded ? (
                                                                <ChevronUp size={18} />
                                                            ) : (
                                                                <ChevronDown size={18} />
                                                            )}
                                                        </div>

                                                        <div className="min-w-0 flex-1 space-y-1.5">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="sch-chip text-[11px] px-2.5 py-0.5 rounded-md theme-text-accent font-semibold uppercase tracking-wider">
                                                                    {subject.code}
                                                                </span>
                                                                <span className="text-xs theme-text-secondary">
                                                                    Sem. {ROMANOS[subject.semester - 1] || subject.semester} · {subject.credits} UC
                                                                </span>
                                                            </div>

                                                            <p className="text-sm sm:text-[15px] font-semibold theme-text-primary leading-snug">
                                                                {subject.name}
                                                            </p>

                                                            {/* Info directa si es sección única o resumen si tiene varias */}
                                                            {hasSingleSection && singleSection ? (
                                                                <div className="space-y-1 pt-1 text-xs theme-text-secondary font-normal">
                                                                    <p className="flex items-center gap-2 flex-wrap">
                                                                        <span className="font-semibold theme-text-primary">
                                                                            Sec. {singleSection.sectionCode}
                                                                        </span>
                                                                        <span>·</span>
                                                                        <span className="truncate">
                                                                            {singleSection.teacher
                                                                                ?.fullName ||
                                                                                'Docente por asignar'}
                                                                        </span>
                                                                        <span>·</span>
                                                                        <span>
                                                                            {singleSeats} disp.
                                                                        </span>
                                                                    </p>
                                                                    {singleBlocks.length > 0 && (
                                                                        <p className="flex items-center gap-1.5 text-[11px] theme-text-accent">
                                                                            <Clock
                                                                                size={12}
                                                                                className="shrink-0"
                                                                            />
                                                                            <span className="truncate">
                                                                                {singleBlocks
                                                                                    .map(
                                                                                        (b) =>
                                                                                            `${b.dayShort} ${b.startTime}–${b.endTime} (${b.classroom})`
                                                                                    )
                                                                                    .join(' · ')}
                                                                            </span>
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <p className="text-xs theme-text-secondary font-normal">
                                                                    {chosen
                                                                        ? `Sección ${chosen.sectionCode} en maqueta · Toca para cambiar`
                                                                        : `${sections.length} secciones disponibles · Toca para elegir`}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <span
                                                        className={`text-[11px] uppercase tracking-wider px-3 py-1 rounded-full border font-semibold shrink-0 hidden sm:inline-flex items-center gap-1 ${
                                                            chosen
                                                                ? 'sch-pill-strong'
                                                                : 'sch-pill-soft'
                                                        }`}
                                                    >
                                                        {chosen
                                                            ? `Sec. ${chosen.sectionCode}`
                                                            : hasSingleSection
                                                                ? 'Agregar'
                                                                : `${sections.length} sec.`}
                                                    </span>
                                                </button>

                                                {/* Desplegable con botones grandes de secciones (cuando hay >1 sección) */}
                                                {isExpanded && (
                                                    <div className="sch-drawer px-4 sm:px-5 py-3.5 border-t border-current/10 space-y-2.5">
                                                        {sections.map((sec) => {
                                                            const isSelected =
                                                                chosen?.sectionId === sec.sectionId;
                                                            const seatsLeft = Math.max(
                                                                0,
                                                                (sec.capacity || 0) -
                                                                    (sec.enrolledCount || 0)
                                                            );
                                                            const blocks = normalizeScheduleBlocks(
                                                                sec.blocks || []
                                                            );

                                                            return (
                                                                <button
                                                                    key={sec.sectionId}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleToggleMockupSection(
                                                                            sec
                                                                        )
                                                                    }
                                                                    className={`w-full text-left rounded-xl p-3.5 border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                                                                        isSelected
                                                                            ? 'sch-section-row-active'
                                                                            : 'sch-section-row'
                                                                    }`}
                                                                >
                                                                    <div className="min-w-0 flex-1 space-y-1.5">
                                                                        <div className="flex items-center gap-2 flex-wrap">
                                                                            <span
                                                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                                style={{
                                                                                    backgroundColor:
                                                                                        sec.colorHex ||
                                                                                        '#3B507D',
                                                                                }}
                                                                            />
                                                                            <span className="text-xs font-semibold uppercase tracking-wider theme-text-primary">
                                                                                Sección {sec.sectionCode}
                                                                            </span>
                                                                            <span className="text-[11px] theme-text-secondary">
                                                                                · {seatsLeft} cupos disp.
                                                                            </span>
                                                                        </div>

                                                                        <p className="text-xs theme-text-secondary font-normal flex items-center gap-1.5 truncate">
                                                                            <UserIcon
                                                                                size={12}
                                                                                className="theme-text-accent shrink-0"
                                                                            />
                                                                            <span className="truncate">
                                                                                {sec.teacher
                                                                                    ?.fullName ||
                                                                                    'Docente por asignar'}
                                                                            </span>
                                                                        </p>

                                                                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                                            {blocks.map((b) => (
                                                                                <span
                                                                                    key={b.id}
                                                                                    className="sch-chip px-2.5 py-1 rounded-lg text-[11px] theme-text-primary inline-flex items-center gap-1.5"
                                                                                >
                                                                                    <Clock
                                                                                        size={11}
                                                                                        className="theme-text-accent shrink-0"
                                                                                    />
                                                                                    <span>
                                                                                        {b.dayShort}{' '}
                                                                                        {b.startTime}–
                                                                                        {b.endTime}
                                                                                    </span>
                                                                                    <span className="theme-text-secondary">
                                                                                        · {b.classroom}
                                                                                    </span>
                                                                                </span>
                                                                            ))}
                                                                        </div>
                                                                    </div>

                                                                    <div
                                                                        className={`px-3 py-1.5 rounded-xl text-[11px] uppercase tracking-wider font-semibold shrink-0 border flex items-center gap-1.5 ${
                                                                            isSelected
                                                                                ? 'sch-pill-strong'
                                                                                : 'sch-pill-soft'
                                                                        }`}
                                                                    >
                                                                        {isSelected ? (
                                                                            <>
                                                                                <Check size={13} />
                                                                                <span>Elegida</span>
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <Plus size={13} />
                                                                                <span>Elegir</span>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* 4. Contenedor del Horario (Grilla o Agenda — capturable en PNG) */}
                    <div
                        ref={scheduleRef}
                        className="sch-board-shell rounded-[2.25rem] p-4 sm:p-5 md:p-6 relative z-10 overflow-hidden"
                    >
                        {activeSections.length === 0 ? (
                            <div className="py-16 text-center space-y-2.5">
                                <Calendar
                                    size={40}
                                    className="mx-auto theme-text-accent opacity-50"
                                />
                                <p className="text-sm sm:text-base font-semibold theme-text-primary">
                                    Selecciona materias arriba para armar tu maqueta
                                </p>
                                <p className="text-xs sm:text-sm theme-text-secondary font-normal max-w-md mx-auto">
                                    Los bloques horarios aparecerán automáticamente en tiempo real sobre tu horario semanal.
                                </p>
                            </div>
                        ) : viewMode === 'grid' ? (
                            /* --- VISTA GRILLA SEMANAL PROPORCIONAL --- */
                            <div className="space-y-3">
                                <div className="flex sm:hidden items-center justify-between gap-2 sch-surface-soft px-3.5 py-2 rounded-xl text-[11px] theme-text-secondary">
                                    <span>Desliza horizontalmente para ver la semana</span>
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('agenda')}
                                        className="theme-text-accent font-semibold uppercase tracking-wider shrink-0 cursor-pointer"
                                    >
                                        Ver Agenda
                                    </button>
                                </div>

                                <div className="overflow-x-auto custom-scrollbar pb-1">
                                    <div className="min-w-[880px]">
                                        {/* Encabezado de Días */}
                                        <div className="grid grid-cols-[74px_repeat(6,minmax(0,1fr))] border-b border-current/15 pb-3.5 mb-2">
                                            <div className="text-[11px] uppercase tracking-widest theme-text-secondary text-center self-center">
                                                Hora
                                            </div>
                                            {WEEK_DAYS.map((day) => {
                                                const count = blockCountByDay.get(day.index) || 0;
                                                return (
                                                    <div
                                                        key={day.index}
                                                        className="flex items-center justify-center gap-2 px-2"
                                                    >
                                                        <span className="text-xs uppercase tracking-widest theme-text-primary font-semibold">
                                                            {day.label}
                                                        </span>
                                                        {count > 0 && (
                                                            <span className="sch-chip text-[10px] px-2 py-0.5 rounded-full theme-text-accent font-semibold">
                                                                {count}
                                                            </span>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {/* Cuerpo de la Grilla */}
                                        <div
                                            className="grid grid-cols-[74px_repeat(6,minmax(0,1fr))] relative"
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
                                                        className="absolute left-0 right-0 pr-3 pt-1.5 text-right text-xs theme-text-secondary font-normal border-t border-current/10"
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
                                                                ((entry.startMin -
                                                                    startHour * 60) /
                                                                    60) *
                                                                HOUR_ROW_HEIGHT;
                                                            const heightPx = Math.max(
                                                                48,
                                                                ((entry.endMin - entry.startMin) /
                                                                    60) *
                                                                    HOUR_ROW_HEIGHT -
                                                                    6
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
                                                                        top: `${topPx + 3}px`,
                                                                        height: `${heightPx}px`,
                                                                        borderLeftColor: hasConflict
                                                                            ? undefined
                                                                            : entry.colorHex,
                                                                    }}
                                                                    className={`absolute left-1.5 right-1.5 rounded-2xl border border-l-4 px-2.5 py-2 text-left overflow-hidden flex flex-col justify-between cursor-pointer transition-transform duration-150 hover:scale-[1.02] hover:z-20 ${
                                                                        hasConflict
                                                                            ? 'sch-grid-block-conflict'
                                                                            : 'sch-grid-block'
                                                                    }`}
                                                                >
                                                                    <div className="min-w-0">
                                                                        <div className="flex items-center justify-between gap-1">
                                                                            <span className="text-[11px] font-semibold theme-text-accent truncate flex items-center gap-1">
                                                                                {hasConflict && (
                                                                                    <AlertTriangle
                                                                                        size={11}
                                                                                        className="shrink-0"
                                                                                    />
                                                                                )}
                                                                                {
                                                                                    entry.section
                                                                                        .subject
                                                                                        ?.code
                                                                                }
                                                                            </span>
                                                                            <span className="text-[10px] theme-text-secondary shrink-0 font-semibold">
                                                                                Sec.{' '}
                                                                                {
                                                                                    entry.section
                                                                                        .sectionCode
                                                                                }
                                                                            </span>
                                                                        </div>
                                                                        <p className="text-xs theme-text-primary font-semibold leading-tight line-clamp-2 mt-0.5">
                                                                            {
                                                                                entry.section
                                                                                    .subject?.name
                                                                            }
                                                                        </p>
                                                                    </div>

                                                                    <div className="flex items-center justify-between gap-1.5 text-[10px] theme-text-secondary pt-1 border-t border-current/10 mt-1">
                                                                        <span className="truncate font-medium">
                                                                            {entry.startTime}–
                                                                            {entry.endTime}
                                                                        </span>
                                                                        <span className="truncate max-w-[72px] theme-text-primary font-semibold">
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
                            </div>
                        ) : (
                            /* --- VISTA AGENDA POR DÍA (Ideal en móviles y escritorio) --- */
                            <div className="space-y-4">
                                {/* Barra de filtro rápido por día */}
                                <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
                                    <button
                                        type="button"
                                        onClick={() => setAgendaDayFilter('ALL')}
                                        className={`px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider font-semibold whitespace-nowrap cursor-pointer transition-all shrink-0 ${
                                            agendaDayFilter === 'ALL'
                                                ? 'apple-btn-primary'
                                                : 'sch-chip theme-text-secondary hover:theme-text-primary'
                                        }`}
                                    >
                                        Toda la semana
                                    </button>
                                    {WEEK_DAYS.map((day) => {
                                        const count = blockCountByDay.get(day.index) || 0;
                                        const isActive =
                                            String(agendaDayFilter) === String(day.index);
                                        return (
                                            <button
                                                key={day.index}
                                                type="button"
                                                onClick={() =>
                                                    setAgendaDayFilter(String(day.index))
                                                }
                                                className={`px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider font-semibold whitespace-nowrap cursor-pointer transition-all shrink-0 flex items-center gap-1.5 ${
                                                    isActive
                                                        ? 'apple-btn-primary'
                                                        : 'sch-chip theme-text-secondary hover:theme-text-primary'
                                                } ${count === 0 && !isActive ? 'opacity-50' : ''}`}
                                            >
                                                <span>{day.short}</span>
                                                {count > 0 && (
                                                    <span
                                                        className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                                                            isActive
                                                                ? 'bg-black/20'
                                                                : 'bg-current/10'
                                                        }`}
                                                    >
                                                        {count}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Tarjetas por día */}
                                <div
                                    className={`grid gap-4 ${
                                        agendaDayFilter === 'ALL'
                                            ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                                            : 'grid-cols-1'
                                    }`}
                                >
                                    {visibleAgendaDays.map((day) => {
                                        const dayBlocks = scheduleBlocksFlat.filter(
                                            (b) => b.dayIndex === day.index
                                        );

                                        return (
                                            <div
                                                key={day.index}
                                                className="sch-surface-soft rounded-2xl p-4 sm:p-5 space-y-3.5"
                                            >
                                                <div className="flex items-center justify-between pb-2.5 border-b border-current/10">
                                                    <h4 className="text-sm uppercase tracking-[0.16em] font-semibold theme-text-primary">
                                                        {day.label}
                                                    </h4>
                                                    <span className="sch-chip text-[11px] px-2.5 py-0.5 rounded-full theme-text-accent font-semibold">
                                                        {dayBlocks.length}{' '}
                                                        {dayBlocks.length === 1
                                                            ? 'bloque'
                                                            : 'bloques'}
                                                    </span>
                                                </div>

                                                {dayBlocks.length === 0 ? (
                                                    <p className="py-8 text-center text-xs sm:text-sm theme-text-secondary font-normal">
                                                        Día libre de carga académica.
                                                    </p>
                                                ) : (
                                                    <div className="space-y-3">
                                                        {dayBlocks.map((entry) => {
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
                                                                        borderLeftColor: hasConflict
                                                                            ? undefined
                                                                            : entry.colorHex,
                                                                    }}
                                                                    className={`w-full text-left p-4 rounded-2xl border border-l-4 space-y-2 cursor-pointer transition-all hover:translate-y-[-1px] ${
                                                                        hasConflict
                                                                            ? 'sch-grid-block-conflict'
                                                                            : 'sch-grid-block'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                                                        <span className="text-xs font-semibold uppercase tracking-wider theme-text-accent flex items-center gap-1.5">
                                                                            {hasConflict && (
                                                                                <AlertTriangle
                                                                                    size={13}
                                                                                />
                                                                            )}
                                                                            {
                                                                                entry.section
                                                                                    .subject?.code
                                                                            }{' '}
                                                                            · Sec.{' '}
                                                                            {
                                                                                entry.section
                                                                                    .sectionCode
                                                                            }
                                                                        </span>
                                                                        <span className="sch-chip px-2.5 py-0.5 rounded-lg text-xs font-semibold theme-text-primary inline-flex items-center gap-1.5">
                                                                            <Clock size={12} />
                                                                            {entry.startTime}–
                                                                            {entry.endTime}
                                                                        </span>
                                                                    </div>

                                                                    <p className="text-sm font-semibold theme-text-primary leading-snug">
                                                                        {
                                                                            entry.section.subject
                                                                                ?.name
                                                                        }
                                                                    </p>

                                                                    <div className="flex items-center justify-between gap-2 text-xs theme-text-secondary font-normal pt-1 border-t border-current/10">
                                                                        <span className="flex items-center gap-1.5 truncate">
                                                                            <MapPin
                                                                                size={13}
                                                                                className="theme-text-accent shrink-0"
                                                                            />
                                                                            <span className="truncate">
                                                                                {entry.classroom}
                                                                            </span>
                                                                        </span>
                                                                        <span className="truncate">
                                                                            {isTeacher
                                                                                ? `${entry.section.enrolledCount}/${entry.section.capacity} alumnos`
                                                                                : entry.section
                                                                                      .teacher
                                                                                      ?.fullName ||
                                                                                  'Por asignar'}
                                                                        </span>
                                                                    </div>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* 5. Modal Portalizado de Detalle de Sección (Bottom Sheet en móvil / Modal en escritorio) */}
            {selectedEntry &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4"
                        onClick={() => setSelectedEntry(null)}
                    >
                        <div
                            className="nautilus-modal rounded-t-[2rem] sm:rounded-[2.5rem] w-full sm:max-w-lg overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh]"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div
                                className="h-1.5 w-full shrink-0"
                                style={{ backgroundColor: selectedEntry.colorHex }}
                            />
                            <div className="px-6 pt-4 pb-5 sm:p-7 border-b border-current/10 shrink-0 space-y-3">
                                <div className="w-10 h-1 rounded-full bg-current opacity-20 mx-auto sm:hidden" />

                                <div className="flex justify-between items-start gap-3">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap mb-1.5">
                                            <span className="sch-pill-strong border text-[11px] uppercase tracking-widest px-2.5 py-0.5 rounded-md font-semibold">
                                                {selectedEntry.section.subject?.code}
                                            </span>
                                            <span className="sch-chip text-[11px] uppercase px-2.5 py-0.5 rounded-md theme-text-secondary font-semibold">
                                                Sección {selectedEntry.section.sectionCode}
                                            </span>
                                            <span className="sch-chip text-[11px] uppercase px-2.5 py-0.5 rounded-md theme-text-secondary font-semibold">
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
                                        aria-label="Cerrar"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <div className="p-6 sm:p-7 space-y-5 overflow-y-auto custom-scrollbar text-sm flex-1 min-h-0">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="sch-surface-soft p-4 rounded-2xl">
                                        <p className="text-[11px] uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
                                            <UserIcon size={13} className="theme-text-accent" />
                                            Docente Titular
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1 text-sm">
                                            {selectedEntry.section.teacher?.fullName ||
                                                'Por asignar'}
                                        </p>
                                    </div>

                                    <div className="sch-surface-soft p-4 rounded-2xl">
                                        <p className="text-[11px] uppercase tracking-wider theme-text-secondary flex items-center gap-1.5">
                                            <Users size={13} className="theme-text-accent" />
                                            Cupo / Inscritos
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1 text-sm">
                                            {selectedEntry.section.enrolledCount ?? 0} /{' '}
                                            {selectedEntry.section.capacity ?? 40} estudiantes
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-2.5">
                                    <p className="text-[11px] uppercase tracking-widest theme-text-secondary font-semibold">
                                        Todos los Bloques de esta Sección
                                    </p>
                                    {normalizeScheduleBlocks(
                                        selectedEntry.section.blocks || []
                                    ).map((b) => (
                                        <div
                                            key={b.id}
                                            className="sch-surface-soft px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                                        >
                                            <span className="flex items-center gap-2">
                                                <Clock
                                                    size={14}
                                                    className="theme-text-accent shrink-0"
                                                />
                                                <strong className="theme-text-primary">
                                                    {b.dayLabel}
                                                </strong>
                                                <span className="theme-text-secondary font-normal">
                                                    {b.startTime} – {b.endTime}
                                                </span>
                                            </span>
                                            <span className="theme-text-accent font-semibold flex items-center gap-1 text-xs">
                                                <MapPin size={13} /> {b.classroom}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 border-t border-current/10 flex flex-col-reverse sm:flex-row gap-3 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setSelectedEntry(null)}
                                    className="apple-btn-glass flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider font-semibold cursor-pointer"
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
                                        className="apple-btn-primary flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
                                        className="apple-btn-primary flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <Trash2 size={14} />
                                        <span>Quitar de Maqueta</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Paleta Oficial Nautilus (Navy, Sapphire, Taupe, Champagne, Ivory) */}
            <style>{`
                .sch-board-shell {
                    background: var(--glass-panel-bg);
                    backdrop-filter: blur(22px) saturate(160%);
                    -webkit-backdrop-filter: blur(22px) saturate(160%);
                    border: 1px solid var(--glass-border);
                    box-shadow:
                        0 20px 40px -12px var(--glass-shadow),
                        inset 0 1px 1px 0 var(--glass-highlight);
                    transition: background-color 0.2s ease, border-color 0.2s ease;
                }

                .sch-surface-soft {
                    background: rgba(59, 80, 125, 0.2);
                    border: 1px solid rgba(190, 183, 167, 0.18);
                }
                [data-theme="light"] .sch-surface-soft {
                    background: rgba(231, 226, 206, 0.42);
                    border: 1px solid rgba(17, 34, 80, 0.12);
                }

                .sch-chip {
                    background: var(--glass-pill-bg);
                    border: 1px solid var(--glass-border);
                }

                .sch-pill-strong {
                    background: #E7E2CE;
                    border-color: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .sch-pill-strong {
                    background: #112250;
                    border-color: #112250;
                    color: #F5F4F0;
                }

                .sch-pill-soft {
                    background: rgba(59, 80, 125, 0.3);
                    border-color: rgba(190, 183, 167, 0.32);
                    color: #F5F4F0;
                }
                [data-theme="light"] .sch-pill-soft {
                    background: rgba(231, 226, 206, 0.65);
                    border-color: rgba(17, 34, 80, 0.22);
                    color: #112250;
                }

                .sch-progress-bar {
                    background: linear-gradient(90deg, #3B507D 0%, #E7E2CE 100%);
                }
                [data-theme="light"] .sch-progress-bar {
                    background: linear-gradient(90deg, #3B507D 0%, #112250 100%);
                }

                .sch-status-ok {
                    background: rgba(59, 80, 125, 0.28);
                    border-color: rgba(231, 226, 206, 0.32);
                    color: #E7E2CE;
                }
                [data-theme="light"] .sch-status-ok {
                    background: rgba(231, 226, 206, 0.62);
                    border-color: rgba(17, 34, 80, 0.25);
                    color: #112250;
                }

                .sch-status-conflict {
                    background: #E7E2CE;
                    border-color: #F5F4F0;
                    color: #112250;
                }
                [data-theme="light"] .sch-status-conflict {
                    background: #112250;
                    border-color: #112250;
                    color: #F5F4F0;
                }

                .sch-conflict-banner {
                    background: rgba(231, 226, 206, 0.16);
                    border-color: rgba(231, 226, 206, 0.5);
                    color: #F5F4F0;
                }
                [data-theme="light"] .sch-conflict-banner {
                    background: rgba(17, 34, 80, 0.1);
                    border-color: rgba(17, 34, 80, 0.38);
                    color: #112250;
                }

                .sch-feedback-ok {
                    background: rgba(59, 80, 125, 0.38);
                    border-color: rgba(231, 226, 206, 0.45);
                    color: #F5F4F0;
                }
                [data-theme="light"] .sch-feedback-ok {
                    background: rgba(231, 226, 206, 0.72);
                    border-color: rgba(17, 34, 80, 0.32);
                    color: #112250;
                }

                .sch-feedback-alert {
                    background: rgba(190, 183, 167, 0.16);
                    border-color: rgba(231, 226, 206, 0.5);
                    color: #F5F4F0;
                }
                [data-theme="light"] .sch-feedback-alert {
                    background: rgba(17, 34, 80, 0.1);
                    border-color: rgba(17, 34, 80, 0.35);
                    color: #112250;
                }

                .sch-card-idle {
                    background: var(--glass-card-bg);
                    border-color: var(--glass-border);
                }
                .sch-card-idle:hover {
                    background: var(--glass-card-hover);
                    border-color: var(--glass-border-hover);
                }

                .sch-card-selected {
                    background: rgba(59, 80, 125, 0.34);
                    border-color: rgba(231, 226, 206, 0.48);
                    box-shadow: 0 12px 24px -12px rgba(8, 16, 38, 0.45);
                }
                [data-theme="light"] .sch-card-selected {
                    background: rgba(231, 226, 206, 0.58);
                    border-color: rgba(17, 34, 80, 0.35);
                    box-shadow: 0 10px 22px -12px rgba(17, 34, 80, 0.16);
                }

                .sch-accent-bar {
                    background: #E7E2CE;
                }
                [data-theme="light"] .sch-accent-bar {
                    background: #112250;
                }

                .sch-check-active {
                    background: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .sch-check-active {
                    background: #112250;
                    color: #F5F4F0;
                }

                .sch-drawer {
                    background: rgba(17, 34, 80, 0.42);
                }
                [data-theme="light"] .sch-drawer {
                    background: rgba(245, 244, 240, 0.8);
                }

                .sch-section-row {
                    background: rgba(59, 80, 125, 0.22);
                    border-color: rgba(190, 183, 167, 0.2);
                }
                .sch-section-row:hover {
                    background: rgba(59, 80, 125, 0.36);
                    border-color: rgba(231, 226, 206, 0.4);
                }
                [data-theme="light"] .sch-section-row {
                    background: rgba(231, 226, 206, 0.45);
                    border-color: rgba(17, 34, 80, 0.15);
                }
                [data-theme="light"] .sch-section-row:hover {
                    background: rgba(231, 226, 206, 0.72);
                    border-color: rgba(17, 34, 80, 0.32);
                }

                .sch-section-row-active {
                    background: rgba(59, 80, 125, 0.42);
                    border-color: rgba(231, 226, 206, 0.55);
                }
                [data-theme="light"] .sch-section-row-active {
                    background: rgba(231, 226, 206, 0.78);
                    border-color: rgba(17, 34, 80, 0.42);
                }

                .sch-grid-block {
                    background: rgba(59, 80, 125, 0.34);
                    border-color: rgba(231, 226, 206, 0.22);
                }
                [data-theme="light"] .sch-grid-block {
                    background: rgba(245, 244, 240, 0.9);
                    border-color: rgba(17, 34, 80, 0.16);
                }

                .sch-grid-block-conflict {
                    background: rgba(231, 226, 206, 0.22);
                    border-color: #E7E2CE;
                    border-left-color: #E7E2CE;
                    border-style: dashed;
                    border-left-style: solid;
                }
                [data-theme="light"] .sch-grid-block-conflict {
                    background: rgba(17, 34, 80, 0.12);
                    border-color: #112250;
                    border-left-color: #112250;
                    border-style: dashed;
                    border-left-style: solid;
                }

                .sch-action-subtle {
                    color: #BEB7A7;
                }
                .sch-action-subtle:hover {
                    color: #F5F4F0;
                }
                [data-theme="light"] .sch-action-subtle {
                    color: #3B507D;
                }
                [data-theme="light"] .sch-action-subtle:hover {
                    color: #112250;
                }
            `}</style>
        </div>
    );
};

export default Schedule;
