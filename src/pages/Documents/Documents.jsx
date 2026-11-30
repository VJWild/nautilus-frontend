import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    FileText,
    Download,
    ExternalLink,
    ShieldCheck,
    CheckCircle2,
    AlertCircle,
    Loader2,
    BookOpen,
    ClipboardList,
    Award,
    X,
    Sparkles,
} from 'lucide-react';
import nautilusApi from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { usePensum } from '../../context/PensumContext';

// Decodifica mensajes JSON cuando Axios falla con responseType: 'blob'
const extractBlobApiError = async (err, fallback) => {
    const rawData = err?.response?.data;
    if (!rawData) return fallback;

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

    if (Array.isArray(rawData.message)) return rawData.message.join(' · ');
    if (typeof rawData.message === 'string') return rawData.message;
    return fallback;
};

const Documents = () => {
    const { user } = useAuth();
    const { activeTerm, materiasInscritas, ucInscritas } = usePensum();

    const [busyKey, setBusyKey] = useState(null); // `${endpoint}:download` | `${endpoint}:preview`
    const [feedback, setFeedback] = useState(null);

    useEffect(() => {
        if (!feedback) return;
        const timer = setTimeout(() => setFeedback(null), 6500);
        return () => clearTimeout(timer);
    }, [feedback]);

    const closedRecordsCount = useMemo(() => {
        return (user?.academicRecords || []).filter((r) =>
            ['PASSED', 'FAILED'].includes(String(r.status || '').toUpperCase())
        ).length;
    }, [user]);

    const hasActiveEnrollment = Boolean(activeTerm) && materiasInscritas.length > 0;

    const DOCUMENTS_CATALOG = [
        {
            endpoint: 'study-certificate',
            formCode: 'UPE-010',
            title: 'Constancia de Estudios',
            description:
                'Acredita tu condición de estudiante regular activo en la Universidad Marítima del Caribe durante el período académico vigente.',
            icon: BookOpen,
            accentClass: 'text-emerald-400',
            filename: `Constancia_Estudios_UPE010_${user?.code || 'UMC'}.pdf`,
            eligible: hasActiveEnrollment,
            requirementText: activeTerm
                ? materiasInscritas.length > 0
                    ? `Disponible · Período ${activeTerm.name} (${materiasInscritas.length} materias activas)`
                    : `Requiere al menos 1 materia inscrita en ${activeTerm.name}`
                : 'Requiere un período académico activo con materias inscritas',
        },
        {
            endpoint: 'enrollment-record',
            formCode: 'UPE-002',
            title: 'Registro de Inscripción',
            description:
                'Comprobante oficial con el detalle de todas las asignaturas inscritas en el semestre actual ordenadas por semestre y código con total de UC.',
            icon: ClipboardList,
            accentClass: 'theme-text-accent',
            filename: `Registro_Inscripcion_UPE002_${user?.code || 'UMC'}.pdf`,
            eligible: hasActiveEnrollment,
            requirementText: activeTerm
                ? materiasInscritas.length > 0
                    ? `Disponible · ${materiasInscritas.length} asignaturas (${ucInscritas} UC)`
                    : `Sin inscripciones activas en ${activeTerm.name}`
                : 'Requiere un período académico activo con materias inscritas',
        },
        {
            endpoint: 'grade-transcript',
            formCode: 'UPE-011',
            title: 'Constancia de Calificaciones',
            description:
                'Récord académico multipágina con tus asignaturas cerradas (aprobadas/reprobadas) e Índice de Rendimiento Académico Acumulado (IRA).',
            icon: Award,
            accentClass: 'text-amber-300',
            filename: `Constancia_Calificaciones_UPE011_${user?.code || 'UMC'}.pdf`,
            eligible: closedRecordsCount > 0,
            requirementText:
                closedRecordsCount > 0
                    ? `Disponible · ${closedRecordsCount} asignaturas cerradas en tu historial`
                    : 'Requiere al menos una asignatura cerrada (aprobada o reprobada)',
        },
    ];

    const handleFetchDocument = async (doc, mode) => {
        const key = `${doc.endpoint}:${mode}`;
        setBusyKey(key);
        setFeedback(null);

        try {
            const response = await nautilusApi.get(`/documents/${doc.endpoint}`, {
                responseType: 'blob',
            });

            const pdfBlob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(pdfBlob);

            if (mode === 'preview') {
                window.open(url, '_blank', 'noopener,noreferrer');
                setTimeout(() => window.URL.revokeObjectURL(url), 60000);
                setFeedback({
                    type: 'success',
                    text: `${doc.title} (${doc.formCode}) generada con código de verificación único.`,
                });
            } else {
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', doc.filename);
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.URL.revokeObjectURL(url);
                setFeedback({
                    type: 'success',
                    text: `Descarga iniciada: ${doc.filename}`,
                });
            }
        } catch (err) {
            const message = await extractBlobApiError(
                err,
                `No se pudo emitir ${doc.title} (${doc.formCode}).`
            );
            setFeedback({ type: 'error', text: message });
        } finally {
            setBusyKey(null);
        }
    };

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12 w-full">
            {/* Cabecera del Módulo */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
                <div>
                    <div className="inline-flex items-center gap-2 glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.2em] theme-text-accent mb-2">
                        <Sparkles size={12} />
                        <span>Emisión Digital Inmediata • UMC</span>
                    </div>
                    <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary flex items-center gap-3 tracking-tight">
                        <FileText className="theme-text-accent shrink-0" size={26} />
                        <span>Documentos Oficiales</span>
                    </h2>
                    <p className="theme-text-secondary font-normal text-xs sm:text-sm mt-1">
                        Genera constancias verificables al instante a partir de tu expediente real en Nautilus.
                    </p>
                </div>

                <Link
                    to="/verificar"
                    className="apple-btn-glass px-5 py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2 shrink-0"
                >
                    <ShieldCheck size={16} className="text-emerald-400" />
                    <span>Validador Público</span>
                </Link>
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

            {/* Grid de Constancias Oficiales */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {DOCUMENTS_CATALOG.map((doc) => {
                    const Icon = doc.icon;
                    const isDownloading = busyKey === `${doc.endpoint}:download`;
                    const isPreviewing = busyKey === `${doc.endpoint}:preview`;
                    const isAnyBusy = Boolean(busyKey);

                    return (
                        <div
                            key={doc.endpoint}
                            className="glass-panel rounded-[2.25rem] p-6 md:p-7 flex flex-col justify-between gap-6 border border-current/10"
                        >
                            <div className="space-y-4">
                                <div className="flex items-center justify-between gap-3">
                                    <div
                                        className={`w-12 h-12 rounded-2xl apple-card flex items-center justify-center ${doc.accentClass}`}
                                    >
                                        <Icon size={22} />
                                    </div>
                                    <span className="glass-pill text-[11px] font-semibold uppercase tracking-widest px-3 py-1 rounded-full theme-text-accent">
                                        {doc.formCode}
                                    </span>
                                </div>

                                <div>
                                    <h3 className="text-lg font-semibold theme-text-primary leading-snug">
                                        {doc.title}
                                    </h3>
                                    <p className="text-xs theme-text-secondary font-normal leading-relaxed mt-2">
                                        {doc.description}
                                    </p>
                                </div>

                                <div
                                    className={`glass-pill px-3.5 py-2.5 rounded-xl text-[11px] flex items-start gap-2 ${
                                        doc.eligible ? 'text-emerald-300' : 'text-amber-300'
                                    }`}
                                >
                                    {doc.eligible ? (
                                        <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                                    ) : (
                                        <AlertCircle size={14} className="shrink-0 mt-0.5" />
                                    )}
                                    <span>{doc.requirementText}</span>
                                </div>
                            </div>

                            <div className="space-y-2.5 pt-2 border-t border-current/10">
                                <button
                                    type="button"
                                    disabled={isAnyBusy}
                                    onClick={() => handleFetchDocument(doc, 'download')}
                                    className="apple-btn-primary w-full py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isDownloading ? (
                                        <Loader2 size={15} className="animate-spin" />
                                    ) : (
                                        <Download size={15} />
                                    )}
                                    <span>
                                        {isDownloading ? 'Generando PDF...' : 'Descargar PDF'}
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    disabled={isAnyBusy}
                                    onClick={() => handleFetchDocument(doc, 'preview')}
                                    className="apple-btn-glass w-full py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isPreviewing ? (
                                        <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                        <ExternalLink size={14} className="theme-text-accent" />
                                    )}
                                    <span>{isPreviewing ? 'Abriendo...' : 'Vista Previa'}</span>
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Nota de Autenticidad y Auditoría */}
            <div className="glass-panel rounded-[2rem] p-5 md:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl apple-card flex items-center justify-center text-emerald-400 shrink-0">
                        <ShieldCheck size={20} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-xs font-semibold uppercase tracking-wider theme-text-primary">
                            Autenticación con Código Único (UUID)
                        </h4>
                        <p className="text-xs theme-text-secondary font-normal leading-relaxed">
                            Cada descarga genera un registro auditable con un código único impreso en el pie de página del PDF. Terceros o instituciones pueden confirmar su validez en cualquier momento en la ruta pública{' '}
                            <span className="theme-text-accent font-semibold">/verificar</span>.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Documents;