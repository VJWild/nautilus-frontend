import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import nautilusApi from '../api/nautilusApi';
import { useAuth } from './AuthContext';

const PensumContext = createContext(null);

export const usePensum = () => {
    const context = useContext(PensumContext);
    if (!context) {
        throw new Error('usePensum debe usarse dentro de un PensumProvider');
    }
    return context;
};

// Mapeo flexible de días (enums de Prisma en inglés, español o índices numéricos)
const DAY_MAP = {
    MONDAY: { label: 'Lunes', short: 'Lun', index: 1 },
    LUNES: { label: 'Lunes', short: 'Lun', index: 1 },
    LUN: { label: 'Lunes', short: 'Lun', index: 1 },
    MON: { label: 'Lunes', short: 'Lun', index: 1 },
    '1': { label: 'Lunes', short: 'Lun', index: 1 },

    TUESDAY: { label: 'Martes', short: 'Mar', index: 2 },
    MARTES: { label: 'Martes', short: 'Mar', index: 2 },
    MAR: { label: 'Martes', short: 'Mar', index: 2 },
    TUE: { label: 'Martes', short: 'Mar', index: 2 },
    '2': { label: 'Martes', short: 'Mar', index: 2 },

    WEDNESDAY: { label: 'Miércoles', short: 'Mié', index: 3 },
    MIERCOLES: { label: 'Miércoles', short: 'Mié', index: 3 },
    'MIÉRCOLES': { label: 'Miércoles', short: 'Mié', index: 3 },
    MIE: { label: 'Miércoles', short: 'Mié', index: 3 },
    'MIÉ': { label: 'Miércoles', short: 'Mié', index: 3 },
    WED: { label: 'Miércoles', short: 'Mié', index: 3 },
    '3': { label: 'Miércoles', short: 'Mié', index: 3 },

    THURSDAY: { label: 'Jueves', short: 'Jue', index: 4 },
    JUEVES: { label: 'Jueves', short: 'Jue', index: 4 },
    JUE: { label: 'Jueves', short: 'Jue', index: 4 },
    THU: { label: 'Jueves', short: 'Jue', index: 4 },
    '4': { label: 'Jueves', short: 'Jue', index: 4 },

    FRIDAY: { label: 'Viernes', short: 'Vie', index: 5 },
    VIERNES: { label: 'Viernes', short: 'Vie', index: 5 },
    VIE: { label: 'Viernes', short: 'Vie', index: 5 },
    FRI: { label: 'Viernes', short: 'Vie', index: 5 },
    '5': { label: 'Viernes', short: 'Vie', index: 5 },

    SATURDAY: { label: 'Sábado', short: 'Sáb', index: 6 },
    SABADO: { label: 'Sábado', short: 'Sáb', index: 6 },
    'SÁBADO': { label: 'Sábado', short: 'Sáb', index: 6 },
    SAB: { label: 'Sábado', short: 'Sáb', index: 6 },
    'SÁB': { label: 'Sábado', short: 'Sáb', index: 6 },
    SAT: { label: 'Sábado', short: 'Sáb', index: 6 },
    '6': { label: 'Sábado', short: 'Sáb', index: 6 },

    SUNDAY: { label: 'Domingo', short: 'Dom', index: 7 },
    DOMINGO: { label: 'Domingo', short: 'Dom', index: 7 },
    DOM: { label: 'Domingo', short: 'Dom', index: 7 },
    SUN: { label: 'Domingo', short: 'Dom', index: 7 },
    '0': { label: 'Domingo', short: 'Dom', index: 7 },
    '7': { label: 'Domingo', short: 'Dom', index: 7 },
};

const formatTime = (value) => {
    if (!value) return '';
    const str = String(value).trim();

    const hhmmMatch = str.match(/^(\d{1,2}):(\d{2})/);
    if (hhmmMatch) {
        return `${hhmmMatch[1].padStart(2, '0')}:${hhmmMatch[2]}`;
    }

    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
        return parsed.toTimeString().slice(0, 5);
    }

    return str;
};

const normalizeDay = (rawDay) => {
    const key = String(rawDay ?? '').trim().toUpperCase();
    return (
        DAY_MAP[key] || {
            label: rawDay ? String(rawDay) : 'Por definir',
            short: rawDay ? String(rawDay).slice(0, 3) : 'N/A',
            index: 99,
        }
    );
};

export const normalizeClassroom = (value, fallback = 'Por asignar') => {
    if (value === null || value === undefined) return fallback;
    const trimmed = String(value).trim();
    if (!trimmed || trimmed === '0' || trimmed.toUpperCase() === 'AULA 0') {
        return 'Virtual';
    }
    return trimmed;
};

export const normalizeScheduleBlocks = (blocks = [], fallbackClassroom = 'Por asignar') => {
    if (!Array.isArray(blocks)) return [];

    return blocks
        .map((block, idx) => {
            const rawDay = block.dayOfWeek ?? block.day ?? block.dia;
            const dayInfo = normalizeDay(rawDay);
            const startTime = formatTime(block.startTime ?? block.horaInicio);
            const endTime = formatTime(block.endTime ?? block.horaFin);
            const classroom = normalizeClassroom(
                block.classroom ?? block.room ?? block.aula,
                fallbackClassroom
            );

            return {
                id: block.id ?? `${dayInfo.index}-${startTime}-${idx}`,
                dayOfWeek: rawDay ?? dayInfo.label.toUpperCase(),
                dayLabel: dayInfo.label,
                dayShort: dayInfo.short,
                dayIndex: dayInfo.index,
                startTime,
                endTime,
                classroom,
            };
        })
        .sort((a, b) => {
            if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
            return a.startTime.localeCompare(b.startTime);
        });
};

const normalizeEnrollment = (enrollment) => {
    const section = enrollment.section || {};
    const subject = section.subject || enrollment.subject || {};
    const teacher = section.user || section.teacher || enrollment.teacher || null;

    const teacherName = teacher
        ? `${teacher.firstName || ''} ${teacher.lastName || ''}`.trim() || teacher.name || 'Por asignar'
        : 'Por asignar';

    const rawBlocks =
        section.scheduleBlocks ||
        section.schedules ||
        enrollment.scheduleBlocks ||
        [];

    const scheduleBlocks = normalizeScheduleBlocks(
        rawBlocks,
        section.classroom || section.room || 'Por asignar'
    );

    const horarioResumen = scheduleBlocks
        .map((b) => `${b.dayShort} ${b.startTime}-${b.endTime}`)
        .join(' · ');

    const credits = Number(subject.credits ?? 0);

    return {
        // Identificadores reales de BD
        enrollmentId: enrollment.id,
        sectionId: section.id ?? enrollment.sectionId,
        subjectId: subject.id ?? section.subjectId,
        academicTermId: section.academicTermId ?? enrollment.academicTermId ?? null,
        academicTerm: section.academicTerm ?? enrollment.academicTerm ?? null,
        status: enrollment.status || 'ENROLLED',
        enrolledAt: enrollment.createdAt ?? enrollment.enrolledAt ?? null,
        colorHex: section.colorHex || '#3B82F6',

        // Datos principales (con alias en español para compatibilidad con vistas actuales)
        code: subject.code || '',
        codigo: subject.code || '',
        name: subject.name || 'Materia sin nombre',
        nombre: subject.name || 'Materia sin nombre',
        credits,
        uc: credits,
        semester: subject.semester ?? null,
        semestre: subject.semester ?? null,

        sectionCode: section.code || section.name || 'Única',
        seccion: section.code || section.name || 'Única',
        capacity: section.capacity ?? null,

        teacher,
        teacherName,
        profesor: teacherName,

        scheduleBlocks,
        horario: horarioResumen || 'Horario por definir',
        aula: scheduleBlocks[0]?.classroom || normalizeClassroom(section.classroom, 'Por asignar'),

        raw: enrollment,
    };
};

export const PensumProvider = ({ children }) => {
    const { user, loadingAuth, logout } = useAuth();

    const [activeTerm, setActiveTerm] = useState(null);
    const [allSubjects, setAllSubjects] = useState([]);
    const [materiasAprobadas, setMateriasAprobadas] = useState(new Set());
    const [enrollments, setEnrollments] = useState([]);
    const [materiasInscritas, setMateriasInscritas] = useState([]);
    const [totalesCarrera, setTotalesCarrera] = useState({ uc: 0, materias: 0 });

    const [loadingTerm, setLoadingTerm] = useState(false);
    const [loadingCatalog, setLoadingCatalog] = useState(false);
    const [loadingEnrollments, setLoadingEnrollments] = useState(false);

    // 1. Período académico activo (todos los roles autenticados)
    const refreshActiveTerm = useCallback(async () => {
        if (!user) {
            setActiveTerm(null);
            return null;
        }

        setLoadingTerm(true);
        try {
            const { data } = await nautilusApi.get('/academic-terms/active');
            const term = data?.activeTerm ?? data ?? null;
            setActiveTerm(term);
            return term;
        } catch (error) {
            if (error?.response?.status === 404) {
                setActiveTerm(null);
                return null;
            }
            console.error('Error cargando el período académico activo:', error);
            return null;
        } finally {
            setLoadingTerm(false);
        }
    }, [user]);

    // 2. Inscripciones activas (solo STUDENT)
    const refreshEnrollments = useCallback(async () => {
        if (!user || user.role !== 'STUDENT') {
            setEnrollments([]);
            setMateriasInscritas([]);
            return [];
        }

        setLoadingEnrollments(true);
        try {
            const { data } = await nautilusApi.get('/enrollments/me');
            const rawList = Array.isArray(data)
                ? data
                : data?.enrollments || data?.data || [];

            setEnrollments(rawList);

            const normalizedActive = rawList
                .filter((item) => !['WITHDRAWN', 'DROPPED', 'CANCELLED'].includes(item.status))
                .map(normalizeEnrollment);

            setMateriasInscritas(normalizedActive);
            return normalizedActive;
        } catch (error) {
            console.error('Error cargando las inscripciones del estudiante:', error);
            setEnrollments([]);
            setMateriasInscritas([]);
            return [];
        } finally {
            setLoadingEnrollments(false);
        }
    }, [user]);

    // 3. Sincronización inicial al cambiar usuario
    useEffect(() => {
        if (!user) {
            setActiveTerm(null);
            setEnrollments([]);
            setMateriasInscritas([]);
            return;
        }

        refreshActiveTerm();

        if (user.role === 'STUDENT') {
            refreshEnrollments();
        } else {
            setEnrollments([]);
            setMateriasInscritas([]);
        }
    }, [user, refreshActiveTerm, refreshEnrollments]);

    // 4. Catálogo oficial y materias aprobadas (aplica a STUDENT con careerCode)
    useEffect(() => {
        if (!user?.careerCode) {
            setAllSubjects([]);
            setMateriasAprobadas(new Set());
            setTotalesCarrera({ uc: 0, materias: 0 });
            return;
        }

        const passedCodes = (user.academicRecords || [])
            .filter((record) => record.status === 'PASSED' && record.subject?.code)
            .map((record) => record.subject.code);
        setMateriasAprobadas(new Set(passedCodes));

        let isCancelled = false;

        const fetchCatalog = async () => {
            setLoadingCatalog(true);
            try {
                const { data } = await nautilusApi.get(`/careers/${user.careerCode}/catalog`);
                if (isCancelled) return;

                const userSubjects = (data.subjects || []).filter(
                    (s) => s.mentionId === null || s.mentionId === user.mentionId
                );

                // Contar materias obligatorias/mención + 1 solo cupo por cada semestre que oferte electivas
                const nonElectivesCount = userSubjects.filter(
                    (s) => String(s.type || '').toUpperCase() !== 'ELECTIVE'
                ).length;

                const electiveSemesters = new Set(
                    userSubjects
                        .filter((s) => String(s.type || '').toUpperCase() === 'ELECTIVE')
                        .map((s) => s.semester)
                );

                setAllSubjects(userSubjects);
                setTotalesCarrera({
                    uc: data.career?.totalCredits || 0,
                    materias: nonElectivesCount + electiveSemesters.size,
                });
            } catch (error) {
                console.error('Error cargando el catálogo de la carrera:', error);
            } finally {
                if (!isCancelled) setLoadingCatalog(false);
            }
        };

        fetchCatalog();

        return () => {
            isCancelled = true;
        };
    }, [user]);

    const ucAprobadas = useMemo(() => {
        let sum = 0;
        materiasAprobadas.forEach((code) => {
            const subject = allSubjects.find((s) => s.code === code);
            if (subject) sum += Number(subject.credits || 0);
        });
        return sum;
    }, [materiasAprobadas, allSubjects]);

    const ucInscritas = useMemo(() => {
        return materiasInscritas.reduce((acc, item) => acc + Number(item.credits || 0), 0);
    }, [materiasInscritas]);

    // Índice de Rendimiento Académico (IRA) ponderado por UC (idéntico a UPE-011)
    const indiceAcademico = useMemo(() => {
        const passedRecords = (user?.academicRecords || []).filter(
            (r) =>
                r.finalGrade !== null &&
                r.finalGrade !== undefined &&
                String(r.status || '').toUpperCase() === 'PASSED'
        );
        if (passedRecords.length === 0) return null;

        let weightedSum = 0;
        let gradedCredits = 0;

        passedRecords.forEach((r) => {
            const credits = Number(r.subject?.credits || 0);
            if (credits > 0) {
                weightedSum += Number(r.finalGrade) * credits;
                gradedCredits += credits;
            }
        });

        if (gradedCredits > 0) {
            return (weightedSum / gradedCredits).toFixed(2);
        }

        const total = passedRecords.reduce((acc, r) => acc + Number(r.finalGrade), 0);
        return (total / passedRecords.length).toFixed(2);
    }, [user]);

    const syncGlobalData = (_targetUserCode, newRecords) => {
        setMateriasAprobadas(new Set(newRecords));
    };

    return (
        <PensumContext.Provider
            value={{
                user,
                logout,
                loading: loadingAuth || loadingTerm || loadingCatalog || loadingEnrollments,
                loadingTerm,
                loadingCatalog,
                loadingEnrollments,
                activeTerm,
                setActiveTerm,
                refreshActiveTerm,
                allSubjects,
                setAllSubjects,
                materiasAprobadas,
                setMateriasAprobadas,
                ucAprobadas,
                indiceAcademico,
                totalesCarrera,
                syncGlobalData,
                enrollments,
                materiasInscritas,
                setMateriasInscritas,
                ucInscritas,
                refreshEnrollments,
            }}
        >
            {children}
        </PensumContext.Provider>
    );
};
