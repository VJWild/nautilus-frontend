import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
    FileText,
    Image as ImageIcon,
    Music,
    Video,
    Download,
    ExternalLink,
    ZoomIn,
    X,
} from 'lucide-react';
import { resolveMediaUrl } from '../../../api/nautilusApi';

export const CLASSROOM_FILE_ACCEPT = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/svg+xml',
    'application/pdf',
    'audio/webm',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/ogg',
    'audio/mp4',
    'video/mp4',
    'video/webm',
].join(',');

const MIME_LIMITS = {
    'image/jpeg': { type: 'IMAGE', maxBytes: 5 * 1024 * 1024, label: '5 MB' },
    'image/png': { type: 'IMAGE', maxBytes: 5 * 1024 * 1024, label: '5 MB' },
    'image/webp': { type: 'IMAGE', maxBytes: 5 * 1024 * 1024, label: '5 MB' },
    'image/svg+xml': { type: 'IMAGE', maxBytes: 5 * 1024 * 1024, label: '5 MB' },
    'application/pdf': { type: 'DOCUMENT', maxBytes: 15 * 1024 * 1024, label: '15 MB' },
    'audio/webm': { type: 'AUDIO', maxBytes: 15 * 1024 * 1024, label: '15 MB' },
    'audio/mpeg': { type: 'AUDIO', maxBytes: 15 * 1024 * 1024, label: '15 MB' },
    'audio/mp3': { type: 'AUDIO', maxBytes: 15 * 1024 * 1024, label: '15 MB' },
    'audio/wav': { type: 'AUDIO', maxBytes: 15 * 1024 * 1024, label: '15 MB' },
    'audio/ogg': { type: 'AUDIO', maxBytes: 15 * 1024 * 1024, label: '15 MB' },
    'audio/mp4': { type: 'AUDIO', maxBytes: 15 * 1024 * 1024, label: '15 MB' },
    'video/mp4': { type: 'VIDEO', maxBytes: 50 * 1024 * 1024, label: '50 MB' },
    'video/webm': { type: 'VIDEO', maxBytes: 50 * 1024 * 1024, label: '50 MB' },
};

export const formatFileSize = (bytes) => {
    const size = Number(bytes || 0);
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
};

export const formatDuration = (seconds) => {
    if (!seconds || Number.isNaN(Number(seconds))) return '';
    const total = Math.max(0, Math.round(Number(seconds)));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
};

/**
 * Valida la selección de archivos frente a las políticas de MediaService (máx. 5 archivos).
 */
export const validateClassroomFiles = (incomingFiles, currentFiles = [], maxCount = 5) => {
    const valid = [];
    const errors = [];
    const availableSlots = maxCount - currentFiles.length;

    if (availableSlots <= 0) {
        return {
            valid: [],
            errors: [`Solo se permiten hasta ${maxCount} archivos adjuntos.`],
        };
    }

    Array.from(incomingFiles || []).forEach((file) => {
        if (valid.length >= availableSlots) {
            errors.push(`Se omitió "${file.name}" porque el límite es de ${maxCount} archivos.`);
            return;
        }

        const normalizedMime = String(file.type || '').split(';')[0].trim().toLowerCase();
        const rule = MIME_LIMITS[normalizedMime];

        if (!rule) {
            errors.push(
                `"${file.name}": formato no soportado (${normalizedMime || 'desconocido'}). Solo imágenes, PDF, audio o video.`
            );
            return;
        }

        if (file.size > rule.maxBytes) {
            errors.push(
                `"${file.name}" excede el límite máximo de ${rule.label} para ${rule.type}.`
            );
            return;
        }

        valid.push(file);
    });

    return { valid, errors };
};

const MediaAttachmentList = ({ attachments = [], compact = false }) => {
    const [zoomImage, setZoomImage] = useState(null);

    const assets = (attachments || [])
        .map((item) => item?.mediaAsset || item)
        .filter((asset) => asset && asset.fileUrl);

    if (assets.length === 0) return null;

    const images = assets.filter((a) => a.mediaType === 'IMAGE');
    const videos = assets.filter((a) => a.mediaType === 'VIDEO');
    const audios = assets.filter((a) => a.mediaType === 'AUDIO');
    const documents = assets.filter(
        (a) => !['IMAGE', 'VIDEO', 'AUDIO'].includes(a.mediaType)
    );

    return (
        <div className="space-y-3">
            {/* Imágenes */}
            {images.length > 0 && (
                <div
                    className={`grid gap-3 ${
                        images.length === 1
                            ? 'grid-cols-1 max-w-md'
                            : compact
                                ? 'grid-cols-2'
                                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    }`}
                >
                    {images.map((asset) => {
                        const url = resolveMediaUrl(asset.fileUrl);
                        return (
                            <div
                                key={asset.id || url}
                                className="apple-card rounded-2xl overflow-hidden group border border-current/10"
                            >
                                <div
                                    onClick={() => setZoomImage({ url, name: asset.fileName })}
                                    className="relative h-44 w-full overflow-hidden cursor-zoom-in bg-current/5"
                                >
                                    <img
                                        src={url}
                                        alt={asset.fileName}
                                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 bg-[#112250]/0 group-hover:bg-[#112250]/35 transition-colors flex items-center justify-center">
                                        <span className="opacity-0 group-hover:opacity-100 transition-opacity glass-pill px-3 py-1.5 rounded-full text-[10px] uppercase tracking-wider text-white flex items-center gap-1.5">
                                            <ZoomIn size={13} /> Ampliar
                                        </span>
                                    </div>
                                </div>
                                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                                    <span className="theme-text-primary truncate flex items-center gap-1.5 min-w-0">
                                        <ImageIcon size={13} className="theme-text-accent shrink-0" />
                                        <span className="truncate">{asset.fileName}</span>
                                    </span>
                                    <a
                                        href={url}
                                        download={asset.fileName}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="theme-text-accent hover:underline shrink-0"
                                        title="Descargar imagen"
                                    >
                                        <Download size={14} />
                                    </a>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Videos */}
            {videos.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {videos.map((asset) => {
                        const url = resolveMediaUrl(asset.fileUrl);
                        return (
                            <div
                                key={asset.id || url}
                                className="apple-card rounded-2xl overflow-hidden border border-current/10"
                            >
                                <video
                                    controls
                                    preload="metadata"
                                    src={url}
                                    className="w-full max-h-64 bg-black/80"
                                />
                                <div className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <Video size={14} className="theme-text-accent shrink-0" />
                                        <span className="theme-text-primary truncate font-medium">
                                            {asset.fileName}
                                        </span>
                                        <span className="text-[10px] theme-text-secondary shrink-0">
                                            ({formatFileSize(asset.sizeInBytes)})
                                        </span>
                                    </div>
                                    <a
                                        href={url}
                                        download={asset.fileName}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="apple-btn-glass px-2.5 py-1 rounded-lg text-[10px] uppercase tracking-wider flex items-center gap-1 shrink-0"
                                    >
                                        <Download size={12} />
                                        <span>Bajar</span>
                                    </a>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Audios */}
            {audios.length > 0 && (
                <div className="space-y-2.5">
                    {audios.map((asset) => {
                        const url = resolveMediaUrl(asset.fileUrl);
                        const durationLabel = formatDuration(asset.durationSec);
                        return (
                            <div
                                key={asset.id || url}
                                className="apple-card rounded-2xl p-4 space-y-2.5 border border-current/10"
                            >
                                <div className="flex items-center justify-between gap-3 text-xs">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-8 h-8 rounded-xl glass-pill flex items-center justify-center theme-text-accent shrink-0">
                                            <Music size={15} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="font-semibold theme-text-primary truncate">
                                                {asset.fileName}
                                            </p>
                                            <p className="text-[10px] theme-text-secondary font-normal">
                                                {formatFileSize(asset.sizeInBytes)}
                                                {durationLabel ? ` · ${durationLabel}` : ''}
                                            </p>
                                        </div>
                                    </div>
                                    <a
                                        href={url}
                                        download={asset.fileName}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="apple-btn-glass p-2 rounded-xl theme-text-accent shrink-0"
                                        title="Descargar audio"
                                    >
                                        <Download size={14} />
                                    </a>
                                </div>
                                <audio controls preload="metadata" src={url} className="w-full h-9" />
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Documentos PDF */}
            {documents.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {documents.map((asset) => {
                        const url = resolveMediaUrl(asset.fileUrl);
                        return (
                            <div
                                key={asset.id || url}
                                className="apple-card rounded-2xl p-3.5 flex items-center justify-between gap-3 border border-current/10"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-xl glass-pill flex items-center justify-center theme-text-accent shrink-0">
                                        <FileText size={18} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold theme-text-primary truncate">
                                            {asset.fileName}
                                        </p>
                                        <p className="text-[10px] theme-text-secondary font-normal">
                                            PDF · {formatFileSize(asset.sizeInBytes)}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <a
                                        href={url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="apple-btn-glass p-2 rounded-xl theme-text-accent"
                                        title="Abrir PDF"
                                    >
                                        <ExternalLink size={14} />
                                    </a>
                                    <a
                                        href={url}
                                        download={asset.fileName}
                                        className="apple-btn-glass p-2 rounded-xl theme-text-primary"
                                        title="Descargar PDF"
                                    >
                                        <Download size={14} />
                                    </a>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Modal Portalizado Lightbox para Imágenes */}
            {zoomImage &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[140] flex items-center justify-center p-4"
                        onClick={() => setZoomImage(null)}
                    >
                        <div
                            className="nautilus-modal rounded-[2rem] max-w-4xl w-full overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-5 py-3.5 border-b border-current/10 flex items-center justify-between gap-3">
                                <span className="text-xs font-semibold theme-text-primary truncate">
                                    {zoomImage.name}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                    <a
                                        href={zoomImage.url}
                                        download={zoomImage.name}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="apple-btn-glass px-3 py-1.5 rounded-xl text-[11px] uppercase tracking-wider flex items-center gap-1.5"
                                    >
                                        <Download size={13} />
                                        <span>Descargar</span>
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => setZoomImage(null)}
                                        className="apple-btn-glass w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                            </div>
                            <div className="p-4 flex items-center justify-center overflow-auto bg-black/30">
                                <img
                                    src={zoomImage.url}
                                    alt={zoomImage.name}
                                    className="max-h-[76vh] w-auto object-contain rounded-xl"
                                />
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default MediaAttachmentList;
