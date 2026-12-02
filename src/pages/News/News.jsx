import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    Newspaper,
    Search,
    Calendar,
    User as UserIcon,
    ChevronLeft,
    ChevronRight,
    ArrowLeft,
    RefreshCw,
    AlertCircle,
    Image as ImageIcon,
    Loader2,
    X,
    Sparkles,
    Plus,
} from 'lucide-react';
import nautilusApi, { resolveMediaUrl, extractApiError } from '../../api/nautilusApi';
import { useAuth } from '../../context/AuthContext';

const PAGE_LIMIT = 6;

const formatDateLabel = (isoString) => {
    if (!isoString) return 'Sin fecha';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleDateString('es-VE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const formatFullDateTime = (isoString) => {
    if (!isoString) return 'Sin fecha';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString('es-VE', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const News = () => {
    const { id: routeNewsId } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();

    const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

    // Estado del listado paginado (GET /news)
    const [newsList, setNewsList] = useState([]);
    const [meta, setMeta] = useState({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 1 });
    const [loadingList, setLoadingList] = useState(false);
    const [listError, setListError] = useState('');

    const [searchInput, setSearchInput] = useState('');
    const [activeSearch, setActiveSearch] = useState('');
    const [page, setPage] = useState(1);

    // Estado de la vista de lectura completa (GET /news/:id)
    const [article, setArticle] = useState(null);
    const [loadingArticle, setLoadingArticle] = useState(false);
    const [articleError, setArticleError] = useState('');

    const goToNewsManager = () => {
        navigate('/app/admin-panel', { state: { activeTab: 'noticias' } });
    };

    const fetchNewsList = useCallback(async () => {
        setLoadingList(true);
        setListError('');
        try {
            const params = { page, limit: PAGE_LIMIT };
            if (activeSearch) params.search = activeSearch;

            const { data } = await nautilusApi.get('/news', { params });
            const items = Array.isArray(data?.data) ? data.data : [];
            const pagination = data?.meta || {
                total: items.length,
                page,
                limit: PAGE_LIMIT,
                totalPages: 1,
            };

            setNewsList(items);
            setMeta(pagination);
        } catch (err) {
            setListError(
                extractApiError(err, 'No se pudieron cargar las noticias institucionales.')
            );
        } finally {
            setLoadingList(false);
        }
    }, [page, activeSearch]);

    const fetchArticleDetail = useCallback(async (newsId) => {
        setLoadingArticle(true);
        setArticleError('');
        setArticle(null);
        try {
            const { data } = await nautilusApi.get(`/news/${newsId}`);
            setArticle(data);
        } catch (err) {
            const status = err?.response?.status;
            setArticleError(
                status === 404
                    ? 'La noticia solicitada no existe o no se encuentra publicada actualmente.'
                    : extractApiError(err, 'No se pudo cargar el contenido de la noticia.')
            );
        } finally {
            setLoadingArticle(false);
        }
    }, []);

    useEffect(() => {
        if (routeNewsId) {
            fetchArticleDetail(routeNewsId);
        } else {
            setArticle(null);
            setArticleError('');
            fetchNewsList();
        }
    }, [routeNewsId, fetchArticleDetail, fetchNewsList]);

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

    // --- VISTA DE DETALLE (LECTURA COMPLETA: /app/noticias/:id) ---
    if (routeNewsId) {
        const authorName = article?.user
            ? `${article.user.firstName || ''} ${article.user.lastName || ''}`.trim()
            : 'Administración UMC';
        const coverUrl = resolveMediaUrl(article?.mediaAsset?.fileUrl);

        return (
            <div className="max-w-4xl mx-auto space-y-6 pb-12 w-full">
                <div className="flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={() => navigate('/app/noticias')}
                        className="apple-btn-glass px-4 py-2.5 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                    >
                        <ArrowLeft size={15} />
                        <span>Volver a Noticias</span>
                    </button>

                    {article && (
                        <span className="glass-pill px-3.5 py-1.5 rounded-full text-[10px] uppercase tracking-[0.2em] theme-text-accent">
                            Comunicado #{article.id}
                        </span>
                    )}
                </div>

                {loadingArticle ? (
                    <div className="glass-panel rounded-[2.5rem] p-16 flex flex-col items-center justify-center gap-3">
                        <Loader2 size={28} className="animate-spin theme-text-accent" />
                        <p className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                            Cargando comunicado...
                        </p>
                    </div>
                ) : articleError ? (
                    <div className="glass-panel rounded-[2.5rem] p-12 text-center space-y-4">
                        <div className="w-14 h-14 rounded-2xl apple-card flex items-center justify-center mx-auto text-rose-300">
                            <AlertCircle size={26} />
                        </div>
                        <h2 className="text-xl font-semibold theme-text-primary">
                            Comunicado no disponible
                        </h2>
                        <p className="text-xs sm:text-sm theme-text-secondary font-normal max-w-md mx-auto">
                            {articleError}
                        </p>
                        <button
                            type="button"
                            onClick={() => navigate('/app/noticias')}
                            className="apple-btn-primary px-6 py-3 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
                        >
                            Ir al Tablón de Noticias
                        </button>
                    </div>
                ) : article ? (
                    <article className="glass-panel rounded-[2.5rem] overflow-hidden">
                        {coverUrl && (
                            <div className="w-full max-h-[420px] overflow-hidden border-b border-current/10 relative">
                                <img
                                    src={coverUrl}
                                    alt={article.title}
                                    className="w-full h-64 sm:h-80 md:h-96 object-cover"
                                />
                            </div>
                        )}

                        <div className="p-6 md:p-10 space-y-6">
                            <div className="flex flex-wrap items-center gap-3 text-xs theme-text-secondary">
                                <span className="glass-pill px-3 py-1 rounded-full flex items-center gap-1.5 text-[11px] theme-text-accent">
                                    <Calendar size={13} />
                                    <span>{formatFullDateTime(article.publishedAt)}</span>
                                </span>
                                <span className="glass-pill px-3 py-1 rounded-full flex items-center gap-1.5 text-[11px]">
                                    <UserIcon size={13} className="theme-text-accent" />
                                    <span>{authorName}</span>
                                </span>
                                {!article.isPublished && (
                                    <span className="glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-wider text-amber-300 border border-amber-400/35">
                                        Borrador (Vista Admin)
                                    </span>
                                )}
                            </div>

                            <h1 className="text-2xl sm:text-3xl md:text-4xl font-semibold theme-text-primary leading-tight tracking-tight">
                                {article.title}
                            </h1>

                            <div className="pt-6 border-t border-current/10">
                                <p className="text-sm sm:text-base theme-text-secondary font-normal leading-relaxed whitespace-pre-line">
                                    {article.summary}
                                </p>
                            </div>
                        </div>
                    </article>
                ) : null}
            </div>
        );
    }

    // --- VISTA PRINCIPAL: TABLÓN DE NOTICIAS (/app/noticias) ---
    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12 w-full">
            {/* Cabecera del Módulo */}
            <div className="glass-panel rounded-[2.25rem] p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <div className="inline-flex items-center gap-2 glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.2em] theme-text-accent mb-2">
                        <Sparkles size={12} />
                        <span>Comunicados Oficiales • UMC</span>
                    </div>
                    <h2 className="text-2xl md:text-3xl font-semibold theme-text-primary flex items-center gap-3 tracking-tight">
                        <Newspaper className="theme-text-accent shrink-0" size={26} />
                        <span>Noticias Institucionales</span>
                    </h2>
                    <p className="theme-text-secondary font-normal text-xs sm:text-sm mt-1">
                        Mantente al día con los anuncios académicos, calendarios y novedades oficiales de la universidad.
                    </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 w-full md:w-auto">
                    <button
                        type="button"
                        onClick={fetchNewsList}
                        className="apple-btn-glass px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                        title="Actualizar noticias"
                    >
                        <RefreshCw size={15} className={loadingList ? 'animate-spin' : ''} />
                        <span>Actualizar</span>
                    </button>

                    {isAdmin && (
                        <button
                            type="button"
                            onClick={goToNewsManager}
                            className="apple-btn-primary flex-1 md:flex-none px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <Plus size={16} />
                            <span>Nueva Noticia</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Barra de Búsqueda */}
            <form
                onSubmit={handleSearchSubmit}
                className="glass-panel p-4 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
                <div className="flex-1 relative">
                    <Search
                        className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                        size={17}
                    />
                    <input
                        type="text"
                        placeholder="Buscar comunicados por palabra clave..."
                        className="nautilus-input w-full pl-11 pr-9 py-3 rounded-xl outline-none text-xs"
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
                            <X size={15} />
                        </button>
                    )}
                </div>
                <button
                    type="submit"
                    className="apple-btn-primary px-6 py-3 rounded-xl text-xs uppercase tracking-wider shrink-0 cursor-pointer"
                >
                    Buscar
                </button>
            </form>

            {/* Error */}
            {listError && (
                <div className="glass-panel rounded-2xl p-5 border border-rose-400/40 bg-rose-500/10 flex items-center gap-3 text-xs theme-text-primary">
                    <AlertCircle size={18} className="text-rose-400 shrink-0" />
                    <span>{listError}</span>
                </div>
            )}

            {/* Listado de Tarjetas */}
            {loadingList ? (
                <div className="glass-panel rounded-[2.25rem] p-16 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={28} className="animate-spin theme-text-accent" />
                    <p className="text-xs uppercase tracking-[0.2em] theme-text-secondary">
                        Cargando comunicados...
                    </p>
                </div>
            ) : newsList.length === 0 ? (
                <div className="glass-panel rounded-[2.25rem] p-14 text-center space-y-3">
                    <Newspaper size={42} className="mx-auto theme-text-accent opacity-60" />
                    <h3 className="text-lg font-semibold theme-text-primary">
                        {activeSearch
                            ? `No se encontraron noticias para "${activeSearch}"`
                            : 'Aún no hay noticias publicadas'}
                    </h3>
                    <p className="text-xs theme-text-secondary font-normal max-w-md mx-auto">
                        {activeSearch
                            ? 'Intenta buscar con otros términos o limpia el filtro para ver todos los comunicados.'
                            : 'Cuando la administración publique nuevos avisos institucionales, aparecerán aquí.'}
                    </p>
                    <div className="pt-2 flex items-center justify-center gap-3">
                        {activeSearch && (
                            <button
                                type="button"
                                onClick={handleClearSearch}
                                className="apple-btn-glass px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                            >
                                Ver todas las noticias
                            </button>
                        )}
                        {!activeSearch && isAdmin && (
                            <button
                                type="button"
                                onClick={goToNewsManager}
                                className="apple-btn-primary px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                            >
                                <Plus size={15} />
                                <span>Crear primera noticia</span>
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {newsList.map((item) => {
                            const imageUrl = resolveMediaUrl(item.mediaAsset?.fileUrl);
                            const authorName = item.user
                                ? `${item.user.firstName || ''} ${item.user.lastName || ''}`.trim()
                                : 'Administración UMC';

                            return (
                                <article
                                    key={item.id}
                                    onClick={() => navigate(`/app/noticias/${item.id}`)}
                                    className="apple-card rounded-[2rem] overflow-hidden flex flex-col justify-between cursor-pointer group"
                                >
                                    <div>
                                        <div className="h-48 w-full overflow-hidden relative border-b border-current/10 flex items-center justify-center bg-current/5">
                                            {imageUrl ? (
                                                <img
                                                    src={imageUrl}
                                                    alt={item.title}
                                                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                                                />
                                            ) : (
                                                <ImageIcon size={32} className="theme-text-secondary opacity-40" />
                                            )}
                                            <span className="absolute top-3.5 left-3.5 glass-pill px-3 py-1 rounded-full text-[10px] uppercase tracking-wider theme-text-primary flex items-center gap-1.5">
                                                <Calendar size={11} className="theme-text-accent" />
                                                {formatDateLabel(item.publishedAt)}
                                            </span>
                                        </div>

                                        <div className="p-6 space-y-2.5">
                                            <h3 className="text-base font-semibold theme-text-primary leading-snug line-clamp-2">
                                                {item.title}
                                            </h3>
                                            <p className="text-xs theme-text-secondary font-normal leading-relaxed line-clamp-3">
                                                {item.summary}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="px-6 py-4 border-t border-current/10 flex items-center justify-between gap-2 text-[11px]">
                                        <span className="theme-text-secondary font-normal flex items-center gap-1.5 truncate">
                                            <UserIcon size={12} className="theme-text-accent shrink-0" />
                                            <span className="truncate">{authorName}</span>
                                        </span>
                                        <span className="theme-text-accent uppercase tracking-wider font-semibold flex items-center gap-1 shrink-0">
                                            <span>Leer más</span>
                                            <ChevronRight
                                                size={14}
                                                className="transition-transform duration-300 group-hover:translate-x-1"
                                            />
                                        </span>
                                    </div>
                                </article>
                            );
                        })}
                    </div>

                    {/* Paginación */}
                    {meta.totalPages > 1 && (
                        <div className="glass-panel rounded-2xl px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                            <span className="theme-text-secondary font-normal">
                                Página <strong className="theme-text-primary">{meta.page}</strong> de{' '}
                                <strong className="theme-text-primary">{meta.totalPages}</strong> ·{' '}
                                {meta.total} {meta.total === 1 ? 'comunicado' : 'comunicados'}
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={page <= 1 || loadingList}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    className="apple-btn-glass px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <ChevronLeft size={14} />
                                    <span>Anterior</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={page >= meta.totalPages || loadingList}
                                    onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                                    className="apple-btn-glass px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <span>Siguiente</span>
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    )}
                </>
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

export default News;
