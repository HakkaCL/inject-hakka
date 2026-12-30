import { formatSyllable, parseSyllable } from '@hakkacl/hakka';

import type { FormattedSlot, NotationMode, ToneRegister, ToneStyle } from './types';

/**
 * Standard Huiyang high-pitch tone group:
 *   1 (44, 陰平), 5 (53, 去聲), 8 (5, 陽入).
 * Low-pitch tone group:
 *   2 (11, 陽平), 3 (31, 上聲), 7 (1, 陰入).
 */
const HIGH_TONES = new Set(['1', '5', '8']);

const HPP_TO_IPA_ONSET: Readonly<Record<string, string>> = {
    '': '',
    "'": 'ʔ',
    b: 'p',
    p: 'pʰ',
    m: 'm',
    f: 'f',
    v: 'v',
    d: 't',
    t: 'tʰ',
    n: 'n',
    l: 'l',
    g: 'k',
    k: 'kʰ',
    ng: 'ŋ',
    h: 'h',
    z: 'ts',
    c: 'tsʰ',
    s: 's',
};

const GD_ONSET_RE = /^(ng|[bpmfvdtnlgkhzcsjqx])(?=[aeiouê]|m[1-6]|ng[1-6])/;
const SUP_DIGITS_RE = /([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/;
const HPP_DIACRITIC_RE = /([ˇˋ^])$/;
const GD_TONE_RE = /([1-6])$/;

const SLOT_CACHE_MAX = 4000;
const slotCache = new Map<string, FormattedSlot>();

/**
 * Return false for Japanese, Korean, and Vietnamese lang tags so Han characters
 * inside those scripts are not auto-annotated with Hakka readings.
 */
export function isTargetLang(locale: string): boolean {
    const trimmed = locale.trim().toLowerCase();
    if (!trimmed) {
        return true;
    }
    const [lang] = trimmed.split(/[-_]/, 1);
    return lang !== 'ja' && lang !== 'ko' && lang !== 'vi';
}

export function getToneRegister(toneClass: string): ToneRegister {
    return HIGH_TONES.has(toneClass) ? 'high' : 'low';
}

/**
 * One-way `n- → l-` merger (preserving `ng-` and syllabic `n`).
 */
export function applyNlFuzzy(syllable: string): string {
    const s = syllable.trim();
    if (!s) {
        return s;
    }
    if (s.startsWith('n') && !s.startsWith('ng') && !/^n[\d*]*$/.test(s)) {
        return 'l' + s.slice(1);
    }
    return s;
}

function codePointCount(s: string): number {
    let n = 0;
    for (const _ of s) {
        n += 1;
    }
    return n;
}

function fallbackSlot(rawHpp: string, text: string): FormattedSlot {
    return {
        hpp: rawHpp,
        initial: '',
        final: text,
        tone: '',
        huiyangTone: '',
        reg: 'low',
        displayLen: codePointCount(text),
    };
}

/**
 * Format a canonical Standard Huiyang H++ syllable into a color-coded ruby slot
 * while preserving the original (pre-`nlFuzzy`) `hpp` string for live re-rendering.
 */
export function formatSyllableSlot(rawHpp: string, notation: NotationMode, nlFuzzy = false): FormattedSlot {
    const canonical = rawHpp.trim();
    if (!canonical) {
        return fallbackSlot(canonical, '');
    }

    const cacheKey = `${notation}|${nlFuzzy ? 1 : 0}|${canonical}`;
    const cached = slotCache.get(cacheKey);
    if (cached) {
        return cached;
    }

    const effective = nlFuzzy ? applyNlFuzzy(canonical) : canonical;
    let parsed;
    try {
        parsed = parseSyllable(effective, 'hpp', 'huiyang');
    } catch {
        return fallbackSlot(canonical, effective);
    }

    const huiyangTone = parsed.tone;
    const reg = getToneRegister(huiyangTone);

    let initial = '';
    let finalPart = '';
    let tone = '';
    let toneStyle: ToneStyle | undefined;

    try {
        if (notation === 'hpp') {
            initial = parsed.onset;
            finalPart = parsed.final;
            tone = parsed.tone;
        } else if (notation === 'hpp_diacritic') {
            const formatted = formatSyllable(parsed, 'hpp_diacritic', 'huiyang');
            const toneMatch = HPP_DIACRITIC_RE.exec(formatted);
            tone = toneMatch ? toneMatch[1] ?? '' : '';
            if (tone) {
                toneStyle = 'diac';
            }
            const body = tone ? formatted.slice(0, -tone.length) : formatted;
            if (parsed.onset && body.startsWith(parsed.onset)) {
                initial = parsed.onset;
                finalPart = body.slice(initial.length);
            } else {
                initial = '';
                finalPart = body;
            }
        } else if (notation === 'gd') {
            const formatted = formatSyllable(parsed, 'gd', 'huiyang');
            const toneMatch = GD_TONE_RE.exec(formatted);
            tone = toneMatch ? toneMatch[1] ?? '' : '';
            const body = tone ? formatted.slice(0, -tone.length) : formatted;
            const onsetMatch = GD_ONSET_RE.exec(body);
            initial = onsetMatch ? onsetMatch[1] ?? '' : '';
            finalPart = body.slice(initial.length);
        } else if (notation === 'hkilang') {
            const formatted = formatSyllable(parsed, 'hkilang', 'huiyang');
            if (parsed.onset && formatted.startsWith(parsed.onset)) {
                initial = parsed.onset;
                finalPart = formatted.slice(initial.length);
            } else {
                initial = '';
                finalPart = formatted;
            }
            tone = '';
        } else if (notation === 'ipa_value') {
            const formatted = formatSyllable(parsed, 'ipa_value', 'huiyang');
            const toneMatch = SUP_DIGITS_RE.exec(formatted);
            tone = toneMatch ? toneMatch[1] ?? '' : '';
            if (tone) {
                toneStyle = 'sup';
            }
            const body = tone ? formatted.slice(0, -tone.length) : formatted;
            const expectedOnset = HPP_TO_IPA_ONSET[parsed.onset] ?? '';
            if (expectedOnset && body.startsWith(expectedOnset)) {
                initial = expectedOnset;
                finalPart = body.slice(expectedOnset.length);
            } else {
                initial = '';
                finalPart = body;
            }
        }
    } catch {
        return fallbackSlot(canonical, effective);
    }

    const displayLen = codePointCount(initial + finalPart + tone);
    const slot: FormattedSlot = {
        hpp: canonical,
        initial,
        final: finalPart,
        tone,
        huiyangTone,
        reg,
        displayLen,
    };
    if (toneStyle) {
        slot.toneStyle = toneStyle;
    }

    if (slotCache.size >= SLOT_CACHE_MAX) {
        slotCache.clear();
    }
    slotCache.set(cacheKey, slot);
    return slot;
}
