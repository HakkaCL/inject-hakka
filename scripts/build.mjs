import esbuild from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const isWatch = args.includes('--watch');
const targetArg = args.find(a => a.startsWith('--target='));
const outArg = args.find(a => a.startsWith('--out='));

const target = targetArg ? targetArg.slice('--target='.length) : 'universal';
if (target !== 'universal' && target !== 'chrome' && target !== 'firefox') {
    throw new Error(`Unsupported --target=${target}. Expected universal | chrome | firefox.`);
}

const outDir = path.resolve(ROOT, outArg ? outArg.slice('--out='.length) : 'dist');

async function copyStaticAssets() {
    await mkdir(outDir, { recursive: true });
    await mkdir(path.join(outDir, 'icons'), { recursive: true });

    // Copy popup HTML
    await cp(path.join(ROOT, 'src/popup/index.html'), path.join(outDir, 'popup.html'));

    // Copy PNG icons
    for (const icon of ['48.png', '96.png', '128.png']) {
        await cp(path.join(ROOT, 'icons', icon), path.join(outDir, 'icons', icon));
    }

    // Copy locales
    await cp(path.join(ROOT, '_locales'), path.join(outDir, '_locales'), { recursive: true });

    // Patch manifest per target browser
    const manifestRaw = await readFile(path.join(ROOT, 'manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestRaw);

    if (target === 'chrome') {
        manifest.background = {
            service_worker: 'background.js',
            type: 'module',
        };
        delete manifest.browser_specific_settings;
    } else if (target === 'firefox') {
        manifest.background = {
            scripts: ['background.js'],
            type: 'module',
        };
    } else {
        // Universal MV3 manifest supporting both Chromium and Firefox
        manifest.background = {
            service_worker: 'background.js',
            scripts: ['background.js'],
            type: 'module',
        };
    }

    await writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 4)}\n`, 'utf8');
}

async function run() {
    await rm(outDir, { recursive: true, force: true });
    await copyStaticAssets();

    const common = {
        bundle: true,
        charset: 'utf8',
        minify: !isWatch,
        sourcemap: isWatch ? 'inline' : false,
        target: ['es2020'],
        logLevel: 'info',
    };

    const builds = [
        {
            ...common,
            entryPoints: [path.join(ROOT, 'src/background_scripts/index.ts')],
            outfile: path.join(outDir, 'background.js'),
            format: 'esm',
            platform: 'browser',
        },
        {
            ...common,
            entryPoints: [path.join(ROOT, 'src/content_scripts/index.ts')],
            outfile: path.join(outDir, 'content.js'),
            format: 'iife',
            platform: 'browser',
        },
        {
            ...common,
            entryPoints: [path.join(ROOT, 'src/popup/index.ts')],
            outfile: path.join(outDir, 'popup.js'),
            format: 'iife',
            platform: 'browser',
        },
    ];

    if (isWatch) {
        const contexts = await Promise.all(builds.map(cfg => esbuild.context(cfg)));
        await Promise.all(contexts.map(ctx => ctx.watch()));
        console.log(`[inject-hakka] Watching (${target}) -> ${path.relative(ROOT, outDir)}`);
        return;
    }

    await Promise.all(builds.map(cfg => esbuild.build(cfg)));
    console.log(`[inject-hakka] Built (${target}) -> ${path.relative(ROOT, outDir)}`);
}

run().catch(err => {
    console.error(err);
    process.exit(1);
});
