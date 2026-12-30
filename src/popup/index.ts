import browser from 'webextension-polyfill';

import { formatSyllableSlot } from '../phonetics';
import type { NotationMode, RubySize } from '../types';
import { normalizeNotation, normalizeRubySize } from '../types';
import './index.css';

const i = browser.i18n.getMessage;

const autoInjectRow = document.getElementById('auto-inject') as HTMLDivElement;
const autoInjectNativeText = document.getElementById('auto-inject-native-text') as HTMLDivElement;
const autoInjectCheckbox = document.getElementById('auto-inject-checkbox') as HTMLInputElement;
const autoInjectRts = Array.from(autoInjectRow.querySelectorAll('rt'));

const contourDisplayPanel = document.getElementById('contour-display') as HTMLDivElement;
const contourDisplayNativeText = document.getElementById('contour-display-native-text') as HTMLDivElement;
const tonePlainRadio = document.getElementById('tone-plain-radio') as HTMLInputElement;
const toneContourRadio = document.getElementById('tone-contour-radio') as HTMLInputElement;
const tonePlainSwatch = document.getElementById('tone-plain-swatch') as HTMLSpanElement;
const toneContourSwatch = document.getElementById('tone-contour-swatch') as HTMLSpanElement;
const contourDisplayRts = Array.from(contourDisplayPanel.querySelectorAll('rt'));

const rubySizePanel = document.getElementById('ruby-size') as HTMLDivElement;
const rubySizeNativeText = document.getElementById('ruby-size-native-text') as HTMLDivElement;
const sizeSmRadio = document.getElementById('size-sm-radio') as HTMLInputElement;
const sizeMdRadio = document.getElementById('size-md-radio') as HTMLInputElement;
const sizeLgRadio = document.getElementById('size-lg-radio') as HTMLInputElement;
const rubySizeRts = Array.from(rubySizePanel.querySelectorAll('rt'));

const colorModePanel = document.getElementById('color-mode') as HTMLDivElement;
const colorModeNativeText = document.getElementById('color-mode-native-text') as HTMLDivElement;
const colorOffRadio = document.getElementById('color-off-radio') as HTMLInputElement;
const colorOnRadio = document.getElementById('color-on-radio') as HTMLInputElement;
const colorOffSwatch = document.getElementById('color-off-swatch') as HTMLSpanElement;
const colorOnSwatch = document.getElementById('color-on-swatch') as HTMLSpanElement;
const colorModeRts = Array.from(colorModePanel.querySelectorAll('rt'));

const notationModePanel = document.getElementById('notation-mode') as HTMLDivElement;
const notationModeNativeText = document.getElementById('notation-mode-native-text') as HTMLDivElement;
const notationSelect = document.getElementById('notation-select') as HTMLSelectElement;
const notationModeRts = Array.from(notationModePanel.querySelectorAll('rt'));

const optHpp = document.getElementById('opt-hpp') as HTMLOptionElement;
const optHppDiacritic = document.getElementById('opt-hpp-diacritic') as HTMLOptionElement;
const optGd = document.getElementById('opt-gd') as HTMLOptionElement;
const optHkilang = document.getElementById('opt-hkilang') as HTMLOptionElement;
const optIpaValue = document.getElementById('opt-ipa-value') as HTMLOptionElement;

const nlFuzzyPanel = document.getElementById('nl-fuzzy') as HTMLDivElement;
const nlFuzzyNativeText = document.getElementById('nl-fuzzy-native-text') as HTMLDivElement;
const nlFuzzyCheckbox = document.getElementById('nl-fuzzy-checkbox') as HTMLInputElement;
const nlFuzzyRts = Array.from(nlFuzzyPanel.querySelectorAll('rt'));

const refreshPrompt = document.getElementById('refresh-prompt') as HTMLDivElement;
const refreshPromptText = document.getElementById('refresh-prompt-text') as HTMLParagraphElement;
const refreshButton = document.getElementById('refresh-button') as HTMLButtonElement;
const refreshButtonText = document.getElementById('refresh-button-text') as HTMLSpanElement;

let initialEnabled = true;

function getSelectedRubySize(): RubySize {
    if (sizeSmRadio.checked) {
        return 'sm';
    }
    if (sizeLgRadio.checked) {
        return 'lg';
    }
    return 'md';
}

function getSelectedNotation(): NotationMode {
    return normalizeNotation(notationSelect.value);
}

function renderSlot(
    target: HTMLElement,
    rawHpp: string,
    notation: NotationMode,
    nlFuzzy: boolean,
    contourEnabled: boolean,
    colorize: boolean,
) {
    const slot = formatSyllableSlot(rawHpp, notation, nlFuzzy);
    const toneRegClass = slot.reg === 'high' ? 'hk-t--high' : 'hk-t--low';

    const frag = document.createDocumentFragment();
    if (slot.initial) {
        const sI = document.createElement('span');
        if (colorize) {
            sI.className = 'hk-i';
        }
        sI.textContent = slot.initial;
        frag.appendChild(sI);
    }

    const sF = document.createElement('span');
    if (colorize) {
        sF.className = 'hk-f';
    }
    sF.textContent = slot.final;
    frag.appendChild(sF);

    if (contourEnabled && slot.huiyangTone) {
        const sC = document.createElement('span');
        sC.className = colorize ? `hk-c hk-c--${slot.huiyangTone} ${toneRegClass}` : `hk-c hk-c--${slot.huiyangTone}`;
        sC.setAttribute('aria-hidden', 'true');
        frag.appendChild(sC);
    }

    if (slot.tone) {
        const sT = document.createElement('span');
        const baseToneClass = colorize ? `hk-t ${toneRegClass}` : 'hk-t';
        if (contourEnabled && slot.huiyangTone && (!slot.toneStyle || slot.toneStyle === 'num')) {
            sT.className = `${baseToneClass} hk-t--contour hk-t--t${slot.huiyangTone}`;
        } else {
            sT.className = baseToneClass;
        }
        sT.textContent = slot.tone;
        frag.appendChild(sT);
    }

    target.lang = notation === 'ipa_value' ? 'hak-Latn-fonipa' : 'hak-Latn';
    target.replaceChildren(frag);
}

function syncPreview() {
    const enabled = autoInjectCheckbox.checked;
    const contourEnabled = toneContourRadio.checked;
    const rubySize = getSelectedRubySize();
    const colorEnabled = colorOnRadio.checked;
    const notation = getSelectedNotation();
    const nlFuzzy = nlFuzzyCheckbox.checked;

    autoInjectRow.dataset['active'] = String(enabled);
    contourDisplayPanel.dataset['active'] = 'true';
    contourDisplayPanel.dataset['contour'] = String(contourEnabled);
    rubySizePanel.dataset['active'] = 'true';
    rubySizePanel.dataset['size'] = rubySize;
    colorModePanel.dataset['active'] = 'true';
    colorModePanel.dataset['color'] = colorEnabled ? 'on' : 'off';
    document.body.dataset['size'] = rubySize;
    document.body.dataset['color'] = colorEnabled ? 'on' : 'off';

    renderSlot(tonePlainSwatch, 'hag7', notation, nlFuzzy, false, false);
    renderSlot(toneContourSwatch, 'hag7', notation, nlFuzzy, true, false);
    renderSlot(colorOffSwatch, 'hag7', notation, nlFuzzy, contourEnabled, false);
    renderSlot(colorOnSwatch, 'hag7', notation, nlFuzzy, contourEnabled, true);

    for (const rt of autoInjectRts) {
        const hpp = rt.dataset['hpp'];
        if (hpp) {
            renderSlot(rt, hpp, notation, nlFuzzy, contourEnabled, colorEnabled);
        }
        rt.setAttribute('aria-hidden', String(!enabled));
    }

    for (const rt of [...contourDisplayRts, ...rubySizeRts, ...colorModeRts, ...notationModeRts, ...nlFuzzyRts]) {
        const hpp = rt.dataset['hpp'];
        if (hpp) {
            renderSlot(rt, hpp, notation, nlFuzzy, contourEnabled, colorEnabled);
        }
        rt.setAttribute('aria-hidden', 'false');
    }
}

function syncRefreshNotice() {
    const changed = autoInjectCheckbox.checked !== initialEnabled;
    refreshPrompt.dataset['visible'] = String(changed);
    refreshPrompt.setAttribute('aria-hidden', String(!changed));
    refreshButton.tabIndex = changed ? 0 : -1;
}

/* Initialize state */
(async () => {
    document.documentElement.lang = i('langCode') || 'en';
    autoInjectNativeText.textContent = i('popupCheckboxText');
    contourDisplayNativeText.textContent = i('popupContourCheckboxText');
    rubySizeNativeText.textContent = i('popupRubySizeText');
    colorModeNativeText.textContent = i('popupColorModeText');
    notationModeNativeText.textContent = i('popupNotationText');
    nlFuzzyNativeText.textContent = i('popupNlFuzzyText');
    refreshPromptText.textContent = i('refreshPromptText');
    refreshButtonText.textContent = i('refreshButtonText') || '刷新';

    optHpp.textContent = i('notationHpp') || optHpp.textContent;
    optHppDiacritic.textContent = i('notationHppDiacritic') || optHppDiacritic.textContent;
    optGd.textContent = i('notationGd') || optGd.textContent;
    optHkilang.textContent = i('notationHkilang') || optHkilang.textContent;
    optIpaValue.textContent = i('notationIpa') || optIpaValue.textContent;

    const storage = await browser.storage.local.get([
        'enabled',
        'contourEnabled',
        'rubySize',
        'colorEnabled',
        'notation',
        'nlFuzzy',
    ]);
    initialEnabled = storage['enabled'] !== false;
    const initialContourEnabled = storage['contourEnabled'] === true;
    const initialSize = normalizeRubySize(storage['rubySize']);
    const initialColorEnabled = storage['colorEnabled'] !== false;
    const initialNotation = normalizeNotation(storage['notation']);
    const initialNlFuzzy = storage['nlFuzzy'] === true;

    autoInjectCheckbox.checked = initialEnabled;
    tonePlainRadio.checked = !initialContourEnabled;
    toneContourRadio.checked = initialContourEnabled;
    sizeSmRadio.checked = initialSize === 'sm';
    sizeMdRadio.checked = initialSize === 'md';
    sizeLgRadio.checked = initialSize === 'lg';
    colorOffRadio.checked = !initialColorEnabled;
    colorOnRadio.checked = initialColorEnabled;
    notationSelect.value = initialNotation;
    nlFuzzyCheckbox.checked = initialNlFuzzy;
    syncPreview();

    requestAnimationFrame(() => {
        document.body.dataset['ready'] = 'true';
    });
})();

/* Handle state change */
autoInjectCheckbox.addEventListener('change', () => {
    void browser.storage.local.set({ enabled: autoInjectCheckbox.checked }).catch(() => {});
    syncPreview();
    syncRefreshNotice();
});

for (const radio of [tonePlainRadio, toneContourRadio]) {
    radio.addEventListener('change', () => {
        if (!radio.checked) {
            return;
        }
        void browser.storage.local.set({ contourEnabled: toneContourRadio.checked }).catch(() => {});
        syncPreview();
    });
}

for (const radio of [sizeSmRadio, sizeMdRadio, sizeLgRadio]) {
    radio.addEventListener('change', () => {
        if (!radio.checked) {
            return;
        }
        void browser.storage.local.set({ rubySize: getSelectedRubySize() }).catch(() => {});
        syncPreview();
    });
}

for (const radio of [colorOffRadio, colorOnRadio]) {
    radio.addEventListener('change', () => {
        if (!radio.checked) {
            return;
        }
        void browser.storage.local.set({ colorEnabled: colorOnRadio.checked }).catch(() => {});
        syncPreview();
    });
}

notationSelect.addEventListener('change', () => {
    void browser.storage.local.set({ notation: getSelectedNotation() }).catch(() => {});
    syncPreview();
});

nlFuzzyCheckbox.addEventListener('change', () => {
    void browser.storage.local.set({ nlFuzzy: nlFuzzyCheckbox.checked }).catch(() => {});
    syncPreview();
});

refreshButton.addEventListener('click', async () => {
    try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (tab?.id !== undefined) {
            await browser.tabs.reload(tab.id);
        }
    } catch {
        // Ignore restricted browser pages that cannot be reloaded.
    }
    initialEnabled = autoInjectCheckbox.checked;
    syncRefreshNotice();
    window.close();
});
