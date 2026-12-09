import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Check, FileText, Loader2, Sparkles, Upload } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import {
    BlueprintTagRun,
    BlueprintTagSuggestion,
    blueprintTagApi,
} from '@/lib/api';
import Swal from 'sweetalert2';

interface BlueprintTagWorkflowProps {
    questionBankId: string;
    questionCount: number;
    onApplied: () => Promise<void>;
}

function getErrorMessage(error: unknown, fallback: string): string {
    if (axios.isAxiosError(error)) {
        return error.response?.data?.message || fallback;
    }

    return fallback;
}

export default function BlueprintTagWorkflow({
    questionBankId,
    questionCount,
    onApplied,
}: BlueprintTagWorkflowProps) {
    const [run, setRun] = useState<BlueprintTagRun | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [isApplying, setIsApplying] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [fileInputKey, setFileInputKey] = useState(0);
    const [errorMessage, setErrorMessage] = useState('');
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedRunId = searchParams.get('blueprintRun');
    const runStatus = run?.status;

    const fetchLatest = useCallback(async () => {
        try {
            const response = requestedRunId
                ? await blueprintTagApi.getRun(requestedRunId)
                : await blueprintTagApi.getLatest(questionBankId);
            setRun(response.data);
            setErrorMessage('');
        } catch (error) {
            console.error('Failed to load blueprint tag run', error);
            setErrorMessage(getErrorMessage(error, 'Gagal memuat status kisi-kisi.'));
        } finally {
            setIsLoading(false);
        }
    }, [questionBankId, requestedRunId]);

    useEffect(() => {
        void fetchLatest();
    }, [fetchLatest]);

    useEffect(() => {
        if (runStatus !== 'queued' && runStatus !== 'processing') {
            return;
        }

        const timer = window.setInterval(() => {
            void fetchLatest();
        }, 4000);

        return () => window.clearInterval(timer);
    }, [fetchLatest, runStatus]);

    const handleUpload = async () => {
        if (!file) return;
        if (!file.name.toLowerCase().endsWith('.docx')) {
            setErrorMessage('Format yang didukung hanya .docx.');
            return;
        }

        setIsUploading(true);
        setErrorMessage('');
        try {
            const response = await blueprintTagApi.upload(questionBankId, file);
            setRun(response.data);
            setSearchParams({ blueprintRun: response.data.id }, { replace: true });
            setFile(null);
            setFileInputKey(current => current + 1);
            await Swal.fire({
                icon: 'success',
                title: 'Kisi-kisi tersimpan',
                text: response.message,
                timer: 2200,
                showConfirmButton: false,
            });
        } catch (error) {
            console.error('Failed to upload blueprint document', error);
            setErrorMessage(getErrorMessage(error, 'Gagal mengunggah kisi-kisi.'));
        } finally {
            setIsUploading(false);
        }
    };

    const handleAnalyze = async () => {
        if (!run) return;

        setIsAnalyzing(true);
        setErrorMessage('');
        try {
            const response = await blueprintTagApi.analyze(run.id);
            setRun(response.data);
        } catch (error) {
            console.error('Failed to start blueprint tag analysis', error);
            setErrorMessage(getErrorMessage(error, 'Gagal memulai analisis kisi-kisi.'));
            await fetchLatest();
        } finally {
            setIsAnalyzing(false);
        }
    };

    const updateSuggestion = (id: string, updates: Partial<BlueprintTagSuggestion>) => {
        setRun(current => current ? {
            ...current,
            suggestions: current.suggestions.map(suggestion =>
                suggestion.id === id ? { ...suggestion, ...updates } : suggestion
            ),
        } : current);
    };

    const saveReview = async () => {
        if (!run) return;

        const response = await blueprintTagApi.saveReview(
            run.id,
            (run.suggestions || []).map(suggestion => ({
                id: suggestion.id,
                selected: suggestion.selected,
                tag_name: suggestion.reviewed_tag || '',
            }))
        );
        setRun(response.data);
    };

    const handleApply = async () => {
        if (!run) return;

        const selectedCount = (run.suggestions || []).filter(
            suggestion => suggestion.selected && suggestion.reviewed_tag?.trim()
        ).length;
        const confirmation = await Swal.fire({
            title: selectedCount > 0 ? 'Terapkan saran tag?' : 'Selesaikan tanpa menerapkan tag?',
            text: selectedCount > 0
                ? `${selectedCount} tag terpilih akan ditambahkan. Tag lama tetap dipertahankan.`
                : 'Tidak ada tag terpilih. Kisi-kisi akan ditandai selesai tanpa mengubah tag soal.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: selectedCount > 0 ? 'Terapkan tag' : 'Selesaikan',
            cancelButtonText: 'Kembali ke review',
        });
        if (!confirmation.isConfirmed) return;

        setIsApplying(true);
        setErrorMessage('');
        try {
            await saveReview();
            const response = await blueprintTagApi.apply(run.id);
            setRun(current => current ? { ...current, status: 'completed' } : current);
            await onApplied();
            await Swal.fire('Selesai', response.message, 'success');
        } catch (error) {
            console.error('Failed to apply reviewed blueprint tags', error);
            setErrorMessage(getErrorMessage(error, 'Gagal menerapkan tag yang disetujui.'));
        } finally {
            setIsApplying(false);
        }
    };

    const statusLabels: Record<BlueprintTagRun['status'], string> = {
        waiting_for_questions: 'Menunggu soal',
        queued: 'Dalam antrean',
        processing: 'Sedang dianalisis',
        ready_for_review: 'Siap ditinjau',
        completed: 'Selesai',
        failed: 'Analisis gagal',
    };
    const suggestions = run?.suggestions || [];
    const isBusy = run?.status === 'queued' || run?.status === 'processing';

    return (
        <section className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 space-y-5">
            <div className="flex items-start gap-4">
                <div className="size-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Sparkles className="size-5" />
                </div>
                <div className="flex-1">
                    <h2 className="font-bold text-slate-900 dark:text-white">Tag berdasarkan kisi-kisi</h2>
                    <p className="text-sm text-slate-500 mt-1">
                        Unggah kisi-kisi .docx. Ollama mencocokkan soal di antrean; tag hanya disimpan setelah Anda meninjau dan menyetujuinya.
                    </p>
                </div>
                {run && (
                    <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {statusLabels[run.status]}
                    </span>
                )}
            </div>

            {isLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Loader2 className="size-4 animate-spin" /> Memuat status kisi-kisi...
                </div>
            ) : (
                <>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <label className="flex-1 flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 cursor-pointer hover:border-primary/60">
                            <FileText className="size-5 text-slate-400 shrink-0" />
                            <span className="flex-1 truncate text-sm text-slate-600 dark:text-slate-300">
                                {file?.name || run?.source_filename || 'Pilih file kisi-kisi .docx'}
                            </span>
                            <input
                                key={fileInputKey}
                                type="file"
                                accept=".docx"
                                className="sr-only"
                                onChange={event => {
                                    setFile(event.target.files?.[0] || null);
                                    setErrorMessage('');
                                }}
                            />
                        </label>
                        <button
                            onClick={handleUpload}
                            disabled={!file || isUploading}
                            className="px-4 py-3 rounded-xl bg-primary text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                            {isUploading ? 'Mengunggah...' : 'Simpan kisi-kisi'}
                        </button>
                    </div>

                    {run?.status === 'waiting_for_questions' && (
                        <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-4 text-sm text-amber-800 dark:text-amber-300">
                            Kisi-kisi sudah tersimpan. {questionCount === 0
                                ? 'Tambahkan soal ke bank ini; Anda dapat memulai analisis setelahnya.'
                                : 'Bank soal sudah memiliki soal dan siap dianalisis.'}
                            {questionCount > 0 && (
                                <button
                                    onClick={handleAnalyze}
                                    disabled={isAnalyzing}
                                    className="ml-3 font-bold underline disabled:opacity-50"
                                >
                                    {isAnalyzing ? 'Memulai...' : 'Mulai analisis'}
                                </button>
                            )}
                        </div>
                    )}

                    {run?.status === 'failed' && (
                        <div className="rounded-xl bg-red-50 dark:bg-red-900/20 p-4 text-sm text-red-700 dark:text-red-300 flex flex-wrap items-center gap-3">
                            <AlertCircle className="size-4 shrink-0" />
                            <span>{run.failure_message || 'Analisis gagal. Anda dapat mencoba lagi.'}</span>
                            {questionCount > 0 && (
                                <button
                                    onClick={handleAnalyze}
                                    disabled={isAnalyzing}
                                    className="font-bold underline disabled:opacity-50"
                                >
                                    Coba lagi
                                </button>
                            )}
                        </div>
                    )}

                    {isBusy && (
                        <div className="rounded-xl bg-blue-50 dark:bg-blue-900/20 p-4">
                            <div className="flex items-center gap-2 text-sm font-bold text-blue-800 dark:text-blue-300">
                                <Loader2 className="size-4 animate-spin" />
                                Analisis berjalan di latar belakang. Anda tetap dapat menggunakan aplikasi.
                            </div>
                            <div className="mt-3 h-2 rounded-full bg-blue-100 dark:bg-blue-950 overflow-hidden">
                                <div
                                    className="h-full bg-blue-500 transition-all"
                                    style={{
                                        width: `${run.total_questions > 0
                                            ? Math.min(100, Math.round(run.processed_questions / run.total_questions * 100))
                                            : 0}%`,
                                    }}
                                />
                            </div>
                            <p className="mt-2 text-xs text-blue-700 dark:text-blue-400">
                                {run.processed_questions} dari {run.total_questions} soal diproses.
                            </p>
                        </div>
                    )}

                    {run?.status === 'ready_for_review' && (
                        <div className="space-y-4">
                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-4 text-sm text-emerald-800 dark:text-emerald-300 flex gap-2">
                                <Check className="size-4 shrink-0 mt-0.5" />
                                <span>
                                    Analisis selesai. Pilih saran yang ingin diterapkan, dan ubah nama tag jika diperlukan.
                                    {run.failure_message ? ` ${run.failure_message}` : ''}
                                </span>
                            </div>
                            <div className="space-y-3 max-h-[34rem] overflow-y-auto pr-1">
                                {suggestions.map((suggestion, index) => {
                                    const questionText = suggestion.question?.content
                                        ?.replace(/<[^>]*>/g, ' ')
                                        .replace(/\s+/g, ' ')
                                        .trim() || 'Isi soal tidak tersedia';
                                    return (
                                        <article key={suggestion.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                                            <div className="flex gap-3">
                                                <input
                                                    type="checkbox"
                                                    checked={suggestion.selected}
                                                    onChange={event => updateSuggestion(suggestion.id, { selected: event.target.checked })}
                                                    disabled={isApplying}
                                                    className="mt-1 size-4 rounded border-slate-300 text-primary focus:ring-primary"
                                                    aria-label={`Setujui saran tag untuk soal ${index + 1}`}
                                                />
                                                <div className="min-w-0 flex-1 space-y-2">
                                                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                                        Soal {index + 1}
                                                    </p>
                                                    <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-3">{questionText}</p>
                                                    <div className="grid gap-1 text-xs text-slate-500">
                                                        <p><span className="font-bold">Submateri:</span> {suggestion.matched_subtopic || 'Tidak ditemukan'}</p>
                                                        <p><span className="font-bold">Indikator:</span> {suggestion.matched_indicator || 'Tidak ditemukan'}</p>
                                                        {suggestion.confidence !== null && (
                                                            <p><span className="font-bold">Keyakinan AI:</span> {suggestion.confidence}%</p>
                                                        )}
                                                        {suggestion.reason && <p>{suggestion.reason}</p>}
                                                    </div>
                                                    <label className="block">
                                                        <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Tag yang akan diterapkan</span>
                                                        <input
                                                            value={suggestion.reviewed_tag || ''}
                                                            onChange={event => updateSuggestion(suggestion.id, { reviewed_tag: event.target.value })}
                                                            maxLength={255}
                                                            disabled={isApplying}
                                                            className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                                                            placeholder="Masukkan tag submateri"
                                                        />
                                                    </label>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                                {suggestions.length === 0 && (
                                    <p className="text-sm text-slate-500">Tidak ada saran yang dapat ditinjau.</p>
                                )}
                            </div>
                            <div className="flex justify-end">
                                <button
                                    onClick={handleApply}
                                    disabled={isApplying || isAnalyzing}
                                    className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-50"
                                >
                                    {isApplying && <Loader2 className="size-4 animate-spin" />}
                                    {isApplying ? 'Menerapkan...' : 'Simpan review dan terapkan'}
                                </button>
                            </div>
                        </div>
                    )}

                    {run?.status === 'completed' && (
                        <p className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-4 text-sm text-emerald-800 dark:text-emerald-300">
                            Review selesai. Tag yang disetujui sudah diterapkan dan tag sebelumnya tetap dipertahankan.
                        </p>
                    )}

                </>
            )}

            {errorMessage && (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">{errorMessage}</p>
            )}
        </section>
    );
}
