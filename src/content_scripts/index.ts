import browser from 'webextension-polyfill';

import { ReconnectingClient } from '../MessageManager';
import { isTargetLang } from '../phonetics';
import type {
    ConvertBatchRequest,
    ConvertItem,
    ConvertRequest,
    FormatBatchRequest,
    FormattedSlot,
    NotationMode,
} from '../types';
import { normalizeNotation, normalizeRubySize } from '../types';
import './index.css';

interface RpcHandlers {
    convert(req: ConvertRequest): ConvertItem[];
    convertBatch(req: ConvertBatchRequest): ConvertItem[][];
    formatBatch(req: FormatBatchRequest): Record<string, FormattedSlot>;
}

function hasHanChar(s: string): boolean {
    return /[\p{Unified_Ideograph}\u3006\u3007]/u.test(s);
}

let currentNotation: NotationMode = 'hpp';
let currentNlFuzzy = false;
let rerenderVersion = 0;

/**
 * Populate an `<rt>` element strictly with `data-*` attributes so initial,
 * final, tone, and Chao contour marks render via CSS pseudo-elements with zero
 * selectable text nodes inside `<rt>` (clean copy/paste).
 */
function applySlotToRt(rt: HTMLElement, finalSpan: HTMLElement, slot: FormattedSlot, notation: NotationMode): void {
    rt.lang = notation === 'ipa_value' ? 'hak-Latn-fonipa' : 'hak-Latn';
    rt.dataset['hpp'] = slot.hpp;

    if (slot.initial) {
        rt.dataset['i'] = slot.initial;
    } else {
        delete rt.dataset['i'];
    }

    finalSpan.dataset['f'] = slot.final;

    if (slot.tone) {
        rt.dataset['t'] = slot.tone;
    } else {
        delete rt.dataset['t'];
    }

    if (slot.huiyangTone) {
        rt.dataset['ht'] = slot.huiyangTone;
        rt.dataset['reg'] = slot.reg;
    } else {
        delete rt.dataset['ht'];
        delete rt.dataset['reg'];
    }

    if (slot.toneStyle && slot.toneStyle !== 'num') {
        rt.dataset['tStyle'] = slot.toneStyle;
    } else {
        delete rt.dataset['tStyle'];
    }

    if (slot.displayLen >= 6) {
        rt.dataset['width'] = 'long';
    } else if (slot.displayLen === 5) {
        rt.dataset['width'] = 'mid';
    } else {
        delete rt.dataset['width'];
    }
}

function makeRuby(ch: string, slot: FormattedSlot, isLightText: boolean, notation: NotationMode): Element {
    const ruby = document.createElement('ruby');
    ruby.classList.add('inject-hakka');
    if (isLightText) {
        ruby.dataset['lightText'] = '1';
    }
    ruby.textContent = ch;

    const rt = document.createElement('rt');
    const finalSpan = document.createElement('span');
    applySlotToRt(rt, finalSpan, slot, notation);
    rt.appendChild(finalSpan);
    ruby.appendChild(rt);

    return ruby;
}

const IGNORED_SELECTOR = 'ruby, option, textarea, script, style, noscript, title, svg, math, template';
const STRUCTURAL_PARENT_DISPLAY_RE = /(?:^|-)flex$|(?:^|-)grid$|(?:^|-)box$/;
const HAKKA_RUBY_FONT_RE = /hakka[-_\s]*(?:visual|ruby|pinyin)|jyutping/i;
const BATCH_SIZE = 64;

function isIgnoredElement(element: Element | null): boolean {
    if (!element) {
        return true;
    }
    if (element.closest(IGNORED_SELECTOR) !== null) {
        return true;
    }
    return element instanceof HTMLElement && element.isContentEditable;
}

function isSelfInjectedNode(node: Node): boolean {
    if (node.nodeType !== Node.ELEMENT_NODE) {
        return false;
    }
    const el = node as Element;
    return el.matches('ruby.inject-hakka, span.inject-hakka-group');
}

function isLightCssColor(color: string): boolean {
    const rgbMatch = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (rgbMatch) {
        const r = Number(rgbMatch[1]) / 255;
        const g = Number(rgbMatch[2]) / 255;
        const b = Number(rgbMatch[3]) / 255;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
    }
    const okMatch = color.match(/ok(?:lab|lch)\(\s*([\d.]+)(%?)/i);
    if (okMatch) {
        const l = okMatch[2] === '%' ? Number(okMatch[1]) / 100 : Number(okMatch[1]);
        return l > 0.65;
    }
    const labMatch = color.match(/(?:^|[^k])(?:lab|lch)\(\s*([\d.]+)(%?)/i);
    if (labMatch) {
        return Number(labMatch[1]) > 62;
    }
    const colorFnMatch = color.match(/color\(\s*[a-z0-9-]+\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
    if (colorFnMatch) {
        const r = Number(colorFnMatch[1]);
        const g = Number(colorFnMatch[2]);
        const b = Number(colorFnMatch[3]);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
    }
    return false;
}

interface ParentStyleInfo {
    skipFont: boolean;
    needsWrap: boolean;
    isLightText: boolean;
}

function inspectParentStyle(element: Element | null): ParentStyleInfo {
    if (!element) {
        return { skipFont: true, needsWrap: false, isLightText: false };
    }
    const style = getComputedStyle(element);
    const skipFont = HAKKA_RUBY_FONT_RE.test(style.fontFamily);
    const isLightText = isLightCssColor(style.color);

    let needsWrap = false;
    let cur: Element | null = element;
    let curDisplay = style.display;
    while (cur) {
        if (curDisplay === 'contents') {
            cur = cur.parentElement;
            curDisplay = cur ? getComputedStyle(cur).display : '';
            continue;
        }
        needsWrap = STRUCTURAL_PARENT_DISPLAY_RE.test(curDisplay);
        break;
    }

    return { skipFont, needsWrap, isLightText };
}

function getClosestLang(element: Element | null): string {
    return (element?.closest('[lang]:not([lang=""])') as HTMLElement | null)?.lang || '';
}

interface QueuedEntry {
    node: Node;
    text: string;
    initialParent: Element;
    initialStyle: ParentStyleInfo;
}

const rpc = new ReconnectingClient<RpcHandlers>();
const pendingNodes = new WeakMap<Node, string>();
let queuedEntries: QueuedEntry[] = [];
let flushScheduled = false;

const mo = new MutationObserver(changes => {
    for (const change of changes) {
        if (change.type === 'characterData') {
            const target = change.target;
            forEachText(target, queueConvert, getClosestLang(target.parentElement));
        } else {
            for (const node of change.addedNodes) {
                if (isSelfInjectedNode(node)) {
                    continue;
                }
                const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
                forEachText(node, queueConvert, getClosestLang(element));
            }
        }
    }
});

function forEachText(node: Node, callback: (node: Node) => void, lang = '', ignoreLang = false) {
    if (node.nodeType === Node.TEXT_NODE) {
        if ((!ignoreLang && !isTargetLang(lang)) || isIgnoredElement(node.parentElement)) {
            return;
        }
        if (hasHanChar(node.nodeValue || '')) {
            callback(node);
        }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as Element;
        if (isSelfInjectedNode(element) || isIgnoredElement(element)) {
            return;
        }
        const effectiveLang = (element as HTMLElement).lang || lang;
        if (!ignoreLang && !isTargetLang(effectiveLang)) {
            return;
        }
        for (const child of element.childNodes) {
            forEachText(child, callback, effectiveLang, ignoreLang);
        }
    }
}

function queueConvert(node: Node): void {
    const text = node.nodeValue || '';
    if (!text || pendingNodes.get(node) === text) {
        return;
    }
    const initialParent = node.parentElement;
    if (!initialParent || isIgnoredElement(initialParent)) {
        return;
    }
    // Batch computed-style reads synchronously before any DOM writes to avoid layout thrashing.
    const initialStyle = inspectParentStyle(initialParent);
    if (initialStyle.skipFont) {
        return;
    }
    pendingNodes.set(node, text);
    queuedEntries.push({ node, text, initialParent, initialStyle });

    if (!flushScheduled) {
        flushScheduled = true;
        queueMicrotask(flushQueue);
    }
}

async function processBatch(batch: QueuedEntry[]): Promise<void> {
    const reqNotation = currentNotation;
    const reqNlFuzzy = currentNlFuzzy;
    try {
        let batchResults = await rpc.sendMessage('convertBatch', {
            texts: batch.map(entry => entry.text),
            notation: reqNotation,
            nlFuzzy: reqNlFuzzy,
        });

        // Re-format once if the user switched notation or nlFuzzy while the batch was in flight.
        if (reqNotation !== currentNotation || reqNlFuzzy !== currentNlFuzzy) {
            const hppSet = new Set<string>();
            for (const items of batchResults) {
                for (const [, slot] of items) {
                    if (slot) {
                        hppSet.add(slot.hpp);
                    }
                }
            }
            if (hppSet.size > 0) {
                const map = await rpc.sendMessage('formatBatch', {
                    hpps: Array.from(hppSet),
                    notation: currentNotation,
                    nlFuzzy: currentNlFuzzy,
                });
                batchResults = batchResults.map(items =>
                    items.map(([ch, slot]) => [ch, slot ? map[slot.hpp] ?? slot : null]),
                );
            }
        }

        const activeNotation = currentNotation;
        for (let idx = 0; idx < batch.length; idx++) {
            const entry = batch[idx]!;
            const conversionResults = batchResults[idx];
            if (
                !conversionResults ||
                pendingNodes.get(entry.node) !== entry.text ||
                !entry.node.isConnected ||
                entry.node.nodeValue !== entry.text
            ) {
                continue;
            }
            const currentParent = entry.node.parentElement;
            if (isIgnoredElement(currentParent)) {
                continue;
            }
            const styleInfo =
                currentParent === entry.initialParent ? entry.initialStyle : inspectParentStyle(currentParent);
            if (styleInfo.skipFont) {
                continue;
            }

            let container: DocumentFragment | HTMLSpanElement;
            if (styleInfo.needsWrap) {
                const group = document.createElement('span');
                group.classList.add('inject-hakka-group');
                container = group;
            } else {
                container = document.createDocumentFragment();
            }
            for (const [ch, slot] of conversionResults) {
                if (slot === null) {
                    container.appendChild(document.createTextNode(ch));
                } else {
                    container.appendChild(makeRuby(ch, slot, styleInfo.isLightText, activeNotation));
                }
            }
            entry.node.parentNode?.replaceChild(container, entry.node);
        }
    } catch {
        // Ignore transient messaging errors when extension reloads or tab unloads.
    } finally {
        for (const entry of batch) {
            if (pendingNodes.get(entry.node) === entry.text) {
                pendingNodes.delete(entry.node);
            }
        }
    }
}

function flushQueue(): void {
    flushScheduled = false;
    if (queuedEntries.length === 0) {
        return;
    }
    const snapshot = queuedEntries;
    queuedEntries = [];
    for (let i = 0; i < snapshot.length; i += BATCH_SIZE) {
        void processBatch(snapshot.slice(i, i + BATCH_SIZE));
    }
}

async function rerenderExistingRubies(): Promise<void> {
    const myVersion = ++rerenderVersion;
    const rts = Array.from(document.querySelectorAll<HTMLElement>('ruby.inject-hakka > rt[data-hpp]'));
    if (rts.length === 0) {
        return;
    }
    const uniqueHpps = Array.from(
        new Set(rts.map(rt => rt.dataset['hpp']).filter((h): h is string => Boolean(h))),
    );
    if (uniqueHpps.length === 0) {
        return;
    }
    const reqNotation = currentNotation;
    const reqNlFuzzy = currentNlFuzzy;
    try {
        const slotMap = await rpc.sendMessage('formatBatch', {
            hpps: uniqueHpps,
            notation: reqNotation,
            nlFuzzy: reqNlFuzzy,
        });
        if (myVersion !== rerenderVersion) {
            return;
        }
        for (const rt of rts) {
            const hpp = rt.dataset['hpp'];
            if (!hpp) {
                continue;
            }
            const slot = slotMap[hpp];
            const finalSpan = rt.firstElementChild as HTMLElement | null;
            if (slot && finalSpan) {
                applySlotToRt(rt, finalSpan, slot, reqNotation);
            }
        }
    } catch {
        // Ignore transient messaging errors.
    }
}

let initialized = false;
let resolveSettingsReady!: () => void;
const settingsReady = new Promise<void>(resolve => {
    resolveSettingsReady = resolve;
});

function init(): void {
    if (initialized || !document.body) {
        return;
    }
    initialized = true;
    forEachText(document.body, queueConvert, document.body.lang || document.documentElement.lang);
    mo.observe(document.body, {
        characterData: true,
        childList: true,
        subtree: true,
    });
}

function collectRangeTextNodes(range: Range): Text[] {
    if (range.collapsed) {
        return [];
    }
    const { startContainer, startOffset, endContainer, endOffset, commonAncestorContainer } = range;

    if (startContainer === endContainer && startContainer.nodeType === Node.TEXT_NODE) {
        const textNode = startContainer as Text;
        if (isIgnoredElement(textNode.parentElement) || startOffset >= endOffset || startOffset >= textNode.data.length) {
            return [];
        }
        if (endOffset < textNode.data.length) {
            textNode.splitText(endOffset);
        }
        const target = startOffset > 0 ? textNode.splitText(startOffset) : textNode;
        return [target];
    }

    const walker = document.createTreeWalker(commonAncestorContainer, NodeFilter.SHOW_TEXT);
    const rawNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
        const textNode = current as Text;
        if (
            !isIgnoredElement(textNode.parentElement) &&
            range.intersectsNode(textNode) &&
            !(textNode === startContainer && startOffset >= textNode.data.length) &&
            !(textNode === endContainer && endOffset === 0)
        ) {
            rawNodes.push(textNode);
        }
        current = walker.nextNode();
    }

    const targets: Text[] = [];
    for (const node of rawNodes) {
        let target = node;
        if (node === endContainer && endOffset < node.data.length) {
            node.splitText(endOffset);
        }
        if (node === startContainer && startOffset > 0) {
            target = node.splitText(startOffset);
        }
        targets.push(target);
    }
    return targets;
}

async function injectSelection(): Promise<void> {
    await settingsReady;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        return;
    }
    const ranges: Range[] = [];
    for (let idx = 0; idx < selection.rangeCount; idx++) {
        const range = selection.getRangeAt(idx);
        if (!range.collapsed) {
            ranges.push(range.cloneRange());
        }
    }
    if (ranges.length === 0) {
        return;
    }

    document.documentElement.classList.remove('inject-hakka-hidden');
    const targets: Text[] = [];
    for (const range of ranges) {
        targets.push(...collectRangeTextNodes(range));
    }
    selection.removeAllRanges();

    // Respect explicit user selection even if the host page declares a non-target lang tag.
    for (const textNode of targets) {
        forEachText(textNode, queueConvert, getClosestLang(textNode.parentElement), true);
    }
}

browser.runtime.onMessage.addListener((msg: unknown) => {
    if (typeof msg === 'object' && msg && 'name' in msg) {
        if (msg.name === 'do-inject-hakka') {
            void settingsReady.then(() => {
                document.documentElement.classList.remove('inject-hakka-hidden');
                init();
            });
        } else if (msg.name === 'do-inject-hakka-selection') {
            void injectSelection();
        } else if (msg.name === 'toggle-hakka') {
            void settingsReady.then(() => {
                if (!initialized) {
                    document.documentElement.classList.remove('inject-hakka-hidden');
                    init();
                } else {
                    document.documentElement.classList.toggle('inject-hakka-hidden');
                }
            });
        }
    }
    return undefined;
});

function applyRubySize(value: unknown) {
    document.documentElement.dataset['injectHakkaSize'] = normalizeRubySize(value);
}

function applyColorMode(value: unknown) {
    document.documentElement.dataset['injectHakkaColor'] = value === false ? 'off' : 'on';
}

function applyContourMode(value: unknown) {
    document.documentElement.dataset['injectHakkaContour'] = value === true ? 'on' : 'off';
}

browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') {
        return;
    }
    if ('rubySize' in changes) {
        applyRubySize(changes['rubySize']?.newValue);
    }
    if ('colorEnabled' in changes) {
        applyColorMode(changes['colorEnabled']?.newValue);
    }
    if ('contourEnabled' in changes) {
        applyContourMode(changes['contourEnabled']?.newValue);
    }
    let needsRerender = false;
    if ('notation' in changes) {
        const next = normalizeNotation(changes['notation']?.newValue);
        if (next !== currentNotation) {
            currentNotation = next;
            needsRerender = true;
        }
    }
    if ('nlFuzzy' in changes) {
        const next = changes['nlFuzzy']?.newValue === true;
        if (next !== currentNlFuzzy) {
            currentNlFuzzy = next;
            needsRerender = true;
        }
    }
    if (needsRerender) {
        void rerenderExistingRubies();
    }
});

async function autoInit(): Promise<void> {
    try {
        const storage = await browser.storage.local.get([
            'enabled',
            'contourEnabled',
            'rubySize',
            'colorEnabled',
            'notation',
            'nlFuzzy',
        ]);
        currentNotation = normalizeNotation(storage['notation']);
        currentNlFuzzy = storage['nlFuzzy'] === true;
        applyContourMode(storage['contourEnabled']);
        applyRubySize(storage['rubySize']);
        applyColorMode(storage['colorEnabled']);
        resolveSettingsReady();
        if (storage['enabled'] !== false) {
            init();
        }
    } catch {
        resolveSettingsReady();
    }
}

void autoInit();
