import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    ChevronRight,
    GraduationCap,
    CheckCircle2,
    User,
    BookOpen,
    ShieldCheck,
    Phone,
    Calendar,
    Mail,
    KeyRound,
    AlertCircle,
    Loader2,
    Sun,
    Moon,
    ArrowLeft,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const FloatingInput = ({
                           label,
                           name,
                           type = 'text',
                           icon: Icon,
                           value,
                           onChange,
                           required = false,
                       }) => (
    <div className="relative mb-5">
        <div className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary transition-colors z-10 pointer-events-none">
            {Icon && <Icon size={18} />}
        </div>
        <input
            type={type}
            name={name}
            value={value}
            onChange={onChange}
            placeholder=" "
            required={required}
            className="nautilus-input peer w-full pl-12 pr-4 py-4 rounded-2xl outline-none font-semibold text-sm placeholder-transparent"
        />
        <label className="nautilus-label absolute left-11 top-4 theme-text-secondary font-semibold transition-all pointer-events-none px-2 rounded-md peer-focus:-top-2.5 peer-focus:left-3 peer-focus:text-[10px] peer-focus:theme-text-accent peer-[:not(:placeholder-shown)]:-top-2.5 peer-[:not(:placeholder-shown)]:left-3 peer-[:not(:placeholder-shown)]:text-[10px] peer-[:not(:placeholder-shown)]:theme-text-accent uppercase tracking-widest">
            {label}
        </label>
    </div>
);

const splitFullNameSuggestion = (fullName = '') => {
    const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { firstName: '', lastName: '' };
    if (parts.length === 1) return { firstName: parts[0], lastName: '' };
    if (parts.length === 2) return { firstName: parts[0], lastName: parts[1] };
    const splitAt = Math.ceil(parts.length / 2);
    return {
        firstName: parts.slice(0, splitAt).join(' '),
        lastName: parts.slice(splitAt).join(' '),
    };
};

const Onboarding = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { setSession } = useAuth();
    const { theme, toggleTheme } = useTheme();

    const logoSrc = theme === 'light' ? '/logoazul.webp' : '/logoivory.webp';

    const credentials = location.state?.credentials;
    const voucherInfo = location.state?.voucherInfo;

    const [step, setStep] = useState(1); // 1: Verificar Comprobante | 2: Ficha Estudiantil
    const [isFinalizing, setIsFinalizing] = useState(false);
    const [error, setError] = useState('');

    // Si no viene con credenciales + voucher validado desde /auth, redirigir
    useEffect(() => {
        if (!credentials || !voucherInfo) {
            navigate('/auth', { replace: true });
        }
    }, [credentials, voucherInfo, navigate]);

    const nameSuggestion = splitFullNameSuggestion(voucherInfo?.studentName);

    const [onboardingData, setOnboardingData] = useState({
        firstName: nameSuggestion.firstName,
        lastName: nameSuggestion.lastName,
        birthDate: '',
        phoneNumber: '',
    });

    const handleInputChange = (e) => {
        setOnboardingData({ ...onboardingData, [e.target.name]: e.target.value });
        setError('');
    };

    const handleFinalize = async (e) => {
        e.preventDefault();
        if (!credentials) return;

        const firstName = onboardingData.firstName.trim();
        const lastName = onboardingData.lastName.trim();
        const phoneNumber = onboardingData.phoneNumber.trim();

        if (!firstName || !lastName || !onboardingData.birthDate || !phoneNumber) {
            setError('Completa todos los campos personales obligatorios.');
            return;
        }

        setIsFinalizing(true);
        setError('');
        try {
            const payload = {
                studentCode: credentials.studentCode,
                verificationCode: credentials.verificationCode,
                firstName,
                lastName,
                email: credentials.email,
                birthDate: onboardingData.birthDate,
                phoneNumber,
                password: credentials.password,
            };

            const { data } = await nautilusApi.post('/auth/register', payload);
            await setSession(data.accessToken);
            navigate('/app');
        } catch (err) {
            setError(
                extractApiError(
                    err,
                    'No se pudo completar el registro. Verifica que tu código estudiantil y correo coincidan con el voucher.'
                )
            );
        } finally {
            setIsFinalizing(false);
        }
    };

    if (!credentials || !voucherInfo) return null;

    const subjectsCount = Number(voucherInfo.approvedSubjectsCount ?? 0);

    return (
        <div className="min-h-screen w-full bg-atmosphere flex flex-col justify-between p-6 md:p-10 relative overflow-hidden select-none">
            {/* Barra Superior */}
            <header className="relative z-30 w-full max-w-5xl mx-auto flex items-center justify-between">
                <button
                    onClick={() => navigate('/auth')}
                    className="apple-btn-glass px-4 py-2.5 rounded-full flex items-center gap-2 text-xs tracking-wider uppercase cursor-pointer"
                >
                    <ArrowLeft size={16} />
                    <span>Volver</span>
                </button>

                <div className="flex items-center gap-3">
                    <span className="glass-pill px-4 py-2 rounded-full text-[11px] tracking-[0.18em] uppercase theme-text-secondary">
                        Paso {step} de 2
                    </span>

                    <button
                        onClick={toggleTheme}
                        className="apple-btn-glass px-4 py-2.5 rounded-full flex items-center gap-2.5 text-xs tracking-wider cursor-pointer"
                        aria-label="Cambiar tema"
                    >
                        {theme === 'dark' ? (
                            <>
                                <Sun size={15} className="text-[#E7E2CE]" />
                                <span className="hidden sm:inline">Modo Claro</span>
                            </>
                        ) : (
                            <>
                                <Moon size={15} className="text-[#112250]" />
                                <span className="hidden sm:inline">Modo Oscuro</span>
                            </>
                        )}
                    </button>
                </div>
            </header>

            {/* Contenedor Principal Glassmorphic */}
            <main className="relative z-10 my-auto w-full max-w-[1000px] mx-auto py-4">
                <div className="w-full min-h-[600px] glass-panel rounded-[2.5rem] overflow-hidden flex flex-col md:flex-row relative">
                    {/* Panel Lateral Izquierdo */}
                    <div className="md:w-1/3 nautilus-side-panel p-10 flex flex-col justify-between relative overflow-hidden shrink-0">
                        <div className="space-y-4 relative z-10">
                            <div className="onb-status-pill px-3.5 py-1.5 rounded-full w-fit flex items-center gap-2">
                                <span className="onb-status-dot w-1.5 h-1.5 rounded-full" />
                                <span className="text-[10px] tracking-[0.2em] uppercase font-semibold">
                                    Voucher Verificado
                                </span>
                            </div>

                            <h2 className="text-3xl font-semibold leading-tight theme-text-primary pt-2">
                                Activa tu Expediente
                            </h2>

                            <p className="theme-text-secondary text-sm font-normal leading-relaxed">
                                {step === 1
                                    ? 'Confirma los datos académicos cargados por Control de Estudios en tu comprobante.'
                                    : 'Completa tu ficha personal para crear tu cuenta y cargar automáticamente tu historial.'}
                            </p>
                        </div>

                        {/* Indicador de Pasos */}
                        <div className="space-y-4 my-8 relative z-10">
                            {[
                                { label: 'COMPROBANTE UMC', icon: ShieldCheck },
                                { label: 'FICHA PERSONAL', icon: User },
                            ].map((item, i) => {
                                const currentStep = i + 1;
                                const isActive = step === currentStep;
                                const isCompleted = step > currentStep;

                                return (
                                    <div
                                        key={item.label}
                                        className={`flex items-center gap-3.5 text-xs tracking-wider transition-all ${
                                            step >= currentStep
                                                ? 'theme-text-primary opacity-100'
                                                : 'theme-text-secondary opacity-40'
                                        }`}
                                    >
                                        <div
                                            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                                                isCompleted
                                                    ? 'apple-btn-primary'
                                                    : isActive
                                                        ? 'apple-card theme-text-accent'
                                                        : 'glass-pill'
                                            }`}
                                        >
                                            {isCompleted ? (
                                                <CheckCircle2 size={16} />
                                            ) : (
                                                <item.icon size={16} />
                                            )}
                                        </div>
                                        <span className="text-[11px] tracking-[0.14em]">
                                            {item.label}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <p className="text-[10px] theme-text-secondary opacity-60 uppercase tracking-[0.2em] relative z-10 truncate">
                            ID: {credentials.studentCode}
                        </p>

                        <img
                            src={logoSrc}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="w-60 h-60 object-contain absolute -bottom-16 -right-16 opacity-10 rotate-12 pointer-events-none"
                        />
                    </div>

                    {/* Panel Derecho de Contenido */}
                    <div className="flex-1 p-8 md:p-12 flex flex-col overflow-y-auto custom-scrollbar">
                        {/* PASO 1: CONFIRMACIÓN DEL VOUCHER */}
                        {step === 1 && (
                            <div className="my-auto max-w-lg mx-auto w-full space-y-6">
                                <div>
                                    <p className="text-[11px] uppercase tracking-[0.22em] theme-text-secondary mb-1">
                                        Paso 1 • Datos Validados por Control de Estudios
                                    </p>
                                    <h3 className="text-3xl font-semibold theme-text-primary tracking-tight">
                                        Verifica tu Comprobante
                                    </h3>
                                </div>

                                {/* Tarjeta Resumen del Voucher (estática para evitar desenfoque en hover) */}
                                <div className="onb-voucher-card rounded-2xl p-5 space-y-4">
                                    <div className="flex items-center gap-3">
                                        <div className="onb-voucher-icon w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
                                            <ShieldCheck size={22} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-[10px] uppercase tracking-widest theme-text-accent font-semibold">
                                                Código Disponible y Auténtico
                                            </p>
                                            <p className="text-base font-semibold theme-text-primary truncate">
                                                {voucherInfo.studentName}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-current/10">
                                        <div className="glass-pill p-3.5 rounded-xl">
                                            <p className="text-[10px] uppercase theme-text-secondary flex items-center gap-1.5">
                                                <GraduationCap size={12} className="theme-text-accent" />
                                                Carrera
                                            </p>
                                            <p className="font-semibold theme-text-primary mt-1">
                                                {voucherInfo.career?.name}
                                            </p>
                                            <p className="text-[11px] theme-text-accent uppercase">
                                                {voucherInfo.career?.code}
                                            </p>
                                        </div>

                                        <div className="glass-pill p-3.5 rounded-xl">
                                            <p className="text-[10px] uppercase theme-text-secondary flex items-center gap-1.5">
                                                <BookOpen size={12} className="theme-text-accent" />
                                                Mención y Récord
                                            </p>
                                            <p className="font-semibold theme-text-primary mt-1">
                                                {voucherInfo.mention?.name || 'Sin mención / Tronco común'}
                                            </p>
                                            <p className="text-[11px] theme-text-accent font-medium">
                                                {subjectsCount > 0
                                                    ? `${subjectsCount} ${
                                                        subjectsCount === 1
                                                            ? 'materia histórica cargada'
                                                            : 'materias históricas cargadas'
                                                    }`
                                                    : 'Estudiante de Nuevo Ingreso'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="glass-pill px-4 py-3 rounded-xl space-y-1.5 text-[11px]">
                                        <p className="flex items-center justify-between gap-2">
                                            <span className="theme-text-secondary flex items-center gap-1.5">
                                                <KeyRound size={12} className="theme-text-accent" />
                                                Voucher:
                                            </span>
                                            <span className="font-mono theme-text-primary truncate">
                                                {credentials.verificationCode}
                                            </span>
                                        </p>
                                        <p className="flex items-center justify-between gap-2">
                                            <span className="theme-text-secondary flex items-center gap-1.5">
                                                <Mail size={12} className="theme-text-accent" />
                                                Correo:
                                            </span>
                                            <span className="theme-text-primary truncate">
                                                {credentials.email}
                                            </span>
                                        </p>
                                    </div>
                                </div>

                                <p className="text-xs theme-text-secondary font-normal leading-relaxed">
                                    Al finalizar el siguiente paso, tu carrera, mención y récord de calificaciones del comprobante se vincularán automáticamente a tu perfil y el código quedará marcado como utilizado.
                                </p>

                                <div className="flex gap-3 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => navigate('/auth')}
                                        className="apple-btn-glass px-6 py-4 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
                                    >
                                        Corregir Datos
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setStep(2)}
                                        className="apple-btn-primary flex-1 py-4 rounded-2xl text-sm font-semibold uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer"
                                    >
                                        <span>Confirmar y Continuar</span>
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* PASO 2: FICHA ESTUDIANTIL Y REGISTRO FINAL */}
                        {step === 2 && (
                            <form
                                onSubmit={handleFinalize}
                                className="my-auto max-w-md mx-auto w-full space-y-2"
                            >
                                <div className="mb-5">
                                    <p className="text-[11px] uppercase tracking-[0.22em] theme-text-secondary mb-1">
                                        Paso 2 • Ficha Estudiantil
                                    </p>
                                    <h3 className="text-3xl font-semibold theme-text-primary tracking-tight">
                                        Información Personal
                                    </h3>
                                    <p className="text-xs theme-text-secondary font-normal mt-1">
                                        Titular del voucher:{' '}
                                        <strong className="theme-text-primary">
                                            {voucherInfo.studentName}
                                        </strong>
                                    </p>
                                </div>

                                <FloatingInput
                                    label="Nombres"
                                    name="firstName"
                                    icon={User}
                                    value={onboardingData.firstName}
                                    onChange={handleInputChange}
                                    required
                                />
                                <FloatingInput
                                    label="Apellidos"
                                    name="lastName"
                                    icon={User}
                                    value={onboardingData.lastName}
                                    onChange={handleInputChange}
                                    required
                                />
                                <FloatingInput
                                    label="Fecha de Nacimiento"
                                    name="birthDate"
                                    type="date"
                                    icon={Calendar}
                                    value={onboardingData.birthDate}
                                    onChange={handleInputChange}
                                    required
                                />
                                <FloatingInput
                                    label="Teléfono Móvil"
                                    name="phoneNumber"
                                    type="tel"
                                    icon={Phone}
                                    value={onboardingData.phoneNumber}
                                    onChange={handleInputChange}
                                    required
                                />

                                {error && (
                                    <div className="onb-error-box p-3.5 rounded-xl text-xs flex items-start gap-2.5">
                                        <AlertCircle size={16} className="theme-text-accent shrink-0 mt-0.5" />
                                        <span>{error}</span>
                                    </div>
                                )}

                                <div className="pt-3 flex gap-3">
                                    <button
                                        type="button"
                                        disabled={isFinalizing}
                                        onClick={() => setStep(1)}
                                        className="apple-btn-glass px-6 py-4 rounded-2xl text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
                                    >
                                        Regresar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={
                                            isFinalizing ||
                                            !onboardingData.firstName.trim() ||
                                            !onboardingData.lastName.trim() ||
                                            !onboardingData.birthDate ||
                                            !onboardingData.phoneNumber.trim()
                                        }
                                        className="apple-btn-primary flex-1 py-4 rounded-2xl text-sm font-semibold uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                                    >
                                        {isFinalizing ? (
                                            <>
                                                <Loader2 className="animate-spin" size={18} />
                                                <span>Activando cuenta...</span>
                                            </>
                                        ) : (
                                            <>
                                                <span>Completar Registro</span>
                                                <CheckCircle2 size={17} />
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </main>

            {/* Footer Institucional */}
            <footer className="relative z-10 text-center">
                <p className="text-[10px] theme-text-secondary opacity-70 font-semibold tracking-[0.2em] uppercase">
                    © 2026 Universidad Nacional Experimental Marítima del Caribe
                </p>
            </footer>

            {/* Estilos adaptables al Modo Claro / Oscuro */}
            <style>{`
                .nautilus-side-panel {
                    background: rgba(17, 34, 80, 0.55);
                    border-right: 1px solid var(--glass-border);
                }
                [data-theme="light"] .nautilus-side-panel {
                    background: rgba(231, 226, 206, 0.55);
                }
                .onb-status-pill {
                    background: rgba(59, 80, 125, 0.34);
                    border: 1px solid rgba(231, 226, 206, 0.38);
                    color: #E7E2CE;
                }
                [data-theme="light"] .onb-status-pill {
                    background: rgba(17, 34, 80, 0.09);
                    border: 1px solid rgba(17, 34, 80, 0.26);
                    color: #112250;
                }
                .onb-status-dot {
                    background: #E7E2CE;
                }
                [data-theme="light"] .onb-status-dot {
                    background: #112250;
                }
                .onb-voucher-card {
                    background: rgba(59, 80, 125, 0.22);
                    border: 1px solid rgba(231, 226, 206, 0.32);
                    box-shadow:
                        0 12px 28px -12px var(--glass-shadow),
                        inset 0 1px 0 0 var(--glass-highlight);
                }
                [data-theme="light"] .onb-voucher-card {
                    background: rgba(231, 226, 206, 0.42);
                    border: 1px solid rgba(17, 34, 80, 0.22);
                    box-shadow:
                        0 10px 24px -12px rgba(17, 34, 80, 0.14),
                        inset 0 1px 0 0 rgba(255, 255, 255, 0.75);
                }
                .onb-voucher-icon {
                    background: #E7E2CE;
                    color: #112250;
                }
                [data-theme="light"] .onb-voucher-icon {
                    background: #112250;
                    color: #F5F4F0;
                }
                .onb-error-box {
                    background: rgba(190, 183, 167, 0.16);
                    border: 1px solid rgba(231, 226, 206, 0.45);
                    color: #F5F4F0;
                }
                [data-theme="light"] .onb-error-box {
                    background: rgba(17, 34, 80, 0.09);
                    border: 1px solid rgba(17, 34, 80, 0.32);
                    color: #112250;
                }
                .nautilus-input {
                    background: var(--glass-card-bg);
                    border: 1px solid var(--glass-border);
                    color: var(--text-primary);
                    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                }
                .nautilus-input:focus {
                    background: var(--glass-panel-bg);
                    border-color: var(--glass-border-hover);
                    box-shadow: 0 0 0 4px rgba(190, 183, 167, 0.15);
                }
                .nautilus-label {
                    background: transparent;
                }
                .peer:focus ~ .nautilus-label,
                .peer:not(:placeholder-shown) ~ .nautilus-label {
                    background: var(--bg-primary);
                }
            `}</style>
        </div>
    );
};

export default Onboarding;
