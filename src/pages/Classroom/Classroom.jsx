import React, { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
    MessageSquare,
    ClipboardList,
    Award,
    Users,
    ArrowLeft,
    BookOpen,
    Calendar,
    MapPin,
    Mail,
    ChevronRight,
    RefreshCw,
    Plus,
    CheckCircle2,
    AlertCircle,
    Loader2,
    X,
    Info,
    Layers,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { usePensum, normalizeScheduleBlocks } from '../../context/PensumContext';
import PostsTab from './components/PostsTab';
import AssignmentsTab from './components/AssignmentsTab';
import GradebookTab from './components/GradebookTab';
import GradingModal from './components/GradingModal';

const Classroom = () => {
    const { user } = useAuth();
    const { activeTerm } = usePensum();
    const location = useLocation();

    const userRole = String(user?.role || 'STUDENT').toUpperCase();
    const isStudent = userRole === 'STUDENT';
    const canManage = userRole === 'TEACHER' || userRole === 'ADMIN';

    // Lista de aulas desde GET /classroom/sections
    const [sections, setSections] = useState([]);
    const [loadingSections, setLoadingSections] = useState(true);

    // Aula seleccionada y detalle real desde GET /classroom/sections/:sectionId
    const [activeSectionId, setActiveSectionId] = useState(
        () => location.state?.sectionId || null
    );
    const [sectionDetail, setSectionDetail] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const [activeTab, setActiveTab] = useState('muro'); // 'muro' | 'evaluaciones' | 'libreta' | 'info'
    const [feedback, setFeedback] = useState(null);

    // Estado del modal de corrección multimedia (Parte C)
    const [gradingContext, setGradingContext] = useState(null);
    const [gradebookRefreshKey, setGradebookRefreshKey] = useState(0);

    const showFeedback = useCallback((type, text) => {
        setFeedback({ type, text });
    }, []);

    useEffect(() => {
        if (!feedback) return;
        const timer = setTimeout(() => setFeedback(null), 6000);
        return () => clearTimeout(timer);
    }, [feedback]);

    const fetchMySections = useCallback(async () => {
        setLoadingSections(true);
        try {
            const { data } = await nautilusApi.get('/classroom/sections');
            setSections(Array.isArray(data) ? data : []);
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudieron cargar tus aulas virtuales.'));
            setSections([]);
        } finally {
            setLoadingSections(false);
        }
    }, [showFeedback]);

    useEffect(() => {
        fetchMySections();
    }, [fetchMySections]);

    // Abrir aula automáticamente si llega un sectionId desde Dashboard o Horario
    useEffect(() => {
        const targetId = location.state?.sectionId;
        if (targetId) {
            setActiveSectionId(Number(targetId));
            setActiveTab('muro');
        }
    }, [location.state]);

    const fetchSectionDetail = useCallback(
        async (sectionId) => {
            if (!sectionId) {
                setSectionDetail(null);
                return;
            }
            setLoadingDetail(true);
            try {
                const { data } = await nautilusApi.get(`/classroom/sections/${sectionId}`);
                setSectionDetail(data);
            } catch (err) {
                showFeedback(
                    'error',
                    extractApiError(err, 'No se pudo abrir el detalle de la sección seleccionada.')
                );
                setActiveSectionId(null);
                setSectionDetail(null);
            } finally {
                setLoadingDetail(false);
            }
        },
        [showFeedback]
    );

    useEffect(() => {
        if (activeSectionId) {
            fetchSectionDetail(activeSectionId);
        } else {
            setSectionDetail(null);
        }
    }, [activeSectionId, fetchSectionDetail]);

    const updateSectionCount = useCallback((sectionId, field, nextValue) => {
        setSections((prev) => {
            let changed = false;
            const next = prev.map((sec) => {
                if (sec.id !== sectionId) return sec;
                if (sec._count?.[field] === nextValue) return sec;
                changed = true;
                return {
                    ...sec,
                    _count: {
                        ...(sec._count || {}),
                        [field]: nextValue,
                    },
                };
            });
            return changed ? next : prev;
        });
    }, []);

    const handlePostsCountChange = useCallback(
        (total) => {
            if (activeSectionId) {
                updateSectionCount(activeSectionId, 'classroomPosts', total);
            }
        },
        [activeSectionId, updateSectionCount]
    );

    const handleAssignmentsCountChange = useCallback(
        (total) => {
            if (activeSectionId) {
                updateSectionCount(activeSectionId, 'assignments', total);
            }
        },
        [activeSectionId, updateSectionCount]
    );

    const handleOpenSection = (sectionId) => {
        setActiveTab('muro');
        setGradingContext(null);
        setActiveSectionId(sectionId);
    };

    const handleBackToList = () => {
        setActiveSectionId(null);
        setSectionDetail(null);
        setGradingContext(null);
        fetchMySections();
    };

    const handleOpenGradingModal = useCallback((assignment, submission, reloadSubmissions) => {
        setGradingContext({ assignment, submission, reloadSubmissions });
    }, []);

    const handleGradingSaved = useCallback(async () => {
        if (gradingContext?.reloadSubmissions) {
            await gradingContext.reloadSubmissions();
        }
        setGradebookRefreshKey((k) => k + 1);
    }, [gradingContext]);

    const handleSectionClosed = useCallback(async () => {
        if (activeSectionId) {
            await fetchSectionDetail(activeSectionId);
        }
        await fetchMySections();
    }, [activeSectionId, fetchSectionDetail, fetchMySections]);

    const feedbackBanner = feedback && (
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
    );

    // =========================================================
    // VISTA 1: DIRECTORIO DE AULAS (GET /classroom/sections)
    // =========================================================
    if (!activeSectionId) {
        return (
            <div className="max-w-6xl mx-auto flex flex-col space-y-6 pb-12 w-full">
                <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary flex items-center gap-3 tracking-tight">
                            <BookOpen className="theme-text-accent shrink-0" size={26} />
                            <span>
                                {userRole === 'ADMIN'
                                    ? 'Supervisión de Aulas Virtuales'
                                    : userRole === 'TEACHER'
                                        ? 'Mis Cátedras y Aulas'
                                        : 'Mis Aulas Virtuales'}
                            </span>
                        </h2>
                        <p className="text-xs sm:text-sm theme-text-secondary font-normal mt-1">
                            {canManage
                                ? 'Gestiona el tablón de avisos, material multimedia, evaluaciones, correcciones y actas de las secciones del período activo.'
                                : 'Accede al tablón de anuncios, material de estudio, entregas y libreta de tus asignaturas inscritas.'}
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        {activeTerm && (
                            <span className="glass-pill px-4 py-2 rounded-2xl text-[11px] uppercase tracking-widest theme-text-accent">
                                Período {activeTerm.name}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={fetchMySections}
                            className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                            title="Actualizar aulas"
                        >
                            <RefreshCw
                                size={15}
                                className={loadingSections ? 'animate-spin' : ''}
                            />
                        </button>
                    </div>
                </div>

                {feedbackBanner}

                {loadingSections ? (
                    <div className="glass-panel rounded-[2.25rem] p-16 flex flex-col items-center justify-center gap-3">
                        <Loader2 size={28} className="animate-spin theme-text-accent" />
                        <p className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                            Cargando aulas virtuales...
                        </p>
                    </div>
                ) : sections.length === 0 ? (
                    <div className="glass-panel rounded-[2.25rem] p-12 flex flex-col items-center justify-center min-h-[340px] text-center space-y-4">
                        <BookOpen size={52} className="theme-text-secondary opacity-40" />
                        <div>
                            <p className="theme-text-primary font-semibold text-lg">
                                No hay aulas disponibles en el período activo
                            </p>
                            <p className="theme-text-secondary text-xs font-normal mt-1 max-w-md">
                                {isStudent
                                    ? 'Tus espacios de Aula Virtual aparecerán automáticamente al procesar tu inscripción académica del semestre.'
                                    : userRole === 'TEACHER'
                                        ? 'Aún no tienes secciones asignadas por Control de Estudios para el período académico activo.'
                                        : 'Crea o importa secciones en el Panel Administrador dentro del período activo.'}
                            </p>
                        </div>
                        {isStudent && (
                            <Link
                                to="/app/inscripciones"
                                className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-xs uppercase tracking-wider"
                            >
                                <Plus size={16} />
                                <span>Ir a Inscripciones</span>
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {sections.map((sec) => {
                            const accentColor = sec.colorHex || '#3B82F6';
                            const teacherName = sec.user
                                ? `${sec.user.firstName || ''} ${sec.user.lastName || ''}`.trim()
                                : 'Docente por asignar';
                            const teacherSeed = encodeURIComponent(
                                teacherName || sec.subject?.code || 'UMC'
                            );

                            return (
                                <div
                                    key={sec.id}
                                    onClick={() => handleOpenSection(sec.id)}
                                    className="apple-card rounded-[2rem] p-6 flex flex-col justify-between cursor-pointer group relative overflow-hidden"
                                >
                                    <div
                                        className="absolute top-0 left-0 right-0 h-1.5"
                                        style={{ backgroundColor: accentColor }}
                                    />

                                    <div className="pb-5 border-b border-current/10">
                                        <div className="flex justify-between items-start gap-2">
                                            <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-md theme-text-accent font-semibold">
                                                {sec.subject?.code}
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                <span className="glass-pill text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md theme-text-primary">
                                                    Sec. {sec.code}
                                                </span>
                                                <span className="glass-pill text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md theme-text-secondary">
                                                    {sec.subject?.credits} UC
                                                </span>
                                            </div>
                                        </div>
                                        <h3 className="font-semibold theme-text-primary text-lg leading-snug mt-3">
                                            {sec.subject?.name}
                                        </h3>
                                    </div>

                                    <div className="pt-5 flex-1 flex flex-col justify-between space-y-5">
                                        <div className="space-y-4">
                                            <div className="flex items-center gap-3">
                                                <img
                                                    src={`https://api.dicebear.com/7.x/initials/svg?seed=${teacherSeed}&backgroundColor=1e3a8a`}
                                                    alt={teacherName}
                                                    className="w-10 h-10 rounded-full border border-current/20"
                                                />
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold theme-text-primary truncate">
                                                        {teacherName}
                                                    </p>
                                                    <p className="text-[10px] theme-text-secondary uppercase tracking-widest font-normal">
                                                        Docente Titular
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap gap-2 text-[11px] theme-text-secondary">
                                                {typeof sec._count?.enrollments === 'number' && (
                                                    <span className="glass-pill px-2.5 py-1 rounded-lg flex items-center gap-1">
                                                        <Users size={12} className="text-emerald-400" />
                                                        {sec._count.enrollments} alumnos
                                                    </span>
                                                )}
                                                <span className="glass-pill px-2.5 py-1 rounded-lg flex items-center gap-1">
                                                    <MessageSquare
                                                        size={12}
                                                        className="theme-text-accent"
                                                    />
                                                    {sec._count?.classroomPosts ?? 0} avisos
                                                </span>
                                                <span className="glass-pill px-2.5 py-1 rounded-lg flex items-center gap-1">
                                                    <ClipboardList
                                                        size={12}
                                                        className="theme-text-accent"
                                                    />
                                                    {sec._count?.assignments ?? 0} eval.
                                                </span>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            className="apple-btn-glass w-full py-3 rounded-xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 group-hover:apple-btn-primary transition-all cursor-pointer"
                                        >
                                            <span>Ingresar al Aula</span>
                                            <ChevronRight
                                                size={15}
                                                className="group-hover:translate-x-1 transition-transform"
                                            />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    }

    // =========================================================
    // VISTA 2: INTERIOR DEL AULA (GET /classroom/sections/:id)
    // =========================================================
    if (loadingDetail && !sectionDetail) {
        return (
            <div className="max-w-6xl mx-auto py-20 flex flex-col items-center justify-center gap-3">
                <Loader2 size={28} className="animate-spin theme-text-accent" />
                <p className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                    Abriendo aula virtual...
                </p>
            </div>
        );
    }

    if (!sectionDetail) return null;

    const teacherName = sectionDetail.user
        ? `${sectionDetail.user.firstName || ''} ${sectionDetail.user.lastName || ''}`.trim()
        : 'Docente por asignar';
    const teacherSeed = encodeURIComponent(
        teacherName || sectionDetail.subject?.code || 'UMC'
    );
    const normalizedBlocks = normalizeScheduleBlocks(sectionDetail.scheduleBlocks || []);

    const INNER_TABS = [
        { id: 'muro', icon: MessageSquare, label: 'Tablón' },
        { id: 'evaluaciones', icon: ClipboardList, label: 'Evaluaciones' },
        { id: 'libreta', icon: Award, label: 'Calificaciones' },
        { id: 'info', icon: Info, label: 'Información' },
    ];

    return (
        <div className="max-w-6xl mx-auto flex flex-col space-y-6 pb-12 w-full">
            {/* Header del Aula */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div
                    className="absolute top-0 left-0 right-0 h-1.5"
                    style={{ backgroundColor: sectionDetail.colorHex || '#3B82F6' }}
                />
                <div className="absolute top-0 right-0 p-8 opacity-5 pointer-events-none">
                    <BookOpen size={180} className="transform rotate-12 -translate-y-6 translate-x-6" />
                </div>

                <div className="relative z-10 space-y-2">
                    <button
                        type="button"
                        onClick={handleBackToList}
                        className="apple-btn-glass px-3.5 py-1.5 rounded-full flex items-center gap-2 text-[11px] uppercase tracking-widest mb-2 cursor-pointer w-fit"
                    >
                        <ArrowLeft size={14} />
                        <span>Volver a Mis Aulas</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                        <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-md theme-text-accent font-semibold">
                            {sectionDetail.subject?.code}
                        </span>
                        <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-md theme-text-primary flex items-center gap-1">
                            <Layers size={12} /> Sección {sectionDetail.code}
                        </span>
                        <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-md theme-text-secondary">
                            {sectionDetail.subject?.credits} UC
                        </span>
                        {sectionDetail.academicTerm?.name && (
                            <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-md text-emerald-400">
                                {sectionDetail.academicTerm.name}
                            </span>
                        )}
                    </div>

                    <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary leading-tight tracking-tight pt-1">
                        {sectionDetail.subject?.name}
                    </h2>
                </div>

                <div className="relative z-10 apple-card px-5 py-4 rounded-2xl flex items-center gap-3.5 w-fit">
                    <div className="w-10 h-10 rounded-xl glass-pill flex items-center justify-center theme-text-accent">
                        <Users size={19} />
                    </div>
                    <div>
                        <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                            Estudiantes Activos
                        </p>
                        <p className="text-xl font-semibold theme-text-primary leading-none mt-1">
                            {sectionDetail.studentsCount ?? 0}{' '}
                            <span className="text-xs font-normal theme-text-secondary">
                                / {sectionDetail.capacity} cupos
                            </span>
                        </p>
                    </div>
                </div>
            </div>

            {feedbackBanner}

            <div className="flex flex-col lg:flex-row gap-6">
                {/* Barra Lateral Interna + Horarios */}
                <div className="lg:w-72 shrink-0 flex flex-col gap-5">
                    <nav className="glass-panel rounded-[2rem] p-3 flex flex-row lg:flex-col gap-1.5 overflow-x-auto custom-scrollbar">
                        {INNER_TABS.map((tab) => {
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-xs uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                                        active
                                            ? 'apple-btn-primary'
                                            : 'theme-text-secondary hover:theme-text-primary'
                                    }`}
                                >
                                    <tab.icon size={17} className={active ? '' : 'theme-text-accent'} />
                                    <span>{tab.label}</span>
                                </button>
                            );
                        })}
                    </nav>

                    {/* Tarjeta Docente + Horarios en Desktop */}
                    <div className="glass-panel rounded-[2rem] p-5 hidden lg:block space-y-5">
                        <div className="flex items-center gap-3 pb-4 border-b border-current/10">
                            <img
                                src={`https://api.dicebear.com/7.x/initials/svg?seed=${teacherSeed}&backgroundColor=1e3a8a`}
                                alt={teacherName}
                                className="w-11 h-11 rounded-xl border border-current/20"
                            />
                            <div className="min-w-0">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                    Docente Titular
                                </p>
                                <p className="text-xs font-semibold theme-text-primary truncate mt-0.5">
                                    {teacherName}
                                </p>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <h4 className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Bloques de Horario
                            </h4>
                            {normalizedBlocks.length > 0 ? (
                                <div className="space-y-3 text-xs">
                                    {normalizedBlocks.map((b) => (
                                        <div key={b.id} className="flex items-start gap-3">
                                            <div className="p-2 rounded-xl glass-pill theme-text-accent shrink-0">
                                                <Calendar size={14} />
                                            </div>
                                            <div>
                                                <p className="font-semibold theme-text-primary">
                                                    {b.dayLabel}
                                                </p>
                                                <p className="theme-text-secondary font-normal">
                                                    {b.startTime} a {b.endTime}
                                                </p>
                                                <p className="text-[11px] theme-text-accent flex items-center gap-1 mt-0.5">
                                                    <MapPin size={11} /> {b.classroom}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs theme-text-secondary font-normal">
                                    Sin bloques horarios registrados.
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Contenido Principal */}
                <div className="flex-1 glass-panel rounded-[2.25rem] p-6 md:p-8 min-w-0">
                    {activeTab === 'muro' && (
                        <PostsTab
                            sectionId={sectionDetail.id}
                            canManage={canManage}
                            showFeedback={showFeedback}
                            onPostsCountChange={handlePostsCountChange}
                        />
                    )}

                    {activeTab === 'evaluaciones' && (
                        <AssignmentsTab
                            sectionId={sectionDetail.id}
                            canManage={canManage}
                            isStudent={isStudent}
                            showFeedback={showFeedback}
                            onAssignmentsCountChange={handleAssignmentsCountChange}
                            onOpenGradingModal={canManage ? handleOpenGradingModal : null}
                        />
                    )}

                    {activeTab === 'libreta' && (
                        <GradebookTab
                            sectionId={sectionDetail.id}
                            canManage={canManage}
                            isStudent={isStudent}
                            showFeedback={showFeedback}
                            refreshKey={gradebookRefreshKey}
                            onSectionClosed={handleSectionClosed}
                        />
                    )}

                    {activeTab === 'info' && (
                        <div className="space-y-6">
                            <div>
                                <h3 className="text-[10px] uppercase tracking-widest theme-text-secondary mb-3 border-b border-current/10 pb-2">
                                    Docente Titular
                                </h3>
                                <div className="apple-card p-5 rounded-2xl flex items-center gap-4">
                                    <img
                                        src={`https://api.dicebear.com/7.x/initials/svg?seed=${teacherSeed}&backgroundColor=1e3a8a`}
                                        alt={teacherName}
                                        className="w-14 h-14 rounded-2xl border border-current/20"
                                    />
                                    <div className="min-w-0">
                                        <p className="font-semibold theme-text-primary text-base">
                                            {teacherName}
                                        </p>
                                        <p className="text-xs theme-text-secondary font-normal flex items-center gap-1.5 mt-1">
                                            <Mail size={13} className="theme-text-accent shrink-0" />
                                            <span className="truncate">
                                                {sectionDetail.user?.email ||
                                                    'Correo institucional no disponible'}
                                            </span>
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-[10px] uppercase tracking-widest theme-text-secondary mb-3 border-b border-current/10 pb-2">
                                    Detalles de la Sección
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                    <div className="apple-card p-4 rounded-2xl">
                                        <p className="text-[10px] uppercase theme-text-secondary">
                                            Asignatura
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1">
                                            {sectionDetail.subject?.code} —{' '}
                                            {sectionDetail.subject?.name}
                                        </p>
                                    </div>
                                    <div className="apple-card p-4 rounded-2xl">
                                        <p className="text-[10px] uppercase theme-text-secondary">
                                            Sección y Créditos
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1">
                                            Sección {sectionDetail.code} · Semestre{' '}
                                            {sectionDetail.subject?.semester} ·{' '}
                                            {sectionDetail.subject?.credits} UC
                                        </p>
                                    </div>
                                    <div className="apple-card p-4 rounded-2xl">
                                        <p className="text-[10px] uppercase theme-text-secondary">
                                            Período Académico
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1">
                                            {sectionDetail.academicTerm?.name || 'Activo'}
                                        </p>
                                    </div>
                                    <div className="apple-card p-4 rounded-2xl">
                                        <p className="text-[10px] uppercase theme-text-secondary">
                                            Estudiantes Inscritos
                                        </p>
                                        <p className="font-semibold theme-text-primary mt-1">
                                            {sectionDetail.studentsCount ?? 0} /{' '}
                                            {sectionDetail.capacity} cupos
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-[10px] uppercase tracking-widest theme-text-secondary mb-3 border-b border-current/10 pb-2">
                                    Horario de Clases
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {normalizedBlocks.map((b) => (
                                        <div
                                            key={b.id}
                                            className="apple-card p-4 rounded-2xl flex items-center justify-between gap-3 text-xs"
                                        >
                                            <div>
                                                <p className="font-semibold theme-text-primary">
                                                    {b.dayLabel}
                                                </p>
                                                <p className="theme-text-secondary font-normal mt-0.5">
                                                    {b.startTime} – {b.endTime}
                                                </p>
                                            </div>
                                            <span className="glass-pill px-3 py-1 rounded-lg text-[11px] theme-text-accent flex items-center gap-1">
                                                <MapPin size={12} /> {b.classroom}
                                            </span>
                                        </div>
                                    ))}
                                    {normalizedBlocks.length === 0 && (
                                        <p className="text-xs theme-text-secondary font-normal">
                                            Esta sección no tiene bloques horarios configurados.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Modal de Corrección Multimedia (Parte C) */}
            {gradingContext && (
                <GradingModal
                    sectionId={sectionDetail.id}
                    assignment={gradingContext.assignment}
                    submission={gradingContext.submission}
                    onClose={() => setGradingContext(null)}
                    onSaved={handleGradingSaved}
                    showFeedback={showFeedback}
                />
            )}
        </div>
    );
};

export default Classroom;
