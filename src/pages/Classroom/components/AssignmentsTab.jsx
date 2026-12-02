import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    ClipboardList,
    Plus,
    Edit3,
    Trash2,
    UploadCloud,
    Paperclip,
    Calendar,
    Clock,
    CheckCircle2,
    AlertCircle,
    Users,
    Eye,
    RefreshCw,
    Award,
    Mic,
    Image as ImageIcon,
    Loader2,
    X,
} from 'lucide-react';
import nautilusApi, { resolveMediaUrl, extractApiError } from '../../../api/nautilusApi';
import MediaAttachmentList, {
    CLASSROOM_FILE_ACCEPT,
    formatFileSize,
    formatDuration,
    validateClassroomFiles,
} from './MediaAttachmentList';

const EMPTY_ASSIGNMENT_FORM = {
    title: '',
    description: '',
    dueDate: '',
    maxScore: 20,
    weightPct: 10,
};

const toDateTimeLocalValue = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
        date.getHours()
    )}:${pad(date.getMinutes())}`;
};

const formatDateTime = (isoString) => {
    if (!isoString) return 'Sin fecha';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('es-VE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const isPastDue = (isoString) => {
    if (!isoString) return false;
    const date = new Date(isoString);
    return !Number.isNaN(date.getTime()) && new Date() > date;
};

const FeedbackPreviewCard = ({ feedback, maxScore }) => {
    if (!feedback) return null;

    const voiceUrl = resolveMediaUrl(feedback.voiceNoteMediaAsset?.fileUrl);
    const annotatedUrl = resolveMediaUrl(feedback.annotatedImageMediaAsset?.fileUrl);
    const voiceDuration = formatDuration(feedback.voiceNoteMediaAsset?.durationSec);

    return (
        <div className="mt-4 apple-card border border-emerald-400/35 bg-emerald-500/10 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-400">
                    <Award size={16} />
                    <span className="text-[11px] uppercase tracking-widest font-semibold">
                        Retroalimentación Docente
                    </span>
                </div>
                <span className="glass-pill px-3 py-1 rounded-full text-xs font-semibold text-emerald-300">
                    {feedback.score} / {maxScore} pts
                </span>
            </div>

            {feedback.textComment && (
                <p className="text-xs theme-text-primary font-normal leading-relaxed whitespace-pre-line">
                    {feedback.textComment}
                </p>
            )}

            {voiceUrl && (
                <div className="glass-pill rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] theme-text-secondary">
                        <span className="flex items-center gap-1.5 theme-text-accent font-semibold">
                            <Mic size={13} /> Nota de voz del docente
                        </span>
                        {voiceDuration && <span>{voiceDuration}</span>}
                    </div>
                    <audio controls preload="metadata" src={voiceUrl} className="w-full h-9" />
                </div>
            )}

            {annotatedUrl && (
                <div className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                        <ImageIcon size={12} className="theme-text-accent" />
                        <span>Corrección visual anotada</span>
                    </p>
                    <MediaAttachmentList attachments={[feedback.annotatedImageMediaAsset]} compact />
                </div>
            )}
        </div>
    );
};

const AssignmentsTab = ({
    sectionId,
    canManage,
    isStudent,
    showFeedback,
    onAssignmentsCountChange,
    onOpenGradingModal = null,
}) => {
    const [assignments, setAssignments] = useState([]);
    const [totalWeightPct, setTotalWeightPct] = useState(0);
    const [remainingWeightPct, setRemainingWeightPct] = useState(100);
    const [loading, setLoading] = useState(false);

    // Modal Crear / Editar Evaluación (Docente / Admin)
    const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
    const [editingAssignment, setEditingAssignment] = useState(null);
    const [assignmentForm, setAssignmentForm] = useState(EMPTY_ASSIGNMENT_FORM);
    const [savingAssignment, setSavingAssignment] = useState(false);
    const [deletingAssignmentId, setDeletingAssignmentId] = useState(null);

    // Modal Enviar Entrega (Estudiante)
    const [submitModalAssignment, setSubmitModalAssignment] = useState(null);
    const [submissionComment, setSubmissionComment] = useState('');
    const [submissionFiles, setSubmissionFiles] = useState([]);
    const [submittingWork, setSubmittingWork] = useState(false);
    const [withdrawingAssignmentId, setWithdrawingAssignmentId] = useState(null);

    // Modal Revisar Entregas Recibidas (Docente / Admin)
    const [reviewAssignment, setReviewAssignment] = useState(null);
    const [submissionsList, setSubmissionsList] = useState([]);
    const [loadingSubmissions, setLoadingSubmissions] = useState(false);

    const studentFileInputRef = useRef(null);
    const onAssignmentsCountChangeRef = useRef(onAssignmentsCountChange);

    useEffect(() => {
        onAssignmentsCountChangeRef.current = onAssignmentsCountChange;
    }, [onAssignmentsCountChange]);

    const fetchAssignments = useCallback(async () => {
        if (!sectionId) return;
        setLoading(true);
        try {
            const { data } = await nautilusApi.get(
                `/classroom/sections/${sectionId}/assignments`
            );
            const items = Array.isArray(data?.data) ? data.data : [];
            setAssignments(items);
            setTotalWeightPct(Number(data?.totalWeightPct ?? 0));
            setRemainingWeightPct(Number(data?.remainingWeightPct ?? 100));
            if (onAssignmentsCountChangeRef.current) {
                onAssignmentsCountChangeRef.current(items.length);
            }
        } catch (err) {
            showFeedback(
                'error',
                extractApiError(err, 'No se pudo cargar el plan de evaluación de la sección.')
            );
        } finally {
            setLoading(false);
        }
    }, [sectionId, showFeedback]);

    useEffect(() => {
        fetchAssignments();
    }, [fetchAssignments]);

    // --- GESTIÓN DE EVALUACIONES (TEACHER / ADMIN) ---

    const openCreateAssignmentModal = () => {
        setEditingAssignment(null);
        setAssignmentForm({
            ...EMPTY_ASSIGNMENT_FORM,
            weightPct: Math.min(20, Math.max(1, remainingWeightPct || 10)),
        });
        setAssignmentModalOpen(true);
    };

    const openEditAssignmentModal = (assignment) => {
        setEditingAssignment(assignment);
        setAssignmentForm({
            title: assignment.title || '',
            description: assignment.description || '',
            dueDate: toDateTimeLocalValue(assignment.dueDate),
            maxScore: assignment.maxScore ?? 20,
            weightPct: assignment.weightPct ?? 10,
        });
        setAssignmentModalOpen(true);
    };

    const handleSaveAssignment = async (e) => {
        e.preventDefault();

        const title = assignmentForm.title.trim();
        const description = assignmentForm.description.trim();
        const weightPct = Number(assignmentForm.weightPct);
        const maxScore = Number(assignmentForm.maxScore);

        if (!title || !description || !assignmentForm.dueDate) {
            showFeedback('error', 'Título, instrucciones y fecha límite son obligatorios.');
            return;
        }
        if (Number.isNaN(weightPct) || weightPct < 1 || weightPct > 100) {
            showFeedback('error', 'La ponderación debe estar entre 1% y 100%.');
            return;
        }
        if (Number.isNaN(maxScore) || maxScore < 1 || maxScore > 20) {
            showFeedback('error', 'La escala máxima debe estar entre 1 y 20 puntos.');
            return;
        }

        const availableForThis = editingAssignment
            ? remainingWeightPct + Number(editingAssignment.weightPct || 0)
            : remainingWeightPct;

        if (weightPct > availableForThis) {
            showFeedback(
                'error',
                `La ponderación supera el 100%. Disponible en esta sección: ${availableForThis}%.`
            );
            return;
        }

        const payload = {
            title,
            description,
            dueDate: new Date(assignmentForm.dueDate).toISOString(),
            maxScore,
            weightPct,
        };

        setSavingAssignment(true);
        try {
            if (editingAssignment) {
                await nautilusApi.patch(
                    `/classroom/sections/${sectionId}/assignments/${editingAssignment.id}`,
                    payload
                );
                showFeedback('success', `Evaluación "${title}" actualizada correctamente.`);
            } else {
                await nautilusApi.post(
                    `/classroom/sections/${sectionId}/assignments`,
                    payload
                );
                showFeedback('success', `Evaluación "${title}" creada (${weightPct}%).`);
            }
            setAssignmentModalOpen(false);
            await fetchAssignments();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo guardar la evaluación.'));
        } finally {
            setSavingAssignment(false);
        }
    };

    const handleDeleteAssignment = async (assignment) => {
        const confirmed = window.confirm(
            `¿Eliminar la evaluación "${assignment.title}" (${assignment.weightPct}%)?\n\nSe borrarán en cascada todas las entregas de estudiantes y sus archivos asociados.`
        );
        if (!confirmed) return;

        setDeletingAssignmentId(assignment.id);
        try {
            await nautilusApi.delete(
                `/classroom/sections/${sectionId}/assignments/${assignment.id}`
            );
            showFeedback('success', `Evaluación #${assignment.id} eliminada exitosamente.`);
            await fetchAssignments();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo eliminar la evaluación.'));
        } finally {
            setDeletingAssignmentId(null);
        }
    };

    const loadSubmissionsForReview = useCallback(
        async (assignment) => {
            setReviewAssignment(assignment);
            setLoadingSubmissions(true);
            setSubmissionsList([]);
            try {
                const { data } = await nautilusApi.get(
                    `/classroom/sections/${sectionId}/assignments/${assignment.id}/submissions`
                );
                setSubmissionsList(Array.isArray(data) ? data : []);
            } catch (err) {
                showFeedback(
                    'error',
                    extractApiError(err, 'No se pudieron cargar las entregas de esta evaluación.')
                );
            } finally {
                setLoadingSubmissions(false);
            }
        },
        [sectionId, showFeedback]
    );

    // --- ENTREGAS DEL ESTUDIANTE (STUDENT) ---

    const openSubmitModal = (assignment) => {
        setSubmitModalAssignment(assignment);
        setSubmissionComment('');
        setSubmissionFiles([]);
        if (studentFileInputRef.current) studentFileInputRef.current.value = '';
    };

    const handleAddStudentFiles = (e) => {
        const { valid, errors } = validateClassroomFiles(e.target.files, submissionFiles, 5);
        if (errors.length > 0) {
            showFeedback('error', errors[0]);
        }
        if (valid.length > 0) {
            setSubmissionFiles((prev) => [...prev, ...valid]);
        }
        e.target.value = '';
    };

    const handleRemoveStudentFile = (idx) => {
        setSubmissionFiles((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSendSubmission = async (e) => {
        e.preventDefault();
        if (!submitModalAssignment) return;

        const cleanComment = submissionComment.trim();
        if (!cleanComment && submissionFiles.length === 0) {
            showFeedback('error', 'Debes incluir al menos un comentario o un archivo adjunto.');
            return;
        }

        const formData = new FormData();
        if (cleanComment) formData.append('comment', cleanComment);
        submissionFiles.forEach((file) => formData.append('files', file));

        setSubmittingWork(true);
        try {
            await nautilusApi.post(
                `/classroom/sections/${sectionId}/assignments/${submitModalAssignment.id}/submissions`,
                formData,
                { headers: { 'Content-Type': 'multipart/form-data' } }
            );
            showFeedback(
                'success',
                `Entrega enviada correctamente para "${submitModalAssignment.title}".`
            );
            setSubmitModalAssignment(null);
            setSubmissionFiles([]);
            setSubmissionComment('');
            await fetchAssignments();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo enviar tu entrega.'));
        } finally {
            setSubmittingWork(false);
        }
    };

    const handleWithdrawSubmission = async (assignment) => {
        const confirmed = window.confirm(
            `¿Retirar tu entrega de "${assignment.title}"?\n\nPodrás volver a enviar una versión corregida siempre que no haya vencido la fecha límite.`
        );
        if (!confirmed) return;

        setWithdrawingAssignmentId(assignment.id);
        try {
            await nautilusApi.delete(
                `/classroom/sections/${sectionId}/assignments/${assignment.id}/submissions/me`
            );
            showFeedback('success', 'Entrega retirada exitosamente. Ya puedes reenviar si lo deseas.');
            await fetchAssignments();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo retirar tu entrega.'));
        } finally {
            setWithdrawingAssignmentId(null);
        }
    };

    const weightProgressPct = Math.min(100, Math.max(0, totalWeightPct));
    const isPlanComplete = totalWeightPct === 100;

    return (
        <div className="space-y-5">
            {/* Encabezado y Barra de Ponderación */}
            <div className="space-y-4 pb-4 border-b border-current/10">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2">
                            <ClipboardList size={19} className="theme-text-accent" />
                            <span>Plan de Evaluación y Entregas</span>
                        </h3>
                        <p className="text-xs theme-text-secondary font-normal mt-0.5">
                            {canManage
                                ? 'Define las actividades evaluativas hasta alcanzar exactamente el 100% y revisa las entregas recibidas.'
                                : 'Consulta fechas límite, envía tus trabajos y revisa tus calificaciones y retroalimentación.'}
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={fetchAssignments}
                            className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                            title="Actualizar evaluaciones"
                        >
                            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                        </button>

                        {canManage && (
                            <button
                                type="button"
                                disabled={remainingWeightPct <= 0}
                                onClick={openCreateAssignmentModal}
                                className="apple-btn-primary px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                title={
                                    remainingWeightPct <= 0
                                        ? 'El plan ya alcanzó el 100%'
                                        : 'Crear nueva evaluación'
                                }
                            >
                                <Plus size={15} />
                                <span>Nueva Evaluación</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Barra de Ponderación Total */}
                <div className="glass-pill rounded-2xl p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] uppercase tracking-wider theme-text-secondary">
                            Ponderación Configurada
                        </span>
                        <div className="flex items-center gap-3">
                            <span
                                className={`font-semibold ${
                                    isPlanComplete ? 'text-emerald-400' : 'theme-text-accent'
                                }`}
                            >
                                {totalWeightPct}% / 100%
                            </span>
                            {remainingWeightPct > 0 && (
                                <span className="text-[11px] theme-text-secondary font-normal">
                                    ({remainingWeightPct}% disponible)
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-current/10 overflow-hidden">
                        <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                                width: `${weightProgressPct}%`,
                                background: isPlanComplete
                                    ? 'linear-gradient(90deg, #059669, #34d399)'
                                    : 'linear-gradient(90deg, #3B507D, #E7E2CE)',
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Listado de Evaluaciones */}
            {loading ? (
                <div className="py-14 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={24} className="animate-spin theme-text-accent" />
                    <p className="text-xs uppercase tracking-widest theme-text-secondary">
                        Cargando evaluaciones...
                    </p>
                </div>
            ) : assignments.length === 0 ? (
                <div className="apple-card rounded-2xl p-10 text-center space-y-3">
                    <ClipboardList size={34} className="mx-auto theme-text-accent opacity-60" />
                    <p className="text-sm font-semibold theme-text-primary">
                        No hay evaluaciones registradas todavía
                    </p>
                    <p className="text-xs theme-text-secondary font-normal max-w-md mx-auto">
                        {canManage
                            ? 'Crea la primera actividad del plan de evaluación indicando su fecha límite y peso porcentual.'
                            : 'Cuando el docente publique el plan de evaluación de esta cátedra, aparecerá aquí.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {assignments.map((assignment) => {
                        const expired = isPastDue(assignment.dueDate);
                        const mySub = assignment.mySubmission || null;
                        const feedback = mySub?.teacherFeedback || null;
                        const submissionsCount = assignment._count?.submissions ?? 0;

                        let studentBadge = null;
                        if (isStudent) {
                            if (feedback) {
                                studentBadge = {
                                    label: `Calificada · ${feedback.score}/${assignment.maxScore}`,
                                    className: 'text-emerald-400 border border-emerald-400/35',
                                    icon: CheckCircle2,
                                };
                            } else if (mySub) {
                                studentBadge = {
                                    label: 'Entregada · En revisión',
                                    className: 'theme-text-accent border border-current/25',
                                    icon: Clock,
                                };
                            } else if (expired) {
                                studentBadge = {
                                    label: 'Plazo vencido',
                                    className: 'text-rose-300 border border-rose-400/35',
                                    icon: AlertCircle,
                                };
                            } else {
                                studentBadge = {
                                    label: 'Pendiente de entrega',
                                    className: 'text-amber-300 border border-amber-400/35',
                                    icon: AlertCircle,
                                };
                            }
                        }

                        const BadgeIcon = studentBadge?.icon;

                        return (
                            <div
                                key={assignment.id}
                                className="apple-card rounded-2xl p-5 md:p-6 space-y-4 border border-current/10"
                            >
                                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                    <div className="space-y-2 flex-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="glass-pill text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-md theme-text-accent font-semibold">
                                                Valor: {assignment.weightPct}%
                                            </span>
                                            <span className="glass-pill text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md theme-text-secondary">
                                                Escala: {assignment.maxScore} pts
                                            </span>
                                            {studentBadge && BadgeIcon && (
                                                <span
                                                    className={`glass-pill text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 ${studentBadge.className}`}
                                                >
                                                    <BadgeIcon size={12} />
                                                    <span>{studentBadge.label}</span>
                                                </span>
                                            )}
                                            {canManage && (
                                                <span className="glass-pill text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-md theme-text-primary inline-flex items-center gap-1.5">
                                                    <Users size={12} className="theme-text-accent" />
                                                    <span>
                                                        {submissionsCount}{' '}
                                                        {submissionsCount === 1
                                                            ? 'entrega'
                                                            : 'entregas'}
                                                    </span>
                                                </span>
                                            )}
                                        </div>

                                        <h4 className="text-base font-semibold theme-text-primary leading-snug">
                                            {assignment.title}
                                        </h4>

                                        <p className="text-xs sm:text-sm theme-text-secondary font-normal leading-relaxed whitespace-pre-line">
                                            {assignment.description}
                                        </p>

                                        <p
                                            className={`text-xs flex items-center gap-1.5 pt-1 ${
                                                expired ? 'text-rose-300' : 'theme-text-secondary'
                                            }`}
                                        >
                                            <Calendar size={13} className="theme-text-accent shrink-0" />
                                            <span>
                                                Fecha límite:{' '}
                                                <strong className="theme-text-primary">
                                                    {formatDateTime(assignment.dueDate)}
                                                </strong>
                                                {expired ? ' (Cerrada)' : ''}
                                            </span>
                                        </p>
                                    </div>

                                    {/* Acciones según Rol */}
                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {canManage && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        loadSubmissionsForReview(assignment)
                                                    }
                                                    className="apple-btn-primary px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                                                >
                                                    <Eye size={14} />
                                                    <span>Ver Entregas ({submissionsCount})</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openEditAssignmentModal(assignment)
                                                    }
                                                    className="apple-btn-glass p-2.5 rounded-xl theme-text-primary cursor-pointer"
                                                    title="Editar evaluación"
                                                >
                                                    <Edit3 size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={deletingAssignmentId === assignment.id}
                                                    onClick={() =>
                                                        handleDeleteAssignment(assignment)
                                                    }
                                                    className="apple-btn-glass p-2.5 rounded-xl text-rose-300 cursor-pointer disabled:opacity-50"
                                                    title="Eliminar evaluación"
                                                >
                                                    {deletingAssignmentId === assignment.id ? (
                                                        <Loader2 size={15} className="animate-spin" />
                                                    ) : (
                                                        <Trash2 size={15} />
                                                    )}
                                                </button>
                                            </>
                                        )}

                                        {isStudent && !mySub && !expired && (
                                            <button
                                                type="button"
                                                onClick={() => openSubmitModal(assignment)}
                                                className="apple-btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                                            >
                                                <UploadCloud size={15} />
                                                <span>Enviar Entrega</span>
                                            </button>
                                        )}

                                        {isStudent && mySub && !feedback && !expired && (
                                            <button
                                                type="button"
                                                disabled={withdrawingAssignmentId === assignment.id}
                                                onClick={() => handleWithdrawSubmission(assignment)}
                                                className="apple-btn-glass px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider text-rose-300 border border-rose-400/25 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                            >
                                                {withdrawingAssignmentId === assignment.id ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <Trash2 size={14} />
                                                )}
                                                <span>Retirar Entrega</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Detalle de Mi Entrega (Estudiante) */}
                                {isStudent && mySub && (
                                    <div className="pt-4 border-t border-current/10 space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                            <span className="uppercase tracking-widest theme-text-accent font-semibold">
                                                Tu entrega registrada
                                            </span>
                                            <span className="theme-text-secondary font-normal">
                                                Enviada el {formatDateTime(mySub.submittedAt)}
                                            </span>
                                        </div>

                                        {mySub.comment && (
                                            <p className="glass-pill px-4 py-3 rounded-xl text-xs theme-text-primary font-normal leading-relaxed whitespace-pre-line">
                                                {mySub.comment}
                                            </p>
                                        )}

                                        {mySub.submissionAttachments?.length > 0 && (
                                            <MediaAttachmentList
                                                attachments={mySub.submissionAttachments}
                                                compact
                                            />
                                        )}

                                        <FeedbackPreviewCard
                                            feedback={feedback}
                                            maxScore={assignment.maxScore}
                                        />
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* MODAL PORTALIZADO: CREAR / EDITAR EVALUACIÓN (DOCENTE / ADMIN) */}
            {assignmentModalOpen &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-center justify-center p-4"
                        onClick={() => !savingAssignment && setAssignmentModalOpen(false)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                                <div>
                                    <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                        Plan de Evaluación · Disponible:{' '}
                                        {editingAssignment
                                            ? remainingWeightPct +
                                              Number(editingAssignment.weightPct || 0)
                                            : remainingWeightPct}
                                        %
                                    </span>
                                    <h3 className="text-2xl font-semibold theme-text-primary">
                                        {editingAssignment ? 'Editar Evaluación' : 'Nueva Evaluación'}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    disabled={savingAssignment}
                                    onClick={() => setAssignmentModalOpen(false)}
                                    className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form
                                onSubmit={handleSaveAssignment}
                                className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                            >
                                <div>
                                    <div className="flex justify-between items-center mb-1.5">
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1">
                                            Título de la Actividad *
                                        </label>
                                        <span className="text-[10px] theme-text-secondary">
                                            {assignmentForm.title.length} / 180
                                        </span>
                                    </div>
                                    <input
                                        type="text"
                                        required
                                        maxLength={180}
                                        placeholder="Ej: Práctica 1 — Procesamiento de Audio y Video"
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={assignmentForm.title}
                                        onChange={(e) =>
                                            setAssignmentForm({
                                                ...assignmentForm,
                                                title: e.target.value,
                                            })
                                        }
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Instrucciones y Criterios *
                                    </label>
                                    <textarea
                                        required
                                        rows={4}
                                        placeholder="Detalla qué deben entregar los estudiantes y los criterios de evaluación..."
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs font-normal leading-relaxed resize-y"
                                        value={assignmentForm.description}
                                        onChange={(e) =>
                                            setAssignmentForm({
                                                ...assignmentForm,
                                                description: e.target.value,
                                            })
                                        }
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="sm:col-span-1">
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Ponderación (%) *
                                        </label>
                                        <input
                                            type="number"
                                            required
                                            min={1}
                                            max={100}
                                            step="0.5"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                            value={assignmentForm.weightPct}
                                            onChange={(e) =>
                                                setAssignmentForm({
                                                    ...assignmentForm,
                                                    weightPct: e.target.value,
                                                })
                                            }
                                        />
                                    </div>

                                    <div className="sm:col-span-1">
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Nota Máxima *
                                        </label>
                                        <input
                                            type="number"
                                            required
                                            min={1}
                                            max={20}
                                            step="0.5"
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                            value={assignmentForm.maxScore}
                                            onChange={(e) =>
                                                setAssignmentForm({
                                                    ...assignmentForm,
                                                    maxScore: e.target.value,
                                                })
                                            }
                                        />
                                    </div>

                                    <div className="sm:col-span-1">
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                            Fecha Límite *
                                        </label>
                                        <input
                                            type="datetime-local"
                                            required
                                            className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                            value={assignmentForm.dueDate}
                                            onChange={(e) =>
                                                setAssignmentForm({
                                                    ...assignmentForm,
                                                    dueDate: e.target.value,
                                                })
                                            }
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={savingAssignment}
                                    className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {savingAssignment && (
                                        <Loader2 size={16} className="animate-spin" />
                                    )}
                                    <span>
                                        {savingAssignment
                                            ? 'Guardando...'
                                            : editingAssignment
                                                ? 'Guardar Cambios'
                                                : 'Crear Evaluación'}
                                    </span>
                                </button>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}

            {/* MODAL PORTALIZADO: ENVIAR ENTREGA (ESTUDIANTE) */}
            {submitModalAssignment &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-center justify-center p-4"
                        onClick={() => !submittingWork && setSubmitModalAssignment(null)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-xl overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                                <div className="min-w-0 pr-3">
                                    <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                        Nueva Entrega · Valor {submitModalAssignment.weightPct}%
                                    </span>
                                    <h3 className="text-xl font-semibold theme-text-primary truncate">
                                        {submitModalAssignment.title}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    disabled={submittingWork}
                                    onClick={() => setSubmitModalAssignment(null)}
                                    className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form
                                onSubmit={handleSendSubmission}
                                className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                            >
                                <div>
                                    <div className="flex justify-between items-center mb-1.5">
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1">
                                            Comentario o Enlace (Opcional si subes archivos)
                                        </label>
                                        <span className="text-[10px] theme-text-secondary">
                                            {submissionComment.length} / 2000
                                        </span>
                                    </div>
                                    <textarea
                                        rows={4}
                                        maxLength={2000}
                                        placeholder="Describe tu trabajo o pega enlaces relevantes (GitHub, Drive, etc.)..."
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs font-normal leading-relaxed resize-y"
                                        value={submissionComment}
                                        onChange={(e) => setSubmissionComment(e.target.value)}
                                    />
                                </div>

                                <div className="space-y-3">
                                    <div className="flex justify-between items-center">
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1">
                                            Archivos Adjuntos (Máx. 5)
                                        </label>
                                        <span className="text-[10px] theme-text-accent">
                                            {submissionFiles.length} / 5
                                        </span>
                                    </div>

                                    {submissionFiles.length < 5 && (
                                        <label className="apple-card border border-dashed border-current/25 rounded-2xl p-5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer hover:border-current/50 transition-colors">
                                            <UploadCloud size={24} className="theme-text-accent" />
                                            <span className="text-xs font-semibold theme-text-primary">
                                                Haz clic para adjuntar PDF, imágenes, audio o video
                                            </span>
                                            <span className="text-[10px] theme-text-secondary font-normal">
                                                Imágenes ≤ 5 MB · PDF/Audio ≤ 15 MB · Video ≤ 50 MB
                                            </span>
                                            <input
                                                ref={studentFileInputRef}
                                                type="file"
                                                multiple
                                                accept={CLASSROOM_FILE_ACCEPT}
                                                className="hidden"
                                                onChange={handleAddStudentFiles}
                                            />
                                        </label>
                                    )}

                                    {submissionFiles.length > 0 && (
                                        <ul className="space-y-2">
                                            {submissionFiles.map((file, idx) => (
                                                <li
                                                    key={`${file.name}-${idx}`}
                                                    className="glass-pill px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-xs"
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <Paperclip
                                                            size={13}
                                                            className="theme-text-accent shrink-0"
                                                        />
                                                        <span className="theme-text-primary truncate">
                                                            {file.name}
                                                        </span>
                                                        <span className="text-[10px] theme-text-secondary shrink-0">
                                                            ({formatFileSize(file.size)})
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveStudentFile(idx)}
                                                        className="text-rose-300 hover:text-rose-200 cursor-pointer shrink-0"
                                                        title="Quitar archivo"
                                                    >
                                                        <X size={15} />
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={
                                        submittingWork ||
                                        (!submissionComment.trim() && submissionFiles.length === 0)
                                    }
                                    className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                    {submittingWork ? (
                                        <Loader2 size={16} className="animate-spin" />
                                    ) : (
                                        <UploadCloud size={16} />
                                    )}
                                    <span>
                                        {submittingWork
                                            ? 'Enviando entrega...'
                                            : 'Confirmar Entrega'}
                                    </span>
                                </button>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}

            {/* MODAL PORTALIZADO: REVISAR ENTREGAS RECIBIDAS (DOCENTE / ADMIN) */}
            {reviewAssignment &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[115] flex items-center justify-center p-4"
                        onClick={() => setReviewAssignment(null)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-4xl overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center gap-4 shrink-0">
                                <div className="min-w-0">
                                    <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                        Entregas Recibidas · Valor {reviewAssignment.weightPct}% (Máx.{' '}
                                        {reviewAssignment.maxScore} pts)
                                    </span>
                                    <h3 className="text-xl md:text-2xl font-semibold theme-text-primary truncate">
                                        {reviewAssignment.title}
                                    </h3>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => loadSubmissionsForReview(reviewAssignment)}
                                        className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                                        title="Recargar entregas"
                                    >
                                        <RefreshCw
                                            size={15}
                                            className={loadingSubmissions ? 'animate-spin' : ''}
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setReviewAssignment(null)}
                                        className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar space-y-4">
                                {loadingSubmissions ? (
                                    <div className="py-14 flex flex-col items-center justify-center gap-3">
                                        <Loader2 size={26} className="animate-spin theme-text-accent" />
                                        <p className="text-xs uppercase tracking-widest theme-text-secondary">
                                            Cargando entregas...
                                        </p>
                                    </div>
                                ) : submissionsList.length === 0 ? (
                                    <div className="apple-card rounded-2xl p-10 text-center space-y-2">
                                        <Users size={32} className="mx-auto theme-text-accent opacity-60" />
                                        <p className="text-sm font-semibold theme-text-primary">
                                            Sin entregas registradas aún
                                        </p>
                                        <p className="text-xs theme-text-secondary font-normal">
                                            A medida que los estudiantes envíen esta actividad, sus archivos aparecerán aquí.
                                        </p>
                                    </div>
                                ) : (
                                    submissionsList.map((sub) => {
                                        const studentName = sub.user
                                            ? `${sub.user.lastName || ''}, ${sub.user.firstName || ''}`.trim()
                                            : 'Estudiante';
                                        const fb = sub.teacherFeedback || null;

                                        return (
                                            <div
                                                key={sub.id}
                                                className="apple-card rounded-2xl p-5 space-y-3 border border-current/10"
                                            >
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <h4 className="text-sm font-semibold theme-text-primary">
                                                                {studentName}
                                                            </h4>
                                                            {sub.user?.nationalId && (
                                                                <span className="glass-pill text-[10px] px-2 py-0.5 rounded-md theme-text-secondary">
                                                                    C.I. {sub.user.nationalId}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-[11px] theme-text-secondary font-normal mt-0.5">
                                                            Entregado el {formatDateTime(sub.submittedAt)}
                                                        </p>
                                                    </div>

                                                    <div className="flex items-center gap-2 shrink-0">
                                                        {fb ? (
                                                            <span className="glass-pill text-xs font-semibold text-emerald-400 px-3 py-1 rounded-full">
                                                                {fb.score} / {reviewAssignment.maxScore}{' '}
                                                                pts
                                                            </span>
                                                        ) : (
                                                            <span className="glass-pill text-[10px] uppercase tracking-wider text-amber-300 px-3 py-1 rounded-full">
                                                                Sin calificar
                                                            </span>
                                                        )}

                                                        {onOpenGradingModal && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    onOpenGradingModal(
                                                                        reviewAssignment,
                                                                        sub,
                                                                        () =>
                                                                            loadSubmissionsForReview(
                                                                                reviewAssignment
                                                                            )
                                                                    )
                                                                }
                                                                className="apple-btn-primary px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider cursor-pointer"
                                                            >
                                                                {fb ? 'Editar Nota' : 'Calificar'}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {sub.comment && (
                                                    <p className="glass-pill px-4 py-3 rounded-xl text-xs theme-text-primary font-normal leading-relaxed whitespace-pre-line">
                                                        {sub.comment}
                                                    </p>
                                                )}

                                                {sub.submissionAttachments?.length > 0 && (
                                                    <MediaAttachmentList
                                                        attachments={sub.submissionAttachments}
                                                        compact
                                                    />
                                                )}

                                                <FeedbackPreviewCard
                                                    feedback={fb}
                                                    maxScore={reviewAssignment.maxScore}
                                                />
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default AssignmentsTab;
