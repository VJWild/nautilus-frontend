import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Anchor, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const getDefaultRouteByRole = (role) => {
    const normalized = String(role || '').toUpperCase();
    if (normalized === 'ADMIN') return '/app/admin-panel';
    return '/app';
};

const PrivateRoute = ({ allowedRoles = null, children }) => {
    const { user, isAuthenticated, loadingAuth } = useAuth();
    const location = useLocation();

    // Espera a que AuthContext resuelva GET /auth/me antes de decidir redirección
    if (loadingAuth) {
        return (
            <div className="min-h-screen w-full bg-atmosphere flex items-center justify-center p-6 select-none">
                <div className="glass-panel rounded-[2.25rem] px-8 py-10 flex flex-col items-center gap-4 text-center max-w-xs w-full">
                    <div className="apple-card w-14 h-14 rounded-2xl flex items-center justify-center">
                        <Anchor size={26} className="theme-text-accent" />
                    </div>
                    <div className="flex items-center gap-2.5 theme-text-primary text-xs uppercase tracking-[0.18em]">
                        <Loader2 size={15} className="animate-spin theme-text-accent" />
                        <span>Verificando sesión...</span>
                    </div>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/auth" state={{ from: location }} replace />;
    }

    if (allowedRoles && allowedRoles.length > 0) {
        const userRole = String(user?.role || '').toUpperCase();
        const normalizedAllowed = allowedRoles.map((r) => String(r).toUpperCase());

        if (!normalizedAllowed.includes(userRole)) {
            return <Navigate to={getDefaultRouteByRole(userRole)} replace />;
        }
    }

    return children ? children : <Outlet />;
};

export default PrivateRoute;