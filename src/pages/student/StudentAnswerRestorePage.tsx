import { useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, CheckCircle2, FileUp, RotateCcw } from 'lucide-react';
import { studentApi } from '@/lib/api';

interface RestoreResult {
    examTitle?: string;
    restoredCount: number;
    newTotalScore: number;
}

export default function StudentAnswerRestorePage() {
    const [file, setFile] = useState<File | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [result, setResult] = useState<RestoreResult | null>(null);
    const [errorMessage, setErrorMessage] = useState('');
    const formRef = useRef<HTMLFormElement>(null);

    const handleRestore = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!file || isSubmitting) return;

        setIsSubmitting(true);
        setResult(null);
        setErrorMessage('');

        try {
            const response = await studentApi.restoreExamAnswers(file);
            if (!response.success) {
                throw new Error(response.message || 'Restore jawaban gagal.');
            }

            setResult(response.data);
            setFile(null);
            formRef.current?.reset();
        } catch (error) {
            const apiMessage = axios.isAxiosError<{ message?: string }>(error)
                ? error.response?.data?.message
                : undefined;
            setErrorMessage(
                apiMessage
                || (error instanceof Error ? error.message : '')
                || 'Tidak dapat memulihkan jawaban. Periksa file backup dan coba lagi.'
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-full bg-background-light dark:bg-background-dark/50 p-4 md:p-8">
            <div className="mx-auto max-w-3xl">
                <div className="mb-6 flex items-center gap-3">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <RotateCcw className="size-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Restore Answers</h1>
                        <p className="text-sm text-slate-500">Pulihkan jawaban ujian dari file backup Anda.</p>
                    </div>
                </div>

                <form
                    ref={formRef}
                    onSubmit={handleRestore}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 md:p-8"
                >
                    <label
                        htmlFor="exam-backup"
                        className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-300 px-6 py-10 text-center transition-colors hover:border-primary dark:border-slate-700"
                    >
                        <FileUp className="mb-3 size-8 text-primary" />
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {file ? file.name : 'Pilih file backup ujian'}
                        </span>
                        <span className="mt-1 text-sm text-slate-500">File JSON backup yang diunduh saat tombol submit ditekan (maks. 5 MB).</span>
                        <input
                            id="exam-backup"
                            type="file"
                            accept=".json,application/json"
                            className="sr-only"
                            onChange={(event) => {
                                setFile(event.target.files?.[0] ?? null);
                                setResult(null);
                                setErrorMessage('');
                            }}
                        />
                    </label>

                    <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-400">
                        Backup hanya dapat dipulihkan ke sesi ujian selesai yang dimiliki akun siswa ini. File dari akun atau sesi siswa lain akan ditolak.
                    </p>

                    {errorMessage && (
                        <div role="alert" className="mt-5 flex gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
                            <AlertCircle className="mt-0.5 size-5 shrink-0" />
                            <span>{errorMessage}</span>
                        </div>
                    )}

                    {result && (
                        <div role="status" className="mt-5 flex gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
                            <span>
                                {result.restoredCount} jawaban berhasil dipulihkan
                                {result.examTitle ? ` untuk ujian "${result.examTitle}"` : ''}.
                                {' '}Nilai sementara: {result.newTotalScore}.
                            </span>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={!file || isSubmitting}
                        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                    >
                        <RotateCcw className="size-4" />
                        {isSubmitting ? 'Memulihkan...' : 'Restore Jawaban'}
                    </button>
                </form>
            </div>
        </div>
    );
}
