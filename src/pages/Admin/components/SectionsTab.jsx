import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Search,
    Plus,
    Edit3,
    Trash2,
    Clock,
    MapPin,
    Loader2,
    X,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import nautilusApi from '../../../api/nautilusApi';
import { normalizeScheduleBlocks } from '../../../context/PensumContext';

const CAREERS_LIST = [
    { code: 'INGINF', name: 'Ingeniería Informática' },
    { code: 'INGM', name: 'Ingeniería Marítima' },
    { code: 'INGAMB', name: 'Ingeniería Ambiental' },
    { code: 'ADM', name: 'Administración' },
    { code: 'TUR', name: 'Turismo' },
];

const DAYS_OF_WEEK = [
    { value: 'MONDAY', label: 'Lunes' },
    { value: 'TUESDAY', label: 'Martes' },
    { value: 'WEDNESDAY', label: 'Miércoles' },
    { value: 'THURSDAY', label: 'Jueves' },
    { value: 'FRIDAY', label: 'Viernes' },
    { value: 'SATURDAY', label: 'Sábado' },
];

const COLOR_PRESETS = [
    '#3B82F6',
    '#10B981',
    '#8B5CF6',
    '#F59E0B',
    '#EF4444',
    '#06B6D4',
    '#EC4899',
    '#6366F1',
];

const EMPTY_BLOCK = {
    dayOfWeek: 'MONDAY',
    startTime: '08:45',
    endTime: '10:15',
    classroom: '',
};

const ITEMS_PER_PAGE = 20;

const extractApiError = (err, fallback) => {
    const data = err?.response?.data;
    if (!data) return fallback;
    if (Array.isArray(data.message)) return data.message.join(' · ');
    if (typeof data.message === 'string') return data.message;
    return fallback;
};

const SectionsTab = ({
                         terms,
                         teachers,
                         activeTerm,
                         presetTermId,
                         onClearPresetTerm,
                         onRefreshTeachers,
                         onCountChange,
                         showFeedback,
                     }) => {
    const [sections, setSections] = useState([]);
    const [loadingSections, setLoadingSections] = useState(false);
    const [page, setPage] = useState(1);

    const [filters, setFilters] = useState(() => ({
        academicTermId: presetTermId || (activeTerm?.id ? String(activeTerm.id) : ''),
        careerCode: '',
        subjectId: '',
        search: '',
    }));

    const [filterSubjects, setFilterSubjects] = useState([]);
    const [loadingFilterSubjects, setLoadingFilterSubjects] = useState(false);

    // Modal Crear / Editar Sección
    const [sectionModalOpen, setSectionModalOpen] = useState(false);
    const [editingSection, setEditingSection] = useState(null);
    const [modalCareer, setModalCareer] = useState('INGINF');
    const [modalSubjects, setModalSubjects] = useState([]);
    const [loadingModalSubjects, setLoadingModalSubjects] = useState(false);
    const [blocksTouched, setBlocksTouched] = useState(false);
    const [savingSection, setSavingSection] = useState(false);

    const [sectionForm, setSectionForm] = useState({
        code: '',
        subjectId: '',
        academicTermId: '',
        userId: '',
        capacity: 40,
        colorHex: '#3B82F6',
        scheduleBlocks: [{ ...EMPTY_BLOCK }],
    });

    // Sincronizar período preseleccionado (desde importación Excel o período activo)
    useEffect(() => {
        if (presetTermId) {
            setFilters((prev) => ({
                ...prev,
                academicTermId: String(presetTermId),
                careerCode: '',
                subjectId: '',
            }));
            if (onClearPresetTerm) onClearPresetTerm();
            return;
        }
        if (!filters.academicTermId && terms.length > 0) {
            const preferred = terms.find((t) => t.isActive) || terms[0];
            if (preferred) {
                setFilters((prev) => ({ ...prev, academicTermId: String(preferred.id) }));
            }
        }
    }, [presetTermId, terms, filters.academicTermId, onClearPresetTerm]);

    // Reiniciar a página 1 cuando cambian los filtros
    useEffect(() => {
        setPage(1);
    }, [filters.academicTermId, filters.careerCode, filters.subjectId, filters.search]);

    const fetchSections = useCallback(async () => {
        setLoadingSections(true);
        try {
            const params = {};
            if (filters.academicTermId) params.academicTermId = Number(filters.academicTermId);
            if (filters.careerCode) params.careerCode = filters.careerCode;
            if (filters.subjectId) params.subjectId = Number(filters.subjectId);

            const { data } = await nautilusApi.get('/sections', { params });
            const list = Array.isArray(data) ? data : [];
            setSections(list);
            if (onCountChange) onCountChange(list.length);
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo cargar la oferta de secciones.'));
        } finally {
            setLoadingSections(false);
        }
    }, [filters.academicTermId, filters.careerCode, filters.subjectId, onCountChange, showFeedback]);

    useEffect(() => {
        fetchSections();
    }, [fetchSections]);

    // Cargar materias del filtro por carrera
    useEffect(() => {
        if (!filters.careerCode) {
            setFilterSubjects([]);
            return;
        }

        let cancelled = false;
        const loadCatalog = async () => {
            setLoadingFilterSubjects(true);
            try {
                const { data } = await nautilusApi.get(`/careers/${filters.careerCode}/catalog`);
                if (!cancelled) {
                    const sorted = [...(data?.subjects || [])].sort(
                        (a, b) => a.semester - b.semester || a.code.localeCompare(b.code)
                    );
                    setFilterSubjects(sorted);
                }
            } catch {
                if (!cancelled) setFilterSubjects([]);
            } finally {
                if (!cancelled) setLoadingFilterSubjects(false);
            }
        };

        loadCatalog();
        return () => {
            cancelled = true;
        };
    }, [filters.careerCode]);

    // Cargar materias del modal al crear una sección
    useEffect(() => {
        if (!sectionModalOpen || editingSection || !modalCareer) return;

        let cancelled = false;
        const loadModalCatalog = async () => {
            setLoadingModalSubjects(true);
            try {
                const { data } = await nautilusApi.get(`/careers/${modalCareer}/catalog`);
                if (!cancelled) {
                    const sorted = [...(data?.subjects || [])].sort(
                        (a, b) => a.semester - b.semester || a.code.localeCompare(b.code)
                    );
                    setModalSubjects(sorted);
                }
            } catch {
                if (!cancelled) setModalSubjects([]);
            } finally {
                if (!cancelled) setLoadingModalSubjects(false);
            }
        };

        loadModalCatalog();
        return () => {
            cancelled = true;
        };
    }, [sectionModalOpen, editingSection, modalCareer]);

    const openCreateModal = () => {
        const defaultTermId =
            filters.academicTermId ||
            (activeTerm?.id ? String(activeTerm.id) : terms[0]?.id ? String(terms[0].id) : '');
        const defaultCareer = filters.careerCode || 'INGINF';

        setEditingSection(null);
        setModalCareer(defaultCareer);
        setBlocksTouched(true);
        setSectionForm({
            code: '',
            subjectId: filters.subjectId || '',
            academicTermId: defaultTermId,
            userId: '',
            capacity: 40,
            colorHex: '#3B82F6',
            scheduleBlocks: [{ ...EMPTY_BLOCK }],
        });
        setSectionModalOpen(true);
    };

    const openEditModal = (sec) => {
        setEditingSection(sec);
        setBlocksTouched(false);
        const existingBlocks = (sec.scheduleBlocks || []).map((b) => ({
            dayOfWeek: b.dayOfWeek || 'MONDAY',
            startTime: String(b.startTime || '08:45').slice(0, 5),
            endTime: String(b.endTime || '10:15').slice(0, 5),
            classroom: b.classroom || '',
        }));

        setSectionForm({
            code: sec.code || '',
            subjectId: String(sec.subjectId || sec.subject?.id || ''),
            academicTermId: String(sec.academicTermId || ''),
            userId: sec.userId || sec.user?.id || '',
            capacity: sec.capacity ?? 40,
            colorHex: sec.colorHex || '#3B82F6',
            scheduleBlocks: existingBlocks.length > 0 ? existingBlocks : [{ ...EMPTY_BLOCK }],
        });
        setSectionModalOpen(true);
    };

    const handleBlockChange = (idx, field, value) => {
        setBlocksTouched(true);
        setSectionForm((prev) => {
            const next = [...prev.scheduleBlocks];
            next[idx] = { ...next[idx], [field]: value };
            return { ...prev, scheduleBlocks: next };
        });
    };

    const handleAddBlock = () => {
        setBlocksTouched(true);
        setSectionForm((prev) => ({
            ...prev,
            scheduleBlocks: [...prev.scheduleBlocks, { ...EMPTY_BLOCK }],
        }));
    };

    const handleRemoveBlock = (idx) => {
        setBlocksTouched(true);
        setSectionForm((prev) => ({
            ...prev,
            scheduleBlocks: prev.scheduleBlocks.filter((_, i) => i !== idx),
        }));
    };

    const handleSaveSection = async (e) => {
        e.preventDefault();
        if (!sectionForm.code.trim()) {
            showFeedback('error', 'Debes indicar el código de la sección (ej. A, B).');
            return;
        }
        if (!editingSection && (!sectionForm.academicTermId || !sectionForm.subjectId)) {
            showFeedback('error', 'Selecciona un período académico y una asignatura.');
            return;
        }

        const shouldSendBlocks = !editingSection || blocksTouched;
        const formattedBlocks = [];

        if (shouldSendBlocks) {
            if (sectionForm.scheduleBlocks.length === 0) {
                showFeedback('error', 'Debes configurar al menos un bloque de horario.');
                return;
            }
            for (let i = 0; i < sectionForm.scheduleBlocks.length; i += 1) {
                const b = sectionForm.scheduleBlocks[i];
                if (!b.startTime || !b.endTime || b.endTime <= b.startTime) {
                    showFeedback(
                        'error',
                        `Bloque #${i + 1}: la hora de fin debe ser estrictamente mayor a la hora de inicio.`
                    );
                    return;
                }
                const rawRoom = String(b.classroom || '').trim();
                formattedBlocks.push({
                    dayOfWeek: b.dayOfWeek,
                    startTime: b.startTime,
                    endTime: b.endTime,
                    classroom:
                        !rawRoom || rawRoom === '0' || rawRoom.toUpperCase() === 'AULA 0'
                            ? 'Virtual'
                            : rawRoom,
                });
            }
        }

        setSavingSection(true);
        try {
            if (editingSection) {
                const payload = {
                    code: sectionForm.code.trim().toUpperCase(),
                    capacity: Math.max(1, Number(sectionForm.capacity) || 40),
                    colorHex: sectionForm.colorHex || '#3B82F6',
                };
                if (sectionForm.userId) {
                    payload.userId = sectionForm.userId;
                } else if (editingSection.userId) {
                    payload.userId = null;
                }
                if (shouldSendBlocks) {
                    payload.scheduleBlocks = formattedBlocks;
                }

                await nautilusApi.patch(`/sections/${editingSection.id}`, payload);
                showFeedback('success', `Sección ${payload.code} actualizada correctamente.`);
            } else {
                const payload = {
                    code: sectionForm.code.trim().toUpperCase(),
                    subjectId: Number(sectionForm.subjectId),
                    academicTermId: Number(sectionForm.academicTermId),
                    capacity: Math.max(1, Number(sectionForm.capacity) || 40),
                    colorHex: sectionForm.colorHex || '#3B82F6',
                    scheduleBlocks: formattedBlocks,
                };
                if (sectionForm.userId) {
                    payload.userId = sectionForm.userId;
                }

                await nautilusApi.post('/sections', payload);
                showFeedback(
                    'success',
                    `Sección ${payload.code} creada con ${formattedBlocks.length} bloque(s) de horario.`
                );
            }

            setSectionModalOpen(false);
            await fetchSections();
            await onRefreshTeachers();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo guardar la sección.'));
        } finally {
            setSavingSection(false);
        }
    };

    const handleDeleteSection = async (sec) => {
        const label = `${sec.subject?.code || 'Sección'} (Sec. ${sec.code})`;
        const confirmed = window.confirm(
            `¿Eliminar ${label}? Se eliminarán también todos sus bloques de horario.`
        );
        if (!confirmed) return;

        try {
            await nautilusApi.delete(`/sections/${sec.id}`);
            showFeedback('success', `${label} eliminada correctamente.`);
            await fetchSections();
            await onRefreshTeachers();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo eliminar la sección.'));
        }
    };

    const filteredSections = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        if (!q) return sections;
        return sections.filter((sec) => {
            const subCode = (sec.subject?.code || '').toLowerCase();
            const subName = (sec.subject?.name || '').toLowerCase();
            const secCode = (sec.code || '').toLowerCase();
            const teacher = `${sec.user?.firstName || ''} ${sec.user?.lastName || ''}`.toLowerCase();
            return (
                subCode.includes(q) ||
                subName.includes(q) ||
                secCode.includes(q) ||
                teacher.includes(q)
            );
        });
    }, [sections, filters.search]);

    const totalPages = Math.max(1, Math.ceil(filteredSections.length / ITEMS_PER_PAGE));
    const safePage = Math.min(page, totalPages);

    const paginatedSections = useMemo(() => {
        const start = (safePage - 1) * ITEMS_PER_PAGE;
        return filteredSections.slice(start, start + ITEMS_PER_PAGE);
    }, [filteredSections, safePage]);

    return (
        <div className="space-y-5">
            {/* Barra de Filtros */}
            <div className="glass-panel p-4 rounded-2xl space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1 block">
                            Período Académico
                        </label>
                        <select
                            className="nautilus-input w-full px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
                            value={filters.academicTermId}
                            onChange={(e) =>
                                setFilters((prev) => ({ ...prev, academicTermId: e.target.value }))
                            }
                        >
                            <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                Todos los períodos
                            </option>
                            {terms.map((t) => (
                                <option key={t.id} value={t.id} className="bg-[#112250] text-[#F5F4F0]">
                                    {t.name} {t.isActive ? '(Activo)' : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1 block">
                            Carrera
                        </label>
                        <select
                            className="nautilus-input w-full px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
                            value={filters.careerCode}
                            onChange={(e) =>
                                setFilters((prev) => ({
                                    ...prev,
                                    careerCode: e.target.value,
                                    subjectId: '',
                                }))
                            }
                        >
                            <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                Todas las carreras
                            </option>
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
                            Asignatura
                        </label>
                        <select
                            className="nautilus-input w-full px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer disabled:opacity-50"
                            disabled={!filters.careerCode || loadingFilterSubjects}
                            value={filters.subjectId}
                            onChange={(e) =>
                                setFilters((prev) => ({ ...prev, subjectId: e.target.value }))
                            }
                        >
                            <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                {!filters.careerCode
                                    ? 'Elige una carrera primero'
                                    : loadingFilterSubjects
                                        ? 'Cargando materias...'
                                        : 'Todas las materias'}
                            </option>
                            {filterSubjects.map((s) => (
                                <option key={s.id} value={s.id} className="bg-[#112250] text-[#F5F4F0]">
                                    S{s.semester} · {s.code} — {s.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex items-end">
                        <button
                            onClick={openCreateModal}
                            className="apple-btn-primary w-full py-2.5 px-4 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <Plus size={16} />
                            <span>Nueva Sección</span>
                        </button>
                    </div>
                </div>

                <div className="relative">
                    <Search
                        className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                        size={16}
                    />
                    <input
                        type="text"
                        placeholder="Filtrar resultados por código de materia, nombre, sección o profesor..."
                        className="nautilus-input w-full pl-11 pr-4 py-2.5 rounded-xl outline-none text-xs"
                        value={filters.search}
                        onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                    />
                </div>
            </div>

            {/* Tabla de Secciones (sin backdrop-filter anidado por celda) */}
            <div className="sec-table-shell rounded-[2.25rem] overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar w-full">
                    {loadingSections ? (
                        <div className="p-12 flex flex-col items-center justify-center gap-3">
                            <Loader2 size={26} className="animate-spin theme-text-accent" />
                            <p className="text-xs theme-text-secondary uppercase tracking-widest">
                                Cargando oferta académica...
                            </p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-sm min-w-[940px]">
                            <thead>
                            <tr className="sec-table-head border-b border-current/10">
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Asignatura
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-center">
                                    Sección / Cupo
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Docente
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Bloques de Horario
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-right">
                                    Acciones
                                </th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-current/10">
                            {paginatedSections.map((sec) => {
                                const blocks = normalizeScheduleBlocks(sec.scheduleBlocks);
                                const enrolled = sec._count?.enrollments ?? 0;
                                const teacherName = sec.user
                                    ? `${sec.user.firstName} ${sec.user.lastName}`.trim()
                                    : null;

                                return (
                                    <tr key={sec.id} className="hover:bg-current/5 transition-colors duration-150">
                                        <td className="px-6 py-4">
                                            <div className="flex items-start gap-3">
                                                <span
                                                    className="w-3 h-10 rounded-full shrink-0 mt-0.5"
                                                    style={{ backgroundColor: sec.colorHex || '#3B82F6' }}
                                                />
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="sec-chip text-[10px] font-semibold theme-text-accent px-2 py-0.5 rounded-md uppercase">
                                                            {sec.subject?.code}
                                                        </span>
                                                        {sec.subject?.career?.code && (
                                                            <span className="text-[10px] theme-text-secondary uppercase">
                                                                {sec.subject.career.code}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="font-semibold theme-text-primary text-xs mt-1">
                                                        {sec.subject?.name}
                                                    </p>
                                                    <p className="text-[10px] theme-text-secondary">
                                                        Sem. {sec.subject?.semester} · {sec.subject?.credits} UC
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center whitespace-nowrap">
                                            <span className="sec-chip text-xs font-semibold theme-text-primary px-3 py-1 rounded-lg uppercase inline-block">
                                                Sec. {sec.code}
                                            </span>
                                            <p className="text-[11px] theme-text-secondary mt-1.5">
                                                {enrolled} / {sec.capacity} cupos
                                            </p>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {teacherName ? (
                                                <div>
                                                    <p className="text-xs font-semibold theme-text-primary">
                                                        {teacherName}
                                                    </p>
                                                    <p className="text-[10px] theme-text-secondary">
                                                        PROF-{sec.user.nationalId}
                                                    </p>
                                                </div>
                                            ) : (
                                                <span className="sec-badge-unassigned border text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-lg inline-block">
                                                    Por asignar
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="space-y-1.5">
                                                {blocks.map((b) => (
                                                    <div
                                                        key={b.id}
                                                        className="flex items-center gap-2 text-[11px] theme-text-secondary"
                                                    >
                                                        <Clock size={12} className="theme-text-accent shrink-0" />
                                                        <span className="theme-text-primary font-medium">
                                                            {b.dayLabel}
                                                        </span>
                                                        <span>
                                                            {b.startTime}–{b.endTime}
                                                        </span>
                                                        <span className="sec-chip px-2 py-0.5 rounded-md text-[10px] flex items-center gap-1">
                                                            <MapPin size={10} />
                                                            {b.classroom}
                                                        </span>
                                                    </div>
                                                ))}
                                                {blocks.length === 0 && (
                                                    <span className="text-xs theme-text-secondary">
                                                        Sin horarios
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right whitespace-nowrap">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    onClick={() => openEditModal(sec)}
                                                    className="sec-row-btn p-2 rounded-xl theme-text-primary cursor-pointer"
                                                    title="Editar sección o asignar docente"
                                                >
                                                    <Edit3 size={16} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteSection(sec)}
                                                    className="sec-row-btn p-2 rounded-xl sec-action-remove cursor-pointer"
                                                    title="Eliminar sección"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {paginatedSections.length === 0 && (
                                <tr>
                                    <td
                                        colSpan="5"
                                        className="px-6 py-12 text-center theme-text-secondary text-xs"
                                    >
                                        No hay secciones registradas para los filtros seleccionados.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Paginación liviana */}
                {!loadingSections && totalPages > 1 && (
                    <div className="px-6 py-4 border-t border-current/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                        <span className="theme-text-secondary font-normal">
                            Mostrando{' '}
                            <strong className="theme-text-primary">
                                {(safePage - 1) * ITEMS_PER_PAGE + 1}–
                                {Math.min(safePage * ITEMS_PER_PAGE, filteredSections.length)}
                            </strong>{' '}
                            de <strong className="theme-text-primary">{filteredSections.length}</strong> secciones
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={safePage <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="sec-row-btn px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft size={14} />
                                <span>Anterior</span>
                            </button>
                            <span className="theme-text-secondary px-2">
                                {safePage} / {totalPages}
                            </span>
                            <button
                                type="button"
                                disabled={safePage >= totalPages}
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                className="sec-row-btn px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <span>Siguiente</span>
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal Crear / Editar Sección */}
            {sectionModalOpen && (
                <div
                    className="fixed inset-0 nautilus-modal-overlay z-50 flex items-center justify-center p-4"
                    onClick={() => setSectionModalOpen(false)}
                >
                    <div
                        className="nautilus-modal rounded-[2.5rem] w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                            <div>
                                <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                    Oferta Académica
                                </span>
                                <h3 className="text-2xl font-semibold theme-text-primary">
                                    {editingSection
                                        ? `Editar ${editingSection.subject?.code} (Sec. ${editingSection.code})`
                                        : 'Crear Nueva Sección'}
                                </h3>
                            </div>
                            <button
                                onClick={() => setSectionModalOpen(false)}
                                className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form
                            onSubmit={handleSaveSection}
                            className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                        >
                            {!editingSection && (
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Período *
                                        </label>
                                        <select
                                            required
                                            className="nautilus-input w-full p-3.5 rounded-2xl text-xs outline-none cursor-pointer"
                                            value={sectionForm.academicTermId}
                                            onChange={(e) =>
                                                setSectionForm({
                                                    ...sectionForm,
                                                    academicTermId: e.target.value,
                                                })
                                            }
                                        >
                                            <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                                Seleccionar...
                                            </option>
                                            {terms.map((t) => (
                                                <option
                                                    key={t.id}
                                                    value={t.id}
                                                    className="bg-[#112250] text-[#F5F4F0]"
                                                >
                                                    {t.name} {t.isActive ? '(Activo)' : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Carrera *
                                        </label>
                                        <select
                                            className="nautilus-input w-full p-3.5 rounded-2xl text-xs outline-none cursor-pointer"
                                            value={modalCareer}
                                            onChange={(e) => {
                                                setModalCareer(e.target.value);
                                                setSectionForm((prev) => ({ ...prev, subjectId: '' }));
                                            }}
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
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Asignatura *
                                        </label>
                                        <select
                                            required
                                            disabled={loadingModalSubjects}
                                            className="nautilus-input w-full p-3.5 rounded-2xl text-xs outline-none cursor-pointer"
                                            value={sectionForm.subjectId}
                                            onChange={(e) =>
                                                setSectionForm({
                                                    ...sectionForm,
                                                    subjectId: e.target.value,
                                                })
                                            }
                                        >
                                            <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                                {loadingModalSubjects
                                                    ? 'Cargando catálogo...'
                                                    : 'Seleccionar materia...'}
                                            </option>
                                            {modalSubjects.map((s) => (
                                                <option
                                                    key={s.id}
                                                    value={s.id}
                                                    className="bg-[#112250] text-[#F5F4F0]"
                                                >
                                                    S{s.semester} · {s.code} — {s.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Código Sección *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="A"
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs uppercase"
                                        value={sectionForm.code}
                                        onChange={(e) =>
                                            setSectionForm({
                                                ...sectionForm,
                                                code: e.target.value.toUpperCase(),
                                            })
                                        }
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Cupo Máximo
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={sectionForm.capacity}
                                        onChange={(e) =>
                                            setSectionForm({ ...sectionForm, capacity: e.target.value })
                                        }
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Docente (Opcional)
                                    </label>
                                    <select
                                        className="nautilus-input w-full p-3.5 rounded-2xl text-xs outline-none cursor-pointer"
                                        value={sectionForm.userId}
                                        onChange={(e) =>
                                            setSectionForm({ ...sectionForm, userId: e.target.value })
                                        }
                                    >
                                        <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                            Por asignar
                                        </option>
                                        {teachers.map((t) => (
                                            <option
                                                key={t.id}
                                                value={t.id}
                                                className="bg-[#112250] text-[#F5F4F0]"
                                            >
                                                {t.lastName}, {t.firstName} (PROF-{t.nationalId})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Selector de Color */}
                            <div>
                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-2 block">
                                    Color en el Horario
                                </label>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    {COLOR_PRESETS.map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            onClick={() =>
                                                setSectionForm({ ...sectionForm, colorHex: hex })
                                            }
                                            className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                                                sectionForm.colorHex === hex
                                                    ? 'scale-115 ring-2 ring-white'
                                                    : 'opacity-75 hover:opacity-100'
                                            }`}
                                            style={{ backgroundColor: hex }}
                                            title={hex}
                                        />
                                    ))}
                                    <input
                                        type="color"
                                        value={sectionForm.colorHex}
                                        onChange={(e) =>
                                            setSectionForm({ ...sectionForm, colorHex: e.target.value })
                                        }
                                        className="w-8 h-8 rounded-lg bg-transparent cursor-pointer border-0"
                                    />
                                </div>
                            </div>

                            {/* Bloques de Horario */}
                            <div className="pt-3 border-t border-current/10 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <p className="text-xs font-semibold theme-text-primary uppercase tracking-wider">
                                            Bloques de Horario
                                        </p>
                                        <p className="text-[11px] theme-text-secondary">
                                            Usa salón físico (ej. Aula 3, Lab 2) o escribe{' '}
                                            <span className="theme-text-primary font-semibold">0 / Virtual</span>{' '}
                                            para modalidad online.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleAddBlock}
                                        className="apple-btn-glass px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0"
                                    >
                                        <Plus size={14} />
                                        <span>Añadir Bloque</span>
                                    </button>
                                </div>

                                <div className="space-y-3">
                                    {sectionForm.scheduleBlocks.map((block, idx) => (
                                        <div
                                            key={idx}
                                            className="apple-card p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                                        >
                                            <div className="sm:col-span-3">
                                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider mb-1 block">
                                                    Día
                                                </label>
                                                <select
                                                    className="nautilus-input w-full p-2.5 rounded-xl text-xs outline-none cursor-pointer"
                                                    value={block.dayOfWeek}
                                                    onChange={(e) =>
                                                        handleBlockChange(idx, 'dayOfWeek', e.target.value)
                                                    }
                                                >
                                                    {DAYS_OF_WEEK.map((d) => (
                                                        <option
                                                            key={d.value}
                                                            value={d.value}
                                                            className="bg-[#112250] text-[#F5F4F0]"
                                                        >
                                                            {d.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="sm:col-span-2">
                                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider mb-1 block">
                                                    Inicio
                                                </label>
                                                <input
                                                    type="time"
                                                    required
                                                    className="nautilus-input w-full p-2.5 rounded-xl text-xs outline-none"
                                                    value={block.startTime}
                                                    onChange={(e) =>
                                                        handleBlockChange(idx, 'startTime', e.target.value)
                                                    }
                                                />
                                            </div>

                                            <div className="sm:col-span-2">
                                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider mb-1 block">
                                                    Fin
                                                </label>
                                                <input
                                                    type="time"
                                                    required
                                                    className="nautilus-input w-full p-2.5 rounded-xl text-xs outline-none"
                                                    value={block.endTime}
                                                    onChange={(e) =>
                                                        handleBlockChange(idx, 'endTime', e.target.value)
                                                    }
                                                />
                                            </div>

                                            <div className="sm:col-span-4">
                                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider mb-1 block">
                                                    Salón / Aula
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="Ej: Aula 3 o Virtual"
                                                    className="nautilus-input w-full p-2.5 rounded-xl text-xs outline-none"
                                                    value={block.classroom}
                                                    onChange={(e) =>
                                                        handleBlockChange(idx, 'classroom', e.target.value)
                                                    }
                                                />
                                            </div>

                                            <div className="sm:col-span-1 flex justify-end">
                                                <button
                                                    type="button"
                                                    disabled={sectionForm.scheduleBlocks.length === 1}
                                                    onClick={() => handleRemoveBlock(idx)}
                                                    className="sec-row-btn p-2.5 rounded-xl sec-action-remove cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                                    title="Quitar bloque"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={savingSection}
                                className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer"
                            >
                                {savingSection && <Loader2 size={16} className="animate-spin" />}
                                <span>
                                    {savingSection
                                        ? 'Guardando...'
                                        : editingSection
                                            ? 'Guardar Cambios'
                                            : 'Crear Sección'}
                                </span>
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <style>{`
                /* Contenedor de tabla con una sola capa glass (sin transición pesada de shadow/filter) */
                .sec-table-shell {
                    background: var(--glass-panel-bg);
                    backdrop-filter: blur(22px) saturate(160%);
                    -webkit-backdrop-filter: blur(22px) saturate(160%);
                    border: 1px solid var(--glass-border);
                    box-shadow:
                        0 20px 40px -12px var(--glass-shadow),
                        inset 0 1px 1px 0 var(--glass-highlight);
                    contain: layout style;
                }

                /* Elementos livianos dentro de filas (mismo aspecto sin backdrop-filter anidado) */
                .sec-table-head {
                    background: var(--glass-pill-bg);
                }

                .sec-chip {
                    background: var(--glass-pill-bg);
                    border: 1px solid var(--glass-border);
                }

                .sec-row-btn {
                    background: var(--glass-pill-bg);
                    color: var(--text-primary);
                    border: 1px solid var(--glass-border);
                    transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
                }
                .sec-row-btn:hover:not(:disabled) {
                    background: var(--glass-card-hover);
                    border-color: var(--glass-border-hover);
                    transform: translateY(-1px);
                }

                .sec-badge-unassigned {
                    background: rgba(59, 80, 125, 0.28);
                    border-color: rgba(190, 183, 167, 0.34);
                    color: #E7E2CE;
                }
                [data-theme="light"] .sec-badge-unassigned {
                    background: rgba(231, 226, 206, 0.65);
                    border-color: rgba(17, 34, 80, 0.24);
                    color: #112250;
                }

                .sec-action-remove {
                    color: #BEB7A7;
                }
                .sec-action-remove:hover {
                    color: #F5F4F0;
                }
                [data-theme="light"] .sec-action-remove {
                    color: #3B507D;
                }
                [data-theme="light"] .sec-action-remove:hover {
                    color: #112250;
                }
            `}</style>
        </div>
    );
};

export default SectionsTab;
