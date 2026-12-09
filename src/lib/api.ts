type LooseValue = ReturnType<typeof JSON.parse>;

import axios from 'axios';
import { z } from 'zod';

export interface TypingMetrics {
    schema_version: 1;
    is_analyzed: true;
    total_keystrokes: number;
    avg_dwell_time_ms: number;
    avg_flight_time_ms: number;
    backspace_count: number;
    delete_count: number;
    correction_ratio: number;
    long_pauses_count: number;
    pause_positions: number[];
    wpm_estimated: number | null;
    capture_started_at: string;
    capture_duration_ms: number;
}

export interface SaveAnswerPayload {
    question_id: string;
    answer: LooseValue;
    is_flagged?: boolean;
    metadata?: Record<string, LooseValue>;
    typing_metrics?: TypingMetrics;
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost/api/v1';

export const api = axios.create({
    baseURL: API_URL,
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    },
    withCredentials: true,
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// --- Common Interfaces ---

export interface MediaItem {
    id: string;
    name: string;
    file_name: string;
    url: string;
    mime_type: string;
    size: number;
}

export interface PaginationMeta {
    current_page: number;
    from: number | null;
    last_page: number;
    links: {
        url: string | null;
        label: string;
        active: boolean;
    }[];
    path: string | null;
    per_page: number;
    to: number | null;
    total: number;
}

export interface PaginationLinks {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
}

export interface PaginatedResponse<T> {
    success: boolean;
    message: string;
    data: T[];
    meta: PaginationMeta;
    links: PaginationLinks;
}

export interface SingleResponse<T> {
    success: boolean;
    message: string;
    data: T;
}

export interface DashboardStats {
    students_count: number;
    classrooms_count: number;
    ongoing_exams_count: number;
}

export interface OngoingExam {
    id: string;
    title: string;
    subject: string;
    classrooms: string[];
    start_time: string;
    end_time: string;
    duration: number;
}

export interface DashboardData {
    stats: DashboardStats;
    ongoing_exams: OngoingExam[];
    recent_activities: LooseValue[]; // Or use ActivityLogResource structure if defined
}

export interface ActionResponse {
    success: boolean;
    message: string;
    data: null | LooseValue;
}

// --- Auth & User ---

export interface User {
    id: string;
    name: string;
    username?: string;
    email: string;
    avatar?: string;
    role?: 'admin' | 'teacher' | 'student'; // Mapped from user_type logic if needed, or check backend
    user_type?: string;
    email_verified_at?: string;
    created_at: string;
    updated_at: string;
}

export interface LoginRequest {
    email: string;
    password: string;
    remember?: boolean;
}

export interface RegisterRequest {
    name: string;
    email: string;
    password: string;
    password_confirmation: string;
}

export interface ForgotPasswordRequest {
    email: string;
}

export interface ResetPasswordRequest {
    token: string;
    email: string;
    password: string;
    password_confirmation: string;
}

export interface ResendVerificationRequest {
    email: string;
}

export const LoginSchema = z.object({
    email: z.string().min(1, 'Email or Username is required'),
    password: z.string().min(1, 'Password is required'),
    remember: z.boolean().optional(),
});

export const RegisterSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    email: z.string().email('Invalid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    password_confirmation: z.string().min(1, 'Confirm Password is required'),
}).refine((data) => data.password === data.password_confirmation, {
    message: "Passwords don't match",
    path: ["password_confirmation"],
});

export const authApi = {
    login: async (data: LoginRequest) => {
        const response = await api.post('/login', data);
        return response.data;
    },
    register: async (data: RegisterRequest) => {
        const response = await api.post('/register', data);
        return response.data;
    },
    logout: async () => {
        const response = await api.post('/logout');
        return response.data;
    },
    getUserProfile: async () => {
        const response = await api.get('/me');
        return response.data;
    },
    forgotPassword: async (data: ForgotPasswordRequest) => {
        const response = await api.post('/forgot-password', data);
        return response.data;
    },
    resetPassword: async (data: ResetPasswordRequest) => {
        const response = await api.post('/reset-password', data);
        return response.data;
    },
    verifyEmail: async (id: string, hash: string) => {
        const response = await api.post(`/email/verify/${id}/${hash}`);
        return response.data;
    },
    resendVerification: async (data: ResendVerificationRequest) => {
        const response = await api.post('/email/resend', data);
        return response.data;
    }
};

// --- Academic Resources ---

export interface AcademicYear {
    id: string;
    year: string;
    semester: string;
    is_active: boolean;
    user_id?: string; // integer in request, string/ulid in resource? Check schema.
    // Schema says user_id is integer in StoreRequest but user object in Resource.
    // However, usually IDs are strings in this app (ULID). 
    // Wait, StoreAcademicYearRequest: user_id: integer. This implies user IDs are integers?
    // UserResource id: string. This is a mismatch in api.json or implementation.
    // I will assume ID strings for frontend compatibility with ULIDs.
    user?: User;
    created_at: string;
    updated_at: string;
}

export interface Classroom {
    id: string;
    name: string;
    code: string;
    level: string;
    user_id?: string;
    academic_year_id: string;
    user?: User;
    academic_year?: AcademicYear;
    students_count?: number;
    students?: User[];
    created_at: string;
    updated_at: string;
}

export interface StoreClassroomRequest {
    name: string;
    code?: string | null;
    level: string;
    user_id?: string | null;
    academic_year_id: string;
}

export interface UpdateClassroomRequest {
    name?: string;
    code?: string;
    level?: string;
    user_id?: string | null;
    academic_year_id?: string;
}

// Re-using User for Teacher/Student if they share structure, or defining specific if they differ
export interface Teacher extends User {
    subjects?: Subject[];
}

export type Student = User;

export const academicYearApi = {
    getAcademicYears: async (params?: LooseValue) => {
        const response = await api.get('/academic-years', { params });
        return response.data;
    },
    getAcademicYear: async (id: string) => {
        const response = await api.get(`/academic-years/${id}`);
        return response.data;
    },
    createAcademicYear: async (data: LooseValue) => {
        const response = await api.post('/academic-years', data);
        return response.data;
    },
    updateAcademicYear: async (id: string, data: LooseValue) => {
        const response = await api.put(`/academic-years/${id}`, data);
        return response.data;
    },
    deleteAcademicYear: async (id: string) => {
        const response = await api.delete(`/academic-years/${id}`);
        return response.data;
    },
    bulkDeleteAcademicYears: async (ids: string[], force = false) => {
        const response = await api.post('/academic-years/bulk-delete', { ids, force });
        return response.data;
    },
    bulkUpdateAcademicYears: async (data: LooseValue) => {
        const response = await api.post('/academic-years/bulk-update', data);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/academic-years/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/academic-years/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/academic-years/${id}/force-delete`);
        return response.data;
    },
    setActive: async (id: string) => {
        const response = await api.post(`/academic-years/${id}/set-active`);
        return response.data;
    }
};

export const classroomApi = {
    getClassrooms: async (params?: LooseValue) => {
        const response = await api.get('/classrooms', { params });
        return response.data;
    },
    getClassroom: async (id: string) => {
        const response = await api.get(`/classrooms/${id}`);
        return response.data;
    },
    createClassroom: async (data: StoreClassroomRequest) => {
        const response = await api.post('/classrooms', data);
        return response.data;
    },
    updateClassroom: async (id: string, data: UpdateClassroomRequest) => {
        const response = await api.put(`/classrooms/${id}`, data);
        return response.data;
    },
    deleteClassroom: async (id: string) => {
        const response = await api.delete(`/classrooms/${id}`);
        return response.data;
    },
    bulkDeleteClassrooms: async (ids: string[], force = false) => {
        const response = await api.post('/classrooms/bulk-delete', { ids, force });
        return response.data;
    },
    bulkUpdateClassrooms: async (data: LooseValue) => {
        const response = await api.post('/classrooms/bulk-update', data);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/classrooms/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/classrooms/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/classrooms/${id}/force-delete`);
        return response.data;
    },
    getMyClassrooms: async (params?: LooseValue) => {
        const response = await api.get('/classrooms/mine', { params });
        return response.data;
    },
    syncStudents: async (classroomId: string, studentIds: string[], academicYearId: string) => {
        const response = await api.post(`/classrooms/${classroomId}/sync`, {
            student_ids: studentIds,
            academic_year_id: academicYearId
        });
        return response.data;
    }
};

export const teacherApi = {
    getTeachers: async (params?: LooseValue) => {
        const response = await api.get('/teachers', { params });
        return response.data;
    },
    getTeacher: async (id: string) => {
        const response = await api.get(`/teachers/${id}`);
        return response.data;
    },
    createTeacher: async (data: LooseValue) => {
        const response = await api.post('/teachers', data);
        return response.data;
    },
    updateTeacher: async (id: string, data: LooseValue) => {
        const response = await api.put(`/teachers/${id}`, data);
        return response.data;
    },
    deleteTeacher: async (id: string) => {
        const response = await api.delete(`/teachers/${id}`);
        return response.data;
    },
    bulkDeleteTeachers: async (ids: string[], force = false) => {
        const response = await api.post('/teachers/bulk-delete', { ids, force });
        return response.data;
    },
    bulkUpdateTeachers: async (data: LooseValue) => {
        const response = await api.post('/teachers/bulk-update', data);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/teachers/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/teachers/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/teachers/${id}/force-delete`);
        return response.data;
    },
    importTeachers: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/teachers/import', formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    downloadTemplate: async () => {
        const response = await api.get('/teachers/export/template', { responseType: 'blob' });
        return response.data;
    }
    ,
    exportTeachers: async () => {
        const response = await api.get('/teachers/export', { responseType: 'blob' });
        return response.data;
    }
};

export const studentApi = {
    getStudents: async (params?: LooseValue) => {
        const response = await api.get('/students', { params });
        return response.data;
    },
    getStudent: async (id: string) => {
        const response = await api.get(`/students/${id}`);
        return response.data;
    },
    createStudent: async (data: LooseValue) => {
        const response = await api.post('/students', data);
        return response.data;
    },
    updateStudent: async (id: string, data: LooseValue) => {
        const response = await api.put(`/students/${id}`, data);
        return response.data;
    },
    deleteStudent: async (id: string) => {
        const response = await api.delete(`/students/${id}`);
        return response.data;
    },
    bulkDeleteStudents: async (ids: string[], force = false) => {
        const response = await api.post('/students/bulk-delete', { ids, force });
        return response.data;
    },
    bulkUpdateStudents: async (data: LooseValue) => {
        const response = await api.post('/students/bulk-update', data);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/students/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/students/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/students/${id}/force-delete`);
        return response.data;
    },
    importStudents: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/students/import', formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    downloadTemplate: async () => {
        const response = await api.get('/students/export/template', { responseType: 'blob' });
        return response.data;
    },
    exportStudents: async () => {
        const response = await api.get('/students/export', { responseType: 'blob' });
        return response.data;
    },
    getAvailable: async (params?: LooseValue) => {
        const response = await api.get('/students/available', { params });
        return response.data;
    },
    getExamResults: async (params?: LooseValue) => {
        const response = await api.get('/students/exams/history', { params });
        return response.data;
    },
    getLeaderboard: async (params?: { exam_id?: string; subject_id?: string; classroom_id?: string; limit?: number; user_id?: string }) => {
        const response = await api.get('/students/exam-results/leaderboard', { params });
        return response.data;
    },
    getStudentExams: async (params?: LooseValue) => {
        const response = await api.get('/students/exams', { params });
        return response.data;
    },
    startExam: async (id: string, token?: string) => {
        const response = await api.post(`/students/exams/${id}/start`, { token });
        return response.data;
    },
    takeExam: async (id: string) => {
        const response = await api.get(`/students/exams/${id}/take`);
        return response.data;
    },
    answerQuestion: async (id: string, data: SaveAnswerPayload) => {
        const response = await api.post(`/students/exams/${id}/answer`, data);
        return response.data;
    },
    finishExam: async (id: string) => {
        const response = await api.post(`/students/exams/${id}/finish`);
        return response.data;
    },
    restoreExamAnswers: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/students/exams/restore-answers', formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    reportExamViolation: async (id: string, data?: LooseValue) => {
        const response = await api.post(`/students/exams/${id}/violation`, data || {});
        return response.data;
    }
};

// --- Assessment Resources ---

export interface Subject {
    id: string;
    name: string;
    code?: string;
    description?: string;
    image_url?: string;
    logo_url?: string;
    color?: string;
    class_name?: string;
    user_id: string;
    academic_year_id: string;
    classroom_id: string;
    user?: User;
    academic_year?: AcademicYear;
    classroom?: Classroom;
    created_at: string;
    updated_at: string;
}

export const subjectApi = {
    getSubjects: async (params?: LooseValue) => {
        const response = await api.get('/subjects', { params });
        return response.data;
    },
    getSubject: async (id: string) => {
        const response = await api.get(`/subjects/${id}`);
        return response.data;
    },
    createSubject: async (data: LooseValue) => {
        const response = await api.post('/subjects', data);
        return response.data;
    },
    updateSubject: async (id: string, data: LooseValue) => {
        const response = await api.put(`/subjects/${id}`, data);
        return response.data;
    },
    deleteSubject: async (id: string) => {
        const response = await api.delete(`/subjects/${id}`);
        return response.data;
    },
    bulkDeleteSubjects: async (ids: string[], force = false) => {
        const response = await api.post('/subjects/bulk-delete', { ids, force });
        return response.data;
    },
    bulkUpdateSubjects: async (data: LooseValue) => {
        const response = await api.post('/subjects/bulk-update', data);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/subjects/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/subjects/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/subjects/${id}/force-delete`);
        return response.data;
    },
    getMySubjects: async (params?: LooseValue) => {
        const response = await api.get('/subjects/mine', { params });
        return response.data;
    }
};

export interface QuestionBank {
    id: string;
    name: string;
    subject_id: string;
    user_id: string;
    is_public?: boolean;
    subject?: Subject;
    user?: User;
    questions_count?: number;
    questions?: Question[];
    created_at: string;
    updated_at: string;
}

export const questionBankApi = {
    getQuestionBanks: async (params?: LooseValue) => {
        const response = await api.get('/question-banks', { params });
        return response.data;
    },
    getMyQuestionBanks: async (params?: LooseValue) => {
        const response = await api.get('/question-banks/mine', { params });
        return response.data;
    },
    getPublicQuestionBanks: async (params?: LooseValue) => {
        const response = await api.get('/question-banks/public', { params });
        return response.data;
    },
    getQuestionBank: async (id: string) => {
        const response = await api.get(`/question-banks/${id}`);
        return response.data;
    },
    createQuestionBank: async (data: LooseValue) => {
        const response = await api.post('/question-banks', data);
        return response.data;
    },
    updateQuestionBank: async (id: string, data: LooseValue) => {
        const response = await api.put(`/question-banks/${id}`, data);
        return response.data;
    },
    deleteQuestionBank: async (id: string) => {
        const response = await api.delete(`/question-banks/${id}`);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/question-banks/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/question-banks/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/question-banks/${id}/force-delete`);
        return response.data;
    },
    importQuestions: async (id: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post(`/question-banks/${id}/import`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    exportQuestionBank: async (id: string) => {
        const response = await api.get(`/question-banks/${id}/export`, {
            responseType: 'blob'
        });
        return response.data;
    }
};

export interface BlueprintTagSuggestion {
    id: string;
    question_id: string;
    matched_subtopic: string | null;
    matched_indicator: string | null;
    confidence: number | null;
    reason: string | null;
    reviewed_tag: string | null;
    selected: boolean;
    question?: Question;
}

export interface BlueprintTagRun {
    id: string;
    question_bank_id: string;
    source_filename: string;
    status: 'waiting_for_questions' | 'queued' | 'processing' | 'ready_for_review' | 'completed' | 'failed';
    total_questions: number;
    processed_questions: number;
    failure_message: string | null;
    suggestions: BlueprintTagSuggestion[];
}

export const blueprintTagApi = {
    getLatest: async (questionBankId: string) => {
        const response = await api.get(`/question-banks/${questionBankId}/blueprint-tags/latest`);
        return response.data;
    },
    upload: async (questionBankId: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post(`/question-banks/${questionBankId}/blueprint-tags`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    analyze: async (runId: string) => {
        const response = await api.post(`/blueprint-tag-runs/${runId}/analyze`);
        return response.data;
    },
    getRun: async (runId: string) => {
        const response = await api.get(`/blueprint-tag-runs/${runId}`);
        return response.data;
    },
    saveReview: async (runId: string, suggestions: Array<{ id: string; selected: boolean; tag_name: string }>) => {
        const response = await api.put(`/blueprint-tag-runs/${runId}/review`, { suggestions });
        return response.data;
    },
    apply: async (runId: string) => {
        const response = await api.post(`/blueprint-tag-runs/${runId}/apply`);
        return response.data;
    },
};

export interface AppNotification {
    id: string;
    data: {
        title?: string;
        message?: string;
        url?: string;
        [key: string]: LooseValue;
    };
    read_at: string | null;
    created_at: string;
}

export const notificationApi = {
    getNotifications: async () => {
        const response = await api.get('/notifications');
        return response.data;
    },
    markAsRead: async (id: string) => {
        const response = await api.post(`/notifications/${id}/read`);
        return response.data;
    },
};

export interface QuestionOption {
    id: string;
    question_id: string;
    option_key: string;
    content: string;
    order: number;
    is_correct: boolean;
    metadata?: {
        side?: 'left' | 'right';
        pair_id?: string | number;
        match_with?: string;
        [key: string]: LooseValue;
    };
    media?: {
        option_media?: MediaItem[];
    };
}

export interface Question {
    id: string;
    content: string;
    type: string;
    difficulty: string;
    timer: number;
    score: number;
    hint?: string;
    reading_material_id?: string | null;
    tags?: LooseValue[] | string[];
    media?: {
        content?: MediaItem[];
    };
    options?: QuestionOption[];
    key_answer?: {
        answer?: string;
        answers?: string[];
        pairs?: Record<string, string>;
        order?: string[];
        rubric?: LooseValue;
        words?: string[];
        groups?: LooseValue[];
    };
    created_at: string;
    updated_at: string;
}

export interface Tag {
    id: string | number;
    name: string;
    slug?: string;
    type?: string;
}

export const tagApi = {
    getTags: async (params?: { search?: string; type?: string; limit?: number }) => {
        const response = await api.get('/tags', { params });
        return response.data;
    }
};

export interface StoreQuestionRequest {
    question_bank_id?: string;
    reading_material_id?: string;
    type: string;
    difficulty: string;
    timer: number;
    score: number;
    content: string;
    hint?: string;
    order?: number;
    is_approved?: boolean;
    tags?: string[];
}

export interface QuestionBankReviewer {
    id: string;
    question_bank_id: string;
    question_bank?: QuestionBank;
    user?: User;
    state: 'pending' | 'approved' | 'rejected' | null;
    state_label: string;
    state_color: string;
    rating: number | null;
    notes: string | null;
    suggested_questions_count: number;
    created_at: string;
    updated_at: string;
}

export interface StoreQuestionBankReviewerRequest {
    question_bank_id: string;
    rating?: number | null;
    notes?: string | null;
    suggested_questions_count?: number | null;
}

export interface UpdateQuestionBankReviewerRequest {
    rating?: number | null;
    notes?: string | null;
    suggested_questions_count?: number | null;
}

export const questionBankReviewerApi = {
    getQuestionBankReviewers: async (params?: LooseValue) => {
        const response = await api.get('/question-bank-reviewers', { params });
        return response.data;
    },
    getMyQuestionBankReviewers: async (params?: LooseValue) => {
        const response = await api.get('/question-bank-reviewers/mine', { params });
        return response.data;
    },
    getPublicQuestionBankReviewers: async (params?: LooseValue) => {
        const response = await api.get('/question-bank-reviewers/public', { params });
        return response.data;
    },
    getQuestionBankReviewer: async (id: string) => {
        const response = await api.get(`/question-bank-reviewers/${id}`);
        return response.data;
    },
    createQuestionBankReviewer: async (data: StoreQuestionBankReviewerRequest) => {
        const response = await api.post('/question-bank-reviewers', data);
        return response.data;
    },
    updateQuestionBankReviewer: async (id: string, data: UpdateQuestionBankReviewerRequest) => {
        const response = await api.put(`/question-bank-reviewers/${id}`, data);
        return response.data;
    },
    deleteQuestionBankReviewer: async (id: string) => {
        const response = await api.delete(`/question-bank-reviewers/${id}`);
        return response.data;
    },
    approveQuestionBankReviewer: async (id: string) => {
        const response = await api.post(`/question-bank-reviewers/${id}/approve`);
        return response.data;
    },
    rejectQuestionBankReviewer: async (id: string) => {
        const response = await api.post(`/question-bank-reviewers/${id}/reject`);
        return response.data;
    },
};

export const questionApi = {
    getQuestions: async (params?: LooseValue) => {
        const response = await api.get('/questions', { params });
        return response.data;
    },
    getQuestion: async (id: string) => {
        const response = await api.get(`/questions/${id}`);
        return response.data;
    },
    createQuestion: async (data: StoreQuestionRequest | FormData | LooseValue) => {
        const isFormData = data instanceof FormData;
        const response = await api.post('/questions', data, {
            headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
        });
        return response.data;
    },
    updateQuestion: async (id: string, data: LooseValue | FormData) => {
        if (data instanceof FormData) {
            // Laravel works best with POST + _method=PUT for multipart updates
            data.append('_method', 'PUT');
            const response = await api.post(`/questions/${id}`, data, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            return response.data;
        }
        const response = await api.put(`/questions/${id}`, data);
        return response.data;
    },
    deleteQuestion: async (id: string) => {
        const response = await api.delete(`/questions/${id}`);
        return response.data;
    },
    bulkDeleteQuestions: async (ids: string[], force = false) => {
        const response = await api.post('/questions/bulk-delete', { ids, force });
        return response.data;
    },
    bulkUpdateQuestions: async (data: LooseValue) => {
        const response = await api.post('/questions/bulk-update', data);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/questions/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/questions/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/questions/${id}/force-delete`);
        return response.data;
    },
    deleteMedia: async (id: string, mediaId: string) => {
        const response = await api.delete(`/questions/${id}/media/${mediaId}`);
        return response.data;
    },
    uploadMedia: async (id: string, file: File, collection?: string) => {
        const formData = new FormData();
        formData.append('media', file);
        if (collection) formData.append('collection', collection);
        const response = await api.post(`/questions/${id}/media`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    replaceMedia: async (id: string, mediaId: string, file: File, collection?: string) => {
        const formData = new FormData();
        formData.append('media', file);
        if (collection) formData.append('collection', collection);
        const response = await api.post(`/questions/${id}/media/${mediaId}`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    importWord: async (questionBankId: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('question_bank_id', questionBankId);
        const response = await api.post('/questions/import-word', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },
    downloadImportTemplate: async () => {
        const response = await api.get('/questions/import-template', {
            responseType: 'blob'
        });
        return response.data;
    }
};

export interface ExamQuestion {
    id: string;
    exam_id: string;
    question_id?: string;
    exam_reading_material_id?: string;
    question_number: number;
    content: string;
    options: LooseValue;
    key_answer: LooseValue;
    score_value: number;
    question_type: string;
    difficulty_level: string;
    media_path?: string;
    hint?: string;
    created_at: string;
    updated_at: string;
}

export interface Exam {
    id: string;
    title: string;
    type: string;
    duration: number;
    description?: string;
    start_time?: string;
    end_time?: string;
    is_published: boolean;
    token?: string;
    is_token_visible: boolean;
    is_randomized_question: boolean;
    is_randomized_answer: boolean;
    is_show_result: boolean;
    is_visible_hint: boolean;
    is_paste_allowed?: boolean;
    is_open_other_apps_allowed?: boolean;
    enable_keystroke_analytics?: boolean;
    min_char_keystroke_threshold?: number;
    max_attempts: number | null;
    timer_type: 'strict' | 'flexible';
    passing_score: number;
    subject?: Subject;
    academic_year?: AcademicYear;
    classrooms?: Classroom[];
    classroom_ids?: string[];
    user?: User;
    user_id?: string;
    teacher?: User;
    exam_reading_materials?: LooseValue[];
    created_at: string;
    updated_at: string;
}

export const examApi = {
    getExams: async (params?: LooseValue) => {
        const response = await api.get('/exams', { params });
        return response.data;
    },
    getExam: async (id: string) => {
        const response = await api.get(`/exams/${id}`);
        return response.data;
    },
    createExam: async (data: LooseValue) => {
        const response = await api.post('/exams', data);
        return response.data;
    },
    updateExam: async (id: string, data: LooseValue) => {
        const response = await api.put(`/exams/${id}`, data);
        return response.data;
    },
    deleteExam: async (id: string) => {
        const response = await api.delete(`/exams/${id}`);
        return response.data;
    },
    bulkDeleteExams: async (ids: string[], force = false) => {
        const response = await api.post('/exams/bulk-delete', { ids, force });
        return response.data;
    },
    bulkUpdateExams: async (data: LooseValue) => {
        const response = await api.post('/exams/bulk-update', data);
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/exams/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/exams/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/exams/${id}/force-delete`);
        return response.data;
    },
    getExamSessions: async (id: string, params?: LooseValue) => {
        const response = await api.get(`/exams/${id}/sessions`, { params });
        return response.data;
    },
    regenerateToken: async (id: string) => {
        const response = await api.post(`/exams/${id}/regenerate-token`);
        return response.data;
    },
    resetExam: async (id: string, userId: string) => {
        const response = await api.post(`/exams/${id}/reset`, { user_id: userId });
        return response.data;
    },
    forceFinish: async (id: string, userId: string) => {
        const response = await api.post(`/exams/${id}/force-finish`, { user_id: userId });
        return response.data;
    },
    addTime: async (id: string, userId: string, minutes: number) => {
        const response = await api.post(`/exams/${id}/add-time`, { user_id: userId, minutes });
        return response.data;
    },
    reopenExam: async (id: string, userId: string, minutes?: number) => {
        const response = await api.post(`/exams/${id}/reopen`, { user_id: userId, minutes });
        return response.data;
    },
    liveScore: async (id: string) => {
        const response = await api.get(`/exams/${id}/live-score`);
        return response.data;
    },
    // Correction endpoints
    getCorrectionSessions: async (id: string, params?: LooseValue) => {
        const response = await api.get(`/exams/${id}/sessions`, { params });
        return response.data;
    },
    async getCorrectionDetail(examId: string, sessionId: string) {
        const response = await api.get(`/exams/${examId}/sessions/${sessionId}/correction`);
        return response.data;
    },
    async getCorrectionByQuestion(examId: string, questionId: string) {
        const response = await api.get(`/exams/${examId}/questions/${questionId}/correction`);
        return response.data;
    },
    async bulkCorrection(examId: string, updates: { id: string; score_earned?: number; marking_status?: 'full' | 'partial' | 'no'; correction_notes?: string }[]) {
        const response = await api.post(`/exams/${examId}/bulk-correction`, { updates });
        return response.data;
    },
    async updateCorrection(sessionId: string, detailId: string, data: { score_earned?: number; marking_status?: 'full' | 'partial' | 'no'; correction_notes?: string; is_correct?: boolean }) {
        const response = await api.put(`/sessions/${sessionId}/details/${detailId}`, data);
        return response.data;
    },
    async updateStudentAnswer(examId: string, sessionId: string, detailId: string, studentAnswer: string | string[] | number[]) {
        const response = await api.put(`/exams/${examId}/sessions/${sessionId}/details/${detailId}/answer`, { student_answer: studentAnswer });
        return response.data;
    },
    async restoreStudentAnswer(examId: string, sessionId: string, detailId: string) {
        const response = await api.post(`/exams/${examId}/sessions/${sessionId}/details/${detailId}/restore`);
        return response.data;
    },
    async checkIntegrity(examId: string, sessionId: string, detailId: string) {
        const response = await api.post(`/exams/${examId}/sessions/${sessionId}/details/${detailId}/check-integrity`);
        return response.data;
    },
    finishCorrection: async (sessionId: string) => {
        const response = await api.post(`/sessions/${sessionId}/finish-correction`);
        return response.data;
    },
    recalculateScore: async (sessionId: string) => {
        const response = await api.post(`/sessions/${sessionId}/recalculate`);
        return response.data;
    },
    recalculateAllScores: async (examId: string) => {
        const response = await api.post(`/exams/${examId}/recalculate-all`);
        return response.data;
    },
    getItemAnalysis: async (examId: string) => {
        const response = await api.get(`/exams/${examId}/item-analysis`);
        return response.data;
    },
    deleteSession: async (examId: string, sessionId: string) => {
        const response = await api.delete(`/exams/${examId}/sessions/${sessionId}`);
        return response.data;
    },
    async aiCorrect(examId: string, params: { exam_question_id?: string, exam_session_id?: string, only_uncorrected?: boolean } = {}) {
        const response = await api.post(`/exams/${examId}/ai-correct`, params);
        return response.data;
    },
    async aiCorrectByQuestion(examId: string, questionId: string, params: { model?: string } = {}) {
        const response = await api.post(`/exams/${examId}/questions/${questionId}/ai-correct`, {
            ...(params.model ? { model: params.model } : {}),
        });
        return response.data;
    },
    async aiCorrectByStudentQuestion(examId: string, questionId: string, studentId: string, params: { model?: string } = {}) {
        const response = await api.post(`/exams/${examId}/questions/${questionId}/students/${studentId}/ai-correct`, {
            ...(params.model ? { model: params.model } : {}),
        });
        return response.data;
    },
    async resetObjectiveCorrection(examId: string) {
        const response = await api.post(`/exams/${examId}/reset-objective-correction`);
        return response.data;
    },
    async getCorrectionProgress(examId: string) {
        const response = await api.get(`/exams/${examId}/correction-progress`);
        return response.data;
    },
    exportResults: async (examId: string) => {
        const response = await api.get(`/exams/${examId}/export-results`, {
            responseType: 'blob'
        });
        return response.data;
    },
};

export const examQuestionApi = {
    getExamQuestions: async (params?: LooseValue) => {
        const response = await api.get('/exam-questions', { params });
        return response.data;
    },
    getExamQuestion: async (id: string) => {
        const response = await api.get(`/exam-questions/${id}`);
        return response.data;
    },
    updateExamQuestion: async (id: string, data: LooseValue) => {
        const response = await api.put(`/exam-questions/${id}`, data);
        return response.data;
    },
    bulkUpdateExamQuestions: async (data: LooseValue) => {
        const response = await api.post('/exam-questions/bulk-update', data);
        return response.data;
    },
    bulkDeleteExamQuestions: async (ids: string[]) => {
        const response = await api.post('/exam-questions/bulk-delete', { ids });
        return response.data;
    }
};

export interface QuestionSuggestion {
    id: string;
    question_id: string;
    user?: User;
    question?: Question;
    data: Record<string, LooseValue> | null;
    description: string | null;
    state: 'pending' | 'approved' | 'rejected';
    state_label: string;
    state_color: string;
    created_at: string;
    updated_at: string;
}

export interface StoreQuestionSuggestionRequest {
    question_id: string;
    description: string;
    data?: Record<string, LooseValue>;
}

export interface UpdateQuestionSuggestionRequest {
    description?: string;
    data?: Record<string, LooseValue>;
}

export const questionSuggestionApi = {
    getSuggestions: async (params?: LooseValue) => {
        const response = await api.get('/question-suggestions', { params });
        return response.data;
    },
    getSuggestionsByQuestionBank: async (questionBankId: string, params?: LooseValue) => {
        const response = await api.get(`/question-banks/${questionBankId}/suggestions`, { params });
        return response.data;
    },
    getMySuggestions: async (params?: LooseValue) => {
        const response = await api.get('/question-suggestions/mine', { params });
        return response.data;
    },
    getSuggestion: async (id: string) => {
        const response = await api.get(`/question-suggestions/${id}`);
        return response.data;
    },
    createSuggestion: async (data: StoreQuestionSuggestionRequest) => {
        const response = await api.post('/question-suggestions', data);
        return response.data;
    },
    updateSuggestion: async (id: string, data: UpdateQuestionSuggestionRequest) => {
        const response = await api.put(`/question-suggestions/${id}`, data);
        return response.data;
    },
    deleteSuggestion: async (id: string) => {
        const response = await api.delete(`/question-suggestions/${id}`);
        return response.data;
    },
    approveSuggestion: async (id: string, data?: LooseValue) => {
        const response = await api.post(`/question-suggestions/${id}/approve`, data);
        return response.data;
    },
    rejectSuggestion: async (id: string) => {
        const response = await api.post(`/question-suggestions/${id}/reject`);
        return response.data;
    }
};

// --- Learning Materials ---

export interface ReadingMaterial {
    id: string;
    title: string;
    content: string;
    user_id: string;
    media?: { reading_materials?: MediaItem[] };
    created_at: string;
    updated_at: string;
}

export const readingMaterialApi = {
    getMaterials: async (params?: LooseValue) => {
        const response = await api.get('/reading-materials', { params });
        return response.data;
    },
    getMaterial: async (id: string) => {
        const response = await api.get(`/reading-materials/${id}`);
        return response.data;
    },
    createMaterial: async (data: LooseValue) => {
        const response = await api.post('/reading-materials', data);
        return response.data;
    },
    updateMaterial: async (id: string, data: LooseValue) => {
        const response = await api.put(`/reading-materials/${id}`, data);
        return response.data;
    },
    deleteMaterial: async (id: string) => {
        const response = await api.delete(`/reading-materials/${id}`);
        return response.data;
    },
    bulkDeleteMaterials: async (ids: string[], force = false) => {
        const response = await api.post('/reading-materials/bulk-delete', { ids, force });
        return response.data;
    },
    getTrashed: async (params?: LooseValue) => {
        const response = await api.get('/reading-materials/trashed', { params });
        return response.data;
    },
    restore: async (id: string) => {
        const response = await api.post(`/reading-materials/${id}/restore`);
        return response.data;
    },
    forceDelete: async (id: string) => {
        const response = await api.delete(`/reading-materials/${id}/force-delete`);
        return response.data;
    },
    deleteMedia: async (id: string, mediaId: string) => {
        const response = await api.delete(`/reading-materials/${id}/media/${mediaId}`);
        return response.data;
    },
    uploadMedia: async (id: string, file: File, collection?: string) => {
        const formData = new FormData();
        formData.append('media', file);
        if (collection) formData.append('collection', collection);
        const response = await api.post(`/reading-materials/${id}/media`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    replaceMedia: async (id: string, mediaId: string, file: File, collection?: string) => {
        const formData = new FormData();
        formData.append('media', file);
        if (collection) formData.append('collection', collection);
        const response = await api.post(`/reading-materials/${id}/media/${mediaId}`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    }
};

export const activityLogApi = {
    getLogs: async (params?: LooseValue) => {
        const response = await api.get('/activity-logs', { params });
        return response.data;
    },
    getMyLogs: async (params?: LooseValue) => {
        const response = await api.get('/activity-logs/mine', { params });
        return response.data;
    }
};

export const optionsApi = {
    getOptions: async (params?: LooseValue) => {
        // Assuming '/options' refers to general options/settings if it exists
        const response = await api.get('/options', { params });
        return response.data;
    },
    getOption: async (id: string) => {
        const response = await api.get(`/options/${id}`);
        return response.data;
    },
    deleteMedia: async (id: string, mediaId: string) => {
        const response = await api.delete(`/options/${id}/media/${mediaId}`);
        return response.data;
    },
    uploadMedia: async (id: string, file: File, collection?: string) => {
        const formData = new FormData();
        formData.append('media', file);
        if (collection) formData.append('collection', collection);
        const response = await api.post(`/options/${id}/media`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    },
    replaceMedia: async (id: string, mediaId: string, file: File, collection?: string) => {
        const formData = new FormData();
        formData.append('media', file);
        if (collection) formData.append('collection', collection);
        const response = await api.post(`/options/${id}/media/${mediaId}`, formData, {
            headers: { 'Content-Type': undefined },
        });
        return response.data;
    }
};

export const dashboardApi = {
    getDashboardData: async () => {
        const response = await api.get('/dashboard');
        return response.data;
    }
};

export interface QueueMonitor {
    id: number;
    job_id: string;
    job_uuid: string;
    name: string;
    queue: string;
    status: number; // typically 0 = running, 1 = succeeded, 2 = failed
    attempt: number;
    progress: number | null;
    exception_message: string | null;
    exception_class: string | null;
    queued_at: string | null;
    started_at: string | null;
    finished_at: string | null;
    time_elapsed: number;
    failed: boolean;
    retried: boolean;
    data: LooseValue;
}

export const queueMonitorApi = {
    getMonitors: async (params?: {
        per_page?: number;
        page?: number;
        search?: string;
        status?: 'running' | 'succeeded' | 'failed' | '';
    }) => {
        const response = await api.get('/queue-monitor', { params });
        return response.data;
    },
    getMonitor: async (id: string | number) => {
        const response = await api.get(`/queue-monitor/${id}`);
        return response.data;
    },
    retryMonitor: async (id: string | number) => {
        const response = await api.post(`/queue-monitor/${id}/retry`);
        return response.data;
    },
    cancelMonitor: async (id: string | number) => {
        const response = await api.post(`/queue-monitor/${id}/cancel`);
        return response.data;
    },
    deleteMonitor: async (id: string | number) => {
        const response = await api.delete(`/queue-monitor/${id}`);
        return response.data;
    },
    purgeMonitors: async () => {
        const response = await api.post('/queue-monitor/purge');
        return response.data;
    }
};

export interface LearningPath {
    id: string;
    subject_id: string;
    classroom_id: string;
    user_id: string;
    title: string;
    description: string | null;
    order: number;
    is_published: number;
    subject?: Subject;
    classroom?: Classroom;
    user?: User;
    units?: LearningUnit[];
    created_at: string;
    updated_at: string;
}

export interface LearningUnit {
    id: string;
    learning_path_id: string;
    title: string;
    order: number;
    xp_reward: number;
    is_published: number;
    learning_path?: LearningPath;
    lessons?: LearningLesson[];
    created_at: string;
    updated_at: string;
}

export interface LearningLesson {
    id: string;
    learning_unit_id: string;
    question_bank_id: string | null;
    title: string;
    content_type: string;
    content_data: string[] | null;
    order: number;
    xp_reward: number;
    is_published: number;
    unit?: LearningUnit;
    question_bank?: QuestionBank;
    created_at: string;
    updated_at: string;
}

export const learningPathApi = {
    getBySubject: async (subjectId: string, params?: LooseValue) => {
        const response = await api.get('/learning-paths', { 
            params: { 
                ...params, 
                subject_id: subjectId,
                sort_by: params?.sort_by || 'order',
                order: params?.order || 'asc',
                per_page: params?.per_page || 100
            } 
        });
        return response.data;
    },
    getLearningPath: async (id: string) => {
        const response = await api.get(`/learning-paths/${id}`);
        return response.data;
    },
    createLearningPath: async (data: { subject_id: string; classroom_id: string; title: string; description?: string; is_published?: number }) => {
        const response = await api.post('/learning-paths', data);
        return response.data;
    },
    updateLearningPath: async (id: string, data: { title?: string; description?: string; is_published?: number }) => {
        console.log('API updateLearningPath:', { id, data });
        const response = await api.put(`/learning-paths/${id}`, data);
        console.log('API updateLearningPath response:', response.data);
        return response.data;
    },
    deleteLearningPath: async (id: string) => {
        const response = await api.delete(`/learning-paths/${id}`);
        return response.data;
    },
    reorderLearningPaths: async (items: { id: string; order: number }[]) => {
        const response = await api.post('/learning-paths/reorder', { items });
        return response.data;
    }
};

export const learningUnitApi = {
    createLearningUnit: async (data: { learning_path_id: string; title: string; xp_reward?: number }) => {
        const response = await api.post('/learning-units', data);
        return response.data;
    },
    updateLearningUnit: async (id: string, data: { title?: string; xp_reward?: number; is_published?: number }) => {
        console.log('API updateLearningUnit:', { id, data });
        const response = await api.put(`/learning-units/${id}`, data);
        console.log('API updateLearningUnit response:', response.data);
        return response.data;
    },
    deleteLearningUnit: async (id: string) => {
        const response = await api.delete(`/learning-units/${id}`);
        return response.data;
    },
    reorderLearningUnits: async (items: { id: string; order: number }[]) => {
        const response = await api.post('/learning-units/reorder', { items });
        return response.data;
    }
};

export const learningLessonApi = {
    getByUnit: async (unitId: string, params?: LooseValue) => {
        const response = await api.get('/learning-lessons', { params: { ...params, learning_unit_id: unitId } });
        return response.data;
    },
    getLearningLesson: async (id: string) => {
        const response = await api.get(`/learning-lessons/${id}`);
        return response.data;
    },
    createLearningLesson: async (data: { learning_unit_id: string; title: string; content_type: string; question_bank_id?: string; content_data?: string[]; xp_reward?: number }) => {
        const response = await api.post('/learning-lessons', data);
        return response.data;
    },
    updateLearningLesson: async (id: string, data: { title?: string; content_type?: string; question_bank_id?: string; content_data?: string[]; xp_reward?: number; is_published?: number }) => {
        console.log('API updateLearningLesson:', { id, data });
        const response = await api.put(`/learning-lessons/${id}`, data);
        console.log('API updateLearningLesson response:', response.data);
        return response.data;
    },
    deleteLearningLesson: async (id: string) => {
        const response = await api.delete(`/learning-lessons/${id}`);
        return response.data;
    },
    reorderLearningLessons: async (items: { id: string; order: number }[]) => {
        const response = await api.post('/learning-lessons/reorder', { items });
        return response.data;
    }
};

export const backupAssetsApi = {
    backupAssets: async () => {
        const response = await api.get('/assets/backup', {
            responseType: 'blob'
        });
        return response.data;
    },
    restoreAssets: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/assets/restore', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },
    restoreExamAnswers: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/admin/backup/exam-answers/restore', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    }
};

// --- Math Generator ---

export interface MathPreviewConfig {
    domain: string;
    level: number;
    count: number;
    operation?: string;
    number_type?: string;
    operand_count?: number;
    shape?: string;
    dimension?: string;
    type?: string;
    with_story?: boolean;
    with_distractors?: boolean;
    distractor_count?: number;
    seed?: number;
    score?: number;
    timer?: number;
    hint?: string;
    tags?: string[];
    question_bank_id?: string;
}

export interface MathPreviewQuestion {
    id: string;
    content: string;
    type: string;
    difficulty: string;
    options: Array<{
        option_key: string;
        content: string;
        is_correct: boolean;
        metadata?: Record<string, LooseValue>;
    }>;
    math_metadata?: Record<string, LooseValue>;
    score?: number;
    timer?: number;
    hint?: string;
    tags?: string[];
}

export interface MathPreviewResponse {
    previews: MathPreviewQuestion[];
    total_generated: number;
    engine_version?: string;
    master_seed?: number;
}

export interface MathLevel {
    level: number;
    difficulty: string;
    allowed_number_types: string[];
}

export interface MathDomain {
    name: string;
    display_name: string;
    description: string;
    available_operations?: string[];
    available_shapes?: string[];
    available_types?: string[];
}

export const mathGeneratorApi = {
    preview: async (config: MathPreviewConfig): Promise<SingleResponse<MathPreviewResponse>> => {
        const response = await api.post('/math-generate/preview', config);
        return response.data;
    },
    batchPreview: async (requirements: MathPreviewConfig[], masterSeed?: number): Promise<SingleResponse<MathPreviewResponse>> => {
        const response = await api.post('/math-generate/batch-preview', {
            requirements,
            master_seed: masterSeed,
        });
        return response.data;
    },
    save: async (questionBankId: string, previews: MathPreviewQuestion[]): Promise<SingleResponse<{ saved_count: number; question_ids: string[]; question_bank_id: string; questions_count_total: number }>> => {
        const response = await api.post('/math-generate/save', {
            question_bank_id: questionBankId,
            previews,
        });
        return response.data;
    },
    getLevels: async (): Promise<SingleResponse<{ levels: MathLevel[]; domains: MathDomain[] }>> => {
        const response = await api.get('/math-generate/levels');
        return response.data;
    },
    getDomains: async (): Promise<SingleResponse<{ domains: MathDomain[] }>> => {
        const response = await api.get('/math-generate/domains');
        return response.data;
    },
};
