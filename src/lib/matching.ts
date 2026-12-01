import { QuestionOption } from '@/lib/api';

export function getMatchingSide(option: QuestionOption): 'left' | 'right' | null {
    const side = option.metadata?.side;
    if (side === 'left' || side === 'right') return side;

    const keySide = option.option_key.match(/^[LR]/i)?.[0].toLowerCase();
    if (keySide === 'l') return 'left';
    if (keySide === 'r') return 'right';

    return Number.isInteger(option.order)
        ? option.order % 2 === 0 ? 'left' : 'right'
        : null;
}
