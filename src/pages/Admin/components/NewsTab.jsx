import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Search,
    Plus,
    Edit3,
    Trash2,
    Eye,
    EyeOff,
    Image as ImageIcon,
    Upload,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    Calendar,
    User as UserIcon,
    Newspaper,
    Loader2,
    X,
} from 'lucide-react';
import nautilusApi, { resolveMediaUrl, extractApiError } from '../../../api/nautilusApi';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const PAGE_LIMIT = 8;

const EMPTY_NEWS_FORM = {
    title: '',
    summary: '',
    isPublished: true,
};

const formatDateTime = (isoString) => {
    if (!isoString) return 'Sin fecha';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('es-VE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const NewsTab = ({ onCountChange, showFeedback }) => {
    const [newsList, setNewsList] = useState([]);
    const [meta, setMeta] = useState({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 1 });
    const [loadingNews, setLoadingNews] = useState(false);

    const [searchInput, setSearchInput] = useState('');
    const [activeSearch, setActiveSearch] = useState('');
    const [page, setPage] = useState(1);

    // Modal Crear / Editar
    const [modalOpen, setModalOpen] = useState(false);
    const [editingNews, setEditingNews] = useState(null);
    const [form, setForm] = useState(EMPTY_NEWS_FORM);
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState('');
    const [saving, setSaving] = useState(false);
    const [togglingId, setTogglingId] = useState(null);

    // Modal Vista Previa Completa (GET /news/:id)
    const [detailModal, setDetailModal] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const fileInputRef = useRef(null);

    // Limpiar object URL al cambiar o desmontar
    useEffect(() => {
        if (!selectedFile) {
            setPreviewUrl('');
            return undefined;
        }
        const objectUrl = URL.createObjectURL(selectedFile);
        setPreviewUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [selectedFile]);

    const fetchNews = useCallback(async () => {
        setLoadingNews(true);
        try {
            const params = { page, limit: PAGE_LIMIT };
            if (activeSearch) params.search = activeSearch;

            const { data } = await nautilusApi.get('/news/admin/all', { params });
            const items = Array.isArray(data?.data) ? data.data : [];
            const pagination = data?.meta || {
                total: items.length,
                page,
                limit: PAGE_LIMIT,
                totalPages: 1,
            };

            setNewsList(items);
            setMeta(pagination);
            if (!activeSearch && onCountChange) {
                onCountChange(pagination.total);
            }
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudieron cargar las noticias institucionales.'));
        } finally {
            setLoadingNews(false);
        }
    }, [page, activeSearch, onCountChange, showFeedback]);

    useEffect(() => {
        fetchNews();
    }, [fetchNews]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setPage(1);
        setActiveSearch(searchInput.trim());
    };

    const handleClearSearch = () => {
        setSearchInput('');
        setActiveSearch('');
        setPage(1);
    };

    const openCreateModal = () => {
        setEditingNews(null);
        setForm(EMPTY_NEWS_FORM);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setModalOpen(true);
    };

    const openEditModal = (item) => {
        setEditingNews(item);
        setForm({
            title: item.title || '',
            summary: item.summary || '',
            isPublished: Boolean(item.isPublished),
        });
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setModalOpen(true);
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) {
            setSelectedFile(null);
            return;
        }
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            showFeedback('error', 'Formato de imagen no permitido. Usa JPG, PNG o WEBP.');
            e.target.value = '';
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            showFeedback('error', 'La imagen supera el peso máximo permitido de 5 MB.');
            e.target.value = '';
            return;
        }
        setSelectedFile(file);
    };

    const handleSaveNews = async (e) => {
        e.preventDefault();

        const cleanTitle = form.title.trim();
        const cleanSummary = form.summary.trim();

        if (!cleanTitle || !cleanSummary) {
            showFeedback('error', 'El título y el contenido de la noticia son obligatorios.');
            return;
        }
        if (cleanTitle.length > 180) {
            showFeedback('error', 'El título no puede superar los 180 caracteres.');
            return;
        }
        if (!editingNews && !selectedFile) {
            showFeedback('error', 'Debes adjuntar una imagen de portada (JPG, PNG o WEBP) para crear la noticia.');
            return;
        }

        setSaving(true);
        try {
            if (editingNews) {
                if (selectedFile) {
                    const formData = new FormData();
                    formData.append('title', cleanTitle);
                    formData.append('summary', cleanSummary);
                    formData.append('isPublished', String(form.isPublished));
                    formData.append('file', selectedFile);

                    await nautilusApi.patch(`/news/${editingNews.id}`, formData, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                    });
                } else {
                    await nautilusApi.patch(`/news/${editingNews.id}`, {
                        title: cleanTitle,
                        summary: cleanSummary,
                        isPublished: form.isPublished,
                    });
                }
                showFeedback('success', `Noticia "${cleanTitle}" actualizada correctamente.`);
            } else {
                const formData = new FormData();
                formData.append('title', cleanTitle);
                formData.append('summary', cleanSummary);
                formData.append('isPublished', String(form.isPublished));
                formData.append('file', selectedFile);

                await nautilusApi.post('/news', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                showFeedback(
                    'success',
                    form.isPublished
                        ? 'Noticia publicada exitosamente en el tablón institucional.'
                        : 'Borrador guardado correctamente (oculto para estudiantes y docentes).'
                );
                setPage(1);
            }

            setModalOpen(false);
            setSelectedFile(null);
            await fetchNews();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo guardar la noticia.'));
        } finally {
            setSaving(false);
        }
    };

    const handleTogglePublish = async (item) => {
        setTogglingId(item.id);
        try {
            const nextState = !item.isPublished;
            await nautilusApi.patch(`/news/${item.id}`, { isPublished: nextState });
            showFeedback(
                'success',
                nextState
                    ? `Noticia "${item.title}" publicada y visible para la comunidad.`
                    : `Noticia "${item.title}" movida a borradores.`
            );
            await fetchNews();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo cambiar el estado de publicación.'));
        } finally {
            setTogglingId(null);
        }
    };

    const handleDeleteNews = async (item) => {
        const confirmed = window.confirm(
            `¿Eliminar permanentemente la noticia "${item.title}"?\n\nTambién se borrará su imagen de portada del servidor.`
        );
        if (!confirmed) return;

        try {
            await nautilusApi.delete(`/news/${item.id}`);
            showFeedback('success', `Noticia #${item.id} eliminada exitosamente.`);
            if (newsList.length === 1 && page > 1) {
                setPage((p) => p - 1);
            } else {
                await fetchNews();
            }
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo eliminar la noticia.'));
        }
    };

    const handleOpenDetail = async (id) => {
        setLoadingDetail(true);
        setDetailModal({ loading: true });
        try {
            const { data } = await nautilusApi.get(`/news/${id}`);
            setDetailModal(data);
        } catch (err) {
            setDetailModal(null);
            showFeedback('error', extractApiError(err, 'No se pudo cargar el detalle de la noticia.'));
        } finally {
            setLoadingDetail(false);
        }
    };

    const currentCoverPreview =
        previewUrl || (editingNews?.mediaAsset?.fileUrl ? resolveMediaUrl(editingNews.mediaAsset.fileUrl) : '');

    return (
        <div className="space-y-5">
            {/* Barra de Búsqueda + Acciones */}
            <div className="glass-panel p-4 rounded-2xl flex flex-col md:flex-row items-stretch md:items-center gap-3">
                <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2">
                    <div className="flex-1 relative">
                        <Search
                            className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                            size={17}
                        />
                        <input
                            type="text"
                            placeholder="Buscar comunicados por título o contenido..."
                            className="nautilus-input w-full pl-11 pr-9 py-2.5 rounded-xl outline-none text-xs"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                        />
                        {(searchInput || activeSearch) && (
                            <button
                                type="button"
                                onClick={handleClearSearch}
                                className="absolute right-3 top-1/2 -translate-y-1/2 theme-text-secondary hover:theme-text-primary cursor-pointer"
                                title="Limpiar búsqueda"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                    <button
                        type="submit"
                        className="apple-btn-glass px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                        Buscar
                    </button>
                </form>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={fetchNews}
                        className="apple-btn-glass p-2.5 rounded-xl cursor-pointer"
                        title="Recargar noticias"
                    >
                        <RefreshCw size={15} className={loadingNews ? 'animate-spin' : ''} />
                    </button>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="apple-btn-primary flex-1 md:flex-none px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                        <Plus size={16} />
                        <span>Nueva Noticia</span>
                    </button>
                </div>
            </div>

            {/* Tabla de Noticias */}
            <div className="glass-panel rounded-[2.25rem] overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar w-full">
                    {loadingNews ? (
                        <div className="p-12 flex flex-col items-center justify-center gap-3">
                            <Loader2 size={26} className="animate-spin theme-text-accent" />
                            <p className="text-xs theme-text-secondary uppercase tracking-widest">
                                Cargando noticias institucionales...
                            </p>
                        </div>
                    ) : newsList.length === 0 ? (
                        <div className="p-12 text-center space-y-3">
                            <Newspaper size={34} className="mx-auto theme-text-accent opacity-70" />
                            <p className="text-sm font-semibold theme-text-primary">
                                {activeSearch
                                    ? `Sin resultados para "${activeSearch}"`
                                    : 'Aún no hay comunicados registrados'}
                            </p>
                            <p className="text-xs theme-text-secondary max-w-md mx-auto">
                                Publica noticias oficiales con imagen de portada para informar a estudiantes y docentes desde su tablero.
                            </p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-sm min-w-[880px]">
                            <thead>
                            <tr className="glass-pill border-b border-current/10">
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Comunicado
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Autor / Fecha
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-center">
                                    Estado
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-right">
                                    Acciones
                                </th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-current/10">
                            {newsList.map((item) => {
                                const imageUrl = resolveMediaUrl(item.mediaAsset?.fileUrl);
                                const authorName = item.user
                                    ? `${item.user.firstName || ''} ${item.user.lastName || ''}`.trim()
                                    : 'Administración UMC';

                                return (
                                    <tr key={item.id} className="hover:bg-current/5 transition-colors">
                                        <td className="px-6 py-4 max-w-md">
                                            <div className="flex items-center gap-4">
                                                <div className="w-20 h-14 rounded-xl overflow-hidden apple-card shrink-0 flex items-center justify-center">
                                                    {imageUrl ? (
                                                        <img
                                                            src={imageUrl}
                                                            alt={item.title}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <ImageIcon size={18} className="theme-text-secondary" />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold theme-text-primary text-xs leading-snug line-clamp-1">
                                                        {item.title}
                                                    </p>
                                                    <p className="text-[11px] theme-text-secondary font-normal line-clamp-2 mt-1">
                                                        {item.summary}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap space-y-1">
                                            <p className="text-xs font-semibold theme-text-primary flex items-center gap-1.5">
                                                <UserIcon size={12} className="theme-text-accent" />
                                                <span>{authorName}</span>
                                            </p>
                                            <p className="text-[11px] theme-text-secondary font-normal flex items-center gap-1.5">
                                                <Calendar size={12} className="theme-text-accent" />
                                                <span>{formatDateTime(item.publishedAt)}</span>
                                            </p>
                                        </td>
                                        <td className="px-6 py-4 text-center whitespace-nowrap">
                                            <button
                                                type="button"
                                                disabled={togglingId === item.id}
                                                onClick={() => handleTogglePublish(item)}
                                                className={`glass-pill text-[10px] uppercase tracking-widest px-3 py-1.5 rounded-full inline-flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 ${
                                                    item.isPublished
                                                        ? 'text-emerald-400 border border-emerald-400/35'
                                                        : 'text-amber-300 border border-amber-400/35'
                                                }`}
                                                title={
                                                    item.isPublished
                                                        ? 'Clic para mover a borrador'
                                                        : 'Clic para publicar ahora'
                                                }
                                            >
                                                {togglingId === item.id ? (
                                                    <Loader2 size={12} className="animate-spin" />
                                                ) : item.isPublished ? (
                                                    <Eye size={12} />
                                                ) : (
                                                    <EyeOff size={12} />
                                                )}
                                                <span>{item.isPublished ? 'Publicada' : 'Borrador'}</span>
                                            </button>
                                        </td>
                                        <td className="px-6 py-4 text-right whitespace-nowrap">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenDetail(item.id)}
                                                    className="apple-btn-glass p-2 rounded-xl theme-text-accent cursor-pointer"
                                                    title="Vista previa"
                                                >
                                                    <Eye size={16} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(item)}
                                                    className="apple-btn-glass p-2 rounded-xl theme-text-primary cursor-pointer"
                                                    title="Editar noticia"
                                                >
                                                    <Edit3 size={16} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteNews(item)}
                                                    className="apple-btn-glass p-2 rounded-xl text-rose-300 cursor-pointer"
                                                    title="Eliminar noticia"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Paginación */}
                {meta.totalPages > 1 && (
                    <div className="px-6 py-4 border-t border-current/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                        <span className="theme-text-secondary font-normal">
                            Mostrando página <strong className="theme-text-primary">{meta.page}</strong> de{' '}
                            <strong className="theme-text-primary">{meta.totalPages}</strong> ({meta.total}{' '}
                            {meta.total === 1 ? 'noticia' : 'noticias'})
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={page <= 1 || loadingNews}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="apple-btn-glass px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft size={14} />
                                <span>Anterior</span>
                            </button>
                            <button
                                type="button"
                                disabled={page >= meta.totalPages || loadingNews}
                                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                                className="apple-btn-glass px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <span>Siguiente</span>
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal Crear / Editar Noticia */}
            {modalOpen && (
                <div
                    className="fixed inset-0 bg-[#112250]/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => !saving && setModalOpen(false)}
                >
                    <div
                        className="glass-panel rounded-[2.5rem] w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                            <div>
                                <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                    Comunicación Institucional
                                </span>
                                <h3 className="text-2xl font-semibold theme-text-primary">
                                    {editingNews ? 'Editar Noticia' : 'Crear Nueva Noticia'}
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
                            onSubmit={handleSaveNews}
                            className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                        >
                            <div>
                                <div className="flex justify-between items-center mb-1.5">
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1">
                                        Título del Comunicado *
                                    </label>
                                    <span className="text-[10px] theme-text-secondary">
                                        {form.title.length} / 180
                                    </span>
                                </div>
                                <input
                                    type="text"
                                    required
                                    maxLength={180}
                                    placeholder="Ej: Inicio del proceso de inscripciones 2026-2"
                                    className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                    value={form.title}
                                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                                />
                            </div>

                            <div>
                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                    Contenido / Resumen Completo *
                                </label>
                                <textarea
                                    required
                                    rows={6}
                                    placeholder="Redacta el comunicado completo dirigido a la comunidad UMC..."
                                    className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs font-normal leading-relaxed resize-y"
                                    value={form.summary}
                                    onChange={(e) => setForm({ ...form, summary: e.target.value })}
                                />
                            </div>

                            {/* Imagen de Portada */}
                            <div>
                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                    Imagen de Portada {editingNews ? '(Opcional: reemplaza la actual)' : '*'}
                                </label>

                                {currentCoverPreview && (
                                    <div className="mb-3 rounded-2xl overflow-hidden border border-current/15 relative max-h-56">
                                        <img
                                            src={currentCoverPreview}
                                            alt="Vista previa portada"
                                            className="w-full h-52 object-cover"
                                        />
                                        <span className="absolute bottom-2.5 left-2.5 glass-pill text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-lg theme-text-primary">
                                            {selectedFile ? `Nueva: ${selectedFile.name}` : 'Portada actual'}
                                        </span>
                                    </div>
                                )}

                                <label className="apple-card border border-dashed border-current/25 rounded-2xl p-5 flex flex-col items-center justify-center gap-2 text-center cursor-pointer hover:border-current/50 transition-colors">
                                    <Upload size={22} className="theme-text-accent" />
                                    <span className="text-xs font-semibold theme-text-primary">
                                        {selectedFile
                                            ? selectedFile.name
                                            : editingNews
                                                ? 'Haz clic para sustituir la portada actual'
                                                : 'Haz clic para seleccionar la imagen de portada'}
                                    </span>
                                    <span className="text-[11px] theme-text-secondary font-normal">
                                        Formatos admitidos: JPG, PNG o WEBP (Máx. 5 MB)
                                    </span>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        className="hidden"
                                        onChange={handleFileChange}
                                    />
                                </label>
                            </div>

                            {/* Estado de Publicación */}
                            <label className="apple-card p-4 rounded-2xl flex items-center justify-between gap-4 cursor-pointer">
                                <div>
                                    <p className="text-xs font-semibold theme-text-primary">
                                        Publicar inmediatamente
                                    </p>
                                    <p className="text-[11px] theme-text-secondary font-normal mt-0.5">
                                        Si lo desactivas, se guardará como borrador visible únicamente para administradores.
                                    </p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={form.isPublished}
                                    onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                                    className="w-5 h-5 accent-emerald-400 cursor-pointer shrink-0"
                                />
                            </label>

                            <button
                                type="submit"
                                disabled={saving}
                                className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {saving && <Loader2 size={16} className="animate-spin" />}
                                <span>
                                    {saving
                                        ? 'Guardando...'
                                        : editingNews
                                            ? 'Guardar Cambios'
                                            : form.isPublished
                                                ? 'Publicar Noticia'
                                                : 'Guardar Borrador'}
                                </span>
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Vista Previa Completa */}
            {detailModal && (
                <div
                    className="fixed inset-0 bg-[#112250]/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => setDetailModal(null)}
                >
                    <div
                        className="glass-panel rounded-[2.5rem] w-full max-w-3xl overflow-hidden max-h-[92vh] flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-6 border-b border-current/10 flex justify-between items-center shrink-0">
                            <span className="glass-pill text-[10px] uppercase tracking-[0.2em] px-3 py-1 rounded-full theme-text-accent">
                                Vista Previa del Comunicado
                            </span>
                            <button
                                type="button"
                                onClick={() => setDetailModal(null)}
                                className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="overflow-y-auto custom-scrollbar p-6 md:p-8 space-y-5">
                            {loadingDetail ? (
                                <div className="py-14 flex justify-center">
                                    <Loader2 size={26} className="animate-spin theme-text-accent" />
                                </div>
                            ) : (
                                <>
                                    {detailModal.mediaAsset?.fileUrl && (
                                        <div className="rounded-3xl overflow-hidden border border-current/15 max-h-80">
                                            <img
                                                src={resolveMediaUrl(detailModal.mediaAsset.fileUrl)}
                                                alt={detailModal.title}
                                                className="w-full h-72 object-cover"
                                            />
                                        </div>
                                    )}

                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] theme-text-secondary">
                                            <span
                                                className={`glass-pill px-3 py-1 rounded-full uppercase tracking-wider text-[10px] ${
                                                    detailModal.isPublished
                                                        ? 'text-emerald-400'
                                                        : 'text-amber-300'
                                                }`}
                                            >
                                                {detailModal.isPublished ? 'Publicada' : 'Borrador'}
                                            </span>
                                            <span className="flex items-center gap-1.5">
                                                <Calendar size={12} className="theme-text-accent" />
                                                {formatDateTime(detailModal.publishedAt)}
                                            </span>
                                            {detailModal.user && (
                                                <span className="flex items-center gap-1.5">
                                                    <UserIcon size={12} className="theme-text-accent" />
                                                    {detailModal.user.firstName} {detailModal.user.lastName}
                                                </span>
                                            )}
                                        </div>

                                        <h3 className="text-2xl font-semibold theme-text-primary leading-tight">
                                            {detailModal.title}
                                        </h3>

                                        <p className="text-sm theme-text-secondary font-normal leading-relaxed whitespace-pre-line pt-2 border-t border-current/10">
                                            {detailModal.summary}
                                        </p>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default NewsTab;
