import React, { useState, useEffect, useRef } from 'react';
import {
    FileSpreadsheet,
    Download,
    Upload,
    CheckCircle2,
    AlertCircle,
    Loader2,
} from 'lucide-react';
import nautilusApi from '../../../api/nautilusApi';

const extractApiError = (err, fallback) => {
    const data = err?.response?.data;
    if (!data) return fallback;
    if (Array.isArray(data.message)) return data.message.join(' · ');
    if (typeof data.message === 'string') return data.message;
    return fallback;
};

const ExcelImportTab = ({
                            terms,
                            activeTerm,
                            onRefreshTeachers,
                            onViewImportedSections,
                            showFeedback,
                        }) => {
    const [importTermId, setImportTermId] = useState(() =>
        activeTerm?.id ? String(activeTerm.id) : ''
    );
    const [importFile, setImportFile] = useState(null);
    const [downloadingTemplate, setDownloadingTemplate] = useState(false);
    const [importingExcel, setImportingExcel] = useState(false);

    const [importResult, setImportResult] = useState(null);
    const [importErrors, setImportErrors] = useState([]);
    const [importErrorMessage, setImportErrorMessage] = useState('');
    const fileInputRef = useRef(null);

    useEffect(() => {
        if (!importTermId && terms.length > 0) {
            const preferred = terms.find((t) => t.isActive) || terms[0];
            if (preferred) setImportTermId(String(preferred.id));
        }
    }, [terms, importTermId]);

    const handleDownloadTemplate = async () => {
        setDownloadingTemplate(true);
        try {
            const response = await nautilusApi.get('/sections/import/template', {
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'plantilla_horarios_umc.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            showFeedback('success', 'Plantilla oficial plantilla_horarios_umc.xlsx descargada.');
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo descargar la plantilla Excel.'));
        } finally {
            setDownloadingTemplate(false);
        }
    };

    const handleImportExcel = async (e) => {
        e.preventDefault();
        setImportResult(null);
        setImportErrors([]);
        setImportErrorMessage('');

        if (!importTermId) {
            showFeedback('error', 'Selecciona el período académico destino antes de importar.');
            return;
        }
        if (!importFile) {
            showFeedback('error', 'Adjunta un archivo Excel (.xlsx) para procesar.');
            return;
        }

        const formData = new FormData();
        formData.append('academicTermId', String(importTermId));
        formData.append('file', importFile);

        setImportingExcel(true);
        try {
            const { data } = await nautilusApi.post('/sections/import', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setImportResult(data);
            setImportFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            showFeedback(
                'success',
                data.message || 'Horarios importados exitosamente en la base de datos.'
            );
            await onRefreshTeachers();
        } catch (err) {
            const errData = err?.response?.data;
            const listErrors = Array.isArray(errData?.errors) ? errData.errors : [];
            const msg = extractApiError(
                err,
                'El archivo contiene errores de validación. No se importó ningún registro.'
            );
            setImportErrorMessage(msg);
            setImportErrors(listErrors);
            showFeedback('error', msg);
        } finally {
            setImportingExcel(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Columna 1: Plantilla y Reglas */}
            <div className="lg:col-span-5 glass-panel rounded-[2.25rem] p-6 md:p-8 space-y-5 flex flex-col justify-between">
                <div className="space-y-4">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 apple-card rounded-2xl flex items-center justify-center text-emerald-400">
                            <FileSpreadsheet size={22} />
                        </div>
                        <div>
                            <p className="text-[10px] uppercase tracking-[0.2em] theme-text-accent">
                                Paso 1
                            </p>
                            <h3 className="text-lg font-semibold theme-text-primary">
                                Plantilla Oficial UMC
                            </h3>
                        </div>
                    </div>

                    <p className="text-xs theme-text-secondary leading-relaxed">
                        Descarga la plantilla normalizada de Rectoría. Cada fila representa un bloque horario; el servidor agrupa automáticamente las filas de una misma sección y convierte el aula{' '}
                        <span className="theme-text-primary font-semibold">0</span> en{' '}
                        <span className="theme-text-primary font-semibold">Virtual</span>.
                    </p>

                    <div className="apple-card p-4 rounded-2xl space-y-2 text-[11px] theme-text-secondary">
                        <p className="text-[10px] uppercase tracking-widest theme-text-accent font-semibold">
                            Columnas del archivo (.xlsx)
                        </p>
                        <p>
                            <span className="theme-text-primary font-semibold">Obligatorias:</span>{' '}
                            careerCode, subjectCode, sectionCode, dayOfWeek, startTime, endTime, classroom
                        </p>
                        <p>
                            <span className="theme-text-primary font-semibold">Opcionales:</span>{' '}
                            capacity (defecto 40), teacherNationalId (solo cédula sin PROF-)
                        </p>
                        <p>
                            <span className="theme-text-primary font-semibold">Validación atómica:</span>{' '}
                            si existe al menos un error, no se guarda ningún registro parcial.
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    disabled={downloadingTemplate}
                    className="apple-btn-glass w-full py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                    {downloadingTemplate ? (
                        <Loader2 size={16} className="animate-spin" />
                    ) : (
                        <Download size={16} className="theme-text-accent" />
                    )}
                    <span>
                        {downloadingTemplate
                            ? 'Descargando...'
                            : 'Descargar plantilla_horarios_umc.xlsx'}
                    </span>
                </button>
            </div>

            {/* Columna 2: Carga y Resultados */}
            <div className="lg:col-span-7 glass-panel rounded-[2.25rem] p-6 md:p-8 space-y-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 apple-card rounded-2xl flex items-center justify-center theme-text-accent">
                        <Upload size={22} />
                    </div>
                    <div>
                        <p className="text-[10px] uppercase tracking-[0.2em] theme-text-accent">
                            Paso 2
                        </p>
                        <h3 className="text-lg font-semibold theme-text-primary">
                            Importar Horarios por Semestre
                        </h3>
                    </div>
                </div>

                <form onSubmit={handleImportExcel} className="space-y-4">
                    <div>
                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                            Período Académico Destino *
                        </label>
                        <select
                            required
                            className="nautilus-input w-full p-3.5 rounded-2xl text-xs outline-none cursor-pointer"
                            value={importTermId}
                            onChange={(e) => setImportTermId(e.target.value)}
                        >
                            <option value="" className="bg-[#112250] text-[#F5F4F0]">
                                Selecciona un período académico...
                            </option>
                            {terms.map((t) => (
                                <option key={t.id} value={t.id} className="bg-[#112250] text-[#F5F4F0]">
                                    Período {t.name} {t.isActive ? '(Activo)' : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                            Archivo Excel (.xlsx) *
                        </label>
                        <label className="apple-card border border-dashed border-current/25 rounded-2xl p-6 flex flex-col items-center justify-center gap-2 text-center cursor-pointer hover:border-current/50 transition-colors">
                            <FileSpreadsheet size={28} className="theme-text-accent" />
                            <span className="text-xs font-semibold theme-text-primary">
                                {importFile
                                    ? importFile.name
                                    : 'Haz clic para seleccionar tu archivo .xlsx'}
                            </span>
                            <span className="text-[11px] theme-text-secondary">
                                {importFile
                                    ? `${(importFile.size / 1024).toFixed(1)} KB listo para enviar`
                                    : 'Formato admitido: .xlsx (hoja Horarios)'}
                            </span>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                className="hidden"
                                onChange={(e) => {
                                    setImportFile(e.target.files?.[0] || null);
                                    setImportResult(null);
                                    setImportErrors([]);
                                    setImportErrorMessage('');
                                }}
                            />
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={importingExcel || !importFile || !importTermId}
                        className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {importingExcel ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <Upload size={16} />
                        )}
                        <span>
                            {importingExcel
                                ? 'Validando e importando...'
                                : 'Procesar Importación Masiva'}
                        </span>
                    </button>
                </form>

                {/* Resultado Exitoso */}
                {importResult && (
                    <div className="apple-card border border-emerald-400/40 bg-emerald-500/10 p-5 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2.5 text-emerald-300">
                            <CheckCircle2 size={18} />
                            <h4 className="text-xs font-semibold uppercase tracking-wider">
                                {importResult.message || 'Importación completada'}
                            </h4>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="glass-pill p-3 rounded-xl text-center">
                                <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                    Secciones Procesadas
                                </p>
                                <p className="text-xl font-semibold theme-text-primary mt-0.5">
                                    {importResult.sectionsProcessed ?? 0}
                                </p>
                            </div>
                            <div className="glass-pill p-3 rounded-xl text-center">
                                <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                    Bloques Creados
                                </p>
                                <p className="text-xl font-semibold text-emerald-400 mt-0.5">
                                    {importResult.scheduleBlocksCreated ?? 0}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => onViewImportedSections(importTermId)}
                            className="apple-btn-glass w-full py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                        >
                            Ver secciones importadas
                        </button>
                    </div>
                )}

                {/* Errores de Validación por Fila (400 Bad Request) */}
                {(importErrorMessage || importErrors.length > 0) && (
                    <div className="apple-card border border-rose-400/40 bg-rose-500/10 p-5 rounded-2xl space-y-3">
                        <div className="flex items-start gap-2.5 text-rose-300">
                            <AlertCircle size={18} className="shrink-0 mt-0.5" />
                            <div>
                                <h4 className="text-xs font-semibold uppercase tracking-wider">
                                    Validación rechazada (0 registros guardados)
                                </h4>
                                {importErrorMessage && (
                                    <p className="text-xs theme-text-secondary mt-1">
                                        {importErrorMessage}
                                    </p>
                                )}
                            </div>
                        </div>

                        {importErrors.length > 0 && (
                            <ul className="max-h-56 overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
                                {importErrors.map((errLine, idx) => (
                                    <li
                                        key={idx}
                                        className="text-xs theme-text-primary glass-pill px-3 py-2 rounded-xl"
                                    >
                                        {errLine}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ExcelImportTab;