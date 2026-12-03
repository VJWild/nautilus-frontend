import React, { useState } from 'react';
import { Calendar, Plus, Edit3, Sparkles, RefreshCw, Loader2, X } from 'lucide-react';
import nautilusApi from '../../../api/nautilusApi';

const EMPTY_TERM_FORM = {
    name: '',
    startDate: '',
    endDate: '',
    enrollmentStartDate: '',
    enrollmentEndDate: '',
};

const toDateInputValue = (isoString) => (isoString ? String(isoString).slice(0, 10) : '');

const formatDateLabel = (isoString) => {
    if (!isoString) return 'No definida';
    const [year, month, day] = String(isoString).slice(0, 10).split('-');
    if (!year || !month || !day) return isoString;
    return `${day}/${month}/${year}`;
};

const extractApiError = (err, fallback) => {
    const data = err?.response?.data;
    if (!data) return fallback;
    if (Array.isArray(data.message)) return data.message.join(' · ');
    if (typeof data.message === 'string') return data.message;
    return fallback;
};

const isEnrollmentWindowOpen = (term) => {
    if (!term?.enrollmentStartDate || !term?.enrollmentEndDate) return false;
    const now = new Date();
    return now >= new Date(term.enrollmentStartDate) && now <= new Date(term.enrollmentEndDate);
};

const AcademicTermsTab = ({
                              terms,
                              loadingTerms,
                              onRefreshTerms,
                              refreshActiveTerm,
                              showFeedback,
                          }) => {
    const [termModalOpen, setTermModalOpen] = useState(false);
    const [editingTerm, setEditingTerm] = useState(null);
    const [termForm, setTermForm] = useState(EMPTY_TERM_FORM);
    const [savingTerm, setSavingTerm] = useState(false);
    const [activatingTermId, setActivatingTermId] = useState(null);

    const openCreateModal = () => {
        setEditingTerm(null);
        setTermForm(EMPTY_TERM_FORM);
        setTermModalOpen(true);
    };

    const openEditModal = (term) => {
        setEditingTerm(term);
        setTermForm({
            name: term.name || '',
            startDate: toDateInputValue(term.startDate),
            endDate: toDateInputValue(term.endDate),
            enrollmentStartDate: toDateInputValue(term.enrollmentStartDate),
            enrollmentEndDate: toDateInputValue(term.enrollmentEndDate),
        });
        setTermModalOpen(true);
    };

    const handleSaveTerm = async (e) => {
        e.preventDefault();
        if (!termForm.name.trim() || !termForm.startDate || !termForm.endDate) {
            showFeedback('error', 'Nombre, fecha de inicio y fecha de fin del semestre son obligatorios.');
            return;
        }
        if (termForm.endDate <= termForm.startDate) {
            showFeedback('error', 'La fecha de fin del semestre debe ser posterior a la fecha de inicio.');
            return;
        }
        if (
            termForm.enrollmentStartDate &&
            termForm.enrollmentEndDate &&
            termForm.enrollmentEndDate <= termForm.enrollmentStartDate
        ) {
            showFeedback('error', 'El cierre de inscripciones debe ser posterior a la apertura.');
            return;
        }

        const payload = {
            name: termForm.name.trim(),
            startDate: termForm.startDate,
            endDate: termForm.endDate,
        };
        if (termForm.enrollmentStartDate) payload.enrollmentStartDate = termForm.enrollmentStartDate;
        if (termForm.enrollmentEndDate) payload.enrollmentEndDate = termForm.enrollmentEndDate;

        setSavingTerm(true);
        try {
            if (editingTerm) {
                await nautilusApi.patch(`/academic-terms/${editingTerm.id}`, payload);
                showFeedback('success', `Período ${payload.name} actualizado correctamente.`);
            } else {
                await nautilusApi.post('/academic-terms', payload);
                showFeedback('success', `Período ${payload.name} creado (inactivo por defecto).`);
            }
            setTermModalOpen(false);
            await onRefreshTerms();
            await refreshActiveTerm();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo guardar el período académico.'));
        } finally {
            setSavingTerm(false);
        }
    };

    const handleActivateTerm = async (term) => {
        if (term.isActive) return;
        const confirmed = window.confirm(
            `¿Activar el período ${term.name}? El período activo anterior se desactivará automáticamente.`
        );
        if (!confirmed) return;

        setActivatingTermId(term.id);
        try {
            await nautilusApi.patch(`/academic-terms/${term.id}/activate`);
            showFeedback('success', `El período ${term.name} es ahora el semestre activo.`);
            await onRefreshTerms();
            await refreshActiveTerm();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo activar el período académico.'));
        } finally {
            setActivatingTermId(null);
        }
    };

    return (
        <div className="space-y-5">
            <div className="glass-panel p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <p className="text-xs theme-text-secondary">
                    Solo puede existir un semestre activo a la vez. El período interno{' '}
                    <span className="theme-text-primary font-semibold">HISTORICO</span> está protegido por el sistema.
                </p>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                        onClick={onRefreshTerms}
                        className="apple-btn-glass px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer"
                        title="Recargar períodos"
                    >
                        <RefreshCw size={15} className={loadingTerms ? 'animate-spin' : ''} />
                    </button>
                    <button
                        onClick={openCreateModal}
                        className="apple-btn-primary flex-1 sm:flex-none px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                        <Plus size={16} />
                        <span>Nuevo Período</span>
                    </button>
                </div>
            </div>

            {loadingTerms ? (
                <div className="glass-panel rounded-[2.25rem] p-12 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={26} className="animate-spin theme-text-accent" />
                    <p className="text-xs theme-text-secondary uppercase tracking-widest">
                        Cargando períodos académicos...
                    </p>
                </div>
            ) : terms.length === 0 ? (
                <div className="glass-panel rounded-[2.25rem] p-12 text-center space-y-3">
                    <Calendar size={32} className="mx-auto theme-text-accent opacity-70" />
                    <p className="text-sm theme-text-primary font-semibold">
                        Aún no hay períodos académicos registrados
                    </p>
                    <p className="text-xs theme-text-secondary">
                        Crea el primer semestre (ej. 2026-2) para habilitar secciones e inscripciones.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {terms.map((term) => {
                        const openNow = isEnrollmentWindowOpen(term);
                        return (
                            <div
                                key={term.id}
                                className={`glass-panel rounded-[2rem] p-6 space-y-5 border transition-all ${
                                    term.isActive ? 'term-card-active' : 'border-current/10'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <div className="flex items-center gap-2.5 flex-wrap">
                                            <h3 className="text-xl font-semibold theme-text-primary tracking-tight">
                                                Período {term.name}
                                            </h3>
                                            <span
                                                className={`text-[10px] font-semibold uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${
                                                    term.isActive
                                                        ? 'term-badge-active'
                                                        : 'term-badge-inactive'
                                                }`}
                                            >
                                                {term.isActive ? 'Activo' : 'Inactivo'}
                                            </span>
                                        </div>
                                        <p className="text-[11px] theme-text-secondary mt-1">
                                            ID #{term.id}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            onClick={() => openEditModal(term)}
                                            className="apple-btn-glass p-2 rounded-xl theme-text-primary cursor-pointer"
                                            title="Editar o prorrogar fechas"
                                        >
                                            <Edit3 size={16} />
                                        </button>
                                        {!term.isActive && (
                                            <button
                                                onClick={() => handleActivateTerm(term)}
                                                disabled={activatingTermId === term.id}
                                                className="apple-btn-primary px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                                            >
                                                {activatingTermId === term.id ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <Sparkles size={14} />
                                                )}
                                                <span>Activar</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="apple-card p-4 rounded-2xl space-y-1">
                                        <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                            Período de Clases
                                        </p>
                                        <p className="text-xs font-semibold theme-text-primary">
                                            {formatDateLabel(term.startDate)} → {formatDateLabel(term.endDate)}
                                        </p>
                                    </div>

                                    <div className="apple-card p-4 rounded-2xl space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                                Ventana Inscripción
                                            </p>
                                            {term.enrollmentStartDate && term.enrollmentEndDate && (
                                                <span
                                                    className={`text-[9px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                                                        openNow
                                                            ? 'term-badge-active'
                                                            : 'term-badge-muted'
                                                    }`}
                                                >
                                                    {openNow ? 'Abierta' : 'Cerrada'}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs font-semibold theme-text-primary">
                                            {term.enrollmentStartDate && term.enrollmentEndDate
                                                ? `${formatDateLabel(term.enrollmentStartDate)} → ${formatDateLabel(term.enrollmentEndDate)}`
                                                : 'Sin configurar (cerrada)'}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Modal Crear / Editar Período */}
            {termModalOpen && (
                <div
                    className="fixed inset-0 bg-[#112250]/70 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => setTermModalOpen(false)}
                >
                    <div
                        className="glass-panel rounded-[2.5rem] w-full max-w-xl overflow-hidden max-h-[92vh] flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                            <div>
                                <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                    Calendario Académico
                                </span>
                                <h3 className="text-2xl font-semibold theme-text-primary">
                                    {editingTerm
                                        ? `Editar Período ${editingTerm.name}`
                                        : 'Nuevo Período Académico'}
                                </h3>
                            </div>
                            <button
                                onClick={() => setTermModalOpen(false)}
                                className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form
                            onSubmit={handleSaveTerm}
                            className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                        >
                            <div>
                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                    Nombre del Semestre *
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="Ej: 2026-2"
                                    className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                    value={termForm.name}
                                    onChange={(e) => setTermForm({ ...termForm, name: e.target.value })}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Inicio de Clases *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={termForm.startDate}
                                        onChange={(e) =>
                                            setTermForm({ ...termForm, startDate: e.target.value })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Fin de Clases *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={termForm.endDate}
                                        onChange={(e) =>
                                            setTermForm({ ...termForm, endDate: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="pt-3 border-t border-current/10 space-y-3">
                                <p className="text-[10px] theme-text-accent uppercase tracking-widest">
                                    Ventana de Inscripciones (Opcional)
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Apertura Inscripciones
                                        </label>
                                        <input
                                            type="date"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                            value={termForm.enrollmentStartDate}
                                            onChange={(e) =>
                                                setTermForm({
                                                    ...termForm,
                                                    enrollmentStartDate: e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Cierre Inscripciones
                                        </label>
                                        <input
                                            type="date"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                            value={termForm.enrollmentEndDate}
                                            onChange={(e) =>
                                                setTermForm({
                                                    ...termForm,
                                                    enrollmentEndDate: e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={savingTerm}
                                className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer"
                            >
                                {savingTerm && <Loader2 size={16} className="animate-spin" />}
                                <span>
                                    {savingTerm
                                        ? 'Guardando...'
                                        : editingTerm
                                            ? 'Actualizar Período'
                                            : 'Crear Período'}
                                </span>
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <style>{`
                .term-card-active {
                    border-color: rgba(231, 226, 206, 0.45);
                    box-shadow: 0 18px 36px -14px rgba(8, 16, 38, 0.55);
                }
                [data-theme="light"] .term-card-active {
                    border-color: rgba(17, 34, 80, 0.35);
                    box-shadow: 0 14px 28px -12px rgba(17, 34, 80, 0.16);
                }

                .term-badge-active {
                    background: #E7E2CE;
                    border-color: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .term-badge-active {
                    background: #112250;
                    border-color: #112250;
                    color: #F5F4F0;
                }

                .term-badge-inactive {
                    background: rgba(59, 80, 125, 0.25);
                    border-color: rgba(190, 183, 167, 0.28);
                    color: #BEB7A7;
                }
                [data-theme="light"] .term-badge-inactive {
                    background: rgba(231, 226, 206, 0.6);
                    border-color: rgba(17, 34, 80, 0.18);
                    color: #3B507D;
                }

                .term-badge-muted {
                    background: rgba(190, 183, 167, 0.14);
                    border-color: rgba(190, 183, 167, 0.32);
                    color: #BEB7A7;
                }
                [data-theme="light"] .term-badge-muted {
                    background: rgba(59, 80, 125, 0.1);
                    border-color: rgba(59, 80, 125, 0.28);
                    color: #3B507D;
                }
            `}</style>
        </div>
    );
};

export default AcademicTermsTab;
