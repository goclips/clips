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
 * Clips registrados por nombre.
 * 
 * @private
 * @type {Map<string, typeof Clip>}
 */
const _clipTypes = new Map();

/**
 * Clips pendientes de importación.
 * 
 * @private
 * @type {Map<string, typeof Promise>}
 */
const _clipImports = new Map();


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

        const type = _clipTypes.get(name);

        if (type) {
            return type
        }

        const promise = _defineClip(name, proto);

        _clipTypes.set(name, promise);

        promise.finally(() => {
            if (_clipTypes.get(name) === promise) {
                _clipTypes.delete(name);
            }
        });

        return promise


        // // Se comprueba si la definición del tipo está pendiente.
        // let promise = _definePromises.get(name)

        // if (promise) {
        //     return promise
        // }

        // // promise = Promise.resolve().then(() => _defineClip(name, proto))
        // promise = _defineClip(name, proto)

        // _definePromises.set(name, promise)

        // try {
        //     return await promise
        // } finally {
        //     _definePromises.delete(name)
        // }





        // // Se devuelve el tipo registrado o la promesa pendiente.
        // const type = await _clipTypes.get(name)
        // 
        // if (type) {
        //     return type
        // }
        // 
        // // Se difiere la definición para registrar primero su promesa.
        // const promise = Promise.resolve().then(() => _defineClip(name, proto))
        // 
        // _clipTypes.set(name, promise)
        // 
        // try {
        //     return await promise
        // } catch (err) {
        //     if (_clipTypes.get(name) === promise) {
        //         _clipTypes.delete(name)
        //     }
        // 
        //     throw err
        // }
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
        let clip = await _getClipType(name);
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
 * Comprueba si el tipo del clip especificado está cargado. Si no está registrado lo intenta cargar.
 * 
 * @private
 * @param {string} name Nombre del clip.
 * @returns {Promise<typeof Clip>} Tipo del clip cargado.
 */
async function _getClipType(name) {
    // TODO: No deberíamos normalizar el nombre antes?

    const type = _clipTypes.get(name);

    if (type) {
        return type
    }

    let promise = _clipImports.get(name);

    if (promise) {
        return promise
    }

    _clipImports.set(name, promise = _importClip(name));


    try {
        return await promise
    } finally {
        _clipImports.delete(name);
    }

    // let promise

    // promise = _definePromises.get(name)

    // if (promise) {
    //     return promise
    // }

    // promise = _importPromises.get(name)

    // if (promise) {
    //     return promise
    // }

    // // promise = Promise.resolve().then(() => _importClip(name))
    // promise = _importClip(name)

    // _importPromises.set(name, promise)

    // try {
    //     return await promise
    // } finally {
    //     _importPromises.delete(name)
    // }





    // const promise = Promise.resolve().then(() => _importClip(name))

    // _clipTypes.set(name, promise)

    // try {
    //     return await promise
    // } catch (err) {
    //     if (_clipTypes.get(name) === promise) {
    //         _clipTypes.delete(name)
    //     }

    //     throw err
    // }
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
            BaseClip = await _getClipType(ext);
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

export { clips as default };
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuZXNtLmpzIiwic291cmNlcyI6WyIuLi91dGlsL2VzY2FwZS5qcyIsIi4uL2NsaXBzLmpzIiwiLi4vYWRkLW9ucy92aWV3cy5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyJjb25zdCBIVE1MX0VTQ0FQRVMgPSB7XHJcbiAgICAnJic6ICcmYW1wOycsXHJcbiAgICAnPCc6ICcmbHQ7JyxcclxuICAgICc+JzogJyZndDsnLFxyXG4gICAgJ1wiJzogJyZxdW90OycsXHJcbiAgICBcIidcIjogJyYjMzk7J1xyXG59O1xyXG5cclxuZXhwb3J0IGRlZmF1bHQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogRXNjYXBhIGxvcyBjYXJhY3RlcmVzIGVzcGVjaWFsZXMgZW4gSFRNTC5cclxuICAgICAqIEBwYXJhbSB7Kn0geCBWYWxvciBlc3BlY2lmaWNhZG8uIFxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ2FkZW5hIGVzY2FwYWRhLlxyXG4gICAgICovXHJcbiAgICBodG1sOiAoeCkgPT4gU3RyaW5nKHgpLnJlcGxhY2UoL1smPD5cIiddL2csIChjaCkgPT4gSFRNTF9FU0NBUEVTW2NoXSksXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBFc2NhcGEgbG9zIGNhcmFjdGVyZXMgZXNwZWNpYWxlcyBlbiBsaXRlcmFsZXMgZGUgcGxhbnRpbGxhLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHN0ciBDYWRlbmEgZXNwZWNpZmljYWRhLiBcclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENhZGVuYSBlc2NhcGFkYS5cclxuICAgICAqL1xyXG4gICAgbGl0ZXJhbDogKHN0cikgPT4gc3RyXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcXFwvZywgXCJcXFxcXFxcXFwiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9gL2csIFwiXFxcXGBcIilcclxuICAgICAgICAucmVwbGFjZSgvXFwkXFx7L2csIFwiXFxcXCR7XCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcci9nLCBcIlxcXFxyXCIpXHJcblxyXG59OyIsIi8vIGNsaXBzLmpzXHJcblxyXG4vLyBpbXBvcnQgZWpzIGZyb20gJy4vdXRpbC9lanMuanMnXHJcbmltcG9ydCBlc2NhcGUgZnJvbSAnLi91dGlsL2VzY2FwZS5qcydcclxuXHJcbi8qKlxyXG4gKiBQcmVmaWpvIHBhcmEgZXNwZWNpZmljYXIgcmVmZXJlbmNpYXMgYSBjbGlwcyBlbiBpbmNsdXNpb25lcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtzdHJpbmd9XHJcbiAqL1xyXG5jb25zdCBfY2xpcFByZWZpeCA9ICdjbGlwOic7XHJcblxyXG4vKipcclxuICogRXhwcmVzacOzbiBwYXJhIHZlcmlmaWNhciBzaSB1bmEgY2FkZW5hIHNvbG8gY29udGllbmUgZXNwYWNpb3MuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7UmVnRXhwfVxyXG4gKi9cclxuLy8gY29uc3QgX3doaXRlc3BhY2VSZWdleHAgPSAvXlxccyokLztcclxuXHJcbi8qKlxyXG4gKiBNYXBzIHJvb3QgZWxlbWVudHMgdG8gY2xpcHMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxIVE1MRWxlbWVudCwgQ2xpcD59XHJcbiAqL1xyXG5jb25zdCBfcm9vdHMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogU3RvcmVzIHByaXZhdGUgc3RhdGUgZm9yIGNsaXBzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8Q2xpcCwge1xyXG4gKiAgICAgcm9vdDogSFRNTEVsZW1lbnR8bnVsbCxcclxuICogICAgIGxpc3RlbmVyczogTWFwLFxyXG4gKiAgICAgbG9hZFN0YXJ0ZWQ6IGZhbHNlLFxyXG4gKiAgICAgbG9hZFRpbWU6IDAgXHJcbiAqIH0+fVxyXG4gKi9cclxuY29uc3QgX3N0YXRlcyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBTaGFyZWQgc3R5bGUgZWxlbWVudCBjb250YWluaW5nIHRoZSBzdHlsZXMgb2YgcmVnaXN0ZXJlZCBjbGlwcy5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge0hUTUxTdHlsZUVsZW1lbnR8dW5kZWZpbmVkfVxyXG4gKi9cclxubGV0IF9zdHlsZUVsZW1lbnRcclxuXHJcblxyXG4vKipcclxuICogQmFzZSBjbGFzcyBmb3IgY2xpcHMuXHJcbiAqL1xyXG5jbGFzcyBDbGlwIHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEF2YWlsYWJsZSBpbmNsdXNpb24gcG9zaXRpb25zLlxyXG4gICAgICpcclxuICAgICAqIEBlbnVtIHtzdHJpbmd9XHJcbiAgICAgKi9cclxuICAgIHN0YXRpYyBQb3NpdGlvbiA9IE9iamVjdC5mcmVlemUoe1xyXG4gICAgICAgIHN0YXJ0OiAnc3RhcnQnLFxyXG4gICAgICAgIGVuZDogJ2VuZCcsXHJcbiAgICAgICAgYmVmb3JlOiAnYmVmb3JlJyxcclxuICAgICAgICBhZnRlcjogJ2FmdGVyJyxcclxuICAgICAgICByZXBsYWNlOiAncmVwbGFjZSdcclxuICAgIH0pXHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIENsaXAgaW5zdGFuY2UuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBDcmVhdGlvbiBvcHRpb25zLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihvcHRpb25zID0ge30pIHtcclxuICAgICAgICBfc3RhdGVzLnNldCh0aGlzLCB7XHJcbiAgICAgICAgICAgIHJvb3Q6IG51bGwsXHJcbiAgICAgICAgICAgIGxpc3RlbmVyczogbmV3IE1hcCgpLFxyXG4gICAgICAgICAgICBsb2FkU3RhcnRlZDogZmFsc2UsXHJcbiAgICAgICAgICAgIGxvYWRUaW1lOiAwXHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgdGhpcy5jcmVhdGUob3B0aW9ucylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgcm9vdCBlbGVtZW50LlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtFbGVtZW50fG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHJvb3QoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLnJvb3RcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgdHlwZSBuYW1lLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNsaXBOYW1lKCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLmNvbnN0cnVjdG9yLm5hbWVcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsb3Nlc3QgYW5jZXN0b3IgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBwYXJlbnRDbGlwKCkge1xyXG4gICAgICAgIGZvciAobGV0IGVsZW1lbnQgPSB0aGlzLnJvb3Q/LnBhcmVudEVsZW1lbnQ7IGVsZW1lbnQ7IGVsZW1lbnQgPSBlbGVtZW50LnBhcmVudEVsZW1lbnQpIHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICByZXR1cm4gY2xpcFxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gbnVsbFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW1tZWRpYXRlIGNoaWxkIGNsaXBzLCBleGNsdWRpbmcgdGhlaXIgZGVzY2VuZGFudHMuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXBbXX1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2hpbGRDbGlwcygpIHtcclxuICAgICAgICBjb25zdCBjbGlwcyA9IFtdXHJcblxyXG4gICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICBjbGlwcy5wdXNoKGNsaXApXHJcbiAgICAgICAgICAgICAgICByZXR1cm5cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBlbGVtZW50LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCByb290ID0gdGhpcy5yb290XHJcblxyXG4gICAgICAgIGlmIChyb290KSB7XHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2Ygcm9vdC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIGNsaXBzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBOdW1iZXIgb2YgaW1tZWRpYXRlIGNoaWxkIGNsaXBzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtudW1iZXJ9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNoaWxkQ291bnQoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuY2hpbGRDbGlwcy5sZW5ndGhcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFRpbWVzdGFtcCBvZiB0aGUgbGFzdCBzdWNjZXNzZnVsIGRhdGEgbG9hZCwgb3IgemVybyBpZiBub25lIGhhcyBjb21wbGV0ZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge251bWJlcn1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgbG9hZFRpbWUoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLmxvYWRUaW1lXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgY2xpcCBpbnN0YW5jZS4gQ2FsbGVkIGJ5IHRoZSBjb25zdHJ1Y3Rvci5cclxuICAgICAqIFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQ3JlYXRpb24gb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfVxyXG4gICAgICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluY2x1ZGVzIHRoZSBjbGlwIHJlbGF0aXZlIHRvIHRoZSBzcGVjaWZpZWQgdGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtFbGVtZW50fSB0YXJnZXQgVGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Q2xpcC5Qb3NpdGlvbn0gW29wdGlvbnMucG9zaXRpb249Q2xpcC5Qb3NpdGlvbi5lbmRdIFBvc2l0aW9uIHJlbGF0aXZlIHRvIHRoZSB0YXJnZXQgZWxlbWVudC5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPENsaXA+fSBSZXNvbHZlcyB0byB0aGlzIGNsaXAgYWZ0ZXIgcmVhZHkoKSBjb21wbGV0ZXMuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGluY2x1ZGUodGFyZ2V0LCBvcHRpb25zID0ge30pIHtcclxuICAgICAgICBvcHRpb25zID0geyAuLi5vcHRpb25zIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKTtcclxuICAgICAgICBjb25zdCBwcmV2aW91cyA9IHN0YXRlLmluY2x1ZGVQcm9taXNlID8/IFByb21pc2UucmVzb2x2ZSgpO1xyXG5cclxuICAgICAgICByZXR1cm4gYXdhaXQgKHN0YXRlLmluY2x1ZGVQcm9taXNlID0gcHJldmlvdXMuY2F0Y2goKCkgPT4ge30pLnRoZW4oKCkgPT4gXHJcbiAgICAgICAgICAgIF9pbmNsdWRlLmNhbGwodGhpcywgdGFyZ2V0LCBvcHRpb25zKSkpO1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVuZGVycyB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge1JlbmRlckNvbnRleHR9IGN0eCBSZW5kZXJpbmcgY29udGV4dC5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gQWRkaXRpb25hbCByZW5kZXJpbmcgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtEb2N1bWVudEZyYWdtZW50fEVsZW1lbnR8c3RyaW5nfFByb21pc2U8RG9jdW1lbnRGcmFnbWVudHxFbGVtZW50fHN0cmluZz59IFJlbmRlcmVkIGNvbnRlbnQuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlbmRlcihjdHgsIG9wdGlvbnMpIHtcclxuICAgICAgICAvLyBUT0RPOiBDcmVvIHF1ZSBsYSBpbXBsZW1lbnRhY2nDs24gcG9yIGRlZmVjdG8gZGViZXLDrWEgaW50ZW50YXIgcmVuZGVyaXphciBsYSBwbGFudGlsbGEgcG9yIGRlZmVjdG8uXHJcbiAgICAgICAgcmV0dXJuIC8qaHRtbCovYDxkaXYgZGF0YS1jbGlwPVwiJHt0aGlzLmNsaXBOYW1lfVwiPjwvZGl2PmBcclxuICAgICAgICAvLyByZXR1cm4gX3JlbmRlclRlbXBsYXRlKHRoaXMpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgZ2VuZXJhdGVkIGNvbnRlbnQgYW5kIGFkZHMgdGhlIG5lY2Vzc2FyeSBldmVudCBsaXN0ZW5lcnMuIENhbGxlZCBvbiBldmVyeSBpbmNsdXNpb24uXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLmZyZXNoPWZhbHNlXSBXaGV0aGVyIHRoZSByb290IGVsZW1lbnQgd2FzIG5ld2x5IGNyZWF0ZWQuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZHxQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICByZWFkeShvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogTG9hZHMgYWRkaXRpb25hbCBkYXRhLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHsqfFByb21pc2U8Kj59IERhdGEgcGFzc2VkIHRvIHVwZGF0ZSgpLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBsb2FkKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBVcGRhdGVzIHRoZSBjbGlwIGNvbnRlbnQgYWZ0ZXIgbG9hZGluZyBhZGRpdGlvbmFsIGRhdGEuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHsqfSBvcHRpb25zLmRhdGEgTG9hZGVkIGRhdGEuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZHxQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICBhc3luYyB1cGRhdGUob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluaXRpYXRlcyB0aGUgcmVsb2FkIG9mIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICBhc3luYyByZWxvYWQob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xlYXJzIHRoZSBjbGlwIGNvbnRlbnQgc28gaXQgY2FuIGJlIHJlbmRlcmVkIGFnYWluLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqL1xyXG4gICAgY2xlYXIob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogU2hvd3Mgb3IgaGlkZXMgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2hvd10gV2hldGhlciB0byBzaG93IHRoZSBjbGlwLiBJZiBvbWl0dGVkLCB0b2dnbGVzIGl0cyB2aXNpYmlsaXR5LlxyXG4gICAgICovXHJcbiAgICB0b2dnbGUoc2hvdykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2hlY2tzIHdoZXRoZXIgdGhlIGNsaXAgaXMgdmlzaWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gV2hldGhlciB0aGUgY2xpcCBpcyB2aXNpYmxlLlxyXG4gICAgICovXHJcbiAgICBpc1Zpc2libGUoKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIHRoZSBjbGlwIGZyb20gdGhlIERPTS5cclxuICAgICAqL1xyXG4gICAgcmVtb3ZlKCkge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRGVzdHJveXMgdGhlIGNsaXAgYW5kIHJlbGVhc2VzIGl0cyByZXNvdXJjZXMuXHJcbiAgICAgKi9cclxuICAgIGRlc3Ryb3koKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZWdpc3RlcnMgYW4gZXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oQ2xpcEV2ZW50KTogdm9pZH0gbGlzdGVuZXIgRXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBvbih0eXBlLCBsaXN0ZW5lcikge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICh0eXBlb2YgbGlzdGVuZXIgIT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCBsaXN0ZW5lcjogYSBmdW5jdGlvbiBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgICAgICBsZXQgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAoIWxpc3RlbmVycykge1xyXG4gICAgICAgICAgICBzdGF0ZS5saXN0ZW5lcnMuc2V0KHR5cGUsIGxpc3RlbmVycyA9IG5ldyBTZXQoKSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGxpc3RlbmVycy5hZGQobGlzdGVuZXIpXHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIGFuIGV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKENsaXBFdmVudCk6IHZvaWR9IGxpc3RlbmVyIEV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgb2ZmKHR5cGUsIGxpc3RlbmVyKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBsaXN0ZW5lciAhPT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IGxpc3RlbmVyOiBhIGZ1bmN0aW9uIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcbiAgICAgICAgY29uc3QgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgIGxpc3RlbmVycy5kZWxldGUobGlzdGVuZXIpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzLnNpemUgPT09IDApIHtcclxuICAgICAgICAgICAgICAgIHN0YXRlLmxpc3RlbmVycy5kZWxldGUodHlwZSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEZpcmVzIGFuIGV2ZW50IHN5bmNocm9ub3VzbHkuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd8Q2xpcEV2ZW50fHt0eXBlOiBzdHJpbmcsIGRldGFpbD86ICp9fSBldmVudCBFdmVudCB0byBmaXJlLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBEaXNwYXRjaCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufCdwb3N0J30gW29wdGlvbnMuc3ByZWFkPWZhbHNlXVxyXG4gICAgICogV2hldGhlciB0byBwcm9wYWdhdGUgdG8gZGVzY2VuZGFudHM6IHRydWUgZm9yIHByZW9yZGVyLCAncG9zdCcgZm9yIHBvc3RvcmRlci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIGZpcmUoZXZlbnQsIHsgc3ByZWFkID0gZmFsc2UgfSA9IHt9KSB7XHJcbiAgICAgICAgLy8gU2Ugbm9ybWFsaXphIGVsIGV2ZW50by5cclxuICAgICAgICBpZiAoIShldmVudCBpbnN0YW5jZW9mIENsaXBFdmVudCkpIHtcclxuICAgICAgICAgICAgaWYgKHR5cGVvZiBldmVudCA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50ID0gbmV3IENsaXBFdmVudChldmVudClcclxuICAgICAgICAgICAgfSBlbHNlIGlmICh0eXBlb2YgZXZlbnQgPT09ICdvYmplY3QnICYmIGV2ZW50ICE9PSBudWxsICYmIHR5cGVvZiBldmVudC50eXBlID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgZXZlbnQgPSBuZXcgQ2xpcEV2ZW50KGV2ZW50LnR5cGUsIGV2ZW50LmRldGFpbClcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoXHJcbiAgICAgICAgICAgICAgICAgICAgJ0ludmFsaWQgZXZlbnQ6IGV4cGVjdGVkIGEgdHlwZSBzdHJpbmcsIGEgQ2xpcEV2ZW50LCBvciBhbiBvYmplY3Qgd2l0aCBhIHN0cmluZyBcInR5cGVcIiBwcm9wZXJ0eS4nXHJcbiAgICAgICAgICAgICAgICApXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHZhbGlkYW4gbGFzIG9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICAgIGlmIChzcHJlYWQgIT09IGZhbHNlICYmIHNwcmVhZCAhPT0gdHJ1ZSAmJiBzcHJlYWQgIT09ICdwb3N0Jykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHNwcmVhZDogZXhwZWN0ZWQgZmFsc2UsIHRydWUsIG9yIFwicG9zdFwiLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBldmVudFN0YXRlID0gX2V2ZW50U3RhdGVzLmdldChldmVudClcclxuXHJcbiAgICAgICAgLy8gU2UgaW1waWRlIGVtaXRpciBsYSBtaXNtYSBpbnN0YW5jaWEgZGVsIGV2ZW50byBtaWVudHJhcyBzZSBlc3TDoSBwcm9jZXNhbmRvLlxyXG4gICAgICAgIGlmIChldmVudFN0YXRlLnRhcmdldCAhPT0gbnVsbCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgZXZlbnQgaXMgYWxyZWFkeSBiZWluZyBkaXNwYXRjaGVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBkaXNwYXRjaCA9IGNsaXAgPT4ge1xyXG4gICAgICAgICAgICAvLyBTZSBwcm9wYWdhIGVuIHBvc3RvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gJ3Bvc3QnKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGNsaXAuY2hpbGRDbGlwcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGRpc3BhdGNoKGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBTZSBlamVjdXRhbiBsb3MgbGlzdGVuZXJzIGRlIGVzdGUgY2xpcC5cclxuICAgICAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldChjbGlwKVxyXG4gICAgICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KGV2ZW50LnR5cGUpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBwcmV2aW91c1RhcmdldCA9IGV2ZW50U3RhdGUuY3VycmVudFRhcmdldFxyXG4gICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gY2xpcFxyXG5cclxuICAgICAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZm9yIChjb25zdCBsaXN0ZW5lciBvZiBbLi4ubGlzdGVuZXJzXSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbGlzdGVuZXIuY2FsbChjbGlwLCBldmVudClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zb2xlLmVycm9yKFxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGBFcnJvciBjYWxsaW5nIGV2ZW50IGxpc3RlbmVyIFwiJHtldmVudC50eXBlfVwiIGluIGNsaXAgXCIke2NsaXAuY2xpcE5hbWV9XCI6YCxcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBlcnJcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH0gZmluYWxseSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gcHJldmlvdXNUYXJnZXRcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgLy8gU2UgcHJvcGFnYSBlbiBwcmVvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gdHJ1ZSkge1xyXG4gICAgICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBjbGlwLmNoaWxkQ2xpcHMpIHtcclxuICAgICAgICAgICAgICAgICAgICBkaXNwYXRjaChjaGlsZClcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSB0aGlzXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIGRpc3BhdGNoKHRoaXMpXHJcbiAgICAgICAgfSBmaW5hbGx5IHtcclxuICAgICAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSBudWxsXHJcbiAgICAgICAgICAgIGV2ZW50U3RhdGUuY3VycmVudFRhcmdldCA9IG51bGxcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFBlcmZvcm1zIHRoZSBjbGlwIGluY2x1c2lvbi5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHRoaXMge0NsaXB9XHJcbiAqIEBzZWUgQ2xpcCNpbmNsdWRlXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgLy8gU2UgdmFsaWRhIGVsIGRlc3Rpbm8uXHJcbiAgICBpZiAoIXRhcmdldCB8fCAodGFyZ2V0Lm5vZGVUeXBlICE9PSBOb2RlLkVMRU1FTlRfTk9ERSAmJiB0YXJnZXQubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgdGFyZ2V0OiBtdXN0IGJlIGFuIEVsZW1lbnQgb3IgQ29tbWVudC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHZhbGlkYSBsYSBwb3NpY2nDs24gZXNwZWNpZmljYWRhIHkgc2UgcmV0aXJhIGxhIG9wY2nDs24gcGFyYSBldml0YXIgYXJyYXN0cmFybGEuXHJcbiAgICBjb25zdCBwb3NpdGlvbiA9IG9wdGlvbnMucG9zaXRpb24gPz8gQ2xpcC5Qb3NpdGlvbi5lbmRcclxuICAgIGlmICghT2JqZWN0LnZhbHVlcyhDbGlwLlBvc2l0aW9uKS5pbmNsdWRlcyhwb3NpdGlvbikpIHtcclxuICAgICAgICB0aHJvdyBuZXcgUmFuZ2VFcnJvcihgSW52YWxpZCBwb3NpdGlvbjogJHtTdHJpbmcocG9zaXRpb24pfS5gKVxyXG4gICAgfVxyXG4gICAgZGVsZXRlIG9wdGlvbnMucG9zaXRpb25cclxuXHJcbiAgICAvLyBMb3MgY29tZW50YXJpb3Mgbm8gcHVlZGVuIGNvbnRlbmVyIG5vZG9zLlxyXG4gICAgaWYgKHRhcmdldC5ub2RlVHlwZSA9PT0gTm9kZS5DT01NRU5UX05PREUgJiYgKHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLnN0YXJ0IHx8IHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLmVuZCkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHBvc2l0aW9uOiBzdGFydCBhbmQgZW5kIHJlcXVpcmUgYW4gRWxlbWVudCB0YXJnZXQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBjb21wcnVlYmEgbGFzIHBvc2ljaW9uZXMgcXVlIHJlcXVpZXJlbiBxdWUgZWwgZWxlbWVudG8gZGVzdGlubyBlc3TDqSBjb250ZW5pZG8gZW4gb3RybyBlbGVtZW50by5cclxuICAgIGlmIChbQ2xpcC5Qb3NpdGlvbi5iZWZvcmUsIENsaXAuUG9zaXRpb24uYWZ0ZXIsIENsaXAuUG9zaXRpb24ucmVwbGFjZV0uaW5jbHVkZXMocG9zaXRpb24pICYmICF0YXJnZXQucGFyZW50Tm9kZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgdGFyZ2V0OiBtdXN0IGhhdmUgYSBwYXJlbnQgbm9kZSBmb3IgcG9zaXRpb24gXCIke3Bvc2l0aW9ufVwiLmApXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVjdXBlcmEgZWwgZXN0YWRvIGRlbCBjbGlwLlxyXG4gICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgIC8vIFNlIGdlbmVyYSBsYSByYcOteiBzaSB0b2RhdsOtYSBubyBleGlzdGUuICAgIFxyXG4gICAgbGV0IHJvb3QgPSBzdGF0ZS5yb290LCBmcmVzaCA9IGZhbHNlXHJcbiAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICBjb25zdCBjdHggPSBuZXcgUmVuZGVyQ29udGV4dCh0aGlzKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGxldCByZXN1bHRcclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICByZXN1bHQgPSBhd2FpdCB0aGlzLnJlbmRlcihjdHgsIG9wdGlvbnMpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHJlbmRlciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSk7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0ID09IG51bGwpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgTWlzc2luZyByZW5kZXIgb3V0cHV0IGZvciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0Lm5vZGVUeXBlID09PSBOb2RlLkVMRU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICByb290ID0gcmVzdWx0O1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGlmICh0eXBlb2YgcmVzdWx0ID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgY3R4LnByaW50KHJlc3VsdClcclxuICAgICAgICAgICAgICAgIHJlc3VsdCA9IGF3YWl0IGN0eC5yZXNvbHZlKClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKHJlc3VsdC5ub2RlVHlwZSA9PT0gTm9kZS5ET0NVTUVOVF9GUkFHTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IG5vZGUgb2YgcmVzdWx0LmNoaWxkTm9kZXMpIHtcclxuICAgICAgICAgICAgICAgICAgICBpZiAobm9kZS5ub2RlVHlwZSA9PT0gTm9kZS5FTEVNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHJvb3QpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ011bHRpcGxlIHJvb3QgZWxlbWVudHMgYXJlIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICAgICAgcm9vdCA9IG5vZGVcclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgPT09IE5vZGUuVEVYVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChub2RlLmRhdGEudHJpbSgpLmxlbmd0aCA+IDApIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RleHQgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50IGlzIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuc3VwcG9ydGVkIG5vZGUgdHlwZSAoJHtub2RlLm5vZGVUeXBlfSkgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50LmApXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignTWlzc2luZyBjbGlwIHJvb3Q6IHJlbmRlcigpIG11c3QgcmV0dXJuIGFuIEVsZW1lbnQsICcgKyBcclxuICAgICAgICAgICAgICAgICdvciBhIERvY3VtZW50RnJhZ21lbnQvSFRNTCBzdHJpbmcgY29udGFpbmluZyBhIHNpbmdsZSByb290IGVsZW1lbnQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBxdWUgZWwgbWlzbW8gZWxlbWVudG8gbm8gZXN0w6kgYXNvY2lhZG8gYSBvdHJvIGNsaXAuXHJcbiAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQocm9vdClcclxuICAgICAgICBpZiAoY2xpcCAmJiBjbGlwICE9PSB0aGlzKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ0NsaXAgcm9vdCBhbHJlYWR5IGJlbG9uZ3MgdG8gYW5vdGhlciBjbGlwLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSBpZGVudGlmaWNhIGVsIGVsZW1lbnRvIHJhw616IGRlbCBjbGlwLlxyXG4gICAgICAgIHJvb3Quc2V0QXR0cmlidXRlKCdkYXRhLWNsaXAnLCB0aGlzLmNsaXBOYW1lKVxyXG5cclxuICAgICAgICAvLyBTZSBpbmRpY2EgcXVlIGxhIHJhw616IGVzIGRlIHJlY2llbnRlIGNyZWFjacOzbi5cclxuICAgICAgICBmcmVzaCA9IHRydWVcclxuICAgIH1cclxuXHJcbiAgICAvLyBFbCBkZXN0aW5vIHB1ZWRlIGhhYmVyIGNhbWJpYWRvIGR1cmFudGUgZWwgcmVuZGVyaXphZG8uXHJcbiAgICBpZiAoW0NsaXAuUG9zaXRpb24uYmVmb3JlLCBDbGlwLlBvc2l0aW9uLmFmdGVyLCBDbGlwLlBvc2l0aW9uLnJlcGxhY2VdLmluY2x1ZGVzKHBvc2l0aW9uKSAmJiAhdGFyZ2V0LnBhcmVudE5vZGUpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgdGFyZ2V0IGVsZW1lbnQgbXVzdCBoYXZlIGEgcGFyZW50IGZvciB0aGlzIGluY2x1c2lvbiBwb3NpdGlvbi4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlY2hhemFuIGRlc3Rpbm9zIGRlbnRybyBkZSBsYSBwcm9waWEgcmHDrXouXHJcbiAgICBpZiAocm9vdC5jb250YWlucyh0YXJnZXQpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGhlIHRhcmdldCBlbGVtZW50IGNhbm5vdCBiZSBjb250YWluZWQgd2l0aGluIHRoZSBjbGlwIHJvb3QuJylcclxuICAgIH1cclxuXHJcbiAgICBpZiAoZnJlc2gpIHtcclxuICAgICAgICAvLyBTZSB2aW5jdWxhIGVsIGVsZW1lbnRvIHJhw616IGNvbiBsYSBpbnN0YW5jaWEgZGVsIGNsaXAuIFxyXG4gICAgICAgIF9yb290cy5zZXQocm9vdCwgdGhpcylcclxuXHJcbiAgICAgICAgLy8gU2UgZ3VhcmRhIGVsIGVsZW1lbnRvIHJhw616IGVuIGVsIGVzdGFkbyBpbnRlcm5vIGRlIGxhIGluc3RhbmNpYS5cclxuICAgICAgICBzdGF0ZS5yb290ID0gcm9vdFxyXG5cclxuICAgICAgICAvLyBSZWZlcmVuY2lhIHBhcmEgZGVwdXJhY2nDs24uXHJcbiAgICAgICAgLy8gVE9ETzogRGFybGUgdW4gcGVuc2FkYSBhIGxhIG5vbWVuY2xhdHVyYSBkZSBsYSBwcm9waWVkYWQuXHJcbiAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHJvb3QsICdfX2NsaXAnLCB7XHJcbiAgICAgICAgICAgIHZhbHVlOiB0aGlzLFxyXG4gICAgICAgICAgICBjb25maWd1cmFibGU6IHRydWVcclxuICAgICAgICB9KVxyXG4gICAgfSBcclxuXHJcbiAgICAvLyBTZSBndWFyZGEgc2kgbGEgcmHDrXogZXN0YWJhIGNvbmVjdGFkYSBhbnRlcyBkZSBpbmNsdWlybGEgZW4gZWwgZGVzdGluby5cclxuICAgIGNvbnN0IHdhc0Nvbm5lY3RlZCA9IHJvb3QuaXNDb25uZWN0ZWRcclxuXHJcbiAgICAvLyBSZWNlcHRvcmVzIGRlIGV2ZW50b3MuXHJcbiAgICBjb25zdCBldmVudFRhcmdldHMgPSB7XHJcbiAgICAgICAgZGV0YWNoOiBbXSwgYXR0YWNoOiBbXSAgICAgICAgXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgaW5zZXJ0YSBsYSByYcOtei5cclxuICAgIHN3aXRjaCAocG9zaXRpb24pIHtcclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uYWZ0ZXI6XHJcbiAgICAgICAgICAgIHRhcmdldC5hZnRlcihyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uYmVmb3JlOlxyXG4gICAgICAgICAgICB0YXJnZXQuYmVmb3JlKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlOlxyXG4gICAgICAgICAgICBjb25zdCBjb25uZWN0ZWQgPSB0YXJnZXQuaXNDb25uZWN0ZWRcclxuXHJcbiAgICAgICAgICAgIGlmICh0YXJnZXQuY29udGFpbnMocm9vdCkpIHtcclxuICAgICAgICAgICAgICAgIHRhcmdldC5iZWZvcmUocm9vdClcclxuICAgICAgICAgICAgICAgIHRhcmdldC5yZW1vdmUoKVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LnJlcGxhY2VXaXRoKHJvb3QpXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChjb25uZWN0ZWQpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIFsuLi5lbGVtZW50LmNoaWxkcmVuXSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICBcclxuICAgICAgICAgICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG4gICAgICAgICAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGV2ZW50VGFyZ2V0cy5kZXRhY2gucHVzaChjbGlwKVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KHRhcmdldCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLnN0YXJ0OlxyXG4gICAgICAgICAgICB0YXJnZXQucHJlcGVuZChyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uZW5kOlxyXG4gICAgICAgICAgICB0YXJnZXQuYXBwZW5kKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZGV0ZXJtaW5hIHNpIGVtaXRpciBlbCBldmVudG8gXCJhdHRhY2hcIiBvIFwiZGV0YWNoXCIgc29icmUgZWwgY2xpcCBpbmNsdcOtZG8geSBsb3MgY2xpcHMgY29udGVuaWRvcy5cclxuICAgIGNvbnN0IGlzQ29ubmVjdGVkID0gcm9vdC5pc0Nvbm5lY3RlZFxyXG4gICAgaWYgKGlzQ29ubmVjdGVkICE9PSB3YXNDb25uZWN0ZWQpIHtcclxuICAgICAgICBjb25zdCBjb2xsZWN0ID0gZWxlbWVudCA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCAmJiBpc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmF0dGFjaC5wdXNoKGNsaXApO1xyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGVsZW1lbnQuY2hpbGRyZW4pIHtcclxuICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwICYmICFpc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmRldGFjaC5wdXNoKGNsaXApO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb2xsZWN0KHJvb3QpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZW1pdGVuIGxvcyBldmVudG9zIGNvcnJlc3BvbmRpZW50ZXMuXHJcbiAgICBmb3IgKGNvbnN0IGV2ZW50IG9mIE9iamVjdC5rZXlzKGV2ZW50VGFyZ2V0cykpIHtcclxuICAgICAgICBmb3IgKGNvbnN0IGNsaXAgb2YgZXZlbnRUYXJnZXRzW2V2ZW50XSkge1xyXG4gICAgICAgICAgICAvLyBUT0RPOiBFdmFsdWFyIHF1ZSBwYXNhIHNpIGxhIHByb3BhZ2FjacOzbiBkZWwgZXZlbnRvIGZhbGxhLlxyXG4gICAgICAgICAgICBjbGlwLmZpcmUoZXZlbnQpO1xyXG4gICAgICAgIH0gICAgXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgbGxhbWEgYWwgcmVhZHkgZW4gY2FkYSBpbmNsdXNpw7NuLlxyXG4gICAgdHJ5IHtcclxuICAgICAgICBhd2FpdCB0aGlzLnJlYWR5KHsgLi4ub3B0aW9ucywgZnJlc2gsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgIH0gY2F0Y2ggKGVycikge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byByZWFkeSBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2U6IGVyciB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGluaWNpYSBsYSBjYXJnYSBkZSBkYXRvcyBhZGljaW9uYWxlcy5cclxuICAgIGlmICghc3RhdGUubG9hZFN0YXJ0ZWQpIHtcclxuICAgICAgICBzdGF0ZS5sb2FkU3RhcnRlZCA9IHRydWU7XHJcblxyXG4gICAgICAgIHZvaWQgKGFzeW5jICgpID0+IHtcclxuICAgICAgICAgICAgbGV0IGRhdGFcclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGRhdGEgPSBhd2FpdCB0aGlzLmxvYWQoeyAuLi5vcHRpb25zLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICAgICAgICAgICAgICBzdGF0ZS5sb2FkVGltZSA9IERhdGUubm93KCkgICAgICAgICAgICBcclxuICAgICAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBsb2FkIGRhdGEgZm9yIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgYXdhaXQgdGhpcy51cGRhdGUoeyAuLi5vcHRpb25zLCBkYXRhLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICAgICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gdXBkYXRlIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSkoKS5jYXRjaChlcnIgPT4ge1xyXG4gICAgICAgICAgICBjb25zb2xlLmVycm9yKGVycik7XHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuICAgIFxyXG4gICAgLy8gU2UgZGV2dWVsdmUgbGEgcHJvcGlhIGluc3RhbmNpYS5cclxuICAgIHJldHVybiB0aGlzXHJcbn1cclxuXHJcblxyXG4vKiBDTElQIEVWRU5UXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogSW50ZXJuYWwgZXZlbnQgc3RhdGVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8Q2xpcEV2ZW50LCB7XHJcbiAqICAgICB0YXJnZXQ6IENsaXB8bnVsbCxcclxuICogICAgIGN1cnJlbnRUYXJnZXQ6IENsaXB8bnVsbFxyXG4gKiB9Pn1cclxuICovXHJcbmNvbnN0IF9ldmVudFN0YXRlcyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBFdmVudCBkaXNwYXRjaGVkIGJ5IGEgY2xpcC5cclxuICovXHJcbmNsYXNzIENsaXBFdmVudCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgY2xpcCBldmVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSBFdmVudCB0eXBlLlxyXG4gICAgICogQHBhcmFtIHsqfSBbZGV0YWlsXSBFdmVudCBkYXRhLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3Rvcih0eXBlLCBkZXRhaWwpIHtcclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgIT09ICdzdHJpbmcnIHx8IHR5cGUubGVuZ3RoID09PSAwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgdHlwZTogYSBub24tZW1wdHkgc3RyaW5nIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBfZXZlbnRTdGF0ZXMuc2V0KHRoaXMsIHtcclxuICAgICAgICAgICAgdGFyZ2V0OiBudWxsLFxyXG4gICAgICAgICAgICBjdXJyZW50VGFyZ2V0OiBudWxsXHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnRpZXModGhpcywge1xyXG4gICAgICAgICAgICB0eXBlOiB7XHJcbiAgICAgICAgICAgICAgICB2YWx1ZTogdHlwZSxcclxuICAgICAgICAgICAgICAgIGVudW1lcmFibGU6IHRydWVcclxuICAgICAgICAgICAgfSxcclxuICAgICAgICAgICAgZGV0YWlsOiB7XHJcbiAgICAgICAgICAgICAgICB2YWx1ZTogZGV0YWlsLFxyXG4gICAgICAgICAgICAgICAgZW51bWVyYWJsZTogdHJ1ZVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgdGhhdCBpbml0aWF0ZWQgdGhlIGN1cnJlbnQgZGlzcGF0Y2guXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgdGFyZ2V0KCkge1xyXG4gICAgICAgIHJldHVybiBfZXZlbnRTdGF0ZXMuZ2V0KHRoaXMpLnRhcmdldFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB3aG9zZSBsaXN0ZW5lcnMgYXJlIGN1cnJlbnRseSBiZWluZyBjYWxsZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY3VycmVudFRhcmdldCgpIHtcclxuICAgICAgICByZXR1cm4gX2V2ZW50U3RhdGVzLmdldCh0aGlzKS5jdXJyZW50VGFyZ2V0XHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBDbGlwIEVycm9yLlxyXG4gKi9cclxuY2xhc3MgQ2xpcEVycm9yIGV4dGVuZHMgRXJyb3Ige1xyXG5cclxuICAgIC8vIEPDs2RpZ29zIGRlIGVycm9yOlxyXG4gICAgc3RhdGljIGFscmVhZHlEZWZpbmVkICAgPSAnYWxyZWFkeV9kZWZpbmVkJ1xyXG4gICAgc3RhdGljIHJvb3RSZXF1aXJlZCAgICAgPSAncm9vdF9yZXF1aXJlZCdcclxuICAgIHN0YXRpYyBsb2FkRmFpbGVkICAgICAgID0gJ2xvYWRfZmFpbGVkJ1xyXG4gICAgc3RhdGljIG5vdERlZmluZWQgICAgICAgPSAnbm90X2RlZmluZWQnXHJcbiAgICBzdGF0aWMgbm90Rm91bmQgICAgICAgICA9ICdub3RfZm91bmQnXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb25zdHJ1Y3Rvci5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBtZXNzYWdlIERlc2NyaXBjacOzbiBkZWwgZXJyb3IuXHJcbiAgICAgKiBAcGFyYW0ge3sgY29kZT86IHN0cmluZywgY2F1c2U/OiBFcnJvciB8IEVycm9yW10gfX0gW29wdGlvbnNdIE9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihtZXNzYWdlLCB7IGNvZGUgPSBudWxsLCBjYXVzZSB9ID0ge30pIHtcclxuICAgICAgICBzdXBlcihTdHJpbmcobWVzc2FnZSksIGNhdXNlICE9PSB1bmRlZmluZWQgPyB7IGNhdXNlIH0gOiB1bmRlZmluZWQpXHJcblxyXG4gICAgICAgIHRoaXMubmFtZSA9ICdDbGlwRXJyb3InXHJcbiAgICAgICAgdGhpcy5jb2RlID0gY29kZVxyXG5cclxuICAgICAgICBpZiAoRXJyb3IuY2FwdHVyZVN0YWNrVHJhY2UpIHtcclxuICAgICAgICAgICAgRXJyb3IuY2FwdHVyZVN0YWNrVHJhY2UodGhpcywgQ2xpcEVycm9yKVxyXG4gICAgICAgIH1cclxuICAgIH1cclxufVxyXG5cclxuXHJcbi8qIFJFTkRFUiBDT05URVhUXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogQnVpbGRzIEhUTUwgb3V0cHV0IGFuZCByZXNvbHZlcyBuZXN0ZWQgY2xpcCBhbmQgdGVtcGxhdGUgaW5jbHVzaW9ucy5cclxuICpcclxuICogRWFjaCBjb250ZXh0IGJlbG9uZ3MgdG8gYSBjbGlwIGFuZCByZXByZXNlbnRzIGEgc2luZ2xlIHJlbmRlcmluZyBvcGVyYXRpb24uIEluY2x1c2lvbiBtYXJrZXJzIG11c3QgYXBwZWFyIGV4YWN0bHkgXHJcbiAqIG9uY2UgaW4gdGhlIGdlbmVyYXRlZCBIVE1MLlxyXG4gKi9cclxuY2xhc3MgUmVuZGVyQ29udGV4dCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBIVE1MIG91dHB1dCBjaHVua3MuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge3N0cmluZ1tdfVxyXG4gICAgICovXHJcbiAgICAjb3V0ID0gW11cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgYXNzb2NpYXRlZCB3aXRoIHRoaXMgcmVuZGVyaW5nIG9wZXJhdGlvbi5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcH1cclxuICAgICAqL1xyXG4gICAgI2NsaXAgPSBudWxsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBQZW5kaW5nIGluY2x1c2lvbnMsIGluIHJlZ2lzdHJhdGlvbiBvcmRlci5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7QXJyYXk8e25hbWU6IHN0cmluZywgb3B0aW9uczogT2JqZWN0fT59XHJcbiAgICAgKi9cclxuICAgICNpbmNsdWRlcyA9IFtdXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBXaGV0aGVyIHJlc29sdXRpb24gaGFzIHN0YXJ0ZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKi9cclxuICAgICNyZXNvbHZlU3RhcnRlZCA9IGZhbHNlXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgcmVuZGVyaW5nIGNvbnRleHQgYXNzb2NpYXRlZCB3aXRoIGEgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0NsaXB9IGNsaXAgQXNzb2NpYXRlZCBjbGlwLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihjbGlwKSB7XHJcbiAgICAgICAgdGhpcy4jY2xpcCA9IGNsaXBcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlZ2lzdGVycyBhbiBpbmNsdXNpb24gYW5kIHJldHVybnMgaXRzIEhUTUwgY29tbWVudCBtYXJrZXIuXHJcbiAgICAgKlxyXG4gICAgICogTmFtZXMgYmVnaW5uaW5nIHdpdGggdGhlIGNsaXAgcHJlZml4IGlkZW50aWZ5IGNsaXBzLiBPdGhlciBuYW1lcyBpZGVudGlmeSB0ZW1wbGF0ZXMuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIHJldHVybmVkIG1hcmtlciBtdXN0IGJlIGluY29ycG9yYXRlZCBpbnRvIHRoZSBIVE1MIG91dHB1dC4gSW5jbHVzaW9uIG9wdGlvbnMgYXJlIHNoYWxsb3ctY29waWVkIHdoZW4gcmVnaXN0ZXJlZC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBDbGlwIG9yIHRlbXBsYXRlIG5hbWUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIEluY2x1c2lvbiBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gSFRNTCBjb21tZW50IG1hcmtlci5cclxuICAgICAqL1xyXG4gICAgaW5jbHVkZShuYW1lLCBvcHRpb25zKSB7XHJcbiAgICAgICAgdGhpcy4jYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKVxyXG5cclxuICAgICAgICBjb25zdCBpbmRleCA9IHRoaXMuI2luY2x1ZGVzLmxlbmd0aFxyXG4gICAgICAgIHRoaXMuI2luY2x1ZGVzLnB1c2goeyBuYW1lLCBvcHRpb25zIH0pXHJcblxyXG4gICAgICAgIHJldHVybiBgPCEtLVtjbGlwLXNsb3Q6JHtpbmRleH1dLS0+YFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQXBwZW5kcyBhIHZhbHVlIHRvIHRoZSBIVE1MIG91dHB1dC5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgdmFsdWUgaXMgY29udmVydGVkIHRvIGEgc3RyaW5nIGJlZm9yZSBvcHRpb25hbGx5IGJlaW5nIGVzY2FwZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHsqfSB2YWx1ZSBWYWx1ZSB0byBhcHBlbmQuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtlc2M9ZmFsc2VdIFdoZXRoZXIgdG8gZXNjYXBlIEhUTUwgc3BlY2lhbCBjaGFyYWN0ZXJzLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR9XHJcbiAgICAgKi9cclxuICAgIHByaW50KHZhbHVlLCBlc2MgPSBmYWxzZSkge1xyXG4gICAgICAgIHRoaXMuI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKClcclxuXHJcbiAgICAgICAgdmFsdWUgPSBTdHJpbmcodmFsdWUpXHJcbiAgICAgICAgdGhpcy4jb3V0LnB1c2goZXNjID8gdGhpcy5lc2NhcGUodmFsdWUpIDogdmFsdWUpXHJcbiAgICB9XHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogUGFyc2VzIHRoZSBhY2N1bXVsYXRlZCBIVE1MIGFuZCByZXNvbHZlcyBhbGwgcmVnaXN0ZXJlZCBpbmNsdXNpb25zLlxyXG4gICAgICpcclxuICAgICAqIEluY2x1c2lvbiBtYXJrZXJzIGFyZSBsb2NhdGVkIGJlZm9yZSByZXNvbHZpbmcgYW55IGluY2x1c2lvbi5cclxuICAgICAqIEluY2x1c2lvbnMgYXJlIHRoZW4gcmVzb2x2ZWQgc2VxdWVudGlhbGx5IGluIHJlZ2lzdHJhdGlvbiBvcmRlci5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgcmVzdWx0aW5nIG5vZGVzIGJlbG9uZyB0byBhIGRldGFjaGVkIERvY3VtZW50RnJhZ21lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8RG9jdW1lbnRGcmFnbWVudD59IFJlbmRlcmVkIEhUTUwgZnJhZ21lbnQuXHJcbiAgICAgKiBAdGhyb3dzIHtFcnJvcn0gSWYgYW4gaW5jbHVzaW9uIG1hcmtlciBpcyBpbnZhbGlkLCBkdXBsaWNhdGVkIG9yIG1pc3NpbmcuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlc29sdmUoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuI3Jlc29sdmVTdGFydGVkKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1JlbmRlciBjb250ZXh0IHJlc29sdXRpb24gaGFzIGFscmVhZHkgc3RhcnRlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdGhpcy4jcmVzb2x2ZVN0YXJ0ZWQgPSB0cnVlXHJcblxyXG4gICAgICAgIGNvbnN0IHRlbXBsYXRlID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgndGVtcGxhdGUnKVxyXG4gICAgICAgIHRlbXBsYXRlLmlubmVySFRNTCA9IHRoaXMuI291dC5qb2luKCcnKVxyXG5cclxuICAgICAgICBjb25zdCBzbG90cyA9IG5ldyBNYXAoKVxyXG5cclxuICAgICAgICBjb25zdCB3YWxrZXIgPSBkb2N1bWVudC5jcmVhdGVUcmVlV2Fsa2VyKHRlbXBsYXRlLmNvbnRlbnQsIE5vZGVGaWx0ZXIuU0hPV19DT01NRU5UKVxyXG5cclxuICAgICAgICB3aGlsZSAod2Fsa2VyLm5leHROb2RlKCkpIHtcclxuICAgICAgICAgICAgY29uc3Qgbm9kZSA9IHdhbGtlci5jdXJyZW50Tm9kZVxyXG4gICAgICAgICAgICBjb25zdCBtYXRjaCA9IC9eXFxbY2xpcC1zbG90OigwfFsxLTldXFxkKilcXF0kLy5leGVjKG5vZGUuZGF0YSlcclxuXHJcbiAgICAgICAgICAgIGlmICghbWF0Y2gpIHtcclxuICAgICAgICAgICAgICAgIGNvbnRpbnVlXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGNvbnN0IGluZGV4ID0gTnVtYmVyKG1hdGNoWzFdKVxyXG5cclxuICAgICAgICAgICAgaWYgKGluZGV4ID49IHRoaXMuI2luY2x1ZGVzLmxlbmd0aCB8fCBzbG90cy5oYXMoaW5kZXgpKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGluY2x1ZGUgc2xvdDogJHtub2RlLmRhdGF9YClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgc2xvdHMuc2V0KGluZGV4LCBub2RlKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHNsb3RzLnNpemUgIT09IHRoaXMuI2luY2x1ZGVzLmxlbmd0aCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbmNsdWRlcyBtaXNtYXRjaDogJHtzbG90cy5zaXplfSB2cyAke3RoaXMuI2luY2x1ZGVzLmxlbmd0aH1gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLiNpbmNsdWRlcy5sZW5ndGg7IGkrKykge1xyXG4gICAgICAgICAgICBjb25zdCB7IG5hbWUsIG9wdGlvbnMgfSA9IHRoaXMuI2luY2x1ZGVzW2ldXHJcblxyXG4gICAgICAgICAgICBpZiAobmFtZS5zdGFydHNXaXRoKF9jbGlwUHJlZml4KSkge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgY2xpcCA9IGF3YWl0IGNsaXBzLmNyZWF0ZShuYW1lLnN1YnN0cmluZyhfY2xpcFByZWZpeC5sZW5ndGgpLCBvcHRpb25zKVxyXG5cclxuICAgICAgICAgICAgICAgIGF3YWl0IGNsaXAuaW5jbHVkZShzbG90cy5nZXQoaSksIHsgLi4ub3B0aW9ucywgcG9zaXRpb246IENsaXAuUG9zaXRpb24ucmVwbGFjZSB9KVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgZnJhZ21lbnQgPSBhd2FpdCBjbGlwcy5yZW5kZXIodGhpcy4jY2xpcCwgbmFtZSwgb3B0aW9ucylcclxuXHJcbiAgICAgICAgICAgICAgICBzbG90cy5nZXQoaSkucmVwbGFjZVdpdGgoZnJhZ21lbnQpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0ZW1wbGF0ZS5jb250ZW50XHJcbiAgICB9XHJcblxyXG4gICAgI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNyZXNvbHZlU3RhcnRlZCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdDYW5ub3QgbW9kaWZ5IGEgcmVuZGVyIGNvbnRleHQgYWZ0ZXIgcmVzb2x1dGlvbiBoYXMgc3RhcnRlZC4nKVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbmNhdGVuYXRlcyB0aGUgcmVzdWx0cyBvZiBhIHN5bmNocm9ub3VzIGNhbGxiYWNrIG92ZXIgYW4gaXRlcmFibGUuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIGNhbGxiYWNrIHJlY2VpdmVzIGVhY2ggaXRlbSBhbmQgaXRzIHplcm8tYmFzZWQgaXRlcmF0aW9uIGluZGV4LFxyXG4gICAgICogd2l0aCB0aGUgYXNzb2NpYXRlZCBjbGlwIGFzIGl0cyB0aGlzIHZhbHVlLlxyXG4gICAgICogTnVsbCBhbmQgdW5kZWZpbmVkIHJlc3VsdHMgYXJlIG9taXR0ZWQuIFJlc3VsdHMgYXJlIG5vdCBIVE1MLWVzY2FwZWQuXHJcbiAgICAgKiBOdWxsIG9yIHVuZGVmaW5lZCBpdGVtcyBhcmUgdHJlYXRlZCBhcyBhbiBlbXB0eSBpdGVyYWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0l0ZXJhYmxlPCo+fG51bGx8dW5kZWZpbmVkfSBpdGVtcyBJdGVtcyB0byBpdGVyYXRlIG92ZXIuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKCosIG51bWJlcik6ICp9IGNhbGxiYWNrIFN5bmNocm9ub3VzIHJlbmRlcmluZyBjYWxsYmFjay5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENvbmNhdGVuYXRlZCBjYWxsYmFjayByZXN1bHRzLlxyXG4gICAgICovXHJcbiAgICBlYWNoKGl0ZW1zLCBjYWxsYmFjaykge1xyXG4gICAgICAgIGNvbnN0IG91dCA9IFtdXHJcbiAgICAgICAgXHJcbiAgICAgICAgbGV0IGluZGV4ID0gMFxyXG4gICAgICAgIGZvciAoY29uc3QgaXRlbSBvZiBpdGVtcyA/PyBbXSkge1xyXG4gICAgICAgICAgICBjb25zdCB2YWx1ZSA9IGNhbGxiYWNrLmNhbGwodGhpcy4jY2xpcCwgaXRlbSwgaW5kZXgrKylcclxuXHJcbiAgICAgICAgICAgIGlmICh2YWx1ZSAhPSBudWxsKSB7XHJcbiAgICAgICAgICAgICAgICBvdXQucHVzaCh2YWx1ZSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIG91dC5qb2luKCcnKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29udmVydHMgYSB2YWx1ZSB0byBhIHN0cmluZyBhbmQgZXNjYXBlcyBIVE1MIHNwZWNpYWwgY2hhcmFjdGVycy5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0geyp9IHZhbHVlIFZhbHVlIHRvIGVzY2FwZS5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IEVzY2FwZWQgc3RyaW5nLlxyXG4gICAgICovXHJcbiAgICBlc2NhcGUodmFsdWUpIHtcclxuICAgICAgICByZXR1cm4gZXNjYXBlLmh0bWwodmFsdWUpXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyogQ0xJUFMgT0JKRUNUXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG5cclxuLyoqXHJcbiAqIEZvcm1hdG8gZGVsIG5vbWJyZSBkZSBsb3MgY2xpcHMgKHBhdGgtbGlrZSksIHVubyBvIHZhcmlvcyBzZWdtZW50b3Mgc2VwYXJhZG9zIFxyXG4gKiBwb3IgXCIvXCIsIGNhZGEgc2VnbWVudG86IFtBLVphLXowLTlfLV0rXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7UmVnRXhwfVxyXG4gKiBAY29uc3RhbnRcclxuICovIFxyXG5jb25zdCBfY2xpcE5hbWVSZWdleHAgPSAvXltBLVphLXowLTlfLV0rKD86XFwvW0EtWmEtejAtOV8tXSspKiQvO1xyXG5cclxuLyoqXHJcbiAqIExvbmdpdHVkIG3DoXhpbWEgcGVybWl0aWRhIHBhcmEgbG9zIG5vbWJyZXMgZGUgY2xpcC5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtudW1iZXJ9XHJcbiAqIEBjb25zdGFudFxyXG4gKi9cclxuY29uc3QgX2NsaXBOYW1lTWF4TGVuZ3RoID0gMjU2O1xyXG5cclxuLyoqXHJcbiAqIEFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24uXHJcbiAqIEB0eXBlIHtPYmplY3R9XHJcbiAqIEBwcml2YXRlXHJcbiAqIEBjb25zdGFudFxyXG4gKi9cclxuY29uc3QgX3NldHRpbmdzID0ge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGFjdGl2YXIgZWwgbW9kbyBkZSBkZXB1cmFjacOzbi5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgZGVidWc6IGZhbHNlLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUnV0YSBiYXNlIGRvbmRlIHNlIHViaWNhIGxhIGRlZmluaWNpw7NuIGRlIGxvcyBjbGlwcy5cclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XHJcbiAgICAgKiBAZGVmYXVsdCAnL2NsaXBzJ1xyXG4gICAgICovXHJcbiAgICBiYXNlUGF0aDogJy9jbGlwcycsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgbG9zIGVzdGlsb3MgZXN0w6FuIHByZS1lbXBhcXVldGFkb3MuXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIHN0eWxlc0J1bmRsZWQ6IGZhbHNlLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGxhcyBwbGFudGlsbGFzIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZGFzLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICB0ZW1wbGF0ZXNCdW5kbGVkOiBmYWxzZVxyXG59XHJcblxyXG4vKipcclxuICogQ2xpcHMgcmVnaXN0cmFkb3MgcG9yIG5vbWJyZS5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtNYXA8c3RyaW5nLCB0eXBlb2YgQ2xpcD59XHJcbiAqL1xyXG5jb25zdCBfY2xpcFR5cGVzID0gbmV3IE1hcCgpXHJcblxyXG4vKipcclxuICogQ2xpcHMgcGVuZGllbnRlcyBkZSBpbXBvcnRhY2nDs24uXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIFByb21pc2U+fVxyXG4gKi9cclxuY29uc3QgX2NsaXBJbXBvcnRzID0gbmV3IE1hcCgpXHJcblxyXG5cclxuLyoqXHJcbiAqIFRPRE86IEZhbHRhIGRvY3VtZW50YWNpw7NuLlxyXG4gKiBcclxuICogQG5hbWVzcGFjZVxyXG4gKi9cclxuY29uc3QgY2xpcHMgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBY3R1YWxpemEgbG9zIGFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24gZXNwZWNpZmljYWRvcy5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBzZXR0aW5ncyBBanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2V0dGluZ3MuZGVidWddIEluZGljYSBzaSBhY3RpdmFyIGVsIG1vZG8gZGVidWcuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gIFtzZXR0aW5ncy5iYXNlUGF0aF0gUnV0YSBiYXNlIGRvbmRlIHNlIGxvY2FsaXphIGxhIGRlZmluaWNpw7NuIGRlIGxvcyBjbGlwcy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLnN0eWxlc0J1bmRsZWRdIEluZGljYSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRvcy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLnRlbXBsYXRlc0J1bmRsZWRdIEluZGljYSBzaSBsYXMgcGxhbnRpbGxhcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRhcy5cclxuICAgICAqL1xyXG4gICAgc2V0dXAoc2V0dGluZ3MpIHtcclxuICAgICAgICBPYmplY3QuYXNzaWduKF9zZXR0aW5ncywgc2V0dGluZ3MpO1xyXG4gICAgfSxcclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBEZWZpbmVzIGEgbmV3IGNsaXAgdHlwZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBVbmlxdWUgY2xpcCBuYW1lLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHByb3RvIENsaXAgcHJvdG90eXBlLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBSZXNvbHZlcyB0byB0aGUgbmV3IGNsaXAgY29uc3RydWN0b3IuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGRlZmluZShuYW1lLCBwcm90bykge1xyXG4gICAgICAgIC8vIFNlIHZhbGlkYSB5IG5vcm1hbGl6YSBlbCBub21icmUuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBuYW1lICE9PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogc3RyaW5nIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBuYW1lID0gbmFtZS50cmltKClcclxuXHJcbiAgICAgICAgaWYgKCFuYW1lKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBlbXB0eSBzdHJpbmcuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChuYW1lLmxlbmd0aCA+IF9jbGlwTmFtZU1heExlbmd0aCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgUmFuZ2VFcnJvcihgSW52YWxpZCBjbGlwIG5hbWU6IHRvbyBsb25nICgke25hbWUubGVuZ3RofSA+ICR7X2NsaXBOYW1lTWF4TGVuZ3RofSkuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghX2NsaXBOYW1lUmVnZXhwLnRlc3QobmFtZSkpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IGV4cGVjdGVkIHBhdGgtbGlrZSBzdHJpbmcgd2l0aG91dCBsZWFkaW5nIG9yIHRyYWlsaW5nIHNsYXNoLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCB0eXBlID0gX2NsaXBUeXBlcy5nZXQobmFtZSlcclxuXHJcbiAgICAgICAgaWYgKHR5cGUpIHtcclxuICAgICAgICAgICAgcmV0dXJuIHR5cGVcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHByb21pc2UgPSBfZGVmaW5lQ2xpcChuYW1lLCBwcm90bylcclxuXHJcbiAgICAgICAgX2NsaXBUeXBlcy5zZXQobmFtZSwgcHJvbWlzZSlcclxuXHJcbiAgICAgICAgcHJvbWlzZS5maW5hbGx5KCgpID0+IHtcclxuICAgICAgICAgICAgaWYgKF9jbGlwVHlwZXMuZ2V0KG5hbWUpID09PSBwcm9taXNlKSB7XHJcbiAgICAgICAgICAgICAgICBfY2xpcFR5cGVzLmRlbGV0ZShuYW1lKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgcmV0dXJuIHByb21pc2VcclxuXHJcblxyXG4gICAgICAgIC8vIC8vIFNlIGNvbXBydWViYSBzaSBsYSBkZWZpbmljacOzbiBkZWwgdGlwbyBlc3TDoSBwZW5kaWVudGUuXHJcbiAgICAgICAgLy8gbGV0IHByb21pc2UgPSBfZGVmaW5lUHJvbWlzZXMuZ2V0KG5hbWUpXHJcblxyXG4gICAgICAgIC8vIGlmIChwcm9taXNlKSB7XHJcbiAgICAgICAgLy8gICAgIHJldHVybiBwcm9taXNlXHJcbiAgICAgICAgLy8gfVxyXG5cclxuICAgICAgICAvLyAvLyBwcm9taXNlID0gUHJvbWlzZS5yZXNvbHZlKCkudGhlbigoKSA9PiBfZGVmaW5lQ2xpcChuYW1lLCBwcm90bykpXHJcbiAgICAgICAgLy8gcHJvbWlzZSA9IF9kZWZpbmVDbGlwKG5hbWUsIHByb3RvKVxyXG5cclxuICAgICAgICAvLyBfZGVmaW5lUHJvbWlzZXMuc2V0KG5hbWUsIHByb21pc2UpXHJcblxyXG4gICAgICAgIC8vIHRyeSB7XHJcbiAgICAgICAgLy8gICAgIHJldHVybiBhd2FpdCBwcm9taXNlXHJcbiAgICAgICAgLy8gfSBmaW5hbGx5IHtcclxuICAgICAgICAvLyAgICAgX2RlZmluZVByb21pc2VzLmRlbGV0ZShuYW1lKVxyXG4gICAgICAgIC8vIH1cclxuXHJcblxyXG5cclxuXHJcblxyXG4gICAgICAgIC8vIC8vIFNlIGRldnVlbHZlIGVsIHRpcG8gcmVnaXN0cmFkbyBvIGxhIHByb21lc2EgcGVuZGllbnRlLlxyXG4gICAgICAgIC8vIGNvbnN0IHR5cGUgPSBhd2FpdCBfY2xpcFR5cGVzLmdldChuYW1lKVxyXG4gICAgICAgIC8vIFxyXG4gICAgICAgIC8vIGlmICh0eXBlKSB7XHJcbiAgICAgICAgLy8gICAgIHJldHVybiB0eXBlXHJcbiAgICAgICAgLy8gfVxyXG4gICAgICAgIC8vIFxyXG4gICAgICAgIC8vIC8vIFNlIGRpZmllcmUgbGEgZGVmaW5pY2nDs24gcGFyYSByZWdpc3RyYXIgcHJpbWVybyBzdSBwcm9tZXNhLlxyXG4gICAgICAgIC8vIGNvbnN0IHByb21pc2UgPSBQcm9taXNlLnJlc29sdmUoKS50aGVuKCgpID0+IF9kZWZpbmVDbGlwKG5hbWUsIHByb3RvKSlcclxuICAgICAgICAvLyBcclxuICAgICAgICAvLyBfY2xpcFR5cGVzLnNldChuYW1lLCBwcm9taXNlKVxyXG4gICAgICAgIC8vIFxyXG4gICAgICAgIC8vIHRyeSB7XHJcbiAgICAgICAgLy8gICAgIHJldHVybiBhd2FpdCBwcm9taXNlXHJcbiAgICAgICAgLy8gfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgLy8gICAgIGlmIChfY2xpcFR5cGVzLmdldChuYW1lKSA9PT0gcHJvbWlzZSkge1xyXG4gICAgICAgIC8vICAgICAgICAgX2NsaXBUeXBlcy5kZWxldGUobmFtZSlcclxuICAgICAgICAvLyAgICAgfVxyXG4gICAgICAgIC8vIFxyXG4gICAgICAgIC8vICAgICB0aHJvdyBlcnJcclxuICAgICAgICAvLyB9XHJcbiAgICB9LFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ3JlYSB1bmEgbnVldmEgaW5zdGFuY2lhIGRlbCB0aXBvIGRlIGNsaXAgZXNwZWNpZmljYWRvIHBvciBub21icmUuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIHRpcG8gZGUgY2xpcCBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge0NsaXBPcHRpb25zfSBbb3B0aW9uc10gT3BjaW9uZXMgZGUgY3JlYWNpw7NuIGRlbCBjbGlwLlxyXG4gICAgICogQHJldHVybiB7Q2xpcH0gSW5zdGFuY2lhIGRlbCBjbGlwIGNyZWFkYS5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgY3JlYXRlKG5hbWUsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIGlmICh0eXBlb2YgbmFtZSAhPT0gXCJzdHJpbmdcIiB8fCAhKG5hbWUgPSBuYW1lLnRyaW0oKSkpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IG5vbi1lbXB0eSBzdHJpbmcgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcbiAgICAgICAgbGV0IGNsaXAgPSBhd2FpdCBfZ2V0Q2xpcFR5cGUobmFtZSlcclxuICAgICAgICBpZiAoIWNsaXApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQ2xpcCBcIiR7bmFtZX1cIiBpcyBub3QgZGVmaW5lZC5gLCB7IGNvZGU6IENsaXBFcnJvci5ub3REZWZpbmVkIH0pXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVybiBuZXcgY2xpcChvcHRpb25zKVxyXG4gICAgfSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluY2x1eWUgdW4gY2xpcCBvIHVuYSBwbGFudGlsbGEgZW4gZWwgZWxlbWVudG8gbyBzZWxlY3RvciBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIGNsaXAgbyBwbGFudGlsbGEgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtFbGVtZW50fSB0YXJnZXQgRWxlbWVudG8gZXNwZWNpZmljYWRvLiBcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gT3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgKiBAc2VlIENsaXAjY3JlYXRlXHJcbiAgICAgKiBAc2VlIENsaXAjaW5jbHVkZVxyXG4gICAgICovXHJcbiAgICBhc3luYyBpbmNsdWRlKG5hbWUsIHRhcmdldCwgb3B0aW9ucykge1xyXG4gICAgICAgIHJldHVybiAoYXdhaXQgdGhpcy5jcmVhdGUobmFtZSwgb3B0aW9ucykpLmluY2x1ZGUodGFyZ2V0LCBvcHRpb25zKTsgXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG4vKipcclxuICogQ29tcHJ1ZWJhIHNpIGVsIHRpcG8gZGVsIGNsaXAgZXNwZWNpZmljYWRvIGVzdMOhIGNhcmdhZG8uIFNpIG5vIGVzdMOhIHJlZ2lzdHJhZG8gbG8gaW50ZW50YSBjYXJnYXIuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIGNsaXAuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gVGlwbyBkZWwgY2xpcCBjYXJnYWRvLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2dldENsaXBUeXBlKG5hbWUpIHtcclxuICAgIC8vIFRPRE86IE5vIGRlYmVyw61hbW9zIG5vcm1hbGl6YXIgZWwgbm9tYnJlIGFudGVzP1xyXG5cclxuICAgIGNvbnN0IHR5cGUgPSBfY2xpcFR5cGVzLmdldChuYW1lKVxyXG5cclxuICAgIGlmICh0eXBlKSB7XHJcbiAgICAgICAgcmV0dXJuIHR5cGVcclxuICAgIH1cclxuXHJcbiAgICBsZXQgcHJvbWlzZSA9IF9jbGlwSW1wb3J0cy5nZXQobmFtZSlcclxuXHJcbiAgICBpZiAocHJvbWlzZSkge1xyXG4gICAgICAgIHJldHVybiBwcm9taXNlXHJcbiAgICB9XHJcblxyXG4gICAgX2NsaXBJbXBvcnRzLnNldChuYW1lLCBwcm9taXNlID0gX2ltcG9ydENsaXAobmFtZSkpXHJcblxyXG5cclxuICAgIHRyeSB7XHJcbiAgICAgICAgcmV0dXJuIGF3YWl0IHByb21pc2VcclxuICAgIH0gZmluYWxseSB7XHJcbiAgICAgICAgX2NsaXBJbXBvcnRzLmRlbGV0ZShuYW1lKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIGxldCBwcm9taXNlXHJcblxyXG4gICAgLy8gcHJvbWlzZSA9IF9kZWZpbmVQcm9taXNlcy5nZXQobmFtZSlcclxuXHJcbiAgICAvLyBpZiAocHJvbWlzZSkge1xyXG4gICAgLy8gICAgIHJldHVybiBwcm9taXNlXHJcbiAgICAvLyB9XHJcblxyXG4gICAgLy8gcHJvbWlzZSA9IF9pbXBvcnRQcm9taXNlcy5nZXQobmFtZSlcclxuXHJcbiAgICAvLyBpZiAocHJvbWlzZSkge1xyXG4gICAgLy8gICAgIHJldHVybiBwcm9taXNlXHJcbiAgICAvLyB9XHJcblxyXG4gICAgLy8gLy8gcHJvbWlzZSA9IFByb21pc2UucmVzb2x2ZSgpLnRoZW4oKCkgPT4gX2ltcG9ydENsaXAobmFtZSkpXHJcbiAgICAvLyBwcm9taXNlID0gX2ltcG9ydENsaXAobmFtZSlcclxuXHJcbiAgICAvLyBfaW1wb3J0UHJvbWlzZXMuc2V0KG5hbWUsIHByb21pc2UpXHJcblxyXG4gICAgLy8gdHJ5IHtcclxuICAgIC8vICAgICByZXR1cm4gYXdhaXQgcHJvbWlzZVxyXG4gICAgLy8gfSBmaW5hbGx5IHtcclxuICAgIC8vICAgICBfaW1wb3J0UHJvbWlzZXMuZGVsZXRlKG5hbWUpXHJcbiAgICAvLyB9XHJcblxyXG5cclxuXHJcblxyXG5cclxuICAgIC8vIGNvbnN0IHByb21pc2UgPSBQcm9taXNlLnJlc29sdmUoKS50aGVuKCgpID0+IF9pbXBvcnRDbGlwKG5hbWUpKVxyXG5cclxuICAgIC8vIF9jbGlwVHlwZXMuc2V0KG5hbWUsIHByb21pc2UpXHJcblxyXG4gICAgLy8gdHJ5IHtcclxuICAgIC8vICAgICByZXR1cm4gYXdhaXQgcHJvbWlzZVxyXG4gICAgLy8gfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAvLyAgICAgaWYgKF9jbGlwVHlwZXMuZ2V0KG5hbWUpID09PSBwcm9taXNlKSB7XHJcbiAgICAvLyAgICAgICAgIF9jbGlwVHlwZXMuZGVsZXRlKG5hbWUpXHJcbiAgICAvLyAgICAgfVxyXG5cclxuICAgIC8vICAgICB0aHJvdyBlcnJcclxuICAgIC8vIH1cclxufVxyXG5cclxuLyoqXHJcbiAqIENhcmdhIGVsIG1hbmVqYWRvciBkZSB1biBjbGlwIGVzcGVjaWZpY2FkbyBwb3Igbm9tYnJlLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCBjbGlwLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFRpcG8gZGVsIGNsaXAgY2FyZ2Fkby5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbXBvcnRDbGlwKG5hbWUpIHtcclxuICAgIC8vIFRPRE86IEludHJvZHVjaXIgYXF1w60gcG9zaWJsZXMgbWFwZW9zIHBhcmEgYnVuZGxlcy5cclxuICAgIC8qXHJcbiAgICAgICAgX3NldHRpbmdzLmJ1bmRsZXM/LmZvckVhY2goYnVuZGxlID0+IHtcclxuICAgICAgICAgICAgaWYgKGJ1bmRsZS5wYXR0ZXJuLnRlc3QobmFtZSkpIHtcclxuICAgICAgICAgICAgICAgIGxvYWRCdW5kbGUoYnVuZGxlLnBhdGgpO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSk7XHJcbiAgICAqL1xyXG5cclxuICAgIGNvbnN0IGVycm9ycyA9IFtdXHJcblxyXG4gICAgZm9yIChjb25zdCBwYXRoIG9mIFtcclxuICAgICAgICAgICAgYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9LmpzYCxcclxuICAgICAgICAgICAgYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9L2luZGV4LmpzYF0pIHtcclxuICAgICAgICAgICAgICAgIFxyXG4gICAgICAgIGxldCBwcm90b1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAoeyBkZWZhdWx0OiBwcm90byB9ID0gYXdhaXQgaW1wb3J0KHBhdGgpKVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIGVycm9ycy5wdXNoKG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBpbXBvcnQgY2xpcCBcIiR7bmFtZX1cIiBmcm9tIFwiJHtwYXRofVwiLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2VcclxuICAgICAgICAgICAgfSkpXHJcbiAgICAgICAgICAgIGNvbnRpbnVlXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTaSBsYSBkZWZpbmljacOzbiBjYXJnYWRhIG5vIGVzIHbDoWxpZGEsIG5vIHNlIGludGVudGEgbGEgc2lndWllbnRlIHJ1dGEuXHJcbiAgICAgICAgaWYgKHByb3RvID09PSBudWxsIHx8IHR5cGVvZiBwcm90byAhPT0gJ29iamVjdCcpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBjbGlwIFwiJHtuYW1lfVwiIGluIFwiJHtwYXRofVwiOiBkZWZhdWx0IGV4cG9ydCBtdXN0IGJlIGFuIG9iamVjdC5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZFxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgcmVnaXN0cmEgeSBkZXZ1ZWx2ZSBlbCB0aXBvIGNhcmdhZG8uXHJcbiAgICAgICAgcmV0dXJuIGNsaXBzLmRlZmluZShuYW1lLCBwcm90bylcclxuICAgIH1cclxuXHJcbiAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBBbGwgaW1wb3J0IGF0dGVtcHRzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZhaWxlZC5gLCB7XHJcbiAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgY2F1c2U6IGVycm9yc1xyXG4gICAgfSlcclxufVxyXG5cclxuLyoqXHJcbiAqIERlZmluZXMgYSBuZXcgY2xpcCB0eXBlLlxyXG4gKlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBVbmlxdWUgY2xpcCBuYW1lLlxyXG4gKiBAcGFyYW0ge09iamVjdH0gcHJvdG8gQ2xpcCBwcm90b3R5cGUuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gUmVzb2x2ZXMgdG8gdGhlIG5ldyBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2RlZmluZUNsaXAobmFtZSwgcHJvdG8pIHtcclxuXHJcbiAgICAvLyBTZSB2YWxpZGEgZWwgb2JqZXRvIHByb3RvdGlwby5cclxuICAgIGlmIChwcm90byA9PT0gbnVsbCB8fCB0eXBlb2YgcHJvdG8gIT09ICdvYmplY3QnKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBwcm90b3R5cGU6IG9iamVjdCByZXF1aXJlZC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlc3VlbHZlIGVsIHRpcG8gYmFzZSBkZWwgY2xpcC5cclxuICAgIGxldCBCYXNlQ2xpcCA9IENsaXBcclxuXHJcbiAgICBpZiAocHJvdG8uZXh0ZW5kcyAhPSBudWxsKSB7XHJcbiAgICAgICAgbGV0IGV4dCA9IHByb3RvLmV4dGVuZHNcclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBleHQgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgZXh0ZW5kczogc3RyaW5nIHJlcXVpcmVkLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBleHQgPSBleHQudHJpbSgpXHJcblxyXG4gICAgICAgIGlmICghZXh0KSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgZXh0ZW5kczogZW1wdHkgc3RyaW5nLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoZXh0ID09PSBuYW1lKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXh0ZW5kczogYSBjbGlwIGNhbm5vdCBleHRlbmQgaXRzZWxmLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICBCYXNlQ2xpcCA9IGF3YWl0IF9nZXRDbGlwVHlwZShleHQpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGxvYWQgYmFzZSBjbGlwIFwiJHtleHR9XCIgZm9yIGNsaXAgXCIke25hbWV9XCIuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZVxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFCYXNlQ2xpcCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGV4dGVuZHM6IGNsaXAgXCIke2V4dH1cIiBub3QgZGVmaW5lZC5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3Iubm90RGVmaW5lZFxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBhZG1pdGUgdW4gb2JqZXRvIHBsYW5vIG8gdW5vIHByZXZpYW1lbnRlIHZpbmN1bGFkbyBhIGVzdGEgY2xhc2UgYmFzZS5cclxuICAgIGNvbnN0IHBhcmVudCA9IE9iamVjdC5nZXRQcm90b3R5cGVPZihwcm90bylcclxuXHJcbiAgICBpZiAocGFyZW50ICE9PSBPYmplY3QucHJvdG90eXBlICYmIHBhcmVudCAhPT0gQmFzZUNsaXAucHJvdG90eXBlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBwcm90b3R5cGU6IHBsYWluIG9iamVjdCBvciBvYmplY3QgbGlua2VkIHRvIHRoZSBiYXNlIGNsaXAgcHJvdG90eXBlIHJlcXVpcmVkLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgY3JlYSBsYSBjbGFzZSBkZWwgbnVldm8gY2xpcC5cclxuICAgIGNvbnN0IEMgPSBjbGFzcyBleHRlbmRzIEJhc2VDbGlwIHt9XHJcblxyXG4gICAgLy8gU2UgZXN0YWJsZWNlIGVsIHByb3RvdGlwbyBiYXNlIHBhcmEgcGVybWl0aXIgZWwgdXNvIGRlIHN1cGVyLlxyXG4gICAgT2JqZWN0LnNldFByb3RvdHlwZU9mKHByb3RvLCBCYXNlQ2xpcC5wcm90b3R5cGUpXHJcblxyXG4gICAgLy8gU2Ugb2J0aWVuZW4gbG9zIGRlc2NyaXB0b3JlcywgZXhjbHV5ZW5kbyBcImNvbnN0cnVjdG9yXCIsIFwiZXh0ZW5kc1wiIHkgXCJzdHlsZXNcIi5cclxuICAgIGNvbnN0IGRlc2MgPSBPYmplY3QuZ2V0T3duUHJvcGVydHlEZXNjcmlwdG9ycyhwcm90bylcclxuICAgIGRlbGV0ZSBkZXNjLmNvbnN0cnVjdG9yXHJcbiAgICBkZWxldGUgZGVzYy5leHRlbmRzXHJcbiAgICBkZWxldGUgZGVzYy5zdHlsZXNcclxuXHJcbiAgICAvLyBTZSBpbmNvcnBvcmFuIGxvcyBtaWVtYnJvcyBhbCBwcm90b3RpcG8gZGUgbGEgY2xhc2UuXHJcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydGllcyhDLnByb3RvdHlwZSwgZGVzYylcclxuXHJcbiAgICAvLyBTZSBhc2lnbmEgYSBsYSBjbGFzZSBlbCBub21icmUgZGVsIHRpcG8gZGUgY2xpcC5cclxuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShDLCAnbmFtZScsIHtcclxuICAgICAgICB2YWx1ZTogbmFtZSxcclxuICAgICAgICBjb25maWd1cmFibGU6IHRydWVcclxuICAgIH0pXHJcblxyXG4gICAgLy8gU2UgaW1wb3J0YW4gbGEgZXN0aWxvcyB2aW5jdWxhZG9zIGFsIGNsaXAuXHJcbiAgICBhd2FpdCBfaW1wb3J0Q2xpcFN0eWxlcyhuYW1lLCBwcm90by5zdHlsZXMpXHJcblxyXG4gICAgLy8gU2UgcmVnaXN0cmEgeSBkZXZ1ZWx2ZSBlbCBjb25zdHJ1Y3RvciBkZWwgbnVldm8gY2xpcC5cclxuICAgIF9jbGlwVHlwZXMuc2V0KG5hbWUsIEMpXHJcbiAgICBcclxuICAgIC8vIFNlIGRldnVlbHZlIGVsIGNvbnN0cnVjdG9yIGRlbCBudWV2byBjbGlwLlxyXG4gICAgcmV0dXJuIENcclxufVxyXG5cclxuLyoqXHJcbiAqIEltcG9ydHMgc3R5bGVzIGZvciB0aGUgc3BlY2lmaWVkIGNsaXAuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIENsaXAgbmFtZS5cclxuICogQHBhcmFtIHtzdHJpbmd8RnVuY3Rpb258SFRNTFN0eWxlRWxlbWVudHxDU1NTdHlsZVNoZWV0fSBbc3R5bGVzXVxyXG4gKiBTdHlsZXMgb3IgYSBzeW5jaHJvbm91cyBvciBhc3luY2hyb25vdXMgZnVuY3Rpb24gdGhhdCByZXR1cm5zIHRoZW0uXHJcbiAqIElmIG9taXR0ZWQgb3IgdW5kZWZpbmVkLCBhdHRlbXB0cyB0byBsb2FkIHRoZSBkZWZhdWx0IHN0eWxlc2hlZXQgdW5sZXNzIHN0eWxlcyBhcmUgYnVuZGxlZC5cclxuICogQHJldHVybnMge1Byb21pc2U8dm9pZD59IFJlc29sdmVzIHdoZW4gc3R5bGUgbG9hZGluZyBhbmQgaW5zZXJ0aW9uIGFyZSBjb21wbGV0ZS5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbXBvcnRDbGlwU3R5bGVzKG5hbWUsIHN0eWxlcykge1xyXG4gICAgLy8gTG9zIGVzdGlsb3Mgc2UgcHVlZGVuIGRlZmluaXIgY29tbyBwcm9waWVkYWQgbyBjb21vIGZ1bmNpw7NuLlxyXG4gICAgaWYgKHR5cGVvZiBzdHlsZXMgPT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICBzdHlsZXMgPSBhd2FpdCBzdHlsZXMoKVxyXG4gICAgfVxyXG4gICAgLy8gU2kgc2UgZGVmaW5lbiBjb21vIEhUTUxTdHlsZUVsZW1lbnQsIHNlIGHDsWFkZW4gZGlyZWN0YW1lbnRlIGFsIGhlYWQuXHJcbiAgICBpZiAoc3R5bGVzIGluc3RhbmNlb2YgSFRNTFN0eWxlRWxlbWVudCkge1xyXG4gICAgICAgIGRvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoc3R5bGVzKVxyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG4gICAgLy8gU2kgc2UgZGVmaW5lbiBjb21vIENTU1N0eWxlU2hlZXQsIHNlIGHDsWFkZW4gYSBsYXMgaG9qYXMgZGUgZXN0aWxvIGFkb3B0YWRhcy5cclxuICAgIGlmIChzdHlsZXMgaW5zdGFuY2VvZiBDU1NTdHlsZVNoZWV0KSB7XHJcbiAgICAgICAgaWYgKCFkb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMuaW5jbHVkZXMoc3R5bGVzKSkge1xyXG4gICAgICAgICAgICBkb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMgPSBbLi4uZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzLCBzdHlsZXNdXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNpIGVsIGNsaXAgbm8gZGVmaW5lIGVzdGlsb3MgZW4gY8OzZGlnbyB5IG5vIGVzdMOhbiBlbXBhcXVldGFkb3MsIHNlIGludGVudGEgY2FyZ2FyIGxhIGhvamEgZGUgZXN0aWxvcyBwb3IgZGVmZWN0byBcclxuICAgIC8vIHViaWNhZGEgZW4gbGEgbWlzbWEgdWJpY2FjacOzbiBxdWUgZWwgY2xpcC5cclxuICAgIGlmIChzdHlsZXMgPT0gbnVsbCAmJiAhX3NldHRpbmdzLnN0eWxlc0J1bmRsZWQpIHtcclxuICAgICAgICAvLyBUT0RPOiBNw6FzIHF1ZSB1biBmbGFnIHF1ZSBub3MgaW5kaXF1ZSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gZW1wYXF1ZXRhZG9zIG8gbm8sIGxvIHF1ZSByZWFsbWVudGUgbmVjZXNpdGFtb3MgZXMgXHJcbiAgICAgICAgLy8gdW5hIGRlZmluaWNpw7NuIGRlIGJ1bmRsZXMgY29uIGxhIGVzcGVjaWZpY2FjacOzbiBkZSBub21icmVzIG8gcGF0cm9uZXMgZGUgY2xpcHMgaW5jbHVpZG9zIGVuIGNhZGEgYnVuZGxlLCBkZSBcclxuICAgICAgICAvLyBmb3JtYSBxdWUgcG9kYW1vcyBpbnRyb2R1Y2lyIGFxdcOtIGxhIGzDs2dpY2EgZGUgY2FyZ2EgYWRlY3VhZGEuXHJcbiAgICAgICAgY29uc3QgcGF0aCA9IGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS8ke0NsaXAuZGVmYXVsdFN0eWxlc05hbWV9LmNzc2BcclxuXHJcbiAgICAgICAgbGV0IHJlc1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICByZXMgPSBhd2FpdCBmZXRjaChwYXRoKVxyXG5cclxuICAgICAgICAgICAgaWYgKHJlcy5vaykge1xyXG4gICAgICAgICAgICAgICAgc3R5bGVzID0gYXdhaXQgcmVzLnRleHQoKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBmZXRjaCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIjogJHtlcnIubWVzc2FnZX1gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlOiBlcnJcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghcmVzLm9rKSB7XHJcbiAgICAgICAgICAgIGlmIChyZXMuc3RhdHVzICE9PSA0MDQgJiYgcmVzLnN0YXR1cyAhPT0gNDEwKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gbG9hZCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIjogJHtyZXMuc3RhdHVzVGV4dH0gKCR7cmVzLnN0YXR1c30pYCwge1xyXG4gICAgICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkXHJcbiAgICAgICAgICAgICAgICB9KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAoX3NldHRpbmdzLmRlYnVnKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zb2xlLndhcm4oYE5vIHN0eWxlcyBmb3VuZCBmb3IgY2xpcCBcIiR7bmFtZX1cIiBhdCBcIiR7cGF0aH1cIi5gKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgICAgICAgICBcclxuICAgIH1cclxuXHJcbiAgICBpZiAoc3R5bGVzID09IG51bGwpIHtcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICBpZiAodHlwZW9mIHN0eWxlcyAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBJbnZhbGlkIHN0eWxlcyBmb3IgY2xpcCBcIiR7bmFtZX1cIjogc3RyaW5nLCBIVE1MU3R5bGVFbGVtZW50IG9yIENTU1N0eWxlU2hlZXQgcmVxdWlyZWQuYClcclxuICAgIH1cclxuXHJcbiAgICBzdHlsZXMgPSBzdHlsZXMudHJpbSgpXHJcblxyXG4gICAgaWYgKCFzdHlsZXMpIHtcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICBpZiAoIV9zdHlsZUVsZW1lbnQpIHtcclxuICAgICAgICBfc3R5bGVFbGVtZW50ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcclxuICAgICAgICBfc3R5bGVFbGVtZW50LmlkID0gJ2NsaXBzLXN0eWxlcyc7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudC5zZXRBdHRyaWJ1dGUoJ2RhdGEtc291cmNlJywgJ2NsaXBzJyk7XHJcbiAgICAgICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChfc3R5bGVFbGVtZW50KTtcclxuICAgIH1cclxuXHJcbiAgICBfc3R5bGVFbGVtZW50LnRleHRDb250ZW50ICs9IGBcXG4vKiAke25hbWV9ICovXFxuJHtzdHlsZXN9XFxuYDtcclxufVxyXG5cclxuLy8gR2xvYmFsIHNjb3BlXHJcbmlmICh3aW5kb3cpIHtcclxuICAgIHdpbmRvdy5jbGlwcyA9IGNsaXBzXHJcbn1cclxuXHJcbi8vIEV4cG9ydHNcclxuZXhwb3J0IGRlZmF1bHQgY2xpcHMiLCJpbXBvcnQgY2xpcHMgZnJvbSAnLi4vY2xpcHMuanMnO1xyXG5cclxuXHJcbi8qKlxyXG4gKiBUaXBvIGRlIGNsaXAgYmFzZSBwYXJhIGxhIGRlZmluaWNpw7NuIGRlIHZpc3RhcyBxdWUgc2UgcHVlZGVuIGFicmlyIGRlbnRybyBkZSB1biB2aWV3cG9ydC5cclxuICogQGNsYXNzIFZpZXdDbGlwXHJcbiAqL1xyXG5jbGlwcy5kZWZpbmUoJ3ZpZXcnLCB7XHJcblxyXG4gICAgLyoqIEBzZWUgQ2xpcCNjcmVhdGUgKi9cclxuICAgIGNyZWF0ZShvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgc3R5bGVzOiAvKmNzcyovYFxyXG4gICAgICAgIC52aWV3IHtcclxuICAgICAgICAgICAgZGlzcGxheTogYmxvY2s7XHJcbiAgICAgICAgICAgIHBvc2l0aW9uOiBhYnNvbHV0ZTtcclxuICAgICAgICAgICAgdG9wOiAwO1xyXG4gICAgICAgICAgICBsZWZ0OiAwO1xyXG4gICAgICAgICAgICB3aWR0aDogMTAwJTtcclxuICAgICAgICAgICAgaGVpZ2h0OiAxMDAlO1xyXG4gICAgICAgICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94OyAgICAgICAgICAgIFxyXG4gICAgICAgIH1cclxuICAgIGBcclxuXHJcbn0pXHJcblxyXG5cclxuLyoqXHJcbiAqIFRPRE86IC4uLlxyXG4gKiBAY2xhc3MgVmlld3BvcnRDbGlwXHJcbiAqL1xyXG5jbGlwcy5kZWZpbmUoJ3ZpZXdwb3J0Jywge1xyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgZXh0ZW5kczogJ3ZpZXcnLFxyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgc3R5bGVzOiAvKmNzcyovYFxyXG4gICAgICAgIC52aWV3cG9ydCB7fVxyXG4gICAgYCxcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICBzdXBlci5jcmVhdGUob3B0aW9ucylcclxuICAgICAgICBcclxuICAgICAgICAvKipcclxuICAgICAgICAgKiBNYXBlbyBkZSBydXRhcy5cclxuICAgICAgICAgKiBAdHlwZSB7Vmlld3BvcnRSb3V0ZU5vZGVbXX1cclxuICAgICAgICAgKi9cclxuICAgICAgICB0aGlzLnJvdXRlcyA9IG9wdGlvbnMucm91dGVzIHx8IFtdXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjcmVuZGVyICovXHJcbiAgICByZW5kZXIob3B0aW9ucykge1xyXG4gICAgICAgIHJldHVybiAvKmh0bWwqL2BcclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInZpZXdwb3J0IHZpZXdcIj48L2Rpdj5cclxuICAgICAgICBgXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogVE9ETzogRG9jdW1lbnRhci4uLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHBhdGhcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc11cclxuICAgICAqL1xyXG4gICAgYXN5bmMgb3BlbihwYXRoLCBvcHRpb25zID0ge30pIHtcclxuICAgICAgICBjb25zb2xlLmxvZyhgT3BlbmluZyAke3BhdGh9Li4uYCwgb3B0aW9ucylcclxuICAgICAgICBcclxuICAgICAgICBjb25zdCByb3V0ZSA9IHRoaXMucm91dGVzLmZpbmQociA9PiByLnBhdGggPT09IHBhdGgpXHJcbiAgICAgICAgaWYgKCFyb3V0ZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBSb3V0ZSBub3QgZm91bmQ6ICR7cGF0aH1gKVxyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm4gY2xpcHMuaW5jbHVkZShyb3V0ZS52aWV3LCB0aGlzLnJvb3QsIHsgLi4ub3B0aW9ucyB9KVxyXG4gICAgfVxyXG5cclxufSlcclxuIl0sIm5hbWVzIjpbIkNsaXBFcnJvciJdLCJtYXBwaW5ncyI6IkFBQUEsTUFBTSxZQUFZLEdBQUc7QUFDckIsSUFBSSxHQUFHLEVBQUUsT0FBTztBQUNoQixJQUFJLEdBQUcsRUFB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LENBQUM7QUFDakU7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxLQUFLLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztBQUNyQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztBQUMxQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxPQUFPLEVBQUUsQ0FBQyxDQUFDO0FBQzVCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxPQUFPLEVBQUU7QUFDMUI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEtBQUssQ0FBQyxPQUFPLEVBQUU7QUFDbkI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLE1BQU0sQ0FBQyxJQUFJLEVBQUU7QUFDakI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLFNBQVMsR0FBRztBQUNoQjtBQUNBLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLEdBQUc7QUFDYjtBQUNBLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxPQUFPLEdBQUc7QUFDZDtBQUNBLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEVBQUUsQ0FBQyxJQUFJLEVBQUUsUUFBUSxFQUFFO0FBQ3ZCLFFBQVEsSUFBSSxPQUFPLElBQUksS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUU7QUFDM0QsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLHFEQUFxRCxDQUFDO0FBQ3RGLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLE9BQU8sUUFBUSxLQUFLLFVBQVUsRUFBRTtBQUM1QyxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsaURBQWlELENBQUM7QUFDbEYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE1BQU0sS0FBSyxHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQ3ZDO0FBQ0EsUUFBUSxJQUFJLFNBQVMsR0FBRyxLQUFLLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUM7QUFDakQ7QUFDQSxRQUFRLElBQUksQ0FBQyxTQUFTLEVBQUU7QUFDeEIsWUFBWSxLQUFLLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUUsU0FBUyxHQUFHLElBQUksR0FBRyxFQUFFLEVBQUM7QUFDNUQsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLFNBQVMsQ0FBQyxHQUFHLENBQUMsUUFBUSxFQUFDO0FBQy9CO0FBQ0EsUUFBUSxPQUFPLElBQUk7QUFDbkIsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksR0FBRyxDQUFDLElBQUksRUFBRSxRQUFRLEVBQUU7QUFDeEIsUUFBUSxJQUFJLE9BQU8sSUFBSSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRTtBQUMzRCxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMscURBQXFELENBQUM7QUFDdEYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksT0FBTyxRQUFRLEtBQUssVUFBVSxFQUFFO0FBQzVDLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxpREFBaUQsQ0FBQztBQUNsRixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsTUFBTSxLQUFLLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUM7QUFDdkMsUUFBUSxNQUFNLFNBQVMsR0FBRyxLQUFLLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUM7QUFDbkQ7QUFDQSxRQUFRLElBQUksU0FBUyxFQUFFO0FBQ3ZCLFlBQVksU0FBUyxDQUFDLE1BQU0sQ0FBQyxRQUFRLEVBQUM7QUFDdEM7QUFDQSxZQUFZLElBQUksU0FBUyxDQUFDLElBQUksS0FBSyxDQUFDLEVBQUU7QUFDdEMsZ0JBQWdCLEtBQUssQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLElBQUksRUFBQztBQUM1QyxZQUFZLENBQUM7QUFDYixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsT0FBTyxJQUFJO0FBQ25CLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxJQUFJLENBQUMsS0FBSyxFQUFFLEVBQUUsTUFBTSxHQUFHLEtBQUssRUFBRSxHQUFHLEVBQUUsRUFBRTtBQUN6QztBQUNBLFFBQVEsSUFBSSxFQUFFLEtBQUssWUFBWSxTQUFTLENBQUMsRUFBRTtBQUMzQyxZQUFZLElBQUksT0FBTyxLQUFLLEtBQUssUUFBUSxFQUFFO0FBQzNDLGdCQUFnQixLQUFLLEdBQUcsSUFBSSxTQUFTLENBQUMsS0FBSyxFQUFDO0FBQzVDLFlBQVksQ0FBQyxNQUFNLElBQUksT0FBTyxLQUFLLEtBQUssUUFBUSxJQUFJLEtBQUssS0FBSyxJQUFJLElBQUksT0FBTyxLQUFLLENBQUMsSUFBSSxLQUFLLFFBQVEsRUFBRTtBQUN0RyxnQkFBZ0IsS0FBSyxHQUFHLElBQUksU0FBUyxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsS0FBSyxDQUFDLE1BQU0sRUFBQztBQUMvRCxZQUFZLENBQUMsTUFBTTtBQUNuQixnQkFBZ0IsTUFBTSxJQUFJLFNBQVM7QUFDbkMsb0JBQW9CLGlHQUFpRztBQUNySCxpQkFBaUI7QUFDakIsWUFBWSxDQUFDO0FBQ2IsUUFBUSxDQUFDO0FBQ1Q7QUFDQTtBQUNBLFFBQVEsSUFBSSxNQUFNLEtBQUssS0FBSyxJQUFJLE1BQU0sS0FBSyxJQUFJLElBQUksTUFBTSxLQUFLLE1BQU0sRUFBRTtBQUN0RSxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsd0RBQXdELENBQUM7QUFDekYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE1BQU0sVUFBVSxHQUFHLFlBQVksQ0FBQyxHQUFHLENBQUMsS0FBSyxFQUFDO0FBQ2xEO0FBQ0E7QUFDQSxRQUFRLElBQUksVUFBVSxDQUFDLE1BQU0sS0FBSyxJQUFJLEVBQUU7QUFDeEMsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyx3Q0FBd0MsQ0FBQztBQUN6RSxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsTUFBTSxRQUFRLEdBQUcsSUFBSSxJQUFJO0FBQ2pDO0FBQ0EsWUFBWSxJQUFJLE1BQU0sS0FBSyxNQUFNLEVBQUU7QUFDbkMsZ0JBQWdCLEtBQUssTUFBTSxLQUFLLElBQUksSUFBSSxDQUFDLFVBQVUsRUFBRTtBQUNyRCxvQkFBb0IsUUFBUSxDQUFDLEtBQUssRUFBQztBQUNuQyxnQkFBZ0IsQ0FBQztBQUNqQixZQUFZLENBQUM7QUFDYjtBQUNBO0FBQ0EsWUFBWSxNQUFNLEtBQUssR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLElBQUksRUFBQztBQUMzQyxZQUFZLE1BQU0sU0FBUyxHQUFHLEtBQUssQ0FBQyxTQUFTLENBQUMsR0FBRyxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUM7QUFDN0Q7QUFDQSxZQUFZLElBQUksU0FBUyxFQUFFO0FBQzNCLGdCQUFnQixNQUFNLGNBQWMsR0FBRyxVQUFVLENBQUMsY0FBYTtBQUMvRCxnQkFBZ0IsVUFBVSxDQUFDLGFBQWEsR0FBRyxLQUFJO0FBQy9DO0FBQ0EsZ0JBQWdCLElBQUk7QUFDcEIsb0JBQW9CLEtBQUssTUFBTSxRQUFRLElBQUksQ0FBQyxHQUFHLFNBQVMsQ0FBQyxFQUFFO0FBQzNELHdCQUF3QixJQUFJO0FBQzVCLDRCQUE0QixRQUFRLENBQUMsSUFBSSxDQUFDLElBQUksRUFBRSxLQUFLLEVBQUM7QUFDdEQsd0JBQXdCLENBQUMsQ0FBQyxPQUFPLEdBQUcsRUFBRTtBQUN0Qyw0QkFBNEIsT0FBTyxDQUFDLEtBQUs7QUFDekMsZ0NBQWdDLENBQUMsOEJBQThCLEVBQUUsS0FBSyxDQUFDLElBQUksQ0FBQyxXQUFXLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxFQUFFLENBQUM7QUFDMUcsZ0NBQWdDLEdBQUc7QUFDbkMsOEJBQTZCO0FBQzdCLHdCQUF3QixDQUFDO0FBQ3pCLG9CQUFvQixDQUFDO0FBQ3JCLGdCQUFnQixDQUFDLFNBQVM7QUFDMUIsb0JBQW9CLFVBQVUsQ0FBQyxhQUFhLEdBQUcsZUFBYztBQUM3RCxnQkFBZ0IsQ0FBQztBQUNqQixZQUFZLENBQUM7QUFDYjtBQUNBO0FBQ0EsWUFBWSxJQUFJLE1BQU0sS0FBSyxJQUFJLEVBQUU7QUFDakMsZ0JBQWdCLEtBQUssTUFBTSxLQUFLLElBQUksSUFBSSxDQUFDLFVBQVUsRUFBRTtBQUNyRCxvQkFBb0IsUUFBUSxDQUFDLEtBQUssRUFBQztBQUNuQyxnQkFBZ0IsQ0FBQztBQUNqQixZQUFZLENBQUM7QUFDYixRQUFRLEVBQUM7QUFDVDtBQUNBLFFBQVEsVUFBVSxDQUFDLE1BQU0sR0FBRyxLQUFJO0FBQ2hDO0FBQ0EsUUFBUSxJQUFJO0FBQ1osWUFBWSxRQUFRLENBQUMsSUFBSSxFQUFDO0FBQzFCLFFBQVEsQ0FBQyxTQUFTO0FBQ2xCLFlBQVksVUFBVSxDQUFDLE1BQU0sR0FBRyxLQUFJO0FBQ3BDLFlBQVksVUFBVSxDQUFDLGFBQWEsR0FBRyxLQUFJO0FBQzNDLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxPQUFPLElBQUk7QUFDbkIsSUFBSSxDQUFDO0FBQ0w7QUFDQSxDQUFDO0FBQ0Q7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsZUFBZSxRQUFRLENBQUMsTUFBTSxFQUFFLE9BQU8sR0FBRyxFQUFFLEVBQUU7QUFDOUM7QUFDQSxJQUFJLElBQUksQ0FBQyxNQUFNLEtBQUssTUFBTSxDQUFDLFFBQVEsS0FBSyxJQUFJLENBQUMsWUFBWSxJQUFJLE1BQU0sQ0FBQyxRQUFRLEtBQUssSUFBSSxDQUFDLFlBQVksQ0FBQyxFQUFFO0FBQ3JHLFFBQVEsTUFBTSxJQUFJLFNBQVMsQ0FBQyxnREFBZ0QsQ0FBQztBQUM3RSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLFFBQVEsR0FBRyxPQUFPLENBQUMsUUFBUSxJQUFJLElBQUksQ0FBQyxRQUFRLENBQUMsSUFBRztBQUMxRCxJQUFJLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxRQUFRLENBQUMsQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDLEVBQUU7QUFDMUQsUUFBUSxNQUFNLElBQUksVUFBVSxDQUFDLENBQUMsa0JBQWtCLEVBQUUsTUFBTSxDQUFDLFFBQVEsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDO0FBQ3RFLElBQUksQ0FBQztBQUNMLElBQUksT0FBTyxPQUFPLENBQUMsU0FBUTtBQUMzQjtBQUNBO0FBQ0EsSUFBSSxJQUFJLE1BQU0sQ0FBQyxRQUFRLEtBQUssSUFBSSxDQUFDLFlBQVksS0FBSyxRQUFRLEtBQUssSUFBSSxDQUFDLFFBQVEsQ0FBQyxLQUFLLElBQUksUUFBUSxLQUFLLElBQUksQ0FBQyxRQUFRLENBQUMsR0FBRyxDQUFDLEVBQUU7QUFDdkgsUUFBUSxNQUFNLElBQUksU0FBUyxDQUFDLDREQUE0RCxDQUFDO0FBQ3pGLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLElBQUksQ0FBQyxJQUFJLENBQUMsUUFBUSxDQUFDLE1BQU0sRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLEtBQUssRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLE9BQU8sQ0FBQyxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxVQUFVLEVBQUU7QUFDckgsUUFBUSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLHNEQUFzRCxFQUFFLFFBQVEsQ0FBQyxFQUFFLENBQUMsQ0FBQztBQUNsRyxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLEtBQUssR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLElBQUksRUFBQztBQUNuQztBQUNBO0FBQ0EsSUFBSSxJQUFJLElBQUksR0FBRyxLQUFLLENBQUMsSUFBSSxFQUFFLEtBQUssR0FBRyxNQUFLO0FBQ3hDLElBQUksSUFBSSxDQUFDLElBQUksRUFBRTtBQUNmLFFBQVEsTUFBTSxHQUFHLEdBQUcsSUFBSSxhQUFhLENBQUMsSUFBSSxFQUFDO0FBQzNDO0FBQ0EsUUFBUSxJQUFJLE9BQU07QUFDbEIsUUFBUSxJQUFJO0FBQ1osWUFBWSxNQUFNLEdBQUcsTUFBTSxJQUFJLENBQUMsTUFBTSxDQUFDLEdBQUcsRUFBRSxPQUFPLEVBQUM7QUFDcEQsUUFBUSxDQUFDLENBQUMsT0FBTyxLQUFLLEVBQUU7QUFDeEIsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLHVCQUF1QixFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDLEVBQUUsRUFBRSxLQUFLLEVBQUUsQ0FBQyxDQUFDO0FBQ3hGLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLE1BQU0sSUFBSSxJQUFJLEVBQUU7QUFDNUIsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLGdDQUFnQyxFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDLENBQUM7QUFDckYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksTUFBTSxDQUFDLFFBQVEsS0FBSyxJQUFJLENBQUMsWUFBWSxFQUFFO0FBQ25ELFlBQVksSUFBSSxHQUFHLE1BQU0sQ0FBQztBQUMxQixRQUFRLENBQUMsTUFBTTtBQUNmLFlBQVksSUFBSSxPQUFPLE1BQU0sS0FBSyxRQUFRLEVBQUU7QUFDNUMsZ0JBQWdCLEdBQUcsQ0FBQyxLQUFLLENBQUMsTUFBTSxFQUFDO0FBQ2pDLGdCQUFnQixNQUFNLEdBQUcsTUFBTSxHQUFHLENBQUMsT0FBTyxHQUFFO0FBQzVDLFlBQVksQ0FBQztBQUNiO0FBQ0EsWUFBWSxJQUFJLE1BQU0sQ0FBQyxRQUFRLEtBQUssSUFBSSxDQUFDLHNCQUFzQixFQUFFO0FBQ2pFLGdCQUFnQixLQUFLLE1BQU0sSUFBSSxJQUFJLE1BQU0sQ0FBQyxVQUFVLEVBQUU7QUFDdEQsb0JBQW9CLElBQUksSUFBSSxDQUFDLFFBQVEsS0FBSyxJQUFJLENBQUMsWUFBWSxFQUFFO0FBQzdELHdCQUF3QixJQUFJLElBQUksRUFBRTtBQUNsQyw0QkFBNEIsTUFBTSxJQUFJQSxXQUFTLENBQUMseUNBQXlDLENBQUM7QUFDMUYsd0JBQXdCLENBQUM7QUFDekIsd0JBQXdCLElBQUksR0FBRyxLQUFJO0FBQ25DLG9CQUFvQixDQUFDLE1BQU0sSUFBSSxJQUFJLENBQUMsUUFBUSxLQUFLLElBQUksQ0FBQyxTQUFTLEVBQUU7QUFDakUsd0JBQXdCLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxJQUFJLEVBQUUsQ0FBQyxNQUFNLEdBQUcsQ0FBQyxFQUFFO0FBQ3pELDRCQUE0QixNQUFNLElBQUlBLFdBQVMsQ0FBQywrQ0FBK0MsQ0FBQztBQUNoRyx3QkFBd0IsQ0FBQztBQUN6QixvQkFBb0IsQ0FBQyxNQUFNLElBQUksSUFBSSxDQUFDLFFBQVEsS0FBSyxJQUFJLENBQUMsWUFBWSxFQUFFO0FBQ3BFLHdCQUF3QixNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLHVCQUF1QixFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsMkJBQTJCLENBQUMsQ0FBQztBQUNqSCxvQkFBb0IsQ0FBQztBQUNyQixnQkFBZ0IsQ0FBQztBQUNqQixZQUFZLENBQUM7QUFDYixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxDQUFDLElBQUksRUFBRTtBQUNuQixZQUFZLE1BQU0sSUFBSUEsV0FBUyxDQUFDLHNEQUFzRDtBQUN0RixnQkFBZ0IscUVBQXFFLENBQUM7QUFDdEYsUUFBUSxDQUFDO0FBQ1Q7QUFDQTtBQUNBLFFBQVEsTUFBTSxJQUFJLEdBQUcsTUFBTSxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUM7QUFDckMsUUFBUSxJQUFJLElBQUksSUFBSSxJQUFJLEtBQUssSUFBSSxFQUFFO0FBQ25DLFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsNENBQTRDLENBQUM7QUFDN0UsUUFBUSxDQUFDO0FBQ1Q7QUFDQTtBQUNBLFFBQVEsSUFBSSxDQUFDLFlBQVksQ0FBQyxXQUFXLEVBQUUsSUFBSSxDQUFDLFFBQVEsRUFBQztBQUNyRDtBQUNBO0FBQ0EsUUFBUSxLQUFLLEdBQUcsS0FBSTtBQUNwQixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxJQUFJLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxNQUFNLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxLQUFLLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsVUFBVSxFQUFFO0FBQ3JILFFBQVEsTUFBTSxJQUFJQSxXQUFTLENBQUMsb0VBQW9FLENBQUM7QUFDakcsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksSUFBSSxJQUFJLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxFQUFFO0FBQy9CLFFBQVEsTUFBTSxJQUFJQSxXQUFTLENBQUMsOERBQThELENBQUM7QUFDM0YsSUFBSSxDQUFDO0FBQ0w7QUFDQSxJQUFJLElBQUksS0FBSyxFQUFFO0FBQ2Y7QUFDQSxRQUFRLE1BQU0sQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFLElBQUksRUFBQztBQUM5QjtBQUNBO0FBQ0EsUUFBUSxLQUFLLENBQUMsSUFBSSxHQUFHLEtBQUk7QUFDekI7QUFDQTtBQUNBO0FBQ0EsUUFBUSxNQUFNLENBQUMsY0FBYyxDQUFDLElBQUksRUFBRSxRQUFRLEVBQUU7QUFDOUMsWUFBWSxLQUFLLEVBQUUsSUFBSTtBQUN2QixZQUFZLFlBQVksRUFBRSxJQUFJO0FBQzlCLFNBQVMsRUFBQztBQUNWLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxZQUFXO0FBQ3pDO0FBQ0E7QUFDQSxJQUFJLE1BQU0sWUFBWSxHQUFHO0FBQ3pCLFFBQVEsTUFBTSxFQUFFLEVBQUUsRUFBRSxNQUFNLEVBQUUsRUFBRTtBQUM5QixNQUFLO0FBQ0w7QUFDQTtBQUNBLElBQUksUUFBUSxRQUFRO0FBQ3BCLFFBQVEsS0FBSyxJQUFJLENBQUMsUUFBUSxDQUFDLEtBQUs7QUFDaEMsWUFBWSxNQUFNLENBQUMsS0FBSyxDQUFDLElBQUksRUFBQztBQUM5QixZQUFZLEtBQUs7QUFDakI7QUFDQSxRQUFRLEtBQUssSUFBSSxDQUFDLFFBQVEsQ0FBQyxNQUFNO0FBQ2pDLFlBQVksTUFBTSxDQUFDLE1BQU0sQ0FBQyxJQUFJLEVBQUM7QUFDL0IsWUFBWSxLQUFLO0FBQ2pCO0FBQ0EsUUFBUSxLQUFLLElBQUksQ0FBQyxRQUFRLENBQUMsT0FBTztBQUNsQyxZQUFZLE1BQU0sU0FBUyxHQUFHLE1BQU0sQ0FBQyxZQUFXO0FBQ2hEO0FBQ0EsWUFBWSxJQUFJLE1BQU0sQ0FBQyxRQUFRLENBQUMsSUFBSSxDQUFDLEVBQUU7QUFDdkMsZ0JBQWdCLE1BQU0sQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFDO0FBQ25DLGdCQUFnQixNQUFNLENBQUMsTUFBTSxHQUFFO0FBQy9CLFlBQVksQ0FBQyxNQUFNO0FBQ25CLGdCQUFnQixNQUFNLENBQUMsV0FBVyxDQUFDLElBQUksRUFBQztBQUN4QyxZQUFZLENBQUM7QUFDYjtBQUNBLFlBQVksSUFBSSxTQUFTLEVBQUU7QUFDM0IsZ0JBQWdCLE1BQU0sT0FBTyxHQUFHLE9BQU8sSUFBSTtBQUMzQyxvQkFBb0IsS0FBSyxNQUFNLEtBQUssSUFBSSxDQUFDLEdBQUcsT0FBTyxDQUFDLFFBQVEsQ0FBQyxFQUFFO0FBQy9ELHdCQUF3QixPQUFPLENBQUMsS0FBSyxFQUFDO0FBQ3RDLG9CQUFvQixDQUFDO0FBQ3JCO0FBQ0Esb0JBQW9CLE1BQU0sSUFBSSxHQUFHLE1BQU0sQ0FBQyxHQUFHLENBQUMsT0FBTyxFQUFDO0FBQ3BELG9CQUFvQixJQUFJLElBQUksRUFBRTtBQUM5Qix3QkFBd0IsWUFBWSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFDO0FBQ3RELG9CQUFvQixDQUFDO0FBQ3JCLGdCQUFnQixFQUFDO0FBQ2pCO0FBQ0EsZ0JBQWdCLE9BQU8sQ0FBQyxNQUFNLENBQUMsQ0FBQztBQUNoQyxZQUFZLENBQUM7QUFDYixZQUFZLEtBQUs7QUFDakI7QUFDQSxRQUFRLEtBQUssSUFBSSxDQUFDLFFBQVEsQ0FBQyxLQUFLO0FBQ2hDLFlBQVksTUFBTSxDQUFDLE9BQU8sQ0FBQyxJQUFJLEVBQUM7QUFDaEMsWUFBWSxLQUFLO0FBQ2pCO0FBQ0EsUUFBUSxLQUFLLElBQUksQ0FBQyxRQUFRLENBQUMsR0FBRztBQUM5QixZQUFZLE1BQU0sQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFDO0FBQy9CLFlBQVksS0FBSztBQUNqQixLQUFLO0FBQ0w7QUFDQTtBQUNBLElBQUksTUFBTSxXQUFXLEdBQUcsSUFBSSxDQUFDLFlBQVc7QUFDeEMsSUFBSSxJQUFJLFdBQVcsS0FBSyxZQUFZLEVBQUU7QUFDdEMsUUFBUSxNQUFNLE9BQU8sR0FBRyxPQUFPLElBQUk7QUFDbkMsWUFBWSxNQUFNLElBQUksR0FBRyxNQUFNLENBQUMsR0FBRyxDQUFDLE9BQU8sRUFBQztBQUM1QztBQUNBLFlBQVksSUFBSSxJQUFJLElBQUksV0FBVyxFQUFFO0FBQ3JDLGdCQUFnQixZQUFZLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQztBQUMvQyxZQUFZLENBQUM7QUFDYjtBQUNBLFlBQVksS0FBSyxNQUFNLEtBQUssSUFBSSxPQUFPLENBQUMsUUFBUSxFQUFFO0FBQ2xELGdCQUFnQixPQUFPLENBQUMsS0FBSyxFQUFDO0FBQzlCLFlBQVksQ0FBQztBQUNiO0FBQ0EsWUFBWSxJQUFJLElBQUksSUFBSSxDQUFDLFdBQVcsRUFBRTtBQUN0QyxnQkFBZ0IsWUFBWSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLENBQUM7QUFDL0MsWUFBWSxDQUFDO0FBQ2IsUUFBUSxFQUFDO0FBQ1Q7QUFDQSxRQUFRLE9BQU8sQ0FBQyxJQUFJLEVBQUM7QUFDckIsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksS0FBSyxNQUFNLEtBQUssSUFBSSxNQUFNLENBQUMsSUFBSSxDQUFDLFlBQVksQ0FBQyxFQUFFO0FBQ25ELFFBQVEsS0FBSyxNQUFNLElBQUksSUFBSSxZQUFZLENBQUMsS0FBSyxDQUFDLEVBQUU7QUFDaEQ7QUFDQSxZQUFZLElBQUksQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUM7QUFDN0IsUUFBUSxDQUFDO0FBQ1QsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksSUFBSTtBQUNSLFFBQVEsTUFBTSxJQUFJLENBQUMsS0FBSyxDQUFDLEVBQUUsR0FBRyxPQUFPLEVBQUUsS0FBSyxFQUFFLE1BQU0sRUFBRSxLQUFLLEVBQUUsRUFBQztBQUM5RCxJQUFJLENBQUMsQ0FBQyxPQUFPLEdBQUcsRUFBRTtBQUNsQixRQUFRLE1BQU0sSUFBSUEsV0FBUyxDQUFDLENBQUMsc0JBQXNCLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxFQUFFLENBQUMsRUFBRSxFQUFFLEtBQUssRUFBRSxHQUFHLEVBQUUsQ0FBQztBQUN2RixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxJQUFJLENBQUMsS0FBSyxDQUFDLFdBQVcsRUFBRTtBQUM1QixRQUFRLEtBQUssQ0FBQyxXQUFXLEdBQUcsSUFBSSxDQUFDO0FBQ2pDO0FBQ0EsUUFBUSxLQUFLLENBQUMsWUFBWTtBQUMxQixZQUFZLElBQUksS0FBSTtBQUNwQixZQUFZLElBQUk7QUFDaEIsZ0JBQWdCLElBQUksR0FBRyxNQUFNLElBQUksQ0FBQyxJQUFJLENBQUMsRUFBRSxHQUFHLE9BQU8sRUFBRSxNQUFNLEVBQUUsS0FBSyxFQUFFLEVBQUM7QUFDckUsZ0JBQWdCLEtBQUssQ0FBQyxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsR0FBRTtBQUMzQyxZQUFZLENBQUMsQ0FBQyxPQUFPLEtBQUssRUFBRTtBQUM1QixnQkFBZ0IsTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyw4QkFBOEIsRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLEVBQUUsQ0FBQyxFQUFFLEVBQUUsS0FBSyxFQUFFLENBQUM7QUFDbEcsWUFBWSxDQUFDO0FBQ2I7QUFDQSxZQUFZLElBQUk7QUFDaEIsZ0JBQWdCLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxFQUFFLEdBQUcsT0FBTyxFQUFFLElBQUksRUFBRSxNQUFNLEVBQUUsS0FBSyxFQUFFLEVBQUM7QUFDdEUsWUFBWSxDQUFDLENBQUMsT0FBTyxLQUFLLEVBQUU7QUFDNUIsZ0JBQWdCLE1BQU0sSUFBSUEsV0FBUyxDQUFDLENBQUMsdUJBQXVCLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxFQUFFLENBQUMsRUFBRSxFQUFFLEtBQUssRUFBRSxDQUFDO0FBQzNGLFlBQVksQ0FBQztBQUNiLFFBQVEsQ0FBQyxHQUFHLENBQUMsS0FBSyxDQUFDLEdBQUcsSUFBSTtBQUMxQixZQUFZLE9BQU8sQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLENBQUM7QUFDL0IsUUFBUSxDQUFDLEVBQUM7QUFDVixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxPQUFPLElBQUk7QUFDZixDQUFDO0FBQ0Q7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLFlBQVksR0FBRyxJQUFJLE9BQU8sR0FBRTtBQUNsQztBQUNBO0FBQ0E7QUFDQTtBQUNBLE1BQU0sU0FBUyxDQUFDO0FBQ2hCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxXQUFXLENBQUMsSUFBSSxFQUFFLE1BQU0sRUFBRTtBQUM5QixRQUFRLElBQUksT0FBTyxJQUFJLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFO0FBQzNELFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxxREFBcUQsQ0FBQztBQUN0RixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsWUFBWSxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUU7QUFDL0IsWUFBWSxNQUFNLEVBQUUsSUFBSTtBQUN4QixZQUFZLGFBQWEsRUFBRSxJQUFJO0FBQy9CLFNBQVMsRUFBQztBQUNWO0FBQ0EsUUFBUSxNQUFNLENBQUMsZ0JBQWdCLENBQUMsSUFBSSxFQUFFO0FBQ3RDLFlBQVksSUFBSSxFQUFFO0FBQ2xCLGdCQUFnQixLQUFLLEVBQUUsSUFBSTtBQUMzQixnQkFBZ0IsVUFBVSxFQUFFLElBQUk7QUFDaEMsYUFBYTtBQUNiLFlBQVksTUFBTSxFQUFFO0FBQ3BCLGdCQUFnQixLQUFLLEVBQUUsTUFBTTtBQUM3QixnQkFBZ0IsVUFBVSxFQUFFLElBQUk7QUFDaEMsYUFBYTtBQUNiLFNBQVMsRUFBQztBQUNWLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxJQUFJLE1BQU0sR0FBRztBQUNqQixRQUFRLE9BQU8sWUFBWSxDQUFDLEdBQUcsQ0FBQyxJQUFJLENBQUMsQ0FBQyxNQUFNO0FBQzVDLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxJQUFJLGFBQWEsR0FBRztBQUN4QixRQUFRLE9BQU8sWUFBWSxDQUFDLEdBQUcsQ0FBQyxJQUFJLENBQUMsQ0FBQyxhQUFhO0FBQ25ELElBQUksQ0FBQztBQUNMO0FBQ0EsQ0FBQztBQUNEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtrQkFDQSxNQUFNLFNBQVMsU0FBUyxLQUFLLENBQUM7QUFDOUI7QUFDQTtBQUNBLElBQUksT0FBTyxjQUFjLEtBQUssaUJBQWlCO0FBQy9DLElBQUksT0FBTyxZQUFZLE9BQU8sZUFBZTtBQUM3QyxJQUFJLE9BQU8sVUFBVSxTQUFTLGFBQWE7QUFDM0MsSUFBSSxPQUFPLFVBQVUsU0FBUyxhQUFhO0FBQzNDLElBQUksT0FBTyxRQUFRLFdBQVcsV0FBVztBQUN6QztBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLFdBQVcsQ0FBQyxPQUFPLEVBQUUsRUFBRSxJQUFJLEdBQUcsSUFBSSxFQUFFLEtBQUssRUFBRSxHQUFHLEVBQUUsRUFBRTtBQUN0RCxRQUFRLEtBQUssQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLEVBQUUsS0FBSyxLQUFLLFNBQVMsR0FBRyxFQUFFLEtBQUssRUFBRSxHQUFHLFNBQVMsRUFBQztBQUMzRTtBQUNBLFFBQVEsSUFBSSxDQUFDLElBQUksR0FBRyxZQUFXO0FBQy9CLFFBQVEsSUFBSSxDQUFDLElBQUksR0FBRyxLQUFJO0FBQ3hCO0FBQ0EsUUFBUSxJQUFJLEtBQUssQ0FBQyxpQkFBaUIsRUFBRTtBQUNyQyxZQUFZLEtBQUssQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLEVBQUUsU0FBUyxFQUFDO0FBQ3BELFFBQVEsQ0FBQztBQUNULElBQUksQ0FBQztBQUNMLEVBQUM7QUFDRDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLE1BQU0sYUFBYSxDQUFDO0FBQ3BCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksSUFBSSxHQUFHLEVBQUU7QUFDYjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEtBQUssR0FBRyxJQUFJO0FBQ2hCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksU0FBUyxHQUFHLEVBQUU7QUFDbEI7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxlQUFlLEdBQUcsS0FBSztBQUMzQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLFdBQVcsQ0FBQyxJQUFJLEVBQUU7QUFDdEIsUUFBUSxJQUFJLENBQUMsS0FBSyxHQUFHLEtBQUk7QUFDekIsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxPQUFPLENBQUMsSUFBSSxFQUFFLE9BQU8sRUFBRTtBQUMzQixRQUFRLElBQUksQ0FBQyx3QkFBd0IsR0FBRTtBQUN2QztBQUNBLFFBQVEsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLFNBQVMsQ0FBQyxPQUFNO0FBQzNDLFFBQVEsSUFBSSxDQUFDLFNBQVMsQ0FBQyxJQUFJLENBQUMsRUFBRSxJQUFJLEVBQUUsT0FBTyxFQUFFLEVBQUM7QUFDOUM7QUFDQSxRQUFRLE9BQU8sQ0FBQyxlQUFlLEVBQUUsS0FBSyxDQUFDLElBQUksQ0FBQztBQUM1QyxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksS0FBSyxDQUFDLEtBQUssRUFBRSxHQUFHLEdBQUcsS0FBSyxFQUFFO0FBQzlCLFFBQVEsSUFBSSxDQUFDLHdCQUF3QixHQUFFO0FBQ3ZDO0FBQ0EsUUFBUSxLQUFLLEdBQUcsTUFBTSxDQUFDLEtBQUssRUFBQztBQUM3QixRQUFRLElBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLEdBQUcsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQyxHQUFHLEtBQUssRUFBQztBQUN4RCxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLE1BQU0sT0FBTyxHQUFHO0FBQ3BCLFFBQVEsSUFBSSxJQUFJLENBQUMsZUFBZSxFQUFFO0FBQ2xDLFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsZ0RBQWdELENBQUM7QUFDakYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksQ0FBQyxlQUFlLEdBQUcsS0FBSTtBQUNuQztBQUNBLFFBQVEsTUFBTSxRQUFRLEdBQUcsUUFBUSxDQUFDLGFBQWEsQ0FBQyxVQUFVLEVBQUM7QUFDM0QsUUFBUSxRQUFRLENBQUMsU0FBUyxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLEVBQUUsRUFBQztBQUMvQztBQUNBLFFBQVEsTUFBTSxLQUFLLEdBQUcsSUFBSSxHQUFHLEdBQUU7QUFDL0I7QUFDQSxRQUFRLE1BQU0sTUFBTSxHQUFHLFFBQVEsQ0FBQyxnQkFBZ0IsQ0FBQyxRQUFRLENBQUMsT0FBTyxFQUFFLFVBQVUsQ0FBQyxZQUFZLEVBQUM7QUFDM0Y7QUFDQSxRQUFRLE9BQU8sTUFBTSxDQUFDLFFBQVEsRUFBRSxFQUFFO0FBQ2xDLFlBQVksTUFBTSxJQUFJLEdBQUcsTUFBTSxDQUFDLFlBQVc7QUFDM0MsWUFBWSxNQUFNLEtBQUssR0FBRyw4QkFBOEIsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLElBQUksRUFBQztBQUN4RTtBQUNBLFlBQVksSUFBSSxDQUFDLEtBQUssRUFBRTtBQUN4QixnQkFBZ0IsUUFBUTtBQUN4QixZQUFZLENBQUM7QUFDYjtBQUNBLFlBQVksTUFBTSxLQUFLLEdBQUcsTUFBTSxDQUFDLEtBQUssQ0FBQyxDQUFDLENBQUMsRUFBQztBQUMxQztBQUNBLFlBQVksSUFBSSxLQUFLLElBQUksSUFBSSxDQUFDLFNBQVMsQ0FBQyxNQUFNLElBQUksS0FBSyxDQUFDLEdBQUcsQ0FBQyxLQUFLLENBQUMsRUFBRTtBQUNwRSxnQkFBZ0IsTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxzQkFBc0IsRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQztBQUN6RSxZQUFZLENBQUM7QUFDYjtBQUNBLFlBQVksS0FBSyxDQUFDLEdBQUcsQ0FBQyxLQUFLLEVBQUUsSUFBSSxFQUFDO0FBQ2xDLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLEtBQUssQ0FBQyxJQUFJLEtBQUssSUFBSSxDQUFDLFNBQVMsQ0FBQyxNQUFNLEVBQUU7QUFDbEQsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLG1CQUFtQixFQUFFLEtBQUssQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLElBQUksQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQztBQUMvRixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsS0FBSyxJQUFJLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQyxHQUFHLElBQUksQ0FBQyxTQUFTLENBQUMsTUFBTSxFQUFFLENBQUMsRUFBRSxFQUFFO0FBQ3hELFlBQVksTUFBTSxFQUFFLElBQUksRUFBRSxPQUFPLEVBQUUsR0FBRyxJQUFJLENBQUMsU0FBUyxDQUFDLENBQUMsRUFBQztBQUN2RDtBQUNBLFlBQVksSUFBSSxJQUFJLENBQUMsVUFBVSxDQUFDLFdBQVcsQ0FBQyxFQUFFO0FBQzlDLGdCQUFnQixNQUFNLElBQUksR0FBRyxNQUFNLEtBQUssQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLFNBQVMsQ0FBQyxXQUFXLENBQUMsTUFBTSxDQUFDLEVBQUUsT0FBTyxFQUFDO0FBQzVGO0FBQ0EsZ0JBQWdCLE1BQU0sSUFBSSxDQUFDLE9BQU8sQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxFQUFFLEVBQUUsR0FBRyxPQUFPLEVBQUUsUUFBUSxFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsT0FBTyxFQUFFLEVBQUM7QUFDakcsWUFBWSxDQUFDLE1BQU07QUFDbkIsZ0JBQWdCLE1BQU0sUUFBUSxHQUFHLE1BQU0sS0FBSyxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsS0FBSyxFQUFFLElBQUksRUFBRSxPQUFPLEVBQUM7QUFDOUU7QUFDQSxnQkFBZ0IsS0FBSyxDQUFDLEdBQUcsQ0FBQyxDQUFDLENBQUMsQ0FBQyxXQUFXLENBQUMsUUFBUSxFQUFDO0FBQ2xELFlBQVksQ0FBQztBQUNiLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxPQUFPLFFBQVEsQ0FBQyxPQUFPO0FBQy9CLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSx3QkFBd0IsR0FBRztBQUMvQixRQUFRLElBQUksSUFBSSxDQUFDLGVBQWUsRUFBRTtBQUNsQyxZQUFZLE1BQU0sSUFBSUEsV0FBUyxDQUFDLDhEQUE4RCxDQUFDO0FBQy9GLFFBQVEsQ0FBQztBQUNULElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxJQUFJLENBQUMsS0FBSyxFQUFFLFFBQVEsRUFBRTtBQUMxQixRQUFRLE1BQU0sR0FBRyxHQUFHLEdBQUU7QUFDdEI7QUFDQSxRQUFRLElBQUksS0FBSyxHQUFHLEVBQUM7QUFDckIsUUFBUSxLQUFLLE1BQU0sSUFBSSxJQUFJLEtBQUssSUFBSSxFQUFFLEVBQUU7QUFDeEMsWUFBWSxNQUFNLEtBQUssR0FBRyxRQUFRLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxLQUFLLEVBQUUsSUFBSSxFQUFFLEtBQUssRUFBRSxFQUFDO0FBQ2xFO0FBQ0EsWUFBWSxJQUFJLEtBQUssSUFBSSxJQUFJLEVBQUU7QUFDL0IsZ0JBQWdCLEdBQUcsQ0FBQyxJQUFJLENBQUMsS0FBSyxFQUFDO0FBQy9CLFlBQVksQ0FBQztBQUNiLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxPQUFPLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDO0FBQzNCLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLENBQUMsS0FBSyxFQUFFO0FBQ2xCLFFBQVEsT0FBTyxNQUFNLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQztBQUNqQyxJQUFJLENBQUM7QUFDTDtBQUNBLENBQUM7QUFDRDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLE1BQU0sZUFBZSxHQUFHLHVDQUF1QyxDQUFDO0FBQ2hFO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLGtCQUFrQixHQUFHLEdBQUcsQ0FBQztBQUMvQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLE1BQU0sU0FBUyxHQUFHO0FBQ2xCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksS0FBSyxFQUFFLEtBQUs7QUFDaEI7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxRQUFRLEVBQUUsUUFBUTtBQUN0QjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLGFBQWEsRUFBRSxLQUFLO0FBQ3hCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksZ0JBQWdCLEVBQUUsS0FBSztBQUMzQixFQUFDO0FBQ0Q7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLFVBQVUsR0FBRyxJQUFJLEdBQUcsR0FBRTtBQUM1QjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLE1BQU0sWUFBWSxHQUFHLElBQUksR0FBRyxHQUFFO0FBQzlCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0ssTUFBQyxLQUFLLEdBQUc7QUFDZDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEtBQUssQ0FBQyxRQUFRLEVBQUU7QUFDcEIsUUFBUSxNQUFNLENBQUMsTUFBTSxDQUFDLFNBQVMsRUFBRSxRQUFRLENBQUMsQ0FBQztBQUMzQyxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxJQUFJLEVBQUUsS0FBSyxFQUFFO0FBQzlCO0FBQ0EsUUFBUSxJQUFJLE9BQU8sSUFBSSxLQUFLLFFBQVEsRUFBRTtBQUN0QyxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMscUNBQXFDLENBQUM7QUFDdEUsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksR0FBRyxJQUFJLENBQUMsSUFBSSxHQUFFO0FBQzFCO0FBQ0EsUUFBUSxJQUFJLENBQUMsSUFBSSxFQUFFO0FBQ25CLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxrQ0FBa0MsQ0FBQztBQUNuRSxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxJQUFJLENBQUMsTUFBTSxHQUFHLGtCQUFrQixFQUFFO0FBQzlDLFlBQVksTUFBTSxJQUFJLFVBQVUsQ0FBQyxDQUFDLDZCQUE2QixFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsR0FBRyxFQUFFLGtCQUFrQixDQUFDLEVBQUUsQ0FBQyxDQUFDO0FBQ3pHLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLENBQUMsZUFBZSxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsRUFBRTtBQUN6QyxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsaUZBQWlGLENBQUM7QUFDbEgsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE1BQU0sSUFBSSxHQUFHLFVBQVUsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQ3pDO0FBQ0EsUUFBUSxJQUFJLElBQUksRUFBRTtBQUNsQixZQUFZLE9BQU8sSUFBSTtBQUN2QixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsTUFBTSxPQUFPLEdBQUcsV0FBVyxDQUFDLElBQUksRUFBRSxLQUFLLEVBQUM7QUFDaEQ7QUFDQSxRQUFRLFVBQVUsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFLE9BQU8sRUFBQztBQUNyQztBQUNBLFFBQVEsT0FBTyxDQUFDLE9BQU8sQ0FBQyxNQUFNO0FBQzlCLFlBQVksSUFBSSxVQUFVLENBQUMsR0FBRyxDQUFDLElBQUksQ0FBQyxLQUFLLE9BQU8sRUFBRTtBQUNsRCxnQkFBZ0IsVUFBVSxDQUFDLE1BQU0sQ0FBQyxJQUFJLEVBQUM7QUFDdkMsWUFBWSxDQUFDO0FBQ2IsUUFBUSxDQUFDLEVBQUM7QUFDVjtBQUNBLFFBQVEsT0FBTyxPQUFPO0FBQ3RCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxJQUFJLEVBQUUsT0FBTyxHQUFHLEVBQUUsRUFBRTtBQUNyQyxRQUFRLElBQUksT0FBTyxJQUFJLEtBQUssUUFBUSxJQUFJLEVBQUUsSUFBSSxHQUFHLElBQUksQ0FBQyxJQUFJLEVBQUUsQ0FBQyxFQUFFO0FBQy9ELFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQywrQ0FBK0MsQ0FBQztBQUNoRixRQUFRLENBQUM7QUFDVCxRQUFRLElBQUksSUFBSSxHQUFHLE1BQU0sWUFBWSxDQUFDLElBQUksRUFBQztBQUMzQyxRQUFRLElBQUksQ0FBQyxJQUFJLEVBQUU7QUFDbkIsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLE1BQU0sRUFBRSxJQUFJLENBQUMsaUJBQWlCLENBQUMsRUFBRSxFQUFFLElBQUksRUFBRUEsV0FBUyxDQUFDLFVBQVUsRUFBRSxDQUFDO0FBQ2pHLFFBQVEsQ0FBQztBQUNULFFBQVEsT0FBTyxJQUFJLElBQUksQ0FBQyxPQUFPLENBQUM7QUFDaEMsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE9BQU8sQ0FBQyxJQUFJLEVBQUUsTUFBTSxFQUFFLE9BQU8sRUFBRTtBQUN6QyxRQUFRLE9BQU8sQ0FBQyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFFLE9BQU8sQ0FBQyxFQUFFLE9BQU8sQ0FBQyxNQUFNLEVBQUUsT0FBTyxDQUFDLENBQUM7QUFDM0UsSUFBSSxDQUFDO0FBQ0w7QUFDQSxFQUFDO0FBQ0Q7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLGVBQWUsWUFBWSxDQUFDLElBQUksRUFBRTtBQUNsQztBQUNBO0FBQ0EsSUFBSSxNQUFNLElBQUksR0FBRyxVQUFVLENBQUMsR0FBRyxDQUFDLElBQUksRUFBQztBQUNyQztBQUNBLElBQUksSUFBSSxJQUFJLEVBQUU7QUFDZCxRQUFRLE9BQU8sSUFBSTtBQUNuQixJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksSUFBSSxPQUFPLEdBQUcsWUFBWSxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUM7QUFDeEM7QUFDQSxJQUFJLElBQUksT0FBTyxFQUFFO0FBQ2pCLFFBQVEsT0FBTyxPQUFPO0FBQ3RCLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxZQUFZLENBQUMsR0FBRyxDQUFDLElBQUksRUFBRSxPQUFPLEdBQUcsV0FBVyxDQUFDLElBQUksQ0FBQyxFQUFDO0FBQ3ZEO0FBQ0E7QUFDQSxJQUFJLElBQUk7QUFDUixRQUFRLE9BQU8sTUFBTSxPQUFPO0FBQzVCLElBQUksQ0FBQyxTQUFTO0FBQ2QsUUFBUSxZQUFZLENBQUMsTUFBTSxDQUFDLElBQUksRUFBQztBQUNqQyxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLENBQUM7QUFDRDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsZUFBZSxXQUFXLENBQUMsSUFBSSxFQUFFO0FBQ2pDO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxNQUFNLEdBQUcsR0FBRTtBQUNyQjtBQUNBLElBQUksS0FBSyxNQUFNLElBQUksSUFBSTtBQUN2QixZQUFZLENBQUMsRUFBRSxTQUFTLENBQUMsUUFBUSxDQUFDLENBQUMsRUFBRSxJQUFJLENBQUMsR0FBRyxDQUFDO0FBQzlDLFlBQVksQ0FBQyxFQUFFLFNBQVMsQ0FBQyxRQUFRLENBQUMsQ0FBQyxFQUFFLElBQUksQ0FBQyxTQUFTLENBQUMsQ0FBQyxFQUFFO0FBQ3ZEO0FBQ0EsUUFBUSxJQUFJLE1BQUs7QUFDakI7QUFDQSxRQUFRLElBQUk7QUFDWixZQUFZLENBQUMsRUFBRSxPQUFPLEVBQUUsS0FBSyxFQUFFLEdBQUcsTUFBTSxPQUFPLElBQUksQ0FBQyxFQUFDO0FBQ3JELFFBQVEsQ0FBQyxDQUFDLE9BQU8sS0FBSyxFQUFFO0FBQ3hCLFlBQVksTUFBTSxDQUFDLElBQUksQ0FBQyxJQUFJQSxXQUFTLENBQUMsQ0FBQyx1QkFBdUIsRUFBRSxJQUFJLENBQUMsUUFBUSxFQUFFLElBQUksQ0FBQyxFQUFFLENBQUMsRUFBRTtBQUN6RixnQkFBZ0IsSUFBSSxFQUFFQSxXQUFTLENBQUMsVUFBVTtBQUMxQyxnQkFBZ0IsS0FBSztBQUNyQixhQUFhLENBQUMsRUFBQztBQUNmLFlBQVksUUFBUTtBQUNwQixRQUFRLENBQUM7QUFDVDtBQUNBO0FBQ0EsUUFBUSxJQUFJLEtBQUssS0FBSyxJQUFJLElBQUksT0FBTyxLQUFLLEtBQUssUUFBUSxFQUFFO0FBQ3pELFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxjQUFjLEVBQUUsSUFBSSxDQUFDLE1BQU0sRUFBRSxJQUFJLENBQUMsb0NBQW9DLENBQUMsRUFBRTtBQUMxRyxnQkFBZ0IsSUFBSSxFQUFFQSxXQUFTLENBQUMsVUFBVTtBQUMxQyxhQUFhLENBQUM7QUFDZCxRQUFRLENBQUM7QUFDVDtBQUNBO0FBQ0EsUUFBUSxPQUFPLEtBQUssQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFFLEtBQUssQ0FBQztBQUN4QyxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyw4QkFBOEIsRUFBRSxJQUFJLENBQUMsU0FBUyxDQUFDLEVBQUU7QUFDMUUsUUFBUSxJQUFJLEVBQUVBLFdBQVMsQ0FBQyxVQUFVO0FBQ2xDLFFBQVEsS0FBSyxFQUFFLE1BQU07QUFDckIsS0FBSyxDQUFDO0FBQ04sQ0FBQztBQUNEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxlQUFlLFdBQVcsQ0FBQyxJQUFJLEVBQUUsS0FBSyxFQUFFO0FBQ3hDO0FBQ0E7QUFDQSxJQUFJLElBQUksS0FBSyxLQUFLLElBQUksSUFBSSxPQUFPLEtBQUssS0FBSyxRQUFRLEVBQUU7QUFDckQsUUFBUSxNQUFNLElBQUksU0FBUyxDQUFDLHFDQUFxQyxDQUFDO0FBQ2xFLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLElBQUksUUFBUSxHQUFHLEtBQUk7QUFDdkI7QUFDQSxJQUFJLElBQUksS0FBSyxDQUFDLE9BQU8sSUFBSSxJQUFJLEVBQUU7QUFDL0IsUUFBUSxJQUFJLEdBQUcsR0FBRyxLQUFLLENBQUMsUUFBTztBQUMvQjtBQUNBLFFBQVEsSUFBSSxPQUFPLEdBQUcsS0FBSyxRQUFRLEVBQUU7QUFDckMsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLENBQUMsaUNBQWlDLENBQUMsQ0FBQztBQUNwRSxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsR0FBRyxHQUFHLEdBQUcsQ0FBQyxJQUFJLEdBQUU7QUFDeEI7QUFDQSxRQUFRLElBQUksQ0FBQyxHQUFHLEVBQUU7QUFDbEIsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLENBQUMsOEJBQThCLENBQUMsQ0FBQztBQUNqRSxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxHQUFHLEtBQUssSUFBSSxFQUFFO0FBQzFCLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQywrQ0FBK0MsQ0FBQztBQUNoRixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSTtBQUNaLFlBQVksUUFBUSxHQUFHLE1BQU0sWUFBWSxDQUFDLEdBQUcsRUFBQztBQUM5QyxRQUFRLENBQUMsQ0FBQyxPQUFPLEtBQUssRUFBRTtBQUN4QixZQUFZLE1BQU0sSUFBSUEsV0FBUyxDQUFDLENBQUMsMEJBQTBCLEVBQUUsR0FBRyxDQUFDLFlBQVksRUFBRSxJQUFJLENBQUMsRUFBRSxDQUFDLEVBQUU7QUFDekYsZ0JBQWdCLElBQUksRUFBRUEsV0FBUyxDQUFDLFVBQVU7QUFDMUMsZ0JBQWdCLEtBQUs7QUFDckIsYUFBYSxDQUFDO0FBQ2QsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksQ0FBQyxRQUFRLEVBQUU7QUFDdkIsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLHVCQUF1QixFQUFFLEdBQUcsQ0FBQyxjQUFjLENBQUMsRUFBRTtBQUMvRSxnQkFBZ0IsSUFBSSxFQUFFQSxXQUFTLENBQUMsVUFBVTtBQUMxQyxhQUFhLENBQUM7QUFDZCxRQUFRLENBQUM7QUFDVCxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sR0FBRyxNQUFNLENBQUMsY0FBYyxDQUFDLEtBQUssRUFBQztBQUMvQztBQUNBLElBQUksSUFBSSxNQUFNLEtBQUssTUFBTSxDQUFDLFNBQVMsSUFBSSxNQUFNLEtBQUssUUFBUSxDQUFDLFNBQVMsRUFBRTtBQUN0RSxRQUFRLE1BQU0sSUFBSSxTQUFTLENBQUMsdUZBQXVGLENBQUM7QUFDcEgsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksTUFBTSxDQUFDLEdBQUcsY0FBYyxRQUFRLENBQUMsR0FBRTtBQUN2QztBQUNBO0FBQ0EsSUFBSSxNQUFNLENBQUMsY0FBYyxDQUFDLEtBQUssRUFBRSxRQUFRLENBQUMsU0FBUyxFQUFDO0FBQ3BEO0FBQ0E7QUFDQSxJQUFJLE1BQU0sSUFBSSxHQUFHLE1BQU0sQ0FBQyx5QkFBeUIsQ0FBQyxLQUFLLEVBQUM7QUFDeEQsSUFBSSxPQUFPLElBQUksQ0FBQyxZQUFXO0FBQzNCLElBQUksT0FBTyxJQUFJLENBQUMsUUFBTztBQUN2QixJQUFJLE9BQU8sSUFBSSxDQUFDLE9BQU07QUFDdEI7QUFDQTtBQUNBLElBQUksTUFBTSxDQUFDLGdCQUFnQixDQUFDLENBQUMsQ0FBQyxTQUFTLEVBQUUsSUFBSSxFQUFDO0FBQzlDO0FBQ0E7QUFDQSxJQUFJLE1BQU0sQ0FBQyxjQUFjLENBQUMsQ0FBQyxFQUFFLE1BQU0sRUFBRTtBQUNyQyxRQUFRLEtBQUssRUFBRSxJQUFJO0FBQ25CLFFBQVEsWUFBWSxFQUFFLElBQUk7QUFDMUIsS0FBSyxFQUFDO0FBQ047QUFDQTtBQUNBLElBQUksTUFBTSxpQkFBaUIsQ0FBQyxJQUFJLEVBQUUsS0FBSyxDQUFDLE1BQU0sRUFBQztBQUMvQztBQUNBO0FBQ0EsSUFBSSxVQUFVLENBQUMsR0FBRyxDQUFDLElBQUksRUFBRSxDQUFDLEVBQUM7QUFDM0I7QUFDQTtBQUNBLElBQUksT0FBTyxDQUFDO0FBQ1osQ0FBQztBQUNEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxlQUFlLGlCQUFpQixDQUFDLElBQUksRUFBRSxNQUFNLEVBQUU7QUFDL0M7QUFDQSxJQUFJLElBQUksT0FBTyxNQUFNLEtBQUssVUFBVSxFQUFFO0FBQ3RDLFFBQVEsTUFBTSxHQUFHLE1BQU0sTUFBTSxHQUFFO0FBQy9CLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxJQUFJLE1BQU0sWUFBWSxnQkFBZ0IsRUFBRTtBQUM1QyxRQUFRLFFBQVEsQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLE1BQU0sRUFBQztBQUN6QyxRQUFRLE1BQU07QUFDZCxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksSUFBSSxNQUFNLFlBQVksYUFBYSxFQUFFO0FBQ3pDLFFBQVEsSUFBSSxDQUFDLFFBQVEsQ0FBQyxrQkFBa0IsQ0FBQyxRQUFRLENBQUMsTUFBTSxDQUFDLEVBQUU7QUFDM0QsWUFBWSxRQUFRLENBQUMsa0JBQWtCLEdBQUcsQ0FBQyxHQUFHLFFBQVEsQ0FBQyxrQkFBa0IsRUFBRSxNQUFNLEVBQUM7QUFDbEYsUUFBUSxDQUFDO0FBQ1QsUUFBUSxNQUFNO0FBQ2QsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0EsSUFBSSxJQUFJLE1BQU0sSUFBSSxJQUFJLElBQUksQ0FBQyxTQUFTLENBQUMsYUFBYSxFQUFFO0FBQ3BEO0FBQ0E7QUFDQTtBQUNBLFFBQVEsTUFBTSxJQUFJLEdBQUcsQ0FBQyxFQUFFLFNBQVMsQ0FBQyxRQUFRLENBQUMsQ0FBQyxFQUFFLElBQUksQ0FBQyxDQUFDLEVBQUUsSUFBSSxDQUFDLGlCQUFpQixDQUFDLElBQUksRUFBQztBQUNsRjtBQUNBLFFBQVEsSUFBSSxJQUFHO0FBQ2Y7QUFDQSxRQUFRLElBQUk7QUFDWixZQUFZLEdBQUcsR0FBRyxNQUFNLEtBQUssQ0FBQyxJQUFJLEVBQUM7QUFDbkM7QUFDQSxZQUFZLElBQUksR0FBRyxDQUFDLEVBQUUsRUFBRTtBQUN4QixnQkFBZ0IsTUFBTSxHQUFHLE1BQU0sR0FBRyxDQUFDLElBQUksR0FBRTtBQUN6QyxZQUFZLENBQUM7QUFDYixRQUFRLENBQUMsQ0FBQyxPQUFPLEdBQUcsRUFBRTtBQUN0QixZQUFZLE1BQU0sSUFBSUEsV0FBUyxDQUFDLENBQUMsaUNBQWlDLEVBQUUsSUFBSSxDQUFDLFFBQVEsRUFBRSxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsQ0FBQyxPQUFPLENBQUMsQ0FBQyxFQUFFO0FBQzVHLGdCQUFnQixJQUFJLEVBQUVBLFdBQVMsQ0FBQyxVQUFVO0FBQzFDLGdCQUFnQixLQUFLLEVBQUUsR0FBRztBQUMxQixhQUFhLENBQUM7QUFDZCxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxDQUFDLEdBQUcsQ0FBQyxFQUFFLEVBQUU7QUFDckIsWUFBWSxJQUFJLEdBQUcsQ0FBQyxNQUFNLEtBQUssR0FBRyxJQUFJLEdBQUcsQ0FBQyxNQUFNLEtBQUssR0FBRyxFQUFFO0FBQzFELGdCQUFnQixNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLGdDQUFnQyxFQUFFLElBQUksQ0FBQyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLENBQUMsVUFBVSxDQUFDLEVBQUUsRUFBRSxHQUFHLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFO0FBQ2xJLG9CQUFvQixJQUFJLEVBQUVBLFdBQVMsQ0FBQyxVQUFVO0FBQzlDLGlCQUFpQixDQUFDO0FBQ2xCLFlBQVksQ0FBQztBQUNiO0FBQ0EsWUFBWSxJQUFJLFNBQVMsQ0FBQyxLQUFLLEVBQUU7QUFDakMsZ0JBQWdCLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQywwQkFBMEIsRUFBRSxJQUFJLENBQUMsTUFBTSxFQUFFLElBQUksQ0FBQyxFQUFFLENBQUMsRUFBQztBQUNoRixZQUFZLENBQUM7QUFDYixRQUFRLENBQUM7QUFDVDtBQUNBLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxJQUFJLE1BQU0sSUFBSSxJQUFJLEVBQUU7QUFDeEIsUUFBUSxNQUFNO0FBQ2QsSUFBSSxDQUFDO0FBQ0w7QUFDQSxJQUFJLElBQUksT0FBTyxNQUFNLEtBQUssUUFBUSxFQUFFO0FBQ3BDLFFBQVEsTUFBTSxJQUFJLFNBQVMsQ0FBQyxDQUFDLHlCQUF5QixFQUFFLElBQUksQ0FBQyxzREFBc0QsQ0FBQyxDQUFDO0FBQ3JILElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxNQUFNLEdBQUcsTUFBTSxDQUFDLElBQUksR0FBRTtBQUMxQjtBQUNBLElBQUksSUFBSSxDQUFDLE1BQU0sRUFBRTtBQUNqQixRQUFRLE1BQU07QUFDZCxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksSUFBSSxDQUFDLGFBQWEsRUFBRTtBQUN4QixRQUFRLGFBQWEsR0FBRyxRQUFRLENBQUMsYUFBYSxDQUFDLE9BQU8sQ0FBQyxDQUFDO0FBQ3hELFFBQVEsYUFBYSxDQUFDLEVBQUUsR0FBRyxjQUFjLENBQUM7QUFDMUMsUUFBUSxhQUFhLENBQUMsWUFBWSxDQUFDLGFBQWEsRUFBRSxPQUFPLENBQUMsQ0FBQztBQUMzRCxRQUFRLFFBQVEsQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLGFBQWEsQ0FBQyxDQUFDO0FBQ2pELElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxhQUFhLENBQUMsV0FBVyxJQUFJLENBQUMsS0FBSyxFQUFFLElBQUksQ0FBQyxLQUFLLEVBQUUsTUFBTSxDQUFDLEVBQUUsQ0FBQyxDQUFDO0FBQ2hFLENBQUM7QUFDRDtBQUNBO0FBQ0EsSUFBSSxNQUFNLEVBQUU7QUFDWixJQUFJLE1BQU0sQ0FBQyxLQUFLLEdBQUcsTUFBSztBQUN4Qjs7QUNsOUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsS0FBSyxDQUFDLE1BQU0sQ0FBQyxNQUFNLEVBQUU7QUFDckI7QUFDQTtBQUNBLElBQUksTUFBTSxDQUFDLE9BQU8sRUFBRTtBQUNwQjtBQUNBLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLE1BQU0sU0FBUyxDQUFDO0FBQ3BCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksQ0FBQztBQUNMO0FBQ0EsQ0FBQyxFQUFDO0FBQ0Y7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsS0FBSyxDQUFDLE1BQU0sQ0FBQyxVQUFVLEVBQUU7QUFDekI7QUFDQTtBQUNBLElBQUksT0FBTyxFQUFFLE1BQU07QUFDbkI7QUFDQTtBQUNBLElBQUksTUFBTSxTQUFTLENBQUM7QUFDcEI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLENBQUMsT0FBTyxFQUFFO0FBQ3BCLFFBQVEsS0FBSyxDQUFDLE1BQU0sQ0FBQyxPQUFPLEVBQUM7QUFDN0I7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLFFBQVEsSUFBSSxDQUFDLE1BQU0sR0FBRyxPQUFPLENBQUMsTUFBTSxJQUFJLEdBQUU7QUFDMUMsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksTUFBTSxDQUFDLE9BQU8sRUFBRTtBQUNwQixRQUFRLGVBQWUsQ0FBQztBQUN4QjtBQUNBLFFBQVEsQ0FBQztBQUNULElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxJQUFJLENBQUMsSUFBSSxFQUFFLE9BQU8sR0FBRyxFQUFFLEVBQUU7QUFDbkMsUUFBUSxPQUFPLENBQUMsR0FBRyxDQUFDLENBQUMsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLENBQUMsRUFBRSxPQUFPLEVBQUM7QUFDbEQ7QUFDQSxRQUFRLE1BQU0sS0FBSyxHQUFHLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLENBQUMsSUFBSSxDQUFDLENBQUMsSUFBSSxLQUFLLElBQUksRUFBQztBQUM1RCxRQUFRLElBQUksQ0FBQyxLQUFLLEVBQUU7QUFDcEIsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLENBQUMsaUJBQWlCLEVBQUUsSUFBSSxDQUFDLENBQUMsQ0FBQztBQUMzRCxRQUFRLENBQUM7QUFDVCxRQUFRLE9BQU8sS0FBSyxDQUFDLE9BQU8sQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLElBQUksQ0FBQyxJQUFJLEVBQUUsRUFBRSxHQUFHLE9BQU8sRUFBRSxDQUFDO0FBQ25FLElBQUksQ0FBQztBQUNMO0FBQ0EsQ0FBQzs7OzsifQ==
