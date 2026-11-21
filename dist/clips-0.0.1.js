var clips = (function () {
    'use strict';

    const HTML_ESCAPES = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    };

    var escape = {

        /**
         * Escapa los caracteres especiales en HTML.
         * @param {*} x Valor especificado. 
         * @returns {string} Cadena escapada.
         */
        html: (x) => String(x).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]),

        /**
         * Escapa los caracteres especiales en literales de plantilla.
         * @param {string} str Cadena especificada. 
         * @returns {string} Cadena escapada.
         */
        literal: (str) => str
            .replace(/\\/g, "\\\\")
            .replace(/`/g, "\\`")
            .replace(/\$\{/g, "\\${")
            .replace(/\r/g, "\\r")

    };

    // clips.js


    /**
     * Prefijo para especificar referencias a clips en inclusiones.
     * 
     * @private
     * @type {string}
     */
    const _clipPrefix = 'clip:';

    /**
     * Expresión para verificar si una cadena solo contiene espacios.
     * 
     * @private
     * @type {RegExp}
     */
    // const _whitespaceRegexp = /^\s*$/;

    /**
     * Maps root elements to clips.
     * 
     * @private
     * @type {WeakMap<HTMLElement, Clip>}
     */
    const _roots = new WeakMap();

    /**
     * Stores private state for clips.
     * 
     * @private
     * @type {WeakMap<Clip, {
     *     root: HTMLElement|null,
     *     listeners: Map,
     *     loadStarted: false,
     *     loadTime: 0 
     * }>}
     */
    const _states = new WeakMap();

    /**
     * Shared style element containing the styles of registered clips.
     *
     * @private
     * @type {HTMLStyleElement|undefined}
     */
    let _styleElement;


    /**
     * Base class for clips.
     */
    class Clip {

        /**
         * Available inclusion positions.
         *
         * @enum {string}
         */
        static Position = Object.freeze({
            start: 'start',
            end: 'end',
            before: 'before',
            after: 'after',
            replace: 'replace'
        })
        
        /**
         * Creates a Clip instance.
         *
         * @param {Object} [options={}] Creation options.
         */
        constructor(options = {}) {
            _states.set(this, {
                root: null,
                listeners: new Map(),
                loadStarted: false,
                loadTime: 0
            });

            this.create(options);
        }

        /**
         * Clip root element.
         *
         * @type {Element|null}
         * @readonly
         */
        get root() {
            return _states.get(this).root
        }

        /**
         * Clip type name.
         *
         * @type {string}
         * @readonly
         */
        get clipName() {
            return this.constructor.name
        }

        /**
         * Closest ancestor clip.
         *
         * @type {Clip|null}
         * @readonly
         */
        get parentClip() {
            for (let element = this.root?.parentElement; element; element = element.parentElement) {
                const clip = _roots.get(element);

                if (clip) {
                    return clip
                }
            }

            return null
        }

        /**
         * Immediate child clips, excluding their descendants.
         *
         * @type {Clip[]}
         * @readonly
         */
        get childClips() {
            const clips = [];

            const collect = element => {
                const clip = _roots.get(element);

                if (clip) {
                    clips.push(clip);
                    return
                }

                for (const child of element.children) {
                    collect(child);
                }
            };

            const root = this.root;

            if (root) {
                for (const child of root.children) {
                    collect(child);
                }
            }

            return clips
        }

        /**
         * Number of immediate child clips.
         *
         * @type {number}
         * @readonly
         */
        get childCount() {
            return this.childClips.length
        }

        /**
         * Timestamp of the last successful data load, or zero if none has completed.
         *
         * @type {number}
         * @readonly
         */
        get loadTime() {
            return _states.get(this).loadTime
        }

        /**
         * Initializes the clip instance. Called by the constructor.
         * 
         * @param {Object} options Creation options.
         * @returns {void}
         */
        create(options) {}

        /**
         * Includes the clip relative to the specified target element.
         *
         * @param {Element} target Target element.
         * @param {Object} [options={}] Additional options.
         * @param {Clip.Position} [options.position=Clip.Position.end] Position relative to the target element.
         * @returns {Promise<Clip>} Resolves to this clip after ready() completes.
         */
        async include(target, options = {}) {
            options = { ...options };

            const state = _states.get(this);
            const previous = state.includePromise ?? Promise.resolve();

            return await (state.includePromise = previous.catch(() => {}).then(() => 
                _include.call(this, target, options)));
        }

        /**
         * Renders the clip.
         *
         * @param {RenderContext} ctx Rendering context.
         * @param {Object} [options] Additional rendering options.
         * @returns {DocumentFragment|Element|string|Promise<DocumentFragment|Element|string>} Rendered content.
         */
        async render(ctx, options) {
            // TODO: Creo que la implementación por defecto debería intentar renderizar la plantilla por defecto.
            return /*html*/`<div data-clip="${this.clipName}"></div>`
            // return _renderTemplate(this)
        }

        /**
         * Initializes the generated content and adds the necessary event listeners. Called on every inclusion.
         *
         * @param {Object} [options] Additional options.
         * @param {boolean} [options.fresh=false] Whether the root element was newly created.
         * @returns {void|Promise<void>}
         */
        ready(options) {}

        /**
         * Loads additional data.
         *
         * @param {Object} options Additional options.
         * @returns {*|Promise<*>} Data passed to update().
         */
        async load(options) {}

        /**
         * Updates the clip content after loading additional data.
         *
         * @param {Object} options Additional options.
         * @param {*} options.data Loaded data.
         * @returns {void|Promise<void>}
         */
        async update(options) {}

        /**
         * Initiates the reload of the clip.
         *
         * @param {Object} options Additional options.
         * @returns {Promise<void>}
         */
        async reload(options) {
            // ...
        }

        /**
         * Clears the clip content so it can be rendered again.
         *
         * @param {Object} options Additional options.
         */
        clear(options) {
            // ...
        }

        /**
         * Shows or hides the clip.
         *
         * @param {boolean} [show] Whether to show the clip. If omitted, toggles its visibility.
         */
        toggle(show) {
            // ...
        }

        /**
         * Checks whether the clip is visible.
         *
         * @returns {boolean} Whether the clip is visible.
         */
        isVisible() {
            // ...
        }

        /**
         * Removes the clip from the DOM.
         */
        remove() {
            // ...
        }

        /**
         * Destroys the clip and releases its resources.
         */
        destroy() {
            // ...
        }

        /**
         * Registers an event listener.
         *
         * @param {string} type Event type.
         * @param {function(ClipEvent): void} listener Event listener.
         * @returns {Clip} This clip.
         */
        on(type, listener) {
            if (typeof type !== 'string' || type.length === 0) {
                throw new TypeError('Invalid event type: a non-empty string is required.')
            }

            if (typeof listener !== 'function') {
                throw new TypeError('Invalid event listener: a function is required.')
            }

            const state = _states.get(this);

            let listeners = state.listeners.get(type);

            if (!listeners) {
                state.listeners.set(type, listeners = new Set());
            }

            listeners.add(listener);

            return this
        }

        /**
         * Removes an event listener.
         *
         * @param {string} type Event type.
         * @param {function(ClipEvent): void} listener Event listener.
         * @returns {Clip} This clip.
         */
        off(type, listener) {
            if (typeof type !== 'string' || type.length === 0) {
                throw new TypeError('Invalid event type: a non-empty string is required.')
            }

            if (typeof listener !== 'function') {
                throw new TypeError('Invalid event listener: a function is required.')
            }

            const state = _states.get(this);
            const listeners = state.listeners.get(type);

            if (listeners) {
                listeners.delete(listener);

                if (listeners.size === 0) {
                    state.listeners.delete(type);
                }
            }

            return this
        }

        /**
         * Fires an event synchronously.
         *
         * @param {string|ClipEvent|{type: string, detail?: *}} event Event to fire.
         * @param {Object} [options={}] Dispatch options.
         * @param {boolean|'post'} [options.spread=false]
         * Whether to propagate to descendants: true for preorder, 'post' for postorder.
         * @returns {Clip} This clip.
         */
        fire(event, { spread = false } = {}) {
            // Se normaliza el evento.
            if (!(event instanceof ClipEvent)) {
                if (typeof event === 'string') {
                    event = new ClipEvent(event);
                } else if (typeof event === 'object' && event !== null && typeof event.type === 'string') {
                    event = new ClipEvent(event.type, event.detail);
                } else {
                    throw new TypeError(
                        'Invalid event: expected a type string, a ClipEvent, or an object with a string "type" property.'
                    )
                }
            }

            // Se validan las opciones adicionales.
            if (spread !== false && spread !== true && spread !== 'post') {
                throw new TypeError('Invalid event spread: expected false, true, or "post".')
            }

            const eventState = _eventStates.get(event);

            // Se impide emitir la misma instancia del evento mientras se está procesando.
            if (eventState.target !== null) {
                throw new ClipError$1('The event is already being dispatched.')
            }

            const dispatch = clip => {
                // Se propaga en postorden.
                if (spread === 'post') {
                    for (const child of clip.childClips) {
                        dispatch(child);
                    }
                }

                // Se ejecutan los listeners de este clip.
                const state = _states.get(clip);
                const listeners = state.listeners.get(event.type);

                if (listeners) {
                    const previousTarget = eventState.currentTarget;
                    eventState.currentTarget = clip;

                    try {
                        for (const listener of [...listeners]) {
                            try {
                                listener.call(clip, event);
                            } catch (err) {
                                console.error(
                                    `Error calling event listener "${event.type}" in clip "${clip.clipName}":`,
                                    err
                                );
                            }
                        }
                    } finally {
                        eventState.currentTarget = previousTarget;
                    }
                }

                // Se propaga en preorden.
                if (spread === true) {
                    for (const child of clip.childClips) {
                        dispatch(child);
                    }
                }
            };

            eventState.target = this;

            try {
                dispatch(this);
            } finally {
                eventState.target = null;
                eventState.currentTarget = null;
            }

            return this
        }

    }


    /**
     * Performs the clip inclusion.
     *
     * @private
     * @this {Clip}
     * @see Clip#include
     */
    async function _include(target, options = {}) {
        // Se valida el destino.
        if (!target || (target.nodeType !== Node.ELEMENT_NODE && target.nodeType !== Node.COMMENT_NODE)) {
            throw new TypeError('Invalid target: must be an Element or Comment.')
        }

        // Se valida la posición especificada y se retira la opción para evitar arrastrarla.
        const position = options.position ?? Clip.Position.end;
        if (!Object.values(Clip.Position).includes(position)) {
            throw new RangeError(`Invalid position: ${String(position)}.`)
        }
        delete options.position;

        // Los comentarios no pueden contener nodos.
        if (target.nodeType === Node.COMMENT_NODE && (position === Clip.Position.start || position === Clip.Position.end)) {
            throw new TypeError('Invalid position: start and end require an Element target.')
        }

        // Se comprueba las posiciones que requieren que el elemento destino esté contenido en otro elemento.
        if ([Clip.Position.before, Clip.Position.after, Clip.Position.replace].includes(position) && !target.parentNode) {
            throw new ClipError$1(`Invalid target: must have a parent node for position "${position}".`)
        }

        // Se recupera el estado del clip.
        const state = _states.get(this);

        // Se genera la raíz si todavía no existe.    
        let root = state.root, fresh = false;
        if (!root) {
            const ctx = new RenderContext(this);
            
            let result;
            try {
                result = await this.render(ctx, options);
            } catch (cause) {
                throw new ClipError$1(`Unable to render clip "${this.clipName}".`, { cause });
            }

            if (result == null) {
                throw new ClipError$1(`Missing render output for clip "${this.clipName}".`)
            }

            if (result.nodeType === Node.ELEMENT_NODE) {
                root = result;
            } else {
                if (typeof result === 'string') {
                    ctx.print(result);
                    result = await ctx.resolve();
                }

                if (result.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
                    for (const node of result.childNodes) {
                        if (node.nodeType === Node.ELEMENT_NODE) {
                            if (root) {
                                throw new ClipError$1('Multiple root elements are not allowed.')
                            }
                            root = node;
                        } else if (node.nodeType === Node.TEXT_NODE) {
                            if (node.data.trim().length > 0) {
                                throw new ClipError$1('Text outside the root element is not allowed.')
                            }
                        } else if (node.nodeType !== Node.COMMENT_NODE) {
                            throw new ClipError$1(`Unsupported node type (${node.nodeType}) outside the root element.`)
                        }
                    }
                }
            }

            if (!root) {
                throw new ClipError$1('Missing clip root: render() must return an Element, ' + 
                    'or a DocumentFragment/HTML string containing a single root element.')
            }

            // Se comprueba que el mismo elemento no esté asociado a otro clip.
            const clip = _roots.get(root);
            if (clip && clip !== this) {
                throw new ClipError$1('Clip root already belongs to another clip.')
            }

            // Se identifica el elemento raíz del clip.
            root.setAttribute('data-clip', this.clipName);

            // Se indica que la raíz es de reciente creación.
            fresh = true;
        }

        // El destino puede haber cambiado durante el renderizado.
        if ([Clip.Position.before, Clip.Position.after, Clip.Position.replace].includes(position) && !target.parentNode) {
            throw new ClipError$1('The target element must have a parent for this inclusion position.')
        }

        // Se rechazan destinos dentro de la propia raíz.
        if (root.contains(target)) {
            throw new ClipError$1('The target element cannot be contained within the clip root.')
        }

        if (fresh) {
            // Se vincula el elemento raíz con la instancia del clip. 
            _roots.set(root, this);

            // Se guarda el elemento raíz en el estado interno de la instancia.
            state.root = root;

            // Referencia para depuración.
            // TODO: Darle un pensada a la nomenclatura de la propiedad.
            Object.defineProperty(root, '__clip', {
                value: this,
                configurable: true
            });
        } 

        // Se guarda si la raíz estaba conectada antes de incluirla en el destino.
        const wasConnected = root.isConnected;

        // Receptores de eventos.
        const eventTargets = {
            detach: [], attach: []        
        };

        // Se inserta la raíz.
        switch (position) {
            case Clip.Position.after:
                target.after(root);
                break

            case Clip.Position.before:
                target.before(root);
                break

            case Clip.Position.replace:
                const connected = target.isConnected;

                if (target.contains(root)) {
                    target.before(root);
                    target.remove();
                } else {
                    target.replaceWith(root);
                }

                if (connected) {
                    const collect = element => {
                        for (const child of [...element.children]) {
                            collect(child);
                        }
                        
                        const clip = _roots.get(element);
                        if (clip) {
                            eventTargets.detach.push(clip);
                        }
                    };

                    collect(target);
                }
                break

            case Clip.Position.start:
                target.prepend(root);
                break

            case Clip.Position.end:
                target.append(root);
                break
        }

        // Se determina si emitir el evento "attach" o "detach" sobre el clip incluído y los clips contenidos.
        const isConnected = root.isConnected;
        if (isConnected !== wasConnected) {
            const collect = element => {
                const clip = _roots.get(element);

                if (clip && isConnected) {
                    eventTargets.attach.push(clip);
                }

                for (const child of element.children) {
                    collect(child);
                }

                if (clip && !isConnected) {
                    eventTargets.detach.push(clip);
                }
            };

            collect(root);
        }

        // Se emiten los eventos correspondientes.
        for (const event of Object.keys(eventTargets)) {
            for (const clip of eventTargets[event]) {
                // TODO: Evaluar que pasa si la propagación del evento falla.
                clip.fire(event);
            }    
        }

        // Se llama al ready en cada inclusión.
        try {
            await this.ready({ ...options, fresh, reload: false });
        } catch (err) {
            throw new ClipError$1(`Unable to ready clip "${this.clipName}".`, { cause: err })
        }

        // Se inicia la carga de datos adicionales.
        if (!state.loadStarted) {
            state.loadStarted = true;

            void (async () => {
                let data;
                try {
                    data = await this.load({ ...options, reload: false });
                    state.loadTime = Date.now();            
                } catch (cause) {
                    throw new ClipError$1(`Unable to load data for clip "${this.clipName}".`, { cause })
                }

                try {
                    await this.update({ ...options, data, reload: false });
                } catch (cause) {
                    throw new ClipError$1(`Unable to update clip "${this.clipName}".`, { cause })
                }
            })().catch(err => {
                console.error(err);
            });
        }
        
        // Se devuelve la propia instancia.
        return this
    }


    /* CLIP EVENT
     * ================================================================================================================== */
    /**
     * Internal event states.
     * 
     * @private
     * @type {WeakMap<ClipEvent, {
     *     target: Clip|null,
     *     currentTarget: Clip|null
     * }>}
     */
    const _eventStates = new WeakMap();

    /**
     * Event dispatched by a clip.
     */
    class ClipEvent {

        /**
         * Creates a clip event.
         *
         * @param {string} type Event type.
         * @param {*} [detail] Event data.
         */
        constructor(type, detail) {
            if (typeof type !== 'string' || type.length === 0) {
                throw new TypeError('Invalid event type: a non-empty string is required.')
            }

            _eventStates.set(this, {
                target: null,
                currentTarget: null
            });

            Object.defineProperties(this, {
                type: {
                    value: type,
                    enumerable: true
                },
                detail: {
                    value: detail,
                    enumerable: true
                }
            });
        }

        /**
         * Clip that initiated the current dispatch.
         *
         * @type {Clip|null}
         * @readonly
         */
        get target() {
            return _eventStates.get(this).target
        }

        /**
         * Clip whose listeners are currently being called.
         *
         * @type {Clip|null}
         * @readonly
         */
        get currentTarget() {
            return _eventStates.get(this).currentTarget
        }

    }


    /* ================================================================================================================== */
    /**
     * Clip Error.
     */
    let ClipError$1 = class ClipError extends Error {

        // Códigos de error:
        static alreadyDefined   = 'already_defined'
        static rootRequired     = 'root_required'
        static loadFailed       = 'load_failed'
        static notDefined       = 'not_defined'
        static notFound         = 'not_found'

        /**
         * Constructor.
         * @param {string} message Descripción del error.
         * @param {{ code?: string, cause?: Error | Error[] }} [options] Opciones adicionales.
         */
        constructor(message, { code = null, cause } = {}) {
            super(String(message), cause !== undefined ? { cause } : undefined);

            this.name = 'ClipError';
            this.code = code;

            if (Error.captureStackTrace) {
                Error.captureStackTrace(this, ClipError);
            }
        }
    };


    /* RENDER CONTEXT
     * ================================================================================================================== */
    /**
     * Builds HTML output and resolves nested clip and template inclusions.
     *
     * Each context belongs to a clip and represents a single rendering operation. Inclusion markers must appear exactly 
     * once in the generated HTML.
     */
    class RenderContext {

        /**
         * HTML output chunks.
         *
         * @type {string[]}
         */
        #out = []

        /**
         * Clip associated with this rendering operation.
         *
         * @type {Clip}
         */
        #clip = null

        /**
         * Pending inclusions, in registration order.
         *
         * @type {Array<{name: string, options: Object}>}
         */
        #includes = []

        /**
         * Whether resolution has started.
         *
         * @type {boolean}
         */
        #resolveStarted = false

        /**
         * Creates a rendering context associated with a clip.
         *
         * @param {Clip} clip Associated clip.
         */
        constructor(clip) {
            this.#clip = clip;
        }

        /**
         * Registers an inclusion and returns its HTML comment marker.
         *
         * Names beginning with the clip prefix identify clips. Other names identify templates.
         *
         * The returned marker must be incorporated into the HTML output. Inclusion options are shallow-copied when registered.
         *
         * @param {string} name Clip or template name.
         * @param {Object} [options={}] Inclusion options.
         * @returns {string} HTML comment marker.
         */
        include(name, options) {
            this.#assertResolveNotStarted();

            const index = this.#includes.length;
            this.#includes.push({ name, options });

            return `<!--[clip-slot:${index}]-->`
        }

        /**
         * Appends a value to the HTML output.
         *
         * The value is converted to a string before optionally being escaped.
         *
         * @param {*} value Value to append.
         * @param {boolean} [esc=false] Whether to escape HTML special characters.
         * @returns {void}
         */
        print(value, esc = false) {
            this.#assertResolveNotStarted();

            value = String(value);
            this.#out.push(esc ? this.escape(value) : value);
        }
        
        /**
         * Parses the accumulated HTML and resolves all registered inclusions.
         *
         * Inclusion markers are located before resolving any inclusion.
         * Inclusions are then resolved sequentially in registration order.
         *
         * The resulting nodes belong to a detached DocumentFragment.
         *
         * @returns {Promise<DocumentFragment>} Rendered HTML fragment.
         * @throws {Error} If an inclusion marker is invalid, duplicated or missing.
         */
        async resolve() {
            if (this.#resolveStarted) {
                throw new ClipError$1('Render context resolution has already started.')
            }

            this.#resolveStarted = true;

            const template = document.createElement('template');
            template.innerHTML = this.#out.join('');

            const slots = new Map();

            const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_COMMENT);

            while (walker.nextNode()) {
                const node = walker.currentNode;
                const match = /^\[clip-slot:(0|[1-9]\d*)\]$/.exec(node.data);

                if (!match) {
                    continue
                }

                const index = Number(match[1]);

                if (index >= this.#includes.length || slots.has(index)) {
                    throw new ClipError$1(`Invalid include slot: ${node.data}`)
                }

                slots.set(index, node);
            }

            if (slots.size !== this.#includes.length) {
                throw new ClipError$1(`Includes mismatch: ${slots.size} vs ${this.#includes.length}`)
            }

            for (let i = 0; i < this.#includes.length; i++) {
                const { name, options } = this.#includes[i];

                if (name.startsWith(_clipPrefix)) {
                    const clip = await clips.create(name.substring(_clipPrefix.length), options);

                    await clip.include(slots.get(i), { ...options, position: Clip.Position.replace });
                } else {
                    const fragment = await clips.render(this.#clip, name, options);

                    slots.get(i).replaceWith(fragment);
                }
            }

            return template.content
        }

        #assertResolveNotStarted() {
            if (this.#resolveStarted) {
                throw new ClipError$1('Cannot modify a render context after resolution has started.')
            }
        }

        /**
         * Concatenates the results of a synchronous callback over an iterable.
         *
         * The callback receives each item and its zero-based iteration index,
         * with the associated clip as its this value.
         * Null and undefined results are omitted. Results are not HTML-escaped.
         * Null or undefined items are treated as an empty iterable.
         *
         * @param {Iterable<*>|null|undefined} items Items to iterate over.
         * @param {function(*, number): *} callback Synchronous rendering callback.
         * @returns {string} Concatenated callback results.
         */
        each(items, callback) {
            const out = [];
            
            let index = 0;
            for (const item of items ?? []) {
                const value = callback.call(this.#clip, item, index++);

                if (value != null) {
                    out.push(value);
                }
            }

            return out.join('')
        }

        /**
         * Converts a value to a string and escapes HTML special characters.
         *
         * @param {*} value Value to escape.
         * @returns {string} Escaped string.
         */
        escape(value) {
            return escape.html(value)
        }

    }


    /* CLIPS OBJECT
     * ================================================================================================================== */

    /**
     * Formato del nombre de los clips (path-like), uno o varios segmentos separados 
     * por "/", cada segmento: [A-Za-z0-9_-]+
     * 
     * @private
     * @type {RegExp}
     * @constant
     */ 
    const _clipNameRegexp = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;

    /**
     * Longitud máxima permitida para los nombres de clip.
     * 
     * @private
     * @type {number}
     * @constant
     */
    const _clipNameMaxLength = 256;

    /**
     * Ajustes de configuración.
     * @type {Object}
     * @private
     * @constant
     */
    const _settings = {

        /**
         * Indica si activar el modo de depuración.
         * @type {boolean}
         * @default false
         */
        debug: false,

        /**
         * Ruta base donde se ubica la definición de los clips.
         * @type {string}
         * @default '/clips'
         */
        basePath: '/clips',

        /**
         * Indica si los estilos están pre-empaquetados.
         * @type {boolean}
         * @default false
         */
        stylesBundled: false,

        /**
         * Indica si las plantillas están pre-empaquetadas.
         * @type {boolean}
         * @default false
         */
        templatesBundled: false
    };

    /**
     * Tipos de clips registrados por nombre.
     * 
     * @private
     * @type {Map<string, typeof Clip>}
     */
    const _clipTypes = new Map();

    /**
     * Importaciones de clips pendientes.
     * 
     * @private
     * @type {Map<string, typeof Promise>}
     */
    const _pendingImports = new Map();

    /**
     * Definiciones de clips pendientes.
     * 
     * @private
     * @type {Map<string, typeof Promise>}
     */
    const _pendingDefinitions = new Map();


    /**
     * TODO: Falta documentación.
     * 
     * @namespace
     */
    const clips = {

        /**
         * Actualiza los ajustes de configuración especificados.
         * @param {Object} settings Ajustes de configuración.
         * @param {boolean} [settings.debug] Indica si activar el modo debug.
         * @param {string}  [settings.basePath] Ruta base donde se localiza la definición de los clips.
         * @param {boolean} [settings.stylesBundled] Indica si los estilos están pre-empaquetados.
         * @param {boolean} [settings.templatesBundled] Indica si las plantillas están pre-empaquetadas.
         */
        setup(settings) {
            Object.assign(_settings, settings);
        },
        
        /**
         * Defines a new clip type.
         *
         * @param {string} name Unique clip name.
         * @param {Object} proto Clip prototype.
         * @returns {Promise<typeof Clip>} Resolves to the new clip constructor.
         */
        async define(name, proto) {
            // Se valida y normaliza el nombre.
            if (typeof name !== 'string') {
                throw new TypeError('Invalid clip name: string required.')
            }

            name = name.trim();

            if (!name) {
                throw new TypeError('Invalid clip name: empty string.')
            }

            if (name.length > _clipNameMaxLength) {
                throw new RangeError(`Invalid clip name: too long (${name.length} > ${_clipNameMaxLength}).`)
            }

            if (!_clipNameRegexp.test(name)) {
                throw new TypeError('Invalid clip name: expected path-like string without leading or trailing slash.')
            }

            let pending;
            
            while ((pending = _pendingDefinitions.get(name))) {
                try {
                    await pending;
                } catch {}
            }
            
            pending = Promise.resolve()
                .then(() => _defineClip(name, proto))
                .finally(() => _pendingDefinitions.delete(name));

            _pendingDefinitions.set(name, pending);

            return pending
        },

        /**
         * Crea una nueva instancia del tipo de clip especificado por nombre.
         * @param {string} name Nombre del tipo de clip especificado.
         * @param {ClipOptions} [options] Opciones de creación del clip.
         * @return {Clip} Instancia del clip creada.
         */
        async create(name, options = {}) {
            if (typeof name !== "string" || !(name = name.trim())) {
                throw new TypeError('Invalid clip name: non-empty string required.')
            }
            let clip = await _lookupClip(name);
            if (!clip) {
                throw new ClipError$1(`Clip "${name}" is not defined.`, { code: ClipError$1.notDefined })
            }
            return new clip(options)
        },

        /**
         * Incluye un clip o una plantilla en el elemento o selector especificado.
         * @param {string} name Nombre del clip o plantilla especificado.
         * @param {Element} target Elemento especificado. 
         * @param {Object} [options] Opciones adicionales.
         * @see Clip#create
         * @see Clip#include
         */
        async include(name, target, options) {
            return (await this.create(name, options)).include(target, options); 
        }

    };

    /**
     * Looks up a clip by name, importing its definition if it is not registered.
     *
     * @private
     * @param {string} name The clip name.
     * @returns {Promise<typeof Clip>} A promise that resolves to the clip constructor.
     */
    async function _lookupClip(name) {
        const type = _clipTypes.get(name);
        if (type) {
            return type
        }

        let pending; 
        
        pending = _pendingDefinitions.get(name);
        if (pending) {
            return pending
        }

        pending = _pendingImports.get(name);
        if (pending) {
            return pending
        }

        pending = Promise.resolve()
            .then(() => _importClip(name))
            .finally(() => _pendingImports.delete(name));

        _pendingImports.set(name, pending);

        return pending
    }

    /**
     * Carga el manejador de un clip especificado por nombre.
     * 
     * @private
     * @param {string} name Nombre del clip.
     * @returns {Promise<typeof Clip>} Tipo del clip cargado.
     */
    async function _importClip(name) {
        // TODO: Introducir aquí posibles mapeos para bundles.
        /*
            _settings.bundles?.forEach(bundle => {
                if (bundle.pattern.test(name)) {
                    loadBundle(bundle.path);
                }
            });
        */

        const errors = [];

        for (const path of [
                `${_settings.basePath}/${name}.js`,
                `${_settings.basePath}/${name}/index.js`]) {
                    
            let proto;

            try {
                ({ default: proto } = await import(path));
            } catch (cause) {
                errors.push(new ClipError$1(`Failed to import clip "${name}" from "${path}".`, {
                    code: ClipError$1.loadFailed,
                    cause
                }));
                continue
            }

            // Si la definición cargada no es válida, no se intenta la siguiente ruta.
            if (proto === null || typeof proto !== 'object') {
                throw new ClipError$1(`Invalid clip "${name}" in "${path}": default export must be an object.`, {
                    code: ClipError$1.loadFailed
                })
            }

            // Se registra y devuelve el tipo cargado.
            return clips.define(name, proto)
        }

        throw new ClipError$1(`All import attempts for clip "${name}" failed.`, {
            code: ClipError$1.loadFailed,
            cause: errors
        })
    }

    /**
     * Defines a new clip type.
     *
     * @param {string} name Unique clip name.
     * @param {Object} proto Clip prototype.
     * @returns {Promise<typeof Clip>} Resolves to the new clip constructor.
     */
    async function _defineClip(name, proto) {

        // Se comprueba que el tipo no esté ya definido.
        if (_clipTypes.has(name)) {
            throw new ClipError$1(`Clip "${name}" is already defined.`, {
                code: ClipError$1.alreadyDefined
            })
        }

        // Se valida el objeto prototipo.
        if (proto === null || typeof proto !== 'object') {
            throw new TypeError('Invalid prototype: object required.')
        }

        // Se resuelve el tipo base del clip.
        let BaseClip = Clip;

        if (proto.extends != null) {
            let ext = proto.extends;

            if (typeof ext !== 'string') {
                throw new TypeError(`Invalid extends: string required.`)
            }

            ext = ext.trim();

            if (!ext) {
                throw new TypeError(`Invalid extends: empty string.`)
            }

            if (ext === name) {
                throw new TypeError('Invalid extends: a clip cannot extend itself.')
            }

            try {
                BaseClip = await _lookupClip(ext);
            } catch (cause) {
                throw new ClipError$1(`Failed to load base clip "${ext}" for clip "${name}".`, {
                    code: ClipError$1.loadFailed,
                    cause
                })
            }

            if (!BaseClip) {
                throw new ClipError$1(`Invalid extends: clip "${ext}" not defined.`, {
                    code: ClipError$1.notDefined
                })
            }
        }

        // Se admite un objeto plano o uno previamente vinculado a esta clase base.
        const parent = Object.getPrototypeOf(proto);

        if (parent !== Object.prototype && parent !== BaseClip.prototype) {
            throw new TypeError('Invalid prototype: plain object or object linked to the base clip prototype required.')
        }

        // Se crea la clase del nuevo clip.
        const C = class extends BaseClip {};

        // Se establece el prototipo base para permitir el uso de super.
        Object.setPrototypeOf(proto, BaseClip.prototype);

        // Se obtienen los descriptores, excluyendo "constructor", "extends" y "styles".
        const desc = Object.getOwnPropertyDescriptors(proto);
        delete desc.constructor;
        delete desc.extends;
        delete desc.styles;

        // Se incorporan los miembros al prototipo de la clase.
        Object.defineProperties(C.prototype, desc);

        // Se asigna a la clase el nombre del tipo de clip.
        Object.defineProperty(C, 'name', {
            value: name,
            configurable: true
        });

        // Se importan la estilos vinculados al clip.
        await _importClipStyles(name, proto.styles);

        // Se registra y devuelve el constructor del nuevo clip.
        _clipTypes.set(name, C);
        
        // Se devuelve el constructor del nuevo clip.
        return C
    }

    /**
     * Imports styles for the specified clip.
     *
     * @private
     * @param {string} name Clip name.
     * @param {string|Function|HTMLStyleElement|CSSStyleSheet} [styles]
     * Styles or a synchronous or asynchronous function that returns them.
     * If omitted or undefined, attempts to load the default stylesheet unless styles are bundled.
     * @returns {Promise<void>} Resolves when style loading and insertion are complete.
     */
    async function _importClipStyles(name, styles) {
        // Los estilos se pueden definir como propiedad o como función.
        if (typeof styles === 'function') {
            styles = await styles();
        }
        // Si se definen como HTMLStyleElement, se añaden directamente al head.
        if (styles instanceof HTMLStyleElement) {
            document.head.appendChild(styles);
            return
        }
        // Si se definen como CSSStyleSheet, se añaden a las hojas de estilo adoptadas.
        if (styles instanceof CSSStyleSheet) {
            if (!document.adoptedStyleSheets.includes(styles)) {
                document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
            }
            return
        }

        // Si el clip no define estilos en código y no están empaquetados, se intenta cargar la hoja de estilos por defecto 
        // ubicada en la misma ubicación que el clip.
        if (styles == null && !_settings.stylesBundled) {
            // TODO: Más que un flag que nos indique si los estilos están empaquetados o no, lo que realmente necesitamos es 
            // una definición de bundles con la especificación de nombres o patrones de clips incluidos en cada bundle, de 
            // forma que podamos introducir aquí la lógica de carga adecuada.
            const path = `${_settings.basePath}/${name}/${Clip.defaultStylesName}.css`;

            let res;

            try {
                res = await fetch(path);

                if (res.ok) {
                    styles = await res.text();
                }
            } catch (err) {
                throw new ClipError$1(`Failed to fetch styles for clip "${name}" from "${path}": ${err.message}`, {
                    code: ClipError$1.loadFailed,
                    cause: err
                })
            }

            if (!res.ok) {
                if (res.status !== 404 && res.status !== 410) {
                    throw new ClipError$1(`Failed to load styles for clip "${name}" from "${path}": ${res.statusText} (${res.status})`, {
                        code: ClipError$1.loadFailed
                    })
                }

                if (_settings.debug) {
                    console.warn(`No styles found for clip "${name}" at "${path}".`);
                }
            }
                
        }

        if (styles == null) {
            return
        }

        if (typeof styles !== 'string') {
            throw new TypeError(`Invalid styles for clip "${name}": string, HTMLStyleElement or CSSStyleSheet required.`)
        }

        styles = styles.trim();

        if (!styles) {
            return
        }

        if (!_styleElement) {
            _styleElement = document.createElement('style');
            _styleElement.id = 'clips-styles';
            _styleElement.setAttribute('data-source', 'clips');
            document.head.appendChild(_styleElement);
        }

        _styleElement.textContent += `\n/* ${name} */\n${styles}\n`;
    }

    // Global scope
    if (window) {
        window.clips = clips;
    }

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
    `

    });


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
            super.create(options);
            
            /**
             * Mapeo de rutas.
             * @type {ViewportRouteNode[]}
             */
            this.routes = options.routes || [];
        },

        /** @see Clip#render */
        render(options) {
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
            console.log(`Opening ${path}...`, options);
            
            const route = this.routes.find(r => r.path === path);
            if (!route) {
                throw new ClipError(`Route not found: ${path}`)
            }
            return clips.include(route.view, this.root, { ...options })
        }

    });

    return clips;

})();
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuanMiLCJzb3VyY2VzIjpbIi4uL3V0aWwvZXNjYXBlLmpzIiwiLi4vY2xpcHMuanMiLCIuLi9hZGQtb25zL3ZpZXdzLmpzIl0sInNvdXJjZXNDb250ZW50IjpbImNvbnN0IEhUTUxfRVNDQVBFUyA9IHtcclxuICAgICcmJzogJyZhbXA7JyxcclxuICAgICc8JzogJyZsdDsnLFxyXG4gICAgJz4nOiAnJmd0OycsXHJcbiAgICAnXCInOiAnJnF1b3Q7JyxcclxuICAgIFwiJ1wiOiAnJiMzOTsnXHJcbn07XHJcblxyXG5leHBvcnQgZGVmYXVsdCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBFc2NhcGEgbG9zIGNhcmFjdGVyZXMgZXNwZWNpYWxlcyBlbiBIVE1MLlxyXG4gICAgICogQHBhcmFtIHsqfSB4IFZhbG9yIGVzcGVjaWZpY2Fkby4gXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBDYWRlbmEgZXNjYXBhZGEuXHJcbiAgICAgKi9cclxuICAgIGh0bWw6ICh4KSA9PiBTdHJpbmcoeCkucmVwbGFjZSgvWyY8PlwiJ10vZywgKGNoKSA9PiBIVE1MX0VTQ0FQRVNbY2hdKSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEVzY2FwYSBsb3MgY2FyYWN0ZXJlcyBlc3BlY2lhbGVzIGVuIGxpdGVyYWxlcyBkZSBwbGFudGlsbGEuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gc3RyIENhZGVuYSBlc3BlY2lmaWNhZGEuIFxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ2FkZW5hIGVzY2FwYWRhLlxyXG4gICAgICovXHJcbiAgICBsaXRlcmFsOiAoc3RyKSA9PiBzdHJcclxuICAgICAgICAucmVwbGFjZSgvXFxcXC9nLCBcIlxcXFxcXFxcXCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL2AvZywgXCJcXFxcYFwiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9cXCRcXHsvZywgXCJcXFxcJHtcIilcclxuICAgICAgICAucmVwbGFjZSgvXFxyL2csIFwiXFxcXHJcIilcclxuXHJcbn07IiwiLy8gY2xpcHMuanNcclxuXHJcbi8vIGltcG9ydCBlanMgZnJvbSAnLi91dGlsL2Vqcy5qcydcclxuaW1wb3J0IGVzY2FwZSBmcm9tICcuL3V0aWwvZXNjYXBlLmpzJ1xyXG5cclxuLyoqXHJcbiAqIFByZWZpam8gcGFyYSBlc3BlY2lmaWNhciByZWZlcmVuY2lhcyBhIGNsaXBzIGVuIGluY2x1c2lvbmVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge3N0cmluZ31cclxuICovXHJcbmNvbnN0IF9jbGlwUHJlZml4ID0gJ2NsaXA6JztcclxuXHJcbi8qKlxyXG4gKiBFeHByZXNpw7NuIHBhcmEgdmVyaWZpY2FyIHNpIHVuYSBjYWRlbmEgc29sbyBjb250aWVuZSBlc3BhY2lvcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtSZWdFeHB9XHJcbiAqL1xyXG4vLyBjb25zdCBfd2hpdGVzcGFjZVJlZ2V4cCA9IC9eXFxzKiQvO1xyXG5cclxuLyoqXHJcbiAqIE1hcHMgcm9vdCBlbGVtZW50cyB0byBjbGlwcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtXZWFrTWFwPEhUTUxFbGVtZW50LCBDbGlwPn1cclxuICovXHJcbmNvbnN0IF9yb290cyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBTdG9yZXMgcHJpdmF0ZSBzdGF0ZSBmb3IgY2xpcHMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxDbGlwLCB7XHJcbiAqICAgICByb290OiBIVE1MRWxlbWVudHxudWxsLFxyXG4gKiAgICAgbGlzdGVuZXJzOiBNYXAsXHJcbiAqICAgICBsb2FkU3RhcnRlZDogZmFsc2UsXHJcbiAqICAgICBsb2FkVGltZTogMCBcclxuICogfT59XHJcbiAqL1xyXG5jb25zdCBfc3RhdGVzID0gbmV3IFdlYWtNYXAoKVxyXG5cclxuLyoqXHJcbiAqIFNoYXJlZCBzdHlsZSBlbGVtZW50IGNvbnRhaW5pbmcgdGhlIHN0eWxlcyBvZiByZWdpc3RlcmVkIGNsaXBzLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7SFRNTFN0eWxlRWxlbWVudHx1bmRlZmluZWR9XHJcbiAqL1xyXG5sZXQgX3N0eWxlRWxlbWVudFxyXG5cclxuXHJcbi8qKlxyXG4gKiBCYXNlIGNsYXNzIGZvciBjbGlwcy5cclxuICovXHJcbmNsYXNzIENsaXAge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQXZhaWxhYmxlIGluY2x1c2lvbiBwb3NpdGlvbnMuXHJcbiAgICAgKlxyXG4gICAgICogQGVudW0ge3N0cmluZ31cclxuICAgICAqL1xyXG4gICAgc3RhdGljIFBvc2l0aW9uID0gT2JqZWN0LmZyZWV6ZSh7XHJcbiAgICAgICAgc3RhcnQ6ICdzdGFydCcsXHJcbiAgICAgICAgZW5kOiAnZW5kJyxcclxuICAgICAgICBiZWZvcmU6ICdiZWZvcmUnLFxyXG4gICAgICAgIGFmdGVyOiAnYWZ0ZXInLFxyXG4gICAgICAgIHJlcGxhY2U6ICdyZXBsYWNlJ1xyXG4gICAgfSlcclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgQ2xpcCBpbnN0YW5jZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIENyZWF0aW9uIG9wdGlvbnMuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIF9zdGF0ZXMuc2V0KHRoaXMsIHtcclxuICAgICAgICAgICAgcm9vdDogbnVsbCxcclxuICAgICAgICAgICAgbGlzdGVuZXJzOiBuZXcgTWFwKCksXHJcbiAgICAgICAgICAgIGxvYWRTdGFydGVkOiBmYWxzZSxcclxuICAgICAgICAgICAgbG9hZFRpbWU6IDBcclxuICAgICAgICB9KVxyXG5cclxuICAgICAgICB0aGlzLmNyZWF0ZShvcHRpb25zKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCByb290IGVsZW1lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0VsZW1lbnR8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgcm9vdCgpIHtcclxuICAgICAgICByZXR1cm4gX3N0YXRlcy5nZXQodGhpcykucm9vdFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB0eXBlIG5hbWUuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge3N0cmluZ31cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2xpcE5hbWUoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuY29uc3RydWN0b3IubmFtZVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xvc2VzdCBhbmNlc3RvciBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHBhcmVudENsaXAoKSB7XHJcbiAgICAgICAgZm9yIChsZXQgZWxlbWVudCA9IHRoaXMucm9vdD8ucGFyZW50RWxlbWVudDsgZWxlbWVudDsgZWxlbWVudCA9IGVsZW1lbnQucGFyZW50RWxlbWVudCkge1xyXG4gICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXApIHtcclxuICAgICAgICAgICAgICAgIHJldHVybiBjbGlwXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiBudWxsXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbW1lZGlhdGUgY2hpbGQgY2xpcHMsIGV4Y2x1ZGluZyB0aGVpciBkZXNjZW5kYW50cy5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcFtdfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjaGlsZENsaXBzKCkge1xyXG4gICAgICAgIGNvbnN0IGNsaXBzID0gW11cclxuXHJcbiAgICAgICAgY29uc3QgY29sbGVjdCA9IGVsZW1lbnQgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXApIHtcclxuICAgICAgICAgICAgICAgIGNsaXBzLnB1c2goY2xpcClcclxuICAgICAgICAgICAgICAgIHJldHVyblxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGVsZW1lbnQuY2hpbGRyZW4pIHtcclxuICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHJvb3QgPSB0aGlzLnJvb3RcclxuXHJcbiAgICAgICAgaWYgKHJvb3QpIHtcclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiByb290LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gY2xpcHNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIE51bWJlciBvZiBpbW1lZGlhdGUgY2hpbGQgY2xpcHMuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge251bWJlcn1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2hpbGRDb3VudCgpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy5jaGlsZENsaXBzLmxlbmd0aFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogVGltZXN0YW1wIG9mIHRoZSBsYXN0IHN1Y2Nlc3NmdWwgZGF0YSBsb2FkLCBvciB6ZXJvIGlmIG5vbmUgaGFzIGNvbXBsZXRlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7bnVtYmVyfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBsb2FkVGltZSgpIHtcclxuICAgICAgICByZXR1cm4gX3N0YXRlcy5nZXQodGhpcykubG9hZFRpbWVcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluaXRpYWxpemVzIHRoZSBjbGlwIGluc3RhbmNlLiBDYWxsZWQgYnkgdGhlIGNvbnN0cnVjdG9yLlxyXG4gICAgICogXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBDcmVhdGlvbiBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR9XHJcbiAgICAgKi9cclxuICAgIGNyZWF0ZShvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5jbHVkZXMgdGhlIGNsaXAgcmVsYXRpdmUgdG8gdGhlIHNwZWNpZmllZCB0YXJnZXQgZWxlbWVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0VsZW1lbnR9IHRhcmdldCBUYXJnZXQgZWxlbWVudC5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtDbGlwLlBvc2l0aW9ufSBbb3B0aW9ucy5wb3NpdGlvbj1DbGlwLlBvc2l0aW9uLmVuZF0gUG9zaXRpb24gcmVsYXRpdmUgdG8gdGhlIHRhcmdldCBlbGVtZW50LlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8Q2xpcD59IFJlc29sdmVzIHRvIHRoaXMgY2xpcCBhZnRlciByZWFkeSgpIGNvbXBsZXRlcy5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIG9wdGlvbnMgPSB7IC4uLm9wdGlvbnMgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpO1xyXG4gICAgICAgIGNvbnN0IHByZXZpb3VzID0gc3RhdGUuaW5jbHVkZVByb21pc2UgPz8gUHJvbWlzZS5yZXNvbHZlKCk7XHJcblxyXG4gICAgICAgIHJldHVybiBhd2FpdCAoc3RhdGUuaW5jbHVkZVByb21pc2UgPSBwcmV2aW91cy5jYXRjaCgoKSA9PiB7fSkudGhlbigoKSA9PiBcclxuICAgICAgICAgICAgX2luY2x1ZGUuY2FsbCh0aGlzLCB0YXJnZXQsIG9wdGlvbnMpKSk7XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW5kZXJzIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7UmVuZGVyQ29udGV4dH0gY3R4IFJlbmRlcmluZyBjb250ZXh0LlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBBZGRpdGlvbmFsIHJlbmRlcmluZyBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge0RvY3VtZW50RnJhZ21lbnR8RWxlbWVudHxzdHJpbmd8UHJvbWlzZTxEb2N1bWVudEZyYWdtZW50fEVsZW1lbnR8c3RyaW5nPn0gUmVuZGVyZWQgY29udGVudC5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVuZGVyKGN0eCwgb3B0aW9ucykge1xyXG4gICAgICAgIC8vIFRPRE86IENyZW8gcXVlIGxhIGltcGxlbWVudGFjacOzbiBwb3IgZGVmZWN0byBkZWJlcsOtYSBpbnRlbnRhciByZW5kZXJpemFyIGxhIHBsYW50aWxsYSBwb3IgZGVmZWN0by5cclxuICAgICAgICByZXR1cm4gLypodG1sKi9gPGRpdiBkYXRhLWNsaXA9XCIke3RoaXMuY2xpcE5hbWV9XCI+PC9kaXY+YFxyXG4gICAgICAgIC8vIHJldHVybiBfcmVuZGVyVGVtcGxhdGUodGhpcylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluaXRpYWxpemVzIHRoZSBnZW5lcmF0ZWQgY29udGVudCBhbmQgYWRkcyB0aGUgbmVjZXNzYXJ5IGV2ZW50IGxpc3RlbmVycy4gQ2FsbGVkIG9uIGV2ZXJ5IGluY2x1c2lvbi5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuZnJlc2g9ZmFsc2VdIFdoZXRoZXIgdGhlIHJvb3QgZWxlbWVudCB3YXMgbmV3bHkgY3JlYXRlZC5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfFByb21pc2U8dm9pZD59XHJcbiAgICAgKi9cclxuICAgIHJlYWR5KG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBMb2FkcyBhZGRpdGlvbmFsIGRhdGEuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMgeyp8UHJvbWlzZTwqPn0gRGF0YSBwYXNzZWQgdG8gdXBkYXRlKCkuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGxvYWQob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIFVwZGF0ZXMgdGhlIGNsaXAgY29udGVudCBhZnRlciBsb2FkaW5nIGFkZGl0aW9uYWwgZGF0YS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0geyp9IG9wdGlvbnMuZGF0YSBMb2FkZWQgZGF0YS5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfFByb21pc2U8dm9pZD59XHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHVwZGF0ZShvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5pdGlhdGVzIHRoZSByZWxvYWQgb2YgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8dm9pZD59XHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlbG9hZChvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGVhcnMgdGhlIGNsaXAgY29udGVudCBzbyBpdCBjYW4gYmUgcmVuZGVyZWQgYWdhaW4uXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICovXHJcbiAgICBjbGVhcihvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBTaG93cyBvciBoaWRlcyB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzaG93XSBXaGV0aGVyIHRvIHNob3cgdGhlIGNsaXAuIElmIG9taXR0ZWQsIHRvZ2dsZXMgaXRzIHZpc2liaWxpdHkuXHJcbiAgICAgKi9cclxuICAgIHRvZ2dsZShzaG93KSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDaGVja3Mgd2hldGhlciB0aGUgY2xpcCBpcyB2aXNpYmxlLlxyXG4gICAgICpcclxuICAgICAqIEByZXR1cm5zIHtib29sZWFufSBXaGV0aGVyIHRoZSBjbGlwIGlzIHZpc2libGUuXHJcbiAgICAgKi9cclxuICAgIGlzVmlzaWJsZSgpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbW92ZXMgdGhlIGNsaXAgZnJvbSB0aGUgRE9NLlxyXG4gICAgICovXHJcbiAgICByZW1vdmUoKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBEZXN0cm95cyB0aGUgY2xpcCBhbmQgcmVsZWFzZXMgaXRzIHJlc291cmNlcy5cclxuICAgICAqL1xyXG4gICAgZGVzdHJveSgpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlZ2lzdGVycyBhbiBldmVudCBsaXN0ZW5lci5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSBFdmVudCB0eXBlLlxyXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbihDbGlwRXZlbnQpOiB2b2lkfSBsaXN0ZW5lciBFdmVudCBsaXN0ZW5lci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIG9uKHR5cGUsIGxpc3RlbmVyKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBsaXN0ZW5lciAhPT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IGxpc3RlbmVyOiBhIGZ1bmN0aW9uIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcblxyXG4gICAgICAgIGxldCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KHR5cGUpXHJcblxyXG4gICAgICAgIGlmICghbGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgIHN0YXRlLmxpc3RlbmVycy5zZXQodHlwZSwgbGlzdGVuZXJzID0gbmV3IFNldCgpKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbGlzdGVuZXJzLmFkZChsaXN0ZW5lcilcclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbW92ZXMgYW4gZXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oQ2xpcEV2ZW50KTogdm9pZH0gbGlzdGVuZXIgRXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBvZmYodHlwZSwgbGlzdGVuZXIpIHtcclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgIT09ICdzdHJpbmcnIHx8IHR5cGUubGVuZ3RoID09PSAwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgdHlwZTogYSBub24tZW1wdHkgc3RyaW5nIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAodHlwZW9mIGxpc3RlbmVyICE9PSAnZnVuY3Rpb24nKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgbGlzdGVuZXI6IGEgZnVuY3Rpb24gaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcylcclxuICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KHR5cGUpXHJcblxyXG4gICAgICAgIGlmIChsaXN0ZW5lcnMpIHtcclxuICAgICAgICAgICAgbGlzdGVuZXJzLmRlbGV0ZShsaXN0ZW5lcilcclxuXHJcbiAgICAgICAgICAgIGlmIChsaXN0ZW5lcnMuc2l6ZSA9PT0gMCkge1xyXG4gICAgICAgICAgICAgICAgc3RhdGUubGlzdGVuZXJzLmRlbGV0ZSh0eXBlKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gdGhpc1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRmlyZXMgYW4gZXZlbnQgc3luY2hyb25vdXNseS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ3xDbGlwRXZlbnR8e3R5cGU6IHN0cmluZywgZGV0YWlsPzogKn19IGV2ZW50IEV2ZW50IHRvIGZpcmUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIERpc3BhdGNoIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW58J3Bvc3QnfSBbb3B0aW9ucy5zcHJlYWQ9ZmFsc2VdXHJcbiAgICAgKiBXaGV0aGVyIHRvIHByb3BhZ2F0ZSB0byBkZXNjZW5kYW50czogdHJ1ZSBmb3IgcHJlb3JkZXIsICdwb3N0JyBmb3IgcG9zdG9yZGVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgZmlyZShldmVudCwgeyBzcHJlYWQgPSBmYWxzZSB9ID0ge30pIHtcclxuICAgICAgICAvLyBTZSBub3JtYWxpemEgZWwgZXZlbnRvLlxyXG4gICAgICAgIGlmICghKGV2ZW50IGluc3RhbmNlb2YgQ2xpcEV2ZW50KSkge1xyXG4gICAgICAgICAgICBpZiAodHlwZW9mIGV2ZW50ID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgZXZlbnQgPSBuZXcgQ2xpcEV2ZW50KGV2ZW50KVxyXG4gICAgICAgICAgICB9IGVsc2UgaWYgKHR5cGVvZiBldmVudCA9PT0gJ29iamVjdCcgJiYgZXZlbnQgIT09IG51bGwgJiYgdHlwZW9mIGV2ZW50LnR5cGUgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudCA9IG5ldyBDbGlwRXZlbnQoZXZlbnQudHlwZSwgZXZlbnQuZGV0YWlsKVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihcclxuICAgICAgICAgICAgICAgICAgICAnSW52YWxpZCBldmVudDogZXhwZWN0ZWQgYSB0eXBlIHN0cmluZywgYSBDbGlwRXZlbnQsIG9yIGFuIG9iamVjdCB3aXRoIGEgc3RyaW5nIFwidHlwZVwiIHByb3BlcnR5LidcclxuICAgICAgICAgICAgICAgIClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgdmFsaWRhbiBsYXMgb3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgICAgaWYgKHNwcmVhZCAhPT0gZmFsc2UgJiYgc3ByZWFkICE9PSB0cnVlICYmIHNwcmVhZCAhPT0gJ3Bvc3QnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgc3ByZWFkOiBleHBlY3RlZCBmYWxzZSwgdHJ1ZSwgb3IgXCJwb3N0XCIuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGV2ZW50U3RhdGUgPSBfZXZlbnRTdGF0ZXMuZ2V0KGV2ZW50KVxyXG5cclxuICAgICAgICAvLyBTZSBpbXBpZGUgZW1pdGlyIGxhIG1pc21hIGluc3RhbmNpYSBkZWwgZXZlbnRvIG1pZW50cmFzIHNlIGVzdMOhIHByb2Nlc2FuZG8uXHJcbiAgICAgICAgaWYgKGV2ZW50U3RhdGUudGFyZ2V0ICE9PSBudWxsKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RoZSBldmVudCBpcyBhbHJlYWR5IGJlaW5nIGRpc3BhdGNoZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGRpc3BhdGNoID0gY2xpcCA9PiB7XHJcbiAgICAgICAgICAgIC8vIFNlIHByb3BhZ2EgZW4gcG9zdG9yZGVuLlxyXG4gICAgICAgICAgICBpZiAoc3ByZWFkID09PSAncG9zdCcpIHtcclxuICAgICAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgY2xpcC5jaGlsZENsaXBzKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZGlzcGF0Y2goY2hpbGQpXHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIC8vIFNlIGVqZWN1dGFuIGxvcyBsaXN0ZW5lcnMgZGUgZXN0ZSBjbGlwLlxyXG4gICAgICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KGNsaXApXHJcbiAgICAgICAgICAgIGNvbnN0IGxpc3RlbmVycyA9IHN0YXRlLmxpc3RlbmVycy5nZXQoZXZlbnQudHlwZSlcclxuXHJcbiAgICAgICAgICAgIGlmIChsaXN0ZW5lcnMpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IHByZXZpb3VzVGFyZ2V0ID0gZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0XHJcbiAgICAgICAgICAgICAgICBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXQgPSBjbGlwXHJcblxyXG4gICAgICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGxpc3RlbmVyIG9mIFsuLi5saXN0ZW5lcnNdKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBsaXN0ZW5lci5jYWxsKGNsaXAsIGV2ZW50KVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9IGNhdGNoIChlcnIpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYEVycm9yIGNhbGxpbmcgZXZlbnQgbGlzdGVuZXIgXCIke2V2ZW50LnR5cGV9XCIgaW4gY2xpcCBcIiR7Y2xpcC5jbGlwTmFtZX1cIjpgLFxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGVyclxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgKVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfSBmaW5hbGx5IHtcclxuICAgICAgICAgICAgICAgICAgICBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXQgPSBwcmV2aW91c1RhcmdldFxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBTZSBwcm9wYWdhIGVuIHByZW9yZGVuLlxyXG4gICAgICAgICAgICBpZiAoc3ByZWFkID09PSB0cnVlKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGNsaXAuY2hpbGRDbGlwcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGRpc3BhdGNoKGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBldmVudFN0YXRlLnRhcmdldCA9IHRoaXNcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgZGlzcGF0Y2godGhpcylcclxuICAgICAgICB9IGZpbmFsbHkge1xyXG4gICAgICAgICAgICBldmVudFN0YXRlLnRhcmdldCA9IG51bGxcclxuICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gbnVsbFxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUGVyZm9ybXMgdGhlIGNsaXAgaW5jbHVzaW9uLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdGhpcyB7Q2xpcH1cclxuICogQHNlZSBDbGlwI2luY2x1ZGVcclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbmNsdWRlKHRhcmdldCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAvLyBTZSB2YWxpZGEgZWwgZGVzdGluby5cclxuICAgIGlmICghdGFyZ2V0IHx8ICh0YXJnZXQubm9kZVR5cGUgIT09IE5vZGUuRUxFTUVOVF9OT0RFICYmIHRhcmdldC5ub2RlVHlwZSAhPT0gTm9kZS5DT01NRU5UX05PREUpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCB0YXJnZXQ6IG11c3QgYmUgYW4gRWxlbWVudCBvciBDb21tZW50LicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgdmFsaWRhIGxhIHBvc2ljacOzbiBlc3BlY2lmaWNhZGEgeSBzZSByZXRpcmEgbGEgb3BjacOzbiBwYXJhIGV2aXRhciBhcnJhc3RyYXJsYS5cclxuICAgIGNvbnN0IHBvc2l0aW9uID0gb3B0aW9ucy5wb3NpdGlvbiA/PyBDbGlwLlBvc2l0aW9uLmVuZFxyXG4gICAgaWYgKCFPYmplY3QudmFsdWVzKENsaXAuUG9zaXRpb24pLmluY2x1ZGVzKHBvc2l0aW9uKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBSYW5nZUVycm9yKGBJbnZhbGlkIHBvc2l0aW9uOiAke1N0cmluZyhwb3NpdGlvbil9LmApXHJcbiAgICB9XHJcbiAgICBkZWxldGUgb3B0aW9ucy5wb3NpdGlvblxyXG5cclxuICAgIC8vIExvcyBjb21lbnRhcmlvcyBubyBwdWVkZW4gY29udGVuZXIgbm9kb3MuXHJcbiAgICBpZiAodGFyZ2V0Lm5vZGVUeXBlID09PSBOb2RlLkNPTU1FTlRfTk9ERSAmJiAocG9zaXRpb24gPT09IENsaXAuUG9zaXRpb24uc3RhcnQgfHwgcG9zaXRpb24gPT09IENsaXAuUG9zaXRpb24uZW5kKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcG9zaXRpb246IHN0YXJ0IGFuZCBlbmQgcmVxdWlyZSBhbiBFbGVtZW50IHRhcmdldC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGNvbXBydWViYSBsYXMgcG9zaWNpb25lcyBxdWUgcmVxdWllcmVuIHF1ZSBlbCBlbGVtZW50byBkZXN0aW5vIGVzdMOpIGNvbnRlbmlkbyBlbiBvdHJvIGVsZW1lbnRvLlxyXG4gICAgaWYgKFtDbGlwLlBvc2l0aW9uLmJlZm9yZSwgQ2xpcC5Qb3NpdGlvbi5hZnRlciwgQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlXS5pbmNsdWRlcyhwb3NpdGlvbikgJiYgIXRhcmdldC5wYXJlbnROb2RlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCB0YXJnZXQ6IG11c3QgaGF2ZSBhIHBhcmVudCBub2RlIGZvciBwb3NpdGlvbiBcIiR7cG9zaXRpb259XCIuYClcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSByZWN1cGVyYSBlbCBlc3RhZG8gZGVsIGNsaXAuXHJcbiAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcblxyXG4gICAgLy8gU2UgZ2VuZXJhIGxhIHJhw616IHNpIHRvZGF2w61hIG5vIGV4aXN0ZS4gICAgXHJcbiAgICBsZXQgcm9vdCA9IHN0YXRlLnJvb3QsIGZyZXNoID0gZmFsc2VcclxuICAgIGlmICghcm9vdCkge1xyXG4gICAgICAgIGNvbnN0IGN0eCA9IG5ldyBSZW5kZXJDb250ZXh0KHRoaXMpXHJcbiAgICAgICAgXHJcbiAgICAgICAgbGV0IHJlc3VsdFxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIHJlc3VsdCA9IGF3YWl0IHRoaXMucmVuZGVyKGN0eCwgb3B0aW9ucylcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gcmVuZGVyIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChyZXN1bHQgPT0gbnVsbCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBNaXNzaW5nIHJlbmRlciBvdXRwdXQgZm9yIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChyZXN1bHQubm9kZVR5cGUgPT09IE5vZGUuRUxFTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgIHJvb3QgPSByZXN1bHQ7XHJcbiAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgaWYgKHR5cGVvZiByZXN1bHQgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICBjdHgucHJpbnQocmVzdWx0KVxyXG4gICAgICAgICAgICAgICAgcmVzdWx0ID0gYXdhaXQgY3R4LnJlc29sdmUoKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAocmVzdWx0Lm5vZGVUeXBlID09PSBOb2RlLkRPQ1VNRU5UX0ZSQUdNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgIGZvciAoY29uc3Qgbm9kZSBvZiByZXN1bHQuY2hpbGROb2Rlcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGlmIChub2RlLm5vZGVUeXBlID09PSBOb2RlLkVMRU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAocm9vdCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignTXVsdGlwbGUgcm9vdCBlbGVtZW50cyBhcmUgbm90IGFsbG93ZWQuJylcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgICAgICByb290ID0gbm9kZVxyXG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAobm9kZS5ub2RlVHlwZSA9PT0gTm9kZS5URVhUX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKG5vZGUuZGF0YS50cmltKCkubGVuZ3RoID4gMCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGV4dCBvdXRzaWRlIHRoZSByb290IGVsZW1lbnQgaXMgbm90IGFsbG93ZWQuJylcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAobm9kZS5ub2RlVHlwZSAhPT0gTm9kZS5DT01NRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5zdXBwb3J0ZWQgbm9kZSB0eXBlICgke25vZGUubm9kZVR5cGV9KSBvdXRzaWRlIHRoZSByb290IGVsZW1lbnQuYClcclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghcm9vdCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdNaXNzaW5nIGNsaXAgcm9vdDogcmVuZGVyKCkgbXVzdCByZXR1cm4gYW4gRWxlbWVudCwgJyArIFxyXG4gICAgICAgICAgICAgICAgJ29yIGEgRG9jdW1lbnRGcmFnbWVudC9IVE1MIHN0cmluZyBjb250YWluaW5nIGEgc2luZ2xlIHJvb3QgZWxlbWVudC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgY29tcHJ1ZWJhIHF1ZSBlbCBtaXNtbyBlbGVtZW50byBubyBlc3TDqSBhc29jaWFkbyBhIG90cm8gY2xpcC5cclxuICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChyb290KVxyXG4gICAgICAgIGlmIChjbGlwICYmIGNsaXAgIT09IHRoaXMpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignQ2xpcCByb290IGFscmVhZHkgYmVsb25ncyB0byBhbm90aGVyIGNsaXAuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGlkZW50aWZpY2EgZWwgZWxlbWVudG8gcmHDrXogZGVsIGNsaXAuXHJcbiAgICAgICAgcm9vdC5zZXRBdHRyaWJ1dGUoJ2RhdGEtY2xpcCcsIHRoaXMuY2xpcE5hbWUpXHJcblxyXG4gICAgICAgIC8vIFNlIGluZGljYSBxdWUgbGEgcmHDrXogZXMgZGUgcmVjaWVudGUgY3JlYWNpw7NuLlxyXG4gICAgICAgIGZyZXNoID0gdHJ1ZVxyXG4gICAgfVxyXG5cclxuICAgIC8vIEVsIGRlc3Rpbm8gcHVlZGUgaGFiZXIgY2FtYmlhZG8gZHVyYW50ZSBlbCByZW5kZXJpemFkby5cclxuICAgIGlmIChbQ2xpcC5Qb3NpdGlvbi5iZWZvcmUsIENsaXAuUG9zaXRpb24uYWZ0ZXIsIENsaXAuUG9zaXRpb24ucmVwbGFjZV0uaW5jbHVkZXMocG9zaXRpb24pICYmICF0YXJnZXQucGFyZW50Tm9kZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RoZSB0YXJnZXQgZWxlbWVudCBtdXN0IGhhdmUgYSBwYXJlbnQgZm9yIHRoaXMgaW5jbHVzaW9uIHBvc2l0aW9uLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVjaGF6YW4gZGVzdGlub3MgZGVudHJvIGRlIGxhIHByb3BpYSByYcOtei5cclxuICAgIGlmIChyb290LmNvbnRhaW5zKHRhcmdldCkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgdGFyZ2V0IGVsZW1lbnQgY2Fubm90IGJlIGNvbnRhaW5lZCB3aXRoaW4gdGhlIGNsaXAgcm9vdC4nKVxyXG4gICAgfVxyXG5cclxuICAgIGlmIChmcmVzaCkge1xyXG4gICAgICAgIC8vIFNlIHZpbmN1bGEgZWwgZWxlbWVudG8gcmHDrXogY29uIGxhIGluc3RhbmNpYSBkZWwgY2xpcC4gXHJcbiAgICAgICAgX3Jvb3RzLnNldChyb290LCB0aGlzKVxyXG5cclxuICAgICAgICAvLyBTZSBndWFyZGEgZWwgZWxlbWVudG8gcmHDrXogZW4gZWwgZXN0YWRvIGludGVybm8gZGUgbGEgaW5zdGFuY2lhLlxyXG4gICAgICAgIHN0YXRlLnJvb3QgPSByb290XHJcblxyXG4gICAgICAgIC8vIFJlZmVyZW5jaWEgcGFyYSBkZXB1cmFjacOzbi5cclxuICAgICAgICAvLyBUT0RPOiBEYXJsZSB1biBwZW5zYWRhIGEgbGEgbm9tZW5jbGF0dXJhIGRlIGxhIHByb3BpZWRhZC5cclxuICAgICAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkocm9vdCwgJ19fY2xpcCcsIHtcclxuICAgICAgICAgICAgdmFsdWU6IHRoaXMsXHJcbiAgICAgICAgICAgIGNvbmZpZ3VyYWJsZTogdHJ1ZVxyXG4gICAgICAgIH0pXHJcbiAgICB9IFxyXG5cclxuICAgIC8vIFNlIGd1YXJkYSBzaSBsYSByYcOteiBlc3RhYmEgY29uZWN0YWRhIGFudGVzIGRlIGluY2x1aXJsYSBlbiBlbCBkZXN0aW5vLlxyXG4gICAgY29uc3Qgd2FzQ29ubmVjdGVkID0gcm9vdC5pc0Nvbm5lY3RlZFxyXG5cclxuICAgIC8vIFJlY2VwdG9yZXMgZGUgZXZlbnRvcy5cclxuICAgIGNvbnN0IGV2ZW50VGFyZ2V0cyA9IHtcclxuICAgICAgICBkZXRhY2g6IFtdLCBhdHRhY2g6IFtdICAgICAgICBcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBpbnNlcnRhIGxhIHJhw616LlxyXG4gICAgc3dpdGNoIChwb3NpdGlvbikge1xyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5hZnRlcjpcclxuICAgICAgICAgICAgdGFyZ2V0LmFmdGVyKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5iZWZvcmU6XHJcbiAgICAgICAgICAgIHRhcmdldC5iZWZvcmUocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLnJlcGxhY2U6XHJcbiAgICAgICAgICAgIGNvbnN0IGNvbm5lY3RlZCA9IHRhcmdldC5pc0Nvbm5lY3RlZFxyXG5cclxuICAgICAgICAgICAgaWYgKHRhcmdldC5jb250YWlucyhyb290KSkge1xyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LmJlZm9yZShyb290KVxyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LnJlbW92ZSgpXHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICB0YXJnZXQucmVwbGFjZVdpdGgocm9vdClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKGNvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgY29sbGVjdCA9IGVsZW1lbnQgPT4ge1xyXG4gICAgICAgICAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgWy4uLmVsZW1lbnQuY2hpbGRyZW5dKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIFxyXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcbiAgICAgICAgICAgICAgICAgICAgaWYgKGNsaXApIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmRldGFjaC5wdXNoKGNsaXApXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgICAgIGNvbGxlY3QodGFyZ2V0KTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uc3RhcnQ6XHJcbiAgICAgICAgICAgIHRhcmdldC5wcmVwZW5kKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5lbmQ6XHJcbiAgICAgICAgICAgIHRhcmdldC5hcHBlbmQocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBkZXRlcm1pbmEgc2kgZW1pdGlyIGVsIGV2ZW50byBcImF0dGFjaFwiIG8gXCJkZXRhY2hcIiBzb2JyZSBlbCBjbGlwIGluY2x1w61kbyB5IGxvcyBjbGlwcyBjb250ZW5pZG9zLlxyXG4gICAgY29uc3QgaXNDb25uZWN0ZWQgPSByb290LmlzQ29ubmVjdGVkXHJcbiAgICBpZiAoaXNDb25uZWN0ZWQgIT09IHdhc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwICYmIGlzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuYXR0YWNoLnB1c2goY2xpcCk7XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgZWxlbWVudC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXAgJiYgIWlzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuZGV0YWNoLnB1c2goY2xpcCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbGxlY3Qocm9vdClcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBlbWl0ZW4gbG9zIGV2ZW50b3MgY29ycmVzcG9uZGllbnRlcy5cclxuICAgIGZvciAoY29uc3QgZXZlbnQgb2YgT2JqZWN0LmtleXMoZXZlbnRUYXJnZXRzKSkge1xyXG4gICAgICAgIGZvciAoY29uc3QgY2xpcCBvZiBldmVudFRhcmdldHNbZXZlbnRdKSB7XHJcbiAgICAgICAgICAgIC8vIFRPRE86IEV2YWx1YXIgcXVlIHBhc2Egc2kgbGEgcHJvcGFnYWNpw7NuIGRlbCBldmVudG8gZmFsbGEuXHJcbiAgICAgICAgICAgIGNsaXAuZmlyZShldmVudCk7XHJcbiAgICAgICAgfSAgICBcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBsbGFtYSBhbCByZWFkeSBlbiBjYWRhIGluY2x1c2nDs24uXHJcbiAgICB0cnkge1xyXG4gICAgICAgIGF3YWl0IHRoaXMucmVhZHkoeyAuLi5vcHRpb25zLCBmcmVzaCwgcmVsb2FkOiBmYWxzZSB9KVxyXG4gICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHJlYWR5IGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZTogZXJyIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgaW5pY2lhIGxhIGNhcmdhIGRlIGRhdG9zIGFkaWNpb25hbGVzLlxyXG4gICAgaWYgKCFzdGF0ZS5sb2FkU3RhcnRlZCkge1xyXG4gICAgICAgIHN0YXRlLmxvYWRTdGFydGVkID0gdHJ1ZTtcclxuXHJcbiAgICAgICAgdm9pZCAoYXN5bmMgKCkgPT4ge1xyXG4gICAgICAgICAgICBsZXQgZGF0YVxyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgZGF0YSA9IGF3YWl0IHRoaXMubG9hZCh7IC4uLm9wdGlvbnMsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgICAgICAgICAgICAgIHN0YXRlLmxvYWRUaW1lID0gRGF0ZS5ub3coKSAgICAgICAgICAgIFxyXG4gICAgICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIGxvYWQgZGF0YSBmb3IgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICBhd2FpdCB0aGlzLnVwZGF0ZSh7IC4uLm9wdGlvbnMsIGRhdGEsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgICAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byB1cGRhdGUgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9KSgpLmNhdGNoKGVyciA9PiB7XHJcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoZXJyKTtcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG4gICAgXHJcbiAgICAvLyBTZSBkZXZ1ZWx2ZSBsYSBwcm9waWEgaW5zdGFuY2lhLlxyXG4gICAgcmV0dXJuIHRoaXNcclxufVxyXG5cclxuXHJcbi8qIENMSVAgRVZFTlRcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBJbnRlcm5hbCBldmVudCBzdGF0ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxDbGlwRXZlbnQsIHtcclxuICogICAgIHRhcmdldDogQ2xpcHxudWxsLFxyXG4gKiAgICAgY3VycmVudFRhcmdldDogQ2xpcHxudWxsXHJcbiAqIH0+fVxyXG4gKi9cclxuY29uc3QgX2V2ZW50U3RhdGVzID0gbmV3IFdlYWtNYXAoKVxyXG5cclxuLyoqXHJcbiAqIEV2ZW50IGRpc3BhdGNoZWQgYnkgYSBjbGlwLlxyXG4gKi9cclxuY2xhc3MgQ2xpcEV2ZW50IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSBjbGlwIGV2ZW50LlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0geyp9IFtkZXRhaWxdIEV2ZW50IGRhdGEuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKHR5cGUsIGRldGFpbCkge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIF9ldmVudFN0YXRlcy5zZXQodGhpcywge1xyXG4gICAgICAgICAgICB0YXJnZXQ6IG51bGwsXHJcbiAgICAgICAgICAgIGN1cnJlbnRUYXJnZXQ6IG51bGxcclxuICAgICAgICB9KVxyXG5cclxuICAgICAgICBPYmplY3QuZGVmaW5lUHJvcGVydGllcyh0aGlzLCB7XHJcbiAgICAgICAgICAgIHR5cGU6IHtcclxuICAgICAgICAgICAgICAgIHZhbHVlOiB0eXBlLFxyXG4gICAgICAgICAgICAgICAgZW51bWVyYWJsZTogdHJ1ZVxyXG4gICAgICAgICAgICB9LFxyXG4gICAgICAgICAgICBkZXRhaWw6IHtcclxuICAgICAgICAgICAgICAgIHZhbHVlOiBkZXRhaWwsXHJcbiAgICAgICAgICAgICAgICBlbnVtZXJhYmxlOiB0cnVlXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB0aGF0IGluaXRpYXRlZCB0aGUgY3VycmVudCBkaXNwYXRjaC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCB0YXJnZXQoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9ldmVudFN0YXRlcy5nZXQodGhpcykudGFyZ2V0XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHdob3NlIGxpc3RlbmVycyBhcmUgY3VycmVudGx5IGJlaW5nIGNhbGxlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjdXJyZW50VGFyZ2V0KCkge1xyXG4gICAgICAgIHJldHVybiBfZXZlbnRTdGF0ZXMuZ2V0KHRoaXMpLmN1cnJlbnRUYXJnZXRcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuLyoqXHJcbiAqIENsaXAgRXJyb3IuXHJcbiAqL1xyXG5jbGFzcyBDbGlwRXJyb3IgZXh0ZW5kcyBFcnJvciB7XHJcblxyXG4gICAgLy8gQ8OzZGlnb3MgZGUgZXJyb3I6XHJcbiAgICBzdGF0aWMgYWxyZWFkeURlZmluZWQgICA9ICdhbHJlYWR5X2RlZmluZWQnXHJcbiAgICBzdGF0aWMgcm9vdFJlcXVpcmVkICAgICA9ICdyb290X3JlcXVpcmVkJ1xyXG4gICAgc3RhdGljIGxvYWRGYWlsZWQgICAgICAgPSAnbG9hZF9mYWlsZWQnXHJcbiAgICBzdGF0aWMgbm90RGVmaW5lZCAgICAgICA9ICdub3RfZGVmaW5lZCdcclxuICAgIHN0YXRpYyBub3RGb3VuZCAgICAgICAgID0gJ25vdF9mb3VuZCdcclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbnN0cnVjdG9yLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG1lc3NhZ2UgRGVzY3JpcGNpw7NuIGRlbCBlcnJvci5cclxuICAgICAqIEBwYXJhbSB7eyBjb2RlPzogc3RyaW5nLCBjYXVzZT86IEVycm9yIHwgRXJyb3JbXSB9fSBbb3B0aW9uc10gT3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKG1lc3NhZ2UsIHsgY29kZSA9IG51bGwsIGNhdXNlIH0gPSB7fSkge1xyXG4gICAgICAgIHN1cGVyKFN0cmluZyhtZXNzYWdlKSwgY2F1c2UgIT09IHVuZGVmaW5lZCA/IHsgY2F1c2UgfSA6IHVuZGVmaW5lZClcclxuXHJcbiAgICAgICAgdGhpcy5uYW1lID0gJ0NsaXBFcnJvcidcclxuICAgICAgICB0aGlzLmNvZGUgPSBjb2RlXHJcblxyXG4gICAgICAgIGlmIChFcnJvci5jYXB0dXJlU3RhY2tUcmFjZSkge1xyXG4gICAgICAgICAgICBFcnJvci5jYXB0dXJlU3RhY2tUcmFjZSh0aGlzLCBDbGlwRXJyb3IpXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG59XHJcblxyXG5cclxuLyogUkVOREVSIENPTlRFWFRcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBCdWlsZHMgSFRNTCBvdXRwdXQgYW5kIHJlc29sdmVzIG5lc3RlZCBjbGlwIGFuZCB0ZW1wbGF0ZSBpbmNsdXNpb25zLlxyXG4gKlxyXG4gKiBFYWNoIGNvbnRleHQgYmVsb25ncyB0byBhIGNsaXAgYW5kIHJlcHJlc2VudHMgYSBzaW5nbGUgcmVuZGVyaW5nIG9wZXJhdGlvbi4gSW5jbHVzaW9uIG1hcmtlcnMgbXVzdCBhcHBlYXIgZXhhY3RseSBcclxuICogb25jZSBpbiB0aGUgZ2VuZXJhdGVkIEhUTUwuXHJcbiAqL1xyXG5jbGFzcyBSZW5kZXJDb250ZXh0IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEhUTUwgb3V0cHV0IGNodW5rcy5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7c3RyaW5nW119XHJcbiAgICAgKi9cclxuICAgICNvdXQgPSBbXVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCBhc3NvY2lhdGVkIHdpdGggdGhpcyByZW5kZXJpbmcgb3BlcmF0aW9uLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfVxyXG4gICAgICovXHJcbiAgICAjY2xpcCA9IG51bGxcclxuXHJcbiAgICAvKipcclxuICAgICAqIFBlbmRpbmcgaW5jbHVzaW9ucywgaW4gcmVnaXN0cmF0aW9uIG9yZGVyLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtBcnJheTx7bmFtZTogc3RyaW5nLCBvcHRpb25zOiBPYmplY3R9Pn1cclxuICAgICAqL1xyXG4gICAgI2luY2x1ZGVzID0gW11cclxuXHJcbiAgICAvKipcclxuICAgICAqIFdoZXRoZXIgcmVzb2x1dGlvbiBoYXMgc3RhcnRlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqL1xyXG4gICAgI3Jlc29sdmVTdGFydGVkID0gZmFsc2VcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSByZW5kZXJpbmcgY29udGV4dCBhc3NvY2lhdGVkIHdpdGggYSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Q2xpcH0gY2xpcCBBc3NvY2lhdGVkIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKGNsaXApIHtcclxuICAgICAgICB0aGlzLiNjbGlwID0gY2xpcFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVnaXN0ZXJzIGFuIGluY2x1c2lvbiBhbmQgcmV0dXJucyBpdHMgSFRNTCBjb21tZW50IG1hcmtlci5cclxuICAgICAqXHJcbiAgICAgKiBOYW1lcyBiZWdpbm5pbmcgd2l0aCB0aGUgY2xpcCBwcmVmaXggaWRlbnRpZnkgY2xpcHMuIE90aGVyIG5hbWVzIGlkZW50aWZ5IHRlbXBsYXRlcy5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgcmV0dXJuZWQgbWFya2VyIG11c3QgYmUgaW5jb3Jwb3JhdGVkIGludG8gdGhlIEhUTUwgb3V0cHV0LiBJbmNsdXNpb24gb3B0aW9ucyBhcmUgc2hhbGxvdy1jb3BpZWQgd2hlbiByZWdpc3RlcmVkLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIENsaXAgb3IgdGVtcGxhdGUgbmFtZS5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gSW5jbHVzaW9uIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBIVE1MIGNvbW1lbnQgbWFya2VyLlxyXG4gICAgICovXHJcbiAgICBpbmNsdWRlKG5hbWUsIG9wdGlvbnMpIHtcclxuICAgICAgICB0aGlzLiNhc3NlcnRSZXNvbHZlTm90U3RhcnRlZCgpXHJcblxyXG4gICAgICAgIGNvbnN0IGluZGV4ID0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoXHJcbiAgICAgICAgdGhpcy4jaW5jbHVkZXMucHVzaCh7IG5hbWUsIG9wdGlvbnMgfSlcclxuXHJcbiAgICAgICAgcmV0dXJuIGA8IS0tW2NsaXAtc2xvdDoke2luZGV4fV0tLT5gXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBcHBlbmRzIGEgdmFsdWUgdG8gdGhlIEhUTUwgb3V0cHV0LlxyXG4gICAgICpcclxuICAgICAqIFRoZSB2YWx1ZSBpcyBjb252ZXJ0ZWQgdG8gYSBzdHJpbmcgYmVmb3JlIG9wdGlvbmFsbHkgYmVpbmcgZXNjYXBlZC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0geyp9IHZhbHVlIFZhbHVlIHRvIGFwcGVuZC5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW2VzYz1mYWxzZV0gV2hldGhlciB0byBlc2NhcGUgSFRNTCBzcGVjaWFsIGNoYXJhY3RlcnMuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZH1cclxuICAgICAqL1xyXG4gICAgcHJpbnQodmFsdWUsIGVzYyA9IGZhbHNlKSB7XHJcbiAgICAgICAgdGhpcy4jYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKVxyXG5cclxuICAgICAgICB2YWx1ZSA9IFN0cmluZyh2YWx1ZSlcclxuICAgICAgICB0aGlzLiNvdXQucHVzaChlc2MgPyB0aGlzLmVzY2FwZSh2YWx1ZSkgOiB2YWx1ZSlcclxuICAgIH1cclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBQYXJzZXMgdGhlIGFjY3VtdWxhdGVkIEhUTUwgYW5kIHJlc29sdmVzIGFsbCByZWdpc3RlcmVkIGluY2x1c2lvbnMuXHJcbiAgICAgKlxyXG4gICAgICogSW5jbHVzaW9uIG1hcmtlcnMgYXJlIGxvY2F0ZWQgYmVmb3JlIHJlc29sdmluZyBhbnkgaW5jbHVzaW9uLlxyXG4gICAgICogSW5jbHVzaW9ucyBhcmUgdGhlbiByZXNvbHZlZCBzZXF1ZW50aWFsbHkgaW4gcmVnaXN0cmF0aW9uIG9yZGVyLlxyXG4gICAgICpcclxuICAgICAqIFRoZSByZXN1bHRpbmcgbm9kZXMgYmVsb25nIHRvIGEgZGV0YWNoZWQgRG9jdW1lbnRGcmFnbWVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxEb2N1bWVudEZyYWdtZW50Pn0gUmVuZGVyZWQgSFRNTCBmcmFnbWVudC5cclxuICAgICAqIEB0aHJvd3Mge0Vycm9yfSBJZiBhbiBpbmNsdXNpb24gbWFya2VyIGlzIGludmFsaWQsIGR1cGxpY2F0ZWQgb3IgbWlzc2luZy5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVzb2x2ZSgpIHtcclxuICAgICAgICBpZiAodGhpcy4jcmVzb2x2ZVN0YXJ0ZWQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignUmVuZGVyIGNvbnRleHQgcmVzb2x1dGlvbiBoYXMgYWxyZWFkeSBzdGFydGVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0aGlzLiNyZXNvbHZlU3RhcnRlZCA9IHRydWVcclxuXHJcbiAgICAgICAgY29uc3QgdGVtcGxhdGUgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCd0ZW1wbGF0ZScpXHJcbiAgICAgICAgdGVtcGxhdGUuaW5uZXJIVE1MID0gdGhpcy4jb3V0LmpvaW4oJycpXHJcblxyXG4gICAgICAgIGNvbnN0IHNsb3RzID0gbmV3IE1hcCgpXHJcblxyXG4gICAgICAgIGNvbnN0IHdhbGtlciA9IGRvY3VtZW50LmNyZWF0ZVRyZWVXYWxrZXIodGVtcGxhdGUuY29udGVudCwgTm9kZUZpbHRlci5TSE9XX0NPTU1FTlQpXHJcblxyXG4gICAgICAgIHdoaWxlICh3YWxrZXIubmV4dE5vZGUoKSkge1xyXG4gICAgICAgICAgICBjb25zdCBub2RlID0gd2Fsa2VyLmN1cnJlbnROb2RlXHJcbiAgICAgICAgICAgIGNvbnN0IG1hdGNoID0gL15cXFtjbGlwLXNsb3Q6KDB8WzEtOV1cXGQqKVxcXSQvLmV4ZWMobm9kZS5kYXRhKVxyXG5cclxuICAgICAgICAgICAgaWYgKCFtYXRjaCkge1xyXG4gICAgICAgICAgICAgICAgY29udGludWVcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgY29uc3QgaW5kZXggPSBOdW1iZXIobWF0Y2hbMV0pXHJcblxyXG4gICAgICAgICAgICBpZiAoaW5kZXggPj0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoIHx8IHNsb3RzLmhhcyhpbmRleCkpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgaW5jbHVkZSBzbG90OiAke25vZGUuZGF0YX1gKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBzbG90cy5zZXQoaW5kZXgsIG5vZGUpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoc2xvdHMuc2l6ZSAhPT0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEluY2x1ZGVzIG1pc21hdGNoOiAke3Nsb3RzLnNpemV9IHZzICR7dGhpcy4jaW5jbHVkZXMubGVuZ3RofWApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuI2luY2x1ZGVzLmxlbmd0aDsgaSsrKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHsgbmFtZSwgb3B0aW9ucyB9ID0gdGhpcy4jaW5jbHVkZXNbaV1cclxuXHJcbiAgICAgICAgICAgIGlmIChuYW1lLnN0YXJ0c1dpdGgoX2NsaXBQcmVmaXgpKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBjbGlwID0gYXdhaXQgY2xpcHMuY3JlYXRlKG5hbWUuc3Vic3RyaW5nKF9jbGlwUHJlZml4Lmxlbmd0aCksIG9wdGlvbnMpXHJcblxyXG4gICAgICAgICAgICAgICAgYXdhaXQgY2xpcC5pbmNsdWRlKHNsb3RzLmdldChpKSwgeyAuLi5vcHRpb25zLCBwb3NpdGlvbjogQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlIH0pXHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBmcmFnbWVudCA9IGF3YWl0IGNsaXBzLnJlbmRlcih0aGlzLiNjbGlwLCBuYW1lLCBvcHRpb25zKVxyXG5cclxuICAgICAgICAgICAgICAgIHNsb3RzLmdldChpKS5yZXBsYWNlV2l0aChmcmFnbWVudClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRlbXBsYXRlLmNvbnRlbnRcclxuICAgIH1cclxuXHJcbiAgICAjYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuI3Jlc29sdmVTdGFydGVkKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ0Nhbm5vdCBtb2RpZnkgYSByZW5kZXIgY29udGV4dCBhZnRlciByZXNvbHV0aW9uIGhhcyBzdGFydGVkLicpXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29uY2F0ZW5hdGVzIHRoZSByZXN1bHRzIG9mIGEgc3luY2hyb25vdXMgY2FsbGJhY2sgb3ZlciBhbiBpdGVyYWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgY2FsbGJhY2sgcmVjZWl2ZXMgZWFjaCBpdGVtIGFuZCBpdHMgemVyby1iYXNlZCBpdGVyYXRpb24gaW5kZXgsXHJcbiAgICAgKiB3aXRoIHRoZSBhc3NvY2lhdGVkIGNsaXAgYXMgaXRzIHRoaXMgdmFsdWUuXHJcbiAgICAgKiBOdWxsIGFuZCB1bmRlZmluZWQgcmVzdWx0cyBhcmUgb21pdHRlZC4gUmVzdWx0cyBhcmUgbm90IEhUTUwtZXNjYXBlZC5cclxuICAgICAqIE51bGwgb3IgdW5kZWZpbmVkIGl0ZW1zIGFyZSB0cmVhdGVkIGFzIGFuIGVtcHR5IGl0ZXJhYmxlLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7SXRlcmFibGU8Kj58bnVsbHx1bmRlZmluZWR9IGl0ZW1zIEl0ZW1zIHRvIGl0ZXJhdGUgb3Zlci5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oKiwgbnVtYmVyKTogKn0gY2FsbGJhY2sgU3luY2hyb25vdXMgcmVuZGVyaW5nIGNhbGxiYWNrLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ29uY2F0ZW5hdGVkIGNhbGxiYWNrIHJlc3VsdHMuXHJcbiAgICAgKi9cclxuICAgIGVhY2goaXRlbXMsIGNhbGxiYWNrKSB7XHJcbiAgICAgICAgY29uc3Qgb3V0ID0gW11cclxuICAgICAgICBcclxuICAgICAgICBsZXQgaW5kZXggPSAwXHJcbiAgICAgICAgZm9yIChjb25zdCBpdGVtIG9mIGl0ZW1zID8/IFtdKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gY2FsbGJhY2suY2FsbCh0aGlzLiNjbGlwLCBpdGVtLCBpbmRleCsrKVxyXG5cclxuICAgICAgICAgICAgaWYgKHZhbHVlICE9IG51bGwpIHtcclxuICAgICAgICAgICAgICAgIG91dC5wdXNoKHZhbHVlKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gb3V0LmpvaW4oJycpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb252ZXJ0cyBhIHZhbHVlIHRvIGEgc3RyaW5nIGFuZCBlc2NhcGVzIEhUTUwgc3BlY2lhbCBjaGFyYWN0ZXJzLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Kn0gdmFsdWUgVmFsdWUgdG8gZXNjYXBlLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gRXNjYXBlZCBzdHJpbmcuXHJcbiAgICAgKi9cclxuICAgIGVzY2FwZSh2YWx1ZSkge1xyXG4gICAgICAgIHJldHVybiBlc2NhcGUuaHRtbCh2YWx1ZSlcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKiBDTElQUyBPQkpFQ1RcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcblxyXG4vKipcclxuICogRm9ybWF0byBkZWwgbm9tYnJlIGRlIGxvcyBjbGlwcyAocGF0aC1saWtlKSwgdW5vIG8gdmFyaW9zIHNlZ21lbnRvcyBzZXBhcmFkb3MgXHJcbiAqIHBvciBcIi9cIiwgY2FkYSBzZWdtZW50bzogW0EtWmEtejAtOV8tXStcclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtSZWdFeHB9XHJcbiAqIEBjb25zdGFudFxyXG4gKi8gXHJcbmNvbnN0IF9jbGlwTmFtZVJlZ2V4cCA9IC9eW0EtWmEtejAtOV8tXSsoPzpcXC9bQS1aYS16MC05Xy1dKykqJC87XHJcblxyXG4vKipcclxuICogTG9uZ2l0dWQgbcOheGltYSBwZXJtaXRpZGEgcGFyYSBsb3Mgbm9tYnJlcyBkZSBjbGlwLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge251bWJlcn1cclxuICogQGNvbnN0YW50XHJcbiAqL1xyXG5jb25zdCBfY2xpcE5hbWVNYXhMZW5ndGggPSAyNTY7XHJcblxyXG4vKipcclxuICogQWp1c3RlcyBkZSBjb25maWd1cmFjacOzbi5cclxuICogQHR5cGUge09iamVjdH1cclxuICogQHByaXZhdGVcclxuICogQGNvbnN0YW50XHJcbiAqL1xyXG5jb25zdCBfc2V0dGluZ3MgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgYWN0aXZhciBlbCBtb2RvIGRlIGRlcHVyYWNpw7NuLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICBkZWJ1ZzogZmFsc2UsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSdXRhIGJhc2UgZG9uZGUgc2UgdWJpY2EgbGEgZGVmaW5pY2nDs24gZGUgbG9zIGNsaXBzLlxyXG4gICAgICogQHR5cGUge3N0cmluZ31cclxuICAgICAqIEBkZWZhdWx0ICcvY2xpcHMnXHJcbiAgICAgKi9cclxuICAgIGJhc2VQYXRoOiAnL2NsaXBzJyxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluZGljYSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRvcy5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgc3R5bGVzQnVuZGxlZDogZmFsc2UsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgbGFzIHBsYW50aWxsYXMgZXN0w6FuIHByZS1lbXBhcXVldGFkYXMuXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIHRlbXBsYXRlc0J1bmRsZWQ6IGZhbHNlXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBUaXBvcyBkZSBjbGlwcyByZWdpc3RyYWRvcyBwb3Igbm9tYnJlLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge01hcDxzdHJpbmcsIHR5cGVvZiBDbGlwPn1cclxuICovXHJcbmNvbnN0IF9jbGlwVHlwZXMgPSBuZXcgTWFwKClcclxuXHJcbi8qKlxyXG4gKiBJbXBvcnRhY2lvbmVzIGRlIGNsaXBzIHBlbmRpZW50ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIFByb21pc2U+fVxyXG4gKi9cclxuY29uc3QgX3BlbmRpbmdJbXBvcnRzID0gbmV3IE1hcCgpXHJcblxyXG4vKipcclxuICogRGVmaW5pY2lvbmVzIGRlIGNsaXBzIHBlbmRpZW50ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIFByb21pc2U+fVxyXG4gKi9cclxuY29uc3QgX3BlbmRpbmdEZWZpbml0aW9ucyA9IG5ldyBNYXAoKVxyXG5cclxuXHJcbi8qKlxyXG4gKiBUT0RPOiBGYWx0YSBkb2N1bWVudGFjacOzbi5cclxuICogXHJcbiAqIEBuYW1lc3BhY2VcclxuICovXHJcbmNvbnN0IGNsaXBzID0ge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQWN0dWFsaXphIGxvcyBhanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuIGVzcGVjaWZpY2Fkb3MuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gc2V0dGluZ3MgQWp1c3RlcyBkZSBjb25maWd1cmFjacOzbi5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLmRlYnVnXSBJbmRpY2Egc2kgYWN0aXZhciBlbCBtb2RvIGRlYnVnLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9ICBbc2V0dGluZ3MuYmFzZVBhdGhdIFJ1dGEgYmFzZSBkb25kZSBzZSBsb2NhbGl6YSBsYSBkZWZpbmljacOzbiBkZSBsb3MgY2xpcHMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy5zdHlsZXNCdW5kbGVkXSBJbmRpY2Egc2kgbG9zIGVzdGlsb3MgZXN0w6FuIHByZS1lbXBhcXVldGFkb3MuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy50ZW1wbGF0ZXNCdW5kbGVkXSBJbmRpY2Egc2kgbGFzIHBsYW50aWxsYXMgZXN0w6FuIHByZS1lbXBhcXVldGFkYXMuXHJcbiAgICAgKi9cclxuICAgIHNldHVwKHNldHRpbmdzKSB7XHJcbiAgICAgICAgT2JqZWN0LmFzc2lnbihfc2V0dGluZ3MsIHNldHRpbmdzKTtcclxuICAgIH0sXHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogRGVmaW5lcyBhIG5ldyBjbGlwIHR5cGUuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVW5pcXVlIGNsaXAgbmFtZS5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBwcm90byBDbGlwIHByb3RvdHlwZS5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gUmVzb2x2ZXMgdG8gdGhlIG5ldyBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBkZWZpbmUobmFtZSwgcHJvdG8pIHtcclxuICAgICAgICAvLyBTZSB2YWxpZGEgeSBub3JtYWxpemEgZWwgbm9tYnJlLlxyXG4gICAgICAgIGlmICh0eXBlb2YgbmFtZSAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IHN0cmluZyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbmFtZSA9IG5hbWUudHJpbSgpXHJcblxyXG4gICAgICAgIGlmICghbmFtZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogZW1wdHkgc3RyaW5nLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAobmFtZS5sZW5ndGggPiBfY2xpcE5hbWVNYXhMZW5ndGgpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFJhbmdlRXJyb3IoYEludmFsaWQgY2xpcCBuYW1lOiB0b28gbG9uZyAoJHtuYW1lLmxlbmd0aH0gPiAke19jbGlwTmFtZU1heExlbmd0aH0pLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIV9jbGlwTmFtZVJlZ2V4cC50ZXN0KG5hbWUpKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBleHBlY3RlZCBwYXRoLWxpa2Ugc3RyaW5nIHdpdGhvdXQgbGVhZGluZyBvciB0cmFpbGluZyBzbGFzaC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbGV0IHBlbmRpbmdcclxuICAgICAgICBcclxuICAgICAgICB3aGlsZSAoKHBlbmRpbmcgPSBfcGVuZGluZ0RlZmluaXRpb25zLmdldChuYW1lKSkpIHtcclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGF3YWl0IHBlbmRpbmdcclxuICAgICAgICAgICAgfSBjYXRjaCB7fVxyXG4gICAgICAgIH1cclxuICAgICAgICBcclxuICAgICAgICBwZW5kaW5nID0gUHJvbWlzZS5yZXNvbHZlKClcclxuICAgICAgICAgICAgLnRoZW4oKCkgPT4gX2RlZmluZUNsaXAobmFtZSwgcHJvdG8pKVxyXG4gICAgICAgICAgICAuZmluYWxseSgoKSA9PiBfcGVuZGluZ0RlZmluaXRpb25zLmRlbGV0ZShuYW1lKSlcclxuXHJcbiAgICAgICAgX3BlbmRpbmdEZWZpbml0aW9ucy5zZXQobmFtZSwgcGVuZGluZylcclxuXHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhIHVuYSBudWV2YSBpbnN0YW5jaWEgZGVsIHRpcG8gZGUgY2xpcCBlc3BlY2lmaWNhZG8gcG9yIG5vbWJyZS5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgdGlwbyBkZSBjbGlwIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7Q2xpcE9wdGlvbnN9IFtvcHRpb25zXSBPcGNpb25lcyBkZSBjcmVhY2nDs24gZGVsIGNsaXAuXHJcbiAgICAgKiBAcmV0dXJuIHtDbGlwfSBJbnN0YW5jaWEgZGVsIGNsaXAgY3JlYWRhLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBjcmVhdGUobmFtZSwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiBuYW1lICE9PSBcInN0cmluZ1wiIHx8ICEobmFtZSA9IG5hbWUudHJpbSgpKSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogbm9uLWVtcHR5IHN0cmluZyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuICAgICAgICBsZXQgY2xpcCA9IGF3YWl0IF9sb29rdXBDbGlwKG5hbWUpXHJcbiAgICAgICAgaWYgKCFjbGlwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYENsaXAgXCIke25hbWV9XCIgaXMgbm90IGRlZmluZWQuYCwgeyBjb2RlOiBDbGlwRXJyb3Iubm90RGVmaW5lZCB9KVxyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm4gbmV3IGNsaXAob3B0aW9ucylcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmNsdXllIHVuIGNsaXAgbyB1bmEgcGxhbnRpbGxhIGVuIGVsIGVsZW1lbnRvIG8gc2VsZWN0b3IgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCBjbGlwIG8gcGxhbnRpbGxhIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7RWxlbWVudH0gdGFyZ2V0IEVsZW1lbnRvIGVzcGVjaWZpY2Fkby4gXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIE9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICogQHNlZSBDbGlwI2NyZWF0ZVxyXG4gICAgICogQHNlZSBDbGlwI2luY2x1ZGVcclxuICAgICAqL1xyXG4gICAgYXN5bmMgaW5jbHVkZShuYW1lLCB0YXJnZXQsIG9wdGlvbnMpIHtcclxuICAgICAgICByZXR1cm4gKGF3YWl0IHRoaXMuY3JlYXRlKG5hbWUsIG9wdGlvbnMpKS5pbmNsdWRlKHRhcmdldCwgb3B0aW9ucyk7IFxyXG4gICAgfVxyXG5cclxufVxyXG5cclxuLyoqXHJcbiAqIExvb2tzIHVwIGEgY2xpcCBieSBuYW1lLCBpbXBvcnRpbmcgaXRzIGRlZmluaXRpb24gaWYgaXQgaXMgbm90IHJlZ2lzdGVyZWQuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIFRoZSBjbGlwIG5hbWUuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gQSBwcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIGNsaXAgY29uc3RydWN0b3IuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfbG9va3VwQ2xpcChuYW1lKSB7XHJcbiAgICBjb25zdCB0eXBlID0gX2NsaXBUeXBlcy5nZXQobmFtZSlcclxuICAgIGlmICh0eXBlKSB7XHJcbiAgICAgICAgcmV0dXJuIHR5cGVcclxuICAgIH1cclxuXHJcbiAgICBsZXQgcGVuZGluZyBcclxuICAgIFxyXG4gICAgcGVuZGluZyA9IF9wZW5kaW5nRGVmaW5pdGlvbnMuZ2V0KG5hbWUpXHJcbiAgICBpZiAocGVuZGluZykge1xyXG4gICAgICAgIHJldHVybiBwZW5kaW5nXHJcbiAgICB9XHJcblxyXG4gICAgcGVuZGluZyA9IF9wZW5kaW5nSW1wb3J0cy5nZXQobmFtZSlcclxuICAgIGlmIChwZW5kaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH1cclxuXHJcbiAgICBwZW5kaW5nID0gUHJvbWlzZS5yZXNvbHZlKClcclxuICAgICAgICAudGhlbigoKSA9PiBfaW1wb3J0Q2xpcChuYW1lKSlcclxuICAgICAgICAuZmluYWxseSgoKSA9PiBfcGVuZGluZ0ltcG9ydHMuZGVsZXRlKG5hbWUpKVxyXG5cclxuICAgIF9wZW5kaW5nSW1wb3J0cy5zZXQobmFtZSwgcGVuZGluZylcclxuXHJcbiAgICByZXR1cm4gcGVuZGluZ1xyXG59XHJcblxyXG4vKipcclxuICogQ2FyZ2EgZWwgbWFuZWphZG9yIGRlIHVuIGNsaXAgZXNwZWNpZmljYWRvIHBvciBub21icmUuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIGNsaXAuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gVGlwbyBkZWwgY2xpcCBjYXJnYWRvLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2ltcG9ydENsaXAobmFtZSkge1xyXG4gICAgLy8gVE9ETzogSW50cm9kdWNpciBhcXXDrSBwb3NpYmxlcyBtYXBlb3MgcGFyYSBidW5kbGVzLlxyXG4gICAgLypcclxuICAgICAgICBfc2V0dGluZ3MuYnVuZGxlcz8uZm9yRWFjaChidW5kbGUgPT4ge1xyXG4gICAgICAgICAgICBpZiAoYnVuZGxlLnBhdHRlcm4udGVzdChuYW1lKSkge1xyXG4gICAgICAgICAgICAgICAgbG9hZEJ1bmRsZShidW5kbGUucGF0aCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9KTtcclxuICAgICovXHJcblxyXG4gICAgY29uc3QgZXJyb3JzID0gW11cclxuXHJcbiAgICBmb3IgKGNvbnN0IHBhdGggb2YgW1xyXG4gICAgICAgICAgICBgJHtfc2V0dGluZ3MuYmFzZVBhdGh9LyR7bmFtZX0uanNgLFxyXG4gICAgICAgICAgICBgJHtfc2V0dGluZ3MuYmFzZVBhdGh9LyR7bmFtZX0vaW5kZXguanNgXSkge1xyXG4gICAgICAgICAgICAgICAgXHJcbiAgICAgICAgbGV0IHByb3RvXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICh7IGRlZmF1bHQ6IHByb3RvIH0gPSBhd2FpdCBpbXBvcnQocGF0aCkpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgZXJyb3JzLnB1c2gobmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGltcG9ydCBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCIuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZVxyXG4gICAgICAgICAgICB9KSlcclxuICAgICAgICAgICAgY29udGludWVcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNpIGxhIGRlZmluaWNpw7NuIGNhcmdhZGEgbm8gZXMgdsOhbGlkYSwgbm8gc2UgaW50ZW50YSBsYSBzaWd1aWVudGUgcnV0YS5cclxuICAgICAgICBpZiAocHJvdG8gPT09IG51bGwgfHwgdHlwZW9mIHByb3RvICE9PSAnb2JqZWN0Jykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGNsaXAgXCIke25hbWV9XCIgaW4gXCIke3BhdGh9XCI6IGRlZmF1bHQgZXhwb3J0IG11c3QgYmUgYW4gb2JqZWN0LmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSByZWdpc3RyYSB5IGRldnVlbHZlIGVsIHRpcG8gY2FyZ2Fkby5cclxuICAgICAgICByZXR1cm4gY2xpcHMuZGVmaW5lKG5hbWUsIHByb3RvKVxyXG4gICAgfVxyXG5cclxuICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEFsbCBpbXBvcnQgYXR0ZW1wdHMgZm9yIGNsaXAgXCIke25hbWV9XCIgZmFpbGVkLmAsIHtcclxuICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICBjYXVzZTogZXJyb3JzXHJcbiAgICB9KVxyXG59XHJcblxyXG4vKipcclxuICogRGVmaW5lcyBhIG5ldyBjbGlwIHR5cGUuXHJcbiAqXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIFVuaXF1ZSBjbGlwIG5hbWUuXHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBwcm90byBDbGlwIHByb3RvdHlwZS5cclxuICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBSZXNvbHZlcyB0byB0aGUgbmV3IGNsaXAgY29uc3RydWN0b3IuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfZGVmaW5lQ2xpcChuYW1lLCBwcm90bykge1xyXG5cclxuICAgIC8vIFNlIGNvbXBydWViYSBxdWUgZWwgdGlwbyBubyBlc3TDqSB5YSBkZWZpbmlkby5cclxuICAgIGlmIChfY2xpcFR5cGVzLmhhcyhuYW1lKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYENsaXAgXCIke25hbWV9XCIgaXMgYWxyZWFkeSBkZWZpbmVkLmAsIHtcclxuICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmFscmVhZHlEZWZpbmVkXHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSB2YWxpZGEgZWwgb2JqZXRvIHByb3RvdGlwby5cclxuICAgIGlmIChwcm90byA9PT0gbnVsbCB8fCB0eXBlb2YgcHJvdG8gIT09ICdvYmplY3QnKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBwcm90b3R5cGU6IG9iamVjdCByZXF1aXJlZC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlc3VlbHZlIGVsIHRpcG8gYmFzZSBkZWwgY2xpcC5cclxuICAgIGxldCBCYXNlQ2xpcCA9IENsaXBcclxuXHJcbiAgICBpZiAocHJvdG8uZXh0ZW5kcyAhPSBudWxsKSB7XHJcbiAgICAgICAgbGV0IGV4dCA9IHByb3RvLmV4dGVuZHNcclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBleHQgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgZXh0ZW5kczogc3RyaW5nIHJlcXVpcmVkLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBleHQgPSBleHQudHJpbSgpXHJcblxyXG4gICAgICAgIGlmICghZXh0KSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgZXh0ZW5kczogZW1wdHkgc3RyaW5nLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoZXh0ID09PSBuYW1lKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXh0ZW5kczogYSBjbGlwIGNhbm5vdCBleHRlbmQgaXRzZWxmLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICBCYXNlQ2xpcCA9IGF3YWl0IF9sb29rdXBDbGlwKGV4dClcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gbG9hZCBiYXNlIGNsaXAgXCIke2V4dH1cIiBmb3IgY2xpcCBcIiR7bmFtZX1cIi5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIUJhc2VDbGlwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgZXh0ZW5kczogY2xpcCBcIiR7ZXh0fVwiIG5vdCBkZWZpbmVkLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5ub3REZWZpbmVkXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGFkbWl0ZSB1biBvYmpldG8gcGxhbm8gbyB1bm8gcHJldmlhbWVudGUgdmluY3VsYWRvIGEgZXN0YSBjbGFzZSBiYXNlLlxyXG4gICAgY29uc3QgcGFyZW50ID0gT2JqZWN0LmdldFByb3RvdHlwZU9mKHByb3RvKVxyXG5cclxuICAgIGlmIChwYXJlbnQgIT09IE9iamVjdC5wcm90b3R5cGUgJiYgcGFyZW50ICE9PSBCYXNlQ2xpcC5wcm90b3R5cGUpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHByb3RvdHlwZTogcGxhaW4gb2JqZWN0IG9yIG9iamVjdCBsaW5rZWQgdG8gdGhlIGJhc2UgY2xpcCBwcm90b3R5cGUgcmVxdWlyZWQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBjcmVhIGxhIGNsYXNlIGRlbCBudWV2byBjbGlwLlxyXG4gICAgY29uc3QgQyA9IGNsYXNzIGV4dGVuZHMgQmFzZUNsaXAge31cclxuXHJcbiAgICAvLyBTZSBlc3RhYmxlY2UgZWwgcHJvdG90aXBvIGJhc2UgcGFyYSBwZXJtaXRpciBlbCB1c28gZGUgc3VwZXIuXHJcbiAgICBPYmplY3Quc2V0UHJvdG90eXBlT2YocHJvdG8sIEJhc2VDbGlwLnByb3RvdHlwZSlcclxuXHJcbiAgICAvLyBTZSBvYnRpZW5lbiBsb3MgZGVzY3JpcHRvcmVzLCBleGNsdXllbmRvIFwiY29uc3RydWN0b3JcIiwgXCJleHRlbmRzXCIgeSBcInN0eWxlc1wiLlxyXG4gICAgY29uc3QgZGVzYyA9IE9iamVjdC5nZXRPd25Qcm9wZXJ0eURlc2NyaXB0b3JzKHByb3RvKVxyXG4gICAgZGVsZXRlIGRlc2MuY29uc3RydWN0b3JcclxuICAgIGRlbGV0ZSBkZXNjLmV4dGVuZHNcclxuICAgIGRlbGV0ZSBkZXNjLnN0eWxlc1xyXG5cclxuICAgIC8vIFNlIGluY29ycG9yYW4gbG9zIG1pZW1icm9zIGFsIHByb3RvdGlwbyBkZSBsYSBjbGFzZS5cclxuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0aWVzKEMucHJvdG90eXBlLCBkZXNjKVxyXG5cclxuICAgIC8vIFNlIGFzaWduYSBhIGxhIGNsYXNlIGVsIG5vbWJyZSBkZWwgdGlwbyBkZSBjbGlwLlxyXG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KEMsICduYW1lJywge1xyXG4gICAgICAgIHZhbHVlOiBuYW1lLFxyXG4gICAgICAgIGNvbmZpZ3VyYWJsZTogdHJ1ZVxyXG4gICAgfSlcclxuXHJcbiAgICAvLyBTZSBpbXBvcnRhbiBsYSBlc3RpbG9zIHZpbmN1bGFkb3MgYWwgY2xpcC5cclxuICAgIGF3YWl0IF9pbXBvcnRDbGlwU3R5bGVzKG5hbWUsIHByb3RvLnN0eWxlcylcclxuXHJcbiAgICAvLyBTZSByZWdpc3RyYSB5IGRldnVlbHZlIGVsIGNvbnN0cnVjdG9yIGRlbCBudWV2byBjbGlwLlxyXG4gICAgX2NsaXBUeXBlcy5zZXQobmFtZSwgQylcclxuICAgIFxyXG4gICAgLy8gU2UgZGV2dWVsdmUgZWwgY29uc3RydWN0b3IgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICByZXR1cm4gQ1xyXG59XHJcblxyXG4vKipcclxuICogSW1wb3J0cyBzdHlsZXMgZm9yIHRoZSBzcGVjaWZpZWQgY2xpcC5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgQ2xpcCBuYW1lLlxyXG4gKiBAcGFyYW0ge3N0cmluZ3xGdW5jdGlvbnxIVE1MU3R5bGVFbGVtZW50fENTU1N0eWxlU2hlZXR9IFtzdHlsZXNdXHJcbiAqIFN0eWxlcyBvciBhIHN5bmNocm9ub3VzIG9yIGFzeW5jaHJvbm91cyBmdW5jdGlvbiB0aGF0IHJldHVybnMgdGhlbS5cclxuICogSWYgb21pdHRlZCBvciB1bmRlZmluZWQsIGF0dGVtcHRzIHRvIGxvYWQgdGhlIGRlZmF1bHQgc3R5bGVzaGVldCB1bmxlc3Mgc3R5bGVzIGFyZSBidW5kbGVkLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx2b2lkPn0gUmVzb2x2ZXMgd2hlbiBzdHlsZSBsb2FkaW5nIGFuZCBpbnNlcnRpb24gYXJlIGNvbXBsZXRlLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2ltcG9ydENsaXBTdHlsZXMobmFtZSwgc3R5bGVzKSB7XHJcbiAgICAvLyBMb3MgZXN0aWxvcyBzZSBwdWVkZW4gZGVmaW5pciBjb21vIHByb3BpZWRhZCBvIGNvbW8gZnVuY2nDs24uXHJcbiAgICBpZiAodHlwZW9mIHN0eWxlcyA9PT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgIHN0eWxlcyA9IGF3YWl0IHN0eWxlcygpXHJcbiAgICB9XHJcbiAgICAvLyBTaSBzZSBkZWZpbmVuIGNvbW8gSFRNTFN0eWxlRWxlbWVudCwgc2UgYcOxYWRlbiBkaXJlY3RhbWVudGUgYWwgaGVhZC5cclxuICAgIGlmIChzdHlsZXMgaW5zdGFuY2VvZiBIVE1MU3R5bGVFbGVtZW50KSB7XHJcbiAgICAgICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzdHlsZXMpXHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcbiAgICAvLyBTaSBzZSBkZWZpbmVuIGNvbW8gQ1NTU3R5bGVTaGVldCwgc2UgYcOxYWRlbiBhIGxhcyBob2phcyBkZSBlc3RpbG8gYWRvcHRhZGFzLlxyXG4gICAgaWYgKHN0eWxlcyBpbnN0YW5jZW9mIENTU1N0eWxlU2hlZXQpIHtcclxuICAgICAgICBpZiAoIWRvY3VtZW50LmFkb3B0ZWRTdHlsZVNoZWV0cy5pbmNsdWRlcyhzdHlsZXMpKSB7XHJcbiAgICAgICAgICAgIGRvY3VtZW50LmFkb3B0ZWRTdHlsZVNoZWV0cyA9IFsuLi5kb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMsIHN0eWxlc11cclxuICAgICAgICB9XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2kgZWwgY2xpcCBubyBkZWZpbmUgZXN0aWxvcyBlbiBjw7NkaWdvIHkgbm8gZXN0w6FuIGVtcGFxdWV0YWRvcywgc2UgaW50ZW50YSBjYXJnYXIgbGEgaG9qYSBkZSBlc3RpbG9zIHBvciBkZWZlY3RvIFxyXG4gICAgLy8gdWJpY2FkYSBlbiBsYSBtaXNtYSB1YmljYWNpw7NuIHF1ZSBlbCBjbGlwLlxyXG4gICAgaWYgKHN0eWxlcyA9PSBudWxsICYmICFfc2V0dGluZ3Muc3R5bGVzQnVuZGxlZCkge1xyXG4gICAgICAgIC8vIFRPRE86IE3DoXMgcXVlIHVuIGZsYWcgcXVlIG5vcyBpbmRpcXVlIHNpIGxvcyBlc3RpbG9zIGVzdMOhbiBlbXBhcXVldGFkb3MgbyBubywgbG8gcXVlIHJlYWxtZW50ZSBuZWNlc2l0YW1vcyBlcyBcclxuICAgICAgICAvLyB1bmEgZGVmaW5pY2nDs24gZGUgYnVuZGxlcyBjb24gbGEgZXNwZWNpZmljYWNpw7NuIGRlIG5vbWJyZXMgbyBwYXRyb25lcyBkZSBjbGlwcyBpbmNsdWlkb3MgZW4gY2FkYSBidW5kbGUsIGRlIFxyXG4gICAgICAgIC8vIGZvcm1hIHF1ZSBwb2RhbW9zIGludHJvZHVjaXIgYXF1w60gbGEgbMOzZ2ljYSBkZSBjYXJnYSBhZGVjdWFkYS5cclxuICAgICAgICBjb25zdCBwYXRoID0gYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9LyR7Q2xpcC5kZWZhdWx0U3R5bGVzTmFtZX0uY3NzYFxyXG5cclxuICAgICAgICBsZXQgcmVzXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIHJlcyA9IGF3YWl0IGZldGNoKHBhdGgpXHJcblxyXG4gICAgICAgICAgICBpZiAocmVzLm9rKSB7XHJcbiAgICAgICAgICAgICAgICBzdHlsZXMgPSBhd2FpdCByZXMudGV4dCgpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9IGNhdGNoIChlcnIpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGZldGNoIHN0eWxlcyBmb3IgY2xpcCBcIiR7bmFtZX1cIiBmcm9tIFwiJHtwYXRofVwiOiAke2Vyci5tZXNzYWdlfWAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2U6IGVyclxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFyZXMub2spIHtcclxuICAgICAgICAgICAgaWYgKHJlcy5zdGF0dXMgIT09IDQwNCAmJiByZXMuc3RhdHVzICE9PSA0MTApIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBsb2FkIHN0eWxlcyBmb3IgY2xpcCBcIiR7bmFtZX1cIiBmcm9tIFwiJHtwYXRofVwiOiAke3Jlcy5zdGF0dXNUZXh0fSAoJHtyZXMuc3RhdHVzfSlgLCB7XHJcbiAgICAgICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWRcclxuICAgICAgICAgICAgICAgIH0pXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChfc2V0dGluZ3MuZGVidWcpIHtcclxuICAgICAgICAgICAgICAgIGNvbnNvbGUud2FybihgTm8gc3R5bGVzIGZvdW5kIGZvciBjbGlwIFwiJHtuYW1lfVwiIGF0IFwiJHtwYXRofVwiLmApXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcbiAgICAgICAgICAgIFxyXG4gICAgfVxyXG5cclxuICAgIGlmIChzdHlsZXMgPT0gbnVsbCkge1xyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG5cclxuICAgIGlmICh0eXBlb2Ygc3R5bGVzICE9PSAnc3RyaW5nJykge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiOiBzdHJpbmcsIEhUTUxTdHlsZUVsZW1lbnQgb3IgQ1NTU3R5bGVTaGVldCByZXF1aXJlZC5gKVxyXG4gICAgfVxyXG5cclxuICAgIHN0eWxlcyA9IHN0eWxlcy50cmltKClcclxuXHJcbiAgICBpZiAoIXN0eWxlcykge1xyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG5cclxuICAgIGlmICghX3N0eWxlRWxlbWVudCkge1xyXG4gICAgICAgIF9zdHlsZUVsZW1lbnQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzdHlsZScpO1xyXG4gICAgICAgIF9zdHlsZUVsZW1lbnQuaWQgPSAnY2xpcHMtc3R5bGVzJztcclxuICAgICAgICBfc3R5bGVFbGVtZW50LnNldEF0dHJpYnV0ZSgnZGF0YS1zb3VyY2UnLCAnY2xpcHMnKTtcclxuICAgICAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKF9zdHlsZUVsZW1lbnQpO1xyXG4gICAgfVxyXG5cclxuICAgIF9zdHlsZUVsZW1lbnQudGV4dENvbnRlbnQgKz0gYFxcbi8qICR7bmFtZX0gKi9cXG4ke3N0eWxlc31cXG5gO1xyXG59XHJcblxyXG4vLyBHbG9iYWwgc2NvcGVcclxuaWYgKHdpbmRvdykge1xyXG4gICAgd2luZG93LmNsaXBzID0gY2xpcHNcclxufVxyXG5cclxuLy8gRXhwb3J0c1xyXG5leHBvcnQgZGVmYXVsdCBjbGlwcyIsImltcG9ydCBjbGlwcyBmcm9tICcuLi9jbGlwcy5qcyc7XHJcblxyXG5cclxuLyoqXHJcbiAqIFRpcG8gZGUgY2xpcCBiYXNlIHBhcmEgbGEgZGVmaW5pY2nDs24gZGUgdmlzdGFzIHF1ZSBzZSBwdWVkZW4gYWJyaXIgZGVudHJvIGRlIHVuIHZpZXdwb3J0LlxyXG4gKiBAY2xhc3MgVmlld0NsaXBcclxuICovXHJcbmNsaXBzLmRlZmluZSgndmlldycsIHtcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH0sXHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBzdHlsZXM6IC8qY3NzKi9gXHJcbiAgICAgICAgLnZpZXcge1xyXG4gICAgICAgICAgICBkaXNwbGF5OiBibG9jaztcclxuICAgICAgICAgICAgcG9zaXRpb246IGFic29sdXRlO1xyXG4gICAgICAgICAgICB0b3A6IDA7XHJcbiAgICAgICAgICAgIGxlZnQ6IDA7XHJcbiAgICAgICAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICAgICAgICBoZWlnaHQ6IDEwMCU7XHJcbiAgICAgICAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7ICAgICAgICAgICAgXHJcbiAgICAgICAgfVxyXG4gICAgYFxyXG5cclxufSlcclxuXHJcblxyXG4vKipcclxuICogVE9ETzogLi4uXHJcbiAqIEBjbGFzcyBWaWV3cG9ydENsaXBcclxuICovXHJcbmNsaXBzLmRlZmluZSgndmlld3BvcnQnLCB7XHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBleHRlbmRzOiAndmlldycsXHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBzdHlsZXM6IC8qY3NzKi9gXHJcbiAgICAgICAgLnZpZXdwb3J0IHt9XHJcbiAgICBgLFxyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjY3JlYXRlICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge1xyXG4gICAgICAgIHN1cGVyLmNyZWF0ZShvcHRpb25zKVxyXG4gICAgICAgIFxyXG4gICAgICAgIC8qKlxyXG4gICAgICAgICAqIE1hcGVvIGRlIHJ1dGFzLlxyXG4gICAgICAgICAqIEB0eXBlIHtWaWV3cG9ydFJvdXRlTm9kZVtdfVxyXG4gICAgICAgICAqL1xyXG4gICAgICAgIHRoaXMucm91dGVzID0gb3B0aW9ucy5yb3V0ZXMgfHwgW11cclxuICAgIH0sXHJcblxyXG4gICAgLyoqIEBzZWUgQ2xpcCNyZW5kZXIgKi9cclxuICAgIHJlbmRlcihvcHRpb25zKSB7XHJcbiAgICAgICAgcmV0dXJuIC8qaHRtbCovYFxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidmlld3BvcnQgdmlld1wiPjwvZGl2PlxyXG4gICAgICAgIGBcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBUT0RPOiBEb2N1bWVudGFyLi4uXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gcGF0aFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXVxyXG4gICAgICovXHJcbiAgICBhc3luYyBvcGVuKHBhdGgsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIGNvbnNvbGUubG9nKGBPcGVuaW5nICR7cGF0aH0uLi5gLCBvcHRpb25zKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGNvbnN0IHJvdXRlID0gdGhpcy5yb3V0ZXMuZmluZChyID0+IHIucGF0aCA9PT0gcGF0aClcclxuICAgICAgICBpZiAoIXJvdXRlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFJvdXRlIG5vdCBmb3VuZDogJHtwYXRofWApXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVybiBjbGlwcy5pbmNsdWRlKHJvdXRlLnZpZXcsIHRoaXMucm9vdCwgeyAuLi5vcHRpb25zIH0pXHJcbiAgICB9XHJcblxyXG59KVxyXG4iXSwibmFtZXMiOlsiQ2xpcEVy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
