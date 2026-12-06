type LooseValue = ReturnType<typeof JSON.parse>;

import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { examApi, Exam, studentApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import CorrectionDisplay from '@/components/questions/correction/CorrectionDisplay';
import MathRenderer from '@/components/ui/MathRenderer';
import ReadingMaterialPreviewModal from '@/components/admin/reading-materials/ReadingMaterialPreviewModal';
import { StudentSession, QuestionDetail } from '@/pages/admin/exams/ExamCorrectionPage';
import {
    ArrowLeft,
    ChevronRight,
    ChevronUp,
    Trophy,
    CheckCircle2,
    XCircle,
    ShieldCheck,
    Star,
    Lightbulb,
    User,
    ChevronDown,
    DoorOpen,
    Brain,
    Timer,
    Users,
    Medal,
    BookOpen,
    ShieldAlert,
    AlertTriangle,
    MousePointer2,
    Copy,
    RefreshCw,
} from 'lucide-react';

const StudentResultDetailPage: React.FC = () => {
    const { id: examId, sessionId } = useParams<{ id: string; sessionId: string }>();

    const [isLoading, setIsLoading] = useState(true);
    const [exam, setExam] = useState<Exam | null>(null);
    const [questions, setQuestions] = useState<QuestionDetail[]>([]);
    const [sessionInfo, setSessionInfo] = useState<StudentSession | null>(null);
    const [filter, setFilter] = useState<'all' | 'correct' | 'incorrect' | 'flagged'>('all');
    const [isCheckingIntegrity, setIsCheckingIntegrity] = useState<string | null>(null);
    const [expandedFeedback, setExpandedFeedback] = useState<Set<string>>(() => new Set());

    // Collapsible states
    const [expandedSections, setExpandedSections] = useState({
        candidate: true,
        insight: true,
        targeting: false
    });

    const [leaderboard, setLeaderboard] = useState<LooseValue[]>([]);
    const [userRank, setUserRank] = useState<number | null>(null);
    const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);
    const [showScrollTop, setShowScrollTop] = useState(false);

    const readingMaterials = exam?.exam_reading_materials || [];
    const [selectedPreviewMaterial, setSelectedPreviewMaterial] = useState<LooseValue | null>(null);
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

    useEffect(() => {
        const handleScroll = () => {
            setShowScrollTop(window.scrollY > 400);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const toggleSection = (section: keyof typeof expandedSections) => {
        setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    const formatDate = (dateString?: string) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleString('en-US', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatDuration = (seconds?: number) => {
        if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '-';

        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const remainingSeconds = Math.floor(seconds % 60);
        const parts = [];

        if (hours > 0) parts.push(`${hours}h`);
        if (minutes > 0 || hours > 0) parts.push(`${minutes}m`);
        parts.push(`${remainingSeconds}s`);

        return parts.join(' ');
    };

    const getDurationTaken = () => {
        if (!sessionInfo?.is_finished) return undefined;

        if (sessionInfo.start_time && sessionInfo.finish_time) {
            const start = Date.parse(sessionInfo.start_time);
            const finish = Date.parse(sessionInfo.finish_time);
            if (Number.isFinite(start) && Number.isFinite(finish) && finish >= start) {
                return Math.floor((finish - start) / 1000);
            }
        }

        return sessionInfo.duration_taken && sessionInfo.duration_taken > 0
            ? sessionInfo.duration_taken
            : undefined;
    };

    const { user } = useAuth();
    const isStudent = user?.role === 'student';
    const canViewIntegrity = user?.role === 'admin' || user?.role === 'teacher';

    useEffect(() => {
        if (examId && sessionId) {
            fetchDetail();
        }
    }, [examId, sessionId]);

    const fetchLeaderboard = async (studentId: string) => {
        if (!examId) return;
        setIsLeaderboardLoading(true);
        try {
            const result = await studentApi.getLeaderboard({ exam_id: examId, limit: 5, user_id: studentId });
            if (result && result.data) {
                setLeaderboard(result.data);
                setUserRank(result.meta?.user_rank || null);
            }
        } catch (error) {
            console.error('Error fetching leaderboard:', error);
        } finally {
            setIsLeaderboardLoading(false);
        }
    };

    const fetchDetail = async () => {
        if (!examId || !sessionId) return;
        setIsLoading(true);
        try {
            const response = await examApi.getCorrectionDetail(examId, sessionId);
            if (response.success) {
                const answersData = response.data.answers;
                const fetchedQuestions = Array.isArray(answersData) ? answersData : (answersData.data || []);
                setQuestions(fetchedQuestions);
                setExam(response.data.exam);
                setSessionInfo(response.data.session);

                if (response.data.session.student?.id) {
                    fetchLeaderboard(response.data.session.student.id);
                }
            }
        } catch (error) {
            console.error('Error fetching student result detail:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleCheckIntegrity = async (detailId: string) => {
        if (!examId || !sessionId) return;
        
        setIsCheckingIntegrity(detailId);
        try {
            const response = await examApi.checkIntegrity(examId, sessionId, detailId);
            if (response.success) {
                // Update local questions state
                setQuestions(prev => prev.map(q => 
                    q.id === detailId 
                    ? { ...q, metadata: response.data.metadata, score_earned: response.data.score_earned, correction_notes: response.data.correction_notes } 
                    : q
                ));
                
                // Show success toast
                const Swal = (await import('sweetalert2')).default;
                Swal.fire({
                    title: 'Analysis Complete',
                    text: 'AI Integrity analysis has been updated.',
                    icon: 'success',
                    timer: 1500,
                    showConfirmButton: false,
                    toast: true,
                    position: 'top-end'
                });
            }
        } catch (error: LooseValue) {
            const Swal = (await import('sweetalert2')).default;
            Swal.fire('Error', error.response?.data?.message || 'Failed to check integrity', 'error');
        } finally {
            setIsCheckingIntegrity(null);
        }
    };

    const filteredQuestions = [...questions]
        .sort((a, b) => a.exam_question_number - b.exam_question_number)
        .filter(q => {
        if (filter === 'correct') return q.is_correct === true;
        if (filter === 'incorrect') return q.is_correct === false;
        if (filter === 'flagged') return false;
        return true;
    });

    // Calculate Tag Scores
    const tagScores = questions.reduce((acc, q) => {
        if (!q.tags || q.tags.length === 0) {
            const tag = 'Untagged';
            if (!acc[tag]) acc[tag] = { max: 0, earned: 0, count: 0 };
            acc[tag].max += q.max_score;
            acc[tag].earned += q.score_earned;
            acc[tag].count += 1;
        } else {
            q.tags.forEach(tag => {
                if (!acc[tag]) acc[tag] = { max: 0, earned: 0, count: 0 };
                acc[tag].max += q.max_score;
                acc[tag].earned += q.score_earned;
                acc[tag].count += 1;
            });
        }
        return acc;
    }, {} as Record<string, { max: number; earned: number; count: number }>);

    const tagScoresList = Object.entries(tagScores)
        .map(([name, stats]) => ({
            name,
            ...stats,
            percentage: stats.max > 0 ? (stats.earned / stats.max) * 100 : 0
        }))
        .sort((a, b) => b.percentage - a.percentage);

    const getMaterialColorClass = (materialId: string | null | undefined) => {
        if (!materialId) return '';
        const idx = readingMaterials.findIndex(m => m.id === materialId || m.reading_material_id === materialId);
        if (idx === -1) return '';
        const materialColors = [
            'bg-indigo-500', 'bg-rose-500', 'bg-emerald-500',
            'bg-amber-500', 'bg-sky-500', 'bg-violet-500',
            'bg-orange-500', 'bg-teal-500', 'bg-fuchsia-500',
            'bg-blue-500', 'bg-red-500', 'bg-green-500',
            'bg-yellow-500', 'bg-cyan-500', 'bg-pink-500',
            'bg-purple-500'
        ];
        return materialColors[idx % materialColors.length];
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.1
            }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-8 space-y-8">
                <div className="max-w-7xl mx-auto space-y-8">
                    <div className="space-y-4">
                        <Skeleton className="h-4 w-48" />
                        <Skeleton className="h-10 w-96" />
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                        <div className="lg:col-span-8 space-y-6">
                            <Skeleton className="h-12 w-full rounded-full" />
                            {Array.from({ length: 3 }).map((_, i) => (
                                <Skeleton key={i} className="h-64 w-full rounded-[2.5rem]" />
                            ))}
                        </div>
                        <div className="lg:col-span-4 space-y-6">
                            <Skeleton className="h-[400px] w-full rounded-[2.5rem]" />
                            <Skeleton className="h-[200px] w-full rounded-[2.5rem]" />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
            {/* Header / Breadcrumbs */}
            <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 z-10">
                <div className="max-w-7xl mx-auto px-4 py-3 sm:h-16 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 sm:gap-3 w-full overflow-x-auto no-scrollbar py-1">
                        <Link to={isStudent ? "/exams/history" : `/admin/exams/${examId}/correction`} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors shrink-0">
                            <ArrowLeft className="w-5 h-5 text-slate-400" />
                        </Link>
                        <div className="flex items-center gap-2 text-[11px] sm:text-sm whitespace-nowrap">
                            <span className="text-slate-400">{isStudent ? 'History' : 'Exams'}</span>
                            <ChevronRight className="w-3 h-3 text-slate-300" />
                            {!isStudent && (
                                <>
                                    <span className="text-slate-400">Correction</span>
                                    <ChevronRight className="w-3 h-3 text-slate-300" />
                                </>
                            )}
                            <span className="font-bold text-primary">Result Detail</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex-1">
                <main className="max-w-7xl mx-auto px-4 py-6 sm:py-8">
                    <div className="mb-6 sm:mb-8">
                        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">Post-Exam Deep Dive</h1>
                        <p className="text-slate-500 dark:text-slate-400 mt-1 sm:mt-2 font-medium text-xs sm:text-base italic sm:not-italic">Review response for <span className="text-slate-900 dark:text-slate-200 font-bold">{sessionInfo?.student.name}</span> in <span className="text-slate-900 dark:text-slate-200 font-bold">{exam?.title}</span></p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10">
                        {/* Main Content (Left) */}
                        <div className="lg:col-span-9 space-y-6 sm:space-y-8">
                            {/* Score Card - Moved to Top */}
                            <div className="bg-white dark:bg-slate-900 rounded-[1.5rem] sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-card overflow-hidden group">
                                <div className="flex flex-col sm:flex-row items-center justify-between gap-6 mb-8">
                                    <div className="text-center sm:text-left">
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Final Score</p>
                                        <h2 className="text-5xl sm:text-6xl font-extrabold bg-clip-text text-transparent bg-gradient-to-br from-primary to-accent-pink">
                                            {Math.round(sessionInfo?.final_score || 0)}%
                                        </h2>
                                    </div>
                                    <div className="size-20 sm:size-24 relative">
                                        <svg className="size-full transform -rotate-90" viewBox="0 0 100 100">
                                            <circle className="text-slate-100 dark:text-slate-800" cx="50" cy="50" fill="transparent" r="42" stroke="currentColor" strokeWidth="10" />
                                            <circle
                                                className="text-primary transition-all duration-1000 ease-out"
                                                cx="50" cy="50" fill="transparent" r="42" stroke="currentColor" strokeWidth="10"
                                                strokeDasharray="263.89"
                                                strokeDashoffset={263.89 - (263.89 * (sessionInfo?.final_score || 0) / 100)}
                                                strokeLinecap="round"
                                            />
                                        </svg>
                                        <div className="absolute inset-0 flex items-center justify-center">
                                            <Trophy className="w-6 h-6 sm:w-8 sm:h-8 text-primary/30 group-hover:text-primary transition-colors" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full sm:w-auto sm:min-w-[240px]">
                                        <div className="bg-emerald-50/50 dark:bg-emerald-500/5 p-3 sm:p-4 rounded-2xl border border-emerald-100 dark:border-emerald-500/10 flex flex-col items-center sm:items-start">
                                            <p className="text-[8px] sm:text-[9px] uppercase font-bold text-emerald-600 dark:text-emerald-400 tracking-wider mb-1">Correct</p>
                                            <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                                {questions.filter(q => q.is_correct === true).length}
                                            </p>
                                        </div>
                                        <div className="bg-rose-50/50 dark:bg-rose-500/5 p-3 sm:p-4 rounded-2xl border border-rose-100 dark:border-rose-500/10 flex flex-col items-center sm:items-start">
                                            <p className="text-[8px] sm:text-[9px] uppercase font-bold text-rose-600 dark:text-rose-400 tracking-wider mb-1">Incorrect</p>
                                            <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                                {questions.filter(q => q.is_correct === false).length}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Leaderboard Section - Mobile: show before Score by Tags */}
                            {(leaderboard.length > 0 || isLeaderboardLoading) && (
                                <div className="lg:hidden bg-white dark:bg-slate-900 rounded-[1.5rem] sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-card overflow-hidden">
                                    <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/20">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-500/10 flex items-center justify-center text-amber-500 border border-amber-200 dark:border-amber-500/20">
                                                <Trophy className="w-5 h-5 text-amber-500" />
                                            </div>
                                            <div>
                                                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-900 dark:text-white">Top 5 Leaders</h3>
                                                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Exam Excellence</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="px-6 py-4">
                                        {isLeaderboardLoading ? (
                                            <div className="space-y-4">
                                                {Array.from({ length: 5 }).map((_, i) => (
                                                    <div key={i} className="flex items-center gap-3 animate-pulse">
                                                        <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0" />
                                                        <div className="flex-1 space-y-2">
                                                            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-2/3" />
                                                            <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-1/3" />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="space-y-4">
                                                {leaderboard.map((leader, index) => (
                                                    <div key={leader.id} className={cn(
                                                        "flex items-center justify-between p-3 rounded-2xl border transition-all duration-300",
                                                        leader.user?.id === sessionInfo?.student.id
                                                            ? "bg-primary/5 border-primary/20 shadow-[0_0_15px_-3px_rgba(var(--primary-rgb),0.1)]"
                                                            : "bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:border-slate-100 dark:hover:border-slate-800"
                                                    )}>
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <div className="relative shrink-0">
                                                                <div className={cn(
                                                                    "w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white border-2 border-white dark:border-slate-900 z-10 relative overflow-hidden",
                                                                    index === 0 ? "bg-gradient-to-br from-yellow-400 to-amber-600 shadow-lg shadow-amber-500/30 text-white" :
                                                                        index === 1 ? "bg-gradient-to-br from-slate-300 to-slate-400 shadow-md shadow-slate-400/30 text-white" :
                                                                            index === 2 ? "bg-gradient-to-br from-orange-400 to-rose-500 shadow-md shadow-orange-500/30 text-white" :
                                                                                "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                                                                )}>
                                                                    {leader.user?.avatar ? (
                                                                        <img src={leader.user.avatar} className="w-full h-full object-cover" alt="" />
                                                                    ) : (
                                                                        <User className="w-3.5 h-3.5" />
                                                                    )}
                                                                </div>
                                                                <div className={cn(
                                                                    "absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold border border-white dark:border-slate-900 z-20",
                                                                    index === 0 ? "bg-yellow-400 text-yellow-900" :
                                                                        index === 1 ? "bg-slate-300 text-slate-800" :
                                                                            index === 2 ? "bg-orange-400 text-orange-900" :
                                                                                "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                                                                )}>
                                                                    {index + 1}
                                                                </div>
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                                                    {leader.user?.name || 'Unknown'}
                                                                </p>
                                                                {leader.user?.id === sessionInfo?.student.id && (
                                                                    <p className="text-[9px] font-bold uppercase tracking-wider text-primary">This Student</p>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="text-right shrink-0">
                                                            <p className="text-sm font-bold text-slate-900 dark:text-white">{Math.round(leader.score_percent || 0)}%</p>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{leader.total_score} pts</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {userRank !== null && userRank > 0 && !isLeaderboardLoading && (
                                        <div className="bg-primary text-white p-4 text-center border-t border-primary/20">
                                            <p className="text-xs font-bold flex items-center justify-center gap-2">
                                                <Medal className="w-4 h-4" />
                                                {userRank <= 5
                                                    ? `Awesome! Ranked #${userRank} overall.`
                                                    : `Currently ranked #${userRank} out of all participants.`}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Score by Tag Breakdown */}
                            {tagScoresList.length > 0 && (
                                <div className="bg-white dark:bg-slate-900 rounded-[1.5rem] sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-card overflow-hidden">
                                    <h3 className="text-xs sm:text-sm font-bold uppercase tracking-widest text-slate-800 dark:text-slate-200 mb-6">Score By Tags</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {tagScoresList.map((tag) => (
                                            <div key={tag.name} className="flex flex-col gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 transition-all hover:bg-slate-100 dark:hover:bg-slate-800">
                                                <div className="flex justify-between items-start gap-2">
                                                    <span className="text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 truncate" title={tag.name}>
                                                        {tag.name}
                                                    </span>
                                                    <span className={cn(
                                                        "text-[9px] sm:text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-md shrink-0",
                                                        tag.percentage >= 80 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400" :
                                                            tag.percentage >= 50 ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400" :
                                                                "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-400"
                                                    )}>
                                                        {Math.round(tag.percentage)}%
                                                    </span>
                                                </div>
                                                <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                                                    <div
                                                        className={cn(
                                                            "h-full rounded-full transition-all duration-1000",
                                                            tag.percentage >= 80 ? "bg-emerald-500" :
                                                                tag.percentage >= 50 ? "bg-amber-500" :
                                                                    "bg-rose-500"
                                                        )}
                                                        style={{ width: `${tag.percentage}%` }}
                                                    />
                                                </div>
                                                <div className="flex justify-between items-center text-[9px] sm:text-[10px] text-slate-400 font-medium">
                                                    <span>{tag.count} Question{tag.count !== 1 ? 's' : ''}</span>
                                                    <span>{tag.earned} / {tag.max} pts</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Filters */}
                            <div className="flex flex-wrap items-center gap-2 sm:gap-3 bg-white dark:bg-slate-900 p-1.5 sm:p-2 rounded-2xl sm:rounded-full border border-slate-200 dark:border-slate-800 shadow-sm w-full sm:w-fit sticky top-[env(safe-area-inset-top,0)] sm:top-0 z-10 transition-all">
                                <button
                                    onClick={() => setFilter('all')}
                                    className={cn(
                                        "flex-1 sm:flex-none px-4 sm:px-6 py-2 rounded-xl sm:rounded-full text-[10px] sm:text-xs font-bold transition-all",
                                        filter === 'all' ? "bg-primary text-white shadow-lg shadow-primary/25" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                    )}
                                >
                                    All ({questions.length})
                                </button>
                                <button
                                    onClick={() => setFilter('correct')}
                                    className={cn(
                                        "flex-1 sm:flex-none px-4 sm:px-6 py-2 rounded-xl sm:rounded-full text-[10px] sm:text-xs font-bold transition-all",
                                        filter === 'correct' ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/25" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                    )}
                                >
                                    Correct ({questions.filter(q => q.is_correct === true).length})
                                </button>
                                <button
                                    onClick={() => setFilter('incorrect')}
                                    className={cn(
                                        "flex-1 sm:flex-none px-4 sm:px-6 py-2 rounded-xl sm:rounded-full text-[10px] sm:text-xs font-bold transition-all",
                                        filter === 'incorrect' ? "bg-rose-500 text-white shadow-lg shadow-rose-500/25" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                    )}
                                >
                                    Incorrect ({questions.filter(q => q.is_correct === false).length})
                                </button>
                                <button
                                    onClick={() => setFilter('flagged')}
                                    className={cn(
                                        "flex-1 sm:flex-none px-4 sm:px-6 py-2 rounded-xl sm:rounded-full text-[10px] sm:text-xs font-bold transition-all",
                                        filter === 'flagged' ? "bg-amber-500 text-white shadow-lg shadow-amber-500/25" : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                    )}
                                >
                                    Flagged (0)
                                </button>
                            </div>

                            <motion.div
                                variants={containerVariants}
                                initial="hidden"
                                animate="visible"
                                className="space-y-8 pb-10"
                            >
                                {filteredQuestions.map(q => (
                                    <motion.div
                                        key={q.id}
                                        variants={itemVariants}
                                        className={cn(
                                            "bg-white dark:bg-slate-900 rounded-[2.5rem] border shadow-card overflow-hidden",
                                            q.is_correct === true ? "border-emerald-500/10" :
                                                q.is_correct === false ? "border-rose-500/10" :
                                                    "border-slate-100 dark:border-slate-800"
                                        )}
                                    >
                                        <div className="p-5 sm:p-8">
                                            <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-6">
                                                <div className="flex items-center gap-3 sm:gap-4">
                                                    <span className={cn(
                                                        "w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl flex items-center justify-center font-bold text-base sm:text-lg shrink-0",
                                                        q.is_correct === true ? "bg-emerald-100 text-emerald-600" :
                                                            q.is_correct === false ? "bg-rose-100 text-rose-600" :
                                                                "bg-amber-100 text-amber-600"
                                                    )}>
                                                        {q.exam_question_number.toString().padStart(2, '0')}
                                                        {q.exam_reading_material && (
                                                            <div
                                                                className={cn(
                                                                    "absolute -top-1 -right-1 size-3 rounded-full border-2 border-white dark:border-slate-900 shadow-sm",
                                                                    getMaterialColorClass(q.exam_reading_material.id)
                                                                )}
                                                                title={`Linked to Reading Material: ${q.exam_reading_material.title}`}
                                                            />
                                                        )}
                                                    </span>
                                                    <span className="px-2 py-1 bg-slate-100 dark:bg-slate-800 text-[8px] sm:text-[10px] font-bold uppercase tracking-widest text-slate-500 rounded-lg">
                                                        {q.question_type.replace('_', ' ')}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between w-full sm:w-auto gap-3 sm:gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-800">
                                                    <div className={cn(
                                                        "flex items-center gap-1 font-bold text-[10px] sm:text-xs uppercase tracking-widest",
                                                        q.is_correct === true ? "text-emerald-500" :
                                                            q.is_correct === false ? "text-rose-500" : "text-amber-500"
                                                    )}>
                                                        {q.is_correct === true ? (
                                                            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                                                        ) : q.is_correct === false ? (
                                                            <XCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                                                        ) : (
                                                            <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                                                        )}
                                                        {q.is_correct === true ? 'Correct' : q.is_correct === false ? 'Incorrect' : 'Partial'}
                                                    </div>
                                                    <div className={cn(
                                                        "px-2 sm:px-3 py-1 rounded-full text-[8px] sm:text-[10px] font-bold tracking-widest uppercase flex items-center gap-1 shadow-sm border",
                                                        q.score_earned === q.max_score ? "bg-emerald-500 text-white border-emerald-400" :
                                                            q.score_earned > 0 ? "bg-amber-500 text-white border-amber-400" : "bg-rose-500 text-white border-rose-400"
                                                    )}>
                                                        <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                                        {q.score_earned} / {q.max_score}
                                                    </div>
                                                </div>
                                            </div>

                                            {q.exam_reading_material && (
                                                <div className="mb-6 p-4 bg-emerald-50/50 dark:bg-emerald-500/5 border border-emerald-100 dark:border-emerald-500/20 rounded-2xl relative group/rm">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <BookOpen className="w-4 h-4 text-emerald-600" />
                                                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">Reading Material: {q.exam_reading_material.title}</span>
                                                    </div>
                                                    <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 italic">
                                                        <MathRenderer content={q.exam_reading_material.content || ''} />
                                                    </div>
                                                    <button 
                                                        onClick={() => {
                                                            setSelectedPreviewMaterial(q.exam_reading_material);
                                                            setIsPreviewModalOpen(true);
                                                        }}
                                                        className="mt-2 text-[10px] font-bold text-emerald-600 hover:underline flex items-center gap-1"
                                                    >
                                                        Read Full Material
                                                        <ChevronRight className="size-3" />
                                                    </button>
                                                </div>
                                            )}

                                            <MathRenderer className="text-base sm:text-xl font-normal text-slate-800 dark:text-white mb-6 sm:mb-8 leading-relaxed" content={q.question_content} />

                                            <div className="bg-slate-50 dark:bg-slate-950/50 p-4 sm:p-8 rounded-[1.5rem] sm:rounded-[2rem] border border-slate-100 dark:border-slate-800 overflow-x-auto">
                                                <CorrectionDisplay
                                                    type={q.question_type}
                                                    studentAnswer={q.student_answer}
                                                    options={q.options || []}
                                                    keyAnswer={q.key_answer}
                                                    maxScore={q.max_score}
                                                    scoreEarned={q.score_earned}
                                                />
                                            </div>

                                            {/* AI Integrity Analysis Section */}
                                            {canViewIntegrity && q.metadata && (q.metadata.ai_cheat_probability > 0 || q.metadata.paste_count > 0 || q.metadata.tab_switches > 0) && (
                                                <div className={cn(
                                                    "mt-6 p-6 rounded-[2rem] border animate-in fade-in slide-in-from-top-4 duration-500",
                                                    (q.metadata.ai_cheat_probability || 0) > 70 ? "bg-rose-500/5 border-rose-500/20" : 
                                                    (q.metadata.ai_cheat_probability || 0) > 30 ? "bg-amber-500/5 border-amber-500/20" : "bg-slate-500/5 border-slate-500/10"
                                                )}>
                                                    <div className="flex items-center justify-between mb-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className={cn(
                                                                "p-2.5 rounded-xl border",
                                                                (q.metadata.ai_cheat_probability || 0) > 70 ? "bg-rose-500/10 text-rose-500 border-rose-500/20" : 
                                                                (q.metadata.ai_cheat_probability || 0) > 30 ? "bg-amber-500/10 text-amber-500 border-amber-500/20" : "bg-slate-500/10 text-slate-500 border-slate-500/20"
                                                            )}>
                                                                <ShieldAlert className="size-5" />
                                                            </div>
                                                            <div className="flex items-center gap-3">
                                                                <div>
                                                                    <h4 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-white">AI Integrity Intelligence</h4>
                                                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Behavioral & Linguistic Analysis</p>
                                                                </div>
                                                                <button 
                                                                    onClick={() => handleCheckIntegrity(q.id)}
                                                                    disabled={isCheckingIntegrity === q.id}
                                                                    className={cn(
                                                                        "p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors group",
                                                                        isCheckingIntegrity === q.id && "opacity-50 cursor-not-allowed"
                                                                    )}
                                                                    title="Re-analyze integrity"
                                                                >
                                                                    <RefreshCw className={cn(
                                                                        "size-3 text-slate-400 group-hover:text-indigo-500 transition-colors",
                                                                        isCheckingIntegrity === q.id && "animate-spin"
                                                                    )} />
                                                                </button>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">AI Probability</p>
                                                            <div className={cn(
                                                                "text-xl font-black tabular-nums",
                                                                (q.metadata.ai_cheat_probability || 0) > 70 ? "text-rose-500" : 
                                                                (q.metadata.ai_cheat_probability || 0) > 30 ? "text-amber-500" : "text-emerald-500"
                                                            )}>
                                                                {q.metadata.ai_cheat_probability || 0}%
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                                                        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 flex items-center gap-3">
                                                            <div className="size-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center border border-blue-500/20">
                                                                <Copy className="size-4" />
                                                            </div>
                                                            <div>
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-tight">Paste Actions</p>
                                                                <p className="text-sm font-black text-slate-900 dark:text-white">{q.metadata.paste_count || 0} times</p>
                                                            </div>
                                                        </div>
                                                        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 flex items-center gap-3">
                                                            <div className="size-8 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center border border-indigo-500/20">
                                                                <MousePointer2 className="size-4" />
                                                            </div>
                                                            <div>
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-tight">Tab Switches</p>
                                                                <p className="text-sm font-black text-slate-900 dark:text-white">{q.metadata.tab_switches || 0} times</p>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {q.metadata.ai_integrity_analysis && (
                                                        <div className="p-4 rounded-2xl bg-white/40 dark:bg-slate-900/40 border border-white dark:border-slate-800/50">
                                                            <div className="flex items-start gap-2">
                                                                <AlertTriangle className={cn(
                                                                    "size-4 shrink-0 mt-0.5",
                                                                    (q.metadata.ai_cheat_probability || 0) > 70 ? "text-rose-500" : "text-amber-500"
                                                                )} />
                                                                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                                                                    <span className="font-bold text-slate-900 dark:text-white">Analysis: </span>
                                                                    {q.metadata.ai_integrity_analysis}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Score & Note Footer */}
                                        <div className="px-5 sm:px-8 py-4 sm:py-6 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[9px] sm:text-[10px] font-bold uppercase text-slate-400">Points</span>
                                                <span className={cn(
                                                    "text-lg sm:text-xl font-bold tabular-nums",
                                                    q.score_earned === q.max_score ? "text-emerald-500" :
                                                        q.score_earned > 0 ? "text-amber-500" : "text-rose-500"
                                                )}>
                                                    {q.score_earned} <span className="text-slate-300 font-bold text-xs sm:text-sm">/ {q.max_score}</span>
                                                </span>
                                            </div>
                                        </div>

                                        {q.correction_notes && (
                                            <div className="p-6 sm:p-8 bg-primary/5 border-t border-primary/10 flex gap-3 sm:gap-4">
                                                <Lightbulb className="w-5 h-5 sm:w-6 sm:h-6 text-primary shrink-0" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-3 mb-2">
                                                        <h4 className="text-[10px] sm:text-xs font-bold uppercase text-primary tracking-widest">Analytical Feedback</h4>
                                                        <button
                                                            type="button"
                                                            aria-expanded={expandedFeedback.has(q.id)}
                                                            aria-controls={`analytical-feedback-${q.id}`}
                                                            onClick={() => setExpandedFeedback(prev => {
                                                                const next = new Set(prev);
                                                                if (next.has(q.id)) {
                                                                    next.delete(q.id);
                                                                } else {
                                                                    next.add(q.id);
                                                                }
                                                                return next;
                                                            })}
                                                            className="flex items-center gap-1 text-[10px] font-bold text-primary hover:underline shrink-0"
                                                        >
                                                            {expandedFeedback.has(q.id) ? 'Sembunyikan teks' : 'Muat teks'}
                                                            {expandedFeedback.has(q.id) ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                                                        </button>
                                                    </div>
                                                    {expandedFeedback.has(q.id) && (
                                                        <p id={`analytical-feedback-${q.id}`} className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed italic">
                                                            "{q.correction_notes}"
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </motion.div>
                                ))}
                            </motion.div>
                        </div>

                        {/* Sidebar (Right) */}
                        <aside className="lg:col-span-3 space-y-6">
                            {/* Candidate & Exam Intelligence Section */}
                            <div className="bg-white dark:bg-slate-900 rounded-[1.5rem] sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-card overflow-hidden">
                                {/* Segment 1: Candidate Detail */}
                                <div className="border-b border-slate-100 dark:border-slate-800">
                                    <button
                                        onClick={() => toggleSection('candidate')}
                                        className="w-full flex items-center justify-between p-6 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                                                <User className="w-5 h-5" />
                                            </div>
                                            <span className="text-xs font-bold uppercase tracking-widest text-slate-900 dark:text-white">Candidate Detail</span>
                                        </div>
                                        <ChevronDown className={cn(
                                            "w-5 h-5 text-slate-400 transition-transform duration-300",
                                            expandedSections.candidate ? "rotate-180" : ""
                                        )} />
                                    </button>
                                    <AnimatePresence>
                                        {expandedSections.candidate && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: 'auto', opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                className="overflow-hidden"
                                            >
                                                <div className="px-6 pb-6 pt-2 space-y-6">
                                                    <div className="flex items-center gap-4 p-4 rounded-3xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                                        <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-200 dark:border-slate-700 overflow-hidden">
                                                            {sessionInfo?.student.avatar ? (
                                                                <img src={sessionInfo.student.avatar} alt={sessionInfo.student.name} className="size-full object-cover" />
                                                            ) : (
                                                                <User className="w-6 h-6 text-slate-400" />
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{sessionInfo?.student.name}</h4>
                                                            <p className="text-[10px] text-slate-400 font-medium truncate">{sessionInfo?.student.email}</p>
                                                        </div>
                                                    </div>
                                                    <div className="space-y-4">
                                                        <div className="flex items-start gap-3">
                                                            <DoorOpen className="w-4.5 h-4.5 text-primary" />
                                                            <div>
                                                                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none mb-1">Student Room</p>
                                                                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                                                    {(sessionInfo?.student as LooseValue)?.classrooms?.[0]?.name || 'N/A'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>

                                {/* Segment 2: Exam Insight */}
                                <div className="border-b border-slate-100 dark:border-slate-800">
                                    <button
                                        onClick={() => toggleSection('insight')}
                                        className="w-full flex items-center justify-between p-6 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-indigo-100 dark:bg-indigo-500/10 flex items-center justify-center text-indigo-600 border border-indigo-200 dark:border-indigo-500/20">
                                                <Brain className="w-5 h-5 text-indigo-600" />
                                            </div>
                                            <span className="text-xs font-bold uppercase tracking-widest text-slate-900 dark:text-white">Exam Insight</span>
                                        </div>
                                        <ChevronDown className={cn(
                                            "w-5 h-5 text-slate-400 transition-transform duration-300",
                                            expandedSections.insight ? "rotate-180" : ""
                                        )} />
                                    </button>
                                    <AnimatePresence>
                                        {expandedSections.insight && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: 'auto', opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                className="overflow-hidden"
                                            >
                                                <div className="px-6 pb-6 pt-2 space-y-6">
                                                    <div className="p-4 rounded-3xl bg-indigo-50/30 dark:bg-indigo-500/5 border border-indigo-100/50 dark:border-indigo-500/10">
                                                        <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">{exam?.title}</h4>
                                                        <div className="flex items-center gap-2">
                                                            <span className="px-2 py-0.5 bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[9px] font-bold uppercase tracking-tight rounded-md border border-indigo-200 dark:border-indigo-500/20">
                                                                {exam?.type.replace('_', ' ')}
                                                            </span>
                                                            <span className="text-[10px] text-slate-400 font-bold">• {exam?.subject?.name}</span>
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div className="space-y-1">
                                                            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Start Time</p>
                                                            <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">{formatDate(exam?.start_time)}</p>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">End Time</p>
                                                            <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">{formatDate(exam?.end_time)}</p>
                                                        </div>
                                                        <div className="space-y-1 col-span-2">
                                                            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Time Taken</p>
                                                            <div className="flex items-center gap-2">
                                                                <Timer className="w-3.5 h-3.5 text-primary" />
                                                                <span className="text-xs font-bold text-slate-900 dark:text-white px-2 py-1 bg-primary/10 rounded-lg">{formatDuration(getDurationTaken())}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>

                                {/* Segment 3: Target Rooms */}
                                <div>
                                    <button
                                        onClick={() => toggleSection('targeting')}
                                        className="w-full flex items-center justify-between p-6 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-accent-pink/10 flex items-center justify-center text-accent-pink border border-accent-pink/20">
                                                <Users className="w-5 h-5 text-accent-pink" />
                                            </div>
                                            <span className="text-xs font-bold uppercase tracking-widest text-slate-900 dark:text-white">Target Groups</span>
                                        </div>
                                        <ChevronDown className={cn(
                                            "w-5 h-5 text-slate-400 transition-transform duration-300",
                                            expandedSections.targeting ? "rotate-180" : ""
                                        )} />
                                    </button>
                                    <AnimatePresence>
                                        {expandedSections.targeting && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: 'auto', opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                className="overflow-hidden"
                                            >
                                                <div className="px-6 pb-6 pt-2">
                                                    <div className="flex flex-wrap gap-2">
                                                        {exam?.classrooms?.map(classroom => (
                                                            <span
                                                                key={classroom.id}
                                                                className="px-3 py-1.5 bg-accent-pink/5 text-accent-pink text-[10px] font-bold uppercase tracking-wider rounded-xl border border-accent-pink/10"
                                                            >
                                                                {classroom.name}
                                                            </span>
                                                        )) || <span className="text-[10px] text-slate-400 italic">No specific groups assigned</span>}
                                                    </div>
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            </div>

                            {/* Reading Materials Section */}
                            {readingMaterials.length > 0 && (
                                <div className="bg-white dark:bg-slate-900 rounded-[1.5rem] sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-card overflow-hidden">
                                    <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/20">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600 border border-emerald-200 dark:border-emerald-500/20">
                                                <BookOpen className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-900 dark:text-white">Reading Materials</h3>
                                                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Reference Documents</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="px-6 py-4">
                                        <div className="space-y-3">
                                            {readingMaterials.map((material, idx) => {
                                                const materialColors = [
                                                    'bg-indigo-500', 'bg-rose-500', 'bg-emerald-500',
                                                    'bg-amber-500', 'bg-sky-500', 'bg-violet-500',
                                                    'bg-orange-500', 'bg-teal-500', 'bg-fuchsia-500',
                                                    'bg-blue-500', 'bg-red-500', 'bg-green-500',
                                                    'bg-yellow-500', 'bg-cyan-500', 'bg-pink-500',
                                                    'bg-purple-500'
                                                ];
                                                const colorClass = materialColors[idx % materialColors.length];

                                                return (
                                                    <div
                                                        key={material.id}
                                                        className="group/item flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-transparent hover:border-primary/30 transition-all cursor-pointer"
                                                        onClick={() => {
                                                            setSelectedPreviewMaterial(material);
                                                            setIsPreviewModalOpen(true);
                                                        }}
                                                    >
                                                        <div className="flex-1 truncate pr-2 flex items-center gap-2">
                                                            <div className={`size-1.5 rounded-full shrink-0 ${colorClass}`} />
                                                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block truncate">{material.title}</span>
                                                        </div>
                                                        <ChevronRight className="w-3 h-3 text-slate-300 group-hover/item:text-primary transition-colors" />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Leaderboard Section - Desktop only (mobile version above) */}
                            {(leaderboard.length > 0 || isLeaderboardLoading) && (
                                <div className="hidden lg:block bg-white dark:bg-slate-900 rounded-[1.5rem] sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-card overflow-hidden">
                                    <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/20">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-500/10 flex items-center justify-center text-amber-500 border border-amber-200 dark:border-amber-500/20">
                                                <Trophy className="w-5 h-5 text-amber-500" />
                                            </div>
                                            <div>
                                                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-900 dark:text-white">Top 5 Leaders</h3>
                                                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Exam Excellence</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="px-6 py-4">
                                        {isLeaderboardLoading ? (
                                            <div className="space-y-4">
                                                {Array.from({ length: 5 }).map((_, i) => (
                                                    <div key={i} className="flex items-center gap-3 animate-pulse">
                                                        <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0" />
                                                        <div className="flex-1 space-y-2">
                                                            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-2/3" />
                                                            <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-1/3" />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="space-y-4">
                                                {leaderboard.map((leader, index) => (
                                                    <div key={leader.id} className={cn(
                                                        "flex items-center justify-between p-3 rounded-2xl border transition-all duration-300",
                                                        leader.user?.id === sessionInfo?.student.id
                                                            ? "bg-primary/5 border-primary/20 shadow-[0_0_15px_-3px_rgba(var(--primary-rgb),0.1)]"
                                                            : "bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:border-slate-100 dark:hover:border-slate-800"
                                                    )}>
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <div className="relative shrink-0">
                                                                <div className={cn(
                                                                    "w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white border-2 border-white dark:border-slate-900 z-10 relative overflow-hidden",
                                                                    index === 0 ? "bg-gradient-to-br from-yellow-400 to-amber-600 shadow-lg shadow-amber-500/30 text-white" :
                                                                        index === 1 ? "bg-gradient-to-br from-slate-300 to-slate-400 shadow-md shadow-slate-400/30 text-white" :
                                                                            index === 2 ? "bg-gradient-to-br from-orange-400 to-rose-500 shadow-md shadow-orange-500/30 text-white" :
                                                                                "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                                                                )}>
                                                                    {leader.user?.avatar ? (
                                                                        <img src={leader.user.avatar} className="w-full h-full object-cover" alt="" />
                                                                    ) : (
                                                                        <User className="w-3.5 h-3.5" />
                                                                    )}
                                                                </div>
                                                                <div className={cn(
                                                                    "absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold border border-white dark:border-slate-900 z-20",
                                                                    index === 0 ? "bg-yellow-400 text-yellow-900" :
                                                                        index === 1 ? "bg-slate-300 text-slate-800" :
                                                                            index === 2 ? "bg-orange-400 text-orange-900" :
                                                                                "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                                                                )}>
                                                                    {index + 1}
                                                                </div>
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                                                    {leader.user?.name || 'Unknown'}
                                                                </p>
                                                                {leader.user?.id === sessionInfo?.student.id && (
                                                                    <p className="text-[9px] font-bold uppercase tracking-wider text-primary">This Student</p>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="text-right shrink-0">
                                                            <p className="text-sm font-bold text-slate-900 dark:text-white">{Math.round(leader.score_percent || 0)}%</p>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{leader.total_score} pts</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* User Rank Indicator */}
                                    {userRank !== null && userRank > 0 && !isLeaderboardLoading && (
                                        <div className="bg-primary text-white p-4 text-center border-t border-primary/20">
                                            <p className="text-xs font-bold flex items-center justify-center gap-2">
                                                <Medal className="w-4 h-4" />
                                                {userRank <= 5
                                                    ? `Awesome! Ranked #${userRank} overall.`
                                                    : `Currently ranked #${userRank} out of all participants.`}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                        </aside>
                    </div>

                    {/* Floating Scroll to Top Button */}
                    {showScrollTop && (
                        <button
                            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                            className="fixed bottom-6 right-6 sm:bottom-8 sm:right-8 z-50 p-3 sm:p-4 bg-primary text-white rounded-full shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 hover:scale-110 transition-all border border-white/20"
                        >
                            <ChevronUp className="w-5 h-5 sm:w-6 sm:h-6" />
                        </button>
                    )}
                </main>
            </div>

            <ReadingMaterialPreviewModal
                isOpen={isPreviewModalOpen}
                onClose={() => setIsPreviewModalOpen(false)}
                material={selectedPreviewMaterial}
            />
        </div>
    );
};

export default StudentResultDetailPage;
