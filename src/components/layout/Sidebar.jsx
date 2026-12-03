import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    User,
    Book,
    Calendar,
    MessageSquare,
    FileText,
    FileCheck2,
    Newspaper,
    Power,
    ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const MENU_BY_ROLE = {
    STUDENT: [
        { id: '/app', icon: User, label: 'Mi Tablero' },
        { id: '/app/inscripciones', icon: Book, label: 'Inscripción' },
        { id: '/app/horario', icon: Calendar, label: 'Mi Horario' },
        { id: '/app/aula-virtual', icon: MessageSquare, label: 'Aula Virtual' },
        { id: '/app/noticias', icon: Newspaper, label: 'Noticias' },
        { id: '/app/documentos', icon: FileText, label: 'Documentos' },
    ],
    ADMIN: [
        { id: '/app/admin-panel', icon: ShieldCheck, label: 'Panel Admin', badge: 'Admin' },
        { id: '/app/aula-virtual', icon: MessageSquare, label: 'Aula Virtual' },
        { id: '/app/noticias', icon: Newspaper, label: 'Noticias' },
        { id: '/verificar', icon: FileCheck2, label: 'Verificar Doc.' },
    ],
    TEACHER: [
        { id: '/app', icon: User, label: 'Mi Tablero', badge: 'Docente' },
        { id: '/app/horario', icon: Calendar, label: 'Mi Horario' },
        { id: '/app/aula-virtual', icon: MessageSquare, label: 'Aula Virtual' },
        { id: '/app/noticias', icon: Newspaper, label: 'Noticias' },
    ],
};

const Sidebar = ({ isSidebarOpen }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { logout, user } = useAuth();
    const { theme } = useTheme();

    const logoSrc = theme === 'light' ? '/logoazul.webp' : '/logoivory.webp';

    const handleLogout = () => {
        if (logout) logout();
        navigate('/auth');
    };

    const userRole = String(user?.role || 'STUDENT').toUpperCase();
    const navItems = MENU_BY_ROLE[userRole] || MENU_BY_ROLE.STUDENT;

    return (
        <aside
            style={{
                transition:
                    'width 0.45s cubic-bezier(0.16, 1, 0.3, 1), translate 0.45s cubic-bezier(0.16, 1, 0.3, 1), transform 0.45s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.2s ease, border-color 0.2s ease',
            }}
            className={`h-[100dvh] max-h-[100dvh] glass-panel border-r border-current/10 flex flex-col z-50 fixed inset-y-0 left-0 lg:sticky lg:top-0 select-none overflow-hidden ${
                isSidebarOpen
                    ? 'w-[min(16rem,82vw)] lg:w-64 translate-x-0'
                    : 'w-[min(16rem,82vw)] -translate-x-full lg:translate-x-0 lg:w-20'
            }`}
        >
            {/* Encabezado con Logo Oficial */}
            <div className="h-16 sm:h-20 flex items-center justify-center px-4 border-b border-current/10 shrink-0">
                <div
                    className={`flex items-center w-full ${
                        isSidebarOpen ? 'gap-3 px-1' : 'justify-center'
                    }`}
                >
                    <img
                        src={logoSrc}
                        alt="Logo oficial Nautilus UMC"
                        draggable={false}
                        className="w-10 h-10 sm:w-11 sm:h-11 object-contain shrink-0 pointer-events-none"
                    />
                    {isSidebarOpen && (
                        <span className="text-base sm:text-lg font-semibold tracking-[0.18em] uppercase theme-text-primary truncate">
                            NAUTILUS
                        </span>
                    )}
                </div>
            </div>

            {/* Navegación Principal */}
            <nav className="flex-1 min-h-0 py-4 sm:py-6 px-3 space-y-2 sm:space-y-2.5 overflow-y-auto custom-scrollbar overflow-x-hidden flex flex-col items-center">
                {navItems.map((item) => {
                    const isActive =
                        item.id === '/app'
                            ? location.pathname === '/app'
                            : location.pathname === item.id ||
                            location.pathname.startsWith(`${item.id}/`);

                    return (
                        <Link
                            key={item.id}
                            to={item.id}
                            title={!isSidebarOpen ? item.label : undefined}
                            className={`flex items-center rounded-2xl transition-all duration-300 group relative shrink-0 ${
                                isSidebarOpen
                                    ? 'w-full px-4 py-3 sm:py-3.5 gap-3.5 justify-start'
                                    : 'w-12 h-12 justify-center p-0'
                            } ${
                                isActive
                                    ? 'apple-btn-primary'
                                    : 'theme-text-secondary hover:theme-text-primary apple-card border-transparent'
                            }`}
                        >
                            <item.icon
                                size={20}
                                className="shrink-0 transition-transform duration-300 group-hover:scale-110"
                            />

                            {isSidebarOpen && (
                                <span className="text-xs tracking-wider uppercase truncate whitespace-nowrap">
                                    {item.label}
                                </span>
                            )}

                            {isSidebarOpen && item.badge && (
                                <span className="ml-auto glass-pill text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider">
                                    {item.badge}
                                </span>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* Botón de Cierre de Sesión */}
            <div className="p-3 sm:p-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-current/10 flex justify-center shrink-0">
                <button
                    onClick={handleLogout}
                    title="Cerrar Sesión"
                    className={`apple-btn-glass rounded-2xl flex items-center justify-center cursor-pointer ${
                        isSidebarOpen ? 'w-full py-3 px-4 gap-3' : 'w-12 h-12 p-0'
                    }`}
                >
                    <Power size={19} className="shrink-0 theme-text-accent" />
                    {isSidebarOpen && (
                        <span className="text-xs uppercase tracking-wider">Cerrar Sesión</span>
                    )}
                </button>
            </div>
        </aside>
    );
};

export default Sidebar;
