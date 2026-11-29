import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
    Anchor,
    ShieldCheck,
    ShieldAlert,
    Search,
    CheckCircle2,
    FileText,
    User as UserIcon,
    GraduationCap,
    Calendar,
    Clock,
    ArrowLeft,
    Copy,
    Check,
    Loader2,
    Sun,
    Moon,
} from 'lucide-react';
import nautilusApi from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const DOCUMENT_TYPE_LABELS = {
    STUDY_CERTIFICATE: {
        title: 'Constancia de Estudios',
        formCode: 'UPE-010',
    },
    ENROLLMENT_RECORD: {
        title: 'Registro de Inscripción',
        formCode: 'UPE-002',
    },
    GRADE_TRANSCRIPT: {
        title: 'Constancia de Calificaciones',
        formCode: 'UPE-011',
    },
};

const formatDateTime = (isoString) => {
    if (!isoString) return 'No disponible';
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

const VerifyDocument = () => {
    const { code: urlCode } = useParams();
    const navigate = useNavigate();
    const { isAuthenticated, user } = useAuth();
    const { theme, toggleTheme } = useTheme();

    const [inputCode, setInputCode] = useState(urlCode || '');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [errorState, setErrorState] = useState(null); // { notFound: boolean, message: string }
    const [copied, setCopied] = useState(false);

    const verifyCode = useCallback(async (rawCode) => {
        const cleaned = String(rawCode || '').trim();
        if (!cleaned) return;

        setLoading(true);
        setResult(null);
        setErrorState(null);

        try {
            const { data } = await nautilusApi.get(
                `/documents/verify/${encodeURIComponent(cleaned)}`
            );
            setResult(data);
        } catch (err) {
            const status = err?.response?.status;
            const backendMsg = err?.response?.data?.message;
            const text = Array.isArray(backendMsg)
                ? backendMsg.join(' · ')
                : typeof backendMsg === 'string'
                    ? backendMsg
                    : status === 404
                        ? 'El código ingresado no corresponde a ningún documento oficial emitido por Nautilus UMC.'
                        : 'No se pudo completar la verificación en este momento.';

            setErrorState({
                notFound: status === 404,
                message: text,
            });
        } finally {
            setLoading(false);
        }
    }, []);

    // Auto-verificar si la URL ya trae /verificar/:code
    useEffect(() => {
        if (urlCode) {
            setInputCode(urlCode);
            verifyCode(urlCode);
        } else {
            setResult(null);
            setErrorState(null);
        }
    }, [urlCode, verifyCode]);

    const handleSubmit = (e) => {
        e.preventDefault();
        const cleaned = inputCode.trim();
        if (!cleaned) return;

        if (cleaned !== urlCode) {
            navigate(`/verificar/${encodeURIComponent(cleaned)}`);
        } else {
            verifyCode(cleaned);
        }
    };

    const handleCopyLink = async () => {
        if (!result?.verificationCode) return;
        const shareUrl = `${window.location.origin}/verificar/${result.verificationCode}`;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            // Fallback silencioso si el navegador bloquea clipboard
        }
    };

    const backPath = isAuthenticated
        ? String(user?.role).toUpperCase() === 'ADMIN'
            ? '/app/admin-panel'
            : '/app/documentos'
        : '/';

    const docMeta =
        DOCUMENT_TYPE_LABELS[String(result?.type || '').toUpperCase()] || {
            title: result?.type || 'Documento Oficial',
            formCode: 'UMC',
        };

    return (
        <div className="min-h-screen w-full bg-atmosphere flex flex-col items-center justify-center p-4 md:p-8 relative">
            {/* Barra superior ligera */}
            <div className="w-full max-w-2xl flex items-center justify-between mb-6">
                <Link
                    to={backPath}
                    className="apple-btn-glass px-4 py-2.5 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2"
                >
                    <ArrowLeft size={15} />
                    <span>{isAuthenticated ? 'Volver a Nautilus' : 'Inicio'}</span>
                </Link>

                <button
                    type="button"
                    onClick={toggleTheme}
                    className="apple-btn-glass px-3.5 py-2.5 rounded-xl flex items-center gap-2 text-xs cursor-pointer"
                    aria-label="Cambiar tema"
                >
                    {theme === 'dark' ? (
                        <Sun size={16} className="text-[#E7E2CE]" />
                    ) : (
                        <Moon size={16} className="text-[#112250]" />
                    )}
                </button>
            </div>

            {/* Panel Principal de Verificación */}
            <div className="glass-panel rounded-[2.5rem] w-full max-w-2xl p-6 md:p-10 space-y-6">
                {/* Identidad */}
                <div className="text-center space-y-3">
                    <div className="w-14 h-14 apple-card rounded-2xl flex items-center justify-center mx-auto">
                        <Anchor size={26} className="theme-text-accent" />
                    </div>
                    <div>
                        <span className="text-[10px] uppercase tracking-[0.25em] theme-text-accent block">
                            Universidad Marítima del Caribe • Nautilus
                        </span>
                        <h1 className="text-2xl md:text-3xl font-semibold theme-text-primary tracking-tight mt-1">
                            Verificación de Documentos
                        </h1>
                        <p className="text-xs sm:text-sm theme-text-secondary font-normal mt-1 max-w-md mx-auto">
                            Introduce el código UUID impreso en el pie de página de cualquier constancia para validar su autenticidad oficial.
                        </p>
                    </div>
                </div>

                {/* Buscador de Código */}
                <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1 relative">
                        <Search
                            size={16}
                            className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                        />
                        <input
                            type="text"
                            required
                            placeholder="Ej: 9c8b7a6d-5e4f-4321-a123-456789abcdef"
                            className="nautilus-input w-full pl-11 pr-4 py-3.5 rounded-2xl text-xs outline-none font-mono"
                            value={inputCode}
                            onChange={(e) => setInputCode(e.target.value)}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={loading || !inputCode.trim()}
                        className="apple-btn-primary px-6 py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                        {loading ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <ShieldCheck size={16} />
                        )}
                        <span>{loading ? 'Validando...' : 'Verificar'}</span>
                    </button>
                </form>

                {/* Estado: Cargando */}
                {loading && (
                    <div className="apple-card rounded-2xl p-8 flex flex-col items-center justify-center gap-3">
                        <Loader2 size={24} className="animate-spin theme-text-accent" />
                        <p className="text-xs uppercase tracking-widest theme-text-secondary">
                            Consultando registro oficial...
                        </p>
                    </div>
                )}

                {/* Estado: Documento Válido (200 OK) */}
                {!loading && result?.valid && (
                    <div className="space-y-5 animate-in fade-in">
                        <div className="apple-card border border-emerald-400/45 bg-emerald-500/10 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5">
                                <div className="w-11 h-11 rounded-xl bg-emerald-400/20 text-emerald-400 flex items-center justify-center shrink-0">
                                    <CheckCircle2 size={24} />
                                </div>
                                <div>
                                    <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-400 font-semibold block">
                                        Documento Auténtico y Verificado
                                    </span>
                                    <h2 className="text-lg font-semibold theme-text-primary leading-tight">
                                        {docMeta.title}{' '}
                                        <span className="text-xs theme-text-accent">
                                            ({docMeta.formCode})
                                        </span>
                                    </h2>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={handleCopyLink}
                                className="apple-btn-glass px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                                {copied ? (
                                    <>
                                        <Check size={14} className="text-emerald-400" />
                                        <span>Copiado</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={14} className="theme-text-accent" />
                                        <span>Copiar enlace</span>
                                    </>
                                )}
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                            <div className="apple-card p-4 rounded-2xl space-y-1">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                                    <UserIcon size={12} className="theme-text-accent" />
                                    Estudiante Titular
                                </p>
                                <p className="font-semibold theme-text-primary text-sm">
                                    {result.student?.fullName}
                                </p>
                                <p className="theme-text-secondary">
                                    C.I.: {result.student?.nationalId}
                                </p>
                            </div>

                            <div className="apple-card p-4 rounded-2xl space-y-1">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                                    <GraduationCap size={12} className="theme-text-accent" />
                                    Carrera
                                </p>
                                <p className="font-semibold theme-text-primary text-sm">
                                    {result.student?.career?.name || 'No especificada'}
                                </p>
                                {result.student?.career?.code && (
                                    <p className="theme-text-accent font-semibold uppercase text-[11px]">
                                        {result.student.career.code}
                                    </p>
                                )}
                            </div>

                            <div className="apple-card p-4 rounded-2xl space-y-1">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                                    <Calendar size={12} className="theme-text-accent" />
                                    Período Académico
                                </p>
                                <p className="font-semibold theme-text-primary text-sm">
                                    {result.academicTerm || 'Historial Acumulado'}
                                </p>
                            </div>

                            <div className="apple-card p-4 rounded-2xl space-y-1">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                                    <Clock size={12} className="theme-text-accent" />
                                    Fecha de Emisión
                                </p>
                                <p className="font-semibold theme-text-primary text-sm">
                                    {formatDateTime(result.generatedAt)}
                                </p>
                            </div>
                        </div>

                        <div className="glass-pill px-4 py-3 rounded-2xl flex items-center justify-between gap-2 text-[11px]">
                            <span className="theme-text-secondary uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                                <FileText size={13} className="theme-text-accent" />
                                Código UUID:
                            </span>
                            <span className="font-mono theme-text-primary truncate">
                                {result.verificationCode}
                            </span>
                        </div>
                    </div>
                )}

                {/* Estado: Código Inválido o Error (404) */}
                {!loading && errorState && (
                    <div className="apple-card border border-rose-400/45 bg-rose-500/10 rounded-2xl p-6 text-center space-y-2.5 animate-in fade-in">
                        <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-300 flex items-center justify-center mx-auto">
                            <ShieldAlert size={24} />
                        </div>
                        <h3 className="text-base font-semibold text-rose-300 uppercase tracking-wider">
                            {errorState.notFound
                                ? 'Documento No Encontrado'
                                : 'Error de Verificación'}
                        </h3>
                        <p className="text-xs theme-text-primary max-w-md mx-auto leading-relaxed">
                            {errorState.message}
                        </p>
                    </div>
                )}
            </div>

            <style>{`
                .nautilus-input {
                    background: var(--glass-card-bg);
                    border: 1px solid var(--glass-border);
                    color: var(--text-primary);
                    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                }
                .nautilus-input:focus {
                    background: var(--glass-panel-bg);
                    border-color: var(--glass-border-hover);
                }
            `}</style>
        </div>
    );
};

export default VerifyDocument;