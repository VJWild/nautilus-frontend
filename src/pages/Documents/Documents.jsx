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
    ChevronRight,
    FileCheck2,
    Calendar,
    User as UserIcon,
    GraduationCap,
    Layers,
} from 'lucide-react';
import nautilusApi from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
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
    const { theme } = useTheme();
    const { activeTerm, materiasInscritas, ucInscritas, indiceAcademico } = usePensum();

    const [selectedEndpoint, setSelectedEndpoint] = useState('study-certificate');
    const [busyKey, setBusyKey] = useState(null); // `${endpoint}:download` | `${endpoint}:preview`
    const [feedback, setFeedback] = useState(null);

    const logoSrc = theme === 'light' ? '/logoazul.webp' : '/logoivory.webp';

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

    const DOCUMENTS_CATALOG = useMemo(
        () => [
            {
                endpoint: 'study-certificate',
                tag: 'Estudiante Activo',
                title: 'Constancia de Estudios',
                shortDesc: 'Acredita que eres estudiante regular activo en el período actual.',
                description:
                    'Documento oficial que certifica que estás inscrito y cursando estudios regularmente en la Universidad Marítima del Caribe durante el semestre vigente.',
                icon: BookOpen,
                filename: `Constancia_de_Estudios_${user?.code || 'UMC'}.pdf`,
                eligible: hasActiveEnrollment,
                statusLabel: hasActiveEnrollment ? 'Disponible para descargar' : 'Requiere inscripción',
                requirementText: activeTerm
                    ? materiasInscritas.length > 0
                        ? `Período ${activeTerm.name} · ${materiasInscritas.length} materias inscritas`
                        : `Necesitas tener al menos 1 materia inscrita en el período ${activeTerm.name}`
                    : 'Se requiere un período académico activo con materias inscritas',
                scopeLabel: activeTerm ? `Período ${activeTerm.name}` : 'Sin período activo',
                metricLabel: `${materiasInscritas.length} materias en curso`,
                includes: [
                    'Tus datos personales, cédula y carrera universitaria.',
                    'Confirmación de que eres estudiante activo en el semestre actual.',
                    'Código de verificación en la parte inferior para validar su autenticidad.',
                ],
            },
            {
                endpoint: 'enrollment-record',
                tag: 'Inscripción del Semestre',
                title: 'Registro de Inscripción',
                shortDesc: 'Comprobante con las materias que inscribiste este semestre y sus créditos.',
                description:
                    'Comprobante oficial con el listado completo de las materias que tienes inscritas en el período actual, organizadas por semestre junto al total de créditos.',
                icon: ClipboardList,
                filename: `Registro_de_Inscripcion_${user?.code || 'UMC'}.pdf`,
                eligible: hasActiveEnrollment,
                statusLabel: hasActiveEnrollment ? 'Disponible para descargar' : 'Sin materias inscritas',
                requirementText: activeTerm
                    ? materiasInscritas.length > 0
                        ? `${materiasInscritas.length} materias inscritas · ${ucInscritas} UC`
                        : `Aún no tienes materias inscritas en el período ${activeTerm.name}`
                    : 'Se requiere un período académico activo con materias inscritas',
                scopeLabel: activeTerm ? `Período ${activeTerm.name}` : 'Sin período activo',
                metricLabel: `${ucInscritas} UC inscritas`,
                includes: [
                    'Lista ordenada con código, nombre, sección y créditos de cada materia.',
                    'Total de unidades de crédito inscritas en el semestre.',
                    'Código de verificación para confirmar su validez oficial.',
                ],
            },
            {
                endpoint: 'grade-transcript',
                tag: 'Récord Académico',
                title: 'Constancia de Calificaciones',
                shortDesc: 'Historial completo de tus materias cursadas y tu índice académico.',
                description:
                    'Historial oficial con todas las materias que ya finalizaste (aprobadas o reprobadas) junto con el cálculo actualizado de tu índice académico acumulado.',
                icon: Award,
                filename: `Constancia_de_Calificaciones_${user?.code || 'UMC'}.pdf`,
                eligible: closedRecordsCount > 0,
                statusLabel: closedRecordsCount > 0 ? 'Disponible para descargar' : 'Sin notas registradas',
                requirementText:
                    closedRecordsCount > 0
                        ? `${closedRecordsCount} materias finalizadas en tu historial`
                        : 'Necesitas tener al menos una materia finalizada en tu historial',
                scopeLabel: 'Historial Completo',
                metricLabel: `${closedRecordsCount} materias · Índice ${indiceAcademico ?? '--'}`,
                includes: [
                    'Detalle de todas tus materias finalizadas (no incluye las que estás cursando).',
                    'Cálculo actualizado de tu índice académico acumulado.',
                    'Documento oficial con código de verificación para terceros.',
                ],
            },
        ],
        [
            user?.code,
            activeTerm,
            materiasInscritas.length,
            ucInscritas,
            closedRecordsCount,
            indiceAcademico,
            hasActiveEnrollment,
        ]
    );

    const activeDoc =
        DOCUMENTS_CATALOG.find((d) => d.endpoint === selectedEndpoint) || DOCUMENTS_CATALOG[0];
    const ActiveIcon = activeDoc.icon;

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
                    text: `${doc.title} abierta en una nueva pestaña.`,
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
                    text: `Descarga iniciada: ${doc.title}.`,
                });
            }
        } catch (err) {
            const message = await extractBlobApiError(
                err,
                `No se pudo generar tu ${doc.title.toLowerCase()}.`
            );
            setFeedback({ type: 'error', text: message });
        } finally {
            setBusyKey(null);
        }
    };

    const isDownloadingActive = busyKey === `${activeDoc.endpoint}:download`;
    const isPreviewingActive = busyKey === `${activeDoc.endpoint}:preview`;
    const isAnyBusy = Boolean(busyKey);

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12 w-full">
            {/* 1. Cabecera con Resumen Estudiantil */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 relative overflow-hidden">
                <img
                    src={logoSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="w-44 h-44 object-contain absolute -right-6 -bottom-10 opacity-[0.07] pointer-events-none"
                />

                <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
                    <div className="space-y-2">
                        <div className="inline-flex items-center gap-2 glass-pill px-3.5 py-1 rounded-full text-[10px] uppercase tracking-[0.22em] theme-text-accent">
                            <FileCheck2 size={12} />
                            <span>Documentos • UMC</span>
                        </div>
                        <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary tracking-tight">
                            Documentos Oficiales
                        </h2>
                        <p className="theme-text-secondary font-normal text-xs sm:text-sm max-w-xl">
                            Elige el documento que necesitas para ver su resumen y descargarlo en formato PDF al instante.
                        </p>
                    </div>

                    <Link
                        to="/verificar"
                        className="apple-btn-glass px-5 py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2.5 shrink-0"
                    >
                        <ShieldCheck size={16} className="theme-text-accent" />
                        <span>Verificar Documento</span>
                        <ChevronRight size={14} className="theme-text-secondary" />
                    </Link>
                </div>

                {/* Banda compacta de contexto académico */}
                <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-5 border-t border-current/10">
                    <div className="glass-pill px-4 py-3 rounded-2xl flex items-center gap-3">
                        <Calendar size={16} className="theme-text-accent shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Período Actual
                            </p>
                            <p className="text-xs font-semibold theme-text-primary truncate">
                                {activeTerm ? activeTerm.name : 'Sin período activo'}
                            </p>
                        </div>
                    </div>

                    <div className="glass-pill px-4 py-3 rounded-2xl flex items-center gap-3">
                        <Layers size={16} className="theme-text-accent shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Materias Inscritas
                            </p>
                            <p className="text-xs font-semibold theme-text-primary truncate">
                                {materiasInscritas.length} materias · {ucInscritas} UC
                            </p>
                        </div>
                    </div>

                    <div className="glass-pill px-4 py-3 rounded-2xl flex items-center gap-3">
                        <GraduationCap size={16} className="theme-text-accent shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Historial Académico
                            </p>
                            <p className="text-xs font-semibold theme-text-primary truncate">
                                {closedRecordsCount} materias · Índice {indiceAcademico ?? '--'}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Banner de Feedback (Paleta Oficial) */}
            {feedback && (
                <div
                    className={`glass-panel rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3 border ${
                        feedback.type === 'success' ? 'doc-feedback-ok' : 'doc-feedback-error'
                    }`}
                >
                    <div className="flex items-center gap-3 text-xs">
                        {feedback.type === 'success' ? (
                            <CheckCircle2 size={18} className="theme-text-accent shrink-0" />
                        ) : (
                            <AlertCircle size={18} className="shrink-0" />
                        )}
                        <span className="font-medium">{feedback.text}</span>
                    </div>
                    <button
                        onClick={() => setFeedback(null)}
                        className="apple-btn-glass w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* 2. Espacio de Selección y Detalle */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Columna Izquierda: Lista de Documentos */}
                <div className="lg:col-span-5 space-y-3">
                    <div className="px-2 flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-[0.22em] theme-text-secondary font-semibold">
                            Constancias Disponibles ({DOCUMENTS_CATALOG.length})
                        </span>
                        <span className="text-[10px] uppercase tracking-widest theme-text-accent">
                            Formato PDF
                        </span>
                    </div>

                    <div className="space-y-3">
                        {DOCUMENTS_CATALOG.map((doc) => {
                            const Icon = doc.icon;
                            const isSelected = doc.endpoint === activeDoc.endpoint;

                            return (
                                <button
                                    key={doc.endpoint}
                                    type="button"
                                    onClick={() => setSelectedEndpoint(doc.endpoint)}
                                    className={`w-full text-left rounded-[1.75rem] p-5 border transition-all duration-300 cursor-pointer relative overflow-hidden group ${
                                        isSelected
                                            ? 'doc-item-active'
                                            : 'apple-card border-current/10 hover:border-current/25'
                                    }`}
                                >
                                    {isSelected && (
                                        <span className="doc-accent-bar absolute left-0 top-4 bottom-4 w-1 rounded-r-full" />
                                    )}

                                    <div className="flex items-start gap-4">
                                        <div
                                            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                                                isSelected
                                                    ? 'doc-icon-box-active'
                                                    : 'glass-pill theme-text-accent'
                                            }`}
                                        >
                                            <Icon size={21} />
                                        </div>

                                        <div className="flex-1 min-w-0 space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] theme-text-accent truncate">
                                                    {doc.tag}
                                                </span>
                                                <span
                                                    className={`text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full border font-semibold shrink-0 ${
                                                        doc.eligible
                                                            ? 'doc-badge-ready'
                                                            : 'doc-badge-pending'
                                                    }`}
                                                >
                                                    {doc.eligible ? 'Disponible' : 'Pendiente'}
                                                </span>
                                            </div>

                                            <h3 className="text-base font-semibold theme-text-primary leading-snug">
                                                {doc.title}
                                            </h3>

                                            <p className="text-xs theme-text-secondary font-normal leading-relaxed line-clamp-2">
                                                {doc.shortDesc}
                                            </p>
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Columna Derecha: Vista Previa del Documento Seleccionado */}
                <div className="lg:col-span-7 glass-panel rounded-[2.25rem] overflow-hidden border border-current/15">
                    {/* Encabezado del Documento */}
                    <div className="doc-sheet-header p-6 md:p-8 border-b border-current/10 relative overflow-hidden">
                        <div className="flex items-start justify-between gap-4 relative z-10">
                            <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="doc-form-pill px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.16em]">
                                        Documento Oficial
                                    </span>
                                    <span className="glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-widest theme-text-secondary">
                                        {activeDoc.tag}
                                    </span>
                                </div>
                                <h3 className="text-2xl md:text-3xl font-semibold theme-text-primary tracking-tight">
                                    {activeDoc.title}
                                </h3>
                            </div>

                            <div className="w-14 h-14 rounded-2xl glass-pill p-2.5 flex items-center justify-center shrink-0">
                                <img
                                    src={logoSrc}
                                    alt="Sello Nautilus UMC"
                                    draggable={false}
                                    className="w-full h-full object-contain pointer-events-none"
                                />
                            </div>
                        </div>

                        <p className="text-xs sm:text-sm theme-text-secondary font-normal leading-relaxed mt-4 relative z-10">
                            {activeDoc.description}
                        </p>
                    </div>

                    {/* Cuerpo de la Vista Previa */}
                    <div className="p-6 md:p-8 space-y-6">
                        {/* Datos principales que aparecerán en el PDF */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="apple-card p-4 rounded-2xl space-y-1">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                                    <UserIcon size={12} className="theme-text-accent" />
                                    Estudiante
                                </p>
                                <p className="text-sm font-semibold theme-text-primary truncate">
                                    {user?.name}
                                </p>
                                <p className="text-[11px] theme-text-accent font-semibold tracking-wider uppercase">
                                    {user?.code}
                                </p>
                            </div>

                            <div className="apple-card p-4 rounded-2xl space-y-1">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                                    <ActiveIcon size={12} className="theme-text-accent" />
                                    Resumen
                                </p>
                                <p className="text-sm font-semibold theme-text-primary truncate">
                                    {activeDoc.scopeLabel}
                                </p>
                                <p className="text-[11px] theme-text-secondary font-normal truncate">
                                    {activeDoc.metricLabel}
                                </p>
                            </div>
                        </div>

                        {/* Qué incluye el PDF */}
                        <div className="space-y-3">
                            <p className="text-[10px] uppercase tracking-[0.2em] theme-text-secondary font-semibold">
                                Qué incluye este documento
                            </p>
                            <div className="space-y-2">
                                {activeDoc.includes.map((point, idx) => (
                                    <div
                                        key={idx}
                                        className="glass-pill px-4 py-3 rounded-xl flex items-center gap-3 text-xs theme-text-primary"
                                    >
                                        <span className="doc-bullet w-1.5 h-1.5 rounded-full shrink-0" />
                                        <span className="font-normal leading-relaxed">{point}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Estado de Disponibilidad */}
                        <div
                            className={`rounded-2xl px-4 py-3.5 border flex items-start gap-3 text-xs ${
                                activeDoc.eligible ? 'doc-badge-ready' : 'doc-badge-pending'
                            }`}
                        >
                            {activeDoc.eligible ? (
                                <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
                            ) : (
                                <AlertCircle size={17} className="shrink-0 mt-0.5" />
                            )}
                            <div>
                                <p className="font-semibold uppercase tracking-wider text-[11px]">
                                    {activeDoc.statusLabel}
                                </p>
                                <p className="opacity-90 font-normal mt-0.5">
                                    {activeDoc.requirementText}
                                </p>
                            </div>
                        </div>

                        {/* Botones de Acción */}
                        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-current/10">
                            <button
                                type="button"
                                disabled={isAnyBusy}
                                onClick={() => handleFetchDocument(activeDoc, 'download')}
                                className="apple-btn-primary flex-1 py-4 px-6 rounded-2xl text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isDownloadingActive ? (
                                    <Loader2 size={16} className="animate-spin" />
                                ) : (
                                    <Download size={16} />
                                )}
                                <span>
                                    {isDownloadingActive ? 'Generando PDF...' : 'Descargar PDF'}
                                </span>
                            </button>

                            <button
                                type="button"
                                disabled={isAnyBusy}
                                onClick={() => handleFetchDocument(activeDoc, 'preview')}
                                className="apple-btn-glass sm:w-48 py-4 px-5 rounded-2xl text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isPreviewingActive ? (
                                    <Loader2 size={15} className="animate-spin" />
                                ) : (
                                    <ExternalLink size={15} className="theme-text-accent" />
                                )}
                                <span>{isPreviewingActive ? 'Abriendo...' : 'Vista Previa'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3. Pie de Verificación */}
            <div className="glass-panel rounded-[2rem] p-5 md:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl apple-card flex items-center justify-center theme-text-accent shrink-0">
                        <ShieldCheck size={20} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-xs font-semibold uppercase tracking-wider theme-text-primary">
                            Documentos Verificables
                        </h4>
                        <p className="text-xs theme-text-secondary font-normal leading-relaxed">
                            Cada documento descargado incluye un código único en la parte inferior. Cualquier persona o institución puede confirmar que es original ingresándolo en{' '}
                            <span className="theme-text-accent font-semibold">/verificar</span>.
                        </p>
                    </div>
                </div>

                <Link
                    to="/verificar"
                    className="apple-btn-glass px-4 py-2.5 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-2 shrink-0"
                >
                    <FileText size={14} className="theme-text-accent" />
                    <span>Verificar un Código</span>
                </Link>
            </div>

            {/* Estilos estrictos bajo la Paleta Oficial Nautilus (Modo Oscuro y Modo Claro) */}
            <style>{`
                .doc-item-active {
                    background: rgba(59, 80, 125, 0.34);
                    border-color: rgba(231, 226, 206, 0.45);
                    box-shadow: 0 14px 30px -12px rgba(8, 16, 38, 0.48);
                }
                [data-theme="light"] .doc-item-active {
                    background: rgba(231, 226, 206, 0.58);
                    border-color: rgba(17, 34, 80, 0.35);
                    box-shadow: 0 12px 26px -12px rgba(17, 34, 80, 0.16);
                }

                .doc-accent-bar {
                    background: #E7E2CE;
                }
                [data-theme="light"] .doc-accent-bar {
                    background: #112250;
                }

                .doc-icon-box-active {
                    background: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .doc-icon-box-active {
                    background: #112250;
                    color: #F5F4F0;
                }

                .doc-sheet-header {
                    background: linear-gradient(135deg, rgba(17, 34, 80, 0.65) 0%, rgba(59, 80, 125, 0.35) 100%);
                }
                [data-theme="light"] .doc-sheet-header {
                    background: linear-gradient(135deg, rgba(231, 226, 206, 0.68) 0%, rgba(245, 244, 240, 0.85) 100%);
                }

                .doc-form-pill {
                    background: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .doc-form-pill {
                    background: #112250;
                    color: #F5F4F0;
                }

                .doc-badge-ready {
                    background: rgba(231, 226, 206, 0.14);
                    border-color: rgba(231, 226, 206, 0.38);
                    color: #E7E2CE;
                }
                [data-theme="light"] .doc-badge-ready {
                    background: rgba(17, 34, 80, 0.09);
                    border-color: rgba(17, 34, 80, 0.28);
                    color: #112250;
                }

                .doc-badge-pending {
                    background: rgba(190, 183, 167, 0.09);
                    border-color: rgba(190, 183, 167, 0.28);
                    color: #BEB7A7;
                }
                [data-theme="light"] .doc-badge-pending {
                    background: rgba(59, 80, 125, 0.09);
                    border-color: rgba(59, 80, 125, 0.28);
                    color: #3B507D;
                }

                .doc-bullet {
                    background: #E7E2CE;
                }
                [data-theme="light"] .doc-bullet {
                    background: #3B507D;
                }

                .doc-feedback-ok {
                    background: rgba(59, 80, 125, 0.38);
                    border-color: rgba(231, 226, 206, 0.45);
                    color: #F5F4F0;
                }
                [data-theme="light"] .doc-feedback-ok {
                    background: rgba(231, 226, 206, 0.72);
                    border-color: rgba(17, 34, 80, 0.32);
                    color: #112250;
                }

                .doc-feedback-error {
                    background: rgba(190, 183, 167, 0.16);
                    border-color: rgba(231, 226, 206, 0.5);
                    color: #F5F4F0;
                }
                [data-theme="light"] .doc-feedback-error {
                    background: rgba(17, 34, 80, 0.1);
                    border-color: rgba(17, 34, 80, 0.35);
                    color: #112250;
                }
            `}</style>
        </div>
    );
};

export default Documents;