import React, { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Target,
    Award,
    Sparkles,
    Calendar,
    Book,
    TrendingUp,
    ChevronRight,
    MapPin,
    GraduationCap,
    FileText,
    MessageSquare,
    Newspaper,
    Users,
    Layers,
    ClipboardList,
    Image as ImageIcon,
    Loader2,
} from 'lucide-react';
import nautilusApi, { resolveMediaUrl } from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { usePensum } from '../../context/PensumContext';

const timeToMinutes = (hhmm = '08:00') => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

const formatNewsDate = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('es-VE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const NewsWidget = ({ latestNews, loadingNews, onOpenArticle }) => (
    <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2.5">
                <Newspaper className="theme-text-accent" size={20} />
                <span>Novedades Institucionales</span>
            </h3>
            <Link
                to="/app/noticias"
                className="apple-btn-glass px-3.5 py-1.5 rounded-full text-[11px] uppercase tracking-wider flex items-center gap-1"
            >
                <span>Ver todas</span>
                <ChevronRight size={13} />
            </Link>
        </div>

        {loadingNews ? (
            <div className="py-10 flex items-center justify-center gap-2.5 text-xs theme-text-secondary">
                <Loader2 size={18} className="animate-spin theme-text-accent" />
                <span>Cargando novedades...</span>
            </div>
        ) : latestNews.length === 0 ? (
            <div className="glass-pill rounded-2xl p-7 text-center text-xs theme-text-secondary font-normal">
                No hay comunicados institucionales publicados por el momento.
            </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {latestNews.map((item) => {
                    const imageUrl = resolveMediaUrl(item.mediaAsset?.fileUrl);
                    return (
                        <article
                            key={item.id}
                            onClick={() => onOpenArticle(item.id)}
                            className="apple-card rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer group"
                        >
                            <div>
                                <div className="h-36 w-full overflow-hidden border-b border-current/10 relative flex items-center justify-center bg-current/5">
                                    {imageUrl ? (
                                        <img
                                            src={imageUrl}
                                            alt={item.title}
                                            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                                        />
                                    ) : (
                                        <ImageIcon size={24} className="theme-text-secondary opacity-40" />
                                    )}
                                    <span className="absolute top-2.5 left-2.5 glass-pill px-2.5 py-0.5 rounded-full text-[10px] theme-text-primary">
                                        {formatNewsDate(item.publishedAt)}
                                    </span>
                                </div>
                                <div className="p-4 space-y-1.5">
                                    <h4 className="text-sm font-semibold theme-text-primary leading-snug line-clamp-2">
                                        {item.title}
                                    </h4>
                                    <p className="text-xs theme-text-secondary font-normal line-clamp-2">
                                        {item.summary}
                                    </p>
                                </div>
                            </div>
                            <div className="px-4 py-3 border-t border-current/10 flex items-center justify-end text-[11px] theme-text-accent uppercase tracking-wider">
                                <span className="flex items-center gap-1">
                                    Leer comunicado
                                    <ChevronRight
                                        size={13}
                                        className="transition-transform group-hover:translate-x-1"
                                    />
                                </span>
                            </div>
                        </article>
                    );
                })}
            </div>
        )}
    </div>
);

const Dashboard = () => {
    const { user, loadingAuth } = useAuth();
    const { theme } = useTheme();
    const {
        ucAprobadas,
        materiasAprobadas,
        materiasInscritas,
        ucInscritas,
        totalesCarrera,
        loading,
        indiceAcademico,
        activeTerm,
    } = usePensum();

    const navigate = useNavigate();
    const logoSrc = theme === 'light' ? '/logoazul.webp' : '/logoivory.webp';

    // Últimas 3 noticias publicadas (GET /news?page=1&limit=3)
    const [latestNews, setLatestNews] = useState([]);
    const [loadingNews, setLoadingNews] = useState(false);

    // Secciones asignadas al docente (GET /classroom/sections)
    const [teacherSections, setTeacherSections] = useState([]);
    const [loadingTeacherSections, setLoadingTeacherSections] = useState(false);

    const userRole = String(user?.role || '').toUpperCase();

    useEffect(() => {
        if (!user) return;
        let cancelled = false;

        const fetchLatestNews = async () => {
            setLoadingNews(true);
            try {
                const { data } = await nautilusApi.get('/news', {
                    params: { page: 1, limit: 3 },
                });
                if (!cancelled) {
                    setLatestNews(Array.isArray(data?.data) ? data.data : []);
                }
            } catch {
                if (!cancelled) setLatestNews([]);
            } finally {
                if (!cancelled) setLoadingNews(false);
            }
        };

        fetchLatestNews();
        return () => {
            cancelled = true;
        };
    }, [user]);

    useEffect(() => {
        if (!user || userRole !== 'TEACHER') {
            setTeacherSections([]);
            return;
        }
        let cancelled = false;

        const fetchTeacherSections = async () => {
            setLoadingTeacherSections(true);
            try {
                const { data } = await nautilusApi.get('/classroom/sections');
                if (!cancelled) {
                    setTeacherSections(Array.isArray(data) ? data : []);
                }
            } catch {
                if (!cancelled) setTeacherSections([]);
            } finally {
                if (!cancelled) setLoadingTeacherSections(false);
            }
        };

        fetchTeacherSections();
        return () => {
            cancelled = true;
        };
    }, [user, userRole]);

    const teacherStats = useMemo(() => {
        const totalStudents = teacherSections.reduce(
            (acc, s) => acc + Number(s._count?.enrollments || 0),
            0
        );
        const totalAssignments = teacherSections.reduce(
            (acc, s) => acc + Number(s._count?.assignments || 0),
            0
        );
        const totalPosts = teacherSections.reduce(
            (acc, s) => acc + Number(s._count?.classroomPosts || 0),
            0
        );
        return { totalStudents, totalAssignments, totalPosts };
    }, [teacherSections]);

    // Calcular las próximas 4 sesiones de clase ordenadas desde el día y hora actuales
    const upcomingClasses = useMemo(() => {
        if (!materiasInscritas || materiasInscritas.length === 0) return [];

        const now = new Date();
        // Convertir getDay() (0=Dom..6=Sáb) a 1=Lun..7=Dom
        const currentDayIndex = now.getDay() === 0 ? 7 : now.getDay();
        const currentMinutes = now.getHours() * 60 + now.getMinutes();

        const flattened = [];
        materiasInscritas.forEach((m) => {
            (m.scheduleBlocks || []).forEach((block) => {
                const startMin = timeToMinutes(block.startTime);
                const endMin = timeToMinutes(block.endTime);

                let dayDiff = block.dayIndex - currentDayIndex;
                if (dayDiff < 0 || (dayDiff === 0 && endMin <= currentMinutes)) {
                    dayDiff += 7;
                }

                flattened.push({
                    key: `${m.sectionId}-${block.id}`,
                    sectionId: m.sectionId,
                    code: m.code,
                    name: m.name,
                    sectionCode: m.sectionCode,
                    colorHex: m.colorHex || '#3B82F6',
                    dayShort: block.dayShort,
                    dayLabel: block.dayLabel,
                    startTime: block.startTime,
                    endTime: block.endTime,
                    classroom: block.classroom,
                    sortWeight: dayDiff * 1440 + startMin,
                    isToday: dayDiff === 0,
                });
            });
        });

        return flattened.sort((a, b) => a.sortWeight - b.sortWeight).slice(0, 4);
    }, [materiasInscritas]);

    if (loading || loadingAuth || !user) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center theme-text-secondary text-sm">
                Cargando expediente académico...
            </div>
        );
    }

    // --- VISTA EJECUTIVA PARA DOCENTES (ROL TEACHER) ---
    if (userRole === 'TEACHER') {
        return (
            <div className="max-w-6xl mx-auto space-y-6 pb-10">
                {/* Banner Docente */}
                <div className="glass-panel rounded-[2.25rem] p-6 md:p-9 relative overflow-hidden">
                    <div className="absolute right-4 -bottom-8 opacity-10 pointer-events-none">
                        <img
                            src={logoSrc}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="w-52 h-52 object-contain pointer-events-none"
                        />
                    </div>
                    <div className="relative z-10 space-y-3">
                        <span className="text-[10px] uppercase tracking-[0.25em] theme-text-secondary block">
                            Portal Docente UMC
                        </span>
                        <h2 className="text-2xl md:text-4xl font-semibold theme-text-primary tracking-tight">
                            Bienvenido, Prof. {user.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            <span className="glass-pill px-3.5 py-1 rounded-full text-xs tracking-wider theme-text-accent">
                                PROF-{user.nationalId}
                            </span>
                            {activeTerm && (
                                <span className="glass-pill px-3.5 py-1 rounded-full text-xs tracking-wider text-emerald-400">
                                    Período Activo: {activeTerm.name}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* KPIs Docentes */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="apple-card p-6 rounded-[2rem] flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl glass-pill flex items-center justify-center theme-text-accent shrink-0">
                            <Layers size={22} />
                        </div>
                        <div>
                            <span className="text-2xl font-semibold theme-text-primary block">
                                {teacherSections.length}
                            </span>
                            <p className="text-[11px] theme-text-secondary uppercase tracking-[0.14em]">
                                Secciones Asignadas
                            </p>
                        </div>
                    </div>

                    <div className="apple-card p-6 rounded-[2rem] flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl glass-pill flex items-center justify-center text-emerald-400 shrink-0">
                            <Users size={22} />
                        </div>
                        <div>
                            <span className="text-2xl font-semibold theme-text-primary block">
                                {teacherStats.totalStudents}
                            </span>
                            <p className="text-[11px] theme-text-secondary uppercase tracking-[0.14em]">
                                Estudiantes Activos
                            </p>
                        </div>
                    </div>

                    <div className="apple-card p-6 rounded-[2rem] flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl glass-pill flex items-center justify-center nautilus-gold-text shrink-0">
                            <ClipboardList size={22} />
                        </div>
                        <div>
                            <span className="text-2xl font-semibold theme-text-primary block">
                                {teacherStats.totalAssignments}
                            </span>
                            <p className="text-[11px] theme-text-secondary uppercase tracking-[0.14em]">
                                Evaluaciones Creadas
                            </p>
                        </div>
                    </div>
                </div>

                {/* Mis Cátedras del Período */}
                <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2.5">
                                <MessageSquare size={20} className="theme-text-accent" />
                                <span>Mis Aulas Virtuales</span>
                            </h3>
                            <p className="text-xs theme-text-secondary font-normal mt-0.5">
                                Selecciona una sección para gestionar su tablón, evaluaciones y libreta.
                            </p>
                        </div>
                        <Link
                            to="/app/aula-virtual"
                            className="apple-btn-primary px-5 py-2.5 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2 w-fit"
                        >
                            <span>Abrir Aula Virtual</span>
                            <ChevronRight size={15} />
                        </Link>
                    </div>

                    {loadingTeacherSections ? (
                        <div className="py-10 flex items-center justify-center gap-2.5 text-xs theme-text-secondary">
                            <Loader2 size={18} className="animate-spin theme-text-accent" />
                            <span>Cargando cátedras asignadas...</span>
                        </div>
                    ) : teacherSections.length === 0 ? (
                        <div className="glass-pill rounded-2xl p-8 text-center text-xs theme-text-secondary font-normal">
                            No tienes secciones asignadas en el período académico activo.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {teacherSections.map((sec) => (
                                <div
                                    key={sec.id}
                                    onClick={() =>
                                        navigate('/app/aula-virtual', {
                                            state: { sectionId: sec.id },
                                        })
                                    }
                                    className="apple-card rounded-2xl p-5 space-y-3 cursor-pointer relative overflow-hidden group"
                                >
                                    <div
                                        className="absolute top-0 left-0 right-0 h-1"
                                        style={{ backgroundColor: sec.colorHex || '#3B82F6' }}
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-md theme-text-accent">
                                            {sec.subject?.code}
                                        </span>
                                        <span className="text-[11px] theme-text-secondary">
                                            Sec. {sec.code}
                                        </span>
                                    </div>
                                    <h4 className="text-sm font-semibold theme-text-primary leading-snug line-clamp-2">
                                        {sec.subject?.name}
                                    </h4>
                                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-current/10 text-[11px] theme-text-secondary">
                                        <span className="glass-pill px-2.5 py-1 rounded-lg">
                                            {sec._count?.enrollments ?? 0} alumnos
                                        </span>
                                        <span className="glass-pill px-2.5 py-1 rounded-lg">
                                            {sec._count?.classroomPosts ?? 0} avisos
                                        </span>
                                        <span className="glass-pill px-2.5 py-1 rounded-lg">
                                            {sec._count?.assignments ?? 0} eval.
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Novedades Institucionales */}
                <NewsWidget
                    latestNews={latestNews}
                    loadingNews={loadingNews}
                    onOpenArticle={(id) => navigate(`/app/noticias/${id}`)}
                />

                <style>{`
                    .nautilus-gold-text {
                        color: #fcd34d;
                    }
                    [data-theme="light"] .nautilus-gold-text {
                        color: #9a5b06;
                    }
                `}</style>
            </div>
        );
    }

    // --- VISTA ESTUDIANTIL (ROL STUDENT) ---
    const TOTAL_UC_CARRERA = totalesCarrera?.uc || 0;
    const TOTAL_MATERIAS_CARRERA = totalesCarrera?.materias || 0;

    const porcentajeProgreso =
        TOTAL_UC_CARRERA > 0
            ? Math.min(Math.round((ucAprobadas / TOTAL_UC_CARRERA) * 100), 100)
            : 0;
    const materiasCompletadas = materiasAprobadas ? materiasAprobadas.size : 0;

    // Título dinámico según carrera UMC (INGINF, INGM, INGAMB -> Ingeniero; ADM, TUR -> Licenciado)
    const isEngineeringCareer = String(user.careerCode || '').toUpperCase().startsWith('ING');
    const degreeTitle = isEngineeringCareer ? 'Ingeniero' : 'Licenciado';

    const esGraduado =
        (TOTAL_UC_CARRERA > 0 && ucAprobadas >= TOTAL_UC_CARRERA) || porcentajeProgreso === 100;
    const esCasiGraduado = !esGraduado && TOTAL_UC_CARRERA > 0 && porcentajeProgreso >= 90;

    const getMotivationalMessage = () => {
        if (esGraduado) {
            return `¡Misión Cumplida, ${degreeTitle}! Has aprobado el 100% de tu pensum académico.`;
        }
        if (esCasiGraduado) {
            return '¡Recta final! Ya superaste el 90% de las unidades de crédito de tu carrera.';
        }
        if (porcentajeProgreso >= 50) {
            return '¡Felicidades, ya superaste la mitad de la carrera! Mantén el buen ritmo.';
        }
        if (porcentajeProgreso > 0) {
            return 'Vas por buen camino. Cada asignatura aprobada te acerca más a tu meta.';
        }
        return 'Cada gran travesía comienza con un paso. ¡Mucho éxito en este nuevo inicio, Cadete!';
    };

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-10">
            {/* 1. Banner Principal */}
            <div
                className={`glass-panel rounded-[2.25rem] p-6 md:p-9 relative overflow-hidden group transition-all duration-700 ${
                    esGraduado ? 'nautilus-gold-banner' : ''
                }`}
            >
                <div className="absolute right-4 -bottom-8 opacity-10 pointer-events-none">
                    {esGraduado ? (
                        <GraduationCap size={210} className="nautilus-gold-text" />
                    ) : (
                        <img
                            src={logoSrc}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="w-52 h-52 object-contain pointer-events-none"
                        />
                    )}
                </div>

                <div className="relative z-10 space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span
                            className={`text-[10px] uppercase tracking-[0.25em] ${
                                esGraduado ? 'nautilus-gold-text font-bold' : 'theme-text-secondary'
                            }`}
                        >
                            {esGraduado
                                ? '★ Pensum Completado con Honores ★'
                                : 'Panel de Control Estudiantil'}
                        </span>
                        {activeTerm && (
                            <span className="glass-pill px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-widest text-emerald-400">
                                Período {activeTerm.name}
                            </span>
                        )}
                    </div>

                    <h2 className="text-2xl md:text-4xl font-semibold theme-text-primary tracking-tight">
                        {esGraduado
                            ? `¡Felicidades, ${degreeTitle} ${user.name.split(' ')[0]}!`
                            : `¡Bienvenido a bordo, ${user.name}!`}
                    </h2>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                        <span
                            className={`px-3.5 py-1 rounded-full text-xs tracking-wider border ${
                                esGraduado
                                    ? 'nautilus-gold-badge font-semibold'
                                    : 'glass-pill theme-text-accent'
                            }`}
                        >
                            {user.code}
                        </span>
                        <span className="text-sm theme-text-secondary">
                            {user.careerName}
                            {user.mentionName && (
                                <strong className={esGraduado ? 'nautilus-gold-text' : 'theme-text-primary'}>
                                    {' '}
                                    • {user.mentionName}
                                </strong>
                            )}
                        </span>
                    </div>
                </div>
            </div>

            {/* 2. Tarjeta de Resumen de Progreso */}
            <div
                className={`glass-panel rounded-[2.25rem] p-6 md:p-8 space-y-6 transition-all duration-700 ${
                    esGraduado ? 'nautilus-gold-card' : ''
                }`}
            >
                <div className="flex justify-between items-end">
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase tracking-[0.2em] theme-text-secondary">
                            Avance Curricular
                        </span>
                        <h3 className="text-lg md:text-xl font-semibold theme-text-primary flex items-center gap-2.5">
                            <Target
                                className={esGraduado ? 'nautilus-gold-text' : 'text-emerald-400'}
                                size={20}
                            />
                            <span>Resumen de Progreso</span>
                        </h3>
                    </div>

                    <span
                        className={`text-3xl md:text-4xl font-semibold ${
                            esGraduado ? 'nautilus-gold-percent' : 'text-emerald-400'
                        }`}
                    >
                        {porcentajeProgreso}%
                    </span>
                </div>

                {/* Barra de Progreso: Verde a Dorado al 100% */}
                <div className="w-full h-4 rounded-full glass-pill overflow-hidden p-0.5">
                    <div
                        className={`h-full rounded-full transition-all duration-1000 ${
                            esGraduado ? 'nautilus-progress-gold' : 'nautilus-progress-emerald'
                        }`}
                        style={{ width: `${Math.max(porcentajeProgreso, 2)}%` }}
                    />
                </div>

                {/* Cajas de Métricas */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div
                        className={`apple-card p-5 rounded-2xl ${
                            esGraduado ? 'nautilus-gold-metric' : ''
                        }`}
                    >
                        <p className="text-[11px] theme-text-secondary uppercase tracking-[0.16em] mb-1">
                            Unidades de Crédito Aprobadas
                        </p>
                        <p className="text-2xl md:text-3xl font-semibold theme-text-primary">
                            <span className={esGraduado ? 'nautilus-gold-text' : ''}>{ucAprobadas}</span>{' '}
                            <span className="text-sm font-normal theme-text-secondary">
                                / {TOTAL_UC_CARRERA} UC
                            </span>
                        </p>
                    </div>

                    <div
                        className={`apple-card p-5 rounded-2xl ${
                            esGraduado ? 'nautilus-gold-metric' : ''
                        }`}
                    >
                        <p className="text-[11px] theme-text-secondary uppercase tracking-[0.16em] mb-1">
                            Materias Aprobadas
                        </p>
                        <p className="text-2xl md:text-3xl font-semibold theme-text-primary">
                            <span className={esGraduado ? 'nautilus-gold-text' : ''}>
                                {materiasCompletadas}
                            </span>{' '}
                            <span className="text-sm font-normal theme-text-secondary">
                                / {TOTAL_MATERIAS_CARRERA} Asignaturas
                            </span>
                        </p>
                    </div>
                </div>

                {/* Mensaje Motivacional */}
                <div
                    className={`p-4 rounded-2xl flex items-center gap-3.5 border transition-all duration-700 ${
                        esGraduado ? 'nautilus-gold-callout' : 'glass-pill'
                    }`}
                >
                    <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            esGraduado ? 'nautilus-gold-icon shadow-md' : 'apple-card text-emerald-400'
                        }`}
                    >
                        {esGraduado || esCasiGraduado ? <Award size={20} /> : <Sparkles size={20} />}
                    </div>
                    <p
                        className={`text-xs sm:text-sm leading-relaxed ${
                            esGraduado
                                ? 'theme-text-primary font-semibold'
                                : 'theme-text-primary font-normal'
                        }`}
                    >
                        {getMotivationalMessage()}
                    </p>
                </div>
            </div>

            {/* 3. Próximas Clases e Indicadores Rápidos */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-6">
                        <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2.5">
                            <Calendar className="theme-text-accent" size={20} />
                            <span>Próximas Clases</span>
                        </h3>

                        <div className="flex items-center gap-2">
                            <Link
                                to="/app/horario"
                                className="apple-btn-glass px-3.5 py-1.5 rounded-full text-[11px] uppercase tracking-wider"
                            >
                                Ver Horario
                            </Link>
                            <Link
                                to="/app/documentos"
                                className="apple-btn-glass px-3.5 py-1.5 rounded-full text-[11px] uppercase tracking-wider hidden sm:inline-flex items-center gap-1.5"
                            >
                                <FileText size={12} className="theme-text-accent" />
                                <span>Constancias</span>
                            </Link>
                        </div>
                    </div>

                    <div className="space-y-3 my-auto">
                        {upcomingClasses.length > 0 ? (
                            upcomingClasses.map((item) => (
                                <div
                                    key={item.key}
                                    onClick={() =>
                                        navigate('/app/aula-virtual', {
                                            state: { sectionId: item.sectionId },
                                        })
                                    }
                                    className="apple-card p-4 rounded-2xl flex items-center gap-4 cursor-pointer hover:scale-[1.005] transition-transform"
                                >
                                    <div
                                        className="glass-pill px-3 py-2 rounded-xl text-center min-w-[66px] border-l-2"
                                        style={{ borderLeftColor: item.colorHex }}
                                    >
                                        <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                            {item.isToday ? 'HOY' : item.dayShort}
                                        </p>
                                        <p className="text-xs font-semibold theme-text-accent">
                                            {item.startTime}
                                        </p>
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] uppercase tracking-wider theme-text-accent font-semibold">
                                                {item.code}
                                            </span>
                                            <span className="text-[10px] theme-text-secondary">
                                                • Sec. {item.sectionCode}
                                            </span>
                                        </div>
                                        <h4 className="text-sm font-semibold theme-text-primary truncate">
                                            {item.name}
                                        </h4>
                                        <p className="text-xs theme-text-secondary flex items-center gap-1.5 mt-0.5 font-normal">
                                            <MapPin size={12} className="theme-text-accent shrink-0" />
                                            <span className="truncate">
                                                {item.classroom} • {item.startTime}–{item.endTime}
                                            </span>
                                        </p>
                                    </div>

                                    <ChevronRight size={18} className="theme-text-secondary shrink-0" />
                                </div>
                            ))
                        ) : (
                            <div className="glass-pill rounded-2xl p-8 text-center space-y-3">
                                <p className="text-sm theme-text-secondary font-normal">
                                    {esGraduado
                                        ? 'Has completado satisfactoriamente todo tu pensum académico.'
                                        : 'Aún no tienes asignaturas inscritas para este período académico.'}
                                </p>
                                {!esGraduado && (
                                    <Link
                                        to="/app/inscripciones"
                                        className="apple-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider"
                                    >
                                        <span>Ir a Inscripciones</span>
                                        <ChevronRight size={15} />
                                    </Link>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Tarjetas de Estadísticas Rápidas */}
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
                    <div className="apple-card p-6 rounded-[2rem] flex flex-col justify-between">
                        <div className="w-11 h-11 rounded-2xl glass-pill flex items-center justify-center text-emerald-400 mb-4">
                            <TrendingUp size={22} />
                        </div>
                        <div>
                            <span className="text-3xl font-semibold theme-text-primary block">
                                {indiceAcademico ?? '--'}
                            </span>
                            <p className="text-[11px] theme-text-secondary uppercase tracking-[0.16em] mt-1">
                                Índice Académico
                            </p>
                        </div>
                    </div>

                    <div className="apple-card p-6 rounded-[2rem] flex flex-col justify-between">
                        <div className="w-11 h-11 rounded-2xl glass-pill flex items-center justify-center theme-text-accent mb-4">
                            <Book size={22} />
                        </div>
                        <div>
                            <span className="text-3xl font-semibold theme-text-primary block">
                                {materiasInscritas ? materiasInscritas.length : 0}
                            </span>
                            <p className="text-[11px] theme-text-secondary uppercase tracking-[0.16em] mt-1">
                                Materias en Curso{' '}
                                {ucInscritas > 0 && (
                                    <span className="theme-text-accent">({ucInscritas} UC)</span>
                                )}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 4. Novedades Institucionales */}
            <NewsWidget
                latestNews={latestNews}
                loadingNews={loadingNews}
                onOpenArticle={(id) => navigate(`/app/noticias/${id}`)}
            />

            <style>{`
                .nautilus-progress-emerald {
                    background: linear-gradient(90deg, #3B507D 0%, #059669 55%, #34d399 100%);
                    box-shadow: 0 0 14px rgba(16, 185, 129, 0.35);
                }

                /* Sistema Dorado — Modo Oscuro (Azul Marino) */
                .nautilus-gold-text {
                    color: #fbbf24;
                }
                .nautilus-gold-percent {
                    color: #fbbf24;
                    filter: drop-shadow(0 0 12px rgba(251, 191, 36, 0.35));
                }
                .nautilus-gold-badge {
                    background: rgba(245, 158, 11, 0.2);
                    border-color: rgba(251, 191, 36, 0.6);
                    color: #fcd34d;
                }
                .nautilus-gold-banner {
                    border-color: rgba(251, 191, 36, 0.45);
                    box-shadow: 0 24px 48px -12px rgba(217, 119, 6, 0.2), inset 0 1px 1px 0 rgba(254, 240, 138, 0.35);
                }
                .nautilus-gold-card {
                    border-color: rgba(251, 191, 36, 0.4);
                }
                .nautilus-gold-metric {
                    border-color: rgba(251, 191, 36, 0.35);
                    background: rgba(245, 158, 11, 0.05);
                }
                .nautilus-gold-callout {
                    background: rgba(245, 158, 11, 0.15);
                    border-color: rgba(251, 191, 36, 0.5);
                    box-shadow: 0 0 25px rgba(245, 158, 11, 0.15);
                }
                .nautilus-gold-icon {
                    background: #fbbf24;
                    color: #112250;
                }
                .nautilus-progress-gold {
                    background: linear-gradient(90deg, #d97706 0%, #fbbf24 55%, #fef08a 100%);
                    box-shadow: 0 0 18px rgba(251, 191, 36, 0.5);
                }

                /* Sistema Dorado — Modo Claro (Oro Bronceado de Alto Contraste) */
                [data-theme="light"] .nautilus-gold-text {
                    color: #9a5b06;
                }
                [data-theme="light"] .nautilus-gold-percent {
                    color: #9a5b06;
                    filter: drop-shadow(0 2px 8px rgba(154, 91, 6, 0.2));
                }
                [data-theme="light"] .nautilus-gold-badge {
                    background: rgba(180, 83, 9, 0.12);
                    border-color: rgba(154, 91, 6, 0.45);
                    color: #78350f;
                }
                [data-theme="light"] .nautilus-gold-banner {
                    border-color: rgba(180, 83, 9, 0.45);
                    box-shadow: 0 20px 40px -14px rgba(154, 91, 6, 0.18), inset 0 1px 1px 0 rgba(255, 255, 255, 0.7);
                }
                [data-theme="light"] .nautilus-gold-card {
                    border-color: rgba(180, 83, 9, 0.4);
                }
                [data-theme="light"] .nautilus-gold-metric {
                    border-color: rgba(180, 83, 9, 0.35);
                    background: rgba(180, 83, 9, 0.08);
                }
                [data-theme="light"] .nautilus-gold-callout {
                    background: rgba(180, 83, 9, 0.1);
                    border-color: rgba(154, 91, 6, 0.4);
                    box-shadow: 0 10px 24px -10px rgba(154, 91, 6, 0.16);
                }
                [data-theme="light"] .nautilus-gold-icon {
                    background: linear-gradient(135deg, #b45309 0%, #9a5b06 100%);
                    color: #F5F4F0;
                }
                [data-theme="light"] .nautilus-progress-gold {
                    background: linear-gradient(90deg, #92400e 0%, #b45309 50%, #d97706 100%);
                    box-shadow: 0 0 14px rgba(180, 83, 9, 0.32);
                }
            `}</style>
        </div>
    );
};

export default Dashboard;