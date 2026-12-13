import { createRequire } from 'node:module'
import path from 'node:path'

import postCSSImport from 'postcss-import'
import postCSSNested from 'postcss-nested'
import autoprefixer from 'autoprefixer'

export default {
    plugins: [
        postCSSImport({
            resolve(id, basedir) {
                if (id.startsWith('.') || path.isAbsolute(id)) {
                    return id
                }
                return createRequire(path.join(basedir, 'package.json')).resolve(id)
            }
        }),
        postCSSNested(),
        autoprefixer()
    ]
}