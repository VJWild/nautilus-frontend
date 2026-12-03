import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Calendar,
    Download,
    ExternalLink,
    RefreshCw,
    LayoutGrid,
    List,
    Clock,
    MapPin,
    User as UserIcon,
    Users,
    BookOpen,
    GraduationCap,
    Search,
    Layers,
    QrCode,
    Loader2,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../../api/nautilusApi';
import { normalizeScheduleBlocks } from '../../../context/PensumContext';

const CAREERS_LIST = [
    { code: 'INGINF', name: 'Ingeniería Informática' },
    { code: 'INGM', name: 'Ingeniería Marítima' },
    { code: 'INGAMB', name: 'Ingeniería Ambiental' },
    { code: 'ADM', name: 'Licenciatura en Administración' },
    { code: 'TUR', name: 'Licenciatura en Turismo' },
];

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const WEEK_DAYS = [
    { index: 1, label: 'Lunes', short: 'Lun' },
    { index: 2, label: 'Martes', short: 'Mar' },
    { index: 3, label: 'Miércoles', short: 'Mié' },
    { index: 4, label: 'Jueves', short: 'Jue' },
    { index: 5, label: 'Viernes', short: 'Vie' },
    { index: 6, label: 'Sábado', short: 'Sáb' },
];

const HOUR_ROW_HEIGHT = 60;

const timeToMinutes = (hhmm = '08:00') => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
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

const AdminSchedulesTab = ({ activeTerm, showFeedback }) => {
    // Filtros
    const [careerCode, setCareerCode] = useState('INGINF');
    const [semesterFilter, setSemesterFilter] = useState('ALL');
    const [mentionFilter, setMentionFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');

    // Catálogo de carrera (para resolver careerId, menciones y semestres reales)
    const [catalog, setCatalog] = useState(null);
    const [loadingCatalog, setLoadingCatalog] = useState(false);

    // Respuesta de GET /schedules/admin/career/:careerId
    const [scheduleData, setScheduleData] = useState(null);
    const [loadingSchedule, setLoadingSchedule] = useState(false);
    const [noActiveTermMsg, setNoActiveTermMsg] = useState('');

    // UI
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
    const [selectedGroupKey, setSelectedGroupKey] = useState('');
    const [pdfBusy, setPdfBusy] = useState(''); // '' | 'download' | 'preview'

    // 1. Cargar catálogo de la carrera seleccionada
    useEffect(() => {
        if (!careerCode) return;
        let cancelled = false;

        const loadCatalog = async () => {
            setLoadingCatalog(true);
            setSemesterFilter('ALL');
            setMentionFilter('ALL');
            try {
                const { data } = await nautilusApi.get(`/careers/${careerCode}/catalog`);
                if (!cancelled) setCatalog(data);
            } catch (err) {
                if (!cancelled) {
                    setCatalog(null);
                    showFeedback(
                        'error',
                        extractApiError(err, 'No se pudo cargar el catálogo de la carrera.')
                    );
                }
            } finally {
                if (!cancelled) setLoadingCatalog(false);
            }
        };

        loadCatalog();
        return () => {
            cancelled = true;
        };
    }, [careerCode, showFeedback]);

    const careerId = catalog?.career?.id ?? null;

    // Semestres disponibles en el pensum de la carrera
    const availableSemesters = useMemo(() => {
        const set = new Set((catalog?.subjects || []).map((s) => Number(s.semester || 1)));
        return Array.from(set).sort((a, b) => a - b);
    }, [catalog]);

    // 2. Consultar horarios de la carrera (GET /schedules/admin/career/:careerId)
    const fetchCareerSchedule = useCallback(async () => {
        if (!careerId) return;
        setLoadingSchedule(true);
        setNoActiveTermMsg('');

        try {
            const params = {};
            if (semesterFilter !== 'ALL') params.semester = Number(semesterFilter);
            if (mentionFilter !== 'ALL') params.mentionId = Number(mentionFilter);

            const { data } = await nautilusApi.get(`/schedules/admin/career/${careerId}`, {
                params,
            });
            setScheduleData(data);
        } catch (err) {
            if (err?.response?.status === 404) {
                setScheduleData(null);
                setNoActiveTermMsg(
                    extractApiError(err, 'No hay un período académico activo configurado.')
                );
            } else {
                showFeedback(
                    'error',
                    extractApiError(err, 'No se pudieron consultar los horarios de la carrera.')
                );
            }
        } finally {
            setLoadingSchedule(false);
        }
    }, [careerId, semesterFilter, mentionFilter, showFeedback]);

    useEffect(() => {
        fetchCareerSchedule();
    }, [fetchCareerSchedule]);

    // Secciones filtradas por búsqueda local
    const filteredSections = useMemo(() => {
        const list = Array.isArray(scheduleData?.sections) ? scheduleData.sections : [];
        const q = searchQuery.trim().toLowerCase();
        if (!q) return list;

        return list.filter((sec) => {
            const code = (sec.subject?.code || '').toLowerCase();
            const name = (sec.subject?.name || '').toLowerCase();
            const secCode = (sec.sectionCode || '').toLowerCase();
            const teacher = (sec.teacher?.fullName || '').toLowerCase();
            const rooms = (sec.blocks || [])
                .map((b) => String(b.classroom || '').toLowerCase())
                .join(' ');
            return (
                code.includes(q) ||
                name.includes(q) ||
                secCode.includes(q) ||
                teacher.includes(q) ||
                rooms.includes(q)
            );
        });
    }, [scheduleData, searchQuery]);

    // Agrupar secciones por (Semestre, Código de Sección) igual que el PDF oficial
    const groupedBySemesterSection = useMemo(() => {
        const map = new Map();

        filteredSections.forEach((sec) => {
            const sem = Number(sec.subject?.semester || 1);
            const code = String(sec.sectionCode || 'A').trim().toUpperCase();
            const key = `${sem}::${code}`;

            if (!map.has(key)) {
                map.set(key, {
                    key,
                    semester: sem,
                    sectionCode: code,
                    label: `Sem. ${ROMANOS[sem - 1] || sem} · Sec. ${code}`,
                    sections: [],
                });
            }
            map.get(key).sections.push(sec);
        });

        return Array.from(map.values()).sort(
            (a, b) =>
                a.semester - b.semester ||
                a.sectionCode.localeCompare(b.sectionCode, 'es', { numeric: true })
        );
    }, [filteredSections]);

    // Agrupar hojas por semestre para el selector desplegable ordenado
    const groupsBySemester = useMemo(() => {
        const map = new Map();
        groupedBySemesterSection.forEach((group) => {
            if (!map.has(group.semester)) {
                map.set(group.semester, []);
            }
            map.get(group.semester).push(group);
        });
        return Array.from(map.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([semester, groups]) => ({ semester, groups }));
    }, [groupedBySemesterSection]);

    // Mantener un grupo válido seleccionado en vista Grilla
    useEffect(() => {
        if (groupedBySemesterSection.length === 0) {
            setSelectedGroupKey('');
            return;
        }
        const exists = groupedBySemesterSection.some((g) => g.key === selectedGroupKey);
        if (!exists) {
            setSelectedGroupKey(groupedBySemesterSection[0].key);
        }
    }, [groupedBySemesterSection, selectedGroupKey]);

    const currentGridGroup = useMemo(() => {
        return (
            groupedBySemesterSection.find((g) => g.key === selectedGroupKey) ||
            groupedBySemesterSection[0] ||
            null
        );
    }, [groupedBySemesterSection, selectedGroupKey]);

    const currentGroupIndex = useMemo(() => {
        if (!currentGridGroup) return -1;
        return groupedBySemesterSection.findIndex((g) => g.key === currentGridGroup.key);
    }, [groupedBySemesterSection, currentGridGroup]);

    const sameSemesterGroups = useMemo(() => {
        if (!currentGridGroup) return [];
        return groupedBySemesterSection.filter((g) => g.semester === currentGridGroup.semester);
    }, [groupedBySemesterSection, currentGridGroup]);

    const handleStepGroup = (delta) => {
        if (groupedBySemesterSection.length <= 1 || currentGroupIndex < 0) return;
        const nextIndex =
            (currentGroupIndex + delta + groupedBySemesterSection.length) %
            groupedBySemesterSection.length;
        setSelectedGroupKey(groupedBySemesterSection[nextIndex].key);
    };

    // Bloques planos del grupo activo en vista Grilla
    const currentGridBlocks = useMemo(() => {
        if (!currentGridGroup) return [];
        const entries = [];
        currentGridGroup.sections.forEach((sec) => {
            const blocks = normalizeScheduleBlocks(sec.blocks || []);
            blocks.forEach((block) => {
                const startMin = timeToMinutes(block.startTime);
                const endMin = Math.max(startMin + 30, timeToMinutes(block.endTime));
                entries.push({
                    blockKey: `${sec.sectionId}-${block.id}`,
                    section: sec,
                    dayIndex: block.dayIndex,
                    startTime: block.startTime,
                    endTime: block.endTime,
                    classroom: block.classroom,
                    startMin,
                    endMin,
                    colorHex: sec.colorHex || '#3B82F6',
                });
            });
        });
        return entries;
    }, [currentGridGroup]);

    const { startHour, displayHours } = useMemo(() => {
        let minH = 7;
        let maxH = 19;
        currentGridBlocks.forEach((entry) => {
            const sH = Math.floor(entry.startMin / 60);
            const eH = Math.ceil(entry.endMin / 60);
            if (sH < minH) minH = Math.max(6, sH);
            if (eH > maxH) maxH = Math.min(22, eH);
        });
        const hours = [];
        for (let h = minH; h < maxH; h += 1) hours.push(h);
        return { startHour: minH, displayHours: hours };
    }, [currentGridBlocks]);

    // Métricas rápidas
    const stats = useMemo(() => {
        const totalBlocks = filteredSections.reduce(
            (acc, s) => acc + (s.blocks?.length || 0),
            0
        );
        const totalEnrolled = filteredSections.reduce(
            (acc, s) => acc + Number(s.enrolledCount || 0),
            0
        );
        return {
            sections: filteredSections.length,
            pages: groupedBySemesterSection.length,
            blocks: totalBlocks,
            enrolled: totalEnrolled,
        };
    }, [filteredSections, groupedBySemesterSection.length]);

    // Descargar o previsualizar PDF multipágina con QR (GET /schedules/admin/career/:careerId/pdf)
    const handleExportPdf = async (mode = 'download') => {
        if (!careerId) return;
        setPdfBusy(mode);
        try {
            const params = {};
            if (semesterFilter !== 'ALL') params.semester = Number(semesterFilter);
            if (mentionFilter !== 'ALL') params.mentionId = Number(mentionFilter);

            const response = await nautilusApi.get(`/schedules/admin/career/${careerId}/pdf`, {
                params,
                responseType: 'blob',
            });

            const pdfBlob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(pdfBlob);
            const safeTerm = (
                scheduleData?.academicTerm?.name ||
                activeTerm?.name ||
                'UMC'
            ).replace(/\s+/g, '_');
            const filename = `horarios_${careerCode}_${safeTerm}.pdf`;

            if (mode === 'preview') {
                window.open(url, '_blank', 'noopener,noreferrer');
                setTimeout(() => window.URL.revokeObjectURL(url), 60000);
                showFeedback(
                    'success',
                    'PDF oficial generado con código QR verificable (SCHEDULE_EXPORT).'
                );
            } else {
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', filename);
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.URL.revokeObjectURL(url);
                showFeedback('success', `PDF descargado: ${filename}`);
            }
        } catch (err) {
            const msg = await extractBlobApiError(
                err,
                'No se pudo generar el PDF oficial de horarios para esta carrera.'
            );
            showFeedback('error', msg);
        } finally {
            setPdfBusy('');
        }
    };

    const totalGridHeight = displayHours.length * HOUR_ROW_HEIGHT;
    const isBusyLoading = loadingCatalog || loadingSchedule;
    const hasSections = filteredSections.length > 0;

    return (
        <div className="space-y-5">
            {/* Barra de Filtros y Exportación */}
            <div className="glass-panel p-4 md:p-5 rounded-2xl space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1 block">
                            Carrera
                        </label>
                        <select
                            className="nautilus-input w-full px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
                            value={careerCode}
                            onChange={(e) => setCareerCode(e.target.value)}
                        >
                            {CAREERS_LIST.map((c) => (
                                <option
                                    key={c.code}
                                    value={c.code}
                                    className="bg-[#112250] text-[#F5F4F0]"
                                >
                                    {c.code} — {c.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1 block">
                            Semestre
                        </label>
                        <select
                            disabled={loadingCatalog}
                            className="nautilus-input w-full px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer disabled:opacity-50"
                            value={semesterFilter}
                            onChange={(e) => setSemesterFilter(e.target.value)}
                        >
                            <option value="ALL" className="bg-[#112250] text-[#F5F4F0]">
                                Todos los semestres
                            </option>
                            {availableSemesters.map((sem) => (
                                <option
                                    key={sem}
                                    value={sem}
                                    className="bg-[#112250] text-[#F5F4F0]"
                                >
                                    Semestre {ROMANOS[sem - 1] || sem}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1 block">
                            Mención
                        </label>
                        <select
                            disabled={
                                loadingCatalog ||
                                !catalog?.mentions ||
                                catalog.mentions.length === 0
                            }
                            className="nautilus-input w-full px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer disabled:opacity-50"
                            value={mentionFilter}
                            onChange={(e) => setMentionFilter(e.target.value)}
                        >
                            <option value="ALL" className="bg-[#112250] text-[#F5F4F0]">
                                {!catalog?.mentions?.length
                                    ? 'Carrera sin menciones'
                                    : 'Todas las menciones'}
                            </option>
                            {(catalog?.mentions || []).map((m) => (
                                <option
                                    key={m.id}
                                    value={m.id}
                                    className="bg-[#112250] text-[#F5F4F0]"
                                >
                                    {m.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex items-end gap-2">
                        <button
                            type="button"
                            disabled={!hasSections || Boolean(pdfBusy)}
                            onClick={() => handleExportPdf('download')}
                            className="apple-btn-primary flex-1 py-2.5 px-4 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            title="Descarga el PDF oficial multipágina con código QR verificable"
                        >
                            {pdfBusy === 'download' ? (
                                <Loader2 size={15} className="animate-spin" />
                            ) : (
                                <Download size={15} />
                            )}
                            <span>PDF Oficial</span>
                        </button>

                        <button
                            type="button"
                            disabled={!hasSections || Boolean(pdfBusy)}
                            onClick={() => handleExportPdf('preview')}
                            className="apple-btn-glass p-2.5 rounded-xl cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            title="Vista previa del PDF en nueva pestaña"
                        >
                            {pdfBusy === 'preview' ? (
                                <Loader2 size={15} className="animate-spin" />
                            ) : (
                                <ExternalLink size={15} className="theme-text-accent" />
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={fetchCareerSchedule}
                            className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                            title="Recargar horarios"
                        >
                            <RefreshCw
                                size={15}
                                className={isBusyLoading ? 'animate-spin' : ''}
                            />
                        </button>
                    </div>
                </div>

                {/* Buscador local + Selector de Vista */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="flex-1 relative">
                        <Search
                            className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                            size={16}
                        />
                        <input
                            type="text"
                            placeholder="Filtrar resultados por materia, sección, docente o salón..."
                            className="nautilus-input w-full pl-11 pr-4 py-2.5 rounded-xl outline-none text-xs"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <div className="glass-pill p-1 rounded-xl flex items-center gap-1 self-end sm:self-auto shrink-0">
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`px-3.5 py-1.5 rounded-lg text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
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
                            onClick={() => setViewMode('list')}
                            className={`px-3.5 py-1.5 rounded-lg text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                                viewMode === 'list'
                                    ? 'apple-btn-primary'
                                    : 'theme-text-secondary hover:theme-text-primary'
                            }`}
                        >
                            <List size={13} />
                            <span>Listado</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Nota informativa del PDF con QR */}
            <div className="glass-pill rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] theme-text-secondary">
                <span className="flex items-center gap-2">
                    <QrCode size={15} className="theme-text-accent shrink-0" />
                    <span>
                        El PDF oficial agrupa automáticamente{' '}
                        <strong className="theme-text-primary">
                            1 hoja por combinación de Semestre y Sección
                        </strong>{' '}
                        con código QR auditable en <strong className="theme-text-accent">/verificar</strong>.
                    </span>
                </span>
                {scheduleData?.academicTerm?.name && (
                    <span className="sched-term-badge border px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap">
                        Período {scheduleData.academicTerm.name}
                    </span>
                )}
            </div>

            {/* Estados de carga / vacío */}
            {isBusyLoading ? (
                <div className="glass-panel rounded-[2.25rem] p-14 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={26} className="animate-spin theme-text-accent" />
                    <p className="text-xs uppercase tracking-widest theme-text-secondary">
                        Cargando horarios de {careerCode}...
                    </p>
                </div>
            ) : noActiveTermMsg ? (
                <div className="glass-panel rounded-[2.25rem] p-12 text-center space-y-2.5">
                    <Calendar size={36} className="mx-auto theme-text-accent opacity-70" />
                    <p className="text-sm font-semibold theme-text-primary">
                        Sin período académico activo
                    </p>
                    <p className="text-xs theme-text-secondary font-normal max-w-md mx-auto">
                        {noActiveTermMsg}
                    </p>
                </div>
            ) : !hasSections ? (
                <div className="glass-panel rounded-[2.25rem] p-12 text-center space-y-2.5">
                    <GraduationCap size={38} className="mx-auto theme-text-accent opacity-70" />
                    <p className="text-sm font-semibold theme-text-primary">
                        No hay secciones registradas para estos filtros
                    </p>
                    <p className="text-xs theme-text-secondary font-normal max-w-md mx-auto">
                        Crea secciones manualmente o importa la plantilla Excel en el período activo para visualizar y exportar el horario de {catalog?.career?.name || careerCode}.
                    </p>
                </div>
            ) : (
                <>
                    {/* Métricas de la consulta */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                        <div className="apple-card p-4 rounded-2xl">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Secciones
                            </p>
                            <p className="text-xl font-semibold theme-text-primary mt-1">
                                {stats.sections}
                            </p>
                        </div>
                        <div className="apple-card p-4 rounded-2xl">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Hojas en PDF
                            </p>
                            <p className="text-xl font-semibold theme-text-accent mt-1">
                                {stats.pages}{' '}
                                <span className="text-xs font-normal theme-text-secondary">
                                    (Sem./Sec.)
                                </span>
                            </p>
                        </div>
                        <div className="apple-card p-4 rounded-2xl">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Bloques Horarios
                            </p>
                            <p className="text-xl font-semibold theme-text-primary mt-1">
                                {stats.blocks}
                            </p>
                        </div>
                        <div className="apple-card p-4 rounded-2xl">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Cupos Ocupados
                            </p>
                            <p className="text-xl font-semibold theme-text-accent mt-1">
                                {stats.enrolled}
                            </p>
                        </div>
                    </div>

                    {/* VISTA 1: GRILLA POR SEMESTRE / SECCIÓN */}
                    {viewMode === 'grid' && currentGridGroup && (
                        <div className="glass-panel rounded-[2.25rem] p-5 md:p-6 space-y-5">
                            {/* Navegador Compacto de Hojas (Sin amontonamiento) */}
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-current/10">
                                {/* Selector directo agrupado por semestre + flechas */}
                                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto">
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            disabled={groupedBySemesterSection.length <= 1}
                                            onClick={() => handleStepGroup(-1)}
                                            className="apple-btn-glass w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                            title="Horario anterior"
                                            aria-label="Horario anterior"
                                        >
                                            <ChevronLeft size={16} />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={groupedBySemesterSection.length <= 1}
                                            onClick={() => handleStepGroup(1)}
                                            className="apple-btn-glass w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                            title="Siguiente horario"
                                            aria-label="Siguiente horario"
                                        >
                                            <ChevronRight size={16} />
                                        </button>
                                    </div>

                                    <div className="relative flex-1 sm:min-w-[260px]">
                                        <Layers
                                            size={14}
                                            className="absolute left-3.5 top-1/2 -translate-y-1/2 theme-text-accent pointer-events-none"
                                        />
                                        <select
                                            aria-label="Seleccionar hoja de horario"
                                            className="nautilus-input w-full pl-9 pr-4 py-2.5 rounded-xl text-xs font-semibold outline-none cursor-pointer"
                                            value={currentGridGroup.key}
                                            onChange={(e) => setSelectedGroupKey(e.target.value)}
                                        >
                                            {groupsBySemester.map(({ semester, groups }) => (
                                                <optgroup
                                                    key={semester}
                                                    label={`Semestre ${ROMANOS[semester - 1] || semester}`}
                                                    className="bg-[#112250] text-[#F5F4F0]"
                                                >
                                                    {groups.map((group) => (
                                                        <option
                                                            key={group.key}
                                                            value={group.key}
                                                            className="bg-[#112250] text-[#F5F4F0]"
                                                        >
                                                            {group.label} ({group.sections.length}{' '}
                                                            {group.sections.length === 1
                                                                ? 'materia'
                                                                : 'materias'}
                                                            )
                                                        </option>
                                                    ))}
                                                </optgroup>
                                            ))}
                                        </select>
                                    </div>

                                    <span className="glass-pill px-3 py-2 rounded-xl text-[11px] theme-text-secondary whitespace-nowrap shrink-0">
                                        Hoja{' '}
                                        <strong className="theme-text-primary">
                                            {currentGroupIndex + 1}
                                        </strong>{' '}
                                        / {groupedBySemesterSection.length}
                                    </span>
                                </div>

                                {/* Cambio rápido entre secciones del mismo semestre */}
                                <div className="flex flex-wrap items-center gap-2 justify-between lg:justify-end">
                                    {sameSemesterGroups.length > 1 && (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-[10px] uppercase tracking-widest theme-text-secondary mr-1">
                                                Sem. {ROMANOS[currentGridGroup.semester - 1] || currentGridGroup.semester}:
                                            </span>
                                            {sameSemesterGroups.map((group) => {
                                                const active = group.key === currentGridGroup.key;
                                                return (
                                                    <button
                                                        key={group.key}
                                                        type="button"
                                                        onClick={() => setSelectedGroupKey(group.key)}
                                                        className={`px-3 py-1.5 rounded-xl text-[11px] uppercase tracking-wider font-semibold cursor-pointer transition-all ${
                                                            active
                                                                ? 'apple-btn-primary'
                                                                : 'glass-pill theme-text-secondary hover:theme-text-primary'
                                                        }`}
                                                    >
                                                        Sec. {group.sectionCode}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    <span className="sched-term-badge border px-3 py-1.5 rounded-xl text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap">
                                        {currentGridGroup.sections.length}{' '}
                                        {currentGridGroup.sections.length === 1
                                            ? 'asignatura'
                                            : 'asignaturas'}
                                    </span>
                                </div>
                            </div>

                            {/* Grilla Semanal del Grupo Seleccionado */}
                            <div className="overflow-x-auto custom-scrollbar">
                                <div className="min-w-[820px]">
                                    <div className="grid grid-cols-[70px_repeat(6,minmax(0,1fr))] border-b border-current/15 pb-3 mb-2">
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

                                    <div
                                        className="grid grid-cols-[70px_repeat(6,minmax(0,1fr))] relative"
                                        style={{ height: `${totalGridHeight}px` }}
                                    >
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

                                        {WEEK_DAYS.map((day) => {
                                            const dayBlocks = currentGridBlocks.filter(
                                                (b) => b.dayIndex === day.index
                                            );
                                            return (
                                                <div
                                                    key={day.index}
                                                    className="relative border-r border-current/10 last:border-r-0"
                                                >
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

                                                        return (
                                                            <div
                                                                key={entry.blockKey}
                                                                style={{
                                                                    top: `${topPx + 2}px`,
                                                                    height: `${heightPx}px`,
                                                                    borderLeftColor: entry.colorHex,
                                                                    backgroundColor: `${entry.colorHex}26`,
                                                                }}
                                                                title={`${entry.section.subject?.code} - ${entry.section.subject?.name} | ${entry.section.teacher?.fullName || 'Por asignar'} | ${entry.classroom}`}
                                                                className="absolute left-1 right-1 rounded-xl border border-current/15 border-l-4 px-2 py-1.5 overflow-hidden flex flex-col justify-between"
                                                            >
                                                                <div className="min-w-0">
                                                                    <p className="text-[10px] font-semibold theme-text-primary truncate">
                                                                        {entry.section.subject?.code}
                                                                    </p>
                                                                    <p className="text-[10px] theme-text-primary font-normal leading-tight line-clamp-2">
                                                                        {entry.section.subject?.name}
                                                                    </p>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-1 text-[9px] theme-text-secondary">
                                                                    <span className="truncate">
                                                                        {entry.startTime}–
                                                                        {entry.endTime}
                                                                    </span>
                                                                    <span className="truncate max-w-[64px] theme-text-accent font-medium">
                                                                        {entry.classroom}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* VISTA 2: LISTADO AGRUPADO POR SEMESTRE Y SECCIÓN */}
                    {viewMode === 'list' && (
                        <div className="space-y-4">
                            {groupedBySemesterSection.map((group) => (
                                <div
                                    key={group.key}
                                    className="glass-panel rounded-[2rem] p-5 md:p-6 space-y-4"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-current/10">
                                        <h3 className="text-sm uppercase tracking-[0.18em] theme-text-primary pl-3 border-l-4 border-[#E7E2CE]">
                                            Semestre {ROMANOS[group.semester - 1] || group.semester}{' '}
                                            — Sección {group.sectionCode}
                                        </h3>
                                        <span className="glass-pill text-[11px] px-3 py-1 rounded-full theme-text-accent">
                                            {group.sections.length}{' '}
                                            {group.sections.length === 1
                                                ? 'asignatura'
                                                : 'asignaturas'}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                                        {group.sections.map((sec) => {
                                            const blocks = normalizeScheduleBlocks(
                                                sec.blocks || []
                                            );
                                            return (
                                                <div
                                                    key={sec.sectionId}
                                                    className="apple-card rounded-2xl p-4 space-y-3 border border-current/10"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                style={{
                                                                    backgroundColor:
                                                                        sec.colorHex || '#3B82F6',
                                                                }}
                                                            />
                                                            <span className="glass-pill text-[10px] font-semibold theme-text-accent px-2 py-0.5 rounded-md">
                                                                {sec.subject?.code}
                                                            </span>
                                                        </div>
                                                        <span className="text-[10px] theme-text-secondary flex items-center gap-1">
                                                            <Users size={11} />
                                                            {sec.enrolledCount}/{sec.capacity}
                                                        </span>
                                                    </div>

                                                    <div>
                                                        <p className="text-xs font-semibold theme-text-primary leading-snug">
                                                            {sec.subject?.name}
                                                        </p>
                                                        <p className="text-[11px] theme-text-secondary font-normal flex items-center gap-1.5 mt-1">
                                                            <UserIcon
                                                                size={12}
                                                                className="theme-text-accent shrink-0"
                                                            />
                                                            <span className="truncate">
                                                                {sec.teacher?.fullName ||
                                                                    'Docente por asignar'}
                                                            </span>
                                                        </p>
                                                    </div>

                                                    <div className="space-y-1.5 pt-2 border-t border-current/10">
                                                        {blocks.map((b) => (
                                                            <div
                                                                key={b.id}
                                                                className="flex items-center justify-between gap-2 text-[11px] theme-text-secondary"
                                                            >
                                                                <span className="flex items-center gap-1.5">
                                                                    <Clock
                                                                        size={11}
                                                                        className="theme-text-accent shrink-0"
                                                                    />
                                                                    <span className="theme-text-primary">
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
                                                        {blocks.length === 0 && (
                                                            <p className="text-[11px] theme-text-secondary font-normal flex items-center gap-1.5">
                                                                <BookOpen size={11} /> Sin bloques
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}

            <style>{`
                .sched-term-badge {
                    background: rgba(231, 226, 206, 0.14);
                    border-color: rgba(231, 226, 206, 0.35);
                    color: #E7E2CE;
                }
                [data-theme="light"] .sched-term-badge {
                    background: rgba(17, 34, 80, 0.09);
                    border-color: rgba(17, 34, 80, 0.25);
                    color: #112250;
                }
            `}</style>
        </div>
    );
};

export default AdminSchedulesTab;
