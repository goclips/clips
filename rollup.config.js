import { defineConfig } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve'
import terser from '@rollup/plugin-terser';
import pkg from './package.json' with { type: 'json' };

const minify = !!process.env.live
const basename = `dist/clips-${pkg.version}`
const suffix = minify ? '.min.js' : '.js'
const sourcemap = minify ? false : 'inline'

export default defineConfig({
    input: 'index.js',
    plugins: [nodeResolve()],
    output: [
        {
            file: `${basename}.esm${suffix}`,
            format: 'es',
            sourcemap,
            plugins: minify ? [terser()] : []
        },
        {
            file: `${basename}${suffix}`,
            format: 'iife',
            name: 'clips',
            sourcemap,
            plugins: minify ? [terser()] : []
        }
    ],
    watch: {
        clearScreen: false
    }
});