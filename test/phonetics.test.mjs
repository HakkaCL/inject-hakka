import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import esbuild from 'esbuild';
import { formatSyllable, parseSyllable } from '@hakkacl/hakka';
import { getHakkaList } from 'to-hakka';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Bundle src/phonetics.ts into an ESM module in memory via esbuild so tests run exact TS source.
const bundled = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/phonetics.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    target: 'es2020',
});
const phoneticsUrl = `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`;
const { applyNlFuzzy, formatSyllableSlot, getToneRegister, isTargetLang } = await import(phoneticsUrl);

const huiyangData = JSON.parse(readFileSync(path.join(ROOT, 'node_modules/to-hakka/data/huiyang.json'), 'utf8'));

function collectAllSyllables(data) {
    const syls = new Set();
    const add = s => {
        if (s && !/^\d+$/.test(s)) {
            syls.add(s);
        }
    };
    for (const v of Object.values(data.chars || {})) {
        for (const s of String(v).split('|')) {
            add(s);
        }
    }
    for (const v of Object.values(data.words || {})) {
        if (typeof v === 'string') {
            for (const w of v.split('|')) {
                for (const s of w.split(/\s+/)) {
                    add(s);
                }
            }
        } else if (Array.isArray(v)) {
            for (const item of v) {
                if (typeof item === 'string') {
                    for (const w of item.split('|')) {
                        for (const s of w.split(/\s+/)) {
                            add(s);
                        }
                    }
                }
            }
        }
    }
    return [...syls].sort();
}

const ALL_SYLLABLES = collectAllSyllables(huiyangData);
const NOTATIONS = ['hpp', 'hpp_diacritic', 'gd', 'hkilang', 'ipa_value'];
const VALID_TONES = new Set(['1', '2', '3', '5', '7', '8']);
const HIGH_TONES = new Set(['1', '5', '8']);

test('all Huiyang syllables split losslessly across all 5 notations and both nlFuzzy states', () => {
    assert.ok(ALL_SYLLABLES.length >= 1500, `Expected >=1500 syllables, got ${ALL_SYLLABLES.length}`);
    let checked = 0;

    for (const raw of ALL_SYLLABLES) {
        for (const nlFuzzy of [false, true]) {
            const eff = nlFuzzy ? applyNlFuzzy(raw) : raw;
            const parsed = parseSyllable(eff, 'hpp', 'huiyang');

            for (const notation of NOTATIONS) {
                const slot = formatSyllableSlot(raw, notation, nlFuzzy);
                assert.equal(slot.hpp, raw, `canonical hpp must be preserved for ${raw}`);
                assert.ok(VALID_TONES.has(slot.huiyangTone), `invalid tone ${slot.huiyangTone} for ${raw}`);
                assert.equal(slot.reg, HIGH_TONES.has(slot.huiyangTone) ? 'high' : 'low', `bad reg for ${raw}`);
                assert.equal(slot.reg, getToneRegister(slot.huiyangTone));

                const expected = formatSyllable(parsed, notation, 'huiyang');
                assert.equal(
                    slot.initial + slot.final + slot.tone,
                    expected,
                    `lossy split for ${raw} (${notation}, nlFuzzy=${nlFuzzy}): got [${slot.initial}|${slot.final}|${slot.tone}] vs ${expected}`,
                );
                assert.equal(slot.displayLen, Array.from(expected).length, `bad displayLen for ${expected}`);
                if (notation === 'ipa_value') {
                    assert.equal(slot.toneStyle, slot.tone.length > 0 ? 'sup' : undefined);
                } else if (notation === 'hpp_diacritic') {
                    assert.equal(slot.toneStyle, slot.tone.length > 0 ? 'diac' : undefined);
                } else {
                    assert.equal(slot.toneStyle, undefined);
                }
                checked += 1;
            }
        }
    }

    assert.equal(checked, ALL_SYLLABLES.length * 2 * NOTATIONS.length);
});

test('isTargetLang handles case-insensitive hyphen/underscore locale tags', () => {
    for (const skipped of ['ja', 'JA', 'ja-JP', 'ko', 'ko_KR', 'vi', 'vi-VN', '  JA-jp  ']) {
        assert.equal(isTargetLang(skipped), false, `expected ${skipped} to be skipped`);
    }
    for (const allowed of ['', 'zh', 'zh-HK', 'zh-TW', 'zh_CN', 'zh-Hant', 'hak', 'en', 'en-US']) {
        assert.equal(isTargetLang(allowed), true, `expected ${allowed} to be annotated`);
    }
});

test('formatSyllableSlot caches results and sets toneStyle accurately', () => {
    const first = formatSyllableSlot('hag7', 'ipa_value', false);
    const second = formatSyllableSlot('hag7', 'ipa_value', false);
    assert.strictEqual(first, second, 'repeated calls should hit slotCache');
    assert.equal(first.toneStyle, 'sup');

    const diac = formatSyllableSlot('hag7', 'hpp_diacritic', false);
    assert.equal(diac.toneStyle, 'diac');
    assert.equal(diac.tone, 'ˋ');

    const level1 = formatSyllableSlot('ga1', 'hpp_diacritic', false);
    assert.equal(level1.toneStyle, undefined);
    assert.equal(level1.tone, '');

    const hpp = formatSyllableSlot('hag7', 'hpp', false);
    assert.equal(hpp.toneStyle, undefined);
    const gd = formatSyllableSlot('hag7', 'gd', false);
    assert.equal(gd.toneStyle, undefined);
});

test('end-to-end G2P cases via to-hakka (Ext-B, simplified, nlFuzzy, syllabic consonants)', () => {
    assert.deepEqual(getHakkaList('𠊎係客家人'), [
        ['𠊎', 'ngai2'],
        ['係', 'he5'],
        ['客', 'hag7'],
        ['家', 'ga1'],
        ['人', 'ngin2'],
    ]);

    assert.deepEqual(getHakkaList('日头月光'), [
        ['日', 'ngid7'],
        ['头', 'teu2'],
        ['月', 'ngied8'],
        ['光', 'gong1'],
    ]);

    const naiNormal = formatSyllableSlot('nai2', 'hpp', false);
    const naiFuzzy = formatSyllableSlot('nai2', 'hpp', true);
    assert.equal(naiNormal.initial, 'n');
    assert.equal(naiFuzzy.initial, 'l');
    assert.equal(naiFuzzy.hpp, 'nai2');

    assert.equal(applyNlFuzzy('ngin2'), 'ngin2');
    assert.equal(applyNlFuzzy('n2'), 'n2');

    const mSlot = formatSyllableSlot('m1', 'hpp', false);
    assert.equal(mSlot.initial, '');
    assert.equal(mSlot.final, 'm');
    assert.equal(mSlot.tone, '1');
    assert.equal(mSlot.reg, 'high');

    const ngSlot = formatSyllableSlot('ng2', 'hpp', false);
    assert.equal(ngSlot.initial, '');
    assert.equal(ngSlot.final, 'ng');
    assert.equal(ngSlot.tone, '2');
    assert.equal(ngSlot.reg, 'low');

    assert.deepEqual(
        {
            i: formatSyllableSlot('hag7', 'ipa_value').initial,
            f: formatSyllableSlot('hag7', 'ipa_value').final,
            t: formatSyllableSlot('hag7', 'ipa_value').tone,
        },
        { i: 'h', f: 'ak', t: '¹' },
    );
    assert.deepEqual(
        {
            i: formatSyllableSlot('hag7', 'hpp_diacritic').initial,
            f: formatSyllableSlot('hag7', 'hpp_diacritic').final,
            t: formatSyllableSlot('hag7', 'hpp_diacritic').tone,
        },
        { i: 'h', f: 'ag', t: 'ˋ' },
    );
});

test('all 9 locale bundles share identical keys and use formal wording', () => {
    const localesDir = path.join(ROOT, '_locales');
    const locales = readdirSync(localesDir).sort();
    assert.deepEqual(locales, ['en', 'ja', 'ko', 'ms', 'th', 'vi', 'zh_CN', 'zh_HK', 'zh_TW']);

    const refKeys = Object.keys(JSON.parse(readFileSync(path.join(localesDir, 'en/messages.json'), 'utf8'))).sort();
    const cantoneseParticles = /(嘅|喺|唔會|仲會)/;

    for (const loc of locales) {
        const raw = readFileSync(path.join(localesDir, loc, 'messages.json'), 'utf8');
        const data = JSON.parse(raw);
        assert.deepEqual(Object.keys(data).sort(), refKeys, `Key mismatch in _locales/${loc}/messages.json`);
        for (const [k, entry] of Object.entries(data)) {
            assert.equal(typeof entry.message, 'string', `${loc}.${k} must have string message`);
            assert.doesNotMatch(entry.message, cantoneseParticles, `Cantonese wording left in ${loc}.${k}`);
        }
    }
});

test('universal, chrome, and firefox dist artifacts are valid and lightweight', () => {
    const distDir = path.join(ROOT, 'dist');
    const manifestPath = path.join(distDir, 'manifest.json');
    assert.ok(existsSync(manifestPath), 'dist/manifest.json missing — run npm run build first');

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.background.persistent, undefined, 'MV3 must not set background.persistent');
    assert.equal(manifest.homepage_url, 'https://github.com/HakkaCL/inject-hakka');
    assert.ok(manifest.commands['toggle-hakka']);

    for (const rel of [
        manifest.background.service_worker,
        ...manifest.background.scripts,
        manifest.action.default_popup,
        manifest.action.default_icon,
        ...Object.values(manifest.icons),
        ...manifest.content_scripts.flatMap(cs => [...cs.js, ...cs.css]),
        '_locales/en/messages.json',
        '_locales/zh_HK/messages.json',
        '_locales/zh_TW/messages.json',
        '_locales/zh_CN/messages.json',
    ]) {
        assert.ok(existsSync(path.join(distDir, rel)), `Missing dist asset: ${rel}`);
    }

    // Chrome target checks
    const chromeManifest = JSON.parse(readFileSync(path.join(ROOT, 'dist-chrome/manifest.json'), 'utf8'));
    assert.equal(chromeManifest.background.service_worker, 'background.js');
    assert.equal(chromeManifest.background.scripts, undefined);
    assert.equal(chromeManifest.browser_specific_settings, undefined);

    // Firefox target checks
    const firefoxManifest = JSON.parse(readFileSync(path.join(ROOT, 'dist-firefox/manifest.json'), 'utf8'));
    assert.deepEqual(firefoxManifest.background.scripts, ['background.js']);
    assert.equal(firefoxManifest.background.service_worker, undefined);
    assert.equal(firefoxManifest.browser_specific_settings.gecko.id, 'inject-hakka@hakkacl.org');
    assert.deepEqual(firefoxManifest.browser_specific_settings.gecko.data_collection_permissions.required, ['none']);

    // Content script must NOT embed huiyang.json
    const contentSize = statSync(path.join(distDir, 'content.js')).size;
    assert.ok(contentSize < 40_000, `content.js unexpectedly large: ${contentSize} bytes`);

    // Background script must keep literal UTF-8 Ext-B glyph `𠊎` (no surrogate escape bloat)
    const bgText = readFileSync(path.join(distDir, 'background.js'), 'utf8');
    assert.ok(bgText.includes('𠊎'), 'background.js should contain literal UTF-8 Ext-B char 𠊎');
    assert.ok(!/\\uD840\\uDE8E/i.test(bgText), 'background.js should not contain surrogate-pair escape for 𠊎');
    assert.ok(bgText.includes('convertBatch'), 'background.js should expose convertBatch');

    // Popup must NOT embed huiyang.json (~647 KB); it only pulls @hakkacl/hakka metadata (~153 KB).
    const popupText = readFileSync(path.join(distDir, 'popup.js'), 'utf8');
    const popupSize = statSync(path.join(distDir, 'popup.js')).size;
    assert.ok(popupSize < 250_000, `popup.js unexpectedly large: ${popupSize} bytes`);
    assert.ok(!popupText.includes('一一映射'), 'popup.js must not embed to-hakka huiyang.json lexicon');
});
