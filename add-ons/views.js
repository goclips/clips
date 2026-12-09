import clips from '../clips.js'
import ui from '@goclips/ui-kit'

/**
 * Tipo de clip base para la definición de vistas que se pueden abrir dentro de un viewport.
 * @class ViewClip
 */
clips.define('view', {

    /** @see Clip#create */
    create(options) {
        // ...
    },

    /** @type {string} */
    styles: /*css*/`
        .view {
            display: block;
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            box-sizing: border-box;            
        }

        .view[hidden] {
            opacity: 0;
            display: none;
        }
        transition: opacity 200ms ease, display 200ms allow-discrete;
    `

})


/**
 * An entry in a viewport's navigation stack.
 *
 * @typedef {Object} ViewStackEntry
 * @property {string} path The path used to open the view.
 * @property {View} view The view instance retained for back navigation.
 * @private
 */

/**
 * TODO: ...
 * @class ViewportClip
 */
clips.define('viewport', {

    /** @type {string} */
    extends: 'view',

    /** @type {string} */
    styles: /*css*/`
        .viewport {}
    `,

    /** @see Clip#create */
    create(options) {
        super.create(options)
        
        /**
         * Mapeo de rutas.
         * @type {ViewportRouteNode[]}
         */
        this.routes = options.routes || []

        /**
         * Pila de rutas y vistas cargadas.
         * @type {ViewStackEntry[]}
         */
        this.stack = []
    },

    /** @see Clip#render */
    async render(ctx, options) {
        return /*html*/`
            <div class="viewport view"></div>
        `
    },

    /**
     * TODO: Documentar...
     * @param {string} path
     * @param {Object} [options]
     */
    async open(path, options = {}) {
        console.log(`Opening ${path}...`, options)
        
        const route = this.routes.find(r => r.path === path)
        if (!route) {
            throw new ClipError(`Route not found: ${path}`)
        }


        let view

        try {
            view = await clips.create(route.view, { ...options })
        } catch (cause) {
            throw new ClipError(`Unable to create view ${route.view}.`, { cause })
        }

        try {
            await view.include(this.root, { ...options, hidden: true })
        } catch (cause) {
            throw new ClipError(`Unable to include view: ${route.view} on path: ${path}.`, { cause })
        }

        const currentView = this.stack.at(-1)
        if (currentView) {
            currentView.toggle(false, { remove: true })
        }

        view.toggle(true)

        this.stack.push({
            path, view
        })

        return 
    },

    async back() {
        if (this.stack.length > 1) {
            const curr = this.stack.pop()
            const prev = this.stack.at(-1)

        }
    }

})
