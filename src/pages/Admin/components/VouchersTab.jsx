import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
    KeyRound,
    Plus,
    Search,
    Eye,
    Trash2,
    Download,
    ExternalLink,
    Copy,
    Check,
    RefreshCw,
    BookOpen,
    GraduationCap,
    CheckCircle2,
    Clock,
    Loader2,
    X,
    CheckSquare,
    Square,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../../api/nautilusApi';

const MIN_PASSING_GRADE = 12;
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const CAREERS_LIST = [
    { code: 'INGINF', name: 'Ingeniería Informática' },
    { code: 'INGM', name: 'Ingeniería Marítima' },
    { code: 'INGAMB', name: 'Ingeniería Ambiental' },
    { code: 'ADM', name: 'Licenciatura en Administración' },
    { code: 'TUR', name: 'Licenciatura en Turismo' },
];

const EMPTY_FORM = {
    nationalId: '',
    email: '',
    firstName: '',
    lastName: '',
    careerCode: 'INGINF',
    mentionId: '',
};

const formatDateTime = (isoString) => {
    if (!isoString) return 'No definida';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('es-VE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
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

const VouchersTab = ({ onCountChange, showFeedback }) => {
    const [vouchers, setVouchers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'AVAILABLE' | 'USED'
    const [searchQuery, setSearchQuery] = useState('');
    const [copiedCode, setCopiedCode] = useState('');
    const [pdfBusyKey, setPdfBusyKey] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    // Modal Crear Voucher
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [catalog, setCatalog] = useState(null);
    const [loadingCatalog, setLoadingCatalog] = useState(false);
    const [selectedSubjects, setSelectedSubjects] = useState([]); // [{ key, subjectId, code, name, semester, credits, finalGrade }]
    const [activeSemester, setActiveSemester] = useState(1); // número de semestre o 'ALL'
    const [subjectSearch, setSubjectSearch] = useState('');
    const [lastAddedKey, setLastAddedKey] = useState(null);
    const [saving, setSaving] = useState(false);

    // Modal Detalle Voucher
    const [detailModal, setDetailModal] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const fetchVouchers = useCallback(async () => {
        setLoading(true);
        try {
            const params = {};
            if (statusFilter === 'USED') params.isUsed = 'true';
            if (statusFilter === 'AVAILABLE') params.isUsed = 'false';

            const { data } = await nautilusApi.get('/onboarding/vouchers', { params });
            const list = Array.isArray(data) ? data : [];
            setVouchers(list);
            if (statusFilter === 'ALL' && onCountChange) {
                onCountChange(list.length);
            }
        } catch (err) {
            showFeedback(
                'error',
                extractApiError(err, 'No se pudieron cargar los comprobantes de onboarding.')
            );
        } finally {
            setLoading(false);
        }
    }, [statusFilter, onCountChange, showFeedback]);

    useEffect(() => {
        fetchVouchers();
    }, [fetchVouchers]);

    // Cargar catálogo de carrera cuando se abre el modal o cambia la carrera
    useEffect(() => {
        if (!createModalOpen || !form.careerCode) return;

        let cancelled = false;
        const loadCatalog = async () => {
            setLoadingCatalog(true);
            try {
                const { data } = await nautilusApi.get(`/careers/${form.careerCode}/catalog`);
                if (cancelled) return;
                setCatalog(data);
                const firstMentionId = data?.mentions?.[0]?.id ? String(data.mentions[0].id) : '';
                setForm((prev) => ({ ...prev, mentionId: firstMentionId }));
                setSelectedSubjects([]);
                setSubjectSearch('');
                setLastAddedKey(null);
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
    }, [createModalOpen, form.careerCode, showFeedback]);

    const availableCatalogSubjects = useMemo(() => {
        const list = catalog?.subjects || [];
        const mentionNum = form.mentionId ? Number(form.mentionId) : null;
        return list
            .filter((s) => s.mentionId === null || s.mentionId === mentionNum)
            .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code));
    }, [catalog, form.mentionId]);

    const availableSemesters = useMemo(() => {
        const set = new Set(availableCatalogSubjects.map((s) => Number(s.semester || 1)));
        return Array.from(set).sort((a, b) => a - b);
    }, [availableCatalogSubjects]);

    // Mantener un semestre válido al cambiar carrera o mención
    useEffect(() => {
        if (availableSemesters.length === 0) return;
        if (activeSemester !== 'ALL' && !availableSemesters.includes(Number(activeSemester))) {
            setActiveSemester(availableSemesters[0]);
        }
    }, [availableSemesters, activeSemester]);

    // Mapa rápido: subjectId -> arreglo de registros seleccionados (soporta múltiples intentos)
    const selectedBySubjectId = useMemo(() => {
        const map = new Map();
        selectedSubjects.forEach((item) => {
            if (!map.has(item.subjectId)) map.set(item.subjectId, []);
            map.get(item.subjectId).push(item);
        });
        return map;
    }, [selectedSubjects]);

    // Conteo de materias únicas marcadas por semestre para los badges del filtro
    const markedCountBySemester = useMemo(() => {
        const map = new Map();
        availableCatalogSubjects.forEach((sub) => {
            const sem = Number(sub.semester || 1);
            if (!map.has(sem)) map.set(sem, { marked: 0, total: 0 });
            const entry = map.get(sem);
            entry.total += 1;
            if (selectedBySubjectId.has(sub.id)) entry.marked += 1;
        });
        return map;
    }, [availableCatalogSubjects, selectedBySubjectId]);

    // Materias visibles según el semestre seleccionado y el buscador rápido
    const visibleSubjects = useMemo(() => {
        const q = subjectSearch.trim().toLowerCase();
        return availableCatalogSubjects.filter((s) => {
            const matchesSemester =
                activeSemester === 'ALL' || Number(s.semester || 1) === Number(activeSemester);
            if (!matchesSemester) return false;
            if (!q) return true;
            return (
                (s.code || '').toLowerCase().includes(q) ||
                (s.name || '').toLowerCase().includes(q)
            );
        });
    }, [availableCatalogSubjects, activeSemester, subjectSearch]);

    const allVisibleMarked = useMemo(() => {
        if (visibleSubjects.length === 0) return false;
        return visibleSubjects.every((s) => selectedBySubjectId.has(s.id));
    }, [visibleSubjects, selectedBySubjectId]);

    const filteredVouchers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return vouchers;
        return vouchers.filter((v) => {
            const fullName = `${v.firstName || ''} ${v.lastName || ''}`.toLowerCase();
            const studentCode = `${v.career?.code || ''}-${v.nationalId || ''}`.toLowerCase();
            const email = (v.email || '').toLowerCase();
            const code = (v.verificationCode || '').toLowerCase();
            return (
                fullName.includes(q) ||
                studentCode.includes(q) ||
                email.includes(q) ||
                code.includes(q)
            );
        });
    }, [vouchers, searchQuery]);

    const openCreateModal = () => {
        setForm(EMPTY_FORM);
        setSelectedSubjects([]);
        setActiveSemester(1);
        setSubjectSearch('');
        setLastAddedKey(null);
        setCreateModalOpen(true);
    };

    // Click en una materia: la marca (o la desmarca si ya estaba seleccionada)
    const handleToggleSubject = (subjectObj) => {
        if (selectedBySubjectId.has(subjectObj.id)) {
            setSelectedSubjects((prev) =>
                prev.filter((item) => item.subjectId !== subjectObj.id)
            );
            setLastAddedKey(null);
            return;
        }

        const newKey = `${subjectObj.id}-${Date.now()}-${Math.random()}`;
        setSelectedSubjects((prev) => [
            ...prev,
            {
                key: newKey,
                subjectId: subjectObj.id,
                code: subjectObj.code,
                name: subjectObj.name,
                semester: subjectObj.semester,
                credits: subjectObj.credits,
                finalGrade: 15,
            },
        ]);
        setLastAddedKey(newKey);
    };

    // Agregar un intento adicional para la misma materia
    const handleAddAttempt = (subjectObj) => {
        const newKey = `${subjectObj.id}-${Date.now()}-${Math.random()}`;
        setSelectedSubjects((prev) => [
            ...prev,
            {
                key: newKey,
                subjectId: subjectObj.id,
                code: subjectObj.code,
                name: subjectObj.name,
                semester: subjectObj.semester,
                credits: subjectObj.credits,
                finalGrade: 15,
            },
        ]);
        setLastAddedKey(newKey);
    };

    // Marcar o desmarcar todas las materias visibles del semestre actual
    const handleToggleAllVisible = () => {
        if (visibleSubjects.length === 0) return;

        if (allVisibleMarked) {
            const visibleIds = new Set(visibleSubjects.map((s) => s.id));
            setSelectedSubjects((prev) => prev.filter((item) => !visibleIds.has(item.subjectId)));
            setLastAddedKey(null);
            return;
        }

        const toAdd = visibleSubjects
            .filter((s) => !selectedBySubjectId.has(s.id))
            .map((s, idx) => ({
                key: `${s.id}-${Date.now()}-${idx}`,
                subjectId: s.id,
                code: s.code,
                name: s.name,
                semester: s.semester,
                credits: s.credits,
                finalGrade: 15,
            }));

        setSelectedSubjects((prev) => [...prev, ...toAdd]);
        setLastAddedKey(null);
    };

    const handleUpdateSubjectGrade = (rowKey, nextValue) => {
        setSelectedSubjects((prev) =>
            prev.map((item) =>
                item.key === rowKey
                    ? { ...item, finalGrade: nextValue === '' ? '' : Number(nextValue) }
                    : item
            )
        );
    };

    const handleRemoveSubjectRow = (rowKey) => {
        setSelectedSubjects((prev) => prev.filter((item) => item.key !== rowKey));
    };

    const handleSaveVoucher = async (e) => {
        e.preventDefault();

        const cleanCedula = form.nationalId.replace(/\D/g, '');
        if (cleanCedula.length < 6 || cleanCedula.length > 10) {
            showFeedback('error', 'La cédula debe contener entre 6 y 10 dígitos numéricos.');
            return;
        }
        if (!catalog?.career?.id) {
            showFeedback('error', 'Espera a que cargue el catálogo de la carrera seleccionada.');
            return;
        }

        for (const item of selectedSubjects) {
            const g = Number(item.finalGrade);
            if (item.finalGrade === '' || Number.isNaN(g) || g < 0 || g > 20) {
                showFeedback(
                    'error',
                    `Calificación inválida en ${item.code}. Debe estar entre 0 y 20.`
                );
                return;
            }
        }

        const payload = {
            nationalId: cleanCedula,
            email: form.email.trim().toLowerCase(),
            firstName: form.firstName.trim(),
            lastName: form.lastName.trim(),
            careerId: catalog.career.id,
            ...(form.mentionId ? { mentionId: Number(form.mentionId) } : {}),
            ...(selectedSubjects.length > 0
                ? {
                    subjects: selectedSubjects.map((s) => ({
                        subjectId: s.subjectId,
                        finalGrade: Number(s.finalGrade),
                    })),
                }
                : {}),
        };

        setSaving(true);
        try {
            const { data } = await nautilusApi.post('/onboarding/vouchers', payload);
            showFeedback(
                'success',
                `Voucher creado para ${data.firstName} ${data.lastName} · Código: ${data.verificationCode}`
            );
            setCreateModalOpen(false);
            await fetchVouchers();
            setDetailModal(data);
        } catch (err) {
            showFeedback(
                'error',
                extractApiError(err, 'No se pudo generar el comprobante de onboarding.')
            );
        } finally {
            setSaving(false);
        }
    };

    const handleViewDetail = async (id) => {
        setLoadingDetail(true);
        setDetailModal({ loading: true });
        try {
            const { data } = await nautilusApi.get(`/onboarding/vouchers/${id}`);
            setDetailModal(data);
        } catch (err) {
            setDetailModal(null);
            showFeedback('error', extractApiError(err, 'No se pudo cargar el detalle del voucher.'));
        } finally {
            setLoadingDetail(false);
        }
    };

    const handleDownloadPdf = async (voucher, mode = 'download') => {
        const key = `${voucher.id}:${mode}`;
        setPdfBusyKey(key);
        try {
            const response = await nautilusApi.get(`/onboarding/vouchers/${voucher.id}/pdf`, {
                responseType: 'blob',
            });
            const pdfBlob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(pdfBlob);
            const filename = `notas_onboarding_${voucher.career?.code || 'UMC'}-${voucher.nationalId}.pdf`;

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
                showFeedback('success', `PDF descargado: ${filename}`);
            }
        } catch (err) {
            const msg = await extractBlobApiError(err, 'No se pudo generar el PDF del voucher.');
            showFeedback('error', msg);
        } finally {
            setPdfBusyKey(null);
        }
    };

    const handleDeleteVoucher = async (voucher) => {
        if (voucher.isUsed) return;
        const confirmed = window.confirm(
            `¿Eliminar el comprobante de ${voucher.firstName} ${voucher.lastName} (${voucher.verificationCode})?\n\nEsta acción invalida el código de registro.`
        );
        if (!confirmed) return;

        setDeletingId(voucher.id);
        try {
            await nautilusApi.delete(`/onboarding/vouchers/${voucher.id}`);
            showFeedback('success', 'Comprobante eliminado correctamente.');
            if (detailModal?.id === voucher.id) setDetailModal(null);
            await fetchVouchers();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo eliminar el comprobante.'));
        } finally {
            setDeletingId(null);
        }
    };

    const handleCopyCode = async (code) => {
        try {
            await navigator.clipboard.writeText(code);
            setCopiedCode(code);
            setTimeout(() => setCopiedCode(''), 2200);
        } catch {
            // Silencioso si el navegador restringe clipboard
        }
    };

    const totalMarkedUnique = selectedBySubjectId.size;
    const approvedCount = selectedSubjects.filter(
        (s) => s.finalGrade !== '' && Number(s.finalGrade) >= MIN_PASSING_GRADE
    ).length;
    const failedCount = selectedSubjects.filter(
        (s) => s.finalGrade !== '' && Number(s.finalGrade) < MIN_PASSING_GRADE
    ).length;

    return (
        <div className="space-y-5">
            {/* Barra de Filtros y Acciones */}
            <div className="glass-panel p-4 rounded-2xl flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
                <div className="flex-1 relative">
                    <Search
                        className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                        size={17}
                    />
                    <input
                        type="text"
                        placeholder="Buscar por nombre, cédula, correo o código de verificación..."
                        className="nautilus-input w-full pl-11 pr-4 py-3 rounded-xl outline-none text-sm"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <select
                        className="nautilus-input px-4 py-3 rounded-xl text-xs outline-none cursor-pointer"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                    >
                        <option value="ALL" className="bg-[#112250] text-[#F5F4F0]">
                            Todos los estados
                        </option>
                        <option value="AVAILABLE" className="bg-[#112250] text-[#F5F4F0]">
                            Disponibles (Sin usar)
                        </option>
                        <option value="USED" className="bg-[#112250] text-[#F5F4F0]">
                            Utilizados
                        </option>
                    </select>

                    <button
                        type="button"
                        onClick={fetchVouchers}
                        className="apple-btn-glass p-3 rounded-xl cursor-pointer"
                        title="Recargar comprobantes"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                    </button>

                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="apple-btn-primary px-5 py-3 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                    >
                        <Plus size={16} />
                        <span>Nuevo Voucher</span>
                    </button>
                </div>
            </div>

            {/* Tabla de Vouchers */}
            <div className="glass-panel rounded-[2.25rem] overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar w-full">
                    {loading ? (
                        <div className="p-12 flex flex-col items-center justify-center gap-3">
                            <Loader2 size={26} className="animate-spin theme-text-accent" />
                            <p className="text-xs theme-text-secondary uppercase tracking-widest">
                                Cargando comprobantes de onboarding...
                            </p>
                        </div>
                    ) : filteredVouchers.length === 0 ? (
                        <div className="p-12 text-center space-y-3">
                            <KeyRound size={36} className="mx-auto theme-text-accent opacity-70" />
                            <p className="text-base font-semibold theme-text-primary">
                                No hay comprobantes registrados
                            </p>
                            <p className="text-sm theme-text-secondary font-normal max-w-md mx-auto">
                                Genera un voucher de onboarding con el código de verificación y el récord histórico validado para autorizar el registro de un estudiante.
                            </p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-sm min-w-[940px]">
                            <thead>
                            <tr className="glass-pill border-b border-current/10">
                                <th className="px-6 py-4 text-xs theme-text-secondary uppercase tracking-widest">
                                    Estudiante
                                </th>
                                <th className="px-6 py-4 text-xs theme-text-secondary uppercase tracking-widest">
                                    Carrera / Mención
                                </th>
                                <th className="px-6 py-4 text-xs theme-text-secondary uppercase tracking-widest">
                                    Código de Verificación
                                </th>
                                <th className="px-6 py-4 text-xs theme-text-secondary uppercase tracking-widest text-center">
                                    Estado
                                </th>
                                <th className="px-6 py-4 text-xs theme-text-secondary uppercase tracking-widest text-right">
                                    Acciones
                                </th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-current/10">
                            {filteredVouchers.map((v) => {
                                const studentCode = `${v.career?.code || 'UMC'}-${v.nationalId}`;
                                const subjectsCount = v._count?.subjects ?? 0;
                                const isDownloading = pdfBusyKey === `${v.id}:download`;

                                return (
                                    <tr key={v.id} className="hover:bg-current/5 transition-colors">
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <p className="font-semibold theme-text-primary text-sm leading-tight">
                                                {v.firstName} {v.lastName}
                                            </p>
                                            <p className="text-xs theme-text-accent mt-0.5">
                                                {studentCode}
                                            </p>
                                            <p className="text-xs theme-text-secondary font-normal">
                                                {v.email}
                                            </p>
                                        </td>
                                        <td className="px-6 py-4">
                                            <p className="text-sm font-semibold theme-text-primary">
                                                {v.career?.name}
                                            </p>
                                            <p className="text-xs theme-text-secondary font-normal mt-0.5">
                                                {v.mention?.name || 'Tronco común / Sin mención'} ·{' '}
                                                {subjectsCount}{' '}
                                                {subjectsCount === 1 ? 'materia' : 'materias'}
                                            </p>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="inline-flex items-center gap-2.5 glass-pill px-3.5 py-2 rounded-xl">
                                                <span className="font-mono text-xs theme-text-primary">
                                                    {v.verificationCode}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyCode(v.verificationCode)}
                                                    className="theme-text-accent hover:opacity-100 opacity-80 cursor-pointer"
                                                    title="Copiar código"
                                                >
                                                    {copiedCode === v.verificationCode ? (
                                                        <Check size={14} className="theme-text-accent" />
                                                    ) : (
                                                        <Copy size={14} />
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center whitespace-nowrap">
                                            <span
                                                className={`text-[11px] uppercase tracking-wider px-3.5 py-1.5 rounded-full border inline-flex items-center gap-1.5 font-semibold ${
                                                    v.isUsed ? 'vch-pill-strong' : 'vch-pill-soft'
                                                }`}
                                            >
                                                {v.isUsed ? (
                                                    <>
                                                        <CheckCircle2 size={13} /> Utilizado
                                                    </>
                                                ) : (
                                                    <>
                                                        <Clock size={13} /> Disponible
                                                    </>
                                                )}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right whitespace-nowrap">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleViewDetail(v.id)}
                                                    className="apple-btn-glass p-2.5 rounded-xl theme-text-accent cursor-pointer"
                                                    title="Ver detalle y materias"
                                                >
                                                    <Eye size={16} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={Boolean(pdfBusyKey)}
                                                    onClick={() => handleDownloadPdf(v, 'download')}
                                                    className="apple-btn-glass p-2.5 rounded-xl theme-text-primary cursor-pointer disabled:opacity-50"
                                                    title="Descargar PDF oficial"
                                                >
                                                    {isDownloading ? (
                                                        <Loader2 size={16} className="animate-spin" />
                                                    ) : (
                                                        <Download size={16} />
                                                    )}
                                                </button>
                                                {!v.isUsed && (
                                                    <button
                                                        type="button"
                                                        disabled={deletingId === v.id}
                                                        onClick={() => handleDeleteVoucher(v)}
                                                        className="apple-btn-glass p-2.5 rounded-xl vch-action-remove cursor-pointer disabled:opacity-50"
                                                        title="Eliminar voucher no usado"
                                                    >
                                                        {deletingId === v.id ? (
                                                            <Loader2
                                                                size={16}
                                                                className="animate-spin"
                                                            />
                                                        ) : (
                                                            <Trash2 size={16} />
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* MODAL PORTALIZADO: CREAR VOUCHER DE ONBOARDING */}
            {createModalOpen &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-center justify-center p-4"
                        onClick={() => !saving && setCreateModalOpen(false)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-4xl overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                                <div>
                                    <span className="text-xs uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                        Control de Estudios · Registro Validado
                                    </span>
                                    <h3 className="text-2xl md:text-3xl font-semibold theme-text-primary">
                                        Emitir Voucher de Onboarding
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setCreateModalOpen(false)}
                                    className="apple-btn-glass w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                                >
                                    <X size={19} />
                                </button>
                            </div>

                            <form
                                onSubmit={handleSaveVoucher}
                                className="p-6 md:p-8 space-y-6 overflow-y-auto custom-scrollbar"
                            >
                                {/* Datos del estudiante */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs theme-text-secondary uppercase tracking-wider ml-1 mb-2 block font-semibold">
                                            Nombres *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Ej: María Elena"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-sm"
                                            value={form.firstName}
                                            onChange={(e) =>
                                                setForm({ ...form, firstName: e.target.value })
                                            }
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs theme-text-secondary uppercase tracking-wider ml-1 mb-2 block font-semibold">
                                            Apellidos *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Ej: Rodríguez Pérez"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-sm"
                                            value={form.lastName}
                                            onChange={(e) =>
                                                setForm({ ...form, lastName: e.target.value })
                                            }
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs theme-text-secondary uppercase tracking-wider ml-1 mb-2 block font-semibold">
                                            Cédula (solo dígitos) *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            maxLength={10}
                                            placeholder="28123456"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-sm"
                                            value={form.nationalId}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    nationalId: e.target.value.replace(/\D/g, ''),
                                                })
                                            }
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs theme-text-secondary uppercase tracking-wider ml-1 mb-2 block font-semibold">
                                            Correo Electrónico *
                                        </label>
                                        <input
                                            type="email"
                                            required
                                            placeholder="estudiante@correo.com"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-sm"
                                            value={form.email}
                                            onChange={(e) =>
                                                setForm({ ...form, email: e.target.value })
                                            }
                                        />
                                    </div>
                                </div>

                                {/* Carrera y Mención */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs theme-text-secondary uppercase tracking-wider ml-1 mb-2 block font-semibold">
                                            Carrera *
                                        </label>
                                        <select
                                            className="nautilus-input w-full p-3.5 rounded-2xl text-sm outline-none cursor-pointer"
                                            value={form.careerCode}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    careerCode: e.target.value,
                                                    mentionId: '',
                                                })
                                            }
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
                                        <label className="text-xs theme-text-secondary uppercase tracking-wider ml-1 mb-2 block font-semibold">
                                            Mención
                                        </label>
                                        <select
                                            disabled={
                                                loadingCatalog ||
                                                !catalog?.mentions ||
                                                catalog.mentions.length === 0
                                            }
                                            className="nautilus-input w-full p-3.5 rounded-2xl text-sm outline-none cursor-pointer disabled:opacity-50"
                                            value={form.mentionId}
                                            onChange={(e) => {
                                                setForm({ ...form, mentionId: e.target.value });
                                                setSelectedSubjects([]);
                                                setLastAddedKey(null);
                                            }}
                                        >
                                            {loadingCatalog ? (
                                                <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                                    Cargando menciones...
                                                </option>
                                            ) : !catalog?.mentions?.length ? (
                                                <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                                    Carrera sin menciones
                                                </option>
                                            ) : (
                                                catalog.mentions.map((m) => (
                                                    <option
                                                        key={m.id}
                                                        value={m.id}
                                                        className="bg-[#112250] text-[#F5F4F0]"
                                                    >
                                                        {m.name}
                                                    </option>
                                                ))
                                            )}
                                        </select>
                                    </div>
                                </div>

                                {/* Selector de Materias por Semestre */}
                                <div className="pt-5 border-t border-current/10 space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <p className="text-sm font-semibold theme-text-primary uppercase tracking-wider flex items-center gap-2">
                                                <BookOpen size={17} className="theme-text-accent" />
                                                <span>
                                                    Récord Histórico por Semestre (Opcional)
                                                </span>
                                            </p>
                                            <p className="text-xs theme-text-secondary font-normal mt-1 leading-relaxed">
                                                Selecciona un semestre, haz clic en cada materia cursada para abrir su panel de calificación (0–20, mín. aprobatoria: {MIN_PASSING_GRADE}). Deja sin marcar para Nuevo Ingreso.
                                            </p>
                                        </div>

                                        {selectedSubjects.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedSubjects([]);
                                                    setLastAddedKey(null);
                                                }}
                                                className="apple-btn-glass px-4 py-2 rounded-xl text-xs uppercase tracking-wider vch-action-remove cursor-pointer shrink-0 w-fit"
                                            >
                                                Limpiar todo ({selectedSubjects.length})
                                            </button>
                                        )}
                                    </div>

                                    {loadingCatalog ? (
                                        <div className="apple-card rounded-2xl p-8 flex items-center justify-center gap-3 text-sm theme-text-secondary">
                                            <Loader2 size={20} className="animate-spin theme-text-accent" />
                                            <span>Cargando pensum de {form.careerCode}...</span>
                                        </div>
                                    ) : (
                                        <>
                                            {/* Filtro de Semestres en Pestañas */}
                                            <div className="flex flex-wrap items-center gap-2 glass-pill p-2.5 rounded-2xl">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveSemester('ALL')}
                                                    className={`px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 font-semibold ${
                                                        activeSemester === 'ALL'
                                                            ? 'apple-btn-primary'
                                                            : 'theme-text-secondary hover:theme-text-primary'
                                                    }`}
                                                >
                                                    <span>Todos</span>
                                                    {totalMarkedUnique > 0 && (
                                                        <span
                                                            className={`text-[11px] px-2 py-0.5 rounded-full ${
                                                                activeSemester === 'ALL'
                                                                    ? 'bg-black/20'
                                                                    : 'vch-sem-badge'
                                                            }`}
                                                        >
                                                            {totalMarkedUnique}
                                                        </span>
                                                    )}
                                                </button>

                                                {availableSemesters.map((sem) => {
                                                    const isCurrent = Number(activeSemester) === sem;
                                                    const counts = markedCountBySemester.get(sem) || {
                                                        marked: 0,
                                                        total: 0,
                                                    };
                                                    return (
                                                        <button
                                                            key={sem}
                                                            type="button"
                                                            onClick={() => setActiveSemester(sem)}
                                                            className={`px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 font-semibold ${
                                                                isCurrent
                                                                    ? 'apple-btn-primary'
                                                                    : 'theme-text-secondary hover:theme-text-primary'
                                                            }`}
                                                        >
                                                            <span>
                                                                Sem. {ROMANOS[sem - 1] || sem}
                                                            </span>
                                                            {counts.marked > 0 && (
                                                                <span
                                                                    className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                                                                        isCurrent
                                                                            ? 'bg-black/20'
                                                                            : 'vch-sem-badge'
                                                                    }`}
                                                                >
                                                                    {counts.marked}/{counts.total}
                                                                </span>
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>

                                            {/* Buscador rápido + Acción masiva del semestre */}
                                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                                                <div className="flex-1 relative">
                                                    <Search
                                                        size={16}
                                                        className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                                                    />
                                                    <input
                                                        type="text"
                                                        placeholder={`Filtrar materias${
                                                            activeSemester === 'ALL'
                                                                ? ' del pensum'
                                                                : ` del Semestre ${ROMANOS[activeSemester - 1] || activeSemester}`
                                                        }...`}
                                                        className="nautilus-input w-full pl-11 pr-4 py-2.5 rounded-xl outline-none text-sm"
                                                        value={subjectSearch}
                                                        onChange={(e) =>
                                                            setSubjectSearch(e.target.value)
                                                        }
                                                    />
                                                </div>

                                                {visibleSubjects.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={handleToggleAllVisible}
                                                        className="apple-btn-glass px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shrink-0 font-semibold"
                                                    >
                                                        {allVisibleMarked ? (
                                                            <>
                                                                <Square size={15} className="theme-text-accent" />
                                                                <span>Desmarcar vista</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <CheckSquare size={15} className="theme-text-accent" />
                                                                <span>
                                                                    Marcar{' '}
                                                                    {activeSemester === 'ALL'
                                                                        ? 'todas'
                                                                        : `Sem. ${ROMANOS[activeSemester - 1] || activeSemester}`}
                                                                </span>
                                                            </>
                                                        )}
                                                    </button>
                                                )}
                                            </div>

                                            {/* Lista Amplia y Desplegable de Materias */}
                                            {visibleSubjects.length === 0 ? (
                                                <div className="glass-pill rounded-2xl p-8 text-center text-sm theme-text-secondary">
                                                    No se encontraron asignaturas para este filtro.
                                                </div>
                                            ) : (
                                                <div className="space-y-3 max-h-[380px] overflow-y-auto custom-scrollbar pr-1.5">
                                                    {visibleSubjects.map((sub) => {
                                                        const entries =
                                                            selectedBySubjectId.get(sub.id) || [];
                                                        const isMarked = entries.length > 0;

                                                        return (
                                                            <div
                                                                key={sub.id}
                                                                className={`rounded-2xl border transition-all duration-200 overflow-hidden relative ${
                                                                    isMarked
                                                                        ? 'vch-subject-active'
                                                                        : 'apple-card border-current/10 hover:border-current/30'
                                                                }`}
                                                            >
                                                                {isMarked && (
                                                                    <span className="vch-accent-bar absolute left-0 top-3 bottom-3 w-1 rounded-r-full" />
                                                                )}

                                                                {/* Cabecera clickeable de la materia */}
                                                                <div
                                                                    onClick={() => handleToggleSubject(sub)}
                                                                    className="p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer select-none"
                                                                >
                                                                    <div className="flex items-center gap-4 min-w-0 flex-1">
                                                                        <div
                                                                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                                                                isMarked
                                                                                    ? 'vch-check-active'
                                                                                    : 'glass-pill theme-text-secondary'
                                                                            }`}
                                                                        >
                                                                            {isMarked ? (
                                                                                <Check size={17} />
                                                                            ) : (
                                                                                <Plus size={17} />
                                                                            )}
                                                                        </div>

                                                                        <div className="min-w-0 flex-1 space-y-1">
                                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                                <span className="glass-pill text-xs font-semibold theme-text-accent px-2.5 py-0.5 rounded-md uppercase tracking-wider">
                                                                                    {sub.code}
                                                                                </span>
                                                                                <span className="text-xs theme-text-secondary">
                                                                                    Semestre {ROMANOS[sub.semester - 1] || sub.semester} · {sub.credits} UC
                                                                                </span>
                                                                            </div>
                                                                            <p className="text-sm sm:text-[15px] font-semibold theme-text-primary leading-snug">
                                                                                {sub.name}
                                                                            </p>
                                                                        </div>
                                                                    </div>

                                                                    <span
                                                                        className={`hidden sm:inline-flex text-xs uppercase tracking-wider px-3 py-1 rounded-full border font-semibold shrink-0 ${
                                                                            isMarked
                                                                                ? 'vch-pill-strong'
                                                                                : 'vch-pill-soft'
                                                                        }`}
                                                                    >
                                                                        {isMarked ? 'Seleccionada' : 'Agregar'}
                                                                    </span>
                                                                </div>

                                                                {/* Panel Desplegable de Calificaciones al estar marcada */}
                                                                {isMarked && (
                                                                    <div
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="vch-grade-drawer px-4 sm:px-5 py-4 border-t border-current/10 space-y-3"
                                                                    >
                                                                        <div className="space-y-2.5">
                                                                            {entries.map((entry, idx) => {
                                                                                const isEmpty =
                                                                                    entry.finalGrade === '';
                                                                                const passed =
                                                                                    !isEmpty &&
                                                                                    Number(entry.finalGrade) >=
                                                                                    MIN_PASSING_GRADE;

                                                                                return (
                                                                                    <div
                                                                                        key={entry.key}
                                                                                        className="vch-grade-row rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                                                                                    >
                                                                                        <div className="flex items-center gap-3">
                                                                                            <span className="text-xs font-semibold uppercase tracking-wider theme-text-secondary">
                                                                                                {entries.length > 1
                                                                                                    ? `Intento #${idx + 1}`
                                                                                                    : 'Calificación'}
                                                                                            </span>
                                                                                            <span
                                                                                                className={`text-xs uppercase tracking-wider px-3 py-1 rounded-full border font-semibold ${
                                                                                                    isEmpty
                                                                                                        ? 'vch-pill-soft'
                                                                                                        : passed
                                                                                                            ? 'vch-pill-strong'
                                                                                                            : 'vch-pill-muted'
                                                                                                }`}
                                                                                            >
                                                                                                {isEmpty
                                                                                                    ? 'Sin nota'
                                                                                                    : passed
                                                                                                        ? 'Aprobada'
                                                                                                        : 'Reprobada'}
                                                                                            </span>
                                                                                        </div>

                                                                                        <div className="flex items-center gap-2.5 ml-auto">
                                                                                            <div className="flex items-center gap-1.5">
                                                                                                <input
                                                                                                    type="number"
                                                                                                    min={0}
                                                                                                    max={20}
                                                                                                    step="0.5"
                                                                                                    autoFocus={
                                                                                                        entry.key ===
                                                                                                        lastAddedKey
                                                                                                    }
                                                                                                    onFocus={(e) =>
                                                                                                        e.target.select()
                                                                                                    }
                                                                                                    className="nautilus-input w-20 px-3 py-2 rounded-xl text-sm text-center font-semibold outline-none"
                                                                                                    value={entry.finalGrade}
                                                                                                    onChange={(e) =>
                                                                                                        handleUpdateSubjectGrade(
                                                                                                            entry.key,
                                                                                                            e.target.value
                                                                                                        )
                                                                                                    }
                                                                                                />
                                                                                                <span className="text-xs theme-text-secondary font-medium">
                                                                                                    / 20
                                                                                                </span>
                                                                                            </div>

                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() =>
                                                                                                    handleRemoveSubjectRow(
                                                                                                        entry.key
                                                                                                    )
                                                                                                }
                                                                                                className="apple-btn-glass p-2 rounded-xl vch-action-remove cursor-pointer"
                                                                                                title="Quitar registro"
                                                                                            >
                                                                                                <X size={15} />
                                                                                            </button>
                                                                                        </div>
                                                                                    </div>
                                                                                );
                                                                            })}
                                                                        </div>

                                                                        <div className="flex justify-end">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    handleAddAttempt(sub)
                                                                                }
                                                                                className="apple-btn-glass px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer theme-text-accent font-semibold"
                                                                            >
                                                                                <Plus size={14} />
                                                                                <span>Registrar otro intento</span>
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {/* Resumen compacto de todas las materias marcadas (todos los semestres) */}
                                            {selectedSubjects.length > 0 && (
                                                <div className="glass-pill rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                                                    <span className="theme-text-secondary">
                                                        Total acumulado en el voucher:{' '}
                                                        <strong className="theme-text-primary">
                                                            {totalMarkedUnique}{' '}
                                                            {totalMarkedUnique === 1
                                                                ? 'materia'
                                                                : 'materias'}
                                                        </strong>{' '}
                                                        ({selectedSubjects.length}{' '}
                                                        {selectedSubjects.length === 1
                                                            ? 'calificación'
                                                            : 'calificaciones'}
                                                        )
                                                    </span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="vch-pill-strong border px-3 py-1 rounded-full text-xs font-semibold">
                                                            {approvedCount} aprobadas
                                                        </span>
                                                        <span className="vch-pill-muted border px-3 py-1 rounded-full text-xs font-semibold">
                                                            {failedCount} reprobadas
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={saving || loadingCatalog}
                                    className="apple-btn-primary w-full py-4 rounded-2xl text-sm font-semibold uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {saving && <Loader2 size={17} className="animate-spin" />}
                                    <span>
                                        {saving
                                            ? 'Emitiendo comprobante...'
                                            : `Emitir Voucher (${selectedSubjects.length} ${
                                                selectedSubjects.length === 1
                                                    ? 'calificación'
                                                    : 'calificaciones'
                                            })`}
                                    </span>
                                </button>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}

            {/* MODAL PORTALIZADO: DETALLE DEL VOUCHER */}
            {detailModal &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-center justify-center p-4"
                        onClick={() => setDetailModal(null)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                                <div>
                                    <span className="text-xs uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                        Comprobante de Onboarding
                                    </span>
                                    <h3 className="text-2xl font-semibold theme-text-primary">
                                        {loadingDetail
                                            ? 'Cargando...'
                                            : `${detailModal.firstName} ${detailModal.lastName}`}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setDetailModal(null)}
                                    className="apple-btn-glass w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                                >
                                    <X size={19} />
                                </button>
                            </div>

                            <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar space-y-5">
                                {loadingDetail ? (
                                    <div className="py-12 flex justify-center">
                                        <Loader2 size={26} className="animate-spin theme-text-accent" />
                                    </div>
                                ) : (
                                    <>
                                        {/* Bloque Código */}
                                        <div className="apple-card p-5 rounded-2xl border border-current/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div>
                                                <p className="text-xs uppercase tracking-widest theme-text-secondary">
                                                    Código de Verificación Único
                                                </p>
                                                <p className="font-mono text-base font-semibold theme-text-accent mt-1">
                                                    {detailModal.verificationCode}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleCopyCode(detailModal.verificationCode)
                                                }
                                                className="apple-btn-glass px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer w-fit"
                                            >
                                                {copiedCode === detailModal.verificationCode ? (
                                                    <>
                                                        <Check size={14} className="theme-text-accent" />
                                                        <span>Copiado</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy size={14} className="theme-text-accent" />
                                                        <span>Copiar</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>

                                        {/* Ficha */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                                            <div className="apple-card p-4 rounded-2xl">
                                                <p className="text-xs uppercase theme-text-secondary">
                                                    Código Estudiantil / Correo
                                                </p>
                                                <p className="font-semibold theme-text-primary mt-1">
                                                    {detailModal.career?.code}-{detailModal.nationalId}
                                                </p>
                                                <p className="text-xs theme-text-secondary font-normal mt-0.5">
                                                    {detailModal.email}
                                                </p>
                                            </div>

                                            <div className="apple-card p-4 rounded-2xl">
                                                <p className="text-xs uppercase theme-text-secondary">
                                                    Carrera y Mención
                                                </p>
                                                <p className="font-semibold theme-text-primary mt-1 flex items-center gap-1.5">
                                                    <GraduationCap
                                                        size={15}
                                                        className="theme-text-accent shrink-0"
                                                    />
                                                    <span>{detailModal.career?.name}</span>
                                                </p>
                                                <p className="text-xs theme-text-secondary font-normal mt-0.5">
                                                    {detailModal.mention?.name || 'Sin mención'}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Estado */}
                                        <div className="glass-pill px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="theme-text-secondary font-normal">
                                                Emitido: {formatDateTime(detailModal.createdAt)}
                                            </span>
                                            <span className="font-semibold theme-text-accent">
                                                {detailModal.isUsed
                                                    ? `Usado el ${formatDateTime(detailModal.usedAt)}`
                                                    : 'Disponible para registro'}
                                            </span>
                                        </div>

                                        {/* Materias del voucher */}
                                        <div className="space-y-3">
                                            <h4 className="text-xs uppercase tracking-widest theme-text-secondary font-semibold">
                                                Asignaturas Registradas ({detailModal.subjects?.length || 0})
                                            </h4>
                                            {detailModal.subjects?.length > 0 ? (
                                                <div className="space-y-2.5 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                                                    {detailModal.subjects.map((item, idx) => {
                                                        const passed =
                                                            Number(item.finalGrade) >=
                                                            MIN_PASSING_GRADE;
                                                        return (
                                                            <div
                                                                key={item.id || idx}
                                                                className="apple-card px-4 py-3.5 rounded-xl flex items-center justify-between gap-3 text-sm"
                                                            >
                                                                <div className="min-w-0">
                                                                    <span className="theme-text-accent font-semibold mr-2">
                                                                        {item.subject?.code}
                                                                    </span>
                                                                    <span className="theme-text-primary">
                                                                        {item.subject?.name}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <span
                                                                        className={`text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full border font-semibold ${
                                                                            passed
                                                                                ? 'vch-pill-strong'
                                                                                : 'vch-pill-muted'
                                                                        }`}
                                                                    >
                                                                        {passed
                                                                            ? 'Aprobada'
                                                                            : 'Reprobada'}
                                                                    </span>
                                                                    <span className="glass-pill px-3 py-1 rounded-full text-xs font-semibold theme-text-primary">
                                                                        {item.finalGrade} / 20
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <p className="glass-pill p-5 rounded-xl text-sm theme-text-secondary font-normal text-center">
                                                    Estudiante de Nuevo Ingreso (sin historial previo).
                                                </p>
                                            )}
                                        </div>

                                        {/* Botones PDF */}
                                        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-current/10">
                                            <button
                                                type="button"
                                                disabled={Boolean(pdfBusyKey)}
                                                onClick={() =>
                                                    handleDownloadPdf(detailModal, 'preview')
                                                }
                                                className="apple-btn-glass flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                            >
                                                <ExternalLink size={15} className="theme-text-accent" />
                                                <span>Vista Previa PDF</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(pdfBusyKey)}
                                                onClick={() =>
                                                    handleDownloadPdf(detailModal, 'download')
                                                }
                                                className="apple-btn-primary flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                            >
                                                <Download size={15} />
                                                <span>Descargar PDF</span>
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Paleta Oficial Nautilus (Navy, Sapphire, Taupe, Champagne, Ivory) */}
            <style>{`
                .vch-subject-active {
                    background: rgba(59, 80, 125, 0.32);
                    border-color: rgba(231, 226, 206, 0.45);
                    box-shadow: 0 12px 26px -12px rgba(8, 16, 38, 0.45);
                }
                [data-theme="light"] .vch-subject-active {
                    background: rgba(231, 226, 206, 0.55);
                    border-color: rgba(17, 34, 80, 0.35);
                    box-shadow: 0 10px 22px -12px rgba(17, 34, 80, 0.16);
                }

                .vch-accent-bar {
                    background: #E7E2CE;
                }
                [data-theme="light"] .vch-accent-bar {
                    background: #112250;
                }

                .vch-check-active {
                    background: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .vch-check-active {
                    background: #112250;
                    color: #F5F4F0;
                }

                .vch-grade-drawer {
                    background: rgba(17, 34, 80, 0.42);
                }
                [data-theme="light"] .vch-grade-drawer {
                    background: rgba(245, 244, 240, 0.78);
                }

                .vch-grade-row {
                    background: rgba(59, 80, 125, 0.24);
                    border: 1px solid rgba(231, 226, 206, 0.16);
                }
                [data-theme="light"] .vch-grade-row {
                    background: rgba(231, 226, 206, 0.45);
                    border: 1px solid rgba(17, 34, 80, 0.14);
                }

                .vch-sem-badge {
                    background: rgba(231, 226, 206, 0.18);
                    color: #E7E2CE;
                }
                [data-theme="light"] .vch-sem-badge {
                    background: rgba(17, 34, 80, 0.12);
                    color: #112250;
                }

                /* Aprobada / Utilizado / Seleccionada (Alto contraste oficial) */
                .vch-pill-strong {
                    background: #E7E2CE;
                    border-color: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .vch-pill-strong {
                    background: #112250;
                    border-color: #112250;
                    color: #F5F4F0;
                }

                /* Disponible / Agregar / Sin nota (Tono suave oficial) */
                .vch-pill-soft {
                    background: rgba(59, 80, 125, 0.3);
                    border-color: rgba(190, 183, 167, 0.32);
                    color: #F5F4F0;
                }
                [data-theme="light"] .vch-pill-soft {
                    background: rgba(231, 226, 206, 0.65);
                    border-color: rgba(17, 34, 80, 0.22);
                    color: #112250;
                }

                /* Reprobada (Tono atenuado oficial sin rojo) */
                .vch-pill-muted {
                    background: rgba(190, 183, 167, 0.12);
                    border-color: rgba(190, 183, 167, 0.38);
                    color: #BEB7A7;
                }
                [data-theme="light"] .vch-pill-muted {
                    background: rgba(59, 80, 125, 0.1);
                    border-color: rgba(59, 80, 125, 0.32);
                    color: #3B507D;
                }

                .vch-action-remove {
                    color: #BEB7A7;
                }
                .vch-action-remove:hover {
                    color: #F5F4F0;
                }
                [data-theme="light"] .vch-action-remove {
                    color: #3B507D;
                }
                [data-theme="light"] .vch-action-remove:hover {
                    color: #112250;
                }
            `}</style>
        </div>
    );
};

export default VouchersTab;