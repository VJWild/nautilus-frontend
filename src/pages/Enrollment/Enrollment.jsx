import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
    BookOpen,
    CheckCircle2,
    AlertCircle,
    AlertTriangle,
    Lock,
    Clock,
    MapPin,
    User as UserIcon,
    Users,
    Calendar,
    ChevronDown,
    ChevronUp,
    Search,
    Send,
    LogOut,
    Loader2,
    X,
    FileText,
    RefreshCw,
} from 'lucide-react';
import nautilusApi from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { usePensum, normalizeScheduleBlocks } from '../../context/PensumContext';

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const formatDateLabel = (isoString) => {
    if (!isoString) return 'No definida';
    const [year, month, day] = String(isoString).slice(0, 10).split('-');
    if (!year || !month || !day) return isoString;
    return `${day}/${month}/${year}`;
};

const addDaysToIso = (isoString, days) => {
    if (!isoString) return null;
    const [y, m, d] = String(isoString).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return null;
    const date = new Date(Date.UTC(y, m - 1, d + days));
    return date.toISOString().slice(0, 10);
};

const timeToMinutes = (hhmm) => {
    const [h, m] = String(hhmm || '00:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
};

const extractApiError = (err, fallback = 'Ocurrió un error al procesar la solicitud.') => {
    const data = err?.response?.data;
    if (!data) return fallback;
    if (Array.isArray(data.message)) return data.message.join(' · ');
    if (typeof data.message === 'string') return data.message;
    return fallback;
};

const Enrollment = () => {
    const { refreshProfile } = useAuth();
    const { materiasInscritas, ucInscritas, refreshEnrollments, activeTerm } = usePensum();

    // Estado proveniente de GET /enrollments/eligible
    const [loading, setLoading] = useState(true);
    const [eligibleData, setEligibleData] = useState(null);
    const [noActiveTermError, setNoActiveTermError] = useState(null);

    // Selección local: { [subjectId]: { subject, section, normalizedBlocks } }
    const [selectedBySubject, setSelectedBySubject] = useState({});

    // Filtros de vista
    const [semesterFilter, setSemesterFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [collapsedSemesters, setCollapsedSemesters] = useState(new Set());

    // Modales y acciones
    const [confirmModalOpen, setConfirmModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState('');

    const [withdrawTarget, setWithdrawTarget] = useState(null);
    const [withdrawing, setWithdrawing] = useState(false);

    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

    const showFeedback = useCallback((type, text) => {
        setFeedback({ type, text });
    }, []);

    useEffect(() => {
        if (!feedback) return;
        const timer = setTimeout(() => setFeedback(null), 6500);
        return () => clearTimeout(timer);
    }, [feedback]);

    const fetchEligible = useCallback(async () => {
        setLoading(true);
        setNoActiveTermError(null);
        try {
            const { data } = await nautilusApi.get('/enrollments/eligible');
            setEligibleData(data);
        } catch (err) {
            if (err?.response?.status === 404) {
                setEligibleData(null);
                setNoActiveTermError(
                    extractApiError(err, 'Actualmente no existe un período académico activo.')
                );
            } else {
                showFeedback(
                    'error',
                    extractApiError(err, 'No se pudo consultar la oferta de inscripción.')
                );
            }
        } finally {
            setLoading(false);
        }
    }, [showFeedback]);

    useEffect(() => {
        fetchEligible();
    }, [fetchEligible]);

    const term = eligibleData?.academicTerm || activeTerm;
    const isEnrollmentOpen = Boolean(eligibleData?.isEnrollmentOpen);
    const hasAlreadyEnrolled = Boolean(eligibleData?.hasAlreadyEnrolled);
    const maxCredits = Number(eligibleData?.maxCredits ?? 25);
    const eligibleSubjects = eligibleData?.eligibleSubjects || [];

    // Lista de selecciones actuales y suma de UC en tiempo real
    const selectedEntries = useMemo(() => Object.values(selectedBySubject), [selectedBySubject]);

    const selectedCredits = useMemo(
        () => selectedEntries.reduce((acc, item) => acc + Number(item.subject.credits || 0), 0),
        [selectedEntries]
    );

    // Detección preventiva de choques de horario en el cliente
    const localConflicts = useMemo(() => {
        const conflicts = [];
        const allBlocks = [];

        selectedEntries.forEach(({ subject, section, normalizedBlocks }) => {
            normalizedBlocks.forEach((block) => {
                allBlocks.push({
                    subjectCode: subject.code,
                    sectionCode: section.code,
                    dayIndex: block.dayIndex,
                    dayLabel: block.dayLabel,
                    startTime: block.startTime,
                    endTime: block.endTime,
                    startMin: timeToMinutes(block.startTime),
                    endMin: timeToMinutes(block.endTime),
                });
            });
        });

        for (let i = 0; i < allBlocks.length; i += 1) {
            for (let j = i + 1; j < allBlocks.length; j += 1) {
                const a = allBlocks[i];
                const b = allBlocks[j];
                if (
                    a.dayIndex === b.dayIndex &&
                    a.subjectCode !== b.subjectCode &&
                    a.startMin < b.endMin &&
                    b.startMin < a.endMin
                ) {
                    conflicts.push(
                        `Choque el día ${a.dayLabel}: ${a.subjectCode} (Sec. ${a.sectionCode}, ${a.startTime}-${a.endTime}) y ${b.subjectCode} (Sec. ${b.sectionCode}, ${b.startTime}-${b.endTime}).`
                    );
                }
            }
        }

        return conflicts;
    }, [selectedEntries]);

    // Vista previa cronológica de todos los bloques seleccionados
    const previewBlocks = useMemo(() => {
        const list = [];
        selectedEntries.forEach(({ subject, section, normalizedBlocks }) => {
            normalizedBlocks.forEach((b) => {
                list.push({
                    ...b,
                    subjectCode: subject.code,
                    subjectName: subject.name,
                    sectionCode: section.code,
                    colorHex: section.colorHex || '#3B82F6',
                });
            });
        });
        return list.sort((a, b) => {
            if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
            return a.startTime.localeCompare(b.startTime);
        });
    }, [selectedEntries]);

    // Seleccionar / cambiar / deseleccionar sección de una asignatura
    const handleSelectSection = (subject, section) => {
        if (!isEnrollmentOpen || hasAlreadyEnrolled) return;
        const availableSeats = Number(
            section.availableSeats ?? (section.capacity || 0) - (section.enrolledCount || 0)
        );
        if (availableSeats <= 0) return;

        setSubmitError('');

        setSelectedBySubject((prev) => {
            const current = prev[subject.id];

            // Si pulsa la misma sección ya elegida -> quitar selección
            if (current && current.section.id === section.id) {
                const next = { ...prev };
                delete next[subject.id];
                return next;
            }

            // Validar tope de créditos (25 UC) si es una materia nueva
            if (!current) {
                const nextCredits = selectedCredits + Number(subject.credits || 0);
                if (nextCredits > maxCredits) {
                    showFeedback(
                        'error',
                        `No puedes superar el límite máximo de ${maxCredits} UC (intentas cargar ${nextCredits} UC).`
                    );
                    return prev;
                }
            }

            return {
                ...prev,
                [subject.id]: {
                    subject,
                    section,
                    normalizedBlocks: normalizeScheduleBlocks(section.scheduleBlocks),
                },
            };
        });
    };

    // Enviar lote único a POST /enrollments
    const handleConfirmEnrollment = async () => {
        if (selectedEntries.length === 0) return;
        setSubmitting(true);
        setSubmitError('');

        const sectionIds = selectedEntries.map((item) => item.section.id);

        try {
            const { data } = await nautilusApi.post('/enrollments', { sectionIds });
            setConfirmModalOpen(false);
            setSelectedBySubject({});
            showFeedback('success', data?.message || 'Inscripción procesada exitosamente.');

            await Promise.all([refreshEnrollments(), fetchEligible(), refreshProfile()]);
        } catch (err) {
            const msg = extractApiError(err, 'No se pudo procesar la inscripción.');
            setSubmitError(msg);
            showFeedback('error', msg);
        } finally {
            setSubmitting(false);
        }
    };

    // Retirar materia mediante DELETE /enrollments/:sectionId
    const handleConfirmWithdraw = async () => {
        if (!withdrawTarget) return;
        setWithdrawing(true);
        try {
            const { data } = await nautilusApi.delete(`/enrollments/${withdrawTarget.sectionId}`);
            showFeedback(
                'success',
                data?.message || `${withdrawTarget.name} retirada correctamente.`
            );
            setWithdrawTarget(null);
            await Promise.all([refreshEnrollments(), refreshProfile()]);
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo retirar la materia.'));
        } finally {
            setWithdrawing(false);
        }
    };

    const toggleSemester = (sem) => {
        setCollapsedSemesters((prev) => {
            const next = new Set(prev);
            if (next.has(sem)) next.delete(sem);
            else next.add(sem);
            return next;
        });
    };

    // Agrupar asignaturas elegibles por semestre aplicando filtros
    const groupedSubjects = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const groups = {};

        eligibleSubjects.forEach((subject) => {
            if (semesterFilter !== 'ALL' && Number(subject.semester) !== Number(semesterFilter)) {
                return;
            }
            if (q) {
                const matchCode = (subject.code || '').toLowerCase().includes(q);
                const matchName = (subject.name || '').toLowerCase().includes(q);
                if (!matchCode && !matchName) return;
            }
            const sem = subject.semester || 1;
            if (!groups[sem]) groups[sem] = [];
            groups[sem].push(subject);
        });

        return Object.entries(groups)
            .map(([sem, list]) => ({
                semester: Number(sem),
                subjects: list.sort((a, b) => a.code.localeCompare(b.code)),
            }))
            .sort((a, b) => a.semester - b.semester);
    }, [eligibleSubjects, semesterFilter, searchQuery]);

    const availableSemesters = useMemo(() => {
        const set = new Set(eligibleSubjects.map((s) => Number(s.semester || 1)));
        return Array.from(set).sort((a, b) => a - b);
    }, [eligibleSubjects]);

    const withdrawDeadlineIso = addDaysToIso(term?.startDate, 21);
    const creditPercent = Math.min(100, Math.round((selectedCredits / maxCredits) * 100));

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto py-20 flex flex-col items-center justify-center gap-3">
                <Loader2 size={28} className="animate-spin theme-text-accent" />
                <p className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                    Consultando elegibilidad académica...
                </p>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-12 w-full">
            {/* Cabecera del Módulo */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
                <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary flex items-center gap-3 tracking-tight">
                            <BookOpen className="theme-text-accent shrink-0" size={26} />
                            <span>Inscripción Académica</span>
                        </h2>
                        {term && (
                            <span className="glass-pill text-[11px] uppercase tracking-widest px-3 py-1 rounded-full theme-text-accent">
                                Período {term.name}
                            </span>
                        )}
                    </div>
                    <p className="theme-text-secondary font-normal text-xs sm:text-sm mt-1">
                        {hasAlreadyEnrolled
                            ? 'Tu inscripción del semestre actual ya fue registrada. Aquí puedes revisar o retirar materias dentro del plazo reglamentario.'
                            : 'Selecciona una sección por asignatura (máximo 25 UC). El proceso de inscripción se confirma en un único intento por semestre.'}
                    </p>
                </div>

                <div className="flex items-center gap-2.5 w-full lg:w-auto justify-end">
                    <button
                        type="button"
                        onClick={() => {
                            fetchEligible();
                            refreshEnrollments();
                        }}
                        className="apple-btn-glass px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                        title="Actualizar estado"
                    >
                        <RefreshCw size={15} />
                        <span className="hidden sm:inline uppercase tracking-wider text-[11px]">
                            Actualizar
                        </span>
                    </button>

                    {hasAlreadyEnrolled && (
                        <>
                            <Link
                                to="/app/horario"
                                className="apple-btn-glass px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2"
                            >
                                <Calendar size={15} className="theme-text-accent" />
                                <span>Mi Horario</span>
                            </Link>
                            <Link
                                to="/app/documentos"
                                className="apple-btn-primary px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2"
                            >
                                <FileText size={15} />
                                <span>UPE-002</span>
                            </Link>
                        </>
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
                        onClick={() => setFeedback(null)}
                        className="apple-btn-glass w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* CASO A: No hay período activo */}
            {noActiveTermError && (
                <div className="glass-panel rounded-[2.25rem] p-10 text-center space-y-3">
                    <Lock size={34} className="mx-auto theme-text-accent opacity-80" />
                    <h3 className="text-lg font-semibold theme-text-primary">
                        Sin período académico activo
                    </h3>
                    <p className="text-xs theme-text-secondary max-w-md mx-auto">
                        {noActiveTermError}
                    </p>
                </div>
            )}

            {/* CASO B: El estudiante YA realizó su inscripción única del semestre */}
            {!noActiveTermError && hasAlreadyEnrolled && (
                <div className="space-y-5">
                    <div className="glass-panel rounded-[2rem] p-5 md:p-6 border border-emerald-400/30 bg-emerald-500/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div className="flex items-start gap-3">
                            <CheckCircle2 size={22} className="text-emerald-400 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <h3 className="text-sm font-semibold theme-text-primary uppercase tracking-wider">
                                    Inscripción procesada — Período {term?.name}
                                </h3>
                                <p className="text-xs theme-text-secondary">
                                    Ya completaste tu proceso único de inscripción para este semestre. Puedes retirar hasta{' '}
                                    <span className="theme-text-primary font-semibold">2 materias</span> dentro de las primeras 3 semanas desde el inicio de clases
                                    {withdrawDeadlineIso
                                        ? ` (límite estimado: ${formatDateLabel(withdrawDeadlineIso)})`
                                        : ''}
                                    .
                                </p>
                            </div>
                        </div>
                        <div className="glass-pill px-4 py-2.5 rounded-2xl text-center shrink-0">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Carga Activa
                            </p>
                            <p className="text-lg font-semibold theme-text-primary">
                                {ucInscritas} <span className="text-xs theme-text-accent">UC</span>
                            </p>
                        </div>
                    </div>

                    {materiasInscritas.length === 0 ? (
                        <div className="glass-panel rounded-[2.25rem] p-10 text-center space-y-2">
                            <BookOpen size={30} className="mx-auto theme-text-accent opacity-70" />
                            <p className="text-sm font-semibold theme-text-primary">
                                No tienes materias activas actualmente
                            </p>
                            <p className="text-xs theme-text-secondary">
                                Todas las asignaturas inscritas en este período fueron retiradas.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {materiasInscritas.map((item) => (
                                <div
                                    key={item.sectionId}
                                    className="glass-panel rounded-[2rem] p-5 flex flex-col justify-between gap-4 border border-current/10"
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                                    style={{ backgroundColor: item.colorHex }}
                                                />
                                                <span className="glass-pill text-[10px] uppercase tracking-widest theme-text-accent px-2.5 py-0.5 rounded-md font-semibold">
                                                    {item.code}
                                                </span>
                                                <span className="glass-pill text-[10px] uppercase px-2 py-0.5 rounded-md theme-text-secondary">
                                                    Sec. {item.sectionCode}
                                                </span>
                                            </div>
                                            <span className="text-[11px] font-semibold theme-text-primary">
                                                {item.credits} UC
                                            </span>
                                        </div>

                                        <div>
                                            <h4 className="font-semibold text-sm theme-text-primary leading-snug">
                                                {item.name}
                                            </h4>
                                            <p className="text-xs theme-text-secondary flex items-center gap-1.5 mt-1.5">
                                                <UserIcon size={13} className="theme-text-accent shrink-0" />
                                                <span className="truncate">{item.teacherName}</span>
                                            </p>
                                        </div>

                                        <div className="space-y-1.5 pt-2 border-t border-current/10">
                                            {item.scheduleBlocks.map((b) => (
                                                <div
                                                    key={b.id}
                                                    className="flex items-center justify-between gap-2 text-[11px] theme-text-secondary"
                                                >
                                                    <span className="flex items-center gap-1.5">
                                                        <Clock size={12} className="theme-text-accent shrink-0" />
                                                        <span className="theme-text-primary font-medium">
                                                            {b.dayShort}
                                                        </span>
                                                        <span>
                                                            {b.startTime}–{b.endTime}
                                                        </span>
                                                    </span>
                                                    <span className="glass-pill px-2 py-0.5 rounded-md text-[10px] flex items-center gap-1">
                                                        <MapPin size={10} />
                                                        {b.classroom}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setWithdrawTarget(item)}
                                        className="apple-btn-glass w-full py-2.5 rounded-xl text-xs uppercase tracking-wider text-rose-300 hover:bg-rose-500/15 border border-rose-400/25 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                                    >
                                        <LogOut size={14} />
                                        <span>Retirar Materia</span>
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* CASO C: Ventana de inscripción CERRADA (y aún no inscrito) */}
            {!noActiveTermError && !hasAlreadyEnrolled && !isEnrollmentOpen && (
                <div className="glass-panel rounded-[2.25rem] p-8 md:p-10 text-center space-y-4">
                    <div className="w-14 h-14 apple-card rounded-2xl flex items-center justify-center mx-auto">
                        <Lock size={26} className="text-amber-400" />
                    </div>
                    <div className="space-y-1.5">
                        <h3 className="text-xl font-semibold theme-text-primary">
                            Ventana de inscripción cerrada
                        </h3>
                        <p className="text-xs sm:text-sm theme-text-secondary max-w-lg mx-auto">
                            {term?.enrollmentStartDate && term?.enrollmentEndDate
                                ? `El proceso de inscripción para el período ${term.name} está habilitado únicamente del ${formatDateLabel(term.enrollmentStartDate)} al ${formatDateLabel(term.enrollmentEndDate)}.`
                                : `Control de Estudios aún no ha configurado las fechas de apertura de inscripciones para el período ${term?.name || 'actual'}.`}
                        </p>
                    </div>
                </div>
            )}

            {/* CASO D: Ventana de inscripción ABIERTA y estudiante elegible */}
            {!noActiveTermError && !hasAlreadyEnrolled && isEnrollmentOpen && (
                <div className="space-y-5">
                    {/* Barra pegajosa de control de créditos y confirmación */}
                    <div className="glass-panel rounded-[2rem] p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 sticky top-2 z-20">
                        <div className="flex-1 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="theme-text-secondary uppercase tracking-wider text-[11px]">
                                    Créditos Seleccionados ({selectedEntries.length}{' '}
                                    {selectedEntries.length === 1 ? 'materia' : 'materias'})
                                </span>
                                <span className="font-semibold theme-text-primary">
                                    {selectedCredits} / {maxCredits} UC
                                </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-current/10 overflow-hidden">
                                <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                        width: `${creditPercent}%`,
                                        background:
                                            selectedCredits > maxCredits
                                                ? '#f43f5e'
                                                : 'linear-gradient(90deg, #10b981, #eab308)',
                                    }}
                                />
                            </div>
                            {localConflicts.length > 0 && (
                                <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                                    <AlertTriangle size={13} className="shrink-0" />
                                    <span>
                                        Detectado {localConflicts.length} choque(s) de horario en tu selección actual.
                                    </span>
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                            {selectedEntries.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedBySubject({})}
                                    className="apple-btn-glass px-4 py-3 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                                >
                                    Limpiar
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={selectedEntries.length === 0}
                                onClick={() => {
                                    setSubmitError('');
                                    setConfirmModalOpen(true);
                                }}
                                className="apple-btn-primary px-6 py-3 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                                <Send size={15} />
                                <span>Revisar y Confirmar ({selectedEntries.length})</span>
                            </button>
                        </div>
                    </div>

                    {/* Filtros de búsqueda y semestre */}
                    <div className="glass-panel p-4 rounded-2xl flex flex-col sm:flex-row items-center gap-3">
                        <div className="flex-1 relative w-full">
                            <Search
                                className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                                size={16}
                            />
                            <input
                                type="text"
                                placeholder="Buscar materia elegible por código o nombre..."
                                className="nautilus-input w-full pl-11 pr-4 py-2.5 rounded-xl outline-none text-xs"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>

                        <select
                            className="nautilus-input w-full sm:w-52 px-4 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
                            value={semesterFilter}
                            onChange={(e) => setSemesterFilter(e.target.value)}
                        >
                            <option value="ALL" className="bg-[#112250] text-[#F5F4F0]">
                                Todos los semestres
                            </option>
                            {availableSemesters.map((sem) => (
                                <option key={sem} value={sem} className="bg-[#112250] text-[#F5F4F0]">
                                    Semestre {ROMANOS[sem - 1] || sem}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Listado de Materias Elegibles y sus Secciones */}
                    {groupedSubjects.length === 0 ? (
                        <div className="glass-panel rounded-[2.25rem] p-12 text-center space-y-2">
                            <BookOpen size={30} className="mx-auto theme-text-accent opacity-70" />
                            <p className="text-sm font-semibold theme-text-primary">
                                No se encontraron asignaturas elegibles con oferta abierta
                            </p>
                            <p className="text-xs theme-text-secondary">
                                Verifica los filtros aplicados o espera a que Control de Estudios cargue las secciones del período.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {groupedSubjects.map(({ semester, subjects }) => {
                                const isCollapsed = collapsedSemesters.has(semester);
                                const roman = ROMANOS[semester - 1] || semester;

                                return (
                                    <div
                                        key={semester}
                                        className="glass-panel rounded-[2rem] p-4 md:p-6 space-y-4"
                                    >
                                        <div
                                            onClick={() => toggleSemester(semester)}
                                            className="flex items-center justify-between cursor-pointer select-none px-1"
                                        >
                                            <h3 className="text-sm uppercase tracking-[0.18em] theme-text-primary pl-3 border-l-4 border-[#E7E2CE]">
                                                Semestre {roman}
                                            </h3>
                                            <div className="flex items-center gap-3">
                                                <span className="glass-pill text-[11px] theme-text-secondary px-3 py-1 rounded-full">
                                                    {subjects.length}{' '}
                                                    {subjects.length === 1 ? 'Materia' : 'Materias'}
                                                </span>
                                                {isCollapsed ? (
                                                    <ChevronDown size={18} className="theme-text-accent" />
                                                ) : (
                                                    <ChevronUp size={18} className="theme-text-accent" />
                                                )}
                                            </div>
                                        </div>

                                        {!isCollapsed && (
                                            <div className="space-y-4 pt-1">
                                                {subjects.map((subject) => {
                                                    const chosenEntry = selectedBySubject[subject.id];
                                                    const sections = subject.sections || [];

                                                    return (
                                                        <div
                                                            key={subject.id}
                                                            className={`apple-card rounded-2xl p-4 md:p-5 space-y-4 border transition-all ${
                                                                chosenEntry
                                                                    ? 'border-emerald-400/50 bg-emerald-500/5'
                                                                    : 'border-current/10'
                                                            }`}
                                                        >
                                                            {/* Encabezado de la Materia */}
                                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                                <div>
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <span className="glass-pill text-[10px] font-semibold uppercase tracking-widest theme-text-accent px-2.5 py-0.5 rounded-md">
                                                                            {subject.code}
                                                                        </span>
                                                                        <span className="glass-pill text-[10px] uppercase px-2 py-0.5 rounded-md theme-text-secondary">
                                                                            {subject.type === 'ELECTIVE'
                                                                                ? 'Electiva'
                                                                                : 'Obligatoria'}
                                                                        </span>
                                                                        <span className="text-[11px] font-semibold theme-text-primary">
                                                                            {subject.credits} UC
                                                                        </span>
                                                                    </div>
                                                                    <h4 className="text-base font-semibold theme-text-primary mt-1.5">
                                                                        {subject.name}
                                                                    </h4>
                                                                </div>

                                                                {chosenEntry && (
                                                                    <span className="glass-pill text-[10px] uppercase tracking-wider px-3 py-1.5 rounded-full text-emerald-300 border border-emerald-400/30 flex items-center gap-1.5 w-fit">
                                                                        <CheckCircle2 size={13} />
                                                                        <span>
                                                                            Sección {chosenEntry.section.code} elegida
                                                                        </span>
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {/* Tarjetas de Secciones */}
                                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                                                {sections.map((sec) => {
                                                                    const isSelected =
                                                                        chosenEntry?.section.id === sec.id;
                                                                    const available = Number(
                                                                        sec.availableSeats ??
                                                                        (sec.capacity || 0) -
                                                                        (sec.enrolledCount || 0)
                                                                    );
                                                                    const isFull = available <= 0;
                                                                    const teacherObj = sec.teacher || sec.user;
                                                                    const teacherName = teacherObj
                                                                        ? `${teacherObj.firstName || ''} ${teacherObj.lastName || ''}`.trim()
                                                                        : 'Por asignar';
                                                                    const blocks = normalizeScheduleBlocks(
                                                                        sec.scheduleBlocks
                                                                    );

                                                                    return (
                                                                        <button
                                                                            key={sec.id}
                                                                            type="button"
                                                                            disabled={isFull}
                                                                            onClick={() =>
                                                                                handleSelectSection(subject, sec)
                                                                            }
                                                                            className={`text-left rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                                                                                isFull
                                                                                    ? 'opacity-45 cursor-not-allowed border-current/10 glass-pill'
                                                                                    : isSelected
                                                                                        ? 'border-emerald-400 bg-emerald-500/15 shadow-md cursor-pointer'
                                                                                        : 'border-current/10 hover:border-current/35 glass-pill cursor-pointer'
                                                                            }`}
                                                                        >
                                                                            <div className="space-y-2.5 w-full">
                                                                                <div className="flex items-center justify-between gap-2">
                                                                                    <div className="flex items-center gap-2">
                                                                                        <span
                                                                                            className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                                            style={{
                                                                                                backgroundColor:
                                                                                                    sec.colorHex ||
                                                                                                    '#3B82F6',
                                                                                            }}
                                                                                        />
                                                                                        <span className="text-xs font-semibold theme-text-primary uppercase tracking-wider">
                                                                                            Sección {sec.code}
                                                                                        </span>
                                                                                    </div>
                                                                                    <span
                                                                                        className={`text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1 ${
                                                                                            isFull
                                                                                                ? 'bg-rose-500/20 text-rose-300'
                                                                                                : 'bg-current/10 theme-text-secondary'
                                                                                        }`}
                                                                                    >
                                                                                        <Users size={10} />
                                                                                        {isFull
                                                                                            ? 'Sin cupo'
                                                                                            : `${available} disp.`}
                                                                                    </span>
                                                                                </div>

                                                                                <p className="text-[11px] theme-text-secondary flex items-center gap-1.5 truncate">
                                                                                    <UserIcon
                                                                                        size={12}
                                                                                        className="theme-text-accent shrink-0"
                                                                                    />
                                                                                    <span className="truncate">
                                                                                        {teacherName}
                                                                                    </span>
                                                                                </p>

                                                                                <div className="space-y-1 pt-1 border-t border-current/10">
                                                                                    {blocks.map((b) => (
                                                                                        <div
                                                                                            key={b.id}
                                                                                            className="flex items-center justify-between gap-2 text-[11px] theme-text-secondary"
                                                                                        >
                                                                                            <span className="flex items-center gap-1">
                                                                                                <Clock
                                                                                                    size={11}
                                                                                                    className="theme-text-accent shrink-0"
                                                                                                />
                                                                                                <span className="theme-text-primary">
                                                                                                    {b.dayShort}
                                                                                                </span>
                                                                                                <span>
                                                                                                    {b.startTime}–
                                                                                                    {b.endTime}
                                                                                                </span>
                                                                                            </span>
                                                                                            <span className="text-[10px] truncate max-w-[95px]">
                                                                                                {b.classroom}
                                                                                            </span>
                                                                                        </div>
                                                                                    ))}
                                                                                </div>
                                                                            </div>

                                                                            <div
                                                                                className={`text-[10px] uppercase tracking-widest font-semibold pt-2 border-t border-current/10 flex items-center justify-between ${
                                                                                    isSelected
                                                                                        ? 'text-emerald-300'
                                                                                        : 'theme-text-accent'
                                                                                }`}
                                                                            >
                                                                                <span>
                                                                                    {isFull
                                                                                        ? 'Agotada'
                                                                                        : isSelected
                                                                                            ? 'Seleccionada (quitar)'
                                                                                            : 'Seleccionar sección'}
                                                                                </span>
                                                                                {isSelected && (
                                                                                    <CheckCircle2 size={14} />
                                                                                )}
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
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* MODAL: VISTA PREVIA Y CONFIRMACIÓN DE INSCRIPCIÓN ÚNICA */}
            {confirmModalOpen && (
                <div
                    className="fixed inset-0 bg-[#112250]/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => !submitting && setConfirmModalOpen(false)}
                >
                    <div
                        className="glass-panel rounded-[2.5rem] w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                            <div>
                                <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                    Período {term?.name} · {selectedCredits} / {maxCredits} UC
                                </span>
                                <h3 className="text-2xl font-semibold theme-text-primary">
                                    Confirmar Inscripción
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setConfirmModalOpen(false)}
                                className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar space-y-5">
                            {/* Aviso de intento único */}
                            <div className="apple-card border border-amber-400/35 bg-amber-500/10 p-4 rounded-2xl flex items-start gap-3">
                                <AlertTriangle size={18} className="text-amber-300 shrink-0 mt-0.5" />
                                <p className="text-xs theme-text-primary leading-relaxed">
                                    <strong>Proceso único por semestre:</strong> una vez confirmada tu inscripción, no podrás agregar nuevas materias en este período. Revisa cuidadosamente tus secciones y horarios antes de enviar.
                                </p>
                            </div>

                            {/* Alertas de choque local */}
                            {localConflicts.length > 0 && (
                                <div className="apple-card border border-rose-400/40 bg-rose-500/10 p-4 rounded-2xl space-y-1.5">
                                    <p className="text-xs font-semibold text-rose-300 uppercase tracking-wider">
                                        Choques de horario detectados
                                    </p>
                                    {localConflicts.map((c, idx) => (
                                        <p key={idx} className="text-xs theme-text-primary">
                                            • {c}
                                        </p>
                                    ))}
                                </div>
                            )}

                            {/* Error real devuelto por el backend (409 / 400) */}
                            {submitError && (
                                <div className="apple-card border border-rose-400/50 bg-rose-500/15 p-4 rounded-2xl flex items-start gap-2.5 text-xs theme-text-primary">
                                    <AlertCircle size={17} className="text-rose-300 shrink-0 mt-0.5" />
                                    <span>{submitError}</span>
                                </div>
                            )}

                            {/* Resumen de Materias */}
                            <div className="space-y-2.5">
                                <h4 className="text-[11px] uppercase tracking-widest theme-text-secondary">
                                    Secciones Seleccionadas ({selectedEntries.length})
                                </h4>
                                <div className="space-y-2">
                                    {selectedEntries.map(({ subject, section }) => (
                                        <div
                                            key={section.id}
                                            className="apple-card px-4 py-3 rounded-xl flex items-center justify-between gap-3"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span
                                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                                    style={{
                                                        backgroundColor: section.colorHex || '#3B82F6',
                                                    }}
                                                />
                                                <span className="glass-pill text-[10px] px-2 py-0.5 rounded-md theme-text-accent font-semibold shrink-0">
                                                    {subject.code}
                                                </span>
                                                <span className="text-xs font-semibold theme-text-primary truncate">
                                                    {subject.name}
                                                </span>
                                            </div>
                                            <span className="text-[11px] theme-text-secondary shrink-0">
                                                Sec. {section.code} · {subject.credits} UC
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Vista previa del Horario Semanal */}
                            <div className="space-y-2.5">
                                <h4 className="text-[11px] uppercase tracking-widest theme-text-secondary">
                                    Vista Previa del Horario
                                </h4>
                                <div className="apple-card p-4 rounded-2xl space-y-2">
                                    {previewBlocks.map((b, idx) => (
                                        <div
                                            key={`${b.subjectCode}-${idx}`}
                                            className="flex items-center justify-between gap-3 text-xs py-1 border-b border-current/5 last:border-0"
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className="w-2 h-2 rounded-full shrink-0"
                                                    style={{ backgroundColor: b.colorHex }}
                                                />
                                                <span className="font-semibold theme-text-primary w-20 shrink-0">
                                                    {b.dayLabel}
                                                </span>
                                                <span className="theme-text-secondary shrink-0">
                                                    {b.startTime}–{b.endTime}
                                                </span>
                                                <span className="theme-text-accent font-semibold truncate">
                                                    {b.subjectCode} ({b.sectionCode})
                                                </span>
                                            </div>
                                            <span className="glass-pill text-[10px] px-2 py-0.5 rounded-md theme-text-secondary shrink-0">
                                                {b.classroom}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-3 pt-2">
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => setConfirmModalOpen(false)}
                                    className="apple-btn-glass flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
                                >
                                    Volver y ajustar
                                </button>
                                <button
                                    type="button"
                                    disabled={submitting || localConflicts.length > 0}
                                    onClick={handleConfirmEnrollment}
                                    className="apple-btn-primary flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                    {submitting ? (
                                        <Loader2 size={16} className="animate-spin" />
                                    ) : (
                                        <CheckCircle2 size={16} />
                                    )}
                                    <span>
                                        {submitting
                                            ? 'Procesando inscripción...'
                                            : 'Confirmar Inscripción Definitiva'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: CONFIRMACIÓN DE RETIRO DE MATERIA */}
            {withdrawTarget && (
                <div
                    className="fixed inset-0 bg-[#112250]/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => !withdrawing && setWithdrawTarget(null)}
                >
                    <div
                        className="glass-panel rounded-[2.25rem] w-full max-w-md p-6 md:p-8 space-y-5"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <span className="text-[10px] uppercase tracking-[0.2em] text-rose-300 block mb-1">
                                    Retiro Reglamentario
                                </span>
                                <h3 className="text-xl font-semibold theme-text-primary">
                                    ¿Retirar esta asignatura?
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={withdrawing}
                                onClick={() => setWithdrawTarget(null)}
                                className="apple-btn-glass w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="apple-card p-4 rounded-2xl space-y-1">
                            <p className="text-[11px] uppercase tracking-widest theme-text-accent font-semibold">
                                {withdrawTarget.code} · Sección {withdrawTarget.sectionCode}
                            </p>
                            <p className="text-sm font-semibold theme-text-primary">
                                {withdrawTarget.name}
                            </p>
                            <p className="text-xs theme-text-secondary">
                                {withdrawTarget.credits} UC · {withdrawTarget.teacherName}
                            </p>
                        </div>

                        <p className="text-xs theme-text-secondary leading-relaxed">
                            Esta acción pasará la sección a estado <strong className="theme-text-primary">WITHDRAWN</strong> y la eliminará de tu horario y aula virtual. Recuerda que el límite es de máximo 2 retiros dentro de los primeros 21 días desde el inicio de clases.
                        </p>

                        <div className="flex gap-3">
                            <button
                                type="button"
                                disabled={withdrawing}
                                onClick={() => setWithdrawTarget(null)}
                                className="apple-btn-glass flex-1 py-3 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                disabled={withdrawing}
                                onClick={handleConfirmWithdraw}
                                className="flex-1 py-3 rounded-xl text-xs uppercase tracking-wider font-semibold bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                            >
                                {withdrawing ? (
                                    <Loader2 size={15} className="animate-spin" />
                                ) : (
                                    <LogOut size={15} />
                                )}
                                <span>{withdrawing ? 'Retirando...' : 'Sí, Retirar'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                .nautilus-input {
                    background: var(--glass-card-bg);
                    border: 1px solid var(--glass-border);
                    color: var(--text-primary);
                    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                }
                .nautilus-input:focus {
                    background: var(--glass-panel-bg);
                    border-color: var(--glass-border-hover);
                }
            `}</style>
        </div>
    );
};

export default Enrollment;