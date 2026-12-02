import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    MessageSquare,
    Plus,
    Edit3,
    Trash2,
    Upload,
    Paperclip,
    Calendar,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Loader2,
    X,
} from 'lucide-react';
import nautilusApi, { extractApiError } from '../../../api/nautilusApi';
import MediaAttachmentList, {
    CLASSROOM_FILE_ACCEPT,
    formatFileSize,
    validateClassroomFiles,
} from './MediaAttachmentList';

const PAGE_LIMIT = 8;

const formatDateTime = (isoString) => {
    if (!isoString) return '';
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

const PostsTab = ({ sectionId, canManage, showFeedback, onPostsCountChange }) => {
    const [posts, setPosts] = useState([]);
    const [meta, setMeta] = useState({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 1 });
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(false);

    // Modal Crear / Editar Publicación
    const [modalOpen, setModalOpen] = useState(false);
    const [editingPost, setEditingPost] = useState(null);
    const [form, setForm] = useState({ title: '', content: '' });
    const [selectedFiles, setSelectedFiles] = useState([]);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    const fileInputRef = useRef(null);
    const onPostsCountChangeRef = useRef(onPostsCountChange);

    useEffect(() => {
        onPostsCountChangeRef.current = onPostsCountChange;
    }, [onPostsCountChange]);

    const fetchPosts = useCallback(async () => {
        if (!sectionId) return;
        setLoading(true);
        try {
            const { data } = await nautilusApi.get(`/classroom/sections/${sectionId}/posts`, {
                params: { page, limit: PAGE_LIMIT },
            });
            const items = Array.isArray(data?.data) ? data.data : [];
            const pagination = data?.meta || {
                total: items.length,
                page,
                limit: PAGE_LIMIT,
                totalPages: 1,
            };
            setPosts(items);
            setMeta(pagination);
            if (onPostsCountChangeRef.current) {
                onPostsCountChangeRef.current(pagination.total);
            }
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudieron cargar las publicaciones del tablón.'));
        } finally {
            setLoading(false);
        }
    }, [sectionId, page, showFeedback]);

    useEffect(() => {
        setPage(1);
    }, [sectionId]);

    useEffect(() => {
        fetchPosts();
    }, [fetchPosts]);

    const openCreateModal = () => {
        setEditingPost(null);
        setForm({ title: '', content: '' });
        setSelectedFiles([]);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setModalOpen(true);
    };

    const openEditModal = (post) => {
        setEditingPost(post);
        setForm({
            title: post.title || '',
            content: post.content || '',
        });
        setSelectedFiles([]);
        setModalOpen(true);
    };

    const handleAddFiles = (e) => {
        const { valid, errors } = validateClassroomFiles(e.target.files, selectedFiles, 5);
        if (errors.length > 0) {
            showFeedback('error', errors[0]);
        }
        if (valid.length > 0) {
            setSelectedFiles((prev) => [...prev, ...valid]);
        }
        e.target.value = '';
    };

    const handleRemoveFile = (idx) => {
        setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSavePost = async (e) => {
        e.preventDefault();
        const title = form.title.trim();
        const content = form.content.trim();

        if (!title || !content) {
            showFeedback('error', 'El título y el contenido de la publicación son obligatorios.');
            return;
        }
        if (title.length > 180) {
            showFeedback('error', 'El título no puede superar los 180 caracteres.');
            return;
        }

        setSaving(true);
        try {
            if (editingPost) {
                await nautilusApi.patch(
                    `/classroom/sections/${sectionId}/posts/${editingPost.id}`,
                    { title, content }
                );
                showFeedback('success', 'Publicación actualizada correctamente.');
            } else {
                const formData = new FormData();
                formData.append('title', title);
                formData.append('content', content);
                selectedFiles.forEach((file) => formData.append('files', file));

                await nautilusApi.post(`/classroom/sections/${sectionId}/posts`, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                showFeedback('success', 'Aviso publicado exitosamente en el tablón.');
                setPage(1);
            }

            setModalOpen(false);
            setSelectedFiles([]);
            await fetchPosts();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo guardar la publicación.'));
        } finally {
            setSaving(false);
        }
    };

    const handleDeletePost = async (post) => {
        const confirmed = window.confirm(
            `¿Eliminar la publicación "${post.title}"?\n\nTambién se borrarán todos los archivos adjuntos asociados.`
        );
        if (!confirmed) return;

        setDeletingId(post.id);
        try {
            await nautilusApi.delete(`/classroom/sections/${sectionId}/posts/${post.id}`);
            showFeedback('success', `Publicación #${post.id} eliminada exitosamente.`);
            if (posts.length === 1 && page > 1) {
                setPage((p) => p - 1);
            } else {
                await fetchPosts();
            }
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo eliminar la publicación.'));
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="space-y-5">
            {/* Encabezado y Acciones */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-current/10">
                <div>
                    <h3 className="text-lg font-semibold theme-text-primary flex items-center gap-2">
                        <MessageSquare size={19} className="theme-text-accent" />
                        <span>Tablón de Avisos y Material</span>
                    </h3>
                    <p className="text-xs theme-text-secondary font-normal mt-0.5">
                        Comunicados de la cátedra, guías PDF, imágenes, audios y videos de apoyo.
                    </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={fetchPosts}
                        className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                        title="Actualizar tablón"
                    >
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                    </button>

                    {canManage && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="apple-btn-primary px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                        >
                            <Plus size={15} />
                            <span>Publicar Aviso</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Listado de Publicaciones */}
            {loading ? (
                <div className="py-14 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={24} className="animate-spin theme-text-accent" />
                    <p className="text-xs uppercase tracking-widest theme-text-secondary">
                        Cargando tablón...
                    </p>
                </div>
            ) : posts.length === 0 ? (
                <div className="apple-card rounded-2xl p-10 text-center space-y-3">
                    <MessageSquare size={34} className="mx-auto theme-text-accent opacity-60" />
                    <p className="text-sm font-semibold theme-text-primary">
                        Aún no hay publicaciones en este tablón
                    </p>
                    <p className="text-xs theme-text-secondary font-normal max-w-md mx-auto">
                        {canManage
                            ? 'Comparte anuncios, guías PDF, diagramas o videos con los estudiantes de esta sección.'
                            : 'Cuando el docente publique avisos o material de estudio, aparecerán aquí.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {posts.map((post) => {
                        const authorName = post.user
                            ? `${post.user.firstName || ''} ${post.user.lastName || ''}`.trim()
                            : 'Docente';
                        const authorRole =
                            String(post.user?.role || '').toUpperCase() === 'ADMIN'
                                ? 'Admin'
                                : 'Docente';
                        const initials =
                            authorName
                                .split(' ')
                                .filter(Boolean)
                                .map((n) => n[0])
                                .join('')
                                .toUpperCase()
                                .slice(0, 2) || 'PR';

                        return (
                            <article
                                key={post.id}
                                className="apple-card rounded-2xl overflow-hidden border border-current/10"
                            >
                                <div className="glass-pill px-5 py-3.5 border-b border-current/10 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-9 h-9 rounded-xl apple-card flex items-center justify-center theme-text-accent text-xs font-semibold shrink-0">
                                            {initials}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <p className="text-xs font-semibold theme-text-primary truncate">
                                                    {authorName}
                                                </p>
                                                <span className="glass-pill text-[9px] uppercase tracking-widest px-2 py-0.5 rounded-full theme-text-accent">
                                                    {authorRole}
                                                </span>
                                            </div>
                                            <p className="text-[10px] theme-text-secondary font-normal flex items-center gap-1 mt-0.5">
                                                <Calendar size={11} className="theme-text-accent" />
                                                <span>{formatDateTime(post.createdAt)}</span>
                                            </p>
                                        </div>
                                    </div>

                                    {canManage && (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(post)}
                                                className="apple-btn-glass p-2 rounded-xl theme-text-primary cursor-pointer"
                                                title="Editar texto"
                                            >
                                                <Edit3 size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                disabled={deletingId === post.id}
                                                onClick={() => handleDeletePost(post)}
                                                className="apple-btn-glass p-2 rounded-xl text-rose-300 cursor-pointer disabled:opacity-50"
                                                title="Eliminar publicación"
                                            >
                                                {deletingId === post.id ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <Trash2 size={14} />
                                                )}
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="p-5 md:p-6 space-y-4">
                                    <div className="space-y-2">
                                        <h4 className="text-base font-semibold theme-text-primary leading-snug">
                                            {post.title}
                                        </h4>
                                        <p className="text-xs sm:text-sm theme-text-secondary font-normal leading-relaxed whitespace-pre-line">
                                            {post.content}
                                        </p>
                                    </div>

                                    {post.postAttachments?.length > 0 && (
                                        <div className="pt-3 border-t border-current/10 space-y-2.5">
                                            <p className="text-[10px] uppercase tracking-widest theme-text-secondary flex items-center gap-1.5">
                                                <Paperclip size={12} className="theme-text-accent" />
                                                <span>
                                                    Adjuntos ({post.postAttachments.length})
                                                </span>
                                            </p>
                                            <MediaAttachmentList attachments={post.postAttachments} />
                                        </div>
                                    )}
                                </div>
                            </article>
                        );
                    })}

                    {/* Paginación */}
                    {meta.totalPages > 1 && (
                        <div className="glass-pill rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                            <span className="theme-text-secondary font-normal">
                                Página <strong className="theme-text-primary">{meta.page}</strong> de{' '}
                                <strong className="theme-text-primary">{meta.totalPages}</strong> ·{' '}
                                {meta.total} {meta.total === 1 ? 'publicación' : 'publicaciones'}
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={page <= 1 || loading}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    className="apple-btn-glass px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <ChevronLeft size={14} />
                                    <span>Anterior</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={page >= meta.totalPages || loading}
                                    onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                                    className="apple-btn-glass px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <span>Siguiente</span>
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Modal Portalizado Crear / Editar Publicación */}
            {modalOpen &&
                createPortal(
                    <div
                        className="fixed inset-0 nautilus-modal-overlay z-[120] flex items-center justify-center p-4"
                        onClick={() => !saving && setModalOpen(false)}
                    >
                        <div
                            className="nautilus-modal rounded-[2.5rem] w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                                <div>
                                    <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                        Tablón de la Sección
                                    </span>
                                    <h3 className="text-2xl font-semibold theme-text-primary">
                                        {editingPost ? 'Editar Publicación' : 'Nueva Publicación'}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setModalOpen(false)}
                                    className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form
                                onSubmit={handleSavePost}
                                className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                            >
                                <div>
                                    <div className="flex justify-between items-center mb-1.5">
                                        <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1">
                                            Título *
                                        </label>
                                        <span className="text-[10px] theme-text-secondary">
                                            {form.title.length} / 180
                                        </span>
                                    </div>
                                    <input
                                        type="text"
                                        required
                                        maxLength={180}
                                        placeholder="Ej: Guía Unidad 1 — Fundamentos Multimedia"
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={form.title}
                                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Contenido *
                                    </label>
                                    <textarea
                                        required
                                        rows={5}
                                        placeholder="Escribe las instrucciones, avisos o enlaces de la clase..."
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs font-normal leading-relaxed resize-y"
                                        value={form.content}
                                        onChange={(e) => setForm({ ...form, content: e.target.value })}
                                    />
                                </div>

                                {editingPost ? (
                                    <div className="glass-pill p-3.5 rounded-xl text-[11px] theme-text-secondary font-normal">
                                        Al editar el texto, los archivos adjuntos originales de esta publicación se conservan intactos.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1">
                                                Adjuntos Multimedia (Opcional · Máx. 5)
                                            </label>
                                            <span className="text-[10px] theme-text-accent">
                                                {selectedFiles.length} / 5
                                            </span>
                                        </div>

                                        {selectedFiles.length < 5 && (
                                            <label className="apple-card border border-dashed border-current/25 rounded-2xl p-5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer hover:border-current/50 transition-colors">
                                                <Upload size={22} className="theme-text-accent" />
                                                <span className="text-xs font-semibold theme-text-primary">
                                                    Adjuntar PDFs, imágenes, audios o videos
                                                </span>
                                                <span className="text-[10px] theme-text-secondary font-normal">
                                                    Imágenes ≤ 5 MB · PDF/Audio ≤ 15 MB · Video ≤ 50 MB
                                                </span>
                                                <input
                                                    ref={fileInputRef}
                                                    type="file"
                                                    multiple
                                                    accept={CLASSROOM_FILE_ACCEPT}
                                                    className="hidden"
                                                    onChange={handleAddFiles}
                                                />
                                            </label>
                                        )}

                                        {selectedFiles.length > 0 && (
                                            <ul className="space-y-2">
                                                {selectedFiles.map((file, idx) => (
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
                                                            onClick={() => handleRemoveFile(idx)}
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
                                )}

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {saving && <Loader2 size={16} className="animate-spin" />}
                                    <span>
                                        {saving
                                            ? 'Guardando...'
                                            : editingPost
                                                ? 'Guardar Cambios'
                                                : 'Publicar en el Tablón'}
                                    </span>
                                </button>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default PostsTab;
