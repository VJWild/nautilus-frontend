import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Target,
    Anchor,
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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePensum } from '../../context/PensumContext';

const timeToMinutes = (hhmm = '08:00') => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

const Dashboard = () => {
    const { user, loadingAuth } = useAuth();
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

    // Vista ejecutiva para docentes (rol TEACHER)
    if (String(user.role).toUpperCase() === 'TEACHER') {
        return (
            <div className="max-w-6xl mx-auto space-y-6 pb-10">
                <div className="glass-panel rounded-[2.25rem] p-6 md:p-9 relative overflow-hidden">
                    <div className="absolute right-4 -bottom-8 opacity-10 pointer-events-none">
                        <Anchor size={210} />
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

                <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                        <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2.5">
                            <MessageSquare size={20} className="theme-text-accent" />
                            <span>Aula Virtual Docente</span>
                        </h3>
                        <p className="text-xs theme-text-secondary mt-1">
                            Accede a tus espacios académicos asignados por Control de Estudios.
                        </p>
                    </div>
                    <Link
                        to="/app/aula-virtual"
                        className="apple-btn-primary px-6 py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2"
                    >
                        <span>Ir al Aula Virtual</span>
                        <ChevronRight size={15} />
                    </Link>
                </div>
            </div>
        );
    }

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
                <div className="absolute right-4 -bottom-8 opacity-10 transform group-hover:scale-105 transition-transform duration-700 pointer-events-none">
                    {esGraduado ? (
                        <GraduationCap size={210} className="text-amber-400" />
                    ) : (
                        <Anchor size={210} />
                    )}
                </div>

                <div className="relative z-10 space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span
                            className={`text-[10px] uppercase tracking-[0.25em] ${
                                esGraduado ? 'text-amber-400 font-bold' : 'theme-text-secondary'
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
                                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                                    : 'glass-pill theme-text-accent'
                            }`}
                        >
                            {user.code}
                        </span>
                        <span className="text-sm theme-text-secondary">
                            {user.careerName}
                            {user.mentionName && (
                                <strong className={esGraduado ? 'text-amber-400' : 'theme-text-primary'}>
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
                    esGraduado ? 'border-amber-400/40' : ''
                }`}
            >
                <div className="flex justify-between items-end">
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase tracking-[0.2em] theme-text-secondary">
                            Avance Curricular
                        </span>
                        <h3 className="text-lg md:text-xl font-semibold theme-text-primary flex items-center gap-2.5">
                            <Target
                                className={esGraduado ? 'text-amber-400' : 'text-emerald-400'}
                                size={20}
                            />
                            <span>Resumen de Progreso</span>
                        </h3>
                    </div>

                    <span
                        className={`text-3xl md:text-4xl font-semibold ${
                            esGraduado
                                ? 'text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                                : 'text-emerald-400'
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
                            esGraduado ? 'border-amber-400/35 bg-amber-500/5' : ''
                        }`}
                    >
                        <p className="text-[11px] theme-text-secondary uppercase tracking-[0.16em] mb-1">
                            Unidades de Crédito Aprobadas
                        </p>
                        <p className="text-2xl md:text-3xl font-semibold theme-text-primary">
                            <span className={esGraduado ? 'text-amber-400' : ''}>{ucAprobadas}</span>{' '}
                            <span className="text-sm font-normal theme-text-secondary">
                                / {TOTAL_UC_CARRERA} UC
                            </span>
                        </p>
                    </div>

                    <div
                        className={`apple-card p-5 rounded-2xl ${
                            esGraduado ? 'border-amber-400/35 bg-amber-500/5' : ''
                        }`}
                    >
                        <p className="text-[11px] theme-text-secondary uppercase tracking-[0.16em] mb-1">
                            Materias Aprobadas
                        </p>
                        <p className="text-2xl md:text-3xl font-semibold theme-text-primary">
                            <span className={esGraduado ? 'text-amber-400' : ''}>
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
                        esGraduado
                            ? 'bg-amber-500/15 border-amber-400/50 shadow-[0_0_25px_rgba(245,158,11,0.15)]'
                            : 'glass-pill'
                    }`}
                >
                    <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            esGraduado
                                ? 'bg-amber-400 text-[#112250] shadow-md'
                                : 'apple-card text-emerald-400'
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

            <style>{`
                .nautilus-progress-emerald {
                    background: linear-gradient(90deg, #3B507D 0%, #059669 55%, #34d399 100%);
                    box-shadow: 0 0 14px rgba(16, 185, 129, 0.35);
                }
                .nautilus-progress-gold {
                    background: linear-gradient(90deg, #d97706 0%, #fbbf24 55%, #fef08a 100%);
                    box-shadow: 0 0 18px rgba(251, 191, 36, 0.5);
                }
                .nautilus-gold-banner {
                    border-color: rgba(251, 191, 36, 0.45);
                    box-shadow: 0 24px 48px -12px rgba(217, 119, 6, 0.2), inset 0 1px 1px 0 rgba(254, 240, 138, 0.35);
                }
            `}</style>
        </div>
    );
};

export default Dashboard;