import axios from 'axios';

const baseURL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

const nautilusApi = axios.create({
    baseURL,
});

nautilusApi.interceptors.request.use((config) => {
    const token = localStorage.getItem('nautilus_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default nautilusApi;