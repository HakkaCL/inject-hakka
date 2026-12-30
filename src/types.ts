export type RubySize = 'sm' | 'md' | 'lg';

export type NotationMode = 'hpp' | 'hpp_diacritic' | 'gd' | 'hkilang' | 'ipa_value';

export type ToneRegister = 'high' | 'low';

export type ToneStyle = 'num' | 'sup' | 'diac';

export interface FormattedSlot {
    /** Canonical Standard Huiyang H++ spelling (before `nlFuzzy`). */
    hpp: string;
    initial: string;
    final: string;
    tone: string;
    /** Underlying Huiyang tone class: `'1' | '2' | '3' | '5' | '7' | '8'` (or `''`). */
    huiyangTone: string;
    /** Pitch-height register: high = `1 (44), 5 (53), 8 (5)`; low = `2 (11), 3 (31), 7 (1)`. */
    reg: ToneRegister;
    /** Character count used for optical tightening of long syllables. */
    displayLen: number;
    /**
     * Rendering class for `tone`:
     * - `'sup'`: Unicode superscript pitch digits (IPA value mode)
     * - `'diac'`: trailing H++ tone diacritic (`ˇ`, `ˋ`, `^`)
     * - omitted / `'num'`: plain ASCII tone digit
     */
    toneStyle?: ToneStyle;
}

export type ConvertItem = [char: string, slot: FormattedSlot | null];

export interface ConvertRequest {
    text: string;
    notation: NotationMode;
    nlFuzzy: boolean;
}

export interface ConvertBatchRequest {
    texts: string[];
    notation: NotationMode;
    nlFuzzy: boolean;
}

export interface FormatBatchRequest {
    hpps: string[];
    notation: NotationMode;
    nlFuzzy: boolean;
}

export interface ExtensionSettings {
    enabled: boolean;
    contourEnabled: boolean;
    rubySize: RubySize;
    colorEnabled: boolean;
    notation: NotationMode;
    nlFuzzy: boolean;
}

export const DEFAULT_SETTINGS: Readonly<ExtensionSettings> = {
    enabled: true,
    contourEnabled: false,
    rubySize: 'md',
    colorEnabled: true,
    notation: 'hpp',
    nlFuzzy: false,
};

export const NOTATION_MODES: readonly NotationMode[] = ['hpp', 'hpp_diacritic', 'gd', 'hkilang', 'ipa_value'];

export function normalizeRubySize(value: unknown): RubySize {
    return value === 'sm' || value === 'lg' ? value : 'md';
}

export function normalizeNotation(value: unknown): NotationMode {
    if (
        value === 'hpp' ||
        value === 'hpp_diacritic' ||
        value === 'gd' ||
        value === 'hkilang' ||
        value === 'ipa_value'
    ) {
        return value;
    }
    return 'hpp';
}
