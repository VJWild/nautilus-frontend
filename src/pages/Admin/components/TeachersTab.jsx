import React, { useState, useMemo } from 'react';
import {
    Search,
    Plus,
    Edit3,
    Trash2,
    Eye,
    Mail,
    Phone,
    KeyRound,
    BookOpen,
    Loader2,
    X,
} from 'lucide-react';
import nautilusApi from '../../../api/nautilusApi';

const EMPTY_TEACHER_FORM = {
    nationalId: '',
    firstName: '',
    lastName: '',
    email: '',
    phoneNumber: '',
    birthDate: '',
    password: '',
};

const toDateInputValue = (isoString) => (isoString ? String(isoString).slice(0, 10) : '');

const formatDateLabel = (isoString) => {
    if (!isoString) return 'No definida';
    const [year, month, day] = String(isoString).slice(0, 10).split('-');
    if (!year || !month || !day) return isoString;
    return `${day}/${month}/${year}`;
};

const extractApiError = (err, fallback) => {
    const data = err?.response?.data;
    if (!data) return fallback;
    if (Array.isArray(data.message)) return data.message.join(' · ');
    if (typeof data.message === 'string') return data.message;
    return fallback;
};

const TeachersTab = ({ teachers, loadingTeachers, onRefreshTeachers, showFeedback }) => {
    const [teacherSearch, setTeacherSearch] = useState('');
    const [teacherModalOpen, setTeacherModalOpen] = useState(false);
    const [editingTeacher, setEditingTeacher] = useState(null);
    const [teacherForm, setTeacherForm] = useState(EMPTY_TEACHER_FORM);
    const [savingTeacher, setSavingTeacher] = useState(false);

    const [teacherDetailModal, setTeacherDetailModal] = useState(null);
    const [loadingTeacherDetail, setLoadingTeacherDetail] = useState(false);

    const openCreateModal = () => {
        setEditingTeacher(null);
        setTeacherForm(EMPTY_TEACHER_FORM);
        setTeacherModalOpen(true);
    };

    const openEditModal = (teacher) => {
        setEditingTeacher(teacher);
        setTeacherForm({
            nationalId: teacher.nationalId || '',
            firstName: teacher.firstName || '',
            lastName: teacher.lastName || '',
            email: teacher.email || '',
            phoneNumber: teacher.phoneNumber || '',
            birthDate: toDateInputValue(teacher.birthDate),
            password: '',
        });
        setTeacherModalOpen(true);
    };

    const handleViewDetail = async (teacherId) => {
        setLoadingTeacherDetail(true);
        setTeacherDetailModal({ loading: true });
        try {
            const { data } = await nautilusApi.get(`/teachers/${teacherId}`);
            setTeacherDetailModal(data);
        } catch (err) {
            setTeacherDetailModal(null);
            showFeedback('error', extractApiError(err, 'No se pudo obtener el detalle del docente.'));
        } finally {
            setLoadingTeacherDetail(false);
        }
    };

    const handleSaveTeacher = async (e) => {
        e.preventDefault();
        const cleanCedula = teacherForm.nationalId.replace(/\D/g, '');
        if (cleanCedula.length < 6 || cleanCedula.length > 10) {
            showFeedback('error', 'La cédula debe contener entre 6 y 10 dígitos numéricos (sin prefijo PROF-).');
            return;
        }
        if (teacherForm.password && teacherForm.password.length < 6) {
            showFeedback('error', 'La contraseña debe tener al menos 6 caracteres.');
            return;
        }

        const payload = {
            nationalId: cleanCedula,
            firstName: teacherForm.firstName.trim(),
            lastName: teacherForm.lastName.trim(),
            email: teacherForm.email.trim(),
            phoneNumber: teacherForm.phoneNumber.trim(),
            birthDate: teacherForm.birthDate,
        };
        if (teacherForm.password.trim()) {
            payload.password = teacherForm.password.trim();
        }

        setSavingTeacher(true);
        try {
            if (editingTeacher) {
                await nautilusApi.patch(`/teachers/${editingTeacher.id}`, payload);
                showFeedback('success', `Datos de ${payload.firstName} ${payload.lastName} actualizados.`);
            } else {
                await nautilusApi.post('/teachers', payload);
                const generatedHint = payload.password
                    ? 'con contraseña personalizada'
                    : `con clave temporal ${cleanCedula}${payload.firstName[0] || ''}${payload.lastName[0] || ''}`;
                showFeedback('success', `Docente registrado (PROF-${cleanCedula}) ${generatedHint}.`);
            }
            setTeacherModalOpen(false);
            await onRefreshTeachers();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo guardar el registro del docente.'));
        } finally {
            setSavingTeacher(false);
        }
    };

    const handleDeleteTeacher = async (teacher) => {
        const fullName = `${teacher.firstName} ${teacher.lastName}`.trim();
        const confirmed = window.confirm(
            `¿Eliminar al profesor ${fullName} (PROF-${teacher.nationalId})?\n\nSus secciones asociadas no se borrarán; quedarán sin docente asignado para reasignarlas luego.`
        );
        if (!confirmed) return;

        try {
            await nautilusApi.delete(`/teachers/${teacher.id}`);
            showFeedback('success', `Docente ${fullName} eliminado correctamente.`);
            await onRefreshTeachers();
        } catch (err) {
            showFeedback('error', extractApiError(err, 'No se pudo eliminar al docente.'));
        }
    };

    const defaultPasswordPreview = useMemo(() => {
        const ced = teacherForm.nationalId.replace(/\D/g, '');
        const f = teacherForm.firstName.trim()[0] || '';
        const l = teacherForm.lastName.trim()[0] || '';
        if (!ced || !f || !l) return 'Cédula + InicialNombre + InicialApellido';
        return `${ced}${f}${l}`;
    }, [teacherForm.nationalId, teacherForm.firstName, teacherForm.lastName]);

    const filteredTeachers = useMemo(() => {
        const q = teacherSearch.trim().toLowerCase();
        if (!q) return teachers;
        return teachers.filter((t) => {
            const fullName = `${t.firstName || ''} ${t.lastName || ''}`.toLowerCase();
            const code = `prof-${t.nationalId || ''}`.toLowerCase();
            const email = (t.email || '').toLowerCase();
            return fullName.includes(q) || code.includes(q) || email.includes(q);
        });
    }, [teachers, teacherSearch]);

    return (
        <div className="space-y-5">
            {/* Buscador + Botón Crear */}
            <div className="glass-panel p-4 rounded-2xl flex flex-col md:flex-row items-center gap-4">
                <div className="flex-1 relative w-full">
                    <Search
                        className="absolute left-4 top-1/2 -translate-y-1/2 theme-text-secondary"
                        size={18}
                    />
                    <input
                        type="text"
                        placeholder="Buscar docente por nombre, cédula (PROF-) o correo..."
                        className="nautilus-input w-full pl-11 pr-4 py-3 rounded-xl outline-none text-xs"
                        value={teacherSearch}
                        onChange={(e) => setTeacherSearch(e.target.value)}
                    />
                </div>
                <button
                    onClick={openCreateModal}
                    className="apple-btn-primary w-full md:w-auto px-5 py-3 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                    <Plus size={16} />
                    <span>Nuevo Profesor</span>
                </button>
            </div>

            {/* Tabla de Profesores */}
            <div className="glass-panel rounded-[2.25rem] overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar w-full">
                    {loadingTeachers ? (
                        <div className="p-12 flex flex-col items-center justify-center gap-3">
                            <Loader2 size={26} className="animate-spin theme-text-accent" />
                            <p className="text-xs theme-text-secondary uppercase tracking-widest">
                                Cargando docentes...
                            </p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-sm min-w-[820px]">
                            <thead>
                            <tr className="glass-pill border-b border-current/10">
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Docente
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Acceso (Login)
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest">
                                    Contacto
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-center">
                                    Secciones
                                </th>
                                <th className="px-6 py-4 text-[10px] theme-text-secondary uppercase tracking-widest text-right">
                                    Acciones
                                </th>
                            </tr>
                            </thead>
                            <tbody className="divide-y divide-current/10">
                            {filteredTeachers.map((t) => {
                                const fullName = `${t.firstName || ''} ${t.lastName || ''}`.trim();
                                const sectionsCount = t._count?.sections ?? 0;
                                return (
                                    <tr key={t.id} className="hover:bg-current/5 transition-colors">
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl apple-card flex items-center justify-center theme-text-accent font-semibold text-xs shrink-0 uppercase">
                                                    {`${t.firstName?.[0] || ''}${t.lastName?.[0] || ''}` || 'PR'}
                                                </div>
                                                <div>
                                                    <p className="font-semibold theme-text-primary leading-tight">
                                                        {fullName}
                                                    </p>
                                                    <p className="text-[11px] theme-text-secondary">
                                                        Nac: {formatDateLabel(t.birthDate)}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                                <span className="glass-pill text-[11px] font-semibold theme-text-accent px-3 py-1 rounded-lg uppercase tracking-wider">
                                                    PROF-{t.nationalId}
                                                </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap space-y-1">
                                            <p className="text-xs theme-text-secondary flex items-center gap-2">
                                                <Mail size={12} className="theme-text-accent" />
                                                {t.email}
                                            </p>
                                            <p className="text-xs theme-text-secondary flex items-center gap-2">
                                                <Phone size={12} className="text-emerald-400" />
                                                {t.phoneNumber || 'Sin teléfono'}
                                            </p>
                                        </td>
                                        <td className="px-6 py-4 text-center whitespace-nowrap">
                                                <span className="glass-pill text-[10px] uppercase px-3 py-1.5 rounded-lg theme-text-primary">
                                                    {sectionsCount} {sectionsCount === 1 ? 'sección' : 'secciones'}
                                                </span>
                                        </td>
                                        <td className="px-6 py-4 text-right whitespace-nowrap">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    onClick={() => handleViewDetail(t.id)}
                                                    className="apple-btn-glass p-2 rounded-xl theme-text-accent cursor-pointer"
                                                    title="Ver carga académica"
                                                >
                                                    <Eye size={16} />
                                                </button>
                                                <button
                                                    onClick={() => openEditModal(t)}
                                                    className="apple-btn-glass p-2 rounded-xl theme-text-primary cursor-pointer"
                                                    title="Editar docente"
                                                >
                                                    <Edit3 size={16} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteTeacher(t)}
                                                    className="apple-btn-glass p-2 rounded-xl text-rose-300 cursor-pointer"
                                                    title="Eliminar docente"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredTeachers.length === 0 && (
                                <tr>
                                    <td
                                        colSpan="5"
                                        className="px-6 py-12 text-center theme-text-secondary text-xs"
                                    >
                                        No hay docentes registrados que coincidan con la búsqueda.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* Modal Crear / Editar Profesor */}
            {teacherModalOpen && (
                <div
                    className="fixed inset-0 bg-[#112250]/70 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => setTeacherModalOpen(false)}
                >
                    <div
                        className="glass-panel rounded-[2.5rem] w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                            <div>
                                <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                    Directorio Docente
                                </span>
                                <h3 className="text-2xl font-semibold theme-text-primary">
                                    {editingTeacher ? 'Editar Docente' : 'Registrar Nuevo Docente'}
                                </h3>
                            </div>
                            <button
                                onClick={() => setTeacherModalOpen(false)}
                                className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form
                            onSubmit={handleSaveTeacher}
                            className="p-6 md:p-8 space-y-5 overflow-y-auto custom-scrollbar"
                        >
                            {!editingTeacher && (
                                <div className="glass-pill p-4 rounded-2xl flex items-start gap-3">
                                    <KeyRound size={18} className="theme-text-accent shrink-0 mt-0.5" />
                                    <div className="text-xs theme-text-secondary space-y-1">
                                        <p>
                                            El profesor iniciará sesión con:{' '}
                                            <span className="theme-text-primary font-semibold">
                                                PROF-{teacherForm.nationalId.replace(/\D/g, '') || '12345678'}
                                            </span>
                                        </p>
                                        <p>
                                            Si dejas la contraseña vacía, se asignará automáticamente:{' '}
                                            <span className="text-emerald-300 font-semibold">
                                                {defaultPasswordPreview}
                                            </span>
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Nombres *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Ej: Carlos"
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={teacherForm.firstName}
                                        onChange={(e) =>
                                            setTeacherForm({ ...teacherForm, firstName: e.target.value })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Apellidos *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Ej: Pérez"
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={teacherForm.lastName}
                                        onChange={(e) =>
                                            setTeacherForm({ ...teacherForm, lastName: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Cédula (solo dígitos, sin PROF-) *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="12345678"
                                        maxLength={10}
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={teacherForm.nationalId}
                                        onChange={(e) =>
                                            setTeacherForm({
                                                ...teacherForm,
                                                nationalId: e.target.value.replace(/\D/g, ''),
                                            })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Fecha de Nacimiento *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={teacherForm.birthDate}
                                        onChange={(e) =>
                                            setTeacherForm({ ...teacherForm, birthDate: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Correo Electrónico *
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        placeholder="cperez@umc.edu.ve"
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={teacherForm.email}
                                        onChange={(e) =>
                                            setTeacherForm({ ...teacherForm, email: e.target.value })
                                        }
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                        Teléfono *
                                    </label>
                                    <input
                                        type="tel"
                                        required
                                        placeholder="0414-1234567"
                                        className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                        value={teacherForm.phoneNumber}
                                        onChange={(e) =>
                                            setTeacherForm({
                                                ...teacherForm,
                                                phoneNumber: e.target.value,
                                            })
                                        }
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-[10px] theme-text-secondary uppercase tracking-wider ml-1 mb-1.5 block">
                                    {editingTeacher
                                        ? 'Nueva Contraseña (opcional, dejar vacío para mantener la actual)'
                                        : 'Contraseña Personalizada (opcional, mín. 6 caracteres)'}
                                </label>
                                <input
                                    type="password"
                                    minLength={6}
                                    placeholder={
                                        editingTeacher
                                            ? 'Dejar vacío para no cambiar'
                                            : 'Opcional (se generará automáticamente si se omite)'
                                    }
                                    className="nautilus-input w-full p-3.5 rounded-2xl outline-none text-xs"
                                    value={teacherForm.password}
                                    onChange={(e) =>
                                        setTeacherForm({ ...teacherForm, password: e.target.value })
                                    }
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={savingTeacher}
                                className="apple-btn-primary w-full py-4 rounded-2xl text-xs uppercase tracking-wider flex justify-center items-center gap-2 cursor-pointer"
                            >
                                {savingTeacher && <Loader2 size={16} className="animate-spin" />}
                                <span>
                                    {savingTeacher
                                        ? 'Guardando...'
                                        : editingTeacher
                                            ? 'Actualizar Docente'
                                            : 'Crear Perfil Docente'}
                                </span>
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Detalle de Docente (GET /teachers/:id) */}
            {teacherDetailModal && (
                <div
                    className="fixed inset-0 bg-[#112250]/70 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={() => setTeacherDetailModal(null)}
                >
                    <div
                        className="glass-panel rounded-[2.5rem] w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-6 md:p-8 border-b border-current/10 flex justify-between items-center shrink-0">
                            <div>
                                <span className="text-[10px] uppercase tracking-[0.2em] theme-text-accent block mb-1">
                                    Carga Académica
                                </span>
                                <h3 className="text-2xl font-semibold theme-text-primary">
                                    {loadingTeacherDetail
                                        ? 'Cargando...'
                                        : `${teacherDetailModal.firstName} ${teacherDetailModal.lastName}`}
                                </h3>
                            </div>
                            <button
                                onClick={() => setTeacherDetailModal(null)}
                                className="apple-btn-glass w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar space-y-5">
                            {loadingTeacherDetail ? (
                                <div className="py-10 flex justify-center">
                                    <Loader2 size={24} className="animate-spin theme-text-accent" />
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                        <div className="apple-card p-3.5 rounded-2xl">
                                            <p className="text-[10px] uppercase theme-text-secondary">
                                                Usuario de Acceso
                                            </p>
                                            <p className="font-semibold theme-text-accent mt-1">
                                                PROF-{teacherDetailModal.nationalId}
                                            </p>
                                        </div>
                                        <div className="apple-card p-3.5 rounded-2xl">
                                            <p className="text-[10px] uppercase theme-text-secondary">
                                                Contacto
                                            </p>
                                            <p className="font-semibold theme-text-primary mt-1">
                                                {teacherDetailModal.email}
                                            </p>
                                            <p className="theme-text-secondary">
                                                {teacherDetailModal.phoneNumber}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <h4 className="text-xs uppercase tracking-widest theme-text-secondary flex items-center gap-2">
                                            <BookOpen size={15} className="theme-text-accent" />
                                            <span>
                                                Secciones Asignadas ({teacherDetailModal.sections?.length || 0})
                                            </span>
                                        </h4>

                                        {teacherDetailModal.sections?.length > 0 ? (
                                            <div className="space-y-2.5">
                                                {teacherDetailModal.sections.map((sec) => (
                                                    <div
                                                        key={sec.id}
                                                        className="apple-card p-4 rounded-2xl flex items-center justify-between gap-3"
                                                    >
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="glass-pill text-[10px] uppercase px-2 py-0.5 rounded-md theme-text-accent">
                                                                    {sec.subject?.code}
                                                                </span>
                                                                <span className="text-[10px] theme-text-secondary uppercase">
                                                                    Sección {sec.code}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs font-semibold theme-text-primary mt-1">
                                                                {sec.subject?.name}
                                                            </p>
                                                        </div>
                                                        {sec.academicTerm?.name && (
                                                            <span className="glass-pill text-[10px] uppercase px-2.5 py-1 rounded-lg theme-text-secondary">
                                                                {sec.academicTerm.name}
                                                            </span>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="apple-card p-6 rounded-2xl text-center text-xs theme-text-secondary">
                                                Este docente aún no tiene secciones asignadas. Puedes asignarlo desde la pestaña{' '}
                                                <span className="theme-text-primary font-semibold">
                                                    Secciones y Horarios
                                                </span>
                                                .
                                            </div>
                                        )}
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

export default TeachersTab;