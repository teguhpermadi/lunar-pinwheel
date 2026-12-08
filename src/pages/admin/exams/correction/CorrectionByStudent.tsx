type LooseValue = ReturnType<typeof JSON.parse>;

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import CorrectionDisplay from '@/components/questions/correction/CorrectionDisplay';
import MathRenderer from '@/components/ui/MathRenderer';
import { QuestionDetail, StudentSession, EXCLUDED_PARTIAL_TYPES, NEEDS_DOUBLE_CORRECTION_TYPES } from '../ExamCorrectionPage';
import {
    AlertTriangle,
    Star,
    CheckCircle2,
    MinusCircle,
    XCircle,
    ChevronLeft,
    ChevronRight,
    BookOpen,
    Check,
    X,
    Maximize,
    RotateCw,
    Edit3,
    Undo2,
    Sparkles
} from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { examApi } from '@/lib/api';
import Swal from 'sweetalert2';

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
import IntegrityBadge from '@/components/correction/IntegrityBadge';

interface CorrectionByStudentProps {
    examId: string;
    currentQuestion: QuestionDetail | null;
    isDetailLoading: boolean;
    selectedQuestionIndex: number;
    setSelectedQuestionIndex: (index: number) => void;
    isPreviewModalOpen: boolean;
    setIsPreviewModalOpen: (open: boolean) => void;
    handleUpdateCorrection: (score: number, isCorrect: boolean, detailIdOverride?: string, sessionIdOverride?: string, notes?: string) => void;
    handleUpdateStudentAnswer: (detailId: string, sessionId: string, studentAnswer: string | string[] | number[]) => void;
    handleRestoreStudentAnswer: (detailId: string, sessionId: string) => void;
    setPartialScoreData: (data: LooseValue) => void;
    setIsPartialModalOpen: (open: boolean) => void;
    questions: QuestionDetail[];
    sessions: StudentSession[];
    selectedSessionId: string | null;
    setQuestions: (questions: QuestionDetail[]) => void;
    isAdmin?: boolean;
    onRefresh?: () => void;
}

const CorrectionByStudent: React.FC<CorrectionByStudentProps> = ({
    examId,
    currentQuestion,
    isDetailLoading,
    selectedQuestionIndex,
    setSelectedQuestionIndex,
    isPreviewModalOpen,
    setIsPreviewModalOpen,
    handleUpdateCorrection,
    handleUpdateStudentAnswer,
    handleRestoreStudentAnswer,
    setPartialScoreData,
    setIsPartialModalOpen,
    questions,
    sessions,
    selectedSessionId,
    setQuestions,
    onRefresh
}) => {
    const currentSession = sessions.find(s => s.id === selectedSessionId);
    const [isEditingAnswer, setIsEditingAnswer] = useState(false);
    const [editedAnswer, setEditedAnswer] = useState<LooseValue>(null);
    const [isSavingAnswer, setIsSavingAnswer] = useState(false);
    const [isAICorrecting, setIsAICorrecting] = useState(false);

    useEffect(() => {
        setIsEditingAnswer(false);
        setEditedAnswer(null);
    }, [selectedQuestionIndex, selectedSessionId]);

    useEffect(() => {
        setIsPreviewModalOpen(false);
    }, [selectedSessionId, setIsPreviewModalOpen]);

    const contentRaw = currentQuestion?.question_content || (currentQuestion as LooseValue)?.exam_question?.content || (currentQuestion as LooseValue)?.content || '';
    const readingMaterial = (currentQuestion as LooseValue)?.exam_reading_material || (currentQuestion as LooseValue)?.exam_question?.exam_reading_material;
    const currentQuestionId = currentQuestion?.exam_question_id;
    const currentStudentId = currentSession?.student?.id;

    const handleAICorrection = async () => {
        if (!currentQuestionId || !currentStudentId) return;

        const result = await Swal.fire({
            title: 'Koreksi AI',
            text: 'Pilih jawaban yang ingin diproses oleh AI.',
            icon: 'question',
            input: 'radio',
            inputOptions: {
                all: 'Koreksi ulang jawaban ini',
                uncorrected: 'Hanya jika belum dikoreksi',
            },
            inputValue: 'uncorrected',
            inputValidator: (value) => {
                if (!value) {
                    return 'Pilih cakupan koreksi terlebih dahulu.';
                }
                return undefined;
            },
            showCancelButton: true,
            confirmButtonText: 'Mulai Koreksi',
            cancelButtonText: 'Batal',
            confirmButtonColor: '#6366f1',
        });

        if (!result.isConfirmed) return;

        setIsAICorrecting(true);
        try {
            const onlyUncorrected = result.value === 'uncorrected';
            const response = await examApi.aiCorrect(examId, {
                exam_question_id: currentQuestionId,
                exam_session_id: selectedSessionId || undefined,
                only_uncorrected: onlyUncorrected,
            });
            await Swal.fire({
                title: 'Berhasil',
                text: response.message || (
                    onlyUncorrected
                        ? 'Koreksi AI untuk jawaban yang belum dikoreksi berhasil dijalankan.'
                        : 'Koreksi AI untuk jawaban ini berhasil dijalankan.'
                ),
                icon: 'success',
                timer: 2000,
                showConfirmButton: false,
                toast: true,
                position: 'top-end',
            });
            onRefresh?.();
        } catch (error: LooseValue) {
            Swal.fire('Error', error.response?.data?.message || 'Gagal menjalankan koreksi AI.', 'error');
        } finally {
            setIsAICorrecting(false);
        }
    };

    return (
        <motion.div
            key={`${selectedSessionId}-${selectedQuestionIndex}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4"
        >
            {isDetailLoading || !currentQuestion ? (
                <div className="space-y-6 animate-pulse">
                    <Skeleton className="h-[200px] w-full rounded-2xl" />
                    <Skeleton className="h-[300px] w-full rounded-2xl" />
                </div>
            ) : (
                <>
                    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                        <div className="flex items-start justify-between gap-3 mb-4">
                            <div className="flex flex-col gap-3 mt-1 flex-1 min-w-0">
                                <div className="flex items-center gap-3 mb-1">
                                    <h3 className="text-sm font-black text-slate-900 dark:text-white truncate max-w-[200px] sm:max-w-xs">
                                        {currentSession?.student?.name}
                                    </h3>
                                    {(currentSession?.total_attempts || 1) > 1 && (
                                        <span className="px-2 py-0.5 bg-primary/10 text-primary text-[9px] font-bold rounded shrink-0">
                                            Upaya {currentSession?.attempt_number} / {currentSession?.total_attempts}
                                        </span>
                                    )}
                                    {currentSession?.start_time && (
                                        <span className="text-[10px] font-medium text-slate-500 shrink-0">
                                            {new Date(currentSession.start_time).toLocaleString('id-ID', {
                                                day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                                            })}
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="px-4 py-1.5 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-black uppercase tracking-[0.2em] rounded-full border border-indigo-100 dark:border-indigo-500/20">
                                        Question {(selectedQuestionIndex + 1).toString().padStart(2, '0')}
                                    </span>
                                    <span className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[9px] font-black uppercase tracking-widest rounded-full border border-slate-200 dark:border-slate-700">
                                        {(currentQuestion.question_type || (currentQuestion as LooseValue)?.exam_question?.question_type || '').replace(/_/g, ' ')}
                                    </span>
                                    {NEEDS_DOUBLE_CORRECTION_TYPES.includes(currentQuestion.question_type || (currentQuestion as LooseValue)?.exam_question?.question_type) && (
                                        <span className="px-3 py-1.5 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[9px] font-black uppercase tracking-widest rounded-full border border-amber-200 dark:border-amber-500/20 flex items-center gap-1.5">
                                            <AlertTriangle className="w-3.5 h-3.5" />
                                            Needs Review
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-col">
                                    <div className="line-clamp-2">
                                        <MathRenderer
                                            key={`math-${currentQuestion.id || selectedQuestionIndex}`}
                                            className="text-lg font-bold text-slate-900 dark:text-white leading-relaxed"
                                            content={contentRaw}
                                        />
                                    </div>
                                    <button
                                        onClick={() => setIsPreviewModalOpen(true)}
                                        className="text-xs text-primary hover:text-primary/80 font-bold self-start mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 rounded-lg hover:bg-primary/20 transition-colors"
                                    >
                                        <BookOpen className="w-4 h-4" />
                                        Preview Soal
                                    </button>
                                </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                                <div className="flex flex-col gap-2 items-end">
                                    <div className="flex items-center gap-2">
                                        {onRefresh && (
                                            <button
                                                onClick={onRefresh}
                                                className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl text-slate-500 transition-all active:scale-95"
                                                title="Refresh Data"
                                            >
                                                <RotateCw className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className={cn(
                                    "px-4 py-2 rounded-2xl text-xs font-black tracking-widest uppercase flex flex-col items-center gap-1 shadow-sm border",
                                    currentQuestion.score_earned === (currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value) ? "bg-emerald-500 text-white border-emerald-400" :
                                        currentQuestion.score_earned > 0 ? "bg-amber-500 text-white border-amber-400" : "bg-rose-500 text-white border-rose-400"
                                )}>
                                    <div className="flex items-center gap-2">
                                        <Star className="w-4.5 h-4.5" />
                                        {currentQuestion.score_earned} / {(currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value)}
                                    </div>
                                    {currentQuestion.correction_notes && (
                                        <div className="text-[7px] font-black tracking-widest text-white/80 bg-white/10 px-1.5 py-0.5 rounded-full mt-0.5">
                                            AI Evaluated
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <IntegrityBadge
                            metadata={(currentQuestion as LooseValue)?.metadata}
                            integrity={(currentQuestion as LooseValue)?.integrity}
                        />

                        {/* Paste Detection Warning */}
                        {((currentQuestion as LooseValue)?.metadata?.is_pasted || ((currentQuestion as LooseValue)?.metadata?.paste_count > 0)) && (
                            <div className="flex items-start gap-3 p-3 mb-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700">
                                <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-sm font-bold text-red-700 dark:text-red-300">
                                        ⚠️ Peringatan: Jawaban Terdeteksi Hasil Salin-Tempel (Copy-Paste)
                                    </p>
                                    <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
                                        Siswa melakukan paste sebanyak <strong>{(currentQuestion as LooseValue)?.metadata?.paste_count || 1} kali</strong>.
                                        {(currentQuestion as LooseValue)?.metadata?.last_pasted_at && (
                                            <span> Terakhir pada: {new Date((currentQuestion as LooseValue).metadata.last_pasted_at).toLocaleString('id-ID')}.</span>
                                        )}
                                    </p>
                                </div>
                            </div>
                        )}

                        <CorrectionDisplay
                            type={currentQuestion.question_type || (currentQuestion as LooseValue)?.exam_question?.question_type}
                            studentAnswer={isEditingAnswer ? editedAnswer : currentQuestion.student_answer}
                            options={currentQuestion.options || (currentQuestion as LooseValue)?.exam_question?.options || []}
                            keyAnswer={currentQuestion.key_answer || (currentQuestion as LooseValue)?.exam_question?.key_answer}
                            maxScore={currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value}
                            scoreEarned={currentQuestion.score_earned}
                        />
                        
                        {!isEditingAnswer ? (
                            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={handleAICorrection}
                                        disabled={isAICorrecting || !currentQuestionId || !currentStudentId}
                                        className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-white bg-indigo-500 hover:bg-indigo-600 rounded-lg transition-colors disabled:opacity-50"
                                    >
                                        <Sparkles className="w-4 h-4" />
                                        {isAICorrecting ? 'Memproses...' : 'Koreksi AI'}
                                    </button>
                                    <button
                                        onClick={() => {
                                            setEditedAnswer(currentQuestion.student_answer);
                                            setIsEditingAnswer(true);
                                        }}
                                        className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-slate-500 hover:text-primary bg-slate-50 dark:bg-slate-800 hover:bg-primary/10 rounded-lg transition-colors"
                                    >
                                        <Edit3 className="w-4 h-4" />
                                        Edit Student Answer
                                    </button>
                                    {selectedSessionId && currentQuestion.id && (
                                        <button
                                            onClick={() => handleRestoreStudentAnswer(currentQuestion.id, selectedSessionId)}
                                            className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-slate-500 hover:text-amber-600 bg-slate-50 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-colors"
                                        >
                                            <Undo2 className="w-4 h-4" />
                                            Restore Previous
                                        </button>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-black uppercase tracking-wider text-slate-400">Edit Answer</span>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => {
                                                setIsEditingAnswer(false);
                                                setEditedAnswer(null);
                                            }}
                                            className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={async () => {
                                                if (!selectedSessionId || !currentQuestion.id) return;
                                                setIsSavingAnswer(true);
                                                await handleUpdateStudentAnswer(currentQuestion.id, selectedSessionId, editedAnswer);
                                                setIsSavingAnswer(false);
                                                setIsEditingAnswer(false);
                                                setEditedAnswer(null);
                                            }}
                                            disabled={isSavingAnswer}
                                            className="px-3 py-1.5 text-xs font-bold text-white bg-primary hover:bg-primary-dark rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5"
                                        >
                                            {isSavingAnswer ? (
                                                <RotateCw className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                                <Check className="w-3.5 h-3.5" />
                                            )}
                                            Save Answer
                                        </button>
                                    </div>
                                </div>
                                {(() => {
                                    const qType = currentQuestion.question_type || (currentQuestion as LooseValue)?.exam_question?.question_type;
                                    const options = currentQuestion.options || (currentQuestion as LooseValue)?.exam_question?.options || [];
                                    
                                    switch (qType) {
                                        case 'multiple_choice':
                                            return (
                                                <StudentMultipleChoiceInput
                                                    options={options}
                                                    selectedAnswer={editedAnswer}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'multiple_selection':
                                            return (
                                                <StudentMultipleSelectionInput
                                                    options={options}
                                                    selectedAnswers={Array.isArray(editedAnswer) ? editedAnswer : []}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'true_false':
                                            return (
                                                <StudentTrueFalseInput
                                                    options={options}
                                                    selectedAnswer={editedAnswer}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'essay':
                                            return (
                                                <StudentEssayInput
                                                    selectedAnswer={editedAnswer}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'short_answer':
                                            return (
                                                <StudentShortAnswerInput
                                                    selectedAnswer={editedAnswer}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'matching':
                                            return (
                                                <StudentMatchingInput
                                                    options={options}
                                                    selectedAnswer={typeof editedAnswer === 'object' ? editedAnswer : {}}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'sequence':
                                            return (
                                                <StudentSequenceInput
                                                    options={options}
                                                    selectedAnswer={Array.isArray(editedAnswer) ? editedAnswer : []}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'arabic_response':
                                        case 'javanese_response':
                                            return (
                                                <StudentLanguageResponseInput
                                                    language={qType === 'arabic_response' ? 'arabic' : 'javanese'}
                                                    selectedAnswer={editedAnswer}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'math_input':
                                            return (
                                                <StudentMathInput
                                                    selectedAnswer={editedAnswer}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'categorization':
                                            return (
                                                <StudentCategorizationInput
                                                    options={options}
                                                    selectedAnswer={typeof editedAnswer === 'object' ? editedAnswer : {}}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        case 'arrange_words':
                                            return (
                                                <StudentArrangeWordsInput
                                                    options={options}
                                                    selectedAnswer={Array.isArray(editedAnswer) ? editedAnswer : []}
                                                    onChange={(val) => setEditedAnswer(val)}
                                                />
                                            );
                                        default:
                                            return (
                                                <textarea
                                                    value={typeof editedAnswer === 'string' ? editedAnswer : JSON.stringify(editedAnswer)}
                                                    onChange={(e) => setEditedAnswer(e.target.value)}
                                                    className="w-full text-sm border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl focus:ring-primary focus:border-primary min-h-[80px] p-3"
                                                    placeholder="Enter student answer..."
                                                />
                                            );
                                    }
                                })()}
                            </div>
                        )}
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                        <div className="flex items-center justify-between mb-6">
                            <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Evaluate Response</h4>
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Max Score:</span>
                                <span className="text-sm font-black text-primary tabular-nums">{(currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value)}</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 mb-4">
                            <button
                                onClick={() => handleUpdateCorrection((currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value), true)}
                                className={cn(
                                    "flex flex-col items-center justify-center gap-3 py-5 px-4 rounded-2xl border-2 transition-all group",
                                    currentQuestion.is_correct === true && currentQuestion.score_earned === (currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value)
                                        ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                                        : "border-slate-100 dark:border-slate-800 text-slate-400 hover:border-emerald-200 hover:bg-emerald-50/50"
                                )}
                            >
                                <CheckCircle2 className="w-6 h-6" />
                                <span className="font-bold text-[10px] uppercase tracking-wider">Full Marks</span>
                            </button>
                            {!EXCLUDED_PARTIAL_TYPES.includes(currentQuestion.question_type || (currentQuestion as LooseValue)?.exam_question?.question_type) && (
                                <button
                                    onClick={() => {
                                        setPartialScoreData({
                                            maxScore: (currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value),
                                            currentScore: currentQuestion.score_earned || 0,
                                            studentName: currentSession?.student.name
                                        });
                                        setIsPartialModalOpen(true);
                                    }}
                                    className={cn(
                                        "flex flex-col items-center justify-center gap-3 py-5 px-4 rounded-2xl border-2 transition-all group",
                                        (currentQuestion.is_correct === true && currentQuestion.score_earned < (currentQuestion.max_score || (currentQuestion as LooseValue)?.exam_question?.score_value) && currentQuestion.score_earned > 0)
                                            ? "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
                                            : "border-slate-100 dark:border-slate-800 text-slate-400 hover:border-amber-200 hover:bg-amber-50/50"
                                    )}
                                >
                                    <MinusCircle className="w-6 h-6" />
                                    <span className="font-bold text-[10px] uppercase tracking-wider">Partial</span>
                                </button>
                            )}
                            <button
                                onClick={() => handleUpdateCorrection(0, false)}
                                className={cn(
                                    "flex flex-col items-center justify-center gap-3 py-5 px-4 rounded-2xl border-2 transition-all group",
                                    currentQuestion.is_correct === false
                                        ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400"
                                        : "border-slate-100 dark:border-slate-800 text-slate-400 hover:border-rose-200 hover:bg-rose-50/50"
                                )}
                            >
                                <XCircle className="w-6 h-6" />
                                <span className="font-bold text-[10px] uppercase tracking-wider">Incorrect</span>
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div className="relative">
                                <textarea
                                    className="w-full text-sm border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl focus:ring-primary focus:border-primary placeholder-slate-300 min-h-[100px] p-4 pt-8"
                                    placeholder="Type feedback or evaluation notes..."
                                    value={currentQuestion.correction_notes || ''}
                                    onChange={(e) => {
                                        const newQuestions = [...questions];
                                        newQuestions[selectedQuestionIndex].correction_notes = e.target.value;
                                        setQuestions(newQuestions);
                                    }}
                                ></textarea>
                                <div className="absolute top-3 left-4 right-4 flex items-center justify-between pointer-events-none">
                                    <label className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Teacher's Comment</label>
                                    <button
                                        onClick={() => handleUpdateCorrection(currentQuestion.score_earned || 0, currentQuestion.is_correct || false, undefined, undefined, currentQuestion.correction_notes || undefined)}
                                        className="pointer-events-auto text-[8px] font-bold text-primary hover:text-primary-dark uppercase px-2 py-1 bg-primary/5 rounded-lg border border-primary/10 transition-all active:scale-95 flex items-center gap-1.5 shadow-sm"
                                    >
                                        <Check className="w-3 h-3" />
                                        Save Comments
                                    </button>
                                </div>
                            </div>
                            <div className="flex justify-between items-center">
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                                    Evaluation is autosaved on button click
                                </p>
                                <div className="flex gap-3">
                                    <button
                                        onClick={() => setSelectedQuestionIndex(Math.max(0, selectedQuestionIndex - 1))}
                                        disabled={selectedQuestionIndex === 0}
                                        className="px-6 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold rounded-xl hover:bg-slate-50 transition-all flex items-center gap-2 disabled:opacity-30"
                                    >
                                        <ChevronLeft className="w-3.5 h-3.5" />
                                        Previous
                                    </button>
                                    <button
                                        onClick={() => setSelectedQuestionIndex(Math.min(questions.length - 1, selectedQuestionIndex + 1))}
                                        disabled={selectedQuestionIndex === questions.length - 1}
                                        className="px-6 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-xl hover:bg-slate-800 transition-all shadow-lg flex items-center gap-2 disabled:opacity-30"
                                    >
                                        Next
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            <AnimatePresence>
                {isPreviewModalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm"
                        onClick={() => setIsPreviewModalOpen(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 20 }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white dark:bg-slate-900 w-full max-w-5xl rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                        >
                            <div className="px-8 py-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-800/20">
                                <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                                    <BookOpen className="w-5 h-5 text-primary" />
                                    Preview Soal
                                </h3>
                                <button
                                    onClick={() => setIsPreviewModalOpen(false)}
                                    className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-full text-slate-500 transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="p-8 overflow-y-auto custom-scrollbar flex-1 bg-white dark:bg-slate-900 space-y-8">
                                {readingMaterial && (
                                    <div className="mb-8" style={{ fontSize: '16px' }}>
                                        <div className="px-4 py-2 border-b-2 border-primary inline-block mb-4">
                                            <h4 className="font-bold text-lg text-slate-900 dark:text-white">
                                                {readingMaterial.title}
                                            </h4>
                                            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">
                                                Reading Material
                                            </span>
                                        </div>
                                        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-100 dark:border-slate-800 shadow-inner">
                                            {readingMaterial.media_path?.toLowerCase().endsWith('.pdf') ? (
                                                <div className="flex flex-col gap-4">
                                                    <div className="relative w-full aspect-[3/4] sm:aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                                                        <iframe
                                                            src={`${readingMaterial.media_path}#toolbar=0`}
                                                            className="absolute inset-0 w-full h-full border-0"
                                                            title={readingMaterial.title}
                                                        />
                                                    </div>
                                                    <a
                                                        href={readingMaterial.media_path}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="flex items-center self-start gap-2 py-2 px-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-sm font-bold shadow-lg"
                                                    >
                                                        <Maximize className="w-4 h-4" />
                                                        <span>Buka PDF Penuh</span>
                                                    </a>
                                                </div>
                                            ) : (
                                                <MathRenderer
                                                    className="font-medium leading-relaxed text-slate-900 dark:text-white prose dark:prose-invert max-w-none prose-img:rounded-2xl"
                                                    content={readingMaterial.content || ''}
                                                />
                                            )}
                                        </div>
                                    </div>
                                )}
                                <div style={{ fontSize: '18px' }} className="zoom-container">
                                    <MathRenderer
                                        className="font-medium leading-relaxed text-slate-900 dark:text-white"
                                        content={contentRaw}
                                    />
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default CorrectionByStudent;
