type LooseValue = ReturnType<typeof JSON.parse>;

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { studentApi, Exam, SaveAnswerPayload, TypingMetrics } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { useAuth } from '@/contexts/AuthContext';
import { echo } from '@/lib/echo';
import MathRenderer from '@/components/ui/MathRenderer';
import {
    CloudOff,
    RefreshCw,
    Timer,
    Maximize,
    IndentIncrease,
    IndentDecrease,
    Flag,
    ArrowLeft,
    ArrowRight,
    HelpCircle,
    Rocket,
    X,
    WifiOff,
    Puzzle,
    BookOpen,
    ChevronUp,
    ChevronDown,
    Download
} from 'lucide-react';

import StudentMultipleChoiceInput from '@/components/questions/student-inputs/StudentMultipleChoiceInput';
import StudentMultipleSelectionInput from '@/components/questions/student-inputs/StudentMultipleSelectionInput';
import StudentTrueFalseInput from '@/components/questions/student-inputs/StudentTrueFalseInput';
import StudentEssayInput from '@/components/questions/student-inputs/StudentEssayInput';
import StudentShortAnswerInput from '@/components/questions/student-inputs/StudentShortAnswerInput';
import StudentMatchingInput from '@/components/questions/student-inputs/StudentMatchingInput';
import StudentSequenceInput from '@/components/questions/student-inputs/StudentSequenceInput';
import StudentLanguageResponseInput from '@/components/questions/student-inputs/StudentLanguageResponseInput';
import StudentMathInput from '@/components/questions/student-inputs/StudentMathInput';
import StudentCategorizationInput from '@/components/questions/student-inputs/StudentCategorizationInput';
import StudentArrangeWordsInput from '@/components/questions/student-inputs/StudentArrangeWordsInput';
import { getMatchingSide } from '@/lib/matching';

const MySwal = withReactContent(Swal);

const sanitizeFileNamePart = (value: string) => value
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60) || 'unknown';

export default function ExamTaker() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();

    // Data State
    const [exam, setExam] = useState<Exam | null>(null);
    const [questions, setQuestions] = useState<LooseValue[]>([]);
    const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // UI State
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth >= 1024);
    const [fontSize, setFontSize] = useState(() => {
        const saved = localStorage.getItem('exam_font_size');
        return saved ? parseInt(saved) : 16;
    });
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [gracePeriodSeconds, setGracePeriodSeconds] = useState<number | null>(null);
    const [isWaitingOfflineSubmit, setIsWaitingOfflineSubmit] = useState(false);
    const [isMaterialExpanded, setIsMaterialExpanded] = useState(true);

    // Anti-cheat State
    const [tabSwitches, setTabSwitches] = useState(0);
    const [analyticsResetVersion, setAnalyticsResetVersion] = useState(0);
    const [analyticsResetQuestionId, setAnalyticsResetQuestionId] = useState<string | null>(null);

    // Offline State Sync Queue
    const [pendingAnswers, setPendingAnswers] = useState<Record<string, LooseValue>>(() => {
        const saved = localStorage.getItem(`exam_${id}_pending_answers`);
        return saved ? JSON.parse(saved) : {};
    });
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [isSyncing, setIsSyncing] = useState(false);

    // Debounce refs for answer API calls
    const answerDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);
    const pendingAnswerQueueRef = useRef<Map<string, LooseValue>>(new Map());
    const submitClickInProgressRef = useRef(false);

    // Track online/offline status
    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    // Sync pending answers into localStorage
    useEffect(() => {
        if (id) {
            localStorage.setItem(`exam_${id}_pending_answers`, JSON.stringify(pendingAnswers));
        }
    }, [pendingAnswers, id]);

    // Background sync manager
    useEffect(() => {
        let syncTimer: LooseValue;

        const syncPendingAnswers = async () => {
            if (!isOnline || isSyncing || !id) return;
            const pendingIds = Object.keys(pendingAnswers);
            if (pendingIds.length === 0) return;

            setIsSyncing(true);
            let syncedCount = 0;
            const answersToKeep = { ...pendingAnswers };

            try {
                // Determine order or logic. We can do Promise.all but to avoid overloading concurrent
                // requests, we'll do sequential processing for failed answers.
                for (const qId of pendingIds) {
                    const payload = answersToKeep[qId];
                    try {
                        const response = await studentApi.answerQuestion(id, payload);
                        if (response.success) {
                            delete answersToKeep[qId];
                            syncedCount++;
                            setAnalyticsResetQuestionId(qId);
                            setAnalyticsResetVersion((version) => version + 1);
                        }
                    } catch (err) {
                        // Keep in pending loop
                        console.warn(`Retry failed for answer ${qId}`, err);
                    }
                }

                if (syncedCount > 0) {
                    setPendingAnswers(answersToKeep);
                }
            } finally {
                setIsSyncing(false);
            }
        };

        // Try syncing upon coming online
        if (isOnline) {
            syncPendingAnswers();
            // Also retry periodically just in case the connection is flaky
            syncTimer = setInterval(syncPendingAnswers, 30000);

            // Auto submit if we were waiting
            if (isWaitingOfflineSubmit) {
                // Let the sync finish first
                setTimeout(() => {
                    const pendingIds = Object.keys(pendingAnswers);
                    if (pendingIds.length === 0) {
                        setIsWaitingOfflineSubmit(false);
                        handleSubmitExam();
                    }
                }, 3000);
            }
        }

        return () => clearInterval(syncTimer);
    }, [isOnline, pendingAnswers, id, isSyncing]);


    useEffect(() => {
        if (id) {
            fetchExamData();
        }
    }, [id]);

    useEffect(() => {
        localStorage.setItem('exam_font_size', fontSize.toString());
    }, [fontSize]);

    // Timer logic
    useEffect(() => {
        if (!exam || exam.timer_type !== 'strict' || (remainingSeconds === null)) return;

        // If time is already up upon load
        if (remainingSeconds <= 0 && gracePeriodSeconds === null) {
            if (!isInitialLoad) {
                // Defer slightly to allow react to finish mounting UI
                setTimeout(() => handleAutoFinish(), 500);
            } else {
                setGracePeriodSeconds(5); // Give 5s grace period if reloading right at the end to trigger UI warning
            }
            return;
        }

        // Normal countdown logic
        if (remainingSeconds > 0) {
            const timer = setInterval(() => {
                setRemainingSeconds(prev => {
                    if (prev === null) return null;
                    if (prev <= 1) {
                        clearInterval(timer);
                        // Start grace period instead of auto-finishing immediately
                        setGracePeriodSeconds(60);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
            return () => clearInterval(timer);
        }

        // Grace period countdown logic
        if (remainingSeconds <= 0 && gracePeriodSeconds !== null && gracePeriodSeconds > 0) {
            const graceTimer = setInterval(() => {
                setGracePeriodSeconds(prev => {
                    if (prev === null) return null;
                    if (prev <= 1) {
                        clearInterval(graceTimer);
                        handleAutoFinish();
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
            return () => clearInterval(graceTimer);
        }
    }, [exam?.id, exam?.timer_type, remainingSeconds === 0, gracePeriodSeconds === null]);

    // Real-time synchronization & extra time via Echo
    useEffect(() => {
        if (!id || !user || !exam || exam.timer_type !== 'strict' || !echo) return;

        const channel = echo.channel(`exam.${id}.user.${user.id}`);

        channel.listen('.TimerSynchronized', (event: { remainingSeconds: number }) => {
            console.log('Timer sync received:', event.remainingSeconds);
            setGracePeriodSeconds(null);
            setRemainingSeconds(event.remainingSeconds);
            localStorage.setItem(`exam_${id}_end_time`, (Date.now() + event.remainingSeconds * 1000).toString());
        });

        channel.listen('.ExamForceFinished', () => {
            console.log('Force finish received');
            MySwal.fire({
                icon: 'warning',
                title: 'Exam Terminated',
                text: 'Your exam session has been closed by the administrator.',
                confirmButtonText: 'OK',
                allowOutsideClick: false,
            }).then(() => navigate('/exams'));
        });

        return () => {
            channel.stopListening('.TimerSynchronized');
            channel.stopListening('.ExamForceFinished');
        };
    }, [id, user?.id, exam?.id, exam?.timer_type]);

    // Polling as fallback (optional, reduced frequency)
    useEffect(() => {
        if (!id || !exam || exam.timer_type !== 'strict') return;

        // Increased interval as it's now a fallback
        const pollInterval = 60000; // 1 minute fallback

        const syncTimer = setInterval(async () => {
            // ... existing polling logic if needed as fallback ...
            // For now, let's keep it but at a much lower frequency
            try {
                const response = await studentApi.takeExam(id);
                if (response.success && response.data.remaining_seconds !== undefined) {
                    const newSeconds = parseInt(response.data.remaining_seconds);
                    if (newSeconds > 0) setGracePeriodSeconds(null);
                    setRemainingSeconds(prev => (prev === null || Math.abs(prev - newSeconds) > 10) ? newSeconds : prev);
                    localStorage.setItem(`exam_${id}_end_time`, (Date.now() + newSeconds * 1000).toString());
                }
            } catch { /* Ignore transient polling failures. */ }
        }, pollInterval);

        return () => clearInterval(syncTimer);
    }, [id, exam?.id, exam?.timer_type]);

    const fetchExamData = async () => {
        if (!id) return;
        setIsLoading(true);
        try {
            const response = await studentApi.takeExam(id);
            if (response.success) {
                // Cache successful fetch to fallback
                localStorage.setItem(`exam_${id}_cache_data`, JSON.stringify(response.data));

                processExamData(response.data, false);
            } else {
                handleFetchFallback(response.message || 'Failed to load exam data.');
            }
        } catch (error: LooseValue) {
            console.error('Failed to fetch exam data:', error);
            handleFetchFallback(error.response?.data?.message || 'An error occurred while loading exam data.');
        } finally {
            setIsLoading(false);
            setIsInitialLoad(false);
        }
    };

    const handleFetchFallback = (errorMsg: string) => {
        if (!id) return;
        // Attempt to load from offline cache
        const cachedDataStr = localStorage.getItem(`exam_${id}_cache_data`);
        if (cachedDataStr) {
            try {
                const cachedData = JSON.parse(cachedDataStr);

                // Recalculate remaining time for offline reload
                const savedEndTimeStr = localStorage.getItem(`exam_${id}_end_time`);
                if (savedEndTimeStr) {
                    const savedEndTime = parseInt(savedEndTimeStr);
                    const now = Date.now();
                    const actualRemaining = Math.max(0, Math.floor((savedEndTime - now) / 1000));
                    cachedData.remaining_seconds = actualRemaining;
                }

                console.log("Loaded exam from local cache.", cachedData);
                MySwal.fire({
                    icon: 'info',
                    title: 'Offline Mode (Reloaded)',
                    text: 'Anda merefresh halaman saat offline. Waktu ujian tetap berjalan. Jawaban Anda disimpan lokal dan akan disubmit saat online kembali.',
                    timer: 5000,
                    showConfirmButton: false
                });
                processExamData(cachedData, true);
            } catch {
                showErrorAndRedirect(errorMsg);
            }
        } else {
            showErrorAndRedirect(errorMsg);
        }
    };

    const showErrorAndRedirect = (errorMsg: string) => {
        MySwal.fire({
            icon: 'error',
            title: 'Error',
            text: errorMsg,
        }).then(() => navigate('/exams'));
    };

    const processExamData = (data: LooseValue, isOfflineLoad = false) => {
        setExam(data.exam);

        // Handle both plain array and { data: [] } structure
        const rawQuestions = Array.isArray(data.questions)
            ? data.questions
            : (data.questions?.data || []);

        // Retrieve LooseValue pending offline answers for this exam
        const savedPendingStr = localStorage.getItem(`exam_${id}_pending_answers`);
        const localPendingAnswers = savedPendingStr ? JSON.parse(savedPendingStr) : {};

        // Merge offline answers if they exist
        const questionsData = rawQuestions.map((q: LooseValue) => {
            const eq = q.exam_question;
            const qt = eq?.question_type || eq?.type;

            if (eq && eq.options && !Array.isArray(eq.options)) {
                eq.options = Object.values(eq.options);
            }

            if (eq) {
                if (!eq.media && q.media) {
                    try { eq.media = q.media; } catch { /* ignore */ }
                }

                if (!eq.media && eq.media_path) {
                    try {
                        eq.media = {
                            content: [{ url: eq.media_path, mime_type: '' }]
                        } as LooseValue;
                    } catch { /* ignore */ }
                }
            }

            // Reapply locally pending answer so UI matches state
            let student_answer = q.student_answer;
            let is_flagged = q.is_flagged;

            if (localPendingAnswers[q.id]) {
                const pending = localPendingAnswers[q.id];
                if (pending.answer !== undefined) {
                    student_answer = pending.answer;
                }
                if (pending.is_flagged !== undefined) {
                    is_flagged = pending.is_flagged;
                }
            } else if (student_answer === null || student_answer === undefined) {
                student_answer = (qt === 'multiple_selection' || qt === 'sequence' ? [] :
                    (qt === 'matching' || qt === 'categorization' ? {} : null));
            }

            return {
                ...q,
                student_answer,
                is_flagged
            };
        });

        setQuestions(questionsData);
        if (data.remaining_seconds !== undefined) {
            const parsedSeconds = parseInt(data.remaining_seconds);
            setRemainingSeconds(parsedSeconds);
            if (!isOfflineLoad) {
                localStorage.setItem(`exam_${id}_end_time`, (Date.now() + parsedSeconds * 1000).toString());
            }
        }
        setExam(data.exam);
    };

    // Automatic Fullscreen on mount
    useEffect(() => {
        const enterFullscreen = async () => {
            try {
                if (!document.fullscreenElement) {
                    await document.documentElement.requestFullscreen();
                }
            } catch (err) {
                console.warn("Fullscreen request failed. Most browsers require a user gesture.", err);
            }
        };

        if (!isLoading) {
            enterFullscreen();
        }
    }, [isLoading]);

    const violationDetectedRef = useRef(false);

    const handleExamViolation = useCallback(async (reason: string) => {
        if (!id || !exam || exam.is_open_other_apps_allowed !== false || violationDetectedRef.current) {
            return;
        }

        violationDetectedRef.current = true;

        const result = await MySwal.fire({
            icon: 'warning',
            title: 'Ujian Terpaksa Diulang Dari Awal',
            html: `
                <div class="text-left space-y-2 text-sm">
                    <p>Anda terdeteksi membuka aplikasi lain atau jendela lain saat ujian sedang berlangsung.</p>
                    <p class="font-semibold text-slate-800 dark:text-slate-100">Semua jawaban ujian akan dihapus dan sesi ujian saat ini akan direset.</p>
                    <p>Ujian harus dimulai dari awal kembali.</p>
                </div>
            `,
            showCancelButton: false,
            confirmButtonText: 'Kembali ke halaman awal ujian',
            allowOutsideClick: false,
            allowEscapeKey: false,
            focusConfirm: true,
        });

        if (!result.isConfirmed) {
            return;
        }

        try {
            await studentApi.reportExamViolation(id, {
                reason,
                source: 'external_app_or_tab_switch',
            });

            if (answerDebounceTimerRef.current) {
                clearTimeout(answerDebounceTimerRef.current);
                answerDebounceTimerRef.current = null;
            }
            pendingAnswerQueueRef.current.clear();
            localStorage.removeItem(`exam_${id}_cache_data`);
            localStorage.removeItem(`exam_${id}_pending_answers`);
            setAnalyticsResetQuestionId(currentQuestion?.id ?? null);
            setAnalyticsResetVersion((version) => version + 1);
            setIsSyncing(false);
            setPendingAnswers({});
            setQuestions([]);

            await MySwal.fire({
                icon: 'error',
                title: 'Ujian Diulang Dari Awal',
                text: 'Anda terdeteksi membuka aplikasi lain atau halaman lain. Ujian terpaksa diulang dari awal karena pelanggaran aturan ujian.',
                timer: 2500,
                showConfirmButton: false,
            });

            navigate('/exams', { replace: true });
        } catch (error) {
            console.error('Failed to reset exam after violation:', error);
            navigate('/exams', { replace: true });
        }
    }, [id, exam, navigate]);

    // Anti-cheat logic: Window Blur / tab switch / external app attempt
    useEffect(() => {
        if (!exam || exam.is_open_other_apps_allowed !== false) {
            return;
        }

        const handleBlur = () => {
            setTabSwitches(prev => prev + 1);
            console.warn('Tab switch or app switch detected!');
            void handleExamViolation('window_blur');
        };

        const handleVisibilityChange = () => {
            if (document.hidden) {
                console.warn('Document hidden, external app or tab switch detected.');
                void handleExamViolation('visibility_hidden');
            }
        };

        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
            void handleExamViolation('before_unload');
        };

        window.addEventListener('blur', handleBlur);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            window.removeEventListener('blur', handleBlur);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [exam, handleExamViolation]);

    // Anti-cheat logic: Paste Detection (global listener removed - now handled per-question input)

    const handlePasteDetected = useCallback(async () => {
        if (!id || !questions[currentQuestionIndex]) return;
        const currentQ = questions[currentQuestionIndex];

        // Show alert only if paste is not allowed
        if (!exam?.is_paste_allowed) {
            MySwal.fire({
                icon: 'warning',
                title: 'Salin-Tempel Tidak Diizinkan',
                text: 'Tindakan salin-tempel (copy-paste) dilarang pada ujian ini. Aktivitas ini telah dicatat.',
                toast: true,
                position: 'top-end',
                timer: 4000,
                timerProgressBar: true,
                showConfirmButton: false,
            });
        }

        // Always log the paste action to the backend
        try {
            const existingMetadata = currentQ.paste_metadata || {};
            const newPasteCount = (existingMetadata.paste_count || 0) + 1;
            const pastePayload = {
                question_id: currentQ.id,
                answer: currentQ.student_answer,
                is_flagged: currentQ.is_flagged,
                metadata: {
                    tab_switches: tabSwitches,
                    is_pasted: true,
                    paste_count: newPasteCount,
                    last_pasted_at: new Date().toISOString(),
                }
            };
            // Update local tracking
            const updatedQ = { ...currentQ, paste_metadata: { paste_count: newPasteCount, is_pasted: true } };
            setQuestions(prev => prev.map((q, idx) => idx === currentQuestionIndex ? updatedQ : q));

            await studentApi.answerQuestion(id, pastePayload);
        } catch (e) {
            console.error('Failed to log paste event:', e);
        }
    }, [id, questions, currentQuestionIndex, exam, tabSwitches]);

    const handleAnswerChange = useCallback((answer: LooseValue, typingMetrics?: TypingMetrics) => {
        if (!id || !questions[currentQuestionIndex]) return;

        const currentQ = questions[currentQuestionIndex];
        const hasPasteHistory = Boolean(
            currentQ.paste_metadata?.is_pasted ||
            (currentQ.paste_metadata?.paste_count ?? 0) > 0 ||
            currentQ.paste_metadata?.last_pasted_at
        );

        const normalizeText = (value: LooseValue) => {
            if (value === null || value === undefined) return '';
            if (typeof value === 'string') return value.replace(/<[^>]*>/g, '').trim();
            if (Array.isArray(value)) return value.join(' ').trim();
            return String(value).trim();
        };

        const hadEmptyAnswer = normalizeText(currentQ.student_answer).length === 0;
        const nowHasText = normalizeText(answer).length > 0;
        const shouldClearPasteMetadata = hasPasteHistory && hadEmptyAnswer && nowHasText;

        // Optimistic Update - immediate UI update
        const newQuestions = questions.map((q, idx) =>
            idx === currentQuestionIndex
                ? {
                    ...q,
                    student_answer: answer,
                    paste_metadata: shouldClearPasteMetadata
                        ? { paste_count: 0, is_pasted: false, last_pasted_at: null }
                        : q.paste_metadata,
                }
                : q
        );
        setQuestions(newQuestions);

        // Update local cache manually
        const cachedDataStr = localStorage.getItem(`exam_${id}_cache_data`);
        if (cachedDataStr) {
            try {
                const cachedData = JSON.parse(cachedDataStr);
                if (Array.isArray(cachedData.questions)) {
                    cachedData.questions = newQuestions;
                } else if (cachedData.questions?.data) {
                    cachedData.questions.data = newQuestions;
                }
                localStorage.setItem(`exam_${id}_cache_data`, JSON.stringify(cachedData));
            } catch { /* Ignore transient polling failures. */ }
        }

        const payload: SaveAnswerPayload = {
            question_id: currentQ.id,
            answer: answer,
            is_flagged: currentQ.is_flagged,
            metadata: {
                tab_switches: tabSwitches,
                ...(shouldClearPasteMetadata ? { clear_paste_metadata: true } : {}),
            },
            ...(typingMetrics ? { typing_metrics: typingMetrics } : {}),
        };

        // Reset tabSwitches after sending
        if (tabSwitches > 0) setTabSwitches(0);

        if (!isOnline) {
            // Save to queue immediately when offline
            setPendingAnswers((prev) => ({
                ...prev,
                [currentQ.id]: { ...payload, timestamp: Date.now() }
            }));
            return;
        }

        // Debounce: Clear previous timer and set new one
        if (answerDebounceTimerRef.current) {
            clearTimeout(answerDebounceTimerRef.current);
        }

        // Store in pending queue ref
        pendingAnswerQueueRef.current.set(currentQ.id, payload);

        // Set new debounce timer (2 seconds)
        answerDebounceTimerRef.current = setTimeout(async () => {
            // Process all pending answers in queue
            const pendingQueue = new Map(pendingAnswerQueueRef.current);
            pendingAnswerQueueRef.current.clear();

            for (const [qId, queuedPayload] of pendingQueue) {
                try {
                    await studentApi.answerQuestion(id!, queuedPayload);

                    // Remove from pending if successful
                    setPendingAnswers((prev) => {
                        if (prev[qId]) {
                            const cloned = { ...prev };
                            delete cloned[qId];
                            return cloned;
                        }
                        return prev;
                    });
                    setAnalyticsResetQuestionId(qId);
                    setAnalyticsResetVersion((version) => version + 1);
                } catch (error) {
                    console.error(`Debounced save failed for answer ${qId}:`, error);
                    // Keep in pending queue for retry
                    setPendingAnswers((prev) => ({
                        ...prev,
                        [qId]: { ...queuedPayload, timestamp: Date.now() }
                    }));
                }
            }
        }, 2000); // 2 second debounce
    }, [id, questions, currentQuestionIndex, isOnline]);

    // Cleanup debounce timer on unmount
    useEffect(() => {
        return () => {
            if (answerDebounceTimerRef.current) {
                clearTimeout(answerDebounceTimerRef.current);
            }
        };
    }, []);

    const handleAutoFinish = async () => {
        if (isInitialLoad || remainingSeconds === null || remainingSeconds > 5) return;
        setIsSubmitting(true);

        // Wait briefly for sync queue to flush if online
        if (isOnline && Object.keys(pendingAnswers).length > 0) {
            await new Promise(resolve => setTimeout(resolve, 2000));
        }

        try {
            const response = await studentApi.finishExam(id!);
            if (response.success) {
                setAnalyticsResetQuestionId(currentQuestion?.id ?? null);
                setAnalyticsResetVersion((version) => version + 1);
                // Remove caches
                localStorage.removeItem(`exam_${id}_cache_data`);
                localStorage.removeItem(`exam_${id}_pending_answers`);

                MySwal.fire({
                    icon: 'warning',
                    title: 'Time is Up!',
                    text: 'Your time for this exam has ended. Your answers have been submitted automatically.',
                    confirmButtonText: 'Great, Thanks!',
                    allowOutsideClick: false,
                }).then(() => navigate('/exams'));
            }
        } catch (error: LooseValue) {
            console.error('Auto finish failed:', error);
            if (!isOnline) {
                setIsWaitingOfflineSubmit(true);
                MySwal.fire({
                    icon: 'warning',
                    title: 'Koneksi Terputus!',
                    text: 'Waktu ujian telah habis, namun device Anda sedang offline. **JANGAN TUTUP ATAU KELUAR DARI HALAMAN INI!** Biarkan komputer tetap menyala dan segera cari koneksi internet. Sistem akan otomatis mensubmit jawaban ketika koneksi kembali normal.',
                    allowOutsideClick: false,
                    showConfirmButton: true,
                    confirmButtonText: 'Saya Mengerti'
                });
            } else {
                // Even if it fails, we should probably redirect because time is up
                navigate('/exams');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const downloadExamBackup = (showSuccessMessage: boolean) => {
        const downloadedAt = new Date();
        const pad = (value: number) => value.toString().padStart(2, '0');
        const examDate = `${downloadedAt.getFullYear()}-${pad(downloadedAt.getMonth() + 1)}-${pad(downloadedAt.getDate())}`;
        const downloadTime = `${pad(downloadedAt.getHours())}-${pad(downloadedAt.getMinutes())}-${pad(downloadedAt.getSeconds())}`;
        const uniqueCode = typeof window.crypto.randomUUID === 'function'
            ? window.crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()
            : Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, '0');
        const filename = [
            sanitizeFileNamePart(user?.name || 'student'),
            sanitizeFileNamePart(exam?.title || 'exam'),
            examDate,
            downloadTime,
            uniqueCode,
        ].join('-') + '.json';
        const exportData = {
            backupFormatVersion: 2,
            exportedAt: downloadedAt.toISOString(),
            examId: exam?.id,
            examSessionId: questions.find((q) => q.exam_session_id)?.exam_session_id ?? null,
            examTitle: exam?.title,
            subject: exam?.subject?.name,
            studentId: user?.id,
            studentName: user?.name,
            remainingSeconds: remainingSeconds,
            gracePeriodSeconds: gracePeriodSeconds,
            questions: questions.map((q, idx) => {
                const questionType = q.exam_question?.question_type || q.exam_question?.type;
                const questionContent = q.exam_question?.content || '';
                const isPending = !!pendingAnswers[q.id];
                
                return {
                    index: idx + 1,
                    questionNumber: q.question_number ?? idx + 1,
                    questionId: q.id,
                    examQuestionId: q.exam_question_id || q.exam_question?.id,
                    questionType: questionType,
                    questionContent: questionContent.length > 200
                        ? questionContent.substring(0, 200) + '...'
                        : questionContent,
                    studentAnswer: q.student_answer,
                    isFlagged: q.is_flagged,
                    syncStatus: isPending ? 'pending' : 'synced',
                    answeredAt: isPending ? pendingAnswers[q.id]?.timestamp : null
                };
            }),
            pendingCount: Object.keys(pendingAnswers).length,
            answeredCount: questions.filter(isQuestionAnswered).length,
            totalQuestions: questions.length,
            isOnline: isOnline,
            localStorageBackup: (() => {
                try {
                    return {
                        examCache: localStorage.getItem(`exam_${id}_cache_data`) ? true : false,
                        pendingAnswers: localStorage.getItem(`exam_${id}_pending_answers`) ? true : false,
                        endTime: localStorage.getItem(`exam_${id}_end_time`)
                    };
                } catch {
                    return null;
                }
            })()
        };

        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);

        if (showSuccessMessage) {
            MySwal.fire({
                icon: 'success',
                title: 'Download Berhasil!',
                html: `
                    <div class="text-left">
                        <p class="mb-3">File JSON sudah berhasil di-download.</p>
                        <p class="mb-3 break-all"><strong>Nama file:</strong> ${filename}</p>
                        <div class="bg-gray-100 dark:bg-gray-800 rounded-lg p-3 text-sm">
                            <p><strong>Total Soal:</strong> ${exportData.totalQuestions}</p>
                            <p><strong>Sudah Dijawab:</strong> ${exportData.answeredCount}</p>
                            <p><strong>Pending Sync:</strong> ${exportData.pendingCount}</p>
                        </div>
                        <p class="mt-3 text-xs text-gray-500">Simpan file ini sebagai cadangan. File ini bisa digunakan untuk restore jawaban di sisi server.</p>
                    </div>
                `,
                confirmButtonText: 'OK'
            });
        }

        return filename;
    };

    const handleEmergencyDownload = () => {
        downloadExamBackup(true);
    };

    const handleSubmitExamClick = async () => {
        if (!id || submitClickInProgressRef.current) return;
        submitClickInProgressRef.current = true;

        try {
            try {
                downloadExamBackup(false);
            } catch (error) {
                console.error('Automatic exam backup download failed:', error);
                await MySwal.fire({
                    icon: 'warning',
                    title: 'Backup Gagal Diunduh',
                    text: 'Submit tetap dilanjutkan, tetapi file cadangan tidak berhasil dibuat.',
                });
            }

            await handleSubmitExam();
        } finally {
            submitClickInProgressRef.current = false;
        }
    };

    const isQuestionAnswered = (q: LooseValue) => {
        if (q.student_answer === null || q.student_answer === undefined) return false;
        if (Array.isArray(q.student_answer)) return q.student_answer.length > 0;
        if (typeof q.student_answer === 'object') {
            const qt = q.exam_question?.question_type || q.exam_question?.type;
            if (qt === 'true_false') {
                return !!(q.student_answer as LooseValue)?.option_key;
            }
            return Object.keys(q.student_answer).length > 0;
        }
        return q.student_answer !== '';
    };

    const handleToggleFlag = async () => {
        if (!currentQuestion || !id) return;

        const newQuestions = [...questions];
        const newFlagState = !currentQuestion.is_flagged;
        newQuestions[currentQuestionIndex].is_flagged = newFlagState;
        setQuestions(newQuestions);

        // Update local cache manually
        const cachedDataStr = localStorage.getItem(`exam_${id}_cache_data`);
        if (cachedDataStr) {
            try {
                const cachedData = JSON.parse(cachedDataStr);
                if (Array.isArray(cachedData.questions)) {
                    cachedData.questions = newQuestions;
                } else if (cachedData.questions?.data) {
                    cachedData.questions.data = newQuestions;
                }
                localStorage.setItem(`exam_${id}_cache_data`, JSON.stringify(cachedData));
            } catch { /* Ignore transient polling failures. */ }
        }

        const payload = {
            question_id: currentQuestion.id,
            is_flagged: newFlagState,
            answer: currentQuestion.student_answer
        };

        if (!isOnline) {
            // Save to queue
            setPendingAnswers((prev) => ({
                ...prev,
                [currentQuestion.id]: payload
            }));
            return;
        }

        try {
            await studentApi.answerQuestion(id, payload);
            // If it succeeds, verify it's removed from pending
            setPendingAnswers((prev) => {
                if (prev[currentQuestion.id] && prev[currentQuestion.id].is_flagged === newFlagState) {
                    const cloned = { ...prev };
                    delete cloned[currentQuestion.id];
                    return cloned;
                }
                return prev;
            });
        } catch (e) {
            console.error('Failed to change flag, putting in sync queue:', e);
            setPendingAnswers((prev) => ({
                ...prev,
                [currentQuestion.id]: payload
            }));
        }
    };

    const handleSubmitExam = async () => {
        if (!id) return;
        if (!isAllAnswered()) {
            MySwal.fire({
                icon: 'warning',
                title: 'Perhatian',
                text: 'Pastikan semua soal telah dijawab sebelum menyelesaikan ujian.',
            });
            return;
        }

        if (!isOnline || Object.keys(pendingAnswers).length > 0) {
            if (!isOnline) {
                setIsWaitingOfflineSubmit(true);
                MySwal.fire({
                    icon: 'warning',
                    title: 'Anda Sedang Offline',
                    text: 'Ujian tidak dapat diakhiri saat koneksi internet terputus. **JANGAN TUTUP HALAMAN INI!** Jawaban Anda telah disimpan secara lokal. Sistem akan otomatis menyelesaikan ujian begitu koneksi internet Anda pulih.',
                    allowOutsideClick: false,
                    confirmButtonText: 'Tunggu Sinyal'
                });
                return;
            } else {
                // Wait a tiny bit to check if sync finishes
                setIsSubmitting(true);
                await new Promise(resolve => setTimeout(resolve, 2000));
                if (Object.keys(pendingAnswers).length > 0) {
                    setIsSubmitting(false);
                    MySwal.fire({
                        icon: 'warning',
                        title: 'Sinkronisasi Tertunda',
                        text: 'Masih ada jawaban yang sedang dikirimkan ke server. Tunggu beberapa saat agar semua jawaban tersimpan sebelum menyudahi ujian.',
                    });
                    return;
                }
                setIsSubmitting(false);
            }
        }

        const result = await MySwal.fire({
            title: 'Selesai Ujian?',
            text: 'Apakah Anda yakin ingin menyelesaikan ujian ini? Jawaban tidak dapat diubah lagi setelah disubmit.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Ya, Saya Yakin!',
            cancelButtonText: 'Batal',
            reverseButtons: true,
        });

        if (!result.isConfirmed) {
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await studentApi.finishExam(id);
            if (response.success) {
                setAnalyticsResetQuestionId(currentQuestion?.id ?? null);
                setAnalyticsResetVersion((version) => version + 1);
                // Clear all local storage caches
                localStorage.removeItem(`exam_${id}_cache_data`);
                localStorage.removeItem(`exam_${id}_pending_answers`);

                MySwal.fire({
                    icon: 'success',
                    title: 'Ujian Selesai',
                    text: 'Ujian Anda telah berhasil disimpan.',
                }).then(() => navigate('/exams'));
            }
        } catch (error: LooseValue) {
            MySwal.fire({
                icon: 'error',
                title: 'Error',
                text: error.response?.data?.message || 'Failed to submit exam.',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const formatTime = (seconds: number | null) => {
        if (seconds === null) return '--:--:--';
        if (seconds <= 0 && gracePeriodSeconds !== null) {
            return `EXPIRED (Syncing... ${gracePeriodSeconds}s)`;
        }
        const totalSeconds = Math.max(0, Math.floor(seconds));
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = totalSeconds % 60;
        return [h, m, s].map(v => v.toString().padStart(2, '0')).join(':');
    };

    const isAllAnswered = () => {
        if (questions.length === 0) return false;
        return questions.every(q => {
            const qt = q.exam_question?.question_type || q.exam_question?.type;
            
            if (Array.isArray(q.student_answer)) return q.student_answer.length > 0;
            if (typeof q.student_answer === 'object' && q.student_answer !== null) {
                if (qt === 'categorization') {
                    return Object.keys(q.student_answer).length === q.exam_question?.options?.length;
                }
                if (qt === 'matching') {
                    return Object.keys(q.student_answer).length === q.exam_question?.options?.filter((o: LooseValue) => getMatchingSide(o) === 'left').length;
                }
                if (qt === 'true_false') {
                    return !!(q.student_answer as LooseValue)?.option_key;
                }
                return Object.keys(q.student_answer).length > 0;
            }
            if (qt === 'true_false') {
                return q.student_answer === 'T' || q.student_answer === 'F';
            }
            return q.student_answer !== null && q.student_answer !== undefined && q.student_answer !== '';
        });
    };

    const renderQuestionInput = () => {
        const q = currentQuestion;
        if (!q?.exam_question) return null;

        const type = q.exam_question.question_type || q.exam_question.type;
        const options = q.exam_question.options || [];

        switch (type) {
            case 'multiple_choice':
                return <StudentMultipleChoiceInput
                    options={options}
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                />;
            case 'multiple_selection':
                return <StudentMultipleSelectionInput
                    options={options}
                    selectedAnswers={q.student_answer || []}
                    onChange={handleAnswerChange}
                />;
            case 'true_false':
                return <StudentTrueFalseInput
                    options={options}
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                />;
            case 'essay':
                return <StudentEssayInput
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                    onPasteDetected={handlePasteDetected}
                    allowPaste={exam?.is_paste_allowed ?? false}
                    analyticsEnabled={exam?.enable_keystroke_analytics === true}
                    analyticsThreshold={exam?.min_char_keystroke_threshold ?? 150}
                    analyticsResetToken={analyticsResetQuestionId === q.id ? analyticsResetVersion : 0}
                />;
            case 'short_answer':
                return <StudentShortAnswerInput
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                    onPasteDetected={handlePasteDetected}
                    allowPaste={exam?.is_paste_allowed ?? false}
                    analyticsEnabled={exam?.enable_keystroke_analytics === true}
                    analyticsThreshold={exam?.min_char_keystroke_threshold ?? 150}
                    analyticsResetToken={analyticsResetQuestionId === q.id ? analyticsResetVersion : 0}
                />;
            case 'matching':
                return <StudentMatchingInput
                    options={options}
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                />;
            case 'sequence':
                return <StudentSequenceInput
                    options={options}
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                />;
            case 'arabic_response':
                return <StudentLanguageResponseInput
                    language="arabic"
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                    analyticsEnabled={exam?.enable_keystroke_analytics === true}
                    analyticsThreshold={exam?.min_char_keystroke_threshold ?? 150}
                    analyticsResetToken={analyticsResetQuestionId === q.id ? analyticsResetVersion : 0}
                />;
            case 'javanese_response':
                return <StudentLanguageResponseInput
                    language="javanese"
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                    analyticsEnabled={exam?.enable_keystroke_analytics === true}
                    analyticsThreshold={exam?.min_char_keystroke_threshold ?? 150}
                    analyticsResetToken={analyticsResetQuestionId === q.id ? analyticsResetVersion : 0}
                />;
            case 'math_input':
                return <StudentMathInput
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                />;
            case 'categorization':
                return <StudentCategorizationInput
                    options={options}
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                />;
            case 'arrange_words':
                return <StudentArrangeWordsInput
                    options={options}
                    selectedAnswer={q.student_answer}
                    onChange={handleAnswerChange}
                />;
            default:
                return (
                    <div className="p-8 bg-gray-50 dark:bg-gray-900/50 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700 text-center text-gray-400">
                        <Puzzle className="size-10 mb-2 mx-auto" />
                        <p>Question type <b>{type}</b> is not yet supported in this view.</p>
                    </div>
                );
        }
    };

    if (isLoading) {
        return (
            <div className="h-screen flex flex-col bg-background-light dark:bg-background-dark overflow-hidden">
                <div className="h-1 w-full bg-gray-200 dark:bg-gray-700 animate-pulse"></div>
                <header className="bg-white dark:bg-gray-800 border-b h-16 flex items-center justify-between px-6 shrink-0">
                    <div className="flex items-center space-x-4">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-24" />
                        </div>
                    </div>
                    <Skeleton className="h-8 w-24" />
                </header>
                <main className="flex-1 flex overflow-hidden">
                    <section className="flex-1 p-6 lg:p-10 flex flex-col items-center">
                        <div className="w-full max-w-4xl space-y-6">
                            <Skeleton className="h-6 w-32 rounded-full" />
                            <div className="bg-white dark:bg-gray-800 rounded-xl p-8 lg:p-10 shadow-sm border space-y-6">
                                <Skeleton className="h-8 w-3/4" />
                                <Skeleton className="h-4 w-1/2" />
                                <div className="space-y-4 pt-4">
                                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
                                </div>
                            </div>
                            <div className="flex justify-between">
                                <Skeleton className="h-12 w-32 rounded-lg" />
                                <Skeleton className="h-12 w-48 rounded-lg" />
                            </div>
                        </div>
                    </section>
                    <aside className="w-80 bg-white dark:bg-gray-800 border-l flex flex-col p-6 space-y-6">
                        <Skeleton className="h-20 w-full rounded-xl" />
                        <Skeleton className="h-40 w-full rounded-xl" />
                        <Skeleton className="h-14 w-full rounded-xl mt-auto" />
                    </aside>
                </main>
            </div>
        );
    }

    if (!exam) return null;

    const currentQuestion = questions[currentQuestionIndex];
    const answeredCount = questions.filter(isQuestionAnswered).length;
    const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

    return (
        <div translate="no" className="notranslate bg-background-light dark:bg-background-dark font-display text-gray-800 dark:text-gray-100 h-screen flex flex-col overflow-hidden" style={{ fontSize: `${fontSize}px` }}>
            {/* Progress Bar */}
            <div className="h-1 w-full bg-gray-200 dark:bg-gray-700 shrink-0">
                <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    className="h-full bg-primary"
                />
            </div>

            {/* Offline Status Bar */}
            {!isOnline && (
                <div className="bg-red-500 text-white text-xs text-center py-1 font-semibold tracking-wide shrink-0">
                    <CloudOff className="size-3 mr-1 inline-block align-middle" />
                    You are currently offline. Answers are saved locally and will sync when reconnected.
                </div>
            )}
            {isOnline && Object.keys(pendingAnswers).length > 0 && (
                <div className="bg-yellow-500 text-white text-xs text-center py-1 font-semibold tracking-wide shrink-0 animate-pulse">
                    <RefreshCw className="size-3 mr-1 inline-block align-middle animate-spin" />
                    Syncing {Object.keys(pendingAnswers).length} pending answer(s)...
                </div>
            )}

            {/* Header */}
            <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sm:min-h-[4rem] min-h-[3rem] flex items-center justify-between px-3 md:px-6 py-1 sm:py-0 shrink-0 z-30 shadow-sm gap-2">
                <div className="flex items-center space-x-2 md:space-x-4 w-full sm:w-auto">
                    <div className="sm:h-10 sm:w-10 h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs sm:text-base">
                        {user?.name?.substring(0, 2).toUpperCase() || 'ST'}
                    </div>
                    <div>
                        <h1 className="sm:text-lg text-sm font-semibold leading-tight line-clamp-1">{exam?.title || 'Loading...'}</h1>
                        <p className="sm:text-xs text-[10px] text-gray-500 dark:text-gray-400">{exam?.subject?.name || 'Exam'}</p>
                    </div>
                </div>

                {exam.timer_type === 'strict' && (
                    <div className="flex flex-col items-center sm:items-end">
                        <span className="text-[8px] sm:text-[10px] font-medium text-gray-400 uppercase tracking-wider">Time Remaining</span>
                        <div className={`flex items-center font-bold sm:text-lg text-base font-mono ${remainingSeconds !== null && remainingSeconds < 300 ? 'text-red-500 animate-pulse' : 'text-primary'}`}>
                            <Timer className="size-4 sm:size-5 mr-1" />
                            {formatTime(remainingSeconds)}
                        </div>
                    </div>
                )}
                <div className="flex items-center gap-1 sm:gap-2">
                    <button
                        onClick={() => document.documentElement.requestFullscreen()}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors p-1.5 sm:p-2"
                        title="Fullscreen"
                    >
                        <Maximize className="size-5 sm:size-6" />
                    </button>
                    <button
                        onClick={handleEmergencyDownload}
                        className="p-1.5 sm:p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-500 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-all duration-300 active:scale-95 border border-amber-200 dark:border-amber-700"
                        title="Emergency: Download all answers as JSON backup"
                    >
                        <Download className="size-5 sm:size-6" />
                    </button>
                    <button
                        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                        className="p-1.5 sm:p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-primary transition-all duration-300 active:scale-95 border border-gray-200 dark:border-gray-700"
                    >
                        {isSidebarOpen ? <IndentIncrease className="size-5 sm:size-6" /> : <IndentDecrease className="size-5 sm:size-6" />}
                    </button>
                </div>
            </header>

            <main className="flex-1 flex overflow-hidden relative">
                {/* Main Content */}
                <section className="flex-1 overflow-y-auto p-6 lg:p-10 flex flex-col items-center custom-scrollbar">
                    <div className="w-full max-w-4xl space-y-6 relative">
                        <div className="flex items-center justify-between">
                            <span className="px-3 py-1 bg-primary/10 text-primary text-sm font-medium rounded-full">
                                Question {currentQuestionIndex + 1} of {questions.length}
                            </span>
                            <button
                                onClick={handleToggleFlag}
                                className={`flex items-center space-x-2 transition-colors group ${currentQuestion?.is_flagged ? 'text-yellow-500' : 'text-gray-400 hover:text-yellow-500'}`}
                            >
                                <Flag className={cn("size-5", currentQuestion?.is_flagged ? "fill-current" : "")} />
                                <span className="text-sm font-medium">{currentQuestion?.is_flagged ? 'Flagged' : 'Flag for review'}</span>
                            </button>
                        </div>

                        {/* Reading Material Display */}
                        {currentQuestion?.exam_question?.exam_reading_material && (
                            <div className="mb-6 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                                <div
                                    className="p-4 bg-gray-50/50 dark:bg-gray-900/50 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between cursor-pointer group"
                                    onClick={() => setIsMaterialExpanded(!isMaterialExpanded)}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white transition-all">
                                            <BookOpen className="size-4" />
                                        </div>
                                        <div className="flex flex-col">
                                            <h3 className="font-bold text-sm uppercase tracking-tight line-clamp-1">
                                                {currentQuestion.exam_question.exam_reading_material.title}
                                            </h3>
                                            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest hidden sm:block">
                                                Reading Material / Bahan Bacaan
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {!isMaterialExpanded && (
                                            <span className="text-[10px] font-bold text-primary uppercase tracking-widest animate-pulse hidden sm:block">
                                                Click to read
                                            </span>
                                        )}
                                        <button className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors">
                                            {isMaterialExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                                        </button>
                                    </div>
                                </div>

                                <AnimatePresence>
                                    {isMaterialExpanded && (
                                        <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            className="overflow-hidden"
                                        >
                                            <div className="p-6 md:p-8">
                                                {(() => {
                                                    const mediaPath = currentQuestion.exam_question.exam_reading_material.media_path;
                                                    const isPdf = mediaPath?.toLowerCase().endsWith('.pdf');
                                                    const isImage = mediaPath?.toLowerCase().match(/\.(jpeg|jpg|png|gif|webp|svg)$/);

                                                    if (isPdf) {
                                                        return (
                                                            <div className="flex flex-col gap-4">
                                                                <div className="relative w-full aspect-[3/4] sm:aspect-video rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-900 shadow-inner">
                                                                    <iframe
                                                                        src={`${mediaPath}#toolbar=0`}
                                                                        className="absolute inset-0 w-full h-full border-0"
                                                                        title={currentQuestion.exam_question.exam_reading_material.title}
                                                                    />
                                                                </div>
                                                                <div className="flex flex-wrap items-center gap-3">
                                                                    <a
                                                                        href={mediaPath}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="flex items-center gap-2 py-2.5 px-6 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-sm font-bold hover:scale-105 active:scale-95 transition-all shadow-lg"
                                                                    >
                                                                        <Maximize className="size-4" />
                                                                        <span>Open Fullscreen</span>
                                                                    </a>
                                                                    <p className="text-xs text-gray-400 font-medium italic">
                                                                        *TIPS: Gunakan mode Fullscreen untuk membaca lebih nyaman di smartphone.
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        );
                                                    }

                                                    if (isImage) {
                                                        return (
                                                            <div className="flex flex-col gap-4">
                                                                <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-2">
                                                                    <img
                                                                        src={mediaPath}
                                                                        alt={currentQuestion.exam_question.exam_reading_material.title}
                                                                        className="max-h-[500px] w-auto mx-auto object-contain cursor-zoom-in rounded-lg"
                                                                        onClick={() => setZoomImageUrl(mediaPath)}
                                                                    />
                                                                </div>
                                                                {currentQuestion.exam_question.exam_reading_material.content && (
                                                                    <MathRenderer
                                                                        className="font-medium leading-relaxed text-gray-900 dark:text-white prose dark:prose-invert max-w-none prose-img:rounded-2xl mt-4"
                                                                        content={currentQuestion.exam_question.exam_reading_material.content}
                                                                    />
                                                                )}
                                                            </div>
                                                        );
                                                    }

                                                    return (
                                                        <MathRenderer
                                                            className="font-medium leading-relaxed text-gray-900 dark:text-white prose dark:prose-invert max-w-none 
                                                                prose-headings:font-black prose-p:text-lg prose-img:rounded-2xl"
                                                            content={currentQuestion.exam_question.exam_reading_material.content || ''}
                                                        />
                                                    );
                                                })()}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        )
                        }

                        <div
                            className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-6 md:p-8 lg:p-10 relative overflow-hidden min-h-[300px] md:min-h-[400px] transition-all duration-300"
                            style={{ fontSize: `${fontSize}px` }}
                        >
                            <style>{`
                                .zoom-container .prose { font-size: 1em !important; }
                                .zoom-container .text-xs { font-size: 0.75em !important; line-height: 1.33 !important; }
                                .zoom-container .text-sm { font-size: 0.875em !important; line-height: 1.428 !important; }
                                .zoom-container .text-base { font-size: 1em !important; line-height: 1.5 !important; }
                                .zoom-container .text-lg { font-size: 1.125em !important; line-height: 1.555 !important; }
                                .zoom-container .text-xl { font-size: 1.25em !important; line-height: 1.4 !important; }
                                .zoom-container .text-2xl { font-size: 1.5em !important; line-height: 1.333 !important; }
                                .zoom-container .text-3xl { font-size: 1.875em !important; line-height: 1.2 !important; }
                                .zoom-container .text-4xl { font-size: 2.25em !important; line-height: 1.111 !important; }
                                .zoom-container .text-5xl { font-size: 3em !important; line-height: 1 !important; }
                            `}</style>
                            {/* Question Container */}
                            <div className="relative z-10 zoom-container">
                                {(() => {
                                    const mediaContent = currentQuestion?.exam_question?.media?.content
                                        || currentQuestion?.media?.content
                                        || currentQuestion?.exam_question?.media_content
                                        || currentQuestion?.media_content
                                        || [];

                                    if (!mediaContent || mediaContent.length === 0) return null;

                                    return (
                                        <div className="mb-6 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 max-w-2xl bg-gray-50 dark:bg-gray-800/50 p-2">
                                            <div className="w-full flex flex-col items-center gap-3">
                                                {mediaContent.map((m: LooseValue, mi: number) => {
                                                    const url = m?.url || m?.path || '';
                                                    const mime = m?.mime || m?.type || m?.mime_type || '';
                                                    const kind = mime.split('/')[0] || (/(jpe?g|png|gif|webp|svg)$/i.test(url) ? 'image' : (/(mp4|webm|ogg)$/i.test(url) ? 'video' : (/(mp3|wav|ogg)$/i.test(url) ? 'audio' : 'file')));

                                                    if (!url) return null;

                                                    if (kind === 'image') {
                                                        return (
                                                            <img
                                                                key={mi}
                                                                src={url}
                                                                alt={`Question media ${mi + 1}`}
                                                                className="max-h-[400px] w-auto object-contain cursor-zoom-in rounded-xl"
                                                                onClick={() => setZoomImageUrl(url)}
                                                            />
                                                        );
                                                    }

                                                    if (kind === 'video') {
                                                        return (
                                                            <video key={mi} controls src={url} className="max-h-[400px] w-full rounded-xl bg-black" />
                                                        );
                                                    }

                                                    if (kind === 'audio') {
                                                        return (
                                                            <audio key={mi} controls src={url} className="w-full" />
                                                        );
                                                    }

                                                    return (
                                                        <a key={mi} href={url} target="_blank" rel="noreferrer" className="text-sm text-primary underline">
                                                            Open attachment
                                                        </a>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })()}
                                <MathRenderer
                                    className="leading-relaxed mb-8 text-gray-900 dark:text-white question-content"
                                    content={currentQuestion?.exam_question?.content || ''}
                                />

                                {/* Answers rendering */}
                                <div
                                    className="mt-8"
                                    onClick={(e) => {
                                        const target = e.target as HTMLElement;
                                        // Support clicking images even if they're wrapped in <figure>, <a>, or other wrappers
                                        const imgEl = target.tagName === 'IMG'
                                            ? (target as HTMLImageElement)
                                            : (target.closest ? (target.closest('img') as HTMLImageElement | null) : null);
                                        if (imgEl && imgEl.src) {
                                            setZoomImageUrl(imgEl.src);
                                        }
                                    }}
                                >
                                    {renderQuestionInput()}
                                </div>
                            </div>
                        </div>

                        {/* Navigation Buttons */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 pb-12">
                            <button
                                onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                                disabled={currentQuestionIndex === 0}
                                className="w-full sm:w-auto px-6 py-3 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 font-medium hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center order-2 sm:order-1"
                            >
                                <ArrowLeft className="size-5 mr-2" />
                                Previous
                            </button>

                            <div className="flex flex-col sm:flex-row gap-3 md:gap-4 w-full sm:w-auto order-1 sm:order-2">
                                <button
                                    onClick={handleToggleFlag}
                                    className={`w-full sm:w-auto px-6 py-3 rounded-lg border-2 transition-all duration-200 flex items-center justify-center group font-semibold ${currentQuestion?.is_flagged
                                        ? 'bg-yellow-500 border-yellow-500 text-white'
                                        : 'border-yellow-500 text-yellow-500 hover:bg-yellow-500 hover:text-white'}`}
                                >
                                    <HelpCircle className="size-5 mr-2" />
                                    Doubtful
                                </button>

                                <button
                                    onClick={() => {
                                        if (currentQuestionIndex === questions.length - 1) {
                                            handleSubmitExamClick();
                                        } else {
                                            setCurrentQuestionIndex(prev => Math.min(questions.length - 1, prev + 1));
                                        }
                                    }}
                                    disabled={currentQuestionIndex === questions.length - 1 && !isAllAnswered()}
                                    className="w-full sm:w-auto px-8 py-3 rounded-lg bg-primary text-white font-medium shadow-lg shadow-primary/30 hover:bg-primary/90 hover:shadow-xl transition-all flex items-center justify-center transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                                >
                                    {currentQuestionIndex === questions.length - 1 ? 'Finish Exam' : 'Next Question'}
                                    {currentQuestionIndex === questions.length - 1 ? <Rocket className="size-5 ml-2" /> : <ArrowRight className="size-5 ml-2" />}
                                </button>
                            </div>
                        </div>
                    </div>
                </section>


                {/* Sidebar */}
                <AnimatePresence>
                    <motion.aside
                        initial={false}
                        animate={{
                            width: window.innerWidth >= 1024 ? (isSidebarOpen ? 320 : 0) : '100%',
                            x: window.innerWidth >= 1024 ? 0 : (isSidebarOpen ? 0 : '100%'),
                            opacity: isSidebarOpen ? 1 : 0
                        }}
                        className={cn(
                            "bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 flex flex-col shrink-0 z-[40] shadow-xl overflow-hidden",
                            "fixed inset-0 lg:relative lg:inset-auto",
                            "lg:h-full ml-auto",
                            !isSidebarOpen && "pointer-events-none lg:pointer-events-auto"
                        )}
                    >
                        {/* Mobile Close Button */}
                        <div className="lg:hidden p-4 flex justify-end border-b border-gray-200 dark:border-gray-700">
                            <button
                                onClick={() => setIsSidebarOpen(false)}
                                className="p-2 text-gray-400 hover:text-gray-600"
                            >
                                <X className="size-6" />
                            </button>
                        </div>
                        <div className="p-4 border-b border-gray-200 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-800/80 backdrop-blur-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Settings</span>
                                <div className="flex items-center space-x-2">
                                    <button onClick={() => setFontSize(prev => Math.max(12, prev - 2))} className="p-1.5 rounded bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-primary hover:text-primary transition-all">
                                        <span className="text-[10px] font-bold">A-</span>
                                    </button>
                                    <button onClick={() => setFontSize(prev => Math.min(24, prev + 2))} className="p-1.5 rounded bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-primary hover:text-primary transition-all">
                                        <span className="text-sm font-bold">A+</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="p-6 border-b border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
                            <h3 className="font-semibold text-gray-800 dark:text-white mb-4">Question Navigator</h3>
                            <div className="grid grid-cols-2 gap-y-3 gap-x-2 text-[10px] text-gray-500 dark:text-gray-400">
                                <div className="flex items-center">
                                    <span className="w-2.5 h-2.5 rounded-full bg-primary mr-2 ring-2 ring-primary/20"></span> Current
                                </div>
                                <div className="flex items-center">
                                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500 mr-2"></span> Answered
                                </div>
                                <div className="flex items-center">
                                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-500 mr-2"></span> Flagged
                                </div>
                                <div className="flex items-center">
                                    <span className="w-2.5 h-2.5 rounded-full border border-gray-300 dark:border-gray-600 mr-2"></span> Unseen
                                </div>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                            <div className="grid grid-cols-5 gap-2">
                                {questions.map((q, idx) => {
                                    const isCurrent = idx === currentQuestionIndex;
                                    const isAnswered = isQuestionAnswered(q);
                                    const isFlagged = q.is_flagged;

                                    let statusClass = "bg-white dark:bg-gray-800 text-gray-400 border-gray-200 dark:border-gray-700 hover:border-primary/50";

                                    if (isCurrent) {
                                        statusClass = "bg-primary text-white border-primary scale-110 shadow-lg shadow-primary/20 ring-4 ring-primary/10 z-10";
                                    } else if (isFlagged) {
                                        statusClass = "bg-yellow-500 text-white border-yellow-500 shadow-md shadow-yellow-500/20";
                                    } else if (isAnswered) {
                                        statusClass = "bg-blue-500 text-white border-blue-500 shadow-md shadow-blue-500/20";
                                    }

                                    return (
                                        <button
                                            key={q.id}
                                            onClick={() => setCurrentQuestionIndex(idx)}
                                            className={`w-10 h-10 rounded-lg border transition-all duration-200 flex items-center justify-center font-bold text-xs relative ${statusClass}`}
                                        >
                                            {idx + 1}
                                            {isFlagged && !isCurrent && (
                                                <span className="absolute -top-1 -right-1 w-3 h-3 bg-yellow-400 rounded-full border-2 border-white dark:border-gray-800 shadow-sm" />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="p-6 border-t border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
                            <button
                                disabled={!isAllAnswered()}
                                onClick={handleSubmitExamClick}
                                className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all duration-300 flex items-center justify-center gap-3 group relative overflow-hidden ${isAllAnswered()
                                    ? 'bg-gradient-to-r from-primary to-[#ec4899] text-white shadow-xl shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-1 active:scale-95'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-200 dark:border-slate-700'
                                    }`}
                            >
                                {isAllAnswered() && (
                                    <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000 skew-x-[-20deg]" />
                                )}
                                <span>Submit Exam</span>
                                <Rocket className="size-5 group-hover:translate-x-1 transition-transform" />
                            </button>
                            <p className="text-center text-[10px] text-gray-400 mt-3 font-medium">
                                {isAllAnswered() ? "You've answered all questions!" : `You have ${questions.length - questions.filter(isQuestionAnswered).length} unanswered questions`}
                            </p>
                            <p className="text-center text-[10px] text-gray-400 mt-2">
                                File backup jawaban akan otomatis diunduh saat tombol submit ditekan.
                            </p>
                        </div>
                    </motion.aside>
                </AnimatePresence >
            </main >

            {/* Image Zoom Modal */}
            <AnimatePresence>
                {
                    zoomImageUrl && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm"
                            onClick={() => setZoomImageUrl(null)}
                        >
                            <motion.button
                                initial={{ scale: 0, rotate: -90 }}
                                animate={{ scale: 1, rotate: 0 }}
                                className="absolute top-6 right-6 p-3 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors z-[110]"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setZoomImageUrl(null);
                                }}
                            >
                                <X className="size-6" />
                            </motion.button>

                            <motion.div
                                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                                animate={{ scale: 1, opacity: 1, y: 0 }}
                                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                                className="relative max-w-full max-h-full flex items-center justify-center"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <img
                                    src={zoomImageUrl || undefined}
                                    alt="Zoomed"
                                    className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
                                />
                            </motion.div>
                        </motion.div>
                    )
                }
            </AnimatePresence>
            {/* Loading Overlay */}
            {
                (isSubmitting || isWaitingOfflineSubmit) && (
                    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-white/80 dark:bg-slate-900/80 backdrop-blur-md px-4 text-center">
                        <div className="relative">
                            <div className="size-20 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                            <div className="absolute inset-0 flex items-center justify-center">
                                {isWaitingOfflineSubmit ? <WifiOff className="size-8 text-primary animate-bounce" /> : <Rocket className="size-8 text-primary animate-bounce" />}
                            </div>
                        </div>
                        <h2 className={`mt-6 text-xl font-bold ${isWaitingOfflineSubmit ? 'text-red-500' : 'text-slate-800 dark:text-white'}`}>
                            {isWaitingOfflineSubmit ? 'Menunggu Koneksi Internet...' : 'Submitting Exam...'}
                        </h2>
                        <p className="mt-2 text-slate-500 dark:text-slate-400 max-w-md">
                            {isWaitingOfflineSubmit
                                ? 'Jawaban Anda sudah siap disubmit, namun koneksi terputus. JANGAN tutup halaman ini. Sistem akan otomatis submit saat internet kembali.'
                                : 'Please wait while we secure your answers.'}
                        </p>
                    </div>
                )
            }
        </div>
    );
}
