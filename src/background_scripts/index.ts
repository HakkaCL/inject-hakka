import browser from 'webextension-polyfill';
import { getHakkaList } from 'to-hakka';

import MessageManager from '../MessageManager';
import { formatSyllableSlot } from '../phonetics';
import type {
    ConvertBatchRequest,
    ConvertItem,
    ConvertRequest,
    FormatBatchRequest,
    FormattedSlot,
} from '../types';

interface RpcHandlers {
    convert(req: ConvertRequest): ConvertItem[];
    convertBatch(req: ConvertBatchRequest): ConvertItem[][];
    formatBatch(req: FormatBatchRequest): Record<string, FormattedSlot>;
}

function handleConvert(req: ConvertRequest): ConvertItem[] {
    const pairs = getHakkaList(req.text);
    return pairs.map(([ch, hpp]) => [ch, hpp ? formatSyllableSlot(hpp, req.notation, req.nlFuzzy) : null]);
}

function handleConvertBatch(req: ConvertBatchRequest): ConvertItem[][] {
    return req.texts.map(text => {
        const pairs = getHakkaList(text);
        return pairs.map(([ch, hpp]) => [ch, hpp ? formatSyllableSlot(hpp, req.notation, req.nlFuzzy) : null]);
    });
}

function handleFormatBatch(req: FormatBatchRequest): Record<string, FormattedSlot> {
    const out: Record<string, FormattedSlot> = {};
    for (const hpp of req.hpps) {
        if (!(hpp in out)) {
            out[hpp] = formatSyllableSlot(hpp, req.notation, req.nlFuzzy);
        }
    }
    return out;
}

/* Communicate with content scripts */

browser.runtime.onConnect.addListener(port => {
    const mm = new MessageManager<RpcHandlers>(port);
    mm.registerHandler('convert', handleConvert);
    mm.registerHandler('convertBatch', handleConvertBatch);
    mm.registerHandler('formatBatch', handleFormatBatch);
});

/* Context Menu */

async function setupContextMenu() {
    await browser.contextMenus.removeAll();
    browser.contextMenus.create({
        id: 'do-inject-hakka',
        title: browser.i18n.getMessage('contextMenuItemDoInjectHakka'),
        contexts: ['selection', 'page'],
    });
}

browser.runtime.onInstalled.addListener(() => {
    setupContextMenu().catch(() => {});
});

browser.runtime.onStartup.addListener(() => {
    setupContextMenu().catch(() => {});
});

browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== 'do-inject-hakka' || tab?.id === undefined) {
        return;
    }
    if (info.selectionText) {
        const options = info.frameId !== undefined ? { frameId: info.frameId } : undefined;
        browser.tabs.sendMessage(tab.id, { name: 'do-inject-hakka-selection' }, options).catch(() => {});
    } else {
        browser.tabs.sendMessage(tab.id, { name: 'do-inject-hakka' }).catch(() => {});
    }
});

/* Keyboard Shortcut */

browser.commands.onCommand.addListener(async command => {
    if (command === 'toggle-hakka') {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (tab?.id !== undefined) {
            browser.tabs.sendMessage(tab.id, { name: 'toggle-hakka' }).catch(() => {});
        }
    }
});
