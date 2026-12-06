import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { studentApi } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import {
    Search,
    Clock,
    Medal,
    ChevronLeft,
    ChevronRight,
    X,
    CheckCircle2,
    Timer,
    BookOpen,
    History,
    LayoutGrid,
    Eye,
    Lock
} from 'lucide-react';

const MySwal = withReactContent(Swal);

interface ExamResult {
    id: string;
    exam_id: string;
    exam_session_id: string;
    exam: {
        id: string;
        title: string;
        type: string;
        type_label: string;
        duration: number;
        is_show_result: boolean;
        subject?: {
            id: string;
            name: string;
        };
    };
    total_score: number;
    score_percent: number;
    final_score: string;
    is_passed: boolean;
    result_type_label: string;
    finished_at: string;
    created_at: string;
}

export default function StudentExamHistoryPage() {
    const [results, setResults] = useState<ExamResult[]>([]);
    const [selectedResult, setSelectedResult] = useState<ExamResult | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [pagination, setPagination] = useState({
        currentPage: 1,
        lastPage: 1,
        total: 0,
        from: 0,
        to: 0,
    });
    const requestId = useRef(0);

    const fetchResults = useCallback(async (page: number, search: string) => {
        const currentRequestId = ++requestId.current;
        setIsLoading(true);
        try {
            const response = await studentApi.getExamResults({ page, search });
            if (currentRequestId !== requestId.current) return;

            if (response.success) {
                const result = response.data;
                const data = Array.isArray(result) ? result : (result?.data || []);
                setResults(data);

                if (!Array.isArray(result)) {
                    const meta = result?.meta;
                    setPagination({
                        currentPage: meta?.current_page || result?.current_page || page,
                        lastPage: meta?.last_page || result?.last_page || 1,
                        total: meta?.total || result?.total || 0,
                        from: meta?.from || result?.from || 0,
                        to: meta?.to || result?.to || 0,
                    });
                }
            }
        } catch (error) {
            if (currentRequestId !== requestId.current) return;
            console.error('Failed to fetch results:', error);
            MySwal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to load exam history. Please try again later.',
            });
        } finally {
            if (currentRequestId === requestId.current) {
                setIsLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchResults(pagination.currentPage, searchQuery);
        }, searchQuery ? 300 : 0);

        return () => clearTimeout(timeoutId);
    }, [fetchResults, pagination.currentPage, searchQuery]);

    const formatDate = (dateString?: string) => {
        if (!dateString) return { date: '-', month: '-', full: '-', time: '-' };
        const date = new Date(dateString);
        return {
            date: date.getDate().toString(),
            month: date.toLocaleString('default', { month: 'short' }).toUpperCase(),
            full: date.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }),
            time: date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        };
    };

    const groupResults = () => {
        const groups: { [key: string]: ExamResult[] } = {};

        results.forEach(result => {
            const date = new Date(result.finished_at || result.created_at);
            const key = date.toLocaleString('default', { month: 'long', year: 'numeric' });
            if (!groups[key]) groups[key] = [];
            groups[key].push(result);
        });

        return groups;
    };

    const groupedResults = groupResults();

    return (
        <div className="flex-1 flex flex-col lg:flex-row overflow-auto p-4 md:p-6 gap-6 md:gap-8 min-h-0 bg-background-light dark:bg-background-dark/50 relative">
            {/* Left side: Results List */}
            <div className="flex-1 flex flex-col min-w-0">
                <div className="flex items-center justify-between mb-6 px-2">
                    <div>
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Exam History</h3>
                        <p className="text-sm text-slate-500 font-medium">You have completed {pagination.total} exams</p>
                    </div>
                    <label className="relative w-full max-w-sm">
                        <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(event) => {
                                setSearchQuery(event.target.value);
                                setPagination((current) => ({ ...current, currentPage: 1 }));
                            }}
                            placeholder="Search exam or subject..."
                            aria-label="Search exam history by exam or subject"
                            className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/50"
                        />
                    </label>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-4 relative timeline-line">
                    <div className="absolute left-[27px] top-0 bottom-0 w-[2px] bg-slate-200 dark:bg-slate-800 z-0"></div>

                    {isLoading ? (
                        <div className="space-y-8 ml-16">
                            {[1, 2, 3].map(i => (
                                <Skeleton key={i} className="h-24 w-full rounded-2xl" />
                            ))}
                        </div>
                    ) : results.length > 0 ? (
                        Object.keys(groupedResults).map((group) => (
                            <div key={group} className="relative mb-8">
                                <div className="sticky top-0 z-10 py-3 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="size-[10px] rounded-full z-10 ml-[23px] bg-slate-300 dark:bg-slate-600"></div>
                                        <span className="text-xs font-bold uppercase tracking-widest bg-white dark:bg-slate-800 px-4 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 shadow-sm text-slate-500">
                                            {group}
                                        </span>
                                    </div>
                                </div>
                                <div className="ml-16 space-y-4">
                                    {groupedResults[group].map((result) => {
                                        const { date, month, time } = formatDate(result.finished_at || result.created_at);
                                        const isSelected = selectedResult?.id === result.id;

                                        return (
                                            <motion.div
                                                key={result.id}
                                                whileHover={{ scale: 1.01 }}
                                                onClick={() => setSelectedResult(result)}
                                                className="relative group cursor-pointer"
                                            >
                                                {isSelected && (
                                                    <div className="absolute inset-0 bg-primary/5 rounded-2xl -m-0.5 border-2 border-primary/40 ring-4 ring-primary/5"></div>
                                                )}
                                                <div className="relative bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-100 dark:border-slate-800 flex items-center gap-6 transition-transform">
                                                    <div className={`size-14 shrink-0 rounded-2xl flex flex-col items-center justify-center shadow-lg ${result.is_passed ? 'bg-emerald-500 text-white shadow-emerald-500/20' : 'bg-rose-500 text-white shadow-rose-500/20'}`}>
                                                        <span className="text-[10px] font-black uppercase">{month}</span>
                                                        <span className="text-xl font-black">{date}</span>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2 mb-1">
                                                            {result.exam?.is_show_result ? (
                                                                <span className={`px-2 py-0.5 ${result.is_passed ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600' : 'bg-rose-100 dark:bg-rose-500/20 text-rose-600'} text-[10px] font-bold rounded-full uppercase`}>
                                                                    {result.is_passed ? 'Passed' : 'Failed'} • {Math.round(result.score_percent)}%
                                                                </span>
                                                            ) : (
                                                                <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] font-bold rounded-full uppercase italic">
                                                                    Status Hidden
                                                                </span>
                                                            )}
                                                            <span className="text-[10px] font-bold text-slate-400 uppercase truncate">{result.exam?.subject?.name || 'General'}</span>
                                                        </div>
                                                        <h4 className="font-bold text-slate-900 dark:text-white truncate">{result.exam?.title}</h4>
                                                        <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                                                            <span className="flex items-center gap-1"><Clock className="size-3" /> {time}</span>
                                                            {result.exam?.is_show_result ? (
                                                                <span className="flex items-center gap-1"><Medal className="size-3" /> Score: {result.final_score}</span>
                                                            ) : (
                                                                <span className="flex items-center gap-1"><Medal className="size-3" /> Score: <span className="italic text-slate-400">Hidden</span></span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <ChevronRight className={cn("size-5", isSelected ? 'text-primary' : 'text-slate-300')} />
                                                </div>
                                            </motion.div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="ml-16 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                            {searchQuery ? 'No exam history matches your search.' : 'No exam history available.'}
                        </div>
                    )}
                </div>
                {!isLoading && pagination.lastPage > 1 && (
                    <div className="flex items-center justify-between gap-3 px-2 pt-4">
                        <p className="text-xs text-slate-500">
                            Showing {pagination.from}-{pagination.to} of {pagination.total}
                        </p>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setPagination((current) => ({ ...current, currentPage: current.currentPage - 1 }))}
                                disabled={pagination.currentPage <= 1}
                                aria-label="Go to previous page"
                                className="p-2 rounded-lg text-slate-500 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-40 disabled:pointer-events-none"
                            >
                                <ChevronLeft className="size-4" />
                            </button>
                            {Array.from({ length: pagination.lastPage }, (_, index) => index + 1)
                                .filter((page) => page === 1 || page === pagination.lastPage || Math.abs(page - pagination.currentPage) <= 1)
                                .map((page, index, pages) => (
                                    <span key={page} className="flex items-center gap-1">
                                        {index > 0 && pages[index - 1] !== page - 1 && (
                                            <span className="px-1 text-slate-400">...</span>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setPagination((current) => ({ ...current, currentPage: page }))}
                                            aria-label={`Go to page ${page}`}
                                            aria-current={pagination.currentPage === page ? 'page' : undefined}
                                            className={cn(
                                                "min-w-8 px-2 py-1.5 rounded-lg text-xs font-bold transition-colors",
                                                pagination.currentPage === page
                                                    ? "bg-primary text-white"
                                                    : "text-slate-500 hover:bg-white dark:hover:bg-slate-900"
                                            )}
                                        >
                                            {page}
                                        </button>
                                    </span>
                                ))}
                            <button
                                type="button"
                                onClick={() => setPagination((current) => ({ ...current, currentPage: current.currentPage + 1 }))}
                                disabled={pagination.currentPage >= pagination.lastPage}
                                aria-label="Go to next page"
                                className="p-2 rounded-lg text-slate-500 hover:bg-white dark:hover:bg-slate-900 disabled:opacity-40 disabled:pointer-events-none"
                            >
                                <ChevronRight className="size-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Right side: Result Detail */}
            <motion.div
                initial={false}
                animate={{
                    width: window.innerWidth >= 1024 ? (selectedResult || isLoading ? 450 : 0) : '100%',
                    opacity: selectedResult || isLoading ? 1 : 0,
                    x: window.innerWidth >= 1024 ? 0 : (selectedResult || isLoading ? 0 : '100%'),
                }}
                transition={{ type: "spring", damping: 25, stiffness: 120 }}
                className={cn(
                    "flex flex-col overflow-hidden",
                    "absolute inset-0 z-[60] lg:relative lg:inset-auto lg:z-auto lg:h-full",
                    "bg-background-light/50 dark:bg-background-dark/50 backdrop-blur-sm lg:backdrop-blur-none",
                    !(selectedResult || isLoading) && "pointer-events-none lg:pointer-events-auto"
                )}
            >
                <div className="w-full lg:w-[450px] flex flex-col lg:h-full max-h-[calc(100dvh-2rem)] lg:max-h-none ml-auto">
                    <div className="px-2 mb-4 flex justify-between items-center">
                        <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Result Detail</h3>
                        <button
                            onClick={() => setSelectedResult(null)}
                            className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg text-slate-400 transition-colors"
                        >
                            <X className="size-4" />
                        </button>
                    </div>

                    <AnimatePresence mode="wait">
                        {isLoading ? (
                            <motion.div
                                key="skeleton-right"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="flex-1 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-8 space-y-6 min-h-0"
                            >
                                <div className="space-y-4">
                                    <Skeleton className="size-14 rounded-2xl" />
                                    <Skeleton className="h-8 w-3/4" />
                                    <Skeleton className="h-4 w-1/2" />
                                </div>
                                <Skeleton className="h-32 w-full rounded-2xl" />
                                <div className="space-y-4">
                                    <Skeleton className="h-4 w-1/4" />
                                    <Skeleton className="h-20 w-full rounded-2xl" />
                                </div>
                            </motion.div>
                        ) : selectedResult ? (
                            <motion.div
                                key={selectedResult.id}
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="flex-1 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col"
                            >
                                <div className="overflow-y-auto custom-scrollbar flex flex-col min-h-0">
                                    <div className="p-8 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20">
                                        <div className="flex items-start justify-between mb-6">
                                            <div className={`size-14 rounded-2xl flex items-center justify-center text-white shadow-lg ${selectedResult.is_passed ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-rose-500 shadow-rose-500/30'}`}>
                                                <CheckCircle2 className="size-6" />
                                            </div>
                                            {selectedResult.exam?.is_show_result ? (
                                                <span className={`px-3 py-1 text-[10px] font-bold rounded-full ${selectedResult.is_passed ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600' : 'bg-rose-100 dark:bg-rose-500/20 text-rose-600'}`}>
                                                    {selectedResult.is_passed ? 'PASSED' : 'FAILED'}
                                                </span>
                                            ) : (
                                                <span className="px-3 py-1 text-[10px] font-bold rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 italic">
                                                    Status Hidden
                                                </span>
                                            )}
                                        </div>
                                        <h4 className="text-2xl font-bold text-slate-900 dark:text-white leading-tight mb-2">{selectedResult.exam?.title}</h4>
                                        <div className="flex items-center gap-3 text-xs text-slate-500 font-bold uppercase tracking-wide">
                                            <span className="flex items-center gap-1"><Clock className="size-3.5" /> {formatDate(selectedResult.finished_at).full}</span>
                                            <span className="flex items-center gap-1"><Timer className="size-3.5" /> {selectedResult.exam?.duration}m</span>
                                        </div>

                                        <div className="mt-8 grid grid-cols-2 gap-4">
                                            <div className="p-4 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Final Score</p>
                                                {selectedResult.exam?.is_show_result ? (
                                                    <p className="text-2xl font-black text-slate-900 dark:text-white">{selectedResult.final_score}</p>
                                                ) : (
                                                    <p className="text-2xl font-black text-slate-400 italic">Hidden</p>
                                                )}
                                            </div>
                                            <div className="p-4 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Accuracy</p>
                                                {selectedResult.exam?.is_show_result ? (
                                                    <p className="text-2xl font-black text-slate-900 dark:text-white">{Math.round(selectedResult.score_percent)}%</p>
                                                ) : (
                                                    <p className="text-2xl font-black text-slate-400 italic">Hidden</p>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="p-8 space-y-8">
                                        <div className="group">
                                            <div className="flex items-center gap-2 mb-4">
                                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Analysis</span>
                                                <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800"></div>
                                            </div>
                                            <div className="grid grid-cols-1 gap-3">
                                                <div className="flex items-start gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                                    <div className="size-9 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center shrink-0">
                                                        <BookOpen className="size-5 text-blue-500" />
                                                    </div>
                                                    <div>
                                                        <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Subject</p>
                                                        <p className="text-[11px] text-slate-500">{selectedResult.exam?.subject?.name || 'General'}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-start gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                                    <div className="size-9 rounded-lg bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center shrink-0">
                                                        <History className="size-5 text-amber-500" />
                                                    </div>
                                                    <div>
                                                        <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Completed At</p>
                                                        <p className="text-[11px] text-slate-500">{formatDate(selectedResult.finished_at).time} - {formatDate(selectedResult.finished_at).full}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-start gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                                    <div className="size-9 rounded-lg bg-purple-50 dark:bg-purple-900/20 flex items-center justify-center shrink-0">
                                                        <LayoutGrid className="size-5 text-purple-500" />
                                                    </div>
                                                    <div>
                                                        <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Exam Type</p>
                                                        <p className="text-[11px] text-slate-500">{selectedResult.exam?.type_label}</p>
                                                    </div>
                                                </div>
                                                {!selectedResult.exam?.is_show_result && (
                                                    <div className="flex items-start gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                                        <div className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                                            <Lock className="size-5 text-slate-400" />
                                                        </div>
                                                        <div>
                                                            <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Score Information</p>
                                                            <p className="text-[11px] text-slate-500 italic">The teacher has not released the score for this exam.</p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {selectedResult.exam?.is_show_result ? (
                                        <div className="mt-auto p-8 pt-4">
                                            <Link
                                                to={`/exams/history/${selectedResult.exam_id}/${selectedResult.exam_session_id}`}
                                                className="w-full py-4 bg-primary text-white rounded-2xl font-bold text-base shadow-xl shadow-primary/25 hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
                                            >
                                                <Eye className="size-5" />
                                                <span>View Detailed Submissions</span>
                                            </Link>
                                        </div>
                                    ) : (
                                        <div className="mt-auto p-8 pt-4">
                                            <div className="w-full py-4 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-2xl font-medium text-base flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700">
                                                <Lock className="size-5" />
                                                <span>The teacher has not released the detail result yet</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                                <span className="material-symbols-outlined text-6xl mb-4 opacity-20">history_edu</span>
                                <p className="text-sm font-medium">Select an exam to view detailed results</p>
                            </div>
                        )}
                    </AnimatePresence>
                </div>
            </motion.div>
        </div>
    );
}
