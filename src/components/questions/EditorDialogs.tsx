import { useEditorStore } from '@/store/useEditorStore';
import MathDialog from './MathDialog';
import ArabicDialog from './ArabicDialog';
import JavaneseDialog from './JavaneseDialog';
import type { Editor } from '@tiptap/react';

interface EditorDialogsProps {
    editor: Editor;
}

export default function EditorDialogs({ editor }: EditorDialogsProps) {
    const {
        activeEditor,
        isMathDialogOpen,
        setIsMathDialogOpen,
        isArabicDialogOpen,
        setIsArabicDialogOpen,
        isJavaneseDialogOpen,
        setIsJavaneseDialogOpen
    } = useEditorStore();

    if (activeEditor !== editor) return null;

    const handleMathConfirm = (latex: string) => {
        const { state } = editor;
        const { from } = state.selection;
        const node = state.doc.nodeAt(from);

        if (node && node.type.name === 'math') {
            editor.chain().focus().updateMath({ latex }).run();
        } else {
            editor.chain().focus().setMath({ latex }).run();
        }
    };

    const handleArabicConfirm = (text: string) => {
        const { state } = editor;
        const { from } = state.selection;
        const node = state.doc.nodeAt(from);

        if (node && node.type.name === 'arabic') {
            editor.chain().focus().updateArabic({ text }).run();
        } else {
            editor.chain().focus().setArabic({ text }).run();
        }
    };

    const handleJavaneseConfirm = (text: string) => {
        const { state } = editor;
        const { from } = state.selection;
        const node = state.doc.nodeAt(from);

        if (node && node.type.name === 'javanese') {
            editor.chain().focus().updateJavanese({ text }).run();
        } else {
            editor.chain().focus().setJavanese({ text }).run();
        }
    };

    const currentMathLatex = editor.isActive('math')
        ? editor.getAttributes('math').latex
        : '';

    const currentArabicText = editor.isActive('arabic')
        ? editor.getAttributes('arabic').text
        : '';

    const currentJavaneseText = editor.isActive('javanese')
        ? editor.getAttributes('javanese').text
        : '';

    return (
        <>
            <MathDialog
                isOpen={isMathDialogOpen}
                onClose={() => setIsMathDialogOpen(false)}
                initialValue={currentMathLatex}
                onConfirm={handleMathConfirm}
            />
            <ArabicDialog
                isOpen={isArabicDialogOpen}
                onClose={() => setIsArabicDialogOpen(false)}
                initialValue={currentArabicText}
                onConfirm={handleArabicConfirm}
            />
            <JavaneseDialog
                isOpen={isJavaneseDialogOpen}
                onClose={() => setIsJavaneseDialogOpen(false)}
                initialValue={currentJavaneseText}
                onConfirm={handleJavaneseConfirm}
            />
        </>
    );
}
