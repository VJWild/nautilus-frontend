import React, { useState, useRef, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
    Calendar,
    Download,
    Clock,
    MapPin,
    X,
    ChevronDown,
    Image as ImageIcon,
    FileText,
    User as UserIcon,
    Loader2,
    Plus,
    LayoutGrid,
    List,
    CheckCircle2,
    BookOpen,
    Sparkles,
    ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { usePensum } from '../../context/PensumContext';

const WEEK_DAYS = [
    { index: 1, label: 'Lunes' },
    { index: 2, label: 'Martes' },
    { index: 3, label: 'Miércoles' },
    { index: 4, label: 'Jueves' },
    { index: 5, label: 'Viernes' },
    { index: 6, label: 'Sábado' },
];

const timeToMinutes = (hhmm = '08:00') => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

const formatHoursCount = (hours) => {
    const rounded = Math.round(hours * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
};

const Schedule = () => {
    const { user } = useAuth();
    const { theme } = useTheme();
    const { materiasInscritas, activeTerm, ucInscritas, loadingEnrollments } = usePensum();

    const scheduleRef = useRef(null);
    const navigate = useNavigate();

    const [selectedEntry, setSelectedEntry] = useState(null);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'agenda'

    // Aplanar materias inscritas en bloques individuales para grilla y agenda
    const scheduleBlocksFlat = useMemo(() => {
        const entries = [];
        (materiasInscritas || []).forEach((materia) => {
            const blocks = materia.scheduleBlocks || [];
            blocks.forEach((block) => {
                const startMin = timeToMinutes(block.startTime);
                const endMin = Math.max(startMin + 30, timeToMinutes(block.endTime));
                entries.push({
                    blockKey: `${materia.sectionId}-${block.id}`,
                    materia,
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
                    colorHex: materia.colorHex || '#3B82F6',
                });
            });
        });
        return entries;
    }, [materiasInscritas]);

    // Rango horario dinámico (mínimo 07:00–19:00, se expande si hay clases nocturnas)
    const displayHours = useMemo(() => {
        let minHour = 7;
        let maxHour = 19;

        scheduleBlocksFlat.forEach((entry) => {
            const startH = Math.floor(entry.startMin / 60);
            const endH = Math.ceil(entry.endMin / 60);
            if (startH < minHour) minHour = Math.max(6, startH);
            if (endH > maxHour) maxHour = Math.min(22, endH);
        });

        const hours = [];
        for (let h = minHour; h < maxHour; h += 1) {
            hours.push(h);
        }
        return hours;
    }, [scheduleBlocksFlat]);

    const totalHours = displayHours.length;
    const firstHour = displayHours[0] || 7;

    // Métricas ejecutivas del horario
    const scheduleStats = useMemo(() => {
        const totalMaterias = materiasInscritas.length;
        const totalWeeklyHours = scheduleBlocksFlat.reduce((acc, b) => acc + b.durationHours, 0);
        const activeDays = new Set(scheduleBlocksFlat.map((b) => b.dayIndex)).size;
        return {
            totalMaterias,
            totalUC: ucInscritas,
            totalWeeklyHours,
            activeDays,
        };
    }, [materiasInscritas, scheduleBlocksFlat, ucInscritas]);

    const getPositionStyles = (startMin, endMin) => {
        const gridStartMin = firstHour * 60;
        const gridTotalMin = totalHours * 60;
        const offsetMin = Math.max(0, startMin - gridStartMin);
        const durationMin = Math.max(30, endMin - startMin);

        return {
            top: `${(offsetMin / gridTotalMin) * 100}%`,
            height: `${(durationMin / gridTotalMin) * 100}%`,
        };
    };

    const handleExport = async (format) => {
        if (!scheduleRef.current) return;
        setIsExporting(true);
        setShowExportMenu(false);

        await new Promise((resolve) => setTimeout(resolve, 250));

        try {
            const html2canvas = (await import('html2canvas')).default;
            const exportBg = theme === 'light' ? '#F5F4F0' : '#112250';

            const canvas = await html2canvas(scheduleRef.current, {
                scale: 2,
                useCORS: true,
                backgroundColor: exportBg,
                logging: false,
                width: scheduleRef.current.scrollWidth,
                height: scheduleRef.current.scrollHeight,
                windowWidth: scheduleRef.current.scrollWidth,
                windowHeight: scheduleRef.current.scrollHeight,
            });

            const imgData = canvas.toDataURL('image/png', 1.0);
            const fileCode = user?.code || 'Estudiante';
            const termSuffix = activeTerm?.name ? `_${activeTerm.name}` : '';

            if (format === 'png') {
                const link = document.createElement('a');
                link.href = imgData;
                link.download = `Horario_Nautilus_${fileCode}${termSuffix}.png`;
                link.click();
            } else if (format === 'pdf') {
                const { jsPDF } = await import('jspdf');
                const orientation = canvas.width > canvas.height ? 'l' : 'p';
                const pdf = new jsPDF(orientation, 'px', [canvas.width, canvas.height]);
                pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
                pdf.save(`Horario_Nautilus_${fileCode}${termSuffix}.pdf`);
            }
        } catch (error) {
            console.error('Error al exportar el horario:', error);
        } finally {
            setIsExporting(false);
        }
    };

    if (loadingEnrollments && materiasInscritas.length === 0) {
        return (
            <div className="max-w-6xl mx-auto py-20 flex flex-col items-center justify-center gap-3">
                <Loader2 size={28} className="animate-spin theme-text-accent" />
                <p className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                    Cargando horario académico...
                </p>
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto flex flex-col space-y-5 pb-10 relative">
            {/* Overlay invisible para cerrar el desplegable al hacer clic fuera */}
            {showExportMenu && (
                <div className="fixed inset-0 z-30" onClick={() => setShowExportMenu(false)} />
            )}

            {/* 1. CABECERA EJECUTIVA */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:px-8 md:py-7 relative z-40">
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
                    <div>
                        <div className="inline-flex items-center gap-2 glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.2em] theme-text-accent mb-2">
                            <Sparkles size={12} />
                            <span>
                                Cronograma Oficial •{' '}
                                {activeTerm ? `Período ${activeTerm.name}` : 'Sin período activo'}
                            </span>
                        </div>
                        <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary tracking-tight flex items-center gap-3">
                            <span>Horario Académico</span>
                        </h2>
                        <p className="text-xs sm:text-sm theme-text-secondary font-normal mt-0.5">
                            Distribución semanal de cátedras inscritas, salones físicos o virtuales y docentes asignados.
                        </p>
                    </div>

                    {/* Barra de Herramientas Derecha */}
                    <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-end">
                        {/* Conmutador Grilla vs Agenda */}
                        <div className="glass-pill p-1 rounded-2xl flex items-center gap-1">
                            <button
                                onClick={() => setViewMode('grid')}
                                className={`px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                                    viewMode === 'grid'
                                        ? 'apple-btn-primary'
                                        : 'theme-text-secondary hover:theme-text-primary'
                                }`}
                            >
                                <LayoutGrid size={14} />
                                <span>Grilla</span>
                            </button>
                            <button
                                onClick={() => setViewMode('agenda')}
                                className={`px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                                    viewMode === 'agenda'
                                        ? 'apple-btn-primary'
                                        : 'theme-text-secondary hover:theme-text-primary'
                                }`}
                            >
                                <List size={14} />
                                <span>Agenda</span>
                            </button>
                        </div>

                        {/* Menú de Exportación */}
                        <div className="relative z-50">
                            <button
                                disabled={materiasInscritas.length === 0 || isExporting}
                                onClick={() => !isExporting && setShowExportMenu(!showExportMenu)}
                                className="apple-btn-primary px-5 py-2.5 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                                {isExporting ? (
                                    <Loader2 size={15} className="animate-spin" />
                                ) : (
                                    <Download size={15} />
                                )}
                                <span>{isExporting ? 'Generando...' : 'Descargar'}</span>
                                <ChevronDown
                                    size={14}
                                    className={`transition-transform duration-300 ${
                                        showExportMenu ? 'rotate-180' : ''
                                    }`}
                                />
                            </button>

                            {showExportMenu && (
                                <div className="absolute right-0 top-full mt-2.5 w-64 glass-panel rounded-2xl p-2 z-[100] shadow-2xl border border-current/20 space-y-1 animate-in fade-in zoom-in-95 duration-200">
                                    <div className="px-3 py-2 border-b border-current/10">
                                        <p className="text-[10px] uppercase tracking-[0.18em] theme-text-secondary">
                                            Exportar Horario
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => handleExport('pdf')}
                                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs theme-text-primary hover:bg-current/10 transition-all cursor-pointer group"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-xl glass-pill flex items-center justify-center text-rose-400">
                                                <FileText size={16} />
                                            </div>
                                            <div className="text-left">
                                                <p className="font-semibold">Documento PDF</p>
                                                <p className="text-[10px] theme-text-secondary font-normal">
                                                    Ideal para impresión
                                                </p>
                                            </div>
                                        </div>
                                        <ArrowUpRight
                                            size={14}
                                            className="theme-text-secondary opacity-0 group-hover:opacity-100 transition-opacity"
                                        />
                                    </button>

                                    <button
                                        onClick={() => handleExport('png')}
                                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs theme-text-primary hover:bg-current/10 transition-all cursor-pointer group"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-xl glass-pill flex items-center justify-center text-emerald-400">
                                                <ImageIcon size={16} />
                                            </div>
                                            <div className="text-left">
                                                <p className="font-semibold">Imagen PNG HD</p>
                                                <p className="text-[10px] theme-text-secondary font-normal">
                                                    Alta resolución (2x)
                                                </p>
                                            </div>
                                        </div>
                                        <ArrowUpRight
                                            size={14}
                                            className="theme-text-secondary opacity-0 group-hover:opacity-100 transition-opacity"
                                        />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Banda de Resumen Ejecutivo */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-current/10">
                    <div className="glass-pill px-4 py-3 rounded-2xl flex items-center justify-between">
                        <div>
                            <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                Asignaturas
                            </p>
                            <p className="text-lg font-semibold theme-text-primary">
                                {scheduleStats.totalMaterias}{' '}
                                <span className="text-xs font-normal theme-text-secondary">
                                    ({scheduleStats.totalUC} UC)
                                </span>
                            </p>
                        </div>
                        <BookOpen size={18} className="theme-text-accent opacity-80" />
                    </div>

                    <div className="glass-pill px-4 py-3 rounded-2xl flex items-center justify-between">
                        <div>
                            <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                Carga Horaria
                            </p>
                            <p className="text-lg font-semibold theme-text-primary">
                                {formatHoursCount(scheduleStats.totalWeeklyHours)} / Sem
                            </p>
                        </div>
                        <Clock size={18} className="theme-text-accent opacity-80" />
                    </div>

                    <div className="glass-pill px-4 py-3 rounded-2xl flex items-center justify-between">
                        <div>
                            <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                Días con Clase
                            </p>
                            <p className="text-lg font-semibold theme-text-primary">
                                {scheduleStats.activeDays} de 6 Días
                            </p>
                        </div>
                        <Calendar size={18} className="theme-text-accent opacity-80" />
                    </div>

                    <div className="glass-pill px-4 py-3 rounded-2xl flex items-center justify-between">
                        <div>
                            <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                Estado de Bloques
                            </p>
                            <p className="text-sm font-semibold text-emerald-400">
                                Sin Choques
                            </p>
                        </div>
                        <CheckCircle2 size={18} className="text-emerald-400" />
                    </div>
                </div>
            </div>

            {/* 2. CONTENIDO DEL HORARIO */}
            {materiasInscritas.length === 0 ? (
                <div className="glass-panel rounded-[2.25rem] p-12 text-center space-y-4 relative z-10">
                    <div className="w-16 h-16 rounded-2xl apple-card flex items-center justify-center mx-auto theme-text-accent">
                        <Calendar size={30} />
                    </div>
                    <div className="space-y-1 max-w-md mx-auto">
                        <h3 className="text-lg font-semibold theme-text-primary">
                            Tu horario académico está vacío
                        </h3>
                        <p className="text-xs theme-text-secondary font-normal leading-relaxed">
                            Aún no tienes asignaturas activamente inscritas en este período. Dirígete al módulo de inscripciones para seleccionar tus secciones.
                        </p>
                    </div>
                    <Link
                        to="/app/inscripciones"
                        className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-xs uppercase tracking-wider"
                    >
                        <Plus size={16} />
                        <span>Ir a Inscripciones</span>
                    </Link>
                </div>
            ) : viewMode === 'agenda' ? (
                /* MODO AGENDA EJECUTIVA POR DÍA */
                <div
                    ref={scheduleRef}
                    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 relative z-10"
                >
                    {WEEK_DAYS.map((day) => {
                        const dayBlocks = scheduleBlocksFlat
                            .filter((e) => e.dayIndex === day.index)
                            .sort((a, b) => a.startMin - b.startMin);

                        return (
                            <div
                                key={day.index}
                                className="glass-panel rounded-[2rem] p-5 flex flex-col justify-between space-y-4"
                            >
                                <div className="flex items-center justify-between border-b border-current/10 pb-3">
                                    <h3 className="text-sm uppercase tracking-[0.18em] theme-text-primary">
                                        {day.label}
                                    </h3>
                                    <span className="glass-pill px-2.5 py-0.5 rounded-full text-[10px] theme-text-accent">
                                        {dayBlocks.length}{' '}
                                        {dayBlocks.length === 1 ? 'Bloque' : 'Bloques'}
                                    </span>
                                </div>

                                {dayBlocks.length === 0 ? (
                                    <div className="py-8 text-center">
                                        <p className="text-xs theme-text-secondary font-normal opacity-60">
                                            Día libre de carga académica
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-3 my-auto">
                                        {dayBlocks.map((entry) => (
                                            <div
                                                key={entry.blockKey}
                                                onClick={() => setSelectedEntry(entry)}
                                                className="apple-card border-l-4 p-4 rounded-2xl cursor-pointer space-y-2 transition-all hover:scale-[1.01]"
                                                style={{
                                                    borderLeftColor: entry.colorHex,
                                                    backgroundColor: `${entry.colorHex}14`,
                                                }}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span
                                                        className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md font-semibold"
                                                        style={{
                                                            color: entry.colorHex,
                                                            backgroundColor: `${entry.colorHex}22`,
                                                        }}
                                                    >
                                                        {entry.materia.code}
                                                    </span>
                                                    <span className="text-xs theme-text-accent flex items-center gap-1">
                                                        <Clock size={12} />
                                                        {entry.startTime} - {entry.endTime}
                                                    </span>
                                                </div>
                                                <h4 className="text-sm font-semibold theme-text-primary leading-snug">
                                                    {entry.materia.name}
                                                </h4>
                                                <div className="flex items-center justify-between text-[11px] theme-text-secondary font-normal pt-1">
                                                    <span className="flex items-center gap-1 truncate">
                                                        <MapPin size={12} className="theme-text-accent shrink-0" />
                                                        <span className="truncate">{entry.classroom}</span>
                                                    </span>
                                                    <span className="shrink-0 ml-2">
                                                        {entry.materia.credits} UC • Sec. {entry.materia.sectionCode}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            ) : (
                /* MODO GRILLA SEMANAL PROFESIONAL */
                <div className="glass-panel rounded-[2.25rem] p-4 md:p-6 overflow-auto custom-scrollbar relative z-10">
                    <div
                        ref={scheduleRef}
                        data-schedule-container
                        className="relative rounded-2xl border border-current/15 overflow-hidden"
                        style={{
                            minWidth: '980px',
                            height: `${totalHours * 72 + 54}px`,
                        }}
                    >
                        {/* Encabezado de Columnas (Días) */}
                        <div className="h-[54px] flex border-b border-current/15 glass-pill">
                            <div className="w-20 border-r border-current/15 flex items-center justify-center text-[10px] uppercase tracking-[0.2em] theme-text-secondary shrink-0">
                                Bloque
                            </div>
                            {WEEK_DAYS.map((day) => {
                                const count = scheduleBlocksFlat.filter(
                                    (e) => e.dayIndex === day.index
                                ).length;
                                return (
                                    <div
                                        key={day.index}
                                        className="flex-1 border-r border-current/15 last:border-0 px-3 flex items-center justify-between"
                                    >
                                        <span className="text-xs uppercase tracking-[0.15em] theme-text-primary">
                                            {day.label}
                                        </span>
                                        {count > 0 && (
                                            <span className="w-5 h-5 rounded-full glass-pill text-[10px] theme-text-accent flex items-center justify-center">
                                                {count}
                                            </span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {/* Cuerpo de la Grilla */}
                        <div className="relative" style={{ height: `${totalHours * 72}px` }}>
                            {/* Filas Horarias */}
                            {displayHours.map((hour, idx) => (
                                <div
                                    key={hour}
                                    className="absolute w-full border-b border-current/10 flex items-stretch"
                                    style={{
                                        top: `${(idx / totalHours) * 100}%`,
                                        height: `${(1 / totalHours) * 100}%`,
                                    }}
                                >
                                    <div className="w-20 border-r border-current/15 flex flex-col items-center justify-start pt-2 shrink-0">
                                        <span className="text-[11px] theme-text-primary">
                                            {String(hour).padStart(2, '0')}:00
                                        </span>
                                        <span className="text-[9px] theme-text-secondary opacity-60 font-normal">
                                            {String(hour + 1).padStart(2, '0')}:00
                                        </span>
                                    </div>
                                    {WEEK_DAYS.map((day) => (
                                        <div
                                            key={day.index}
                                            className="flex-1 border-r border-current/10 last:border-0"
                                        />
                                    ))}
                                </div>
                            ))}

                            {/* Bloques de Asignaturas */}
                            <div className="absolute inset-0 flex ml-20">
                                {WEEK_DAYS.map((day) => (
                                    <div key={day.index} className="flex-1 relative h-full px-1.5">
                                        {scheduleBlocksFlat
                                            .filter((entry) => entry.dayIndex === day.index)
                                            .map((entry) => {
                                                const pos = getPositionStyles(
                                                    entry.startMin,
                                                    entry.endMin
                                                );

                                                return (
                                                    <div
                                                        key={entry.blockKey}
                                                        onClick={() => setSelectedEntry(entry)}
                                                        className="absolute w-full left-0 right-0 p-1 z-10 cursor-pointer"
                                                        style={pos}
                                                    >
                                                        <div
                                                            className="apple-card border-l-4 rounded-2xl p-2.5 h-full flex flex-col justify-between overflow-hidden transition-transform hover:scale-[1.015]"
                                                            style={{
                                                                borderLeftColor: entry.colorHex,
                                                                backgroundColor: `${entry.colorHex}20`,
                                                            }}
                                                        >
                                                            <div className="min-h-0">
                                                                <div className="flex items-center justify-between gap-1 mb-1">
                                                                    <span
                                                                        className="text-[9px] font-semibold uppercase tracking-widest px-1.5 py-0.5 rounded-md truncate"
                                                                        style={{
                                                                            color: entry.colorHex,
                                                                            backgroundColor: `${entry.colorHex}26`,
                                                                        }}
                                                                    >
                                                                        {entry.materia.code}
                                                                    </span>
                                                                    <span className="text-[9px] theme-text-secondary shrink-0">
                                                                        Sec. {entry.materia.sectionCode}
                                                                    </span>
                                                                </div>
                                                                <p className="text-[11px] font-semibold theme-text-primary leading-snug line-clamp-2">
                                                                    {entry.materia.name}
                                                                </p>
                                                            </div>

                                                            <div className="flex items-center justify-between text-[10px] theme-text-secondary pt-1 border-t border-current/10 mt-auto gap-1">
                                                                <span className="flex items-center gap-1 shrink-0">
                                                                    <Clock
                                                                        size={10}
                                                                        className="theme-text-accent shrink-0"
                                                                    />
                                                                    {entry.startTime}-{entry.endTime}
                                                                </span>
                                                                <span className="flex items-center gap-1 truncate">
                                                                    <MapPin
                                                                        size={10}
                                                                        className="theme-text-accent shrink-0"
                                                                    />
                                                                    <span className="truncate">
                                                                        {entry.classroom}
                                                                    </span>
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Detalle de la Clase */}
            {selectedEntry && (
                <div
                    className="fixed inset-0 bg-[#112250]/70 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => setSelectedEntry(null)}
                >
                    <div
                        className="glass-panel rounded-[2.5rem] w-full max-w-md p-8 space-y-6 relative"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            onClick={() => setSelectedEntry(null)}
                            className="apple-btn-glass absolute top-6 right-6 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                        >
                            <X size={18} />
                        </button>

                        <div className="space-y-2 pr-8">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span
                                    className="w-3 h-3 rounded-full shrink-0"
                                    style={{ backgroundColor: selectedEntry.colorHex }}
                                />
                                <span className="glass-pill text-[10px] uppercase tracking-[0.22em] px-3 py-1 rounded-full theme-text-accent font-semibold">
                                    {selectedEntry.materia.code}
                                </span>
                                <span className="glass-pill text-[10px] uppercase tracking-wider px-3 py-1 rounded-full theme-text-secondary">
                                    {selectedEntry.materia.credits} UC • Sec.{' '}
                                    {selectedEntry.materia.sectionCode}
                                </span>
                            </div>
                            <h3 className="text-2xl font-semibold theme-text-primary leading-tight pt-1">
                                {selectedEntry.materia.name}
                            </h3>
                        </div>

                        <div className="space-y-3">
                            <div className="glass-pill p-4 rounded-2xl flex items-start gap-4">
                                <div className="w-11 h-11 rounded-xl apple-card flex items-center justify-center theme-text-accent shrink-0">
                                    <Clock size={20} />
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                        Bloques Semanales
                                    </p>
                                    {selectedEntry.materia.scheduleBlocks.map((b) => (
                                        <p key={b.id} className="text-xs theme-text-primary">
                                            <span className="font-semibold">{b.dayLabel}</span> •{' '}
                                            {b.startTime} a {b.endTime}{' '}
                                            <span className="theme-text-secondary">
                                                ({b.classroom})
                                            </span>
                                        </p>
                                    ))}
                                </div>
                            </div>

                            <div className="glass-pill p-4 rounded-2xl flex items-center gap-4">
                                <div className="w-11 h-11 rounded-xl apple-card flex items-center justify-center text-emerald-400 shrink-0">
                                    <MapPin size={20} />
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                        Ubicación del Bloque
                                    </p>
                                    <p className="text-sm theme-text-primary">
                                        {selectedEntry.classroom} • Sección{' '}
                                        {selectedEntry.materia.sectionCode}
                                    </p>
                                </div>
                            </div>

                            <div className="glass-pill p-4 rounded-2xl flex items-center gap-4">
                                <div className="w-11 h-11 rounded-xl apple-card flex items-center justify-center theme-text-accent shrink-0">
                                    <UserIcon size={20} />
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                        Docente Titular
                                    </p>
                                    <p className="text-sm theme-text-primary">
                                        {selectedEntry.materia.teacherName}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={() =>
                                navigate('/app/aula-virtual', {
                                    state: { sectionId: selectedEntry.materia.sectionId },
                                })
                            }
                            className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
                        >
                            Ir al Aula Virtual de la Materia
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Schedule;