import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const Welcome = () => {
    const navigate = useNavigate();
    const { theme, toggleTheme } = useTheme();

    const logoSrc = theme === 'light' ? '/logoazul.webp' : '/logoivory.webp';

    return (
        <div className="min-h-screen w-full bg-atmosphere flex flex-col justify-between relative overflow-hidden p-6 md:p-10 select-none">

            {/* Barra Superior Minimalista */}
            <header className="relative z-10 w-full max-w-5xl mx-auto flex items-center justify-between">
                <div className="glass-pill px-4 py-2 rounded-full flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-current theme-text-accent opacity-80" />
                    <span className="text-[11px] tracking-[0.16em] uppercase theme-text-secondary font-semibold">
                        EN LINEA
                    </span>
                </div>

                {/* Botón de Modo Claro / Oscuro con Hover Apple */}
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

            {/* Centro Minimalista en Panel Glassmorphic */}
            <main className="relative z-10 my-auto w-full max-w-xl mx-auto">
                <div className="glass-panel rounded-[2.5rem] px-8 py-12 sm:px-14 sm:py-14 text-center space-y-7">

                    {/* Logo Oficial Principal (sin recuadro y estático para máxima nitidez) */}
                    <div className="flex justify-center">
                        <img
                            src={logoSrc}
                            alt="Logo oficial Nautilus UMC"
                            draggable={false}
                            className="nautilus-logo w-32 h-32 sm:w-40 sm:h-40 object-contain pointer-events-none"
                        />
                    </div>

                    {/* Título NAUTILUS con Acabado Editorial */}
                    <div className="space-y-4">
                        <div className="inline-flex flex-col items-center">
                            <span className="text-[10px] uppercase tracking-[0.35em] theme-text-secondary opacity-80 mb-2">
                                App Estudiantil • UMC
                            </span>
                            <h1 className="nautilus-title text-4xl sm:text-6xl font-semibold tracking-[0.18em] uppercase leading-none pl-[0.18em]">
                                NAUTILUS
                            </h1>
                            <div className="mt-4 w-16 h-[2px] rounded-full bg-current theme-text-accent opacity-40" />
                        </div>

                        <p className="text-base sm:text-lg theme-text-secondary font-semibold max-w-sm mx-auto leading-relaxed pt-1">
                            Tu aula virtual acompañándote a tu destino.
                        </p>
                    </div>

                    {/* Botón Principal con Hover Apple */}
                    <div className="pt-2">
                        <button
                            onClick={() => navigate('/auth')}
                            className="apple-btn-primary group inline-flex items-center justify-center gap-3 px-11 py-4 rounded-2xl text-base font-semibold tracking-wider cursor-pointer"
                        >
                            <span>INGRESAR</span>
                            <ChevronRight
                                size={19}
                                strokeWidth={2.5}
                                className="transition-transform duration-300 ease-out group-hover:translate-x-1.5"
                            />
                        </button>
                    </div>

                </div>
            </main>

            {/* Footer Institucional */}
            <footer className="relative z-10 text-center">
                <p className="text-[10px] theme-text-secondary opacity-70 font-semibold tracking-[0.2em] uppercase">
                    © 2026 Universidad Nacional Experimental Marítima del Caribe
                </p>
            </footer>

            {/* Degradado tipográfico y sombra de logo adaptables al Modo Claro / Oscuro */}
            <style>{`
                .nautilus-logo {
                    filter: drop-shadow(0 12px 28px rgba(8, 16, 38, 0.45));
                }
                [data-theme="light"] .nautilus-logo {
                    filter: drop-shadow(0 10px 22px rgba(17, 34, 80, 0.18));
                }
                .nautilus-title {
                    background: linear-gradient(135deg, #F5F4F0 0%, #E7E2CE 55%, #BEB7A7 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    filter: drop-shadow(0 8px 24px rgba(8, 16, 38, 0.35));
                }
                [data-theme="light"] .nautilus-title {
                    background: linear-gradient(135deg, #112250 0%, #3B507D 60%, #112250 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    filter: drop-shadow(0 6px 16px rgba(17, 34, 80, 0.12));
                }
            `}</style>
        </div>
    );
};

export default Welcome;
