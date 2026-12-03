import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    User,
    Lock,
    Mail,
    KeyRound,
    ChevronRight,
    ArrowLeft,
    Info,
    AlertCircle,
    Loader2,
    Sun,
    Moon,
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
                           rightElement = null,
                       }) => (
    <div className="relative w-full">
        <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center justify-center theme-text-secondary transition-colors z-10 pointer-events-none">
            {Icon && <Icon size={18} />}
        </div>
        <input
            type={type}
            name={name}
            value={value}
            onChange={onChange}
            placeholder=" "
            required={required}
            className={`nautilus-input peer w-full h-[52px] pl-11 ${
                rightElement ? 'pr-11' : 'pr-4'
            } rounded-2xl outline-none font-semibold text-sm leading-none placeholder-transparent`}
        />
        <label
            className={`nautilus-label absolute left-10 top-1/2 -translate-y-1/2 text-[11px] sm:text-xs leading-none theme-text-secondary font-semibold transition-all duration-200 pointer-events-none px-1.5 py-0.5 rounded-md whitespace-nowrap truncate ${
                rightElement ? 'max-w-[calc(100%-5.25rem)]' : 'max-w-[calc(100%-3.5rem)]'
            } peer-focus:top-0 peer-focus:-translate-y-1/2 peer-focus:left-3.5 peer-focus:text-[10px] peer-focus:max-w-[calc(100%-1.75rem)] peer-focus:theme-text-accent peer-[:not(:placeholder-shown)]:top-0 peer-[:not(:placeholder-shown)]:-translate-y-1/2 peer-[:not(:placeholder-shown)]:left-3.5 peer-[:not(:placeholder-shown)]:text-[10px] peer-[:not(:placeholder-shown)]:max-w-[calc(100%-1.75rem)] peer-[:not(:placeholder-shown)]:theme-text-accent uppercase tracking-wider sm:tracking-widest`}
        >
            {label}
        </label>
        {rightElement && (
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center z-20">
                {rightElement}
            </div>
        )}
    </div>
);

const AuthContainer = () => {
    const navigate = useNavigate();
    const { setSession } = useAuth();
    const { theme, toggleTheme } = useTheme();

    const logoSrc = theme === 'light' ? '/logoazul.webp' : '/logoivory.webp';

    const [isLogin, setIsLogin] = useState(true);
    const [showLoginContent, setShowLoginContent] = useState(true);
    const [showPassInfo, setShowPassInfo] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [formData, setFormData] = useState({
        studentCode: '',
        verificationCode: '',
        password: '',
        email: '',
    });

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setError('');
    };

    const toggleAuthMode = () => {
        if (isAnimating) return;
        setIsAnimating(true);
        setIsLogin(!isLogin);
        setError('');

        setTimeout(() => {
            setShowLoginContent(!showLoginContent);
        }, 280);

        setTimeout(() => {
            setIsAnimating(false);
        }, 560);
    };

    const handleAction = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        const cleanCode = formData.studentCode.trim().toUpperCase();

        try {
            if (showLoginContent) {
                const { data } = await nautilusApi.post('/auth/login', {
                    studentCode: cleanCode,
                    password: formData.password,
                });

                const loggedUser = await setSession(data.accessToken);
                const role = String(loggedUser?.role || '').toUpperCase();
                navigate(role === 'ADMIN' ? '/app/admin-panel' : '/app');
            } else {
                const cleanVerificationCode = formData.verificationCode.trim();
                const cleanEmail = formData.email.trim().toLowerCase();

                if (!cleanVerificationCode) {
                    setError('Debes ingresar el código de verificación emitido por Control de Estudios.');
                    return;
                }

                if (!/^[A-Z]{3,6}-\d{6,10}$/.test(cleanCode)) {
                    setError('Formato de código estudiantil incorrecto (ej. INGINF-12345678).');
                    return;
                }

                if (formData.password.length < 6) {
                    setError('La contraseña debe tener al menos 6 caracteres.');
                    return;
                }

                // Verificar que el voucher exista y esté disponible (GET /onboarding/verify/:code)
                const { data: voucherInfo } = await nautilusApi.get(
                    `/onboarding/verify/${encodeURIComponent(cleanVerificationCode)}`
                );

                if (!voucherInfo?.valid || voucherInfo?.status === 'USED') {
                    setError('Este código de verificación ya fue utilizado por otro registro.');
                    return;
                }

                const careerPrefix = cleanCode.split('-')[0];
                if (voucherInfo?.career?.code && careerPrefix !== voucherInfo.career.code) {
                    setError(
                        `El código estudiantil debe iniciar con "${voucherInfo.career.code}-" según tu comprobante de ${voucherInfo.career.name}.`
                    );
                    return;
                }

                navigate('/onboarding', {
                    state: {
                        credentials: {
                            studentCode: cleanCode,
                            verificationCode: cleanVerificationCode,
                            email: cleanEmail,
                            password: formData.password,
                        },
                        voucherInfo,
                    },
                });
            }
        } catch (err) {
            if (!showLoginContent && err?.response?.status === 404) {
                setError('Código de verificación no encontrado. Revisa el comprobante emitido por Control de Estudios.');
            } else {
                setError(extractApiError(err, 'Error al conectar con el servidor.'));
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full bg-atmosphere flex flex-col justify-between p-4 sm:p-6 md:p-10 relative overflow-hidden select-none">
            {/* Barra Superior con Botón Volver y Selector de Tema */}
            <header className="relative z-30 w-full max-w-5xl mx-auto flex items-center justify-between">
                <button
                    onClick={() => navigate('/')}
                    className="apple-btn-glass px-4 py-2.5 rounded-full flex items-center gap-2 text-xs tracking-wider uppercase cursor-pointer"
                >
                    <ArrowLeft size={16} />
                    <span>Volver</span>
                </button>

                <button
                    onClick={toggleTheme}
                    className="apple-btn-glass px-4 py-2.5 rounded-full flex items-center gap-2.5 text-xs tracking-wider cursor-pointer"
                    aria-label="Cambiar tema"
                >
                    {theme === 'dark' ? (
                        <Sun size={15} className="text-[#E7E2CE]" />
                    ) : (
                        <Moon size={15} className="text-[#112250]" />
                    )}
                </button>
            </header>

            {/* Contenedor Principal Glassmorphic */}
            <main className="relative z-10 my-auto w-full max-w-[980px] mx-auto py-4">
                <div className="w-full min-h-[620px] glass-panel rounded-[2.5rem] overflow-hidden flex flex-col md:flex-row relative">
                    {/* Panel Lateral Deslizante */}
                    <div
                        className={`hidden md:flex w-2/5 nautilus-side-panel p-12 flex-col justify-between relative transition-all duration-700 ease-in-out z-20 ${
                            !isLogin ? 'md:translate-x-[150%]' : ''
                        }`}
                    >
                        <div className="glass-pill px-3.5 py-1.5 rounded-full w-fit flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-current theme-text-accent" />
                            <span className="text-[10px] tracking-[0.2em] uppercase theme-text-secondary">
                                Nautilus • UMC
                            </span>
                        </div>

                        <div className="space-y-6 my-auto">
                            <img
                                src={logoSrc}
                                alt="Logo oficial Nautilus UMC"
                                draggable={false}
                                className="nautilus-logo w-24 h-24 object-contain pointer-events-none"
                            />

                            <h2 className="text-3xl font-semibold leading-tight theme-text-primary">
                                {isLogin ? '¡Hola de nuevo, Cadete!' : 'Únete a la Tripulación'}
                            </h2>

                            <p className="theme-text-secondary text-sm font-normal leading-relaxed">
                                {isLogin
                                    ? 'Ingresa tus credenciales y sube a bordo.'
                                    : 'Valida tu comprobante de Control de Estudios para activar tu cuenta y cargar tu récord automáticamente.'}
                            </p>

                            <button
                                type="button"
                                onClick={toggleAuthMode}
                                disabled={isAnimating}
                                className="apple-btn-glass px-7 py-3.5 rounded-2xl text-xs tracking-wider uppercase cursor-pointer disabled:opacity-50"
                            >
                                {isLogin ? 'Crear Cuenta' : 'Ya tengo cuenta'}
                            </button>
                        </div>

                        <p className="text-[10px] theme-text-secondary opacity-60 uppercase tracking-[0.2em]">
                            App Estudiantil
                        </p>
                    </div>

                    {/* Panel de Formularios */}
                    <div
                        className={`flex-1 flex flex-col transition-all duration-700 ease-in-out overflow-y-auto overflow-x-hidden ${
                            !isLogin ? 'md:-translate-x-2/3' : ''
                        }`}
                    >
                        <div className="max-w-md mx-auto w-full flex-1 flex flex-col px-5 sm:px-8 py-8 sm:py-10 md:py-12 justify-center">
                            {showLoginContent ? (
                                <form onSubmit={handleAction} className="my-auto w-full space-y-4">
                                    <div className="mb-6 text-center md:text-left">
                                        <h1 className="text-3xl sm:text-4xl font-semibold theme-text-primary tracking-tight">
                                            Iniciar Sesión
                                        </h1>
                                    </div>

                                    <FloatingInput
                                        label="Código de Estudiante"
                                        name="studentCode"
                                        icon={User}
                                        value={formData.studentCode}
                                        onChange={handleChange}
                                        required
                                    />

                                    <div className="relative w-full">
                                        <FloatingInput
                                            label="Contraseña"
                                            name="password"
                                            type="password"
                                            icon={Lock}
                                            value={formData.password}
                                            onChange={handleChange}
                                            required
                                            rightElement={
                                                <button
                                                    type="button"
                                                    onMouseEnter={() => setShowPassInfo(true)}
                                                    onMouseLeave={() => setShowPassInfo(false)}
                                                    onClick={() => setShowPassInfo((prev) => !prev)}
                                                    className="flex items-center justify-center theme-text-secondary hover:opacity-100 opacity-70 transition-opacity cursor-pointer"
                                                >
                                                    <Info size={18} />
                                                </button>
                                            }
                                        />

                                        {showPassInfo && (
                                            <div className="absolute right-0 bottom-full mb-2 w-64 glass-panel p-4 rounded-2xl z-50 text-left">
                                                <p className="font-semibold text-xs theme-text-primary mb-1.5 flex items-center gap-1.5">
                                                    <AlertCircle size={13} className="theme-text-accent" />{' '}
                                                    REQUISITOS:
                                                </p>
                                                <ul className="space-y-1 theme-text-secondary text-[11px] font-normal">
                                                    <li>• Mínimo 6 caracteres</li>
                                                    <li>• Estudiantes: CARRERA-CÉDULA</li>
                                                    <li>• Docentes: PROF-CÉDULA</li>
                                                </ul>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex justify-end pb-2">
                                        <button
                                            type="button"
                                            className="text-xs theme-text-secondary hover:underline cursor-pointer"
                                        >
                                            ¿Olvidaste tu contraseña?
                                        </button>
                                    </div>

                                    {error && (
                                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                                            <AlertCircle size={16} className="shrink-0" />
                                            <span>{error}</span>
                                        </div>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={isLoading}
                                        className="apple-btn-primary w-full py-4 rounded-2xl text-base font-semibold uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-60"
                                    >
                                        {isLoading ? (
                                            <>
                                                <Loader2 size={20} className="animate-spin" /> Procesando...
                                            </>
                                        ) : (
                                            <>
                                                <span>Iniciar Sesión</span>
                                                <ChevronRight size={18} />
                                            </>
                                        )}
                                    </button>

                                    <div className="md:hidden pt-6 text-center border-t border-current/10 mt-6">
                                        <p className="text-xs theme-text-secondary mb-2">
                                            ¿No tienes una cuenta aún?
                                        </p>
                                        <button
                                            type="button"
                                            onClick={toggleAuthMode}
                                            disabled={isAnimating}
                                            className="theme-text-primary uppercase tracking-widest text-xs cursor-pointer"
                                        >
                                            Crear Cuenta Nueva
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <form onSubmit={handleAction} className="my-auto w-full space-y-4">
                                    <div className="mb-5 text-center md:text-left">
                                        <p className="text-[11px] uppercase tracking-[0.22em] theme-text-secondary mb-1">
                                            Paso 1 • Comprobante y Credenciales
                                        </p>
                                        <h1 className="text-3xl sm:text-4xl font-semibold theme-text-primary tracking-tight">
                                            Crear Cuenta
                                        </h1>
                                    </div>

                                    <div className="space-y-4 w-full">
                                        <FloatingInput
                                            label="Código de Verificación (Voucher)"
                                            name="verificationCode"
                                            icon={KeyRound}
                                            value={formData.verificationCode}
                                            onChange={handleChange}
                                            required
                                        />
                                        <FloatingInput
                                            label="Código Estudiante (CARRERA-CÉDULA)"
                                            name="studentCode"
                                            icon={User}
                                            value={formData.studentCode}
                                            onChange={handleChange}
                                            required
                                        />
                                        <FloatingInput
                                            label="Correo Electrónico del Voucher"
                                            name="email"
                                            type="email"
                                            icon={Mail}
                                            value={formData.email}
                                            onChange={handleChange}
                                            required
                                        />
                                        <FloatingInput
                                            label="Establecer Contraseña (mín. 6)"
                                            name="password"
                                            type="password"
                                            icon={Lock}
                                            value={formData.password}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>

                                    {error && (
                                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                                            <AlertCircle size={16} className="shrink-0" />
                                            <span>{error}</span>
                                        </div>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={isLoading}
                                        className="apple-btn-primary w-full py-4 rounded-2xl text-base font-semibold uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-60"
                                    >
                                        {isLoading ? (
                                            <>
                                                <Loader2 size={20} className="animate-spin" /> Validando...
                                            </>
                                        ) : (
                                            <>
                                                <span>Validar y Continuar</span>
                                                <ChevronRight size={18} />
                                            </>
                                        )}
                                    </button>

                                    <div className="md:hidden pt-5 text-center border-t border-current/10 mt-5">
                                        <p className="text-xs theme-text-secondary mb-2">
                                            ¿Ya estás registrado en Nautilus?
                                        </p>
                                        <button
                                            type="button"
                                            onClick={toggleAuthMode}
                                            disabled={isAnimating}
                                            className="theme-text-primary uppercase tracking-widest text-xs cursor-pointer"
                                        >
                                            Iniciar Sesión
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    </div>
                </div>
            </main>

            {/* Footer Institucional */}
            <footer className="relative z-10 text-center">
                <p className="text-[10px] theme-text-secondary opacity-70 font-semibold tracking-[0.2em] uppercase">
                    © 2026 Universidad Nacional Experimental Marítima del Caribe
                </p>
            </footer>

            {/* Estilos adaptables al Modo Claro / Oscuro para Inputs y Panel Lateral */}
            <style>{`
                .nautilus-logo {
                    filter: drop-shadow(0 10px 22px rgba(8, 16, 38, 0.4));
                }
                [data-theme="light"] .nautilus-logo {
                    filter: drop-shadow(0 8px 18px rgba(17, 34, 80, 0.16));
                }
                .nautilus-side-panel {
                    background: rgba(17, 34, 80, 0.55);
                    border-left: 1px solid var(--glass-border);
                    border-right: 1px solid var(--glass-border);
                }
                [data-theme="light"] .nautilus-side-panel {
                    background: rgba(231, 226, 206, 0.55);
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

export default AuthContainer;
