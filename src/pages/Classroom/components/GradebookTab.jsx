import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
    Award,
    CheckCircle2,
    AlertCircle,
    AlertTriangle,
    Lock,
    RefreshCw,
    Users,
    FileText,
    GraduationCap,
    TrendingUp,
    ShieldCheck,
    Loader2,
    X,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../../api/nautilusApi';

const GradebookTab = ({
    sectionId,
    canManage,
    isStudent,
    showFeedback,
    refreshKey = 0,
    onSectionClosed = null,
}) => {
    const [gradebook, setGradebook] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');

    // Cierre oficial de actas (TEACHER / ADMIN)
    const [closeModalOpen, setCloseModalOpen] = useState(false);
    const [closingGrades, setClosingGrades] = useState(false);
    const [closeResult, setCloseResult] = useState(null);

    const fetchGradebook = useCallback(async () => {
        if (!sectionId) return;
        setLoading(true);
        setLoadError('');
        try {
            const { data } = await nautilusApi.get(
                `/classroom/sections/${sectionId}/gradebook`
            );
            setGradebook(data);
        } catch (err) {
            const msg = extractApiError(
                err,
                'No se pudo cargar la libreta de calificaciones de la sección.'
            );
            setLoadError(msg);
            showFeedback('error', msg);
        } finally {
            setLoading(false);
        }
    }, [sectionId, showFeedback]);

    useEffect(() => {
        setCloseResult(null);
        fetchGradebook();
    }, [fetchGradebook, refreshKey]);

    const students = gradebook?.students || [];
    const totalWeightPct = Number(gradebook?.totalWeightPct ?? 0);
    const isReadyToClose = Boolean(gradebook?.isReadyToClose);

    // Columnas de evaluaciones tomadas del primer registro de estudiantes
    const evaluationColumns = useMemo(() => {
        if (!students.length) return [];
        return students[0].grades || [];
    }, [students]);

    // Métricas globales para el docente / admin
    const sectionMetrics = useMemo(() => {
        const activeEnrolled = students.filter(
            (s) => String(s.enrollmentStatus).toUpperCase() === 'ENROLLED'
        ).length;
        const completedCount = students.filter(
            (s) => String(s.enrollmentStatus).toUpperCase() === 'COMPLETED'
        ).length;
        const passedCount = students.filter(
            (s) => String(s.projectedStatus).toUpperCase() === 'PASSED'
        ).length;
        const failedCount = students.length - passedCount;
        const avgGrade =
            students.length > 0
                ? (
                      students.reduce(
                          (acc, s) => acc + Number(s.accumulatedGrade || 0),
                          0
                      ) / students.length
                  ).toFixed(2)
                : '0.00';

        return {
            activeEnrolled,
            completedCount,
            passedCount,
            failedCount,
            avgGrade,
        };
    }, [students]);

    const canExecuteClose =
        canManage && isReadyToClose && sectionMetrics.activeEnrolled > 0;
    const isAlreadyFullyClosed =
        students.length > 0 && sectionMetrics.activeEnrolled === 0;

    const handleConfirmCloseGrades = async () => {
        setClosingGrades(true);
        try {
            const { data } = await nautilusApi.post(
                `/classroom/sections/${sectionId}/close-grades`
            );
            setCloseResult(data);
            setCloseModalOpen(false);
            showFeedback(
                'success',
                data?.message || 'Cierre oficial de actas completado exitosamente.'
            );
            await fetchGradebook();
            if (onSectionClosed) await onSectionClosed();
        } catch (err) {
            showFeedback(
                'error',
                extractApiError(err, 'No se pudo completar el cierre de actas.')
            );
        } finally {
            setClosingGrades(false);
        }
    };

    if (loading && !gradebook) {
        return (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
                <Loader2 size={26} className="animate-spin theme-text-accent" />
                <p className="text-xs uppercase tracking-widest theme-text-secondary">
                    Calculando libreta ponderada...
                </p>
            </div>
        );
    }

    if (loadError && !gradebook) {
        return (
            <div className="apple-card rounded-2xl p-10 text-center space-y-3 border border-rose-400/35 bg-rose-500/10">
                <AlertCircle size={30} className="mx-auto text-rose-300" />
                <p className="text-sm font-semibold theme-text-primary">
                    Libreta no disponible
                </p>
                <p className="text-xs theme-text-secondary max-w-md mx-auto">
                    {loadError}
                </p>
            </div>
        );
    }

    // =========================================================
    // VISTA ESTUDIANTE: MI LIBRETA INDIVIDUAL
    // =========================================================
    if (isStudent) {
        const myRow = students[0] || null;

        if (!myRow) {
            return (
                <div className="apple-card rounded-2xl p-10 text-center space-y-2">
                    <Award size={32} className="mx-auto theme-text-accent opacity-60" />
                    <p className="text-sm font-semibold theme-text-primary">
                        Sin calificaciones registradas
                    </p>
                    <p className="text-xs theme-text-secondary font-normal">
                        No se encontró tu registro en la libreta de esta sección.
                    </p>
                </div>
            );
        }

        const isCompleted =
            String(myRow.enrollmentStatus).toUpperCase() === 'COMPLETED';
        const isPassed =
            String(myRow.projectedStatus).toUpperCase() === 'PASSED';
        const grades = myRow.grades || [];

        return (
            <div className="space-y-6">
                {/* Encabezado */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-current/10">
                    <div>
                        <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2">
                            <Award size={19} className="theme-text-accent" />
                            <span>Mi Libreta de Calificaciones</span>
                        </h3>
                        <p className="text-xs theme-text-secondary font-normal mt-0.5">
                            Desglose ponderado en escala oficial UMC (01 a 20 pts, mínimo aprobatorio: 12 pts).
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={fetchGradebook}
                        className="apple-btn-glass px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer w-fit"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                        <span>Actualizar</span>
                    </button>
                </div>

                {/* Resumen de Nota */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="apple-card rounded-2xl p-5 space-y-1">
                        <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                            Acumulado Exacto
                        </p>
                        <p className="text-2xl font-semibold theme-text-primary">
                            {Number(myRow.accumulatedGrade || 0).toFixed(2)}{' '}
                            <span className="text-xs font-normal theme-text-secondary">
                                / 20 pts
                            </span>
                        </p>
                        <p className="text-[11px] theme-text-secondary font-normal">
                            Plan evaluado: {totalWeightPct}% / 100%
                        </p>
                    </div>

                    <div
                        className={`apple-card rounded-2xl p-5 space-y-1 border ${
                            isPassed
                                ? 'border-emerald-400/40 bg-emerald-500/10'
                                : 'border-rose-400/35 bg-rose-500/10'
                        }`}
                    >
                        <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                            {isCompleted ? 'Nota Definitiva' : 'Definitiva Proyectada'}
                        </p>
                        <p
                            className={`text-3xl font-semibold leading-none pt-1 ${
                                isPassed ? 'text-emerald-400' : 'text-rose-300'
                            }`}
                        >
                            {myRow.projectedFinalGrade}{' '}
                            <span className="text-sm font-normal theme-text-secondary">
                                / 20
                            </span>
                        </p>
                        <p
                            className={`text-[10px] uppercase tracking-widest font-semibold pt-1 ${
                                isPassed ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                        >
                            {isPassed ? 'Aprobada' : 'Reprobada'}
                        </p>
                    </div>

                    <div className="apple-card rounded-2xl p-5 flex flex-col justify-between gap-2">
                        <div>
                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                Estado del Acta
                            </p>
                            <p className="text-sm font-semibold theme-text-primary mt-1 flex items-center gap-1.5">
                                {isCompleted ? (
                                    <>
                                        <CheckCircle2 size={16} className="text-emerald-400" />
                                        <span>Acta Cerrada</span>
                                    </>
                                ) : (
                                    <>
                                        <TrendingUp size={16} className="theme-text-accent" />
                                        <span>Semestre en Curso</span>
                                    </>
                                )}
                            </p>
                        </div>

                        {isCompleted && (
                            <Link
                                to="/app/documentos"
                                className="apple-btn-primary px-3.5 py-2 rounded-xl text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5"
                            >
                                <FileText size={13} />
                                <span>Descargar UPE-011</span>
                            </Link>
                        )}
                    </div>
                </div>

                {/* Tabla de Desglose por Evaluación */}
                {grades.length === 0 ? (
                    <div className="glass-pill rounded-2xl p-8 text-center text-xs theme-text-secondary font-normal">
                        El docente aún no ha configurado evaluaciones en esta sección.
                    </div>
                ) : (
                    <div className="apple-card rounded-2xl overflow-hidden border border-current/10">
                        <div className="overflow-x-auto custom-scrollbar">
                            <table className="w-full text-left border-collapse text-xs min-w-[600px]">
                                <thead>
                                <tr className="glass-pill border-b border-current/10">
                                    <th className="px-5 py-3.5 text-[10px] uppercase tracking-widest theme-text-secondary">
                                        Evaluación
                                    </th>
                                    <th className="px-4 py-3.5 text-[10px] uppercase tracking-widest theme-text-secondary text-center">
                                        Peso
                                    </th>
                                    <th className="px-4 py-3.5 text-[10px] uppercase tracking-widest theme-text-secondary text-center">
                                        Calificación
                                    </th>
                                    <th className="px-5 py-3.5 text-[10px] uppercase tracking-widest theme-text-secondary text-right">
                                        Aporte Ponderado
                                    </th>
                                </tr>
                                </thead>
                                <tbody className="divide-y divide-current/10">
                                {grades.map((g) => (
                                    <tr
                                        key={g.assignmentId}
                                        className="hover:bg-current/5 transition-colors"
                                    >
                                        <td className="px-5 py-3.5 font-semibold theme-text-primary">
                                            {g.title}
                                        </td>
                                        <td className="px-4 py-3.5 text-center">
                                            <span className="glass-pill px-2.5 py-0.5 rounded-md theme-text-accent">
                                                {g.weightPct}%
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5 text-center">
                                            {g.score !== null && g.score !== undefined ? (
                                                <span className="font-semibold theme-text-primary">
                                                    {g.score} / {g.maxScore}
                                                </span>
                                            ) : (
                                                <span className="theme-text-secondary font-normal">
                                                    Pendiente
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-semibold theme-text-accent">
                                            +{Number(g.weightedPoints || 0).toFixed(2)} pts
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // =========================================================
    // VISTA DOCENTE / ADMIN: MATRIZ COMPLETA Y CIERRE DE ACTAS
    // =========================================================
    return (
        <div className="space-y-6">
            {/* Encabezado + Botón de Cierre */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-current/10">
                <div>
                    <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2">
                        <Award size={19} className="theme-text-accent" />
                        <span>Libreta de Calificaciones y Cierre de Actas</span>
                    </h3>
                    <p className="text-xs theme-text-secondary font-normal mt-0.5">
                        Cálculo ponderado en tiempo real sobre escala 01–20 (mínimo aprobatorio: 12 pts).
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                        type="button"
                        onClick={fetchGradebook}
                        className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                        title="Recargar libreta"
                    >
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                    </button>

                    {canManage && (
                        <button
                            type="button"
                            disabled={!canExecuteClose}
                            onClick={() => setCloseModalOpen(true)}
                            className="apple-btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            title={
                                isAlreadyFullyClosed
                                    ? 'Las actas de esta sección ya fueron cerradas'
                                    : !isReadyToClose
                                        ? `El plan suma ${totalWeightPct}%. Debe alcanzar exactamente 100% para cerrar actas.`
                                        : 'Consolidar notas definitivas en el historial académico'
                            }
                        >
                            {isAlreadyFullyClosed ? (
                                <>
                                    <CheckCircle2 size={15} />
                                    <span>Actas Cerradas</span>
                                </>
                            ) : (
                                <>
                                    <Lock size={15} />
                                    <span>Cerrar Actas ({sectionMetrics.activeEnrolled})</span>
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>

            {/* Banner de Estado de Ponderación / Cierre */}
            {!isReadyToClose && !isAlreadyFullyClosed && (
                <div className="apple-card border border-amber-400/35 bg-amber-500/10 rounded-2xl p-4 flex items-start gap-3 text-xs">
                    <AlertTriangle size={18} className="text-amber-300 shrink-0 mt-0.5" />
                    <div className="theme-text-primary leading-relaxed font-normal">
                        La ponderación actual del plan es de{' '}
                        <strong className="theme-text-accent">{totalWeightPct}%</strong>. El botón
                        de <strong>Cerrar Actas</strong> se habilitará automáticamente cuando las
                        evaluaciones de la sección sumen exactamente <strong>100%</strong>.
                    </div>
                </div>
            )}

            {isAlreadyFullyClosed && !closeResult && (
                <div className="apple-card border border-emerald-400/40 bg-emerald-500/10 rounded-2xl p-4 flex items-start gap-3 text-xs">
                    <ShieldCheck size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                    <div className="theme-text-primary leading-relaxed font-normal">
                        <strong>Actas oficiales consolidadas:</strong> todos los estudiantes de esta
                        sección pasaron a estado <strong>COMPLETED</strong> y sus notas definitivas
                        ya se encuentran registradas en su historial académico (UPE-011).
                    </div>
                </div>
            )}

            {/* Resumen Inmediato tras Ejecutar POST /close-grades */}
            {closeResult && (
                <div className="apple-card border border-emerald-400/45 bg-emerald-500/10 rounded-2xl p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-emerald-300">
                            <GraduationCap size={20} />
                            <div>
                                <h4 className="text-xs font-semibold uppercase tracking-wider">
                                    {closeResult.message}
                                </h4>
                                <p className="text-[11px] theme-text-secondary font-normal mt-0.5">
                                    {closeResult.subject} · Período {closeResult.academicTerm}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setCloseResult(null)}
                            className="apple-btn-glass w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                        >
                            <X size={14} />
                        </button>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="glass-pill p-3 rounded-xl text-center">
                            <p className="text-[10px] uppercase tracking-wider theme-text-secondary">
                                Cerrados
                            </p>
                            <p className="text-lg font-semibold theme-text-primary mt-0.5">
                                {closeResult.summary?.totalClosed ?? 0}
                            </p>
                        </div>
                        <div className="glass-pill p-3 rounded-xl text-center">
                            <p className="text-[10px] uppercase tracking-wider text-emerald-300">
                                Aprobados
                            </p>
                            <p className="text-lg font-semibold text-emerald-400 mt-0.5">
                                {closeResult.summary?.passed ?? 0}
                            </p>
                        </div>
                        <div className="glass-pill p-3 rounded-xl text-center">
                            <p className="text-[10px] uppercase tracking-wider text-rose-300">
                                Reprobados
                            </p>
                            <p className="text-lg font-semibold text-rose-300 mt-0.5">
                                {closeResult.summary?.failed ?? 0}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Indicadores Rápidos */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="apple-card p-4 rounded-2xl">
                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                        Ponderación
                    </p>
                    <p
                        className={`text-xl font-semibold mt-1 ${
                            isReadyToClose ? 'text-emerald-400' : 'theme-text-accent'
                        }`}
                    >
                        {totalWeightPct}%
                    </p>
                </div>

                <div className="apple-card p-4 rounded-2xl">
                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                        Estudiantes
                    </p>
                    <p className="text-xl font-semibold theme-text-primary mt-1">
                        {students.length}
                    </p>
                </div>

                <div className="apple-card p-4 rounded-2xl">
                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                        Aprob. / Reprob.
                    </p>
                    <p className="text-xl font-semibold mt-1">
                        <span className="text-emerald-400">{sectionMetrics.passedCount}</span>
                        <span className="theme-text-secondary text-sm mx-1.5">/</span>
                        <span className="text-rose-300">{sectionMetrics.failedCount}</span>
                    </p>
                </div>

                <div className="apple-card p-4 rounded-2xl">
                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                        Promedio Sección
                    </p>
                    <p className="text-xl font-semibold theme-text-accent mt-1">
                        {sectionMetrics.avgGrade}{' '}
                        <span className="text-xs font-normal theme-text-secondary">/ 20</span>
                    </p>
                </div>
            </div>

            {/* Matriz de Calificaciones */}
            {students.length === 0 ? (
                <div className="apple-card rounded-2xl p-10 text-center space-y-2">
                    <Users size={34} className="mx-auto theme-text-accent opacity-60" />
                    <p className="text-sm font-semibold theme-text-primary">
                        No hay estudiantes inscritos en esta sección
                    </p>
                    <p className="text-xs theme-text-secondary font-normal">
                        Cuando los estudiantes formalicen su inscripción, aparecerán listados aquí en orden alfabético.
                    </p>
                </div>
            ) : (
                <div className="apple-card rounded-2xl overflow-hidden border border-current/10">
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                            <thead>
                            <tr className="glass-pill border-b border-current/10">
                                <th className="px-5 py-4 text-[10px] uppercase tracking-widest theme-text-secondary">
                                    Estudiante
                                </th>
                                {evaluationColumns.map((col) => (
                                    <th
                                        key={col.assignmentId}
                                        className="px-3.5 py-4 text-[10px] uppercase tracking-wider theme-text-secondary text-center max-w-[140px]"
                                        title={`${col.title} (${col.weightPct}% · Máx ${col.maxScore})`}
                                    >
                                        <span className="block truncate theme-text-primary">
                                            {col.title}
                                        </span>
                                        <span className="text-[9px] theme-text-accent font-normal">
                                            {col.weightPct}% · /{col.maxScore}
                                        </span>
                                    </th>
                                ))}
                                <th className="px-4 py-4 text-[10px] uppercase tracking-widest theme-text-secondary text-center">
                                    Acum.
                                </th>
                                <th className="px-4 py-4 text-[10px] uppercase tracking-widest theme-text-secondary text-center">
                                    Final
                                </th>
                                <th className="px-5 py-4 text-[10px] uppercase tracking-widest theme-text-secondary text-right">
                                    Estatus
                                </th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-current/10">
                            {students.map((row) => {
                                const fullName = `${row.student?.lastName || ''}, ${
                                    row.student?.firstName || ''
                                }`.trim();
                                const passed =
                                    String(row.projectedStatus).toUpperCase() === 'PASSED';
                                const completed =
                                    String(row.enrollmentStatus).toUpperCase() === 'COMPLETED';

                                return (
                                    <tr
                                        key={row.student?.id}
                                        className="hover:bg-current/5 transition-colors"
                                    >
                                        <td className="px-5 py-3.5 whitespace-nowrap">
                                            <p className="font-semibold theme-text-primary leading-tight">
                                                {fullName}
                                            </p>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <span className="text-[10px] theme-text-secondary font-normal">
                                                    C.I. {row.student?.nationalId}
                                                </span>
                                                {completed && (
                                                    <span className="text-[9px] uppercase tracking-wider text-emerald-400">
                                                        · Cerrada
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {(row.grades || []).map((g) => (
                                            <td
                                                key={g.assignmentId}
                                                className="px-3.5 py-3.5 text-center whitespace-nowrap"
                                            >
                                                {g.score !== null && g.score !== undefined ? (
                                                    <div>
                                                        <span className="font-semibold theme-text-primary">
                                                            {g.score}
                                                        </span>
                                                        <span className="block text-[9px] theme-text-secondary font-normal">
                                                            +{Number(g.weightedPoints || 0).toFixed(2)}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="theme-text-secondary opacity-50">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                        ))}

                                        <td className="px-4 py-3.5 text-center font-normal theme-text-secondary whitespace-nowrap">
                                            {Number(row.accumulatedGrade || 0).toFixed(2)}
                                        </td>

                                        <td className="px-4 py-3.5 text-center whitespace-nowrap">
                                            <span
                                                className={`text-sm font-semibold ${
                                                    passed ? 'text-emerald-400' : 'text-rose-300'
                                                }`}
                                            >
                                                {row.projectedFinalGrade}
                                            </span>
                                        </td>

                                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                            <span
                                                className={`glass-pill text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full ${
                                                    passed
                                                        ? 'text-emerald-400 border border-emerald-400/35'
                                                        : 'text-rose-300 border border-rose-400/35'
                                                }`}
                                            >
                                                {passed ? 'Aprobada' : 'Reprobada'}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* MODAL PORTALIZADO DE CONFIRMACIÓN DE CIERRE OFICIAL DE ACTAS */}
            {closeModalOpen &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-center justify-center p-4"
                        onClick={() => !closingGrades && setCloseModalOpen(false)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-lg p-6 md:p-8 space-y-5"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <span className="text-[10px] uppercase tracking-[0.2em] text-amber-300 block mb-1">
                                        Cierre Definitivo de Actas
                                    </span>
                                    <h3 className="text-xl font-semibold theme-text-primary">
                                        ¿Consolidar notas oficiales?
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    disabled={closingGrades}
                                    onClick={() => setCloseModalOpen(false)}
                                    className="apple-btn-glass w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="apple-card border border-amber-400/35 bg-amber-500/10 p-4 rounded-2xl flex items-start gap-3 text-xs theme-text-primary leading-relaxed font-normal">
                                <AlertTriangle
                                    size={18}
                                    className="text-amber-300 shrink-0 mt-0.5"
                                />
                                <div className="space-y-1.5">
                                    <p>
                                        Se cerrarán oficialmente{' '}
                                        <strong>{sectionMetrics.activeEnrolled}</strong>{' '}
                                        {sectionMetrics.activeEnrolled === 1
                                            ? 'estudiante activo'
                                            : 'estudiantes activos'}{' '}
                                        en{' '}
                                        <strong>
                                            {gradebook?.section?.subject?.code} (Sec.{' '}
                                            {gradebook?.section?.code})
                                        </strong>
                                        .
                                    </p>
                                    <p>
                                        Toda evaluación sin entregar o sin calificar computará como{' '}
                                        <strong>0</strong>. Las notas finales redondeadas se guardarán
                                        en <strong>AcademicRecord</strong> (PASSED / FAILED),
                                        aparecerán en la Constancia de Calificaciones (UPE-011) y las
                                        inscripciones pasarán a estado <strong>COMPLETED</strong>.
                                    </p>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-1">
                                <button
                                    type="button"
                                    disabled={closingGrades}
                                    onClick={() => setCloseModalOpen(false)}
                                    className="apple-btn-glass flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    disabled={closingGrades}
                                    onClick={handleConfirmCloseGrades}
                                    className="apple-btn-primary flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {closingGrades ? (
                                        <Loader2 size={15} className="animate-spin" />
                                    ) : (
                                        <Lock size={15} />
                                    )}
                                    <span>
                                        {closingGrades ? 'Cerrando actas...' : 'Confirmar Cierre'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default GradebookTab;
