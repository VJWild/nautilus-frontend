import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const PrivateRoute = ({ allowedRoles }) => {
    const { isAuthenticated, loadingAuth, user } = useAuth();

    if (loadingAuth) {
        return (
            <div className="min-h-screen w-full bg-atmosphere flex flex-col items-center justify-center gap-3">
                <Loader2 size={32} className="animate-spin theme-text-accent" />
                <span className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                    Verificando sesión...
                </span>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/auth" replace />;
    }

    // Protección opcional por rol (ej. para /app/admin-panel)
    if (allowedRoles && !allowedRoles.includes(user?.role)) {
        return <Navigate to="/app" replace />;
    }

    return <Outlet />;
};

export default PrivateRoute;