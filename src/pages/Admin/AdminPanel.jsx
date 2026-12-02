import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import {
    ShieldCheck,
    Calendar,
    Users,
    Layers,
    FileSpreadsheet,
    Newspaper,
    CheckCircle2,
    AlertCircle,
    X,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../api/nautilusApi';
import { usePensum } from '../../context/PensumContext';

import AcademicTermsTab from './components/AcademicTermsTab';
import TeachersTab from './components/TeachersTab';
import SectionsTab from './components/SectionsTab';
import ExcelImportTab from './components/ExcelImportTab';
import NewsTab from './components/NewsTab';

const VALID_TABS = new Set(['periodos', 'profesores', 'secciones', 'importar', 'noticias']);

const AdminPanel = () => {
    const location = useLocation();
    const { activeTerm, refreshActiveTerm } = usePensum();

    const [activeTab, setActiveTab] = useState(() => {
        const requested = location.state?.activeTab;
        return VALID_TABS.has(requested) ? requested : 'periodos';
    });
    const [feedback, setFeedback] = useState(null);

    // Estado compartido entre módulos
    const [terms, setTerms] = useState([]);
    const [loadingTerms, setLoadingTerms] = useState(false);

    const [teachers, setTeachers] = useState([]);
    const [loadingTeachers, setLoadingTeachers] = useState(false);

    const [sectionsCount, setSectionsCount] = useState(null);
    const [newsCount, setNewsCount] = useState(null);
    const [presetSectionTermId, setPresetSectionTermId] = useState('');

    useEffect(() => {
        const requested = location.state?.activeTab;
        if (VALID_TABS.has(requested)) {
            setActiveTab(requested);
        }
    }, [location.state]);

    const showFeedback = useCallback((type, text) => {
        setFeedback({ type, text });
    }, []);

    useEffect(() => {
        if (!feedback) return;
        const timer = setTimeout(() => setFeedback(null), 6000);
        return () => clearTimeout(timer);
    }, [feedback]);

    const fetchTerms = useCallback(async () => {
        setLoadingTerms(true);
        try {
            const { data } = await nautilusApi.get('/academic-terms');
            setTerms(Array.isArray(data) ? data : []);
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudieron cargar los períodos académicos.'));
        } finally {
            setLoadingTerms(false);
        }
    }, [showFeedback]);

    const fetchTeachers = useCallback(async () => {
        setLoadingTeachers(true);
        try {
            const { data } = await nautilusApi.get('/teachers');
            setTeachers(Array.isArray(data) ? data : []);
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo cargar el directorio de profesores.'));
        } finally {
            setLoadingTeachers(false);
        }
    }, [showFeedback]);

    const fetchNewsCount = useCallback(async () => {
        try {
            const { data } = await nautilusApi.get('/news/admin/all', {
                params: { page: 1, limit: 1 },
            });
            if (typeof data?.meta?.total === 'number') {
                setNewsCount(data.meta.total);
            }
        } catch {
            // Silencioso; NewsTab mostrará cualquier error al abrir la pestaña
        }
    }, []);

    useEffect(() => {
        fetchTerms();
        fetchTeachers();
        fetchNewsCount();
    }, [fetchTerms, fetchTeachers, fetchNewsCount]);

    const handleViewImportedSections = (termId) => {
        setPresetSectionTermId(String(termId));
        setActiveTab('secciones');
    };

    const TABS = [
        { id: 'periodos', icon: Calendar, label: 'Períodos Académicos', count: terms.length },
        { id: 'profesores', icon: Users, label: 'Profesores', count: teachers.length },
        { id: 'secciones', icon: Layers, label: 'Secciones y Horarios', count: sectionsCount },
        { id: 'importar', icon: FileSpreadsheet, label: 'Importar Excel' },
        { id: 'noticias', icon: Newspaper, label: 'Noticias', count: newsCount },
    ];

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-12 w-full">
            {/* Cabecera del Módulo */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div>
                    <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary flex items-center gap-3 tracking-tight">
                        <ShieldCheck className="text-emerald-400 shrink-0" size={28} />
                        <span>Panel Administrador</span>
                    </h2>
                    <p className="theme-text-secondary font-normal text-xs sm:text-sm mt-1">
                        Gestión académica integral UMC: períodos, cuerpo docente, secciones, horarios y noticias institucionales.
                    </p>
                </div>

                <div className="glass-pill px-4 py-2.5 rounded-2xl flex items-center gap-3 self-stretch lg:self-auto justify-between lg:justify-start">
                    <div className="flex items-center gap-2">
                        <span
                            className={`w-2.5 h-2.5 rounded-full ${
                                activeTerm ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                            }`}
                        />
                        <span className="text-[11px] uppercase tracking-widest theme-text-secondary">
                            Semestre Activo:
                        </span>
                    </div>
                    <span className="text-xs font-semibold theme-text-primary uppercase tracking-wider">
                        {activeTerm ? activeTerm.name : 'Sin activar'}
                    </span>
                </div>
            </div>

            {/* Banner Global de Feedback */}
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

            {/* Navegación por Pestañas */}
            <div className="flex gap-2 glass-panel p-2 rounded-2xl overflow-x-auto custom-scrollbar w-full lg:w-fit">
                {TABS.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                                active
                                    ? 'apple-btn-primary'
                                    : 'theme-text-secondary hover:theme-text-primary'
                            }`}
                        >
                            <tab.icon size={15} className={active ? '' : 'theme-text-accent'} />
                            <span>{tab.label}</span>
                            {typeof tab.count === 'number' && (
                                <span
                                    className={`text-[10px] px-2 py-0.5 rounded-full ${
                                        active ? 'bg-black/20' : 'glass-pill theme-text-secondary'
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Módulos */}
            {activeTab === 'periodos' && (
                <AcademicTermsTab
                    terms={terms}
                    loadingTerms={loadingTerms}
                    onRefreshTerms={fetchTerms}
                    refreshActiveTerm={refreshActiveTerm}
                    showFeedback={showFeedback}
                />
            )}

            {activeTab === 'profesores' && (
                <TeachersTab
                    teachers={teachers}
                    loadingTeachers={loadingTeachers}
                    onRefreshTeachers={fetchTeachers}
                    showFeedback={showFeedback}
                />
            )}

            {activeTab === 'secciones' && (
                <SectionsTab
                    terms={terms}
                    teachers={teachers}
                    activeTerm={activeTerm}
                    presetTermId={presetSectionTermId}
                    onClearPresetTerm={() => setPresetSectionTermId('')}
                    onRefreshTeachers={fetchTeachers}
                    onCountChange={setSectionsCount}
                    showFeedback={showFeedback}
                />
            )}

            {activeTab === 'importar' && (
                <ExcelImportTab
                    terms={terms}
                    activeTerm={activeTerm}
                    onRefreshTeachers={fetchTeachers}
                    onViewImportedSections={handleViewImportedSections}
                    showFeedback={showFeedback}
                />
            )}

            {activeTab === 'noticias' && (
                <NewsTab
                    onCountChange={setNewsCount}
                    showFeedback={showFeedback}
                />
            )}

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

export default AdminPanel;
