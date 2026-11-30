import { motion, AnimatePresence } from 'framer-motion';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    children: React.ReactNode;
    className?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
}

const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    '2xl': 'max-w-5xl',
    '3xl': 'max-w-6xl',
    '4xl': 'max-w-7xl',
};

export default function Modal({ isOpen, onClose, title, children, className = '', size = 'md' }: ModalProps) {
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <>
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/50 z-50 backdrop-blur-sm"
                        style={{ WebkitBackdropFilter: 'blur(4px)' }}
                        onClick={onClose}
                    />
                    <div
                        className="fixed inset-0 z-[51] flex items-center justify-center p-4 pointer-events-none"
                        style={{ height: '100dvh', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className={`bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full ${sizeClasses[size]} overflow-hidden pointer-events-auto border border-slate-200 dark:border-slate-800 ${className}`}
                        >
                            {title && (
                                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                    <h3 className="font-bold text-lg text-slate-900 dark:text-white">{title}</h3>
                                    <button
                                        onClick={onClose}
                                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition-colors"
                                    >
                                        <X className="size-5" />
                                    </button>
                                </div>
                            )}
                            <div
                                className="p-6 overflow-y-auto custom-scrollbar"
                                style={{ maxHeight: 'calc(100dvh - 8rem)' }}
                            >
                                {children}
                            </div>
                        </motion.div>
                    </div>
                </>
            )}
        </AnimatePresence>,
        document.body
    );
}
