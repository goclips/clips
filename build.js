import fg from 'fast-glob';
import fs from 'node:fs/promises';
// import { watch } from 'node:fs';
import { createRequire } from 'node:module'
// import { execFileSync } from 'node:child_process';
import path from 'node:path';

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


// Tasks
const tasks = {

    /**
     * Build styles.
     */
    'styles': async () => {
        const srcFile = './src/index.pcss'

        console.log(`Building styles file: ${srcFile}...`)
        const src = await fs.readFile(srcFile, 'utf8')

        await fs.mkdir('./dist', { recursive: true });

        for (const out of [
            {
                file: `./dist/clips-${pkg.version}.css`,
                plugins: [
                    postCSSImport(postCSSImportOptions),
                    postCSSNested(),
                    autoprefixer()
                ]
            },
            {
                file: `./dist/clips-${pkg.version}.min.css`,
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
        const srcFile = './src/index.js';
        console.log(`Building script file: ${srcFile}...`);

        await fs.mkdir('./dist', { recursive: true });

        const bundle = await rollup({
            input: srcFile,
            plugins: [rollupNodeResolve()]
        })

        for (const out of [
            {
                file: `./dist/clips-${pkg.version}.esm.js`,
                format: 'es',
                sourcemap: false
            },
            {
                file: `./dist/clips-${pkg.version}.esm.min.js`,
                format: 'es',
                sourcemap: 'inline',
                plugins: [rollupTerser()]
            },
            {
                file: `./dist/clips-${pkg.version}.js`,
                format: 'iife',
                name: 'clips',
                sourcemap: false
            },
            {
                file: `./dist/clips-${pkg.version}.min.js`,
                format: 'iife',
                name: 'clips',
                sourcemap: 'inline',
                plugins: [rollupTerser()]
            }
        ]) {
            await bundle.write(out)
            console.log(`Created ${out.file}.`);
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
        // const timers = new Map();

        // const debounce = (key, fn) => {
        //     clearTimeout(timers.get(key));
        //     timers.set(key, setTimeout(fn, 500));
        // };

        // const runTask = async (name) => {
        //     try {
        //         console.log(`\n[${new Date().toLocaleTimeString()}] Running task "${name}"...`);
        //         await tasks[name]();
        //     } catch (err) {
        //         console.error(err);
        //     }
        // };

        // const isExclude = (filename, pattern) => {
        //     return pattern.endsWith('/') ? filename === pattern.slice(0, -1) || filename.startsWith(pattern) :
        //         filename === pattern;
        // };

        // const watchDir = (dir, taskName, excludes = []) => {
        //     watch(dir, { recursive: true }, (eventType, filename) => {
        //         if (filename) {
        //             filename = filename.replace(/\\/g, '/');
        //             if (excludes.some(pattern => isExclude(filename, pattern))) {
        //                 return;
        //             }
        //         }
        //         debounce(taskName, () => runTask(taskName));
        //     });
        // };

        // watchDir(`${assetsDir}/styles`, 'styles');
        // watchDir(`${assetsDir}/images`, 'images');
        // watchDir(`${assetsDir}/clips`, 'styles');
        // watchDir(`${assetsDir}/scripts`, 'scripts');

        // console.log('Ready.');
    }
};

// Task
const task = process.argv[2];
if (tasks[task]) {
    await tasks[task]();
} else {
    console.error(`Unknown task: ${task}`);
    process.exit(1);
}