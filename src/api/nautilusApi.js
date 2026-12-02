import axios from 'axios';

export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(
    /\/+$/,
    ''
);

const nautilusApi = axios.create({
    baseURL: API_BASE_URL,
});

nautilusApi.interceptors.request.use((config) => {
    const token = localStorage.getItem('nautilus_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

/**
 * Resuelve rutas relativas del backend (ej. /uploads/news/xxx.webp) a URL absolutas.
 */
export const resolveMediaUrl = (fileUrl) => {
    if (!fileUrl) return '';
    if (/^(https?:|blob:|data:)/i.test(fileUrl)) return fileUrl;
    const normalized = fileUrl.startsWith('/') ? fileUrl : `/${fileUrl}`;
    return `${API_BASE_URL}${normalized}`;
};

/**
 * Extrae mensajes legibles de respuestas de error de NestJS / Axios.
 */
export const extractApiError = (err, fallback = 'Ocurrió un error al procesar la solicitud.') => {
    const data = err?.response?.data;
    if (!data) return fallback;
    if (Array.isArray(data.message)) return data.message.join(' · ');
    if (typeof data.message === 'string') return data.message;
    return fallback;
};

export default nautilusApi;
