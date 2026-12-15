import fg from 'fast-glob';
import fs from 'node:fs/promises';
// import { watch } from 'node:fs';
import { createRequire } from 'node:module'
// import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url'

import * as watcher from '@goclips/watcher'

// PostCSS
import postCSS from 'postcss';
import postCSSImport from 'postcss-import';
import postCSSNested from 'postcss-nested';
import autoprefixer from 'autoprefixer';
import cssnano from 'cssnano';

// Ajustes PostCSS Import
const postCSSImportOptions = {
    resolve(id, basedir) {
        if (id.startsWith('.') || path.isAbsolute(id)) {
            return id
        }
        return createRequire(path.join(basedir, 'package.json')).resolve(id)
    }
}

// Rollup
import { rollup } from 'rollup';
import rollupNodeResolve  from '@rollup/plugin-node-resolve';
import rollupTerser from '@rollup/plugin-terser';

// Package
import pkg from './package.json' with { type: 'json' };


const modulePath = path => fileURLToPath(import.meta.resolve(path)).split(path.sep).join('/')


// Tasks
const tasks = {

    /**
     * Build styles.
     */
    'styles': async () => {
        console.log('Building styles...')
        const srcFile = './src/index.pcss'
        const src = await fs.readFile(srcFile, 'utf8')

        await fs.mkdir('./dist', { recursive: true });

        for (const out of [
            {
                file: `./dist/clips.css`,
                plugins: [
                    postCSSImport(postCSSImportOptions),
                    postCSSNested(),
                    autoprefixer()
                ]
            },
            {
                file: `./dist/clips.min.css`,
                plugins: [
                    postCSSImport(postCSSImportOptions),
                    postCSSNested(),
                    autoprefixer(),
                    cssnano()
                ],
                map: { inline: true }
            }
        ]) {
            const result = await postCSS(out.plugins).process(src, {
                from: srcFile,
                to: out.file,
                map: out.map
            });

            await fs.writeFile(out.file, result.css, 'utf8');
            console.log(`Created ${out.file}.`);
        }
    },

    /**
     * Build scripts.
     */
    'scripts': async () => {
        console.log('Building scripts...')
        const srcFile = './src/index.js'

        await fs.mkdir('./dist', { recursive: true })

        const bundle = await rollup({
            input: srcFile,
            plugins: [rollupNodeResolve()]
        })

        for (const out of [
            {
                file: `./dist/clips.esm.js`,
                format: 'es',
                sourcemap: false
            },
            {
                file: `./dist/clips.esm.min.js`,
                format: 'es',
                sourcemap: 'inline',
                plugins: [rollupTerser()]
            },
            {
                file: `./dist/clips.js`,
                format: 'iife',
                name: 'clips',
                sourcemap: false
            },
            {
                file: `./dist/clips.min.js`,
                format: 'iife',
                name: 'clips',
                sourcemap: 'inline',
                plugins: [rollupTerser()]
            }
        ]) {
            await bundle.write(out)
            console.log(`Created ${out.file}.`)
        }
    },

    /**
     * Construye todo.
     */
    'all': async () => {
        await tasks['styles']()
        await tasks['scripts']()
    },

    /**
     * Vigilancia de cambios.
     */
    'watch': async () => {
        // Scripts
        await watcher.watch([
            './src/**/*.js',
            watcher.module('@goclips/ui-kit', import.meta)
        ], tasks.scripts)

        // Styles
        await watcher.watch([
            './src/**/*.pcss',
            watcher.module('@goclips/ui-kit/styles.css', import.meta)
        ], tasks.styles)

        console.log('Ready.');
    }
};

// Task
const task = process.argv[2] || 'all';
if (tasks[task]) {
    await tasks[task]();
} else {
    console.error(`Unknown task: ${task}`);
    process.exit(1);
}