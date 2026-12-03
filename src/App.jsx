import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { PensumProvider } from './context/PensumContext';

import Layout from './components/layout/Layout';
import PrivateRoute from './components/auth/PrivateRoute';

import Welcome from './pages/Welcome/Welcome';
import AuthContainer from './pages/Auth/AuthContainer';
import Onboarding from './pages/Auth/Onboarding';
import Dashboard from './pages/Dashboard/Dashboard';
import Enrollment from './pages/Enrollment/Enrollment';
import Schedule from './pages/Schedule/Schedule';
import Classroom from './pages/Classroom/Classroom';
import AdminPanel from './pages/Admin/AdminPanel';
import Documents from './pages/Documents/Documents';
import VerifyDocument from './pages/Documents/VerifyDocument';
import News from './pages/News/News';

function App() {
    return (
        <ThemeProvider>
            <AuthProvider>
                <PensumProvider>
                    <Router>
                        <Routes>
                            {/* Rutas públicas */}
                            <Route path="/" element={<Welcome />} />
                            <Route path="/auth" element={<AuthContainer />} />
                            <Route path="/onboarding" element={<Onboarding />} />
                            <Route path="/verificar" element={<VerifyDocument />} />
                            <Route path="/verificar/:code" element={<VerifyDocument />} />

                            {/* Rutas protegidas dentro del Layout */}
                            <Route
                                path="/app"
                                element={
                                    <PrivateRoute>
                                        <Layout />
                                    </PrivateRoute>
                                }
                            >
                                <Route
                                    index
                                    element={
                                        <PrivateRoute allowedRoles={['STUDENT', 'TEACHER']}>
                                            <Dashboard />
                                        </PrivateRoute>
                                    }
                                />
                                <Route
                                    path="inscripciones"
                                    element={
                                        <PrivateRoute allowedRoles={['STUDENT']}>
                                            <Enrollment />
                                        </PrivateRoute>
                                    }
                                />
                                <Route
                                    path="horario"
                                    element={
                                        <PrivateRoute allowedRoles={['STUDENT', 'TEACHER']}>
                                            <Schedule />
                                        </PrivateRoute>
                                    }
                                />
                                <Route
                                    path="documentos"
                                    element={
                                        <PrivateRoute allowedRoles={['STUDENT']}>
                                            <Documents />
                                        </PrivateRoute>
                                    }
                                />
                                <Route
                                    path="aula-virtual"
                                    element={
                                        <PrivateRoute allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
                                            <Classroom />
                                        </PrivateRoute>
                                    }
                                />
                                <Route
                                    path="noticias"
                                    element={
                                        <PrivateRoute allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
                                            <News />
                                        </PrivateRoute>
                                    }
                                />
                                <Route
                                    path="noticias/:id"
                                    element={
                                        <PrivateRoute allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
                                            <News />
                                        </PrivateRoute>
                                    }
                                />
                                <Route
                                    path="admin-panel"
                                    element={
                                        <PrivateRoute allowedRoles={['ADMIN']}>
                                            <AdminPanel />
                                        </PrivateRoute>
                                    }
                                />
                            </Route>

                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </Router>
                </PensumProvider>
            </AuthProvider>
        </ThemeProvider>
    );
}

export default App;
