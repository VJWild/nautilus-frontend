import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    Award,
    Mic,
    Square,
    Trash2,
    Upload,
    PenTool,
    Undo2,
    RotateCcw,
    Image as ImageIcon,
    CheckCircle2,
    AlertCircle,
    Loader2,
    X,
} from 'lucide-react';
import nautilusApi, { resolveMediaUrl, extractApiError } from '../../../api/nautilusApi';
import { formatDuration } from './MediaAttachmentList';

const ALLOWED_AUDIO_MIMES = new Set([
    'audio/webm',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/ogg',
    'audio/mp4',
]);

const ALLOWED_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/svg+xml',
]);

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const BRUSH_COLORS = [
    { hex: '#EF4444', label: 'Rojo' },
    { hex: '#F59E0B', label: 'Amarillo' },
    { hex: '#10B981', label: 'Verde' },
    { hex: '#3B82F6', label: 'Azul' },
    { hex: '#112250', label: 'Navy' },
    { hex: '#FFFFFF', label: 'Blanco' },
];

const pickSupportedAudioMime = () => {
    if (typeof window === 'undefined' || !window.MediaRecorder) return '';
    const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
    ];
    return candidates.find((mime) => window.MediaRecorder.isTypeSupported(mime)) || '';
};

const getAudioExtension = (mimeType) => {
    const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
    if (clean === 'audio/ogg') return 'ogg';
    if (clean === 'audio/mp4') return 'm4a';
    if (clean === 'audio/mpeg' || clean === 'audio/mp3') return 'mp3';
    if (clean === 'audio/wav') return 'wav';
    return 'webm';
};

const canvasToPngBlob = (canvas) =>
    new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) resolve(blob);
                else reject(new Error('No se pudo exportar la imagen anotada.'));
            },
            'image/png',
            0.92
        );
    });

const GradingModal = ({
    sectionId,
    assignment,
    submission,
    onClose,
    onSaved,
    showFeedback,
}) => {
    const existingFeedback = submission?.teacherFeedback || null;
    const maxScore = Number(assignment?.maxScore ?? 20);

    // 1. Nota y comentario
    const [score, setScore] = useState(
        existingFeedback?.score !== undefined && existingFeedback?.score !== null
            ? String(existingFeedback.score)
            : ''
    );
    const [textComment, setTextComment] = useState(existingFeedback?.textComment || '');

    // 2. Nota de voz (MediaRecorder + carga alternativa)
    const [isRecording, setIsRecording] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const [newAudioBlob, setNewAudioBlob] = useState(null);
    const [newAudioUrl, setNewAudioUrl] = useState('');
    const [newAudioDuration, setNewAudioDuration] = useState(null);
    const [newAudioName, setNewAudioName] = useState('feedback-audio.webm');
    const [removeVoiceNote, setRemoveVoiceNote] = useState(false);
    const [micError, setMicError] = useState('');

    const mediaRecorderRef = useRef(null);
    const mediaStreamRef = useRef(null);
    const audioChunksRef = useRef([]);
    const recordStartTimeRef = useRef(0);
    const timerIntervalRef = useRef(null);
    const audioFileInputRef = useRef(null);

    // 3. Anotador visual sobre <canvas>
    const [showAnnotator, setShowAnnotator] = useState(false);
    const [brushColor, setBrushColor] = useState('#EF4444');
    const [brushSize, setBrushSize] = useState(4);
    const [strokes, setStrokes] = useState([]);
    const [baseImage, setBaseImage] = useState(null); // HTMLImageElement | null
    const [canvasDims, setCanvasDims] = useState({ width: 800, height: 460 });
    const [loadingCanvasImage, setLoadingCanvasImage] = useState(false);
    const [canvasError, setCanvasError] = useState('');
    const [removeAnnotatedImage, setRemoveAnnotatedImage] = useState(false);

    const canvasRef = useRef(null);
    const isDrawingRef = useRef(false);
    const currentStrokeRef = useRef(null);
    const imageFileInputRef = useRef(null);
    const canvasObjectUrlsRef = useRef([]);

    // 4. Envío
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');

    const studentName = submission?.user
        ? `${submission.user.lastName || ''}, ${submission.user.firstName || ''}`.trim()
        : 'Estudiante';

    const studentImageAttachments = (submission?.submissionAttachments || [])
        .map((att) => att?.mediaAsset || att)
        .filter((asset) => asset && asset.mediaType === 'IMAGE' && asset.fileUrl);

    const existingVoiceUrl = resolveMediaUrl(existingFeedback?.voiceNoteMediaAsset?.fileUrl);
    const existingAnnotatedUrl = resolveMediaUrl(
        existingFeedback?.annotatedImageMediaAsset?.fileUrl
    );

    const hasCanvasEdits = showAnnotator && (strokes.length > 0 || Boolean(baseImage));

    // Limpiar recursos de grabación y object URLs al desmontar
    useEffect(() => {
        return () => {
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                try {
                    mediaRecorderRef.current.stop();
                } catch {
                    // Ignorar si ya estaba detenido
                }
            }
            if (mediaStreamRef.current) {
                mediaStreamRef.current.getTracks().forEach((track) => track.stop());
            }
            canvasObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        };
    }, []);

    // Gestionar Object URL de la nueva nota de voz
    useEffect(() => {
        if (!newAudioBlob) {
            setNewAudioUrl('');
            return undefined;
        }
        const url = URL.createObjectURL(newAudioBlob);
        setNewAudioUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [newAudioBlob]);

    // --- LÓGICA DE GRABADORA DE VOZ ---

    const stopStreamTracks = () => {
        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;
        }
    };

    const handleStartRecording = async () => {
        setMicError('');
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
            setMicError(
                'Tu navegador no soporta grabación de audio directa. Puedes adjuntar un archivo de audio desde tu equipo.'
            );
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaStreamRef.current = stream;

            const preferredMime = pickSupportedAudioMime();
            const recorder = preferredMime
                ? new MediaRecorder(stream, { mimeType: preferredMime })
                : new MediaRecorder(stream);

            audioChunksRef.current = [];
            recordStartTimeRef.current = Date.now();
            setRecordingSeconds(0);

            recorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            recorder.onstop = () => {
                if (timerIntervalRef.current) {
                    clearInterval(timerIntervalRef.current);
                    timerIntervalRef.current = null;
                }
                const elapsedSec = Math.max(
                    1,
                    Math.round((Date.now() - recordStartTimeRef.current) / 1000)
                );
                const actualMime = recorder.mimeType || preferredMime || 'audio/webm';
                const blob = new Blob(audioChunksRef.current, { type: actualMime });

                if (blob.size > MAX_AUDIO_BYTES) {
                    setMicError('La nota de voz grabada supera el límite de 15 MB.');
                } else if (blob.size > 0) {
                    const ext = getAudioExtension(actualMime);
                    setNewAudioBlob(blob);
                    setNewAudioDuration(elapsedSec);
                    setNewAudioName(`feedback-audio.${ext}`);
                    setRemoveVoiceNote(false);
                }

                stopStreamTracks();
                setIsRecording(false);
            };

            mediaRecorderRef.current = recorder;
            recorder.start();
            setIsRecording(true);

            timerIntervalRef.current = setInterval(() => {
                setRecordingSeconds(
                    Math.max(0, Math.floor((Date.now() - recordStartTimeRef.current) / 1000))
                );
            }, 500);
        } catch {
            stopStreamTracks();
            setIsRecording(false);
            setMicError(
                'No se pudo acceder al micrófono. Verifica los permisos del navegador o sube un archivo de audio.'
            );
        }
    };

    const handleStopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
    };

    const handleUploadAudioFile = (e) => {
        setMicError('');
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        const cleanMime = String(file.type || '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
            setMicError('Formato de audio no permitido. Usa WEBM, MP3, WAV, OGG o M4A.');
            return;
        }
        if (file.size > MAX_AUDIO_BYTES) {
            setMicError('El archivo de audio supera el límite máximo de 15 MB.');
            return;
        }

        setNewAudioBlob(file);
        setNewAudioName(file.name);
        setNewAudioDuration(null);
        setRemoveVoiceNote(false);

        const probeUrl = URL.createObjectURL(file);
        const probeAudio = new Audio(probeUrl);
        probeAudio.onloadedmetadata = () => {
            if (Number.isFinite(probeAudio.duration) && probeAudio.duration >= 1) {
                setNewAudioDuration(Math.max(1, Math.round(probeAudio.duration)));
            }
            URL.revokeObjectURL(probeUrl);
        };
        probeAudio.onerror = () => URL.revokeObjectURL(probeUrl);
    };

    const handleClearNewAudio = () => {
        setNewAudioBlob(null);
        setNewAudioDuration(null);
        setMicError('');
    };

    // --- LÓGICA DEL ANOTADOR VISUAL (<canvas>) ---

    const redrawCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (baseImage) {
            ctx.drawImage(baseImage, 0, 0, canvas.width, canvas.height);
        } else {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        strokes.forEach((stroke) => {
            if (!stroke.points || stroke.points.length === 0) return;
            ctx.save();
            ctx.strokeStyle = stroke.color;
            ctx.fillStyle = stroke.color;
            ctx.lineWidth = stroke.lineWidth;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (stroke.points.length === 1) {
                const pt = stroke.points[0];
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, stroke.lineWidth / 2, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
                for (let i = 1; i < stroke.points.length; i += 1) {
                    ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
                }
                ctx.stroke();
            }
            ctx.restore();
        });
    }, [baseImage, strokes]);

    useEffect(() => {
        if (showAnnotator) {
            redrawCanvas();
        }
    }, [showAnnotator, canvasDims, redrawCanvas]);

    const loadBlobIntoCanvas = (blob) =>
        new Promise((resolve, reject) => {
            const objUrl = URL.createObjectURL(blob);
            canvasObjectUrlsRef.current.push(objUrl);

            const img = new Image();
            img.onload = () => {
                const maxW = 960;
                const maxH = 640;
                const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
                const width = Math.max(320, Math.round(img.width * ratio));
                const height = Math.max(220, Math.round(img.height * ratio));

                setCanvasDims({ width, height });
                setBaseImage(img);
                setStrokes([]);
                setShowAnnotator(true);
                setRemoveAnnotatedImage(false);
                resolve();
            };
            img.onerror = () => reject(new Error('No se pudo renderizar la imagen en el lienzo.'));
            img.src = objUrl;
        });

    const handleLoadRemoteImageToCanvas = async (fileUrl) => {
        setCanvasError('');
        setLoadingCanvasImage(true);
        try {
            const url = resolveMediaUrl(fileUrl);
            const response = await nautilusApi.get(url, { responseType: 'blob' });
            await loadBlobIntoCanvas(response.data);
        } catch {
            setCanvasError(
                'No se pudo cargar esa imagen en el lienzo. Puedes subir una imagen desde tu dispositivo.'
            );
        } finally {
            setLoadingCanvasImage(false);
        }
    };

    const handleUploadImageToCanvas = async (e) => {
        setCanvasError('');
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        const cleanMime = String(file.type || '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_IMAGE_MIMES.has(cleanMime)) {
            setCanvasError('Formato de imagen no permitido. Usa JPG, PNG, WEBP o SVG.');
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            setCanvasError('La imagen seleccionada supera el límite máximo de 5 MB.');
            return;
        }

        setLoadingCanvasImage(true);
        try {
            await loadBlobIntoCanvas(file);
        } catch (err) {
            setCanvasError(err.message || 'Error al cargar la imagen.');
        } finally {
            setLoadingCanvasImage(false);
        }
    };

    const handleOpenBlankCanvas = () => {
        setCanvasError('');
        setBaseImage(null);
        setCanvasDims({ width: 800, height: 460 });
        setStrokes([]);
        setShowAnnotator(true);
        setRemoveAnnotatedImage(false);
    };

    const getCanvasPoint = (e) => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY,
        };
    };

    const handlePointerDown = (e) => {
        if (!canvasRef.current) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);

        const pt = getCanvasPoint(e);
        const newStroke = { color: brushColor, lineWidth: brushSize, points: [pt] };
        isDrawingRef.current = true;
        currentStrokeRef.current = newStroke;

        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
            ctx.save();
            ctx.fillStyle = brushColor;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    };

    const handlePointerMove = (e) => {
        if (!isDrawingRef.current || !currentStrokeRef.current || !canvasRef.current) return;
        e.preventDefault();

        const pt = getCanvasPoint(e);
        const prevPt =
            currentStrokeRef.current.points[currentStrokeRef.current.points.length - 1];
        currentStrokeRef.current.points.push(pt);

        const ctx = canvasRef.current.getContext('2d');
        if (ctx && prevPt) {
            ctx.save();
            ctx.strokeStyle = currentStrokeRef.current.color;
            ctx.lineWidth = currentStrokeRef.current.lineWidth;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(prevPt.x, prevPt.y);
            ctx.lineTo(pt.x, pt.y);
            ctx.stroke();
            ctx.restore();
        }
    };

    const handlePointerUp = () => {
        if (!isDrawingRef.current || !currentStrokeRef.current) return;
        const completed = currentStrokeRef.current;
        isDrawingRef.current = false;
        currentStrokeRef.current = null;
        setStrokes((prev) => [...prev, completed]);
    };

    const handleUndoStroke = () => {
        setStrokes((prev) => prev.slice(0, -1));
    };

    const handleClearStrokes = () => {
        setStrokes([]);
    };

    const handleDiscardAnnotator = () => {
        setShowAnnotator(false);
        setBaseImage(null);
        setStrokes([]);
        setCanvasError('');
    };

    // --- ENVÍO A PUT .../feedback ---

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');

        if (isRecording) {
            setFormError('Detén la grabación de voz antes de guardar la calificación.');
            return;
        }

        const numericScore = Number(score);
        if (score === '' || Number.isNaN(numericScore) || numericScore < 0 || numericScore > maxScore) {
            setFormError(`La calificación debe ser un número entre 0 y ${maxScore}.`);
            return;
        }

        setSaving(true);
        try {
            const formData = new FormData();
            formData.append('score', String(numericScore));
            formData.append('textComment', textComment.trim());

            if (newAudioBlob) {
                formData.append('voiceNote', newAudioBlob, newAudioName);
                if (newAudioDuration && newAudioDuration >= 1) {
                    formData.append('voiceNoteDurationSec', String(Math.round(newAudioDuration)));
                }
            } else if (removeVoiceNote && existingFeedback?.voiceNoteMediaAsset) {
                formData.append('removeVoiceNote', 'true');
            }

            if (hasCanvasEdits && canvasRef.current) {
                const pngBlob = await canvasToPngBlob(canvasRef.current);
                if (pngBlob.size > MAX_IMAGE_BYTES) {
                    setFormError('La imagen anotada exportada supera el límite de 5 MB.');
                    setSaving(false);
                    return;
                }
                formData.append('annotatedImage', pngBlob, 'correccion.png');
            } else if (removeAnnotatedImage && existingFeedback?.annotatedImageMediaAsset) {
                formData.append('removeAnnotatedImage', 'true');
            }

            await nautilusApi.put(
                `/classroom/sections/${sectionId}/assignments/${assignment.id}/submissions/${submission.id}/feedback`,
                formData,
                { headers: { 'Content-Type': 'multipart/form-data' } }
            );

            showFeedback(
                'success',
                `Calificación de ${studentName} guardada (${numericScore}/${maxScore} pts).`
            );
            if (onSaved) await onSaved();
            onClose();
        } catch (err) {
            const msg = extractApiError(err, 'No se pudo guardar la retroalimentación.');
            setFormError(msg);
            showFeedback('error', msg);
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 nautilus-modal-overlay z-[130] flex items-center justify-center p-4"
            onClick={() => !saving && !isRecording && onClose()}
        >
            <div
                className="nautilus-modal rounded-[2.5rem] w-full max-w-4xl overflow-hidden max-h-[94vh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Cabecera */}
                <div className="p-6 md:p-7 border-b border-current/10 flex justify-between items-center gap-4 shrink-0">
                    <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                            Corrección Multimedia · {assignment?.title}
                        </span>
                        <h3 className="text-xl md:text-2xl font-semibold theme-text-primary flex items-center gap-2.5 truncate">
                            <Award size={22} className="text-emerald-400 shrink-0" />
                            <span className="truncate">{studentName}</span>
                        </h3>
                    </div>

                    <button
                        type="button"
                        disabled={saving || isRecording}
                        onClick={onClose}
                        className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Cuerpo */}
                <form
                    onSubmit={handleSubmit}
                    className="p-6 md:p-8 space-y-6 overflow-y-auto custom-scrollbar"
                >
                    {formError && (
                        <div className="apple-card border border-rose-400/45 bg-rose-500/10 rounded-2xl p-4 flex items-start gap-2.5 text-xs theme-text-primary">
                            <AlertCircle size={17} className="text-rose-300 shrink-0 mt-0.5" />
                            <span>{formError}</span>
                        </div>
                    )}

                    {/* 1. Calificación y Comentario Textual */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-4">
                            <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                Calificación (0 a {maxScore}) *
                            </label>
                            <div className="relative">
                                <input
                                    type="number"
                                    required
                                    min={0}
                                    max={maxScore}
                                    step="0.25"
                                    placeholder={`Ej: ${Math.min(18, maxScore)}`}
                                    className="nautilus-input w-full p-3.5 pr-16 rounded-2xl outline-none text-base font-semibold"
                                    value={score}
                                    onChange={(e) => setScore(e.target.value)}
                                />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs theme-text-secondary">
                                    / {maxScore}
                                </span>
                            </div>
                            <p className="text-[10px] theme-text-secondary font-normal mt-1.5 ml-1">
                                Ponderación: {assignment?.weightPct}% de la asignatura.
                            </p>
                        </div>

                        <div className="md:col-span-8">
                            <div className="flex justify-between items-center mb-1.5">
                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1">
                                    Comentario Escrito (Opcional)
                                </label>
                                <span className="text-[10px] theme-text-secondary">
                                    {textComment.length} / 3000
                                </span>
                            </div>
                            <textarea
                                rows={3}
                                maxLength={3000}
                                placeholder="Observaciones, sugerencias o aspectos a mejorar..."
                                className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs font-normal leading-relaxed resize-y"
                                value={textComment}
                                onChange={(e) => setTextComment(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* 2. Nota de Voz (MediaRecorder / Audio) */}
                    <div className="apple-card rounded-2xl p-5 space-y-4 border border-current/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h4 className="text-xs font-semibold uppercase tracking-wider theme-text-primary flex items-center gap-2">
                                    <Mic size={15} className="theme-text-accent" />
                                    <span>Nota de Voz (Opcional)</span>
                                </h4>
                                <p className="text-[11px] theme-text-secondary font-normal mt-0.5">
                                    Graba una explicación directa desde tu micrófono o adjunta un audio (máx. 15 MB).
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                {!isRecording ? (
                                    <button
                                        type="button"
                                        onClick={handleStartRecording}
                                        className="apple-btn-primary px-4 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Mic size={14} />
                                        <span>Grabar Voz</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleStopRecording}
                                        className="px-4 py-2 rounded-xl text-[11px] uppercase tracking-wider font-semibold bg-rose-500 hover:bg-rose-600 text-white flex items-center gap-1.5 cursor-pointer transition-colors"
                                    >
                                        <Square size={13} />
                                        <span>Detener ({formatDuration(recordingSeconds)})</span>
                                    </button>
                                )}

                                <label className="apple-btn-glass px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer">
                                    <Upload size={13} className="theme-text-accent" />
                                    <span>Subir Audio</span>
                                    <input
                                        ref={audioFileInputRef}
                                        type="file"
                                        accept="audio/webm,audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4"
                                        className="hidden"
                                        onChange={handleUploadAudioFile}
                                    />
                                </label>
                            </div>
                        </div>

                        {isRecording && (
                            <div className="glass-pill px-4 py-3 rounded-xl border border-rose-400/40 flex items-center justify-between gap-3 text-xs">
                                <span className="flex items-center gap-2 text-rose-300 font-semibold">
                                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse" />
                                    Grabando nota de voz...
                                </span>
                                <span className="font-mono theme-text-primary">
                                    {formatDuration(recordingSeconds)}
                                </span>
                            </div>
                        )}

                        {micError && (
                            <p className="text-xs text-rose-300 flex items-center gap-1.5">
                                <AlertCircle size={14} className="shrink-0" />
                                <span>{micError}</span>
                            </p>
                        )}

                        {/* Nueva nota de voz grabada / cargada */}
                        {newAudioUrl && (
                            <div className="glass-pill p-4 rounded-xl border border-emerald-400/35 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="text-emerald-300 font-semibold flex items-center gap-1.5 truncate">
                                        <CheckCircle2 size={14} className="shrink-0" />
                                        <span className="truncate">
                                            Nueva nota lista: {newAudioName}
                                            {newAudioDuration ? ` (${formatDuration(newAudioDuration)})` : ''}
                                        </span>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleClearNewAudio}
                                        className="apple-btn-glass px-2.5 py-1 rounded-lg text-[10px] uppercase tracking-wider text-rose-300 flex items-center gap-1 cursor-pointer shrink-0"
                                    >
                                        <Trash2 size={12} /> Descartar
                                    </button>
                                </div>
                                <audio controls src={newAudioUrl} className="w-full h-9" />
                            </div>
                        )}

                        {/* Nota de voz previa en BD */}
                        {!newAudioUrl && existingVoiceUrl && (
                            <div
                                className={`glass-pill p-4 rounded-xl space-y-2.5 ${
                                    removeVoiceNote ? 'opacity-50 border border-rose-400/40' : ''
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="theme-text-secondary">
                                        {removeVoiceNote
                                            ? 'Nota de voz actual marcada para eliminar al guardar'
                                            : `Nota de voz guardada${
                                                  existingFeedback?.voiceNoteMediaAsset?.durationSec
                                                      ? ` (${formatDuration(
                                                            existingFeedback.voiceNoteMediaAsset
                                                                .durationSec
                                                        )})`
                                                      : ''
                                              }`}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setRemoveVoiceNote((prev) => !prev)}
                                        className="apple-btn-glass px-3 py-1 rounded-lg text-[10px] uppercase tracking-wider text-rose-300 cursor-pointer shrink-0"
                                    >
                                        {removeVoiceNote ? 'Conservar' : 'Eliminar actual'}
                                    </button>
                                </div>
                                {!removeVoiceNote && (
                                    <audio controls preload="metadata" src={existingVoiceUrl} className="w-full h-9" />
                                )}
                            </div>
                        )}
                    </div>

                    {/* 3. Anotador Visual sobre Imagen (<canvas>) */}
                    <div className="apple-card rounded-2xl p-5 space-y-4 border border-current/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h4 className="text-xs font-semibold uppercase tracking-wider theme-text-primary flex items-center gap-2">
                                    <PenTool size={15} className="theme-text-accent" />
                                    <span>Corrección Visual Anotada (Opcional)</span>
                                </h4>
                                <p className="text-[11px] theme-text-secondary font-normal mt-0.5">
                                    Marca correcciones sobre una imagen de la entrega, una captura local o un lienzo en blanco (PNG máx. 5 MB).
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <label className="apple-btn-glass px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer">
                                    <Upload size={13} className="theme-text-accent" />
                                    <span>Cargar Imagen</span>
                                    <input
                                        ref={imageFileInputRef}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,image/svg+xml"
                                        className="hidden"
                                        onChange={handleUploadImageToCanvas}
                                    />
                                </label>
                                <button
                                    type="button"
                                    onClick={handleOpenBlankCanvas}
                                    className="apple-btn-glass px-3.5 py-2 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                                >
                                    <PenTool size={13} className="theme-text-accent" />
                                    <span>Lienzo en Blanco</span>
                                </button>
                            </div>
                        </div>

                        {/* Atajos rápidos para anotar imágenes adjuntas del estudiante */}
                        {studentImageAttachments.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-[10px] uppercase tracking-widest theme-text-secondary">
                                    Imágenes enviadas por el estudiante (clic para anotar):
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {studentImageAttachments.map((asset) => (
                                        <button
                                            key={asset.id}
                                            type="button"
                                            disabled={loadingCanvasImage}
                                            onClick={() =>
                                                handleLoadRemoteImageToCanvas(asset.fileUrl)
                                            }
                                            className="glass-pill px-3 py-1.5 rounded-xl text-[11px] theme-text-primary hover:border-current/40 flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <ImageIcon size={13} className="theme-text-accent" />
                                            <span className="truncate max-w-[180px]">
                                                {asset.fileName}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {loadingCanvasImage && (
                            <div className="py-6 flex items-center justify-center gap-2 text-xs theme-text-secondary">
                                <Loader2 size={16} className="animate-spin theme-text-accent" />
                                <span>Cargando imagen en el lienzo...</span>
                            </div>
                        )}

                        {canvasError && (
                            <p className="text-xs text-rose-300 flex items-center gap-1.5">
                                <AlertCircle size={14} className="shrink-0" />
                                <span>{canvasError}</span>
                            </p>
                        )}

                        {/* Lienzo interactivo */}
                        {showAnnotator && (
                            <div className="space-y-3">
                                <div className="glass-pill p-3 rounded-xl flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {BRUSH_COLORS.map((c) => (
                                            <button
                                                key={c.hex}
                                                type="button"
                                                onClick={() => setBrushColor(c.hex)}
                                                className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                                                    brushColor === c.hex
                                                        ? 'scale-115 ring-2 ring-white border-white'
                                                        : 'border-current/30 opacity-80 hover:opacity-100'
                                                }`}
                                                style={{ backgroundColor: c.hex }}
                                                title={c.label}
                                            />
                                        ))}

                                        <div className="flex items-center gap-1.5 pl-2 ml-1 border-l border-current/15 text-[11px] theme-text-secondary">
                                            <span>Grosor:</span>
                                            <input
                                                type="range"
                                                min={2}
                                                max={14}
                                                value={brushSize}
                                                onChange={(e) => setBrushSize(Number(e.target.value))}
                                                className="w-20 accent-[#E7E2CE] cursor-pointer"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={strokes.length === 0}
                                            onClick={handleUndoStroke}
                                            className="apple-btn-glass px-2.5 py-1.5 rounded-lg text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer disabled:opacity-40"
                                            title="Deshacer último trazo"
                                        >
                                            <Undo2 size={12} /> Deshacer
                                        </button>
                                        <button
                                            type="button"
                                            disabled={strokes.length === 0}
                                            onClick={handleClearStrokes}
                                            className="apple-btn-glass px-2.5 py-1.5 rounded-lg text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer disabled:opacity-40"
                                            title="Limpiar trazos"
                                        >
                                            <RotateCcw size={12} /> Limpiar
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleDiscardAnnotator}
                                            className="apple-btn-glass px-2.5 py-1.5 rounded-lg text-[10px] uppercase tracking-wider text-rose-300 flex items-center gap-1 cursor-pointer"
                                            title="Cerrar lienzo sin adjuntar"
                                        >
                                            <Trash2 size={12} /> Quitar
                                        </button>
                                    </div>
                                </div>

                                <div className="rounded-2xl overflow-hidden border border-current/20 bg-black/30 flex justify-center p-2">
                                    <canvas
                                        ref={canvasRef}
                                        width={canvasDims.width}
                                        height={canvasDims.height}
                                        onPointerDown={handlePointerDown}
                                        onPointerMove={handlePointerMove}
                                        onPointerUp={handlePointerUp}
                                        onPointerLeave={handlePointerUp}
                                        className="max-w-full max-h-[380px] h-auto rounded-xl cursor-crosshair touch-none shadow-lg"
                                    />
                                </div>

                                <p className="text-[10px] theme-text-secondary text-center">
                                    {hasCanvasEdits
                                        ? 'Esta imagen anotada se exportará como PNG y se adjuntará al guardar.'
                                        : 'Dibuja en el lienzo para adjuntar esta corrección visual.'}
                                </p>
                            </div>
                        )}

                        {/* Imagen anotada previa en BD */}
                        {!showAnnotator && existingAnnotatedUrl && (
                            <div
                                className={`glass-pill p-4 rounded-xl space-y-3 ${
                                    removeAnnotatedImage
                                        ? 'opacity-50 border border-rose-400/40'
                                        : ''
                                }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="theme-text-secondary">
                                        {removeAnnotatedImage
                                            ? 'Imagen anotada actual marcada para eliminar al guardar'
                                            : 'Imagen anotada guardada actualmente'}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        {!removeAnnotatedImage && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleLoadRemoteImageToCanvas(
                                                        existingFeedback.annotatedImageMediaAsset
                                                            .fileUrl
                                                    )
                                                }
                                                className="apple-btn-glass px-3 py-1 rounded-lg text-[10px] uppercase tracking-wider theme-text-accent cursor-pointer"
                                            >
                                                Re-anotar
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setRemoveAnnotatedImage((prev) => !prev)
                                            }
                                            className="apple-btn-glass px-3 py-1 rounded-lg text-[10px] uppercase tracking-wider text-rose-300 cursor-pointer"
                                        >
                                            {removeAnnotatedImage
                                                ? 'Conservar'
                                                : 'Eliminar actual'}
                                        </button>
                                    </div>
                                </div>
                                {!removeAnnotatedImage && (
                                    <img
                                        src={existingAnnotatedUrl}
                                        alt="Corrección anotada actual"
                                        className="max-h-56 rounded-xl border border-current/15 object-contain"
                                    />
                                )}
                            </div>
                        )}
                    </div>

                    {/* Acciones Finales */}
                    <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-current/10">
                        <button
                            type="button"
                            disabled={saving || isRecording}
                            onClick={onClose}
                            className="apple-btn-glass flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving || isRecording}
                            className="apple-btn-primary flex-1 py-3.5 rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                        >
                            {saving ? (
                                <Loader2 size={16} className="animate-spin" />
                            ) : (
                                <CheckCircle2 size={16} />
                            )}
                            <span>
                                {saving
                                    ? 'Guardando retroalimentación...'
                                    : existingFeedback
                                        ? 'Actualizar Calificación'
                                        : 'Guardar Calificación'}
                            </span>
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default GradingModal;
