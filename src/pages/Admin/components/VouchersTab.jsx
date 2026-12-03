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
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../../api/nautilusApi';

const MIN_PASSING_GRADE = 12;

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
    const [subjectPickerId, setSubjectPickerId] = useState('');
    const [subjectPickerGrade, setSubjectPickerGrade] = useState('15');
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
                setSubjectPickerId('');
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
        setSubjectPickerId('');
        setSubjectPickerGrade('15');
        setCreateModalOpen(true);
    };

    const handleAddSubjectRow = () => {
        if (!subjectPickerId) {
            showFeedback('error', 'Selecciona una asignatura para agregar al historial.');
            return;
        }
        const gradeNum = Number(subjectPickerGrade);
        if (subjectPickerGrade === '' || Number.isNaN(gradeNum) || gradeNum < 0 || gradeNum > 20) {
            showFeedback('error', 'La calificación debe estar entre 0 y 20 puntos.');
            return;
        }

        const subjectObj = availableCatalogSubjects.find(
            (s) => String(s.id) === String(subjectPickerId)
        );
        if (!subjectObj) return;

        setSelectedSubjects((prev) => [
            ...prev,
            {
                key: `${subjectObj.id}-${Date.now()}-${Math.random()}`,
                subjectId: subjectObj.id,
                code: subjectObj.code,
                name: subjectObj.name,
                semester: subjectObj.semester,
                credits: subjectObj.credits,
                finalGrade: gradeNum,
            },
        ]);
        setSubjectPickerId('');
        setSubjectPickerGrade('15');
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
                        className="nautilus-input w-full pl-11 pr-4 py-2.5 rounded-xl outline-none text-xs"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                        className="nautilus-input px-3.5 py-2.5 rounded-xl text-xs outline-none cursor-pointer"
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
                        className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                        title="Recargar comprobantes"
                    >
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                    </button>

                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="apple-btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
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
                            <KeyRound size={34} className="mx-auto theme-text-accent opacity-70" />
                            <p className="text-sm font-semibold theme-text-primary">
                                No hay comprobantes registrados
                            </p>
                            <p className="text-xs theme-text-secondary font-normal max-w-md mx-auto">
                                Genera un voucher de onboarding con el código de verificación y el récord histórico validado para autorizar el registro de un estudiante.
                            </p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-sm min-w-[940px]">
                            <thead>
                            <tr className="glass-pill border-b border-current/10">
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Estudiante
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Carrera / Mención
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Código de Verificación
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-center">
                                    Estado
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-right">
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
                                            <p className="font-semibold theme-text-primary text-xs leading-tight">
                                                {v.firstName} {v.lastName}
                                            </p>
                                            <p className="text-[11px] theme-text-accent mt-0.5">
                                                {studentCode}
                                            </p>
                                            <p className="text-[11px] theme-text-secondary font-normal">
                                                {v.email}
                                            </p>
                                        </td>
                                        <td className="px-6 py-4">
                                            <p className="text-xs font-semibold theme-text-primary">
                                                {v.career?.name}
                                            </p>
                                            <p className="text-[11px] theme-text-secondary font-normal">
                                                {v.mention?.name || 'Tronco común / Sin mención'} ·{' '}
                                                {subjectsCount}{' '}
                                                {subjectsCount === 1 ? 'materia' : 'materias'}
                                            </p>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="inline-flex items-center gap-2 glass-pill px-3 py-1.5 rounded-xl">
                                                <span className="font-mono text-[11px] theme-text-primary">
                                                    {v.verificationCode}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyCode(v.verificationCode)}
                                                    className="theme-text-accent hover:opacity-100 opacity-80 cursor-pointer"
                                                    title="Copiar código"
                                                >
                                                    {copiedCode === v.verificationCode ? (
                                                        <Check size={13} className="text-emerald-400" />
                                                    ) : (
                                                        <Copy size={13} />
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center whitespace-nowrap">
                                            <span
                                                className={`glass-pill text-[10px] uppercase tracking-widest px-3 py-1 rounded-full inline-flex items-center gap-1.5 ${
                                                    v.isUsed
                                                        ? 'text-emerald-400 border border-emerald-400/35'
                                                        : 'text-amber-300 border border-amber-400/35'
                                                }`}
                                            >
                                                {v.isUsed ? (
                                                    <>
                                                        <CheckCircle2 size={12} /> Utilizado
                                                    </>
                                                ) : (
                                                    <>
                                                        <Clock size={12} /> Disponible
                                                    </>
                                                )}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right whitespace-nowrap">
                                            <div className="flex justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleViewDetail(v.id)}
                                                    className="apple-btn-glass p-2 rounded-xl theme-text-accent cursor-pointer"
                                                    title="Ver detalle y materias"
                                                >
                                                    <Eye size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={Boolean(pdfBusyKey)}
                                                    onClick={() => handleDownloadPdf(v, 'download')}
                                                    className="apple-btn-glass p-2 rounded-xl theme-text-primary cursor-pointer disabled:opacity-50"
                                                    title="Descargar PDF oficial"
                                                >
                                                    {isDownloading ? (
                                                        <Loader2 size={15} className="animate-spin" />
                                                    ) : (
                                                        <Download size={15} />
                                                    )}
                                                </button>
                                                {!v.isUsed && (
                                                    <button
                                                        type="button"
                                                        disabled={deletingId === v.id}
                                                        onClick={() => handleDeleteVoucher(v)}
                                                        className="apple-btn-glass p-2 rounded-xl text-rose-300 cursor-pointer disabled:opacity-50"
                                                        title="Eliminar voucher no usado"
                                                    >
                                                        {deletingId === v.id ? (
                                                            <Loader2
                                                                size={15}
                                                                className="animate-spin"
                                                            />
                                                        ) : (
                                                            <Trash2 size={15} />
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
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-3xl overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                                <div>
                                    <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                        Control de Estudios · Registro Validado
                                    </span>
                                    <h3 className="text-2xl font-semibold theme-text-primary">
                                        Emitir Voucher de Onboarding
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setCreateModalOpen(false)}
                                    className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form
                                onSubmit={handleSaveVoucher}
                                className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                            >
                                {/* Datos del estudiante */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Nombres *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Ej: María Elena"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                            value={form.firstName}
                                            onChange={(e) =>
                                                setForm({ ...form, firstName: e.target.value })
                                            }
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Apellidos *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Ej: Rodríguez Pérez"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                            value={form.lastName}
                                            onChange={(e) =>
                                                setForm({ ...form, lastName: e.target.value })
                                            }
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Cédula (solo dígitos) *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            maxLength={10}
                                            placeholder="28123456"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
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
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Correo Electrónico *
                                        </label>
                                        <input
                                            type="email"
                                            required
                                            placeholder="estudiante@correo.com"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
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
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Carrera *
                                        </label>
                                        <select
                                            className="nautilus-input w-full p-3.5 rounded-2xl text-xs outline-none cursor-pointer"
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
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Mención
                                        </label>
                                        <select
                                            disabled={
                                                loadingCatalog ||
                                                !catalog?.mentions ||
                                                catalog.mentions.length === 0
                                            }
                                            className="nautilus-input w-full p-3.5 rounded-2xl text-xs outline-none cursor-pointer disabled:opacity-50"
                                            value={form.mentionId}
                                            onChange={(e) => {
                                                setForm({ ...form, mentionId: e.target.value });
                                                setSelectedSubjects([]);
                                                setSubjectPickerId('');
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

                                {/* Historial de Materias (Opcional para nuevo ingreso) */}
                                <div className="pt-4 border-t border-current/10 space-y-3">
                                    <div>
                                        <p className="text-xs font-semibold theme-text-primary uppercase tracking-wider flex items-center gap-2">
                                            <BookOpen size={15} className="theme-text-accent" />
                                            <span>
                                                Récord Histórico (Opcional · Dejar vacío para Nuevo Ingreso)
                                            </span>
                                        </p>
                                        <p className="text-[11px] theme-text-secondary font-normal mt-0.5">
                                            Agrega asignaturas cursadas con su nota definitiva (0 a 20, mínimo aprobatorio: {MIN_PASSING_GRADE}). Puedes registrar varios intentos de una misma materia.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                        <div className="sm:col-span-7">
                                            <label className="text-[10px] theme-text-secondary uppercase tracking-wider mb-1 block">
                                                Asignatura
                                            </label>
                                            <select
                                                disabled={loadingCatalog}
                                                className="nautilus-input w-full p-2.5 rounded-xl text-xs outline-none cursor-pointer"
                                                value={subjectPickerId}
                                                onChange={(e) => setSubjectPickerId(e.target.value)}
                                            >
                                                <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                                    {loadingCatalog
                                                        ? 'Cargando pensum...'
                                                        : 'Seleccionar asignatura...'}
                                                </option>
                                                {availableCatalogSubjects.map((s) => (
                                                    <option
                                                        key={s.id}
                                                        value={s.id}
                                                        className="bg-[#112250] text-[#F5F4F0]"
                                                    >
                                                        S{s.semester} · {s.code} — {s.name} ({s.credits} UC)
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label className="text-[10px] theme-text-secondary uppercase tracking-wider mb-1 block">
                                                Nota (0–20)
                                            </label>
                                            <input
                                                type="number"
                                                min={0}
                                                max={20}
                                                step="0.5"
                                                className="nautilus-input w-full p-2.5 rounded-xl text-xs outline-none"
                                                value={subjectPickerGrade}
                                                onChange={(e) =>
                                                    setSubjectPickerGrade(e.target.value)
                                                }
                                            />
                                        </div>

                                        <div className="sm:col-span-3">
                                            <button
                                                type="button"
                                                onClick={handleAddSubjectRow}
                                                className="apple-btn-glass w-full py-2.5 px-3 rounded-xl text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                                            >
                                                <Plus size={14} />
                                                <span>Agregar</span>
                                            </button>
                                        </div>
                                    </div>

                                    {selectedSubjects.length > 0 && (
                                        <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                                            {selectedSubjects.map((item) => {
                                                const passed =
                                                    Number(item.finalGrade) >= MIN_PASSING_GRADE;
                                                return (
                                                    <div
                                                        key={item.key}
                                                        className="glass-pill px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-xs"
                                                    >
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-2">
                                                                <span className="theme-text-accent font-semibold text-[11px]">
                                                                    {item.code}
                                                                </span>
                                                                <span className="text-[10px] theme-text-secondary">
                                                                    S{item.semester} · {item.credits} UC
                                                                </span>
                                                            </div>
                                                            <p className="theme-text-primary truncate text-xs">
                                                                {item.name}
                                                            </p>
                                                        </div>

                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                max={20}
                                                                step="0.5"
                                                                className="nautilus-input w-16 px-2 py-1 rounded-lg text-xs text-center outline-none"
                                                                value={item.finalGrade}
                                                                onChange={(e) =>
                                                                    handleUpdateSubjectGrade(
                                                                        item.key,
                                                                        e.target.value
                                                                    )
                                                                }
                                                            />
                                                            <span
                                                                className={`text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                                                    passed
                                                                        ? 'bg-emerald-500/20 text-emerald-300'
                                                                        : 'bg-rose-500/20 text-rose-300'
                                                                }`}
                                                            >
                                                                {passed ? 'Aprob.' : 'Reprob.'}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleRemoveSubjectRow(item.key)
                                                                }
                                                                className="text-rose-300 hover:text-rose-200 cursor-pointer"
                                                                title="Quitar"
                                                            >
                                                                <X size={15} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={saving || loadingCatalog}
                                    className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {saving && <Loader2 size={16} className="animate-spin" />}
                                    <span>
                                        {saving
                                            ? 'Emitiendo comprobante...'
                                            : `Emitir Voucher (${selectedSubjects.length} ${
                                                  selectedSubjects.length === 1
                                                      ? 'materia'
                                                      : 'materias'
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
                                    <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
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
                                    className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                                >
                                    <X size={18} />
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
                                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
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
                                                className="apple-btn-glass px-4 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer w-fit"
                                            >
                                                {copiedCode === detailModal.verificationCode ? (
                                                    <>
                                                        <Check size={14} className="text-emerald-400" />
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
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                            <div className="apple-card p-4 rounded-2xl">
                                                <p className="text-[10px] uppercase theme-text-secondary">
                                                    Código Estudiantil / Correo
                                                </p>
                                                <p className="font-semibold theme-text-primary mt-1">
                                                    {detailModal.career?.code}-{detailModal.nationalId}
                                                </p>
                                                <p className="theme-text-secondary font-normal">
                                                    {detailModal.email}
                                                </p>
                                            </div>

                                            <div className="apple-card p-4 rounded-2xl">
                                                <p className="text-[10px] uppercase theme-text-secondary">
                                                    Carrera y Mención
                                                </p>
                                                <p className="font-semibold theme-text-primary mt-1 flex items-center gap-1.5">
                                                    <GraduationCap
                                                        size={14}
                                                        className="theme-text-accent shrink-0"
                                                    />
                                                    <span>{detailModal.career?.name}</span>
                                                </p>
                                                <p className="theme-text-secondary font-normal">
                                                    {detailModal.mention?.name || 'Sin mención'}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Estado */}
                                        <div className="glass-pill px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="theme-text-secondary font-normal">
                                                Emitido: {formatDateTime(detailModal.createdAt)}
                                            </span>
                                            <span
                                                className={`font-semibold ${
                                                    detailModal.isUsed
                                                        ? 'text-emerald-400'
                                                        : 'text-amber-300'
                                                }`}
                                            >
                                                {detailModal.isUsed
                                                    ? `Usado el ${formatDateTime(detailModal.usedAt)}`
                                                    : 'Disponible para registro'}
                                            </span>
                                        </div>

                                        {/* Materias del voucher */}
                                        <div className="space-y-2.5">
                                            <h4 className="text-[11px] uppercase tracking-widest theme-text-secondary">
                                                Asignaturas Registradas ({detailModal.subjects?.length || 0})
                                            </h4>
                                            {detailModal.subjects?.length > 0 ? (
                                                <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                                                    {detailModal.subjects.map((item, idx) => {
                                                        const passed =
                                                            Number(item.finalGrade) >=
                                                            MIN_PASSING_GRADE;
                                                        return (
                                                            <div
                                                                key={item.id || idx}
                                                                className="apple-card px-4 py-3 rounded-xl flex items-center justify-between gap-3 text-xs"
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
                                                                        className={`text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                                                            passed
                                                                                ? 'bg-emerald-500/20 text-emerald-300'
                                                                                : 'bg-rose-500/20 text-rose-300'
                                                                        }`}
                                                                    >
                                                                        {passed
                                                                            ? 'Aprobada'
                                                                            : 'Reprobada'}
                                                                    </span>
                                                                    <span
                                                                        className={`glass-pill px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                                                            passed
                                                                                ? 'text-emerald-400'
                                                                                : 'text-rose-300'
                                                                        }`}
                                                                    >
                                                                        {item.finalGrade} / 20
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <p className="glass-pill p-4 rounded-xl text-xs theme-text-secondary font-normal text-center">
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
                                                className="apple-btn-glass flex-1 py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                            >
                                                <ExternalLink size={14} className="theme-text-accent" />
                                                <span>Vista Previa PDF</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(pdfBusyKey)}
                                                onClick={() =>
                                                    handleDownloadPdf(detailModal, 'download')
                                                }
                                                className="apple-btn-primary flex-1 py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                            >
                                                <Download size={14} />
                                                <span>Descargar Comprobante PDF</span>
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default VouchersTab;
