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

var ui = {

    /**
     * Forces a synchronous reflow for the specified elements.
     * @param {...Element} elements Elements whose layout should be flushed.
     */
    reflow: function(...elements) {
        for (const el of elements) {
            void (el.offsetWidth + el.offsetHeight);
        }
    }

};

/**
 * Mapa de elementos en ocultación y en espera de recibir el evento "transitionend" sobre la propiedad "visibility".
 * @type {WeakMap<Element, function>}
 * @const
 */
const map = new WeakMap();

/**
 * Comprueba si finalizar la transición vinculada al elemento especificado en el evento "transitionend".
 * @param {TransitionEvent} event Evento de transición recibido.
 */
document.addEventListener('transitionend', event => {
    const done = map.get(event.target);
    if (done && event.propertyName === 'visibility') {
        map.delete(event.target);
        done();
    }
}, true);


/**
 * Returns the name of the transition effect applied to an element by extracting the name from the first class with the 
 * "fx-" prefix.
 * @param {Element} el Specified element. 
 * @return {string|null} The name of the transition effect or null if no effect is applied.
 */
function effectName(el) {
    for (const name of el.classList) {
        if (name.startsWith('fx-') && !name.startsWith('fx--')) {
            return name.slice(3);
        }
    }
    return null;
}


/**
 * Toggle visibility of an element by adding or removing the "hidden" attribute.
 * @param {Element} el An element.
 * @param {boolean|Object} [show] Indicates whether to show or hide the element. If not specified, the visibility is
 * switched. Instead, the following options can be specified.
 * @param {Object} [options] Options.
 * @param {boolean} [options.show] Indicates whether to show or hide the element.
 * @param {string} [options.transition] Transition effect to apply to the element.
 * @param {number} [options.duration] Duration of the transition in seconds.
 * @param {boolean} [options.reverse] Indicates whether to apply the reverse modifier to the transition.
 * @param {boolean} [options.remove] Indicates whether to remove the element from the DOM when hiding.
 * @param {string} [options.pseudo] Pseudo-element used to check the transition, such as "::before" or "::after".
 * @param {boolean} [options.displayNone=true] Indicates whether to set display to "none" when hiding.
 * @async
 */
ui.toggle = function (el, show, options) {
    return new Promise(resolve => {
        // Tratamiento de parámetros.
        if (typeof show === 'object' && show !== null) {
            options = show;
            show = options.show;
        } else {
            options = options || {};
        }

        // Se determina si mostrar u ocultar el elemento.
        if (show === null || show === undefined) {
            show = el.hidden;
        } else if (show === !el.hidden) {
            resolve();
            return;
        }

        // Si el elemento está en espera de recibir el evento "transitionend" se elimina la entrada correspondiente.
        map.delete(el);

        // Se evalúa la transición a realizar especificada en opciones o mediante la clase de efecto aplicada.
        const effect = effectName(el);
        const transition = options.transition || effect;
        if (transition !== effect) {
            if (effect) {
                el.classList.remove(`fx-${effect}`);
            }
            if (!['none', 'custom'].includes(transition)) {
                el.classList.add(`fx-${transition}`);
            }
        }
        if (options.duration) {
            el.style.transitionDuration = `${options.duration}s`;
        }
        el.classList.toggle('fx--reverse', !!options.reverse);

        // Se comprueba la propiedad "display" al visualizar el elemento.
        if (show && el.style.display === 'none') {
            el.style.display = '';
        }
        // Se fuerza el reflow en cualquier caso.
        el.offsetWidth + el.offsetHeight;

        // Se añade o elimina el atributo hidden.
        el.hidden = !show;

        // Si se está visualizando el elemento, se resuelve directamente la promesa.
        if (show) {
            resolve();
            return;
        }
        // En caso de ocultación, se espera que finalice la transición.
        const cs = window.getComputedStyle(el, options.pseudo);
        const done = () => {
            if (options.remove) {
                el.remove();
            }
            if (options.displayNone === undefined || options.displayNone) {
                el.style.display = 'none';
            }
            resolve();
        };
        // Se comprueba si la transición aplica sobre la propiedad "visibility" y si el elemento es visible, en cuyo 
        // caso se espera el evento "transitionend".
        if (/\b(all|visibility)\b/i.test(cs.getPropertyValue('transition-property')) &&
                cs.getPropertyValue('visibility') === 'visible') {
            map.set(el, done);
        } else {
            done();
        }
    });
};

/**
 * Checks if an element is visible by verifying the hidden attribute.
 * @param {Element} el Specified element.
 * @returns {boolean} True if the element is visible, false otherwise.
 */
ui.isVisible = function (el) {
    return !el.hidden;
};

ui.toggle;

const easing = {

    linear: t => t,

    easeIn: t => t * t * t,

    easeOut: t => 1 - Math.pow(1 - t, 3),

    easeInOut: t => (
        t < 0.5
            ? 4 * t * t * t
            : 1 - Math.pow(-2 * t + 2, 3) / 2
    )

};

/**
 * Active scroll animations.
 * @type {WeakMap<Window|Element, { frame: number, cancel: () => void }>}
 */
const activeAnimations = new WeakMap();

/**
 * Smoothly scrolls an element to the specified position. When the first argument is omitted, the window object is used.
 * @param {Window|Element|Object} element
 * @param {Object} [options]
 * @param {number|null} [options.top]
 * @param {number|null} [options.left]
 * @param {number} [options.duration=0.35]
 * @param {string|function(number): number} [options.easing='easeOut']
 * @async
 */
ui.scrollTo = function (element, options) {
    if (!isScrollableElement(element)) {
        options = element || {};
        element = window;
    }
    const {
        top = null,
        left = null,
        duration = 0.35,
        easing: easingOp = 'easeOut'
    } = options;

    cancelScroll(element);

    const easingFn = typeof easingOp === 'function' ? easingOp : easing[easingOp] || easing.easeOut;

    const startTop = getScrollTop(element);
    const startLeft = getScrollLeft(element);

    const endTop = top ?? startTop;
    const endLeft = left ?? startLeft;

    const deltaTop = endTop - startTop;
    const deltaLeft = endLeft - startLeft;

    if (deltaTop === 0 && deltaLeft === 0) {
        return Promise.resolve({ completed: true });
    }

    if (duration <= 0) {
        setScroll(element, endLeft, endTop);
        return Promise.resolve({ completed: true });
    }

    const startTime = performance.now();

    return new Promise(resolve => {
        const animation = {
            cancel: () => resolve({ completed: false })
        };
        activeAnimations.set(element, animation);

        const tick = now => {
            const progress = Math.min((now - startTime) / (duration * 1000), 1);
            const value = easingFn(progress);
            setScroll(element, startLeft + deltaLeft * value, startTop + deltaTop * value);
            if (progress < 1) {
                animation.frame = requestAnimationFrame(tick);
            } else {
                activeAnimations.delete(element);
                resolve({ completed: true });
            }
        };
        animation.frame = requestAnimationFrame(tick);
    });
};

/**
 * Cancels the current scroll animation for an element.
 * @param {Window|Element} element
 */
function cancelScroll(element) {
    const animation = activeAnimations.get(element);
    if (!animation) {
        return;
    }
    cancelAnimationFrame(animation.frame);
    activeAnimations.delete(element);
    animation.cancel();
}

/**
 * Returns whether the value can be used as a scroll target.
 * @param {*} value
 * @returns {boolean}
 */
function isScrollableElement(value) {
    return value === window || (value && typeof value.scrollTop === 'number' && typeof value.scrollLeft === 'number');
}


/**
 * Returns the current vertical scroll position.
 * @param {Window|Element} element
 * @returns {number}
 */
function getScrollTop(element) {
    return element === window ? window.scrollY : element.scrollTop;
}


/**
 * Returns the current horizontal scroll position.
 * @param {Window|Element} element
 * @returns {number}
 */
function getScrollLeft(element) {
    return element === window ? window.scrollX : element.scrollLeft;
}


/**
 * Sets the scroll position.
 * @param {Window|Element} element
 * @param {number} left
 * @param {number} top
 */
function setScroll(element, left, top) {
    if (element === window) {
        window.scrollTo({ left, top, behavior: 'auto' });
        return;
    }
    element.scrollLeft = left;
    element.scrollTop = top;
}

// Export
ui.scrollTo;

// Se expone la interfaz global "ui" en el contexto del objeto "window" si no existe previamente.
if (window && !window.ui) {
    window.ui = ui;
}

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
     * @param {boolean} [options.hidden=false] Initial visibility of the clip.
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
    toggle(show, options) {
        ui.toggle(this.root, show, options);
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

    // Se añade el atributo hidden cuando se haya especificado.
    if (options.hidden) {
        root.hidden = true;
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
        if (arguments.length === 1 && typeof name === 'object' && name !== null) {
            const entries = name instanceof Map ? [...name] : Object.entries(name);
            return Promise.all(entries.map(([name, proto]) => clips.define(name, proto)))
        }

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
     * @returns {Promise<Clip>} Instancia del clip.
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

async function _loadBundle(path) {
    try {
        await clips.define(await import(path));
    } catch (cause) {
        throw new ClipError$1(`Failed to load bundle "${path}".`, {
            code: ClipError$1.loadFailed,
            cause
        })
    }
}

/**
 * Carga el manejador de un clip especificado por nombre.
 * 
 * @private
 * @param {string} name Nombre del clip.
 * @returns {Promise<typeof Clip>} Tipo del clip cargado.
 */
async function _importClip(name) {
    if (_settings.bundles) {
        for (const bundle of _settings.bundles) {
            if (bundle.pattern.test(name)) {
                await _loadBundle(bundle.path);
                const type = _clipTypes.get(name);
                if (type) {
                    return type
                }
                // TODO: Evaluar si lanzar un error si el clip no se definió en el bundle. 
            }
        }
    }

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

        .view[hidden] {
            opacity: 0;
            display: none;
        }
        transition: opacity 200ms ease, display 200ms allow-discrete;
    `

});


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
        super.create(options);
        
        /**
         * Mapeo de rutas.
         * @type {ViewportRouteNode[]}
         */
        this.routes = options.routes || [];

        /**
         * Pila de rutas y vistas cargadas.
         * @type {ViewStackEntry[]}
         */
        this.stack = [];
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
        console.log(`Opening ${path}...`, options);
        
        const route = this.routes.find(r => r.path === path);
        if (!route) {
            throw new ClipError(`Route not found: ${path}`)
        }


        let view;

        try {
            view = await clips.create(route.view, { ...options });
        } catch (cause) {
            throw new ClipError(`Unable to create view ${route.view}.`, { cause })
        }

        try {
            await view.include(this.root, { ...options, hidden: true });
        } catch (cause) {
            throw new ClipError(`Unable to include view: ${route.view} on path: ${path}.`, { cause })
        }

        const currentView = this.stack.at(-1);
        if (currentView) {
            currentView.toggle(false, { remove: true });
        }

        view.toggle(true);

        this.stack.push({
            path, view
        });

        return 
    },

    async back() {
        if (this.stack.length > 1) {
            this.stack.pop();
            this.stack.at(-1);

        }
    }

});

export { clips as default };
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuZXNtLmpzIiwic291cmNlcyI6WyIuLi91dGlsL2VzY2FwZS5qcyIsIi4uLy4uL3VpLWtpdC9kaXN0L3VpLWtpdC5tanMiLCIuLi9jbGlwcy5qcyIsIi4uL2FkZC1vbnMvdmlld3MuanMiXSwic291cmNlc0NvbnRlbnQiOlsiY29uc3QgSFRNTF9FU0NBUEVTID0ge1xyXG4gICAgJyYnOiAnJmFtcDsnLFxyXG4gICAgJzwnOiAnJmx0OycsXHJcbiAgICAnPic6ICcmZ3Q7JyxcclxuICAgICdcIic6ICcmcXVvdDsnLFxyXG4gICAgXCInXCI6ICcmIzM5OydcclxufTtcclxuXHJcbmV4cG9ydCBkZWZhdWx0IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEVzY2FwYSBsb3MgY2FyYWN0ZXJlcyBlc3BlY2lhbGVzIGVuIEhUTUwuXHJcbiAgICAgKiBAcGFyYW0geyp9IHggVmFsb3IgZXNwZWNpZmljYWRvLiBcclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENhZGVuYSBlc2NhcGFkYS5cclxuICAgICAqL1xyXG4gICAgaHRtbDogKHgpID0+IFN0cmluZyh4KS5yZXBsYWNlKC9bJjw+XCInXS9nLCAoY2gpID0+IEhUTUxfRVNDQVBFU1tjaF0pLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRXNjYXBhIGxvcyBjYXJhY3RlcmVzIGVzcGVjaWFsZXMgZW4gbGl0ZXJhbGVzIGRlIHBsYW50aWxsYS5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBzdHIgQ2FkZW5hIGVzcGVjaWZpY2FkYS4gXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBDYWRlbmEgZXNjYXBhZGEuXHJcbiAgICAgKi9cclxuICAgIGxpdGVyYWw6IChzdHIpID0+IHN0clxyXG4gICAgICAgIC5yZXBsYWNlKC9cXFxcL2csIFwiXFxcXFxcXFxcIilcclxuICAgICAgICAucmVwbGFjZSgvYC9nLCBcIlxcXFxgXCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcJFxcey9nLCBcIlxcXFwke1wiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9cXHIvZywgXCJcXFxcclwiKVxyXG5cclxufTsiLCJ2YXIgdWkgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBGb3JjZXMgYSBzeW5jaHJvbm91cyByZWZsb3cgZm9yIHRoZSBzcGVjaWZpZWQgZWxlbWVudHMuXHJcbiAgICAgKiBAcGFyYW0gey4uLkVsZW1lbnR9IGVsZW1lbnRzIEVsZW1lbnRzIHdob3NlIGxheW91dCBzaG91bGQgYmUgZmx1c2hlZC5cclxuICAgICAqL1xyXG4gICAgcmVmbG93OiBmdW5jdGlvbiguLi5lbGVtZW50cykge1xyXG4gICAgICAgIGZvciAoY29uc3QgZWwgb2YgZWxlbWVudHMpIHtcclxuICAgICAgICAgICAgdm9pZCAoZWwub2Zmc2V0V2lkdGggKyBlbC5vZmZzZXRIZWlnaHQpO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbn07XG5cbi8qKlxyXG4gKiBNYXBhIGRlIGVsZW1lbnRvcyBlbiBvY3VsdGFjacOzbiB5IGVuIGVzcGVyYSBkZSByZWNpYmlyIGVsIGV2ZW50byBcInRyYW5zaXRpb25lbmRcIiBzb2JyZSBsYSBwcm9waWVkYWQgXCJ2aXNpYmlsaXR5XCIuXHJcbiAqIEB0eXBlIHtXZWFrTWFwPEVsZW1lbnQsIGZ1bmN0aW9uPn1cclxuICogQGNvbnN0XHJcbiAqL1xyXG5jb25zdCBtYXAgPSBuZXcgV2Vha01hcCgpO1xyXG5cclxuLyoqXHJcbiAqIENvbXBydWViYSBzaSBmaW5hbGl6YXIgbGEgdHJhbnNpY2nDs24gdmluY3VsYWRhIGFsIGVsZW1lbnRvIGVzcGVjaWZpY2FkbyBlbiBlbCBldmVudG8gXCJ0cmFuc2l0aW9uZW5kXCIuXHJcbiAqIEBwYXJhbSB7VHJhbnNpdGlvbkV2ZW50fSBldmVudCBFdmVudG8gZGUgdHJhbnNpY2nDs24gcmVjaWJpZG8uXHJcbiAqL1xyXG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCd0cmFuc2l0aW9uZW5kJywgZXZlbnQgPT4ge1xyXG4gICAgY29uc3QgZG9uZSA9IG1hcC5nZXQoZXZlbnQudGFyZ2V0KTtcclxuICAgIGlmIChkb25lICYmIGV2ZW50LnByb3BlcnR5TmFtZSA9PT0gJ3Zpc2liaWxpdHknKSB7XHJcbiAgICAgICAgbWFwLmRlbGV0ZShldmVudC50YXJnZXQpO1xyXG4gICAgICAgIGRvbmUoKTtcclxuICAgIH1cclxufSwgdHJ1ZSk7XHJcblxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIG5hbWUgb2YgdGhlIHRyYW5zaXRpb24gZWZmZWN0IGFwcGxpZWQgdG8gYW4gZWxlbWVudCBieSBleHRyYWN0aW5nIHRoZSBuYW1lIGZyb20gdGhlIGZpcnN0IGNsYXNzIHdpdGggdGhlIFxyXG4gKiBcImZ4LVwiIHByZWZpeC5cclxuICogQHBhcmFtIHtFbGVtZW50fSBlbCBTcGVjaWZpZWQgZWxlbWVudC4gXHJcbiAqIEByZXR1cm4ge3N0cmluZ3xudWxsfSBUaGUgbmFtZSBvZiB0aGUgdHJhbnNpdGlvbiBlZmZlY3Qgb3IgbnVsbCBpZiBubyBlZmZlY3QgaXMgYXBwbGllZC5cclxuICovXHJcbmZ1bmN0aW9uIGVmZmVjdE5hbWUoZWwpIHtcclxuICAgIGZvciAoY29uc3QgbmFtZSBvZiBlbC5jbGFzc0xpc3QpIHtcclxuICAgICAgICBpZiAobmFtZS5zdGFydHNXaXRoKCdmeC0nKSAmJiAhbmFtZS5zdGFydHNXaXRoKCdmeC0tJykpIHtcclxuICAgICAgICAgICAgcmV0dXJuIG5hbWUuc2xpY2UoMyk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG4gICAgcmV0dXJuIG51bGw7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogVG9nZ2xlIHZpc2liaWxpdHkgb2YgYW4gZWxlbWVudCBieSBhZGRpbmcgb3IgcmVtb3ZpbmcgdGhlIFwiaGlkZGVuXCIgYXR0cmlidXRlLlxyXG4gKiBAcGFyYW0ge0VsZW1lbnR9IGVsIEFuIGVsZW1lbnQuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbnxPYmplY3R9IFtzaG93XSBJbmRpY2F0ZXMgd2hldGhlciB0byBzaG93IG9yIGhpZGUgdGhlIGVsZW1lbnQuIElmIG5vdCBzcGVjaWZpZWQsIHRoZSB2aXNpYmlsaXR5IGlzXHJcbiAqIHN3aXRjaGVkLiBJbnN0ZWFkLCB0aGUgZm9sbG93aW5nIG9wdGlvbnMgY2FuIGJlIHNwZWNpZmllZC5cclxuICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBPcHRpb25zLlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLnNob3ddIEluZGljYXRlcyB3aGV0aGVyIHRvIHNob3cgb3IgaGlkZSB0aGUgZWxlbWVudC5cclxuICogQHBhcmFtIHtzdHJpbmd9IFtvcHRpb25zLnRyYW5zaXRpb25dIFRyYW5zaXRpb24gZWZmZWN0IHRvIGFwcGx5IHRvIHRoZSBlbGVtZW50LlxyXG4gKiBAcGFyYW0ge251bWJlcn0gW29wdGlvbnMuZHVyYXRpb25dIER1cmF0aW9uIG9mIHRoZSB0cmFuc2l0aW9uIGluIHNlY29uZHMuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMucmV2ZXJzZV0gSW5kaWNhdGVzIHdoZXRoZXIgdG8gYXBwbHkgdGhlIHJldmVyc2UgbW9kaWZpZXIgdG8gdGhlIHRyYW5zaXRpb24uXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMucmVtb3ZlXSBJbmRpY2F0ZXMgd2hldGhlciB0byByZW1vdmUgdGhlIGVsZW1lbnQgZnJvbSB0aGUgRE9NIHdoZW4gaGlkaW5nLlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gW29wdGlvbnMucHNldWRvXSBQc2V1ZG8tZWxlbWVudCB1c2VkIHRvIGNoZWNrIHRoZSB0cmFuc2l0aW9uLCBzdWNoIGFzIFwiOjpiZWZvcmVcIiBvciBcIjo6YWZ0ZXJcIi5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5kaXNwbGF5Tm9uZT10cnVlXSBJbmRpY2F0ZXMgd2hldGhlciB0byBzZXQgZGlzcGxheSB0byBcIm5vbmVcIiB3aGVuIGhpZGluZy5cclxuICogQGFzeW5jXHJcbiAqL1xyXG51aS50b2dnbGUgPSBmdW5jdGlvbiAoZWwsIHNob3csIG9wdGlvbnMpIHtcclxuICAgIHJldHVybiBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHtcclxuICAgICAgICAvLyBUcmF0YW1pZW50byBkZSBwYXLDoW1ldHJvcy5cclxuICAgICAgICBpZiAodHlwZW9mIHNob3cgPT09ICdvYmplY3QnICYmIHNob3cgIT09IG51bGwpIHtcclxuICAgICAgICAgICAgb3B0aW9ucyA9IHNob3c7XHJcbiAgICAgICAgICAgIHNob3cgPSBvcHRpb25zLnNob3c7XHJcbiAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgb3B0aW9ucyA9IG9wdGlvbnMgfHwge307XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSBkZXRlcm1pbmEgc2kgbW9zdHJhciB1IG9jdWx0YXIgZWwgZWxlbWVudG8uXHJcbiAgICAgICAgaWYgKHNob3cgPT09IG51bGwgfHwgc2hvdyA9PT0gdW5kZWZpbmVkKSB7XHJcbiAgICAgICAgICAgIHNob3cgPSBlbC5oaWRkZW47XHJcbiAgICAgICAgfSBlbHNlIGlmIChzaG93ID09PSAhZWwuaGlkZGVuKSB7XHJcbiAgICAgICAgICAgIHJlc29sdmUoKTtcclxuICAgICAgICAgICAgcmV0dXJuO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2kgZWwgZWxlbWVudG8gZXN0w6EgZW4gZXNwZXJhIGRlIHJlY2liaXIgZWwgZXZlbnRvIFwidHJhbnNpdGlvbmVuZFwiIHNlIGVsaW1pbmEgbGEgZW50cmFkYSBjb3JyZXNwb25kaWVudGUuXHJcbiAgICAgICAgbWFwLmRlbGV0ZShlbCk7XHJcblxyXG4gICAgICAgIC8vIFNlIGV2YWzDumEgbGEgdHJhbnNpY2nDs24gYSByZWFsaXphciBlc3BlY2lmaWNhZGEgZW4gb3BjaW9uZXMgbyBtZWRpYW50ZSBsYSBjbGFzZSBkZSBlZmVjdG8gYXBsaWNhZGEuXHJcbiAgICAgICAgY29uc3QgZWZmZWN0ID0gZWZmZWN0TmFtZShlbCk7XHJcbiAgICAgICAgY29uc3QgdHJhbnNpdGlvbiA9IG9wdGlvbnMudHJhbnNpdGlvbiB8fCBlZmZlY3Q7XHJcbiAgICAgICAgaWYgKHRyYW5zaXRpb24gIT09IGVmZmVjdCkge1xyXG4gICAgICAgICAgICBpZiAoZWZmZWN0KSB7XHJcbiAgICAgICAgICAgICAgICBlbC5jbGFzc0xpc3QucmVtb3ZlKGBmeC0ke2VmZmVjdH1gKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBpZiAoIVsnbm9uZScsICdjdXN0b20nXS5pbmNsdWRlcyh0cmFuc2l0aW9uKSkge1xyXG4gICAgICAgICAgICAgICAgZWwuY2xhc3NMaXN0LmFkZChgZngtJHt0cmFuc2l0aW9ufWApO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGlmIChvcHRpb25zLmR1cmF0aW9uKSB7XHJcbiAgICAgICAgICAgIGVsLnN0eWxlLnRyYW5zaXRpb25EdXJhdGlvbiA9IGAke29wdGlvbnMuZHVyYXRpb259c2A7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGVsLmNsYXNzTGlzdC50b2dnbGUoJ2Z4LS1yZXZlcnNlJywgISFvcHRpb25zLnJldmVyc2UpO1xyXG5cclxuICAgICAgICAvLyBTZSBjb21wcnVlYmEgbGEgcHJvcGllZGFkIFwiZGlzcGxheVwiIGFsIHZpc3VhbGl6YXIgZWwgZWxlbWVudG8uXHJcbiAgICAgICAgaWYgKHNob3cgJiYgZWwuc3R5bGUuZGlzcGxheSA9PT0gJ25vbmUnKSB7XHJcbiAgICAgICAgICAgIGVsLnN0eWxlLmRpc3BsYXkgPSAnJztcclxuICAgICAgICB9XHJcbiAgICAgICAgLy8gU2UgZnVlcnphIGVsIHJlZmxvdyBlbiBjdWFscXVpZXIgY2Fzby5cclxuICAgICAgICBlbC5vZmZzZXRXaWR0aCArIGVsLm9mZnNldEhlaWdodDtcclxuXHJcbiAgICAgICAgLy8gU2UgYcOxYWRlIG8gZWxpbWluYSBlbCBhdHJpYnV0byBoaWRkZW4uXHJcbiAgICAgICAgZWwuaGlkZGVuID0gIXNob3c7XHJcblxyXG4gICAgICAgIC8vIFNpIHNlIGVzdMOhIHZpc3VhbGl6YW5kbyBlbCBlbGVtZW50bywgc2UgcmVzdWVsdmUgZGlyZWN0YW1lbnRlIGxhIHByb21lc2EuXHJcbiAgICAgICAgaWYgKHNob3cpIHtcclxuICAgICAgICAgICAgcmVzb2x2ZSgpO1xyXG4gICAgICAgICAgICByZXR1cm47XHJcbiAgICAgICAgfVxyXG4gICAgICAgIC8vIEVuIGNhc28gZGUgb2N1bHRhY2nDs24sIHNlIGVzcGVyYSBxdWUgZmluYWxpY2UgbGEgdHJhbnNpY2nDs24uXHJcbiAgICAgICAgY29uc3QgY3MgPSB3aW5kb3cuZ2V0Q29tcHV0ZWRTdHlsZShlbCwgb3B0aW9ucy5wc2V1ZG8pO1xyXG4gICAgICAgIGNvbnN0IGRvbmUgPSAoKSA9PiB7XHJcbiAgICAgICAgICAgIGlmIChvcHRpb25zLnJlbW92ZSkge1xyXG4gICAgICAgICAgICAgICAgZWwucmVtb3ZlKCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgaWYgKG9wdGlvbnMuZGlzcGxheU5vbmUgPT09IHVuZGVmaW5lZCB8fCBvcHRpb25zLmRpc3BsYXlOb25lKSB7XHJcbiAgICAgICAgICAgICAgICBlbC5zdHlsZS5kaXNwbGF5ID0gJ25vbmUnO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIHJlc29sdmUoKTtcclxuICAgICAgICB9O1xyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBzaSBsYSB0cmFuc2ljacOzbiBhcGxpY2Egc29icmUgbGEgcHJvcGllZGFkIFwidmlzaWJpbGl0eVwiIHkgc2kgZWwgZWxlbWVudG8gZXMgdmlzaWJsZSwgZW4gY3V5byBcclxuICAgICAgICAvLyBjYXNvIHNlIGVzcGVyYSBlbCBldmVudG8gXCJ0cmFuc2l0aW9uZW5kXCIuXHJcbiAgICAgICAgaWYgKC9cXGIoYWxsfHZpc2liaWxpdHkpXFxiL2kudGVzdChjcy5nZXRQcm9wZXJ0eVZhbHVlKCd0cmFuc2l0aW9uLXByb3BlcnR5JykpICYmXHJcbiAgICAgICAgICAgICAgICBjcy5nZXRQcm9wZXJ0eVZhbHVlKCd2aXNpYmlsaXR5JykgPT09ICd2aXNpYmxlJykge1xyXG4gICAgICAgICAgICBtYXAuc2V0KGVsLCBkb25lKTtcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICBkb25lKCk7XHJcbiAgICAgICAgfVxyXG4gICAgfSk7XHJcbn07XHJcblxyXG4vKipcclxuICogQ2hlY2tzIGlmIGFuIGVsZW1lbnQgaXMgdmlzaWJsZSBieSB2ZXJpZnlpbmcgdGhlIGhpZGRlbiBhdHRyaWJ1dGUuXHJcbiAqIEBwYXJhbSB7RWxlbWVudH0gZWwgU3BlY2lmaWVkIGVsZW1lbnQuXHJcbiAqIEByZXR1cm5zIHtib29sZWFufSBUcnVlIGlmIHRoZSBlbGVtZW50IGlzIHZpc2libGUsIGZhbHNlIG90aGVyd2lzZS5cclxuICovXHJcbnVpLmlzVmlzaWJsZSA9IGZ1bmN0aW9uIChlbCkge1xyXG4gICAgcmV0dXJuICFlbC5oaWRkZW47XHJcbn07XHJcblxyXG51aS50b2dnbGU7XG5cbmNvbnN0IGVhc2luZyA9IHtcclxuXHJcbiAgICBsaW5lYXI6IHQgPT4gdCxcclxuXHJcbiAgICBlYXNlSW46IHQgPT4gdCAqIHQgKiB0LFxyXG5cclxuICAgIGVhc2VPdXQ6IHQgPT4gMSAtIE1hdGgucG93KDEgLSB0LCAzKSxcclxuXHJcbiAgICBlYXNlSW5PdXQ6IHQgPT4gKFxyXG4gICAgICAgIHQgPCAwLjVcclxuICAgICAgICAgICAgPyA0ICogdCAqIHQgKiB0XHJcbiAgICAgICAgICAgIDogMSAtIE1hdGgucG93KC0yICogdCArIDIsIDMpIC8gMlxyXG4gICAgKVxyXG5cclxufTtcblxuLyoqXHJcbiAqIEFjdGl2ZSBzY3JvbGwgYW5pbWF0aW9ucy5cclxuICogQHR5cGUge1dlYWtNYXA8V2luZG93fEVsZW1lbnQsIHsgZnJhbWU6IG51bWJlciwgY2FuY2VsOiAoKSA9PiB2b2lkIH0+fVxyXG4gKi9cclxuY29uc3QgYWN0aXZlQW5pbWF0aW9ucyA9IG5ldyBXZWFrTWFwKCk7XHJcblxyXG4vKipcclxuICogU21vb3RobHkgc2Nyb2xscyBhbiBlbGVtZW50IHRvIHRoZSBzcGVjaWZpZWQgcG9zaXRpb24uIFdoZW4gdGhlIGZpcnN0IGFyZ3VtZW50IGlzIG9taXR0ZWQsIHRoZSB3aW5kb3cgb2JqZWN0IGlzIHVzZWQuXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR8T2JqZWN0fSBlbGVtZW50XHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc11cclxuICogQHBhcmFtIHtudW1iZXJ8bnVsbH0gW29wdGlvbnMudG9wXVxyXG4gKiBAcGFyYW0ge251bWJlcnxudWxsfSBbb3B0aW9ucy5sZWZ0XVxyXG4gKiBAcGFyYW0ge251bWJlcn0gW29wdGlvbnMuZHVyYXRpb249MC4zNV1cclxuICogQHBhcmFtIHtzdHJpbmd8ZnVuY3Rpb24obnVtYmVyKTogbnVtYmVyfSBbb3B0aW9ucy5lYXNpbmc9J2Vhc2VPdXQnXVxyXG4gKiBAYXN5bmNcclxuICovXHJcbnVpLnNjcm9sbFRvID0gZnVuY3Rpb24gKGVsZW1lbnQsIG9wdGlvbnMpIHtcclxuICAgIGlmICghaXNTY3JvbGxhYmxlRWxlbWVudChlbGVtZW50KSkge1xyXG4gICAgICAgIG9wdGlvbnMgPSBlbGVtZW50IHx8IHt9O1xyXG4gICAgICAgIGVsZW1lbnQgPSB3aW5kb3c7XHJcbiAgICB9XHJcbiAgICBjb25zdCB7XHJcbiAgICAgICAgdG9wID0gbnVsbCxcclxuICAgICAgICBsZWZ0ID0gbnVsbCxcclxuICAgICAgICBkdXJhdGlvbiA9IDAuMzUsXHJcbiAgICAgICAgZWFzaW5nOiBlYXNpbmdPcCA9ICdlYXNlT3V0J1xyXG4gICAgfSA9IG9wdGlvbnM7XHJcblxyXG4gICAgY2FuY2VsU2Nyb2xsKGVsZW1lbnQpO1xyXG5cclxuICAgIGNvbnN0IGVhc2luZ0ZuID0gdHlwZW9mIGVhc2luZ09wID09PSAnZnVuY3Rpb24nID8gZWFzaW5nT3AgOiBlYXNpbmdbZWFzaW5nT3BdIHx8IGVhc2luZy5lYXNlT3V0O1xyXG5cclxuICAgIGNvbnN0IHN0YXJ0VG9wID0gZ2V0U2Nyb2xsVG9wKGVsZW1lbnQpO1xyXG4gICAgY29uc3Qgc3RhcnRMZWZ0ID0gZ2V0U2Nyb2xsTGVmdChlbGVtZW50KTtcclxuXHJcbiAgICBjb25zdCBlbmRUb3AgPSB0b3AgPz8gc3RhcnRUb3A7XHJcbiAgICBjb25zdCBlbmRMZWZ0ID0gbGVmdCA/PyBzdGFydExlZnQ7XHJcblxyXG4gICAgY29uc3QgZGVsdGFUb3AgPSBlbmRUb3AgLSBzdGFydFRvcDtcclxuICAgIGNvbnN0IGRlbHRhTGVmdCA9IGVuZExlZnQgLSBzdGFydExlZnQ7XHJcblxyXG4gICAgaWYgKGRlbHRhVG9wID09PSAwICYmIGRlbHRhTGVmdCA9PT0gMCkge1xyXG4gICAgICAgIHJldHVybiBQcm9taXNlLnJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICB9XHJcblxyXG4gICAgaWYgKGR1cmF0aW9uIDw9IDApIHtcclxuICAgICAgICBzZXRTY3JvbGwoZWxlbWVudCwgZW5kTGVmdCwgZW5kVG9wKTtcclxuICAgICAgICByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKHsgY29tcGxldGVkOiB0cnVlIH0pO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHN0YXJ0VGltZSA9IHBlcmZvcm1hbmNlLm5vdygpO1xyXG5cclxuICAgIHJldHVybiBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHtcclxuICAgICAgICBjb25zdCBhbmltYXRpb24gPSB7XHJcbiAgICAgICAgICAgIGNhbmNlbDogKCkgPT4gcmVzb2x2ZSh7IGNvbXBsZXRlZDogZmFsc2UgfSlcclxuICAgICAgICB9O1xyXG4gICAgICAgIGFjdGl2ZUFuaW1hdGlvbnMuc2V0KGVsZW1lbnQsIGFuaW1hdGlvbik7XHJcblxyXG4gICAgICAgIGNvbnN0IHRpY2sgPSBub3cgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBwcm9ncmVzcyA9IE1hdGgubWluKChub3cgLSBzdGFydFRpbWUpIC8gKGR1cmF0aW9uICogMTAwMCksIDEpO1xyXG4gICAgICAgICAgICBjb25zdCB2YWx1ZSA9IGVhc2luZ0ZuKHByb2dyZXNzKTtcclxuICAgICAgICAgICAgc2V0U2Nyb2xsKGVsZW1lbnQsIHN0YXJ0TGVmdCArIGRlbHRhTGVmdCAqIHZhbHVlLCBzdGFydFRvcCArIGRlbHRhVG9wICogdmFsdWUpO1xyXG4gICAgICAgICAgICBpZiAocHJvZ3Jlc3MgPCAxKSB7XHJcbiAgICAgICAgICAgICAgICBhbmltYXRpb24uZnJhbWUgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGljayk7XHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICBhY3RpdmVBbmltYXRpb25zLmRlbGV0ZShlbGVtZW50KTtcclxuICAgICAgICAgICAgICAgIHJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9O1xyXG4gICAgICAgIGFuaW1hdGlvbi5mcmFtZSA9IHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTtcclxuICAgIH0pO1xyXG59O1xyXG5cclxuLyoqXHJcbiAqIENhbmNlbHMgdGhlIGN1cnJlbnQgc2Nyb2xsIGFuaW1hdGlvbiBmb3IgYW4gZWxlbWVudC5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKi9cclxuZnVuY3Rpb24gY2FuY2VsU2Nyb2xsKGVsZW1lbnQpIHtcclxuICAgIGNvbnN0IGFuaW1hdGlvbiA9IGFjdGl2ZUFuaW1hdGlvbnMuZ2V0KGVsZW1lbnQpO1xyXG4gICAgaWYgKCFhbmltYXRpb24pIHtcclxuICAgICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBjYW5jZWxBbmltYXRpb25GcmFtZShhbmltYXRpb24uZnJhbWUpO1xyXG4gICAgYWN0aXZlQW5pbWF0aW9ucy5kZWxldGUoZWxlbWVudCk7XHJcbiAgICBhbmltYXRpb24uY2FuY2VsKCk7XHJcbn1cclxuXHJcbi8qKlxyXG4gKiBSZXR1cm5zIHdoZXRoZXIgdGhlIHZhbHVlIGNhbiBiZSB1c2VkIGFzIGEgc2Nyb2xsIHRhcmdldC5cclxuICogQHBhcmFtIHsqfSB2YWx1ZVxyXG4gKiBAcmV0dXJucyB7Ym9vbGVhbn1cclxuICovXHJcbmZ1bmN0aW9uIGlzU2Nyb2xsYWJsZUVsZW1lbnQodmFsdWUpIHtcclxuICAgIHJldHVybiB2YWx1ZSA9PT0gd2luZG93IHx8ICh2YWx1ZSAmJiB0eXBlb2YgdmFsdWUuc2Nyb2xsVG9wID09PSAnbnVtYmVyJyAmJiB0eXBlb2YgdmFsdWUuc2Nyb2xsTGVmdCA9PT0gJ251bWJlcicpO1xyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIGN1cnJlbnQgdmVydGljYWwgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEByZXR1cm5zIHtudW1iZXJ9XHJcbiAqL1xyXG5mdW5jdGlvbiBnZXRTY3JvbGxUb3AoZWxlbWVudCkge1xyXG4gICAgcmV0dXJuIGVsZW1lbnQgPT09IHdpbmRvdyA/IHdpbmRvdy5zY3JvbGxZIDogZWxlbWVudC5zY3JvbGxUb3A7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgY3VycmVudCBob3Jpem9udGFsIHNjcm9sbCBwb3NpdGlvbi5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKiBAcmV0dXJucyB7bnVtYmVyfVxyXG4gKi9cclxuZnVuY3Rpb24gZ2V0U2Nyb2xsTGVmdChlbGVtZW50KSB7XHJcbiAgICByZXR1cm4gZWxlbWVudCA9PT0gd2luZG93ID8gd2luZG93LnNjcm9sbFggOiBlbGVtZW50LnNjcm9sbExlZnQ7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogU2V0cyB0aGUgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEBwYXJhbSB7bnVtYmVyfSBsZWZ0XHJcbiAqIEBwYXJhbSB7bnVtYmVyfSB0b3BcclxuICovXHJcbmZ1bmN0aW9uIHNldFNjcm9sbChlbGVtZW50LCBsZWZ0LCB0b3ApIHtcclxuICAgIGlmIChlbGVtZW50ID09PSB3aW5kb3cpIHtcclxuICAgICAgICB3aW5kb3cuc2Nyb2xsVG8oeyBsZWZ0LCB0b3AsIGJlaGF2aW9yOiAnYXV0bycgfSk7XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgZWxlbWVudC5zY3JvbGxMZWZ0ID0gbGVmdDtcclxuICAgIGVsZW1lbnQuc2Nyb2xsVG9wID0gdG9wO1xyXG59XHJcblxyXG4vLyBFeHBvcnRcclxudWkuc2Nyb2xsVG87XG5cbi8vIFNlIGV4cG9uZSBsYSBpbnRlcmZheiBnbG9iYWwgXCJ1aVwiIGVuIGVsIGNvbnRleHRvIGRlbCBvYmpldG8gXCJ3aW5kb3dcIiBzaSBubyBleGlzdGUgcHJldmlhbWVudGUuXHJcbmlmICh3aW5kb3cgJiYgIXdpbmRvdy51aSkge1xyXG4gICAgd2luZG93LnVpID0gdWk7XHJcbn1cblxuZXhwb3J0IHsgdWkgYXMgZGVmYXVsdCB9O1xuLy8jIHNvdXJjZU1hcHBpbmdVUkw9ZGF0YTphcHBsaWNhdGlvbi9qc29uO2NoYXJzZXQ9dXRmLTg7YmFzZTY0LGV5SjJaWEp6YVc5dUlqb3pMQ0ptYVd4bElqb2lkV2t0YTJsMExtMXFjeUlzSW5OdmRYSmpaWE1pT2xzaUxpNHZZMjl5WlM1cWN5SXNJaTR1TDJGa1pDMXZibk12ZEc5bloyeGxMbXB6SWl3aUxpNHZkWFJwYkM5bFlYTnBibWN1YW5NaUxDSXVMaTloWkdRdGIyNXpMM05qY205c2JDMTBieTVxY3lJc0lpNHVMMmx1WkdWNExtcHpJbDBzSW5OdmRYSmpaWE5EYjI1MFpXNTBJanBiSW1WNGNHOXlkQ0JrWldaaGRXeDBJSHRjY2x4dVhISmNiaUFnSUNBdktpcGNjbHh1SUNBZ0lDQXFJRVp2Y21ObGN5QmhJSE41Ym1Ob2NtOXViM1Z6SUhKbFpteHZkeUJtYjNJZ2RHaGxJSE53WldOcFptbGxaQ0JsYkdWdFpXNTBjeTVjY2x4dUlDQWdJQ0FxSUVCd1lYSmhiU0I3TGk0dVJXeGxiV1Z1ZEgwZ1pXeGxiV1Z1ZEhNZ1JXeGxiV1Z1ZEhNZ2QyaHZjMlVnYkdGNWIzVjBJSE5vYjNWc1pDQmlaU0JtYkhWemFHVmtMbHh5WEc0Z0lDQWdJQ292WEhKY2JpQWdJQ0J5Wldac2IzYzZJR1oxYm1OMGFXOXVLQzR1TG1Wc1pXMWxiblJ6S1NCN1hISmNiaUFnSUNBZ0lDQWdabTl5SUNoamIyNXpkQ0JsYkNCdlppQmxiR1Z0Wlc1MGN5a2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQjJiMmxrSUNobGJDNXZabVp6WlhSWGFXUjBhQ0FySUdWc0xtOW1abk5sZEVobGFXZG9kQ2s3WEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzRnSUNBZ2ZWeHlYRzVjY2x4dWZUc2lMQ0pwYlhCdmNuUWdkV2tnWm5KdmJTQW5MaTR2WTI5eVpTYzdYSEpjYmx4eVhHNHZLaXBjY2x4dUlDb2dUV0Z3WVNCa1pTQmxiR1Z0Wlc1MGIzTWdaVzRnYjJOMWJIUmhZMm5EczI0Z2VTQmxiaUJsYzNCbGNtRWdaR1VnY21WamFXSnBjaUJsYkNCbGRtVnVkRzhnWENKMGNtRnVjMmwwYVc5dVpXNWtYQ0lnYzI5aWNtVWdiR0VnY0hKdmNHbGxaR0ZrSUZ3aWRtbHphV0pwYkdsMGVWd2lMbHh5WEc0Z0tpQkFkSGx3WlNCN1YyVmhhMDFoY0R4RmJHVnRaVzUwTENCbWRXNWpkR2x2Ymo1OVhISmNiaUFxSUVCamIyNXpkRnh5WEc0Z0tpOWNjbHh1WTI5dWMzUWdiV0Z3SUQwZ2JtVjNJRmRsWVd0TllYQW9LVHRjY2x4dVhISmNiaThxS2x4eVhHNGdLaUJEYjIxd2NuVmxZbUVnYzJrZ1ptbHVZV3hwZW1GeUlHeGhJSFJ5WVc1emFXTnB3N051SUhacGJtTjFiR0ZrWVNCaGJDQmxiR1Z0Wlc1MGJ5QmxjM0JsWTJsbWFXTmhaRzhnWlc0Z1pXd2daWFpsYm5SdklGd2lkSEpoYm5OcGRHbHZibVZ1WkZ3aUxseHlYRzRnS2lCQWNHRnlZVzBnZTFSeVlXNXphWFJwYjI1RmRtVnVkSDBnWlhabGJuUWdSWFpsYm5SdklHUmxJSFJ5WVc1emFXTnB3N051SUhKbFkybGlhV1J2TGx4eVhHNGdLaTljY2x4dVpHOWpkVzFsYm5RdVlXUmtSWFpsYm5STWFYTjBaVzVsY2lnbmRISmhibk5wZEdsdmJtVnVaQ2NzSUdWMlpXNTBJRDArSUh0Y2NseHVJQ0FnSUdOdmJuTjBJR1J2Ym1VZ1BTQnRZWEF1WjJWMEtHVjJaVzUwTG5SaGNtZGxkQ2s3WEhKY2JpQWdJQ0JwWmlBb1pHOXVaU0FtSmlCbGRtVnVkQzV3Y205d1pYSjBlVTVoYldVZ1BUMDlJQ2QyYVhOcFltbHNhWFI1SnlrZ2UxeHlYRzRnSUNBZ0lDQWdJRzFoY0M1a1pXeGxkR1VvWlhabGJuUXVkR0Z5WjJWMEtUdGNjbHh1SUNBZ0lDQWdJQ0JrYjI1bEtDazdYSEpjYmlBZ0lDQjlYSEpjYm4wc0lIUnlkV1VwTzF4eVhHNWNjbHh1WEhKY2JpOHFLbHh5WEc0Z0tpQlNaWFIxY201eklIUm9aU0J1WVcxbElHOW1JSFJvWlNCMGNtRnVjMmwwYVc5dUlHVm1abVZqZENCaGNIQnNhV1ZrSUhSdklHRnVJR1ZzWlcxbGJuUWdZbmtnWlhoMGNtRmpkR2x1WnlCMGFHVWdibUZ0WlNCbWNtOXRJSFJvWlNCbWFYSnpkQ0JqYkdGemN5QjNhWFJvSUhSb1pTQmNjbHh1SUNvZ1hDSm1lQzFjSWlCd2NtVm1hWGd1WEhKY2JpQXFJRUJ3WVhKaGJTQjdSV3hsYldWdWRIMGdaV3dnVTNCbFkybG1hV1ZrSUdWc1pXMWxiblF1SUZ4eVhHNGdLaUJBY21WMGRYSnVJSHR6ZEhKcGJtZDhiblZzYkgwZ1ZHaGxJRzVoYldVZ2IyWWdkR2hsSUhSeVlXNXphWFJwYjI0Z1pXWm1aV04wSUc5eUlHNTFiR3dnYVdZZ2JtOGdaV1ptWldOMElHbHpJR0Z3Y0d4cFpXUXVYSEpjYmlBcUwxeHlYRzVtZFc1amRHbHZiaUJsWm1abFkzUk9ZVzFsS0dWc0tTQjdYSEpjYmlBZ0lDQm1iM0lnS0dOdmJuTjBJRzVoYldVZ2IyWWdaV3d1WTJ4aGMzTk1hWE4wS1NCN1hISmNiaUFnSUNBZ0lDQWdhV1lnS0c1aGJXVXVjM1JoY25SelYybDBhQ2duWm5ndEp5a2dKaVlnSVc1aGJXVXVjM1JoY25SelYybDBhQ2duWm5ndExTY3BLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSEpsZEhWeWJpQnVZVzFsTG5Oc2FXTmxLRE1wTzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lIMWNjbHh1SUNBZ0lISmxkSFZ5YmlCdWRXeHNPMXh5WEc1OVhISmNibHh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRlJ2WjJkc1pTQjJhWE5wWW1sc2FYUjVJRzltSUdGdUlHVnNaVzFsYm5RZ1lua2dZV1JrYVc1bklHOXlJSEpsYlc5MmFXNW5JSFJvWlNCY0ltaHBaR1JsYmx3aUlHRjBkSEpwWW5WMFpTNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0RmJHVnRaVzUwZlNCbGJDQkJiaUJsYkdWdFpXNTBMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UySnZiMnhsWVc1OFQySnFaV04wZlNCYmMyaHZkMTBnU1c1a2FXTmhkR1Z6SUhkb1pYUm9aWElnZEc4Z2MyaHZkeUJ2Y2lCb2FXUmxJSFJvWlNCbGJHVnRaVzUwTGlCSlppQnViM1FnYzNCbFkybG1hV1ZrTENCMGFHVWdkbWx6YVdKcGJHbDBlU0JwYzF4eVhHNGdLaUJ6ZDJsMFkyaGxaQzRnU1c1emRHVmhaQ3dnZEdobElHWnZiR3h2ZDJsdVp5QnZjSFJwYjI1eklHTmhiaUJpWlNCemNHVmphV1pwWldRdVhISmNiaUFxSUVCd1lYSmhiU0I3VDJKcVpXTjBmU0JiYjNCMGFXOXVjMTBnVDNCMGFXOXVjeTVjY2x4dUlDb2dRSEJoY21GdElIdGliMjlzWldGdWZTQmJiM0IwYVc5dWN5NXphRzkzWFNCSmJtUnBZMkYwWlhNZ2QyaGxkR2hsY2lCMGJ5QnphRzkzSUc5eUlHaHBaR1VnZEdobElHVnNaVzFsYm5RdVhISmNiaUFxSUVCd1lYSmhiU0I3YzNSeWFXNW5mU0JiYjNCMGFXOXVjeTUwY21GdWMybDBhVzl1WFNCVWNtRnVjMmwwYVc5dUlHVm1abVZqZENCMGJ5QmhjSEJzZVNCMGJ5QjBhR1VnWld4bGJXVnVkQzVjY2x4dUlDb2dRSEJoY21GdElIdHVkVzFpWlhKOUlGdHZjSFJwYjI1ekxtUjFjbUYwYVc5dVhTQkVkWEpoZEdsdmJpQnZaaUIwYUdVZ2RISmhibk5wZEdsdmJpQnBiaUJ6WldOdmJtUnpMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UySnZiMnhsWVc1OUlGdHZjSFJwYjI1ekxuSmxkbVZ5YzJWZElFbHVaR2xqWVhSbGN5QjNhR1YwYUdWeUlIUnZJR0Z3Y0d4NUlIUm9aU0J5WlhabGNuTmxJRzF2WkdsbWFXVnlJSFJ2SUhSb1pTQjBjbUZ1YzJsMGFXOXVMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UySnZiMnhsWVc1OUlGdHZjSFJwYjI1ekxuSmxiVzkyWlYwZ1NXNWthV05oZEdWeklIZG9aWFJvWlhJZ2RHOGdjbVZ0YjNabElIUm9aU0JsYkdWdFpXNTBJR1p5YjIwZ2RHaGxJRVJQVFNCM2FHVnVJR2hwWkdsdVp5NWNjbHh1SUNvZ1FIQmhjbUZ0SUh0emRISnBibWQ5SUZ0dmNIUnBiMjV6TG5CelpYVmtiMTBnVUhObGRXUnZMV1ZzWlcxbGJuUWdkWE5sWkNCMGJ5QmphR1ZqYXlCMGFHVWdkSEpoYm5OcGRHbHZiaXdnYzNWamFDQmhjeUJjSWpvNlltVm1iM0psWENJZ2IzSWdYQ0k2T21GbWRHVnlYQ0l1WEhKY2JpQXFJRUJ3WVhKaGJTQjdZbTl2YkdWaGJuMGdXMjl3ZEdsdmJuTXVaR2x6Y0d4aGVVNXZibVU5ZEhKMVpWMGdTVzVrYVdOaGRHVnpJSGRvWlhSb1pYSWdkRzhnYzJWMElHUnBjM0JzWVhrZ2RHOGdYQ0p1YjI1bFhDSWdkMmhsYmlCb2FXUnBibWN1WEhKY2JpQXFJRUJoYzNsdVkxeHlYRzRnS2k5Y2NseHVkV2t1ZEc5bloyeGxJRDBnWm5WdVkzUnBiMjRnS0dWc0xDQnphRzkzTENCdmNIUnBiMjV6S1NCN1hISmNiaUFnSUNCeVpYUjFjbTRnYm1WM0lGQnliMjFwYzJVb2NtVnpiMngyWlNBOVBpQjdYSEpjYmlBZ0lDQWdJQ0FnTHk4Z1ZISmhkR0Z0YVdWdWRHOGdaR1VnY0dGeXc2RnRaWFJ5YjNNdVhISmNiaUFnSUNBZ0lDQWdhV1lnS0hSNWNHVnZaaUJ6YUc5M0lEMDlQU0FuYjJKcVpXTjBKeUFtSmlCemFHOTNJQ0U5UFNCdWRXeHNLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJRzl3ZEdsdmJuTWdQU0J6YUc5M08xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCemFHOTNJRDBnYjNCMGFXOXVjeTV6YUc5M08xeHlYRzRnSUNBZ0lDQWdJSDBnWld4elpTQjdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lHOXdkR2x2Ym5NZ1BTQnZjSFJwYjI1eklIeDhJSHQ5TzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1WEhKY2JpQWdJQ0FnSUNBZ0x5OGdVMlVnWkdWMFpYSnRhVzVoSUhOcElHMXZjM1J5WVhJZ2RTQnZZM1ZzZEdGeUlHVnNJR1ZzWlcxbGJuUnZMbHh5WEc0Z0lDQWdJQ0FnSUdsbUlDaHphRzkzSUQwOVBTQnVkV3hzSUh4OElITm9iM2NnUFQwOUlIVnVaR1ZtYVc1bFpDa2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnphRzkzSUQwZ1pXd3VhR2xrWkdWdU8xeHlYRzRnSUNBZ0lDQWdJSDBnWld4elpTQnBaaUFvYzJodmR5QTlQVDBnSVdWc0xtaHBaR1JsYmlrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCeVpYTnZiSFpsS0NrN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhKbGRIVnlianRjY2x4dUlDQWdJQ0FnSUNCOVhISmNibHh5WEc0Z0lDQWdJQ0FnSUM4dklGTnBJR1ZzSUdWc1pXMWxiblJ2SUdWemRNT2hJR1Z1SUdWemNHVnlZU0JrWlNCeVpXTnBZbWx5SUdWc0lHVjJaVzUwYnlCY0luUnlZVzV6YVhScGIyNWxibVJjSWlCelpTQmxiR2x0YVc1aElHeGhJR1Z1ZEhKaFpHRWdZMjl5Y21WemNHOXVaR2xsYm5SbExseHlYRzRnSUNBZ0lDQWdJRzFoY0M1a1pXeGxkR1VvWld3cE8xeHlYRzVjY2x4dUlDQWdJQ0FnSUNBdkx5QlRaU0JsZG1Gc3c3cGhJR3hoSUhSeVlXNXphV05wdzdOdUlHRWdjbVZoYkdsNllYSWdaWE53WldOcFptbGpZV1JoSUdWdUlHOXdZMmx2Ym1WeklHOGdiV1ZrYVdGdWRHVWdiR0VnWTJ4aGMyVWdaR1VnWldabFkzUnZJR0Z3YkdsallXUmhMbHh5WEc0Z0lDQWdJQ0FnSUdOdmJuTjBJR1ZtWm1WamRDQTlJR1ZtWm1WamRFNWhiV1VvWld3cE8xeHlYRzRnSUNBZ0lDQWdJR052Ym5OMElIUnlZVzV6YVhScGIyNGdQU0J2Y0hScGIyNXpMblJ5WVc1emFYUnBiMjRnZkh3Z1pXWm1aV04wTzF4eVhHNGdJQ0FnSUNBZ0lHbG1JQ2gwY21GdWMybDBhVzl1SUNFOVBTQmxabVpsWTNRcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2FXWWdLR1ZtWm1WamRDa2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWld3dVkyeGhjM05NYVhOMExuSmxiVzkyWlNoZ1puZ3RKSHRsWm1abFkzUjlZQ2s3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdhV1lnS0NGYkoyNXZibVVuTENBblkzVnpkRzl0SjEwdWFXNWpiSFZrWlhNb2RISmhibk5wZEdsdmJpa3BJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdJQ0FnSUdWc0xtTnNZWE56VEdsemRDNWhaR1FvWUdaNExTUjdkSEpoYm5OcGRHbHZibjFnS1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lDQWdJQ0JwWmlBb2IzQjBhVzl1Y3k1a2RYSmhkR2x2YmlrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCbGJDNXpkSGxzWlM1MGNtRnVjMmwwYVc5dVJIVnlZWFJwYjI0Z1BTQmdKSHR2Y0hScGIyNXpMbVIxY21GMGFXOXVmWE5nTzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lDQWdJQ0JsYkM1amJHRnpjMHhwYzNRdWRHOW5aMnhsS0NkbWVDMHRjbVYyWlhKelpTY3NJQ0VoYjNCMGFXOXVjeTV5WlhabGNuTmxLVHRjY2x4dVhISmNiaUFnSUNBZ0lDQWdMeThnVTJVZ1kyOXRjSEoxWldKaElHeGhJSEJ5YjNCcFpXUmhaQ0JjSW1ScGMzQnNZWGxjSWlCaGJDQjJhWE4xWVd4cGVtRnlJR1ZzSUdWc1pXMWxiblJ2TGx4eVhHNGdJQ0FnSUNBZ0lHbG1JQ2h6YUc5M0lDWW1JR1ZzTG5OMGVXeGxMbVJwYzNCc1lYa2dQVDA5SUNkdWIyNWxKeWtnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0JsYkM1emRIbHNaUzVrYVhOd2JHRjVJRDBnSnljN1hISmNiaUFnSUNBZ0lDQWdmVnh5WEc0Z0lDQWdJQ0FnSUM4dklGTmxJR1oxWlhKNllTQmxiQ0J5Wldac2IzY2daVzRnWTNWaGJIRjFhV1Z5SUdOaGMyOHVYSEpjYmlBZ0lDQWdJQ0FnWld3dWIyWm1jMlYwVjJsa2RHZ2dLeUJsYkM1dlptWnpaWFJJWldsbmFIUTdYSEpjYmx4eVhHNGdJQ0FnSUNBZ0lDOHZJRk5sSUdIRHNXRmtaU0J2SUdWc2FXMXBibUVnWld3Z1lYUnlhV0oxZEc4Z2FHbGtaR1Z1TGx4eVhHNGdJQ0FnSUNBZ0lHVnNMbWhwWkdSbGJpQTlJQ0Z6YUc5M08xeHlYRzVjY2x4dUlDQWdJQ0FnSUNBdkx5QlRhU0J6WlNCbGMzVERvU0IyYVhOMVlXeHBlbUZ1Wkc4Z1pXd2daV3hsYldWdWRHOHNJSE5sSUhKbGMzVmxiSFpsSUdScGNtVmpkR0Z0Wlc1MFpTQnNZU0J3Y205dFpYTmhMbHh5WEc0Z0lDQWdJQ0FnSUdsbUlDaHphRzkzS1NCN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhKbGMyOXNkbVVvS1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnY21WMGRYSnVPMXh5WEc0Z0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUNBZ0lDQXZMeUJGYmlCallYTnZJR1JsSUc5amRXeDBZV05wdzdOdUxDQnpaU0JsYzNCbGNtRWdjWFZsSUdacGJtRnNhV05sSUd4aElIUnlZVzV6YVdOcHc3TnVMbHh5WEc0Z0lDQWdJQ0FnSUdOdmJuTjBJR056SUQwZ2QybHVaRzkzTG1kbGRFTnZiWEIxZEdWa1UzUjViR1VvWld3c0lHOXdkR2x2Ym5NdWNITmxkV1J2S1R0Y2NseHVJQ0FnSUNBZ0lDQmpiMjV6ZENCa2IyNWxJRDBnS0NrZ1BUNGdlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnBaaUFvYjNCMGFXOXVjeTV5WlcxdmRtVXBJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdJQ0FnSUdWc0xuSmxiVzkyWlNncE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCOVhISmNiaUFnSUNBZ0lDQWdJQ0FnSUdsbUlDaHZjSFJwYjI1ekxtUnBjM0JzWVhsT2IyNWxJRDA5UFNCMWJtUmxabWx1WldRZ2ZId2diM0IwYVc5dWN5NWthWE53YkdGNVRtOXVaU2tnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1pXd3VjM1I1YkdVdVpHbHpjR3hoZVNBOUlDZHViMjVsSnp0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0J5WlhOdmJIWmxLQ2s3WEhKY2JpQWdJQ0FnSUNBZ2ZUdGNjbHh1SUNBZ0lDQWdJQ0F2THlCVFpTQmpiMjF3Y25WbFltRWdjMmtnYkdFZ2RISmhibk5wWTJuRHMyNGdZWEJzYVdOaElITnZZbkpsSUd4aElIQnliM0JwWldSaFpDQmNJblpwYzJsaWFXeHBkSGxjSWlCNUlITnBJR1ZzSUdWc1pXMWxiblJ2SUdWeklIWnBjMmxpYkdVc0lHVnVJR04xZVc4Z1hISmNiaUFnSUNBZ0lDQWdMeThnWTJGemJ5QnpaU0JsYzNCbGNtRWdaV3dnWlhabGJuUnZJRndpZEhKaGJuTnBkR2x2Ym1WdVpGd2lMbHh5WEc0Z0lDQWdJQ0FnSUdsbUlDZ3ZYRnhpS0dGc2JIeDJhWE5wWW1sc2FYUjVLVnhjWWk5cExuUmxjM1FvWTNNdVoyVjBVSEp2Y0dWeWRIbFdZV3gxWlNnbmRISmhibk5wZEdsdmJpMXdjbTl3WlhKMGVTY3BLU0FtSmx4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1kzTXVaMlYwVUhKdmNHVnlkSGxXWVd4MVpTZ25kbWx6YVdKcGJHbDBlU2NwSUQwOVBTQW5kbWx6YVdKc1pTY3BJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdiV0Z3TG5ObGRDaGxiQ3dnWkc5dVpTazdYSEpjYmlBZ0lDQWdJQ0FnZlNCbGJITmxJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdaRzl1WlNncE8xeHlYRzRnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJSDBwTzF4eVhHNTlPMXh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRU5vWldOcmN5QnBaaUJoYmlCbGJHVnRaVzUwSUdseklIWnBjMmxpYkdVZ1lua2dkbVZ5YVdaNWFXNW5JSFJvWlNCb2FXUmtaVzRnWVhSMGNtbGlkWFJsTGx4eVhHNGdLaUJBY0dGeVlXMGdlMFZzWlcxbGJuUjlJR1ZzSUZOd1pXTnBabWxsWkNCbGJHVnRaVzUwTGx4eVhHNGdLaUJBY21WMGRYSnVjeUI3WW05dmJHVmhibjBnVkhKMVpTQnBaaUIwYUdVZ1pXeGxiV1Z1ZENCcGN5QjJhWE5wWW14bExDQm1ZV3h6WlNCdmRHaGxjbmRwYzJVdVhISmNiaUFxTDF4eVhHNTFhUzVwYzFacGMybGliR1VnUFNCbWRXNWpkR2x2YmlBb1pXd3BJSHRjY2x4dUlDQWdJSEpsZEhWeWJpQWhaV3d1YUdsa1pHVnVPMXh5WEc1OVhISmNibHh5WEc1bGVIQnZjblFnWkdWbVlYVnNkQ0IxYVM1MGIyZG5iR1U3SWl3aVkyOXVjM1FnWldGemFXNW5JRDBnZTF4eVhHNWNjbHh1SUNBZ0lHeHBibVZoY2pvZ2RDQTlQaUIwTEZ4eVhHNWNjbHh1SUNBZ0lHVmhjMlZKYmpvZ2RDQTlQaUIwSUNvZ2RDQXFJSFFzWEhKY2JseHlYRzRnSUNBZ1pXRnpaVTkxZERvZ2RDQTlQaUF4SUMwZ1RXRjBhQzV3YjNjb01TQXRJSFFzSURNcExGeHlYRzVjY2x4dUlDQWdJR1ZoYzJWSmJrOTFkRG9nZENBOVBpQW9YSEpjYmlBZ0lDQWdJQ0FnZENBOElEQXVOVnh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQS9JRFFnS2lCMElDb2dkQ0FxSUhSY2NseHVJQ0FnSUNBZ0lDQWdJQ0FnT2lBeElDMGdUV0YwYUM1d2IzY29MVElnS2lCMElDc2dNaXdnTXlrZ0x5QXlYSEpjYmlBZ0lDQXBYSEpjYmx4eVhHNTlPMXh5WEc1Y2NseHVaWGh3YjNKMElHUmxabUYxYkhRZ1pXRnphVzVuTzF4eVhHNGlMQ0pwYlhCdmNuUWdkV2tnWm5KdmJTQW5MaTR2WTI5eVpTYzdYSEpjYm1sdGNHOXlkQ0JsWVhOcGJtY2dabkp2YlNBbkxpNHZkWFJwYkM5bFlYTnBibWN1YW5Nbk8xeHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlFRmpkR2wyWlNCelkzSnZiR3dnWVc1cGJXRjBhVzl1Y3k1Y2NseHVJQ29nUUhSNWNHVWdlMWRsWVd0TllYQThWMmx1Wkc5M2ZFVnNaVzFsYm5Rc0lIc2dabkpoYldVNklHNTFiV0psY2l3Z1kyRnVZMlZzT2lBb0tTQTlQaUIyYjJsa0lIMCtmVnh5WEc0Z0tpOWNjbHh1WTI5dWMzUWdZV04wYVhabFFXNXBiV0YwYVc5dWN5QTlJRzVsZHlCWFpXRnJUV0Z3S0NrN1hISmNibHh5WEc0dktpcGNjbHh1SUNvZ1UyMXZiM1JvYkhrZ2MyTnliMnhzY3lCaGJpQmxiR1Z0Wlc1MElIUnZJSFJvWlNCemNHVmphV1pwWldRZ2NHOXphWFJwYjI0dUlGZG9aVzRnZEdobElHWnBjbk4wSUdGeVozVnRaVzUwSUdseklHOXRhWFIwWldRc0lIUm9aU0IzYVc1a2IzY2diMkpxWldOMElHbHpJSFZ6WldRdVhISmNiaUFxSUVCd1lYSmhiU0I3VjJsdVpHOTNmRVZzWlcxbGJuUjhUMkpxWldOMGZTQmxiR1Z0Wlc1MFhISmNiaUFxSUVCd1lYSmhiU0I3VDJKcVpXTjBmU0JiYjNCMGFXOXVjMTFjY2x4dUlDb2dRSEJoY21GdElIdHVkVzFpWlhKOGJuVnNiSDBnVzI5d2RHbHZibk11ZEc5d1hWeHlYRzRnS2lCQWNHRnlZVzBnZTI1MWJXSmxjbnh1ZFd4c2ZTQmJiM0IwYVc5dWN5NXNaV1owWFZ4eVhHNGdLaUJBY0dGeVlXMGdlMjUxYldKbGNuMGdXMjl3ZEdsdmJuTXVaSFZ5WVhScGIyNDlNQzR6TlYxY2NseHVJQ29nUUhCaGNtRnRJSHR6ZEhKcGJtZDhablZ1WTNScGIyNG9iblZ0WW1WeUtUb2diblZ0WW1WeWZTQmJiM0IwYVc5dWN5NWxZWE5wYm1jOUoyVmhjMlZQZFhRblhWeHlYRzRnS2lCQVlYTjVibU5jY2x4dUlDb3ZYSEpjYm5WcExuTmpjbTlzYkZSdklEMGdablZ1WTNScGIyNGdLR1ZzWlcxbGJuUXNJRzl3ZEdsdmJuTXBJSHRjY2x4dUlDQWdJR2xtSUNnaGFYTlRZM0p2Ykd4aFlteGxSV3hsYldWdWRDaGxiR1Z0Wlc1MEtTa2dlMXh5WEc0Z0lDQWdJQ0FnSUc5d2RHbHZibk1nUFNCbGJHVnRaVzUwSUh4OElIdDlPMXh5WEc0Z0lDQWdJQ0FnSUdWc1pXMWxiblFnUFNCM2FXNWtiM2M3WEhKY2JpQWdJQ0I5WEhKY2JpQWdJQ0JqYjI1emRDQjdYSEpjYmlBZ0lDQWdJQ0FnZEc5d0lEMGdiblZzYkN4Y2NseHVJQ0FnSUNBZ0lDQnNaV1owSUQwZ2JuVnNiQ3hjY2x4dUlDQWdJQ0FnSUNCa2RYSmhkR2x2YmlBOUlEQXVNelVzWEhKY2JpQWdJQ0FnSUNBZ1pXRnphVzVuT2lCbFlYTnBibWRQY0NBOUlDZGxZWE5sVDNWMEoxeHlYRzRnSUNBZ2ZTQTlJRzl3ZEdsdmJuTTdYSEpjYmx4eVhHNGdJQ0FnWTJGdVkyVnNVMk55YjJ4c0tHVnNaVzFsYm5RcE8xeHlYRzVjY2x4dUlDQWdJR052Ym5OMElHVmhjMmx1WjBadUlEMGdkSGx3Wlc5bUlHVmhjMmx1WjA5d0lEMDlQU0FuWm5WdVkzUnBiMjRuSUQ4Z1pXRnphVzVuVDNBZ09pQmxZWE5wYm1kYlpXRnphVzVuVDNCZElIeDhJR1ZoYzJsdVp5NWxZWE5sVDNWME8xeHlYRzVjY2x4dUlDQWdJR052Ym5OMElITjBZWEowVkc5d0lEMGdaMlYwVTJOeWIyeHNWRzl3S0dWc1pXMWxiblFwTzF4eVhHNGdJQ0FnWTI5dWMzUWdjM1JoY25STVpXWjBJRDBnWjJWMFUyTnliMnhzVEdWbWRDaGxiR1Z0Wlc1MEtUdGNjbHh1WEhKY2JpQWdJQ0JqYjI1emRDQmxibVJVYjNBZ1BTQjBiM0FnUHo4Z2MzUmhjblJVYjNBN1hISmNiaUFnSUNCamIyNXpkQ0JsYm1STVpXWjBJRDBnYkdWbWRDQS9QeUJ6ZEdGeWRFeGxablE3WEhKY2JseHlYRzRnSUNBZ1kyOXVjM1FnWkdWc2RHRlViM0FnUFNCbGJtUlViM0FnTFNCemRHRnlkRlJ2Y0R0Y2NseHVJQ0FnSUdOdmJuTjBJR1JsYkhSaFRHVm1kQ0E5SUdWdVpFeGxablFnTFNCemRHRnlkRXhsWm5RN1hISmNibHh5WEc0Z0lDQWdhV1lnS0dSbGJIUmhWRzl3SUQwOVBTQXdJQ1ltSUdSbGJIUmhUR1ZtZENBOVBUMGdNQ2tnZTF4eVhHNGdJQ0FnSUNBZ0lISmxkSFZ5YmlCUWNtOXRhWE5sTG5KbGMyOXNkbVVvZXlCamIyMXdiR1YwWldRNklIUnlkV1VnZlNrN1hISmNiaUFnSUNCOVhISmNibHh5WEc0Z0lDQWdhV1lnS0dSMWNtRjBhVzl1SUR3OUlEQXBJSHRjY2x4dUlDQWdJQ0FnSUNCelpYUlRZM0p2Ykd3b1pXeGxiV1Z1ZEN3Z1pXNWtUR1ZtZEN3Z1pXNWtWRzl3S1R0Y2NseHVJQ0FnSUNBZ0lDQnlaWFIxY200Z1VISnZiV2x6WlM1eVpYTnZiSFpsS0hzZ1kyOXRjR3hsZEdWa09pQjBjblZsSUgwcE8xeHlYRzRnSUNBZ2ZWeHlYRzVjY2x4dUlDQWdJR052Ym5OMElITjBZWEowVkdsdFpTQTlJSEJsY21admNtMWhibU5sTG01dmR5Z3BPMXh5WEc1Y2NseHVJQ0FnSUhKbGRIVnliaUJ1WlhjZ1VISnZiV2x6WlNoeVpYTnZiSFpsSUQwK0lIdGNjbHh1SUNBZ0lDQWdJQ0JqYjI1emRDQmhibWx0WVhScGIyNGdQU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJR05oYm1ObGJEb2dLQ2tnUFQ0Z2NtVnpiMngyWlNoN0lHTnZiWEJzWlhSbFpEb2dabUZzYzJVZ2ZTbGNjbHh1SUNBZ0lDQWdJQ0I5TzF4eVhHNGdJQ0FnSUNBZ0lHRmpkR2wyWlVGdWFXMWhkR2x2Ym5NdWMyVjBLR1ZzWlcxbGJuUXNJR0Z1YVcxaGRHbHZiaWs3WEhKY2JseHlYRzRnSUNBZ0lDQWdJR052Ym5OMElIUnBZMnNnUFNCdWIzY2dQVDRnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0JqYjI1emRDQndjbTluY21WemN5QTlJRTFoZEdndWJXbHVLQ2h1YjNjZ0xTQnpkR0Z5ZEZScGJXVXBJQzhnS0dSMWNtRjBhVzl1SUNvZ01UQXdNQ2tzSURFcE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCamIyNXpkQ0IyWVd4MVpTQTlJR1ZoYzJsdVowWnVLSEJ5YjJkeVpYTnpLVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdjMlYwVTJOeWIyeHNLR1ZzWlcxbGJuUXNJSE4wWVhKMFRHVm1kQ0FySUdSbGJIUmhUR1ZtZENBcUlIWmhiSFZsTENCemRHRnlkRlJ2Y0NBcklHUmxiSFJoVkc5d0lDb2dkbUZzZFdVcE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCcFppQW9jSEp2WjNKbGMzTWdQQ0F4S1NCN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUNBZ0lDQmhibWx0WVhScGIyNHVabkpoYldVZ1BTQnlaWEYxWlhOMFFXNXBiV0YwYVc5dVJuSmhiV1VvZEdsamF5azdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lIMGdaV3h6WlNCN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUNBZ0lDQmhZM1JwZG1WQmJtbHRZWFJwYjI1ekxtUmxiR1YwWlNobGJHVnRaVzUwS1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ0lISmxjMjlzZG1Vb2V5QmpiMjF3YkdWMFpXUTZJSFJ5ZFdVZ2ZTazdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lDQWdJQ0I5TzF4eVhHNGdJQ0FnSUNBZ0lHRnVhVzFoZEdsdmJpNW1jbUZ0WlNBOUlISmxjWFZsYzNSQmJtbHRZWFJwYjI1R2NtRnRaU2gwYVdOcktUdGNjbHh1SUNBZ0lIMHBPMXh5WEc1OVhISmNibHh5WEc0dktpcGNjbHh1SUNvZ1EyRnVZMlZzY3lCMGFHVWdZM1Z5Y21WdWRDQnpZM0p2Ykd3Z1lXNXBiV0YwYVc5dUlHWnZjaUJoYmlCbGJHVnRaVzUwTGx4eVhHNGdLaUJBY0dGeVlXMGdlMWRwYm1SdmQzeEZiR1Z0Wlc1MGZTQmxiR1Z0Wlc1MFhISmNiaUFxTDF4eVhHNW1kVzVqZEdsdmJpQmpZVzVqWld4VFkzSnZiR3dvWld4bGJXVnVkQ2tnZTF4eVhHNGdJQ0FnWTI5dWMzUWdZVzVwYldGMGFXOXVJRDBnWVdOMGFYWmxRVzVwYldGMGFXOXVjeTVuWlhRb1pXeGxiV1Z1ZENrN1hISmNiaUFnSUNCcFppQW9JV0Z1YVcxaGRHbHZiaWtnZTF4eVhHNGdJQ0FnSUNBZ0lISmxkSFZ5Ymp0Y2NseHVJQ0FnSUgxY2NseHVJQ0FnSUdOaGJtTmxiRUZ1YVcxaGRHbHZia1p5WVcxbEtHRnVhVzFoZEdsdmJpNW1jbUZ0WlNrN1hISmNiaUFnSUNCaFkzUnBkbVZCYm1sdFlYUnBiMjV6TG1SbGJHVjBaU2hsYkdWdFpXNTBLVHRjY2x4dUlDQWdJR0Z1YVcxaGRHbHZiaTVqWVc1alpXd29LVHRjY2x4dWZWeHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlGSmxkSFZ5Ym5NZ2QyaGxkR2hsY2lCMGFHVWdkbUZzZFdVZ1kyRnVJR0psSUhWelpXUWdZWE1nWVNCelkzSnZiR3dnZEdGeVoyVjBMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2V5cDlJSFpoYkhWbFhISmNiaUFxSUVCeVpYUjFjbTV6SUh0aWIyOXNaV0Z1ZlZ4eVhHNGdLaTljY2x4dVpuVnVZM1JwYjI0Z2FYTlRZM0p2Ykd4aFlteGxSV3hsYldWdWRDaDJZV3gxWlNrZ2UxeHlYRzRnSUNBZ2NtVjBkWEp1SUhaaGJIVmxJRDA5UFNCM2FXNWtiM2NnZkh3Z0tIWmhiSFZsSUNZbUlIUjVjR1Z2WmlCMllXeDFaUzV6WTNKdmJHeFViM0FnUFQwOUlDZHVkVzFpWlhJbklDWW1JSFI1Y0dWdlppQjJZV3gxWlM1elkzSnZiR3hNWldaMElEMDlQU0FuYm5WdFltVnlKeWs3WEhKY2JuMWNjbHh1WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVW1WMGRYSnVjeUIwYUdVZ1kzVnljbVZ1ZENCMlpYSjBhV05oYkNCelkzSnZiR3dnY0c5emFYUnBiMjR1WEhKY2JpQXFJRUJ3WVhKaGJTQjdWMmx1Wkc5M2ZFVnNaVzFsYm5SOUlHVnNaVzFsYm5SY2NseHVJQ29nUUhKbGRIVnlibk1nZTI1MWJXSmxjbjFjY2x4dUlDb3ZYSEpjYm1aMWJtTjBhVzl1SUdkbGRGTmpjbTlzYkZSdmNDaGxiR1Z0Wlc1MEtTQjdYSEpjYmlBZ0lDQnlaWFIxY200Z1pXeGxiV1Z1ZENBOVBUMGdkMmx1Wkc5M0lEOGdkMmx1Wkc5M0xuTmpjbTlzYkZrZ09pQmxiR1Z0Wlc1MExuTmpjbTlzYkZSdmNEdGNjbHh1ZlZ4eVhHNWNjbHh1WEhKY2JpOHFLbHh5WEc0Z0tpQlNaWFIxY201eklIUm9aU0JqZFhKeVpXNTBJR2h2Y21sNmIyNTBZV3dnYzJOeWIyeHNJSEJ2YzJsMGFXOXVMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZlNCbGJHVnRaVzUwWEhKY2JpQXFJRUJ5WlhSMWNtNXpJSHR1ZFcxaVpYSjlYSEpjYmlBcUwxeHlYRzVtZFc1amRHbHZiaUJuWlhSVFkzSnZiR3hNWldaMEtHVnNaVzFsYm5RcElIdGNjbHh1SUNBZ0lISmxkSFZ5YmlCbGJHVnRaVzUwSUQwOVBTQjNhVzVrYjNjZ1B5QjNhVzVrYjNjdWMyTnliMnhzV0NBNklHVnNaVzFsYm5RdWMyTnliMnhzVEdWbWREdGNjbHh1ZlZ4eVhHNWNjbHh1WEhKY2JpOHFLbHh5WEc0Z0tpQlRaWFJ6SUhSb1pTQnpZM0p2Ykd3Z2NHOXphWFJwYjI0dVhISmNiaUFxSUVCd1lYSmhiU0I3VjJsdVpHOTNmRVZzWlcxbGJuUjlJR1ZzWlcxbGJuUmNjbHh1SUNvZ1FIQmhjbUZ0SUh0dWRXMWlaWEo5SUd4bFpuUmNjbHh1SUNvZ1FIQmhjbUZ0SUh0dWRXMWlaWEo5SUhSdmNGeHlYRzRnS2k5Y2NseHVablZ1WTNScGIyNGdjMlYwVTJOeWIyeHNLR1ZzWlcxbGJuUXNJR3hsWm5Rc0lIUnZjQ2tnZTF4eVhHNGdJQ0FnYVdZZ0tHVnNaVzFsYm5RZ1BUMDlJSGRwYm1SdmR5a2dlMXh5WEc0Z0lDQWdJQ0FnSUhkcGJtUnZkeTV6WTNKdmJHeFVieWg3SUd4bFpuUXNJSFJ2Y0N3Z1ltVm9ZWFpwYjNJNklDZGhkWFJ2SnlCOUtUdGNjbHh1SUNBZ0lDQWdJQ0J5WlhSMWNtNDdYSEpjYmlBZ0lDQjlYSEpjYmlBZ0lDQmxiR1Z0Wlc1MExuTmpjbTlzYkV4bFpuUWdQU0JzWldaME8xeHlYRzRnSUNBZ1pXeGxiV1Z1ZEM1elkzSnZiR3hVYjNBZ1BTQjBiM0E3WEhKY2JuMWNjbHh1WEhKY2JpOHZJRVY0Y0c5eWRGeHlYRzVsZUhCdmNuUWdaR1ZtWVhWc2RDQjFhUzV6WTNKdmJHeFVienRjY2x4dUlpd2lhVzF3YjNKMElIVnBJR1p5YjIwZ0p5NHZZMjl5WlNjN1hISmNibHh5WEc0dkx5QkJaR1F0YjI1elhISmNibWx0Y0c5eWRDQW5MaTloWkdRdGIyNXpMM1J2WjJkc1pTYzdYSEpjYm1sdGNHOXlkQ0FuTGk5aFpHUXRiMjV6TDNOamNtOXNiQzEwYnljN1hISmNibHh5WEc0dkx5QkZlSEJ2Y25SY2NseHVaWGh3YjNKMElHUmxabUYxYkhRZ2RXazdYSEpjYmx4eVhHNHZMeUJUWlNCbGVIQnZibVVnYkdFZ2FXNTBaWEptWVhvZ1oyeHZZbUZzSUZ3aWRXbGNJaUJsYmlCbGJDQmpiMjUwWlhoMGJ5QmtaV3dnYjJKcVpYUnZJRndpZDJsdVpHOTNYQ0lnYzJrZ2JtOGdaWGhwYzNSbElIQnlaWFpwWVcxbGJuUmxMbHh5WEc1cFppQW9kMmx1Wkc5M0lDWW1JQ0YzYVc1a2IzY3VkV2twSUh0Y2NseHVJQ0FnSUhkcGJtUnZkeTUxYVNBOUlIVnBPMXh5WEc1OVhISmNiaUpkTENKdVlXMWxjeUk2VzEwc0ltMWhjSEJwYm1keklqb2lRVUZCUVN4VFFVRmxPMEZCUTJZN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTEVsQlFVa3NUVUZCVFN4RlFVRkZMRk5CUVZNc1IwRkJSeXhSUVVGUkxFVkJRVVU3UVVGRGJFTXNVVUZCVVN4TFFVRkxMRTFCUVUwc1JVRkJSU3hKUVVGSkxGRkJRVkVzUlVGQlJUdEJRVU51UXl4WlFVRlpMRTFCUVUwc1JVRkJSU3hEUVVGRExGZEJRVmNzUjBGQlJ5eEZRVUZGTEVOQlFVTXNXVUZCV1N4RFFVRkRMRU5CUVVNN1FVRkRjRVFzVVVGQlVTeERRVUZETzBGQlExUXNTVUZCU1N4RFFVRkRPMEZCUTB3N1FVRkRRU3hEUVVGRE96dEJRMVpFTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hOUVVGTkxFZEJRVWNzUjBGQlJ5eEpRVUZKTEU5QlFVOHNSVUZCUlN4RFFVRkRPMEZCUXpGQ08wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVN4UlFVRlJMRU5CUVVNc1owSkJRV2RDTEVOQlFVTXNaVUZCWlN4RlFVRkZMRXRCUVVzc1NVRkJTVHRCUVVOd1JDeEpRVUZKTEUxQlFVMHNTVUZCU1N4SFFVRkhMRWRCUVVjc1EwRkJReXhIUVVGSExFTkJRVU1zUzBGQlN5eERRVUZETEUxQlFVMHNRMEZCUXl4RFFVRkRPMEZCUTNaRExFbEJRVWtzU1VGQlNTeEpRVUZKTEVsQlFVa3NTMEZCU3l4RFFVRkRMRmxCUVZrc1MwRkJTeXhaUVVGWkxFVkJRVVU3UVVGRGNrUXNVVUZCVVN4SFFVRkhMRU5CUVVNc1RVRkJUU3hEUVVGRExFdEJRVXNzUTBGQlF5eE5RVUZOTEVOQlFVTXNRMEZCUXp0QlFVTnFReXhSUVVGUkxFbEJRVWtzUlVGQlJTeERRVUZETzBGQlEyWXNTVUZCU1N4RFFVRkRPMEZCUTB3c1EwRkJReXhGUVVGRkxFbEJRVWtzUTBGQlF5eERRVUZETzBGQlExUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTEZOQlFWTXNWVUZCVlN4RFFVRkRMRVZCUVVVc1JVRkJSVHRCUVVONFFpeEpRVUZKTEV0QlFVc3NUVUZCVFN4SlFVRkpMRWxCUVVrc1JVRkJSU3hEUVVGRExGTkJRVk1zUlVGQlJUdEJRVU55UXl4UlFVRlJMRWxCUVVrc1NVRkJTU3hEUVVGRExGVkJRVlVzUTBGQlF5eExRVUZMTEVOQlFVTXNTVUZCU1N4RFFVRkRMRWxCUVVrc1EwRkJReXhWUVVGVkxFTkJRVU1zVFVGQlRTeERRVUZETEVWQlFVVTdRVUZEYUVVc1dVRkJXU3hQUVVGUExFbEJRVWtzUTBGQlF5eExRVUZMTEVOQlFVTXNRMEZCUXl4RFFVRkRMRU5CUVVNN1FVRkRha01zVVVGQlVTeERRVUZETzBGQlExUXNTVUZCU1N4RFFVRkRPMEZCUTB3c1NVRkJTU3hQUVVGUExFbEJRVWtzUTBGQlF6dEJRVU5vUWl4RFFVRkRPMEZCUTBRN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRVZCUVVVc1EwRkJReXhOUVVGTkxFZEJRVWNzVlVGQlZTeEZRVUZGTEVWQlFVVXNTVUZCU1N4RlFVRkZMRTlCUVU4c1JVRkJSVHRCUVVONlF5eEpRVUZKTEU5QlFVOHNTVUZCU1N4UFFVRlBMRU5CUVVNc1QwRkJUeXhKUVVGSk8wRkJRMnhETzBGQlEwRXNVVUZCVVN4SlFVRkpMRTlCUVU4c1NVRkJTU3hMUVVGTExGRkJRVkVzU1VGQlNTeEpRVUZKTEV0QlFVc3NTVUZCU1N4RlFVRkZPMEZCUTNaRUxGbEJRVmtzVDBGQlR5eEhRVUZITEVsQlFVa3NRMEZCUXp0QlFVTXpRaXhaUVVGWkxFbEJRVWtzUjBGQlJ5eFBRVUZQTEVOQlFVTXNTVUZCU1N4RFFVRkRPMEZCUTJoRExGRkJRVkVzUTBGQlF5eE5RVUZOTzBGQlEyWXNXVUZCV1N4UFFVRlBMRWRCUVVjc1QwRkJUeXhKUVVGSkxFVkJRVVVzUTBGQlF6dEJRVU53UXl4UlFVRlJMRU5CUVVNN1FVRkRWRHRCUVVOQk8wRkJRMEVzVVVGQlVTeEpRVUZKTEVsQlFVa3NTMEZCU3l4SlFVRkpMRWxCUVVrc1NVRkJTU3hMUVVGTExGTkJRVk1zUlVGQlJUdEJRVU5xUkN4WlFVRlpMRWxCUVVrc1IwRkJSeXhGUVVGRkxFTkJRVU1zVFVGQlRTeERRVUZETzBGQlF6ZENMRkZCUVZFc1EwRkJReXhOUVVGTkxFbEJRVWtzU1VGQlNTeExRVUZMTEVOQlFVTXNSVUZCUlN4RFFVRkRMRTFCUVUwc1JVRkJSVHRCUVVONFF5eFpRVUZaTEU5QlFVOHNSVUZCUlN4RFFVRkRPMEZCUTNSQ0xGbEJRVmtzVDBGQlR6dEJRVU51UWl4UlFVRlJMRU5CUVVNN1FVRkRWRHRCUVVOQk8wRkJRMEVzVVVGQlVTeEhRVUZITEVOQlFVTXNUVUZCVFN4RFFVRkRMRVZCUVVVc1EwRkJReXhEUVVGRE8wRkJRM1pDTzBGQlEwRTdRVUZEUVN4UlFVRlJMRTFCUVUwc1RVRkJUU3hIUVVGSExGVkJRVlVzUTBGQlF5eEZRVUZGTEVOQlFVTXNRMEZCUXp0QlFVTjBReXhSUVVGUkxFMUJRVTBzVlVGQlZTeEhRVUZITEU5QlFVOHNRMEZCUXl4VlFVRlZMRWxCUVVrc1RVRkJUU3hEUVVGRE8wRkJRM2hFTEZGQlFWRXNTVUZCU1N4VlFVRlZMRXRCUVVzc1RVRkJUU3hGUVVGRk8wRkJRMjVETEZsQlFWa3NTVUZCU1N4TlFVRk5MRVZCUVVVN1FVRkRlRUlzWjBKQlFXZENMRVZCUVVVc1EwRkJReXhUUVVGVExFTkJRVU1zVFVGQlRTeERRVUZETEVOQlFVTXNSMEZCUnl4RlFVRkZMRTFCUVUwc1EwRkJReXhEUVVGRExFTkJRVU1zUTBGQlF6dEJRVU53UkN4WlFVRlpMRU5CUVVNN1FVRkRZaXhaUVVGWkxFbEJRVWtzUTBGQlF5eERRVUZETEUxQlFVMHNSVUZCUlN4UlFVRlJMRU5CUVVNc1EwRkJReXhSUVVGUkxFTkJRVU1zVlVGQlZTeERRVUZETEVWQlFVVTdRVUZETVVRc1owSkJRV2RDTEVWQlFVVXNRMEZCUXl4VFFVRlRMRU5CUVVNc1IwRkJSeXhEUVVGRExFTkJRVU1zUjBGQlJ5eEZRVUZGTEZWQlFWVXNRMEZCUXl4RFFVRkRMRU5CUVVNc1EwRkJRenRCUVVOeVJDeFpRVUZaTEVOQlFVTTdRVUZEWWl4UlFVRlJMRU5CUVVNN1FVRkRWQ3hSUVVGUkxFbEJRVWtzVDBGQlR5eERRVUZETEZGQlFWRXNSVUZCUlR0QlFVTTVRaXhaUVVGWkxFVkJRVVVzUTBGQlF5eExRVUZMTEVOQlFVTXNhMEpCUVd0Q0xFZEJRVWNzUTBGQlF5eEZRVUZGTEU5QlFVOHNRMEZCUXl4UlFVRlJMRU5CUVVNc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRGFrVXNVVUZCVVN4RFFVRkRPMEZCUTFRc1VVRkJVU3hGUVVGRkxFTkJRVU1zVTBGQlV5eERRVUZETEUxQlFVMHNRMEZCUXl4aFFVRmhMRVZCUVVVc1EwRkJReXhEUVVGRExFOUJRVThzUTBGQlF5eFBRVUZQTEVOQlFVTXNRMEZCUXp0QlFVTTVSRHRCUVVOQk8wRkJRMEVzVVVGQlVTeEpRVUZKTEVsQlFVa3NTVUZCU1N4RlFVRkZMRU5CUVVNc1MwRkJTeXhEUVVGRExFOUJRVThzUzBGQlN5eE5RVUZOTEVWQlFVVTdRVUZEYWtRc1dVRkJXU3hGUVVGRkxFTkJRVU1zUzBGQlN5eERRVUZETEU5QlFVOHNSMEZCUnl4RlFVRkZMRU5CUVVNN1FVRkRiRU1zVVVGQlVTeERRVUZETzBGQlExUTdRVUZEUVN4UlFVRlJMRVZCUVVVc1EwRkJReXhYUVVGWExFZEJRVWNzUlVGQlJTeERRVUZETEZsQlFWa3NRMEZCUXp0QlFVTjZRenRCUVVOQk8wRkJRMEVzVVVGQlVTeEZRVUZGTEVOQlFVTXNUVUZCVFN4SFFVRkhMRU5CUVVNc1NVRkJTU3hEUVVGRE8wRkJRekZDTzBGQlEwRTdRVUZEUVN4UlFVRlJMRWxCUVVrc1NVRkJTU3hGUVVGRk8wRkJRMnhDTEZsQlFWa3NUMEZCVHl4RlFVRkZMRU5CUVVNN1FVRkRkRUlzV1VGQldTeFBRVUZQTzBGQlEyNUNMRkZCUVZFc1EwRkJRenRCUVVOVU8wRkJRMEVzVVVGQlVTeE5RVUZOTEVWQlFVVXNSMEZCUnl4TlFVRk5MRU5CUVVNc1owSkJRV2RDTEVOQlFVTXNSVUZCUlN4RlFVRkZMRTlCUVU4c1EwRkJReXhOUVVGTkxFTkJRVU1zUTBGQlF6dEJRVU12UkN4UlFVRlJMRTFCUVUwc1NVRkJTU3hIUVVGSExFMUJRVTA3UVVGRE0wSXNXVUZCV1N4SlFVRkpMRTlCUVU4c1EwRkJReXhOUVVGTkxFVkJRVVU3UVVGRGFFTXNaMEpCUVdkQ0xFVkJRVVVzUTBGQlF5eE5RVUZOTEVWQlFVVXNRMEZCUXp0QlFVTTFRaXhaUVVGWkxFTkJRVU03UVVGRFlpeFpRVUZaTEVsQlFVa3NUMEZCVHl4RFFVRkRMRmRCUVZjc1MwRkJTeXhUUVVGVExFbEJRVWtzVDBGQlR5eERRVUZETEZkQlFWY3NSVUZCUlR0QlFVTXhSU3huUWtGQlowSXNSVUZCUlN4RFFVRkRMRXRCUVVzc1EwRkJReXhQUVVGUExFZEJRVWNzVFVGQlRTeERRVUZETzBGQlF6RkRMRmxCUVZrc1EwRkJRenRCUVVOaUxGbEJRVmtzVDBGQlR5eEZRVUZGTEVOQlFVTTdRVUZEZEVJc1VVRkJVU3hEUVVGRExFTkJRVU03UVVGRFZqdEJRVU5CTzBGQlEwRXNVVUZCVVN4SlFVRkpMSFZDUVVGMVFpeERRVUZETEVsQlFVa3NRMEZCUXl4RlFVRkZMRU5CUVVNc1owSkJRV2RDTEVOQlFVTXNjVUpCUVhGQ0xFTkJRVU1zUTBGQlF6dEJRVU53Uml4blFrRkJaMElzUlVGQlJTeERRVUZETEdkQ1FVRm5RaXhEUVVGRExGbEJRVmtzUTBGQlF5eExRVUZMTEZOQlFWTXNSVUZCUlR0QlFVTnFSU3haUVVGWkxFZEJRVWNzUTBGQlF5eEhRVUZITEVOQlFVTXNSVUZCUlN4RlFVRkZMRWxCUVVrc1EwRkJReXhEUVVGRE8wRkJRemxDTEZGQlFWRXNRMEZCUXl4TlFVRk5PMEZCUTJZc1dVRkJXU3hKUVVGSkxFVkJRVVVzUTBGQlF6dEJRVU51UWl4UlFVRlJMRU5CUVVNN1FVRkRWQ3hKUVVGSkxFTkJRVU1zUTBGQlF5eERRVUZETzBGQlExQXNRMEZCUXl4RFFVRkRPMEZCUTBZN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNSVUZCUlN4RFFVRkRMRk5CUVZNc1IwRkJSeXhWUVVGVkxFVkJRVVVzUlVGQlJUdEJRVU0zUWl4SlFVRkpMRTlCUVU4c1EwRkJReXhGUVVGRkxFTkJRVU1zVFVGQlRTeERRVUZETzBGQlEzUkNMRVZCUVVNN1FVRkRSRHRCUVVObExFVkJRVVVzUTBGQlF5eE5RVUZOT3p0QlEzaEplRUlzVFVGQlRTeE5RVUZOTEVkQlFVYzdRVUZEWmp0QlFVTkJMRWxCUVVrc1RVRkJUU3hGUVVGRkxFTkJRVU1zU1VGQlNTeERRVUZETzBGQlEyeENPMEZCUTBFc1NVRkJTU3hOUVVGTkxFVkJRVVVzUTBGQlF5eEpRVUZKTEVOQlFVTXNSMEZCUnl4RFFVRkRMRWRCUVVjc1EwRkJRenRCUVVNeFFqdEJRVU5CTEVsQlFVa3NUMEZCVHl4RlFVRkZMRU5CUVVNc1NVRkJTU3hEUVVGRExFZEJRVWNzU1VGQlNTeERRVUZETEVkQlFVY3NRMEZCUXl4RFFVRkRMRWRCUVVjc1EwRkJReXhGUVVGRkxFTkJRVU1zUTBGQlF6dEJRVU40UXp0QlFVTkJMRWxCUVVrc1UwRkJVeXhGUVVGRkxFTkJRVU03UVVGRGFFSXNVVUZCVVN4RFFVRkRMRWRCUVVjc1IwRkJSenRCUVVObUxHTkJRV01zUTBGQlF5eEhRVUZITEVOQlFVTXNSMEZCUnl4RFFVRkRMRWRCUVVjc1EwRkJRenRCUVVNelFpeGpRVUZqTEVOQlFVTXNSMEZCUnl4SlFVRkpMRU5CUVVNc1IwRkJSeXhEUVVGRExFVkJRVVVzUjBGQlJ5eERRVUZETEVkQlFVY3NRMEZCUXl4RlFVRkZMRU5CUVVNc1EwRkJReXhIUVVGSExFTkJRVU03UVVGRE4wTXNTMEZCU3p0QlFVTk1PMEZCUTBFc1EwRkJRenM3UVVOWVJEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRTFCUVUwc1owSkJRV2RDTEVkQlFVY3NTVUZCU1N4UFFVRlBMRVZCUVVVc1EwRkJRenRCUVVOMlF6dEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNSVUZCUlN4RFFVRkRMRkZCUVZFc1IwRkJSeXhWUVVGVkxFOUJRVThzUlVGQlJTeFBRVUZQTEVWQlFVVTdRVUZETVVNc1NVRkJTU3hKUVVGSkxFTkJRVU1zYlVKQlFXMUNMRU5CUVVNc1QwRkJUeXhEUVVGRExFVkJRVVU3UVVGRGRrTXNVVUZCVVN4UFFVRlBMRWRCUVVjc1QwRkJUeXhKUVVGSkxFVkJRVVVzUTBGQlF6dEJRVU5vUXl4UlFVRlJMRTlCUVU4c1IwRkJSeXhOUVVGTkxFTkJRVU03UVVGRGVrSXNTVUZCU1N4RFFVRkRPMEZCUTB3c1NVRkJTU3hOUVVGTk8wRkJRMVlzVVVGQlVTeEhRVUZITEVkQlFVY3NTVUZCU1R0QlFVTnNRaXhSUVVGUkxFbEJRVWtzUjBGQlJ5eEpRVUZKTzBGQlEyNUNMRkZCUVZFc1VVRkJVU3hIUVVGSExFbEJRVWs3UVVGRGRrSXNVVUZCVVN4TlFVRk5MRVZCUVVVc1VVRkJVU3hIUVVGSExGTkJRVk03UVVGRGNFTXNTMEZCU3l4SFFVRkhMRTlCUVU4c1EwRkJRenRCUVVOb1FqdEJRVU5CTEVsQlFVa3NXVUZCV1N4RFFVRkRMRTlCUVU4c1EwRkJReXhEUVVGRE8wRkJRekZDTzBGQlEwRXNTVUZCU1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhQUVVGUExGRkJRVkVzUzBGQlN5eFZRVUZWTEVkQlFVY3NVVUZCVVN4SFFVRkhMRTFCUVUwc1EwRkJReXhSUVVGUkxFTkJRVU1zU1VGQlNTeE5RVUZOTEVOQlFVTXNUMEZCVHl4RFFVRkRPMEZCUTNCSE8wRkJRMEVzU1VGQlNTeE5RVUZOTEZGQlFWRXNSMEZCUnl4WlFVRlpMRU5CUVVNc1QwRkJUeXhEUVVGRExFTkJRVU03UVVGRE0wTXNTVUZCU1N4TlFVRk5MRk5CUVZNc1IwRkJSeXhoUVVGaExFTkJRVU1zVDBGQlR5eERRVUZETEVOQlFVTTdRVUZETjBNN1FVRkRRU3hKUVVGSkxFMUJRVTBzVFVGQlRTeEhRVUZITEVkQlFVY3NTVUZCU1N4UlFVRlJMRU5CUVVNN1FVRkRia01zU1VGQlNTeE5RVUZOTEU5QlFVOHNSMEZCUnl4SlFVRkpMRWxCUVVrc1UwRkJVeXhEUVVGRE8wRkJRM1JETzBGQlEwRXNTVUZCU1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhOUVVGTkxFZEJRVWNzVVVGQlVTeERRVUZETzBGQlEzWkRMRWxCUVVrc1RVRkJUU3hUUVVGVExFZEJRVWNzVDBGQlR5eEhRVUZITEZOQlFWTXNRMEZCUXp0QlFVTXhRenRCUVVOQkxFbEJRVWtzU1VGQlNTeFJRVUZSTEV0QlFVc3NRMEZCUXl4SlFVRkpMRk5CUVZNc1MwRkJTeXhEUVVGRExFVkJRVVU3UVVGRE0wTXNVVUZCVVN4UFFVRlBMRTlCUVU4c1EwRkJReXhQUVVGUExFTkJRVU1zUlVGQlJTeFRRVUZUTEVWQlFVVXNTVUZCU1N4RlFVRkZMRU5CUVVNc1EwRkJRenRCUVVOd1JDeEpRVUZKTEVOQlFVTTdRVUZEVER0QlFVTkJMRWxCUVVrc1NVRkJTU3hSUVVGUkxFbEJRVWtzUTBGQlF5eEZRVUZGTzBGQlEzWkNMRkZCUVZFc1UwRkJVeXhEUVVGRExFOUJRVThzUlVGQlJTeFBRVUZQTEVWQlFVVXNUVUZCVFN4RFFVRkRMRU5CUVVNN1FVRkROVU1zVVVGQlVTeFBRVUZQTEU5QlFVOHNRMEZCUXl4UFFVRlBMRU5CUVVNc1JVRkJSU3hUUVVGVExFVkJRVVVzU1VGQlNTeEZRVUZGTEVOQlFVTXNRMEZCUXp0QlFVTndSQ3hKUVVGSkxFTkJRVU03UVVGRFREdEJRVU5CTEVsQlFVa3NUVUZCVFN4VFFVRlRMRWRCUVVjc1YwRkJWeXhEUVVGRExFZEJRVWNzUlVGQlJTeERRVUZETzBGQlEzaERPMEZCUTBFc1NVRkJTU3hQUVVGUExFbEJRVWtzVDBGQlR5eERRVUZETEU5QlFVOHNTVUZCU1R0QlFVTnNReXhSUVVGUkxFMUJRVTBzVTBGQlV5eEhRVUZITzBGQlF6RkNMRmxCUVZrc1RVRkJUU3hGUVVGRkxFMUJRVTBzVDBGQlR5eERRVUZETEVWQlFVVXNVMEZCVXl4RlFVRkZMRXRCUVVzc1JVRkJSU3hEUVVGRE8wRkJRM1pFTEZOQlFWTXNRMEZCUXp0QlFVTldMRkZCUVZFc1owSkJRV2RDTEVOQlFVTXNSMEZCUnl4RFFVRkRMRTlCUVU4c1JVRkJSU3hUUVVGVExFTkJRVU1zUTBGQlF6dEJRVU5xUkR0QlFVTkJMRkZCUVZFc1RVRkJUU3hKUVVGSkxFZEJRVWNzUjBGQlJ5eEpRVUZKTzBGQlF6VkNMRmxCUVZrc1RVRkJUU3hSUVVGUkxFZEJRVWNzU1VGQlNTeERRVUZETEVkQlFVY3NRMEZCUXl4RFFVRkRMRWRCUVVjc1IwRkJSeXhUUVVGVExFdEJRVXNzVVVGQlVTeEhRVUZITEVsQlFVa3NRMEZCUXl4RlFVRkZMRU5CUVVNc1EwRkJReXhEUVVGRE8wRkJRMmhHTEZsQlFWa3NUVUZCVFN4TFFVRkxMRWRCUVVjc1VVRkJVU3hEUVVGRExGRkJRVkVzUTBGQlF5eERRVUZETzBGQlF6ZERMRmxCUVZrc1UwRkJVeXhEUVVGRExFOUJRVThzUlVGQlJTeFRRVUZUTEVkQlFVY3NVMEZCVXl4SFFVRkhMRXRCUVVzc1JVRkJSU3hSUVVGUkxFZEJRVWNzVVVGQlVTeEhRVUZITEV0QlFVc3NRMEZCUXl4RFFVRkRPMEZCUXpOR0xGbEJRVmtzU1VGQlNTeFJRVUZSTEVkQlFVY3NRMEZCUXl4RlFVRkZPMEZCUXpsQ0xHZENRVUZuUWl4VFFVRlRMRU5CUVVNc1MwRkJTeXhIUVVGSExIRkNRVUZ4UWl4RFFVRkRMRWxCUVVrc1EwRkJReXhEUVVGRE8wRkJRemxFTEZsQlFWa3NRMEZCUXl4TlFVRk5PMEZCUTI1Q0xHZENRVUZuUWl4blFrRkJaMElzUTBGQlF5eE5RVUZOTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkRha1FzWjBKQlFXZENMRTlCUVU4c1EwRkJReXhGUVVGRkxGTkJRVk1zUlVGQlJTeEpRVUZKTEVWQlFVVXNRMEZCUXl4RFFVRkRPMEZCUXpkRExGbEJRVmtzUTBGQlF6dEJRVU5pTEZGQlFWRXNRMEZCUXl4RFFVRkRPMEZCUTFZc1VVRkJVU3hUUVVGVExFTkJRVU1zUzBGQlN5eEhRVUZITEhGQ1FVRnhRaXhEUVVGRExFbEJRVWtzUTBGQlF5eERRVUZETzBGQlEzUkVMRWxCUVVrc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRFVDeEZRVUZETzBGQlEwUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxGTkJRVk1zV1VGQldTeERRVUZETEU5QlFVOHNSVUZCUlR0QlFVTXZRaXhKUVVGSkxFMUJRVTBzVTBGQlV5eEhRVUZITEdkQ1FVRm5RaXhEUVVGRExFZEJRVWNzUTBGQlF5eFBRVUZQTEVOQlFVTXNRMEZCUXp0QlFVTndSQ3hKUVVGSkxFbEJRVWtzUTBGQlF5eFRRVUZUTEVWQlFVVTdRVUZEY0VJc1VVRkJVU3hQUVVGUE8wRkJRMllzU1VGQlNTeERRVUZETzBGQlEwd3NTVUZCU1N4dlFrRkJiMElzUTBGQlF5eFRRVUZUTEVOQlFVTXNTMEZCU3l4RFFVRkRMRU5CUVVNN1FVRkRNVU1zU1VGQlNTeG5Ra0ZCWjBJc1EwRkJReXhOUVVGTkxFTkJRVU1zVDBGQlR5eERRVUZETEVOQlFVTTdRVUZEY2tNc1NVRkJTU3hUUVVGVExFTkJRVU1zVFVGQlRTeEZRVUZGTEVOQlFVTTdRVUZEZGtJc1EwRkJRenRCUVVORU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc2JVSkJRVzFDTEVOQlFVTXNTMEZCU3l4RlFVRkZPMEZCUTNCRExFbEJRVWtzVDBGQlR5eExRVUZMTEV0QlFVc3NUVUZCVFN4TFFVRkxMRXRCUVVzc1NVRkJTU3hQUVVGUExFdEJRVXNzUTBGQlF5eFRRVUZUTEV0QlFVc3NVVUZCVVN4SlFVRkpMRTlCUVU4c1MwRkJTeXhEUVVGRExGVkJRVlVzUzBGQlN5eFJRVUZSTEVOQlFVTXNRMEZCUXp0QlFVTjBTQ3hEUVVGRE8wRkJRMFE3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hUUVVGVExGbEJRVmtzUTBGQlF5eFBRVUZQTEVWQlFVVTdRVUZETDBJc1NVRkJTU3hQUVVGUExFOUJRVThzUzBGQlN5eE5RVUZOTEVkQlFVY3NUVUZCVFN4RFFVRkRMRTlCUVU4c1IwRkJSeXhQUVVGUExFTkJRVU1zVTBGQlV5eERRVUZETzBGQlEyNUZMRU5CUVVNN1FVRkRSRHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc1lVRkJZU3hEUVVGRExFOUJRVThzUlVGQlJUdEJRVU5vUXl4SlFVRkpMRTlCUVU4c1QwRkJUeXhMUVVGTExFMUJRVTBzUjBGQlJ5eE5RVUZOTEVOQlFVTXNUMEZCVHl4SFFVRkhMRTlCUVU4c1EwRkJReXhWUVVGVkxFTkJRVU03UVVGRGNFVXNRMEZCUXp0QlFVTkVPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVN4VFFVRlRMRk5CUVZNc1EwRkJReXhQUVVGUExFVkJRVVVzU1VGQlNTeEZRVUZGTEVkQlFVY3NSVUZCUlR0QlFVTjJReXhKUVVGSkxFbEJRVWtzVDBGQlR5eExRVUZMTEUxQlFVMHNSVUZCUlR0QlFVTTFRaXhSUVVGUkxFMUJRVTBzUTBGQlF5eFJRVUZSTEVOQlFVTXNSVUZCUlN4SlFVRkpMRVZCUVVVc1IwRkJSeXhGUVVGRkxGRkJRVkVzUlVGQlJTeE5RVUZOTEVWQlFVVXNRMEZCUXl4RFFVRkRPMEZCUTNwRUxGRkJRVkVzVDBGQlR6dEJRVU5tTEVsQlFVa3NRMEZCUXp0QlFVTk1MRWxCUVVrc1QwRkJUeXhEUVVGRExGVkJRVlVzUjBGQlJ5eEpRVUZKTEVOQlFVTTdRVUZET1VJc1NVRkJTU3hQUVVGUExFTkJRVU1zVTBGQlV5eEhRVUZITEVkQlFVY3NRMEZCUXp0QlFVTTFRaXhEUVVGRE8wRkJRMFE3UVVGRFFUdEJRVU5sTEVWQlFVVXNRMEZCUXl4UlFVRlJPenRCUXk5SU1VSTdRVUZEUVN4SlFVRkpMRTFCUVUwc1NVRkJTU3hEUVVGRExFMUJRVTBzUTBGQlF5eEZRVUZGTEVWQlFVVTdRVUZETVVJc1NVRkJTU3hOUVVGTkxFTkJRVU1zUlVGQlJTeEhRVUZITEVWQlFVVXNRMEZCUXp0QlFVTnVRanM3T3pzaWZRPT1cbiIsIi8vIGNsaXBzLmpzXHJcblxyXG4vLyBpbXBvcnQgZWpzIGZyb20gJy4vdXRpbC9lanMuanMnXHJcbmltcG9ydCBlc2NhcGUgZnJvbSAnLi91dGlsL2VzY2FwZS5qcydcclxuXHJcbmltcG9ydCB1aSBmcm9tICdAZ29jbGlwcy91aS1raXQnXHJcblxyXG4vKipcclxuICogUHJlZmlqbyBwYXJhIGVzcGVjaWZpY2FyIHJlZmVyZW5jaWFzIGEgY2xpcHMgZW4gaW5jbHVzaW9uZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7c3RyaW5nfVxyXG4gKi9cclxuY29uc3QgX2NsaXBQcmVmaXggPSAnY2xpcDonO1xyXG5cclxuLyoqXHJcbiAqIEV4cHJlc2nDs24gcGFyYSB2ZXJpZmljYXIgc2kgdW5hIGNhZGVuYSBzb2xvIGNvbnRpZW5lIGVzcGFjaW9zLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1JlZ0V4cH1cclxuICovXHJcbi8vIGNvbnN0IF93aGl0ZXNwYWNlUmVnZXhwID0gL15cXHMqJC87XHJcblxyXG4vKipcclxuICogTWFwcyByb290IGVsZW1lbnRzIHRvIGNsaXBzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8SFRNTEVsZW1lbnQsIENsaXA+fVxyXG4gKi9cclxuY29uc3QgX3Jvb3RzID0gbmV3IFdlYWtNYXAoKVxyXG5cclxuLyoqXHJcbiAqIFN0b3JlcyBwcml2YXRlIHN0YXRlIGZvciBjbGlwcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtXZWFrTWFwPENsaXAsIHtcclxuICogICAgIHJvb3Q6IEhUTUxFbGVtZW50fG51bGwsXHJcbiAqICAgICBsaXN0ZW5lcnM6IE1hcCxcclxuICogICAgIGxvYWRTdGFydGVkOiBmYWxzZSxcclxuICogICAgIGxvYWRUaW1lOiAwIFxyXG4gKiB9Pn1cclxuICovXHJcbmNvbnN0IF9zdGF0ZXMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogU2hhcmVkIHN0eWxlIGVsZW1lbnQgY29udGFpbmluZyB0aGUgc3R5bGVzIG9mIHJlZ2lzdGVyZWQgY2xpcHMuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtIVE1MU3R5bGVFbGVtZW50fHVuZGVmaW5lZH1cclxuICovXHJcbmxldCBfc3R5bGVFbGVtZW50XHJcblxyXG5cclxuLyoqXHJcbiAqIEJhc2UgY2xhc3MgZm9yIGNsaXBzLlxyXG4gKi9cclxuY2xhc3MgQ2xpcCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBdmFpbGFibGUgaW5jbHVzaW9uIHBvc2l0aW9ucy5cclxuICAgICAqXHJcbiAgICAgKiBAZW51bSB7c3RyaW5nfVxyXG4gICAgICovXHJcbiAgICBzdGF0aWMgUG9zaXRpb24gPSBPYmplY3QuZnJlZXplKHtcclxuICAgICAgICBzdGFydDogJ3N0YXJ0JyxcclxuICAgICAgICBlbmQ6ICdlbmQnLFxyXG4gICAgICAgIGJlZm9yZTogJ2JlZm9yZScsXHJcbiAgICAgICAgYWZ0ZXI6ICdhZnRlcicsXHJcbiAgICAgICAgcmVwbGFjZTogJ3JlcGxhY2UnXHJcbiAgICB9KVxyXG4gICAgXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSBDbGlwIGluc3RhbmNlLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gQ3JlYXRpb24gb3B0aW9ucy5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3Iob3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgX3N0YXRlcy5zZXQodGhpcywge1xyXG4gICAgICAgICAgICByb290OiBudWxsLFxyXG4gICAgICAgICAgICBsaXN0ZW5lcnM6IG5ldyBNYXAoKSxcclxuICAgICAgICAgICAgbG9hZFN0YXJ0ZWQ6IGZhbHNlLFxyXG4gICAgICAgICAgICBsb2FkVGltZTogMFxyXG4gICAgICAgIH0pXHJcblxyXG4gICAgICAgIHRoaXMuY3JlYXRlKG9wdGlvbnMpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHJvb3QgZWxlbWVudC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7RWxlbWVudHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCByb290KCkge1xyXG4gICAgICAgIHJldHVybiBfc3RhdGVzLmdldCh0aGlzKS5yb290XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHR5cGUgbmFtZS5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7c3RyaW5nfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjbGlwTmFtZSgpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy5jb25zdHJ1Y3Rvci5uYW1lXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbG9zZXN0IGFuY2VzdG9yIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgcGFyZW50Q2xpcCgpIHtcclxuICAgICAgICBmb3IgKGxldCBlbGVtZW50ID0gdGhpcy5yb290Py5wYXJlbnRFbGVtZW50OyBlbGVtZW50OyBlbGVtZW50ID0gZWxlbWVudC5wYXJlbnRFbGVtZW50KSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCkge1xyXG4gICAgICAgICAgICAgICAgcmV0dXJuIGNsaXBcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIG51bGxcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEltbWVkaWF0ZSBjaGlsZCBjbGlwcywgZXhjbHVkaW5nIHRoZWlyIGRlc2NlbmRhbnRzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwW119XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNoaWxkQ2xpcHMoKSB7XHJcbiAgICAgICAgY29uc3QgY2xpcHMgPSBbXVxyXG5cclxuICAgICAgICBjb25zdCBjb2xsZWN0ID0gZWxlbWVudCA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCkge1xyXG4gICAgICAgICAgICAgICAgY2xpcHMucHVzaChjbGlwKVxyXG4gICAgICAgICAgICAgICAgcmV0dXJuXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgZWxlbWVudC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qgcm9vdCA9IHRoaXMucm9vdFxyXG5cclxuICAgICAgICBpZiAocm9vdCkge1xyXG4gICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIHJvb3QuY2hpbGRyZW4pIHtcclxuICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiBjbGlwc1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogTnVtYmVyIG9mIGltbWVkaWF0ZSBjaGlsZCBjbGlwcy5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7bnVtYmVyfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjaGlsZENvdW50KCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLmNoaWxkQ2xpcHMubGVuZ3RoXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBUaW1lc3RhbXAgb2YgdGhlIGxhc3Qgc3VjY2Vzc2Z1bCBkYXRhIGxvYWQsIG9yIHplcm8gaWYgbm9uZSBoYXMgY29tcGxldGVkLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtudW1iZXJ9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGxvYWRUaW1lKCkge1xyXG4gICAgICAgIHJldHVybiBfc3RhdGVzLmdldCh0aGlzKS5sb2FkVGltZVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGNsaXAgaW5zdGFuY2UuIENhbGxlZCBieSB0aGUgY29uc3RydWN0b3IuXHJcbiAgICAgKiBcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIENyZWF0aW9uIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZH1cclxuICAgICAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmNsdWRlcyB0aGUgY2xpcCByZWxhdGl2ZSB0byB0aGUgc3BlY2lmaWVkIHRhcmdldCBlbGVtZW50LlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7RWxlbWVudH0gdGFyZ2V0IFRhcmdldCBlbGVtZW50LlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge0NsaXAuUG9zaXRpb259IFtvcHRpb25zLnBvc2l0aW9uPUNsaXAuUG9zaXRpb24uZW5kXSBQb3NpdGlvbiByZWxhdGl2ZSB0byB0aGUgdGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLmhpZGRlbj1mYWxzZV0gSW5pdGlhbCB2aXNpYmlsaXR5IG9mIHRoZSBjbGlwLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8Q2xpcD59IFJlc29sdmVzIHRvIHRoaXMgY2xpcCBhZnRlciByZWFkeSgpIGNvbXBsZXRlcy5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIG9wdGlvbnMgPSB7IC4uLm9wdGlvbnMgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpO1xyXG4gICAgICAgIGNvbnN0IHByZXZpb3VzID0gc3RhdGUuaW5jbHVkZVByb21pc2UgPz8gUHJvbWlzZS5yZXNvbHZlKCk7XHJcblxyXG4gICAgICAgIHJldHVybiBhd2FpdCAoc3RhdGUuaW5jbHVkZVByb21pc2UgPSBwcmV2aW91cy5jYXRjaCgoKSA9PiB7fSkudGhlbigoKSA9PiBcclxuICAgICAgICAgICAgX2luY2x1ZGUuY2FsbCh0aGlzLCB0YXJnZXQsIG9wdGlvbnMpKSk7XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW5kZXJzIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7UmVuZGVyQ29udGV4dH0gY3R4IFJlbmRlcmluZyBjb250ZXh0LlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBBZGRpdGlvbmFsIHJlbmRlcmluZyBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge0RvY3VtZW50RnJhZ21lbnR8RWxlbWVudHxzdHJpbmd8UHJvbWlzZTxEb2N1bWVudEZyYWdtZW50fEVsZW1lbnR8c3RyaW5nPn0gUmVuZGVyZWQgY29udGVudC5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVuZGVyKGN0eCwgb3B0aW9ucykge1xyXG4gICAgICAgIC8vIFRPRE86IENyZW8gcXVlIGxhIGltcGxlbWVudGFjacOzbiBwb3IgZGVmZWN0byBkZWJlcsOtYSBpbnRlbnRhciByZW5kZXJpemFyIGxhIHBsYW50aWxsYSBwb3IgZGVmZWN0by5cclxuICAgICAgICByZXR1cm4gLypodG1sKi9gPGRpdiBkYXRhLWNsaXA9XCIke3RoaXMuY2xpcE5hbWV9XCI+PC9kaXY+YFxyXG4gICAgICAgIC8vIHJldHVybiBfcmVuZGVyVGVtcGxhdGUodGhpcylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluaXRpYWxpemVzIHRoZSBnZW5lcmF0ZWQgY29udGVudCBhbmQgYWRkcyB0aGUgbmVjZXNzYXJ5IGV2ZW50IGxpc3RlbmVycy4gQ2FsbGVkIG9uIGV2ZXJ5IGluY2x1c2lvbi5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuZnJlc2g9ZmFsc2VdIFdoZXRoZXIgdGhlIHJvb3QgZWxlbWVudCB3YXMgbmV3bHkgY3JlYXRlZC5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfFByb21pc2U8dm9pZD59XHJcbiAgICAgKi9cclxuICAgIHJlYWR5KG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBMb2FkcyBhZGRpdGlvbmFsIGRhdGEuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMgeyp8UHJvbWlzZTwqPn0gRGF0YSBwYXNzZWQgdG8gdXBkYXRlKCkuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGxvYWQob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIFVwZGF0ZXMgdGhlIGNsaXAgY29udGVudCBhZnRlciBsb2FkaW5nIGFkZGl0aW9uYWwgZGF0YS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0geyp9IG9wdGlvbnMuZGF0YSBMb2FkZWQgZGF0YS5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfFByb21pc2U8dm9pZD59XHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHVwZGF0ZShvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5pdGlhdGVzIHRoZSByZWxvYWQgb2YgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8dm9pZD59XHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlbG9hZChvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGVhcnMgdGhlIGNsaXAgY29udGVudCBzbyBpdCBjYW4gYmUgcmVuZGVyZWQgYWdhaW4uXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICovXHJcbiAgICBjbGVhcihvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBTaG93cyBvciBoaWRlcyB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzaG93XSBXaGV0aGVyIHRvIHNob3cgdGhlIGNsaXAuIElmIG9taXR0ZWQsIHRvZ2dsZXMgaXRzIHZpc2liaWxpdHkuXHJcbiAgICAgKi9cclxuICAgIHRvZ2dsZShzaG93LCBvcHRpb25zKSB7XHJcbiAgICAgICAgdWkudG9nZ2xlKHRoaXMucm9vdCwgc2hvdywgb3B0aW9ucylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENoZWNrcyB3aGV0aGVyIHRoZSBjbGlwIGlzIHZpc2libGUuXHJcbiAgICAgKlxyXG4gICAgICogQHJldHVybnMge2Jvb2xlYW59IFdoZXRoZXIgdGhlIGNsaXAgaXMgdmlzaWJsZS5cclxuICAgICAqL1xyXG4gICAgaXNWaXNpYmxlKCkge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVtb3ZlcyB0aGUgY2xpcCBmcm9tIHRoZSBET00uXHJcbiAgICAgKi9cclxuICAgIHJlbW92ZSgpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIERlc3Ryb3lzIHRoZSBjbGlwIGFuZCByZWxlYXNlcyBpdHMgcmVzb3VyY2VzLlxyXG4gICAgICovXHJcbiAgICBkZXN0cm95KCkge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVnaXN0ZXJzIGFuIGV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKENsaXBFdmVudCk6IHZvaWR9IGxpc3RlbmVyIEV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgb24odHlwZSwgbGlzdGVuZXIpIHtcclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgIT09ICdzdHJpbmcnIHx8IHR5cGUubGVuZ3RoID09PSAwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgdHlwZTogYSBub24tZW1wdHkgc3RyaW5nIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAodHlwZW9mIGxpc3RlbmVyICE9PSAnZnVuY3Rpb24nKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgbGlzdGVuZXI6IGEgZnVuY3Rpb24gaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcylcclxuXHJcbiAgICAgICAgbGV0IGxpc3RlbmVycyA9IHN0YXRlLmxpc3RlbmVycy5nZXQodHlwZSlcclxuXHJcbiAgICAgICAgaWYgKCFsaXN0ZW5lcnMpIHtcclxuICAgICAgICAgICAgc3RhdGUubGlzdGVuZXJzLnNldCh0eXBlLCBsaXN0ZW5lcnMgPSBuZXcgU2V0KCkpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBsaXN0ZW5lcnMuYWRkKGxpc3RlbmVyKVxyXG5cclxuICAgICAgICByZXR1cm4gdGhpc1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVtb3ZlcyBhbiBldmVudCBsaXN0ZW5lci5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSBFdmVudCB0eXBlLlxyXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbihDbGlwRXZlbnQpOiB2b2lkfSBsaXN0ZW5lciBFdmVudCBsaXN0ZW5lci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIG9mZih0eXBlLCBsaXN0ZW5lcikge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICh0eXBlb2YgbGlzdGVuZXIgIT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCBsaXN0ZW5lcjogYSBmdW5jdGlvbiBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG4gICAgICAgIGNvbnN0IGxpc3RlbmVycyA9IHN0YXRlLmxpc3RlbmVycy5nZXQodHlwZSlcclxuXHJcbiAgICAgICAgaWYgKGxpc3RlbmVycykge1xyXG4gICAgICAgICAgICBsaXN0ZW5lcnMuZGVsZXRlKGxpc3RlbmVyKVxyXG5cclxuICAgICAgICAgICAgaWYgKGxpc3RlbmVycy5zaXplID09PSAwKSB7XHJcbiAgICAgICAgICAgICAgICBzdGF0ZS5saXN0ZW5lcnMuZGVsZXRlKHR5cGUpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBGaXJlcyBhbiBldmVudCBzeW5jaHJvbm91c2x5LlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfENsaXBFdmVudHx7dHlwZTogc3RyaW5nLCBkZXRhaWw/OiAqfX0gZXZlbnQgRXZlbnQgdG8gZmlyZS5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gRGlzcGF0Y2ggb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbnwncG9zdCd9IFtvcHRpb25zLnNwcmVhZD1mYWxzZV1cclxuICAgICAqIFdoZXRoZXIgdG8gcHJvcGFnYXRlIHRvIGRlc2NlbmRhbnRzOiB0cnVlIGZvciBwcmVvcmRlciwgJ3Bvc3QnIGZvciBwb3N0b3JkZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBmaXJlKGV2ZW50LCB7IHNwcmVhZCA9IGZhbHNlIH0gPSB7fSkge1xyXG4gICAgICAgIC8vIFNlIG5vcm1hbGl6YSBlbCBldmVudG8uXHJcbiAgICAgICAgaWYgKCEoZXZlbnQgaW5zdGFuY2VvZiBDbGlwRXZlbnQpKSB7XHJcbiAgICAgICAgICAgIGlmICh0eXBlb2YgZXZlbnQgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudCA9IG5ldyBDbGlwRXZlbnQoZXZlbnQpXHJcbiAgICAgICAgICAgIH0gZWxzZSBpZiAodHlwZW9mIGV2ZW50ID09PSAnb2JqZWN0JyAmJiBldmVudCAhPT0gbnVsbCAmJiB0eXBlb2YgZXZlbnQudHlwZSA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50ID0gbmV3IENsaXBFdmVudChldmVudC50eXBlLCBldmVudC5kZXRhaWwpXHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKFxyXG4gICAgICAgICAgICAgICAgICAgICdJbnZhbGlkIGV2ZW50OiBleHBlY3RlZCBhIHR5cGUgc3RyaW5nLCBhIENsaXBFdmVudCwgb3IgYW4gb2JqZWN0IHdpdGggYSBzdHJpbmcgXCJ0eXBlXCIgcHJvcGVydHkuJ1xyXG4gICAgICAgICAgICAgICAgKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSB2YWxpZGFuIGxhcyBvcGNpb25lcyBhZGljaW9uYWxlcy5cclxuICAgICAgICBpZiAoc3ByZWFkICE9PSBmYWxzZSAmJiBzcHJlYWQgIT09IHRydWUgJiYgc3ByZWFkICE9PSAncG9zdCcpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCBzcHJlYWQ6IGV4cGVjdGVkIGZhbHNlLCB0cnVlLCBvciBcInBvc3RcIi4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3QgZXZlbnRTdGF0ZSA9IF9ldmVudFN0YXRlcy5nZXQoZXZlbnQpXHJcblxyXG4gICAgICAgIC8vIFNlIGltcGlkZSBlbWl0aXIgbGEgbWlzbWEgaW5zdGFuY2lhIGRlbCBldmVudG8gbWllbnRyYXMgc2UgZXN0w6EgcHJvY2VzYW5kby5cclxuICAgICAgICBpZiAoZXZlbnRTdGF0ZS50YXJnZXQgIT09IG51bGwpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGhlIGV2ZW50IGlzIGFscmVhZHkgYmVpbmcgZGlzcGF0Y2hlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3QgZGlzcGF0Y2ggPSBjbGlwID0+IHtcclxuICAgICAgICAgICAgLy8gU2UgcHJvcGFnYSBlbiBwb3N0b3JkZW4uXHJcbiAgICAgICAgICAgIGlmIChzcHJlYWQgPT09ICdwb3N0Jykge1xyXG4gICAgICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBjbGlwLmNoaWxkQ2xpcHMpIHtcclxuICAgICAgICAgICAgICAgICAgICBkaXNwYXRjaChjaGlsZClcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgLy8gU2UgZWplY3V0YW4gbG9zIGxpc3RlbmVycyBkZSBlc3RlIGNsaXAuXHJcbiAgICAgICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQoY2xpcClcclxuICAgICAgICAgICAgY29uc3QgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldChldmVudC50eXBlKVxyXG5cclxuICAgICAgICAgICAgaWYgKGxpc3RlbmVycykge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgcHJldmlvdXNUYXJnZXQgPSBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXRcclxuICAgICAgICAgICAgICAgIGV2ZW50U3RhdGUuY3VycmVudFRhcmdldCA9IGNsaXBcclxuXHJcbiAgICAgICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgICAgIGZvciAoY29uc3QgbGlzdGVuZXIgb2YgWy4uLmxpc3RlbmVyc10pIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGxpc3RlbmVyLmNhbGwoY2xpcCwgZXZlbnQpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH0gY2F0Y2ggKGVycikge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgY29uc29sZS5lcnJvcihcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBgRXJyb3IgY2FsbGluZyBldmVudCBsaXN0ZW5lciBcIiR7ZXZlbnQudHlwZX1cIiBpbiBjbGlwIFwiJHtjbGlwLmNsaXBOYW1lfVwiOmAsXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZXJyXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICApXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICB9IGZpbmFsbHkge1xyXG4gICAgICAgICAgICAgICAgICAgIGV2ZW50U3RhdGUuY3VycmVudFRhcmdldCA9IHByZXZpb3VzVGFyZ2V0XHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIC8vIFNlIHByb3BhZ2EgZW4gcHJlb3JkZW4uXHJcbiAgICAgICAgICAgIGlmIChzcHJlYWQgPT09IHRydWUpIHtcclxuICAgICAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgY2xpcC5jaGlsZENsaXBzKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZGlzcGF0Y2goY2hpbGQpXHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGV2ZW50U3RhdGUudGFyZ2V0ID0gdGhpc1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICBkaXNwYXRjaCh0aGlzKVxyXG4gICAgICAgIH0gZmluYWxseSB7XHJcbiAgICAgICAgICAgIGV2ZW50U3RhdGUudGFyZ2V0ID0gbnVsbFxyXG4gICAgICAgICAgICBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXQgPSBudWxsXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gdGhpc1xyXG4gICAgfVxyXG5cclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBQZXJmb3JtcyB0aGUgY2xpcCBpbmNsdXNpb24uXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0aGlzIHtDbGlwfVxyXG4gKiBAc2VlIENsaXAjaW5jbHVkZVxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2luY2x1ZGUodGFyZ2V0LCBvcHRpb25zID0ge30pIHtcclxuICAgIC8vIFNlIHZhbGlkYSBlbCBkZXN0aW5vLlxyXG4gICAgaWYgKCF0YXJnZXQgfHwgKHRhcmdldC5ub2RlVHlwZSAhPT0gTm9kZS5FTEVNRU5UX05PREUgJiYgdGFyZ2V0Lm5vZGVUeXBlICE9PSBOb2RlLkNPTU1FTlRfTk9ERSkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHRhcmdldDogbXVzdCBiZSBhbiBFbGVtZW50IG9yIENvbW1lbnQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSB2YWxpZGEgbGEgcG9zaWNpw7NuIGVzcGVjaWZpY2FkYSB5IHNlIHJldGlyYSBsYSBvcGNpw7NuIHBhcmEgZXZpdGFyIGFycmFzdHJhcmxhLlxyXG4gICAgY29uc3QgcG9zaXRpb24gPSBvcHRpb25zLnBvc2l0aW9uID8/IENsaXAuUG9zaXRpb24uZW5kXHJcbiAgICBpZiAoIU9iamVjdC52YWx1ZXMoQ2xpcC5Qb3NpdGlvbikuaW5jbHVkZXMocG9zaXRpb24pKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFJhbmdlRXJyb3IoYEludmFsaWQgcG9zaXRpb246ICR7U3RyaW5nKHBvc2l0aW9uKX0uYClcclxuICAgIH1cclxuICAgIGRlbGV0ZSBvcHRpb25zLnBvc2l0aW9uXHJcblxyXG4gICAgLy8gTG9zIGNvbWVudGFyaW9zIG5vIHB1ZWRlbiBjb250ZW5lciBub2Rvcy5cclxuICAgIGlmICh0YXJnZXQubm9kZVR5cGUgPT09IE5vZGUuQ09NTUVOVF9OT0RFICYmIChwb3NpdGlvbiA9PT0gQ2xpcC5Qb3NpdGlvbi5zdGFydCB8fCBwb3NpdGlvbiA9PT0gQ2xpcC5Qb3NpdGlvbi5lbmQpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBwb3NpdGlvbjogc3RhcnQgYW5kIGVuZCByZXF1aXJlIGFuIEVsZW1lbnQgdGFyZ2V0LicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgY29tcHJ1ZWJhIGxhcyBwb3NpY2lvbmVzIHF1ZSByZXF1aWVyZW4gcXVlIGVsIGVsZW1lbnRvIGRlc3Rpbm8gZXN0w6kgY29udGVuaWRvIGVuIG90cm8gZWxlbWVudG8uXHJcbiAgICBpZiAoW0NsaXAuUG9zaXRpb24uYmVmb3JlLCBDbGlwLlBvc2l0aW9uLmFmdGVyLCBDbGlwLlBvc2l0aW9uLnJlcGxhY2VdLmluY2x1ZGVzKHBvc2l0aW9uKSAmJiAhdGFyZ2V0LnBhcmVudE5vZGUpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIHRhcmdldDogbXVzdCBoYXZlIGEgcGFyZW50IG5vZGUgZm9yIHBvc2l0aW9uIFwiJHtwb3NpdGlvbn1cIi5gKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlY3VwZXJhIGVsIGVzdGFkbyBkZWwgY2xpcC5cclxuICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcylcclxuXHJcbiAgICAvLyBTZSBnZW5lcmEgbGEgcmHDrXogc2kgdG9kYXbDrWEgbm8gZXhpc3RlLiAgICBcclxuICAgIGxldCByb290ID0gc3RhdGUucm9vdCwgZnJlc2ggPSBmYWxzZVxyXG4gICAgaWYgKCFyb290KSB7XHJcbiAgICAgICAgY29uc3QgY3R4ID0gbmV3IFJlbmRlckNvbnRleHQodGhpcylcclxuICAgICAgICBcclxuICAgICAgICBsZXQgcmVzdWx0XHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgcmVzdWx0ID0gYXdhaXQgdGhpcy5yZW5kZXIoY3R4LCBvcHRpb25zKVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byByZW5kZXIgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlIH0pO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHJlc3VsdCA9PSBudWxsKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYE1pc3NpbmcgcmVuZGVyIG91dHB1dCBmb3IgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHJlc3VsdC5ub2RlVHlwZSA9PT0gTm9kZS5FTEVNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgcm9vdCA9IHJlc3VsdDtcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICBpZiAodHlwZW9mIHJlc3VsdCA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgICAgIGN0eC5wcmludChyZXN1bHQpXHJcbiAgICAgICAgICAgICAgICByZXN1bHQgPSBhd2FpdCBjdHgucmVzb2x2ZSgpXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChyZXN1bHQubm9kZVR5cGUgPT09IE5vZGUuRE9DVU1FTlRfRlJBR01FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICAgICAgZm9yIChjb25zdCBub2RlIG9mIHJlc3VsdC5jaGlsZE5vZGVzKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgaWYgKG5vZGUubm9kZVR5cGUgPT09IE5vZGUuRUxFTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChyb290KSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdNdWx0aXBsZSByb290IGVsZW1lbnRzIGFyZSBub3QgYWxsb3dlZC4nKVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHJvb3QgPSBub2RlXHJcbiAgICAgICAgICAgICAgICAgICAgfSBlbHNlIGlmIChub2RlLm5vZGVUeXBlID09PSBOb2RlLlRFWFRfTk9ERSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAobm9kZS5kYXRhLnRyaW0oKS5sZW5ndGggPiAwKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUZXh0IG91dHNpZGUgdGhlIHJvb3QgZWxlbWVudCBpcyBub3QgYWxsb3dlZC4nKVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgfSBlbHNlIGlmIChub2RlLm5vZGVUeXBlICE9PSBOb2RlLkNPTU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbnN1cHBvcnRlZCBub2RlIHR5cGUgKCR7bm9kZS5ub2RlVHlwZX0pIG91dHNpZGUgdGhlIHJvb3QgZWxlbWVudC5gKVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFyb290KSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ01pc3NpbmcgY2xpcCByb290OiByZW5kZXIoKSBtdXN0IHJldHVybiBhbiBFbGVtZW50LCAnICsgXHJcbiAgICAgICAgICAgICAgICAnb3IgYSBEb2N1bWVudEZyYWdtZW50L0hUTUwgc3RyaW5nIGNvbnRhaW5pbmcgYSBzaW5nbGUgcm9vdCBlbGVtZW50LicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSBjb21wcnVlYmEgcXVlIGVsIG1pc21vIGVsZW1lbnRvIG5vIGVzdMOpIGFzb2NpYWRvIGEgb3RybyBjbGlwLlxyXG4gICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KHJvb3QpXHJcbiAgICAgICAgaWYgKGNsaXAgJiYgY2xpcCAhPT0gdGhpcykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdDbGlwIHJvb3QgYWxyZWFkeSBiZWxvbmdzIHRvIGFub3RoZXIgY2xpcC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgaWRlbnRpZmljYSBlbCBlbGVtZW50byByYcOteiBkZWwgY2xpcC5cclxuICAgICAgICByb290LnNldEF0dHJpYnV0ZSgnZGF0YS1jbGlwJywgdGhpcy5jbGlwTmFtZSlcclxuXHJcbiAgICAgICAgLy8gU2UgaW5kaWNhIHF1ZSBsYSByYcOteiBlcyBkZSByZWNpZW50ZSBjcmVhY2nDs24uXHJcbiAgICAgICAgZnJlc2ggPSB0cnVlXHJcbiAgICB9XHJcblxyXG4gICAgLy8gRWwgZGVzdGlubyBwdWVkZSBoYWJlciBjYW1iaWFkbyBkdXJhbnRlIGVsIHJlbmRlcml6YWRvLlxyXG4gICAgaWYgKFtDbGlwLlBvc2l0aW9uLmJlZm9yZSwgQ2xpcC5Qb3NpdGlvbi5hZnRlciwgQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlXS5pbmNsdWRlcyhwb3NpdGlvbikgJiYgIXRhcmdldC5wYXJlbnROb2RlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGhlIHRhcmdldCBlbGVtZW50IG11c3QgaGF2ZSBhIHBhcmVudCBmb3IgdGhpcyBpbmNsdXNpb24gcG9zaXRpb24uJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSByZWNoYXphbiBkZXN0aW5vcyBkZW50cm8gZGUgbGEgcHJvcGlhIHJhw616LlxyXG4gICAgaWYgKHJvb3QuY29udGFpbnModGFyZ2V0KSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RoZSB0YXJnZXQgZWxlbWVudCBjYW5ub3QgYmUgY29udGFpbmVkIHdpdGhpbiB0aGUgY2xpcCByb290LicpXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKGZyZXNoKSB7XHJcbiAgICAgICAgLy8gU2UgdmluY3VsYSBlbCBlbGVtZW50byByYcOteiBjb24gbGEgaW5zdGFuY2lhIGRlbCBjbGlwLiBcclxuICAgICAgICBfcm9vdHMuc2V0KHJvb3QsIHRoaXMpXHJcblxyXG4gICAgICAgIC8vIFNlIGd1YXJkYSBlbCBlbGVtZW50byByYcOteiBlbiBlbCBlc3RhZG8gaW50ZXJubyBkZSBsYSBpbnN0YW5jaWEuXHJcbiAgICAgICAgc3RhdGUucm9vdCA9IHJvb3RcclxuXHJcbiAgICAgICAgLy8gUmVmZXJlbmNpYSBwYXJhIGRlcHVyYWNpw7NuLlxyXG4gICAgICAgIC8vIFRPRE86IERhcmxlIHVuIHBlbnNhZGEgYSBsYSBub21lbmNsYXR1cmEgZGUgbGEgcHJvcGllZGFkLlxyXG4gICAgICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShyb290LCAnX19jbGlwJywge1xyXG4gICAgICAgICAgICB2YWx1ZTogdGhpcyxcclxuICAgICAgICAgICAgY29uZmlndXJhYmxlOiB0cnVlXHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBhw7FhZGUgZWwgYXRyaWJ1dG8gaGlkZGVuIGN1YW5kbyBzZSBoYXlhIGVzcGVjaWZpY2Fkby5cclxuICAgIGlmIChvcHRpb25zLmhpZGRlbikge1xyXG4gICAgICAgIHJvb3QuaGlkZGVuID0gdHJ1ZVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGd1YXJkYSBzaSBsYSByYcOteiBlc3RhYmEgY29uZWN0YWRhIGFudGVzIGRlIGluY2x1aXJsYSBlbiBlbCBkZXN0aW5vLlxyXG4gICAgY29uc3Qgd2FzQ29ubmVjdGVkID0gcm9vdC5pc0Nvbm5lY3RlZFxyXG5cclxuICAgIC8vIFJlY2VwdG9yZXMgZGUgZXZlbnRvcy5cclxuICAgIGNvbnN0IGV2ZW50VGFyZ2V0cyA9IHtcclxuICAgICAgICBkZXRhY2g6IFtdLCBhdHRhY2g6IFtdICAgICAgICBcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBpbnNlcnRhIGxhIHJhw616LlxyXG4gICAgc3dpdGNoIChwb3NpdGlvbikge1xyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5hZnRlcjpcclxuICAgICAgICAgICAgdGFyZ2V0LmFmdGVyKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5iZWZvcmU6XHJcbiAgICAgICAgICAgIHRhcmdldC5iZWZvcmUocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLnJlcGxhY2U6XHJcbiAgICAgICAgICAgIGNvbnN0IGNvbm5lY3RlZCA9IHRhcmdldC5pc0Nvbm5lY3RlZFxyXG5cclxuICAgICAgICAgICAgaWYgKHRhcmdldC5jb250YWlucyhyb290KSkge1xyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LmJlZm9yZShyb290KVxyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LnJlbW92ZSgpXHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICB0YXJnZXQucmVwbGFjZVdpdGgocm9vdClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKGNvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgY29sbGVjdCA9IGVsZW1lbnQgPT4ge1xyXG4gICAgICAgICAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgWy4uLmVsZW1lbnQuY2hpbGRyZW5dKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIFxyXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcbiAgICAgICAgICAgICAgICAgICAgaWYgKGNsaXApIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmRldGFjaC5wdXNoKGNsaXApXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgICAgIGNvbGxlY3QodGFyZ2V0KTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uc3RhcnQ6XHJcbiAgICAgICAgICAgIHRhcmdldC5wcmVwZW5kKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5lbmQ6XHJcbiAgICAgICAgICAgIHRhcmdldC5hcHBlbmQocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBkZXRlcm1pbmEgc2kgZW1pdGlyIGVsIGV2ZW50byBcImF0dGFjaFwiIG8gXCJkZXRhY2hcIiBzb2JyZSBlbCBjbGlwIGluY2x1w61kbyB5IGxvcyBjbGlwcyBjb250ZW5pZG9zLlxyXG4gICAgY29uc3QgaXNDb25uZWN0ZWQgPSByb290LmlzQ29ubmVjdGVkXHJcbiAgICBpZiAoaXNDb25uZWN0ZWQgIT09IHdhc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwICYmIGlzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuYXR0YWNoLnB1c2goY2xpcCk7XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgZWxlbWVudC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXAgJiYgIWlzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuZGV0YWNoLnB1c2goY2xpcCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbGxlY3Qocm9vdClcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBlbWl0ZW4gbG9zIGV2ZW50b3MgY29ycmVzcG9uZGllbnRlcy5cclxuICAgIGZvciAoY29uc3QgZXZlbnQgb2YgT2JqZWN0LmtleXMoZXZlbnRUYXJnZXRzKSkge1xyXG4gICAgICAgIGZvciAoY29uc3QgY2xpcCBvZiBldmVudFRhcmdldHNbZXZlbnRdKSB7XHJcbiAgICAgICAgICAgIC8vIFRPRE86IEV2YWx1YXIgcXVlIHBhc2Egc2kgbGEgcHJvcGFnYWNpw7NuIGRlbCBldmVudG8gZmFsbGEuXHJcbiAgICAgICAgICAgIGNsaXAuZmlyZShldmVudCk7XHJcbiAgICAgICAgfSAgICBcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBsbGFtYSBhbCByZWFkeSBlbiBjYWRhIGluY2x1c2nDs24uXHJcbiAgICB0cnkge1xyXG4gICAgICAgIGF3YWl0IHRoaXMucmVhZHkoeyAuLi5vcHRpb25zLCBmcmVzaCwgcmVsb2FkOiBmYWxzZSB9KVxyXG4gICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHJlYWR5IGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZTogZXJyIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgaW5pY2lhIGxhIGNhcmdhIGRlIGRhdG9zIGFkaWNpb25hbGVzLlxyXG4gICAgaWYgKCFzdGF0ZS5sb2FkU3RhcnRlZCkge1xyXG4gICAgICAgIHN0YXRlLmxvYWRTdGFydGVkID0gdHJ1ZTtcclxuXHJcbiAgICAgICAgdm9pZCAoYXN5bmMgKCkgPT4ge1xyXG4gICAgICAgICAgICBsZXQgZGF0YVxyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgZGF0YSA9IGF3YWl0IHRoaXMubG9hZCh7IC4uLm9wdGlvbnMsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgICAgICAgICAgICAgIHN0YXRlLmxvYWRUaW1lID0gRGF0ZS5ub3coKSAgICAgICAgICAgIFxyXG4gICAgICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIGxvYWQgZGF0YSBmb3IgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICBhd2FpdCB0aGlzLnVwZGF0ZSh7IC4uLm9wdGlvbnMsIGRhdGEsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgICAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byB1cGRhdGUgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9KSgpLmNhdGNoKGVyciA9PiB7XHJcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoZXJyKTtcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG4gICAgXHJcbiAgICAvLyBTZSBkZXZ1ZWx2ZSBsYSBwcm9waWEgaW5zdGFuY2lhLlxyXG4gICAgcmV0dXJuIHRoaXNcclxufVxyXG5cclxuXHJcbi8qIENMSVAgRVZFTlRcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBJbnRlcm5hbCBldmVudCBzdGF0ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxDbGlwRXZlbnQsIHtcclxuICogICAgIHRhcmdldDogQ2xpcHxudWxsLFxyXG4gKiAgICAgY3VycmVudFRhcmdldDogQ2xpcHxudWxsXHJcbiAqIH0+fVxyXG4gKi9cclxuY29uc3QgX2V2ZW50U3RhdGVzID0gbmV3IFdlYWtNYXAoKVxyXG5cclxuLyoqXHJcbiAqIEV2ZW50IGRpc3BhdGNoZWQgYnkgYSBjbGlwLlxyXG4gKi9cclxuY2xhc3MgQ2xpcEV2ZW50IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSBjbGlwIGV2ZW50LlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0geyp9IFtkZXRhaWxdIEV2ZW50IGRhdGEuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKHR5cGUsIGRldGFpbCkge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIF9ldmVudFN0YXRlcy5zZXQodGhpcywge1xyXG4gICAgICAgICAgICB0YXJnZXQ6IG51bGwsXHJcbiAgICAgICAgICAgIGN1cnJlbnRUYXJnZXQ6IG51bGxcclxuICAgICAgICB9KVxyXG5cclxuICAgICAgICBPYmplY3QuZGVmaW5lUHJvcGVydGllcyh0aGlzLCB7XHJcbiAgICAgICAgICAgIHR5cGU6IHtcclxuICAgICAgICAgICAgICAgIHZhbHVlOiB0eXBlLFxyXG4gICAgICAgICAgICAgICAgZW51bWVyYWJsZTogdHJ1ZVxyXG4gICAgICAgICAgICB9LFxyXG4gICAgICAgICAgICBkZXRhaWw6IHtcclxuICAgICAgICAgICAgICAgIHZhbHVlOiBkZXRhaWwsXHJcbiAgICAgICAgICAgICAgICBlbnVtZXJhYmxlOiB0cnVlXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB0aGF0IGluaXRpYXRlZCB0aGUgY3VycmVudCBkaXNwYXRjaC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCB0YXJnZXQoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9ldmVudFN0YXRlcy5nZXQodGhpcykudGFyZ2V0XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHdob3NlIGxpc3RlbmVycyBhcmUgY3VycmVudGx5IGJlaW5nIGNhbGxlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjdXJyZW50VGFyZ2V0KCkge1xyXG4gICAgICAgIHJldHVybiBfZXZlbnRTdGF0ZXMuZ2V0KHRoaXMpLmN1cnJlbnRUYXJnZXRcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuLyoqXHJcbiAqIENsaXAgRXJyb3IuXHJcbiAqL1xyXG5jbGFzcyBDbGlwRXJyb3IgZXh0ZW5kcyBFcnJvciB7XHJcblxyXG4gICAgLy8gQ8OzZGlnb3MgZGUgZXJyb3I6XHJcbiAgICBzdGF0aWMgYWxyZWFkeURlZmluZWQgICA9ICdhbHJlYWR5X2RlZmluZWQnXHJcbiAgICBzdGF0aWMgcm9vdFJlcXVpcmVkICAgICA9ICdyb290X3JlcXVpcmVkJ1xyXG4gICAgc3RhdGljIGxvYWRGYWlsZWQgICAgICAgPSAnbG9hZF9mYWlsZWQnXHJcbiAgICBzdGF0aWMgbm90RGVmaW5lZCAgICAgICA9ICdub3RfZGVmaW5lZCdcclxuICAgIHN0YXRpYyBub3RGb3VuZCAgICAgICAgID0gJ25vdF9mb3VuZCdcclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbnN0cnVjdG9yLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG1lc3NhZ2UgRGVzY3JpcGNpw7NuIGRlbCBlcnJvci5cclxuICAgICAqIEBwYXJhbSB7eyBjb2RlPzogc3RyaW5nLCBjYXVzZT86IEVycm9yIHwgRXJyb3JbXSB9fSBbb3B0aW9uc10gT3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKG1lc3NhZ2UsIHsgY29kZSA9IG51bGwsIGNhdXNlIH0gPSB7fSkge1xyXG4gICAgICAgIHN1cGVyKFN0cmluZyhtZXNzYWdlKSwgY2F1c2UgIT09IHVuZGVmaW5lZCA/IHsgY2F1c2UgfSA6IHVuZGVmaW5lZClcclxuXHJcbiAgICAgICAgdGhpcy5uYW1lID0gJ0NsaXBFcnJvcidcclxuICAgICAgICB0aGlzLmNvZGUgPSBjb2RlXHJcblxyXG4gICAgICAgIGlmIChFcnJvci5jYXB0dXJlU3RhY2tUcmFjZSkge1xyXG4gICAgICAgICAgICBFcnJvci5jYXB0dXJlU3RhY2tUcmFjZSh0aGlzLCBDbGlwRXJyb3IpXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG59XHJcblxyXG5cclxuLyogUkVOREVSIENPTlRFWFRcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBCdWlsZHMgSFRNTCBvdXRwdXQgYW5kIHJlc29sdmVzIG5lc3RlZCBjbGlwIGFuZCB0ZW1wbGF0ZSBpbmNsdXNpb25zLlxyXG4gKlxyXG4gKiBFYWNoIGNvbnRleHQgYmVsb25ncyB0byBhIGNsaXAgYW5kIHJlcHJlc2VudHMgYSBzaW5nbGUgcmVuZGVyaW5nIG9wZXJhdGlvbi4gSW5jbHVzaW9uIG1hcmtlcnMgbXVzdCBhcHBlYXIgZXhhY3RseSBcclxuICogb25jZSBpbiB0aGUgZ2VuZXJhdGVkIEhUTUwuXHJcbiAqL1xyXG5jbGFzcyBSZW5kZXJDb250ZXh0IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEhUTUwgb3V0cHV0IGNodW5rcy5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7c3RyaW5nW119XHJcbiAgICAgKi9cclxuICAgICNvdXQgPSBbXVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCBhc3NvY2lhdGVkIHdpdGggdGhpcyByZW5kZXJpbmcgb3BlcmF0aW9uLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfVxyXG4gICAgICovXHJcbiAgICAjY2xpcCA9IG51bGxcclxuXHJcbiAgICAvKipcclxuICAgICAqIFBlbmRpbmcgaW5jbHVzaW9ucywgaW4gcmVnaXN0cmF0aW9uIG9yZGVyLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtBcnJheTx7bmFtZTogc3RyaW5nLCBvcHRpb25zOiBPYmplY3R9Pn1cclxuICAgICAqL1xyXG4gICAgI2luY2x1ZGVzID0gW11cclxuXHJcbiAgICAvKipcclxuICAgICAqIFdoZXRoZXIgcmVzb2x1dGlvbiBoYXMgc3RhcnRlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqL1xyXG4gICAgI3Jlc29sdmVTdGFydGVkID0gZmFsc2VcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSByZW5kZXJpbmcgY29udGV4dCBhc3NvY2lhdGVkIHdpdGggYSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Q2xpcH0gY2xpcCBBc3NvY2lhdGVkIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKGNsaXApIHtcclxuICAgICAgICB0aGlzLiNjbGlwID0gY2xpcFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVnaXN0ZXJzIGFuIGluY2x1c2lvbiBhbmQgcmV0dXJucyBpdHMgSFRNTCBjb21tZW50IG1hcmtlci5cclxuICAgICAqXHJcbiAgICAgKiBOYW1lcyBiZWdpbm5pbmcgd2l0aCB0aGUgY2xpcCBwcmVmaXggaWRlbnRpZnkgY2xpcHMuIE90aGVyIG5hbWVzIGlkZW50aWZ5IHRlbXBsYXRlcy5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgcmV0dXJuZWQgbWFya2VyIG11c3QgYmUgaW5jb3Jwb3JhdGVkIGludG8gdGhlIEhUTUwgb3V0cHV0LiBJbmNsdXNpb24gb3B0aW9ucyBhcmUgc2hhbGxvdy1jb3BpZWQgd2hlbiByZWdpc3RlcmVkLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIENsaXAgb3IgdGVtcGxhdGUgbmFtZS5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gSW5jbHVzaW9uIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBIVE1MIGNvbW1lbnQgbWFya2VyLlxyXG4gICAgICovXHJcbiAgICBpbmNsdWRlKG5hbWUsIG9wdGlvbnMpIHtcclxuICAgICAgICB0aGlzLiNhc3NlcnRSZXNvbHZlTm90U3RhcnRlZCgpXHJcblxyXG4gICAgICAgIGNvbnN0IGluZGV4ID0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoXHJcbiAgICAgICAgdGhpcy4jaW5jbHVkZXMucHVzaCh7IG5hbWUsIG9wdGlvbnMgfSlcclxuXHJcbiAgICAgICAgcmV0dXJuIGA8IS0tW2NsaXAtc2xvdDoke2luZGV4fV0tLT5gXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBcHBlbmRzIGEgdmFsdWUgdG8gdGhlIEhUTUwgb3V0cHV0LlxyXG4gICAgICpcclxuICAgICAqIFRoZSB2YWx1ZSBpcyBjb252ZXJ0ZWQgdG8gYSBzdHJpbmcgYmVmb3JlIG9wdGlvbmFsbHkgYmVpbmcgZXNjYXBlZC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0geyp9IHZhbHVlIFZhbHVlIHRvIGFwcGVuZC5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW2VzYz1mYWxzZV0gV2hldGhlciB0byBlc2NhcGUgSFRNTCBzcGVjaWFsIGNoYXJhY3RlcnMuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZH1cclxuICAgICAqL1xyXG4gICAgcHJpbnQodmFsdWUsIGVzYyA9IGZhbHNlKSB7XHJcbiAgICAgICAgdGhpcy4jYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKVxyXG5cclxuICAgICAgICB2YWx1ZSA9IFN0cmluZyh2YWx1ZSlcclxuICAgICAgICB0aGlzLiNvdXQucHVzaChlc2MgPyB0aGlzLmVzY2FwZSh2YWx1ZSkgOiB2YWx1ZSlcclxuICAgIH1cclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBQYXJzZXMgdGhlIGFjY3VtdWxhdGVkIEhUTUwgYW5kIHJlc29sdmVzIGFsbCByZWdpc3RlcmVkIGluY2x1c2lvbnMuXHJcbiAgICAgKlxyXG4gICAgICogSW5jbHVzaW9uIG1hcmtlcnMgYXJlIGxvY2F0ZWQgYmVmb3JlIHJlc29sdmluZyBhbnkgaW5jbHVzaW9uLlxyXG4gICAgICogSW5jbHVzaW9ucyBhcmUgdGhlbiByZXNvbHZlZCBzZXF1ZW50aWFsbHkgaW4gcmVnaXN0cmF0aW9uIG9yZGVyLlxyXG4gICAgICpcclxuICAgICAqIFRoZSByZXN1bHRpbmcgbm9kZXMgYmVsb25nIHRvIGEgZGV0YWNoZWQgRG9jdW1lbnRGcmFnbWVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxEb2N1bWVudEZyYWdtZW50Pn0gUmVuZGVyZWQgSFRNTCBmcmFnbWVudC5cclxuICAgICAqIEB0aHJvd3Mge0Vycm9yfSBJZiBhbiBpbmNsdXNpb24gbWFya2VyIGlzIGludmFsaWQsIGR1cGxpY2F0ZWQgb3IgbWlzc2luZy5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVzb2x2ZSgpIHtcclxuICAgICAgICBpZiAodGhpcy4jcmVzb2x2ZVN0YXJ0ZWQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignUmVuZGVyIGNvbnRleHQgcmVzb2x1dGlvbiBoYXMgYWxyZWFkeSBzdGFydGVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0aGlzLiNyZXNvbHZlU3RhcnRlZCA9IHRydWVcclxuXHJcbiAgICAgICAgY29uc3QgdGVtcGxhdGUgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCd0ZW1wbGF0ZScpXHJcbiAgICAgICAgdGVtcGxhdGUuaW5uZXJIVE1MID0gdGhpcy4jb3V0LmpvaW4oJycpXHJcblxyXG4gICAgICAgIGNvbnN0IHNsb3RzID0gbmV3IE1hcCgpXHJcblxyXG4gICAgICAgIGNvbnN0IHdhbGtlciA9IGRvY3VtZW50LmNyZWF0ZVRyZWVXYWxrZXIodGVtcGxhdGUuY29udGVudCwgTm9kZUZpbHRlci5TSE9XX0NPTU1FTlQpXHJcblxyXG4gICAgICAgIHdoaWxlICh3YWxrZXIubmV4dE5vZGUoKSkge1xyXG4gICAgICAgICAgICBjb25zdCBub2RlID0gd2Fsa2VyLmN1cnJlbnROb2RlXHJcbiAgICAgICAgICAgIGNvbnN0IG1hdGNoID0gL15cXFtjbGlwLXNsb3Q6KDB8WzEtOV1cXGQqKVxcXSQvLmV4ZWMobm9kZS5kYXRhKVxyXG5cclxuICAgICAgICAgICAgaWYgKCFtYXRjaCkge1xyXG4gICAgICAgICAgICAgICAgY29udGludWVcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgY29uc3QgaW5kZXggPSBOdW1iZXIobWF0Y2hbMV0pXHJcblxyXG4gICAgICAgICAgICBpZiAoaW5kZXggPj0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoIHx8IHNsb3RzLmhhcyhpbmRleCkpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgaW5jbHVkZSBzbG90OiAke25vZGUuZGF0YX1gKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBzbG90cy5zZXQoaW5kZXgsIG5vZGUpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoc2xvdHMuc2l6ZSAhPT0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEluY2x1ZGVzIG1pc21hdGNoOiAke3Nsb3RzLnNpemV9IHZzICR7dGhpcy4jaW5jbHVkZXMubGVuZ3RofWApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuI2luY2x1ZGVzLmxlbmd0aDsgaSsrKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHsgbmFtZSwgb3B0aW9ucyB9ID0gdGhpcy4jaW5jbHVkZXNbaV1cclxuXHJcbiAgICAgICAgICAgIGlmIChuYW1lLnN0YXJ0c1dpdGgoX2NsaXBQcmVmaXgpKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBjbGlwID0gYXdhaXQgY2xpcHMuY3JlYXRlKG5hbWUuc3Vic3RyaW5nKF9jbGlwUHJlZml4Lmxlbmd0aCksIG9wdGlvbnMpXHJcblxyXG4gICAgICAgICAgICAgICAgYXdhaXQgY2xpcC5pbmNsdWRlKHNsb3RzLmdldChpKSwgeyAuLi5vcHRpb25zLCBwb3NpdGlvbjogQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlIH0pXHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBmcmFnbWVudCA9IGF3YWl0IGNsaXBzLnJlbmRlcih0aGlzLiNjbGlwLCBuYW1lLCBvcHRpb25zKVxyXG5cclxuICAgICAgICAgICAgICAgIHNsb3RzLmdldChpKS5yZXBsYWNlV2l0aChmcmFnbWVudClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRlbXBsYXRlLmNvbnRlbnRcclxuICAgIH1cclxuXHJcbiAgICAjYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuI3Jlc29sdmVTdGFydGVkKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ0Nhbm5vdCBtb2RpZnkgYSByZW5kZXIgY29udGV4dCBhZnRlciByZXNvbHV0aW9uIGhhcyBzdGFydGVkLicpXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29uY2F0ZW5hdGVzIHRoZSByZXN1bHRzIG9mIGEgc3luY2hyb25vdXMgY2FsbGJhY2sgb3ZlciBhbiBpdGVyYWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgY2FsbGJhY2sgcmVjZWl2ZXMgZWFjaCBpdGVtIGFuZCBpdHMgemVyby1iYXNlZCBpdGVyYXRpb24gaW5kZXgsXHJcbiAgICAgKiB3aXRoIHRoZSBhc3NvY2lhdGVkIGNsaXAgYXMgaXRzIHRoaXMgdmFsdWUuXHJcbiAgICAgKiBOdWxsIGFuZCB1bmRlZmluZWQgcmVzdWx0cyBhcmUgb21pdHRlZC4gUmVzdWx0cyBhcmUgbm90IEhUTUwtZXNjYXBlZC5cclxuICAgICAqIE51bGwgb3IgdW5kZWZpbmVkIGl0ZW1zIGFyZSB0cmVhdGVkIGFzIGFuIGVtcHR5IGl0ZXJhYmxlLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7SXRlcmFibGU8Kj58bnVsbHx1bmRlZmluZWR9IGl0ZW1zIEl0ZW1zIHRvIGl0ZXJhdGUgb3Zlci5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oKiwgbnVtYmVyKTogKn0gY2FsbGJhY2sgU3luY2hyb25vdXMgcmVuZGVyaW5nIGNhbGxiYWNrLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ29uY2F0ZW5hdGVkIGNhbGxiYWNrIHJlc3VsdHMuXHJcbiAgICAgKi9cclxuICAgIGVhY2goaXRlbXMsIGNhbGxiYWNrKSB7XHJcbiAgICAgICAgY29uc3Qgb3V0ID0gW11cclxuICAgICAgICBcclxuICAgICAgICBsZXQgaW5kZXggPSAwXHJcbiAgICAgICAgZm9yIChjb25zdCBpdGVtIG9mIGl0ZW1zID8/IFtdKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gY2FsbGJhY2suY2FsbCh0aGlzLiNjbGlwLCBpdGVtLCBpbmRleCsrKVxyXG5cclxuICAgICAgICAgICAgaWYgKHZhbHVlICE9IG51bGwpIHtcclxuICAgICAgICAgICAgICAgIG91dC5wdXNoKHZhbHVlKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gb3V0LmpvaW4oJycpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb252ZXJ0cyBhIHZhbHVlIHRvIGEgc3RyaW5nIGFuZCBlc2NhcGVzIEhUTUwgc3BlY2lhbCBjaGFyYWN0ZXJzLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Kn0gdmFsdWUgVmFsdWUgdG8gZXNjYXBlLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gRXNjYXBlZCBzdHJpbmcuXHJcbiAgICAgKi9cclxuICAgIGVzY2FwZSh2YWx1ZSkge1xyXG4gICAgICAgIHJldHVybiBlc2NhcGUuaHRtbCh2YWx1ZSlcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKiBDTElQUyBPQkpFQ1RcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcblxyXG4vKipcclxuICogRm9ybWF0byBkZWwgbm9tYnJlIGRlIGxvcyBjbGlwcyAocGF0aC1saWtlKSwgdW5vIG8gdmFyaW9zIHNlZ21lbnRvcyBzZXBhcmFkb3MgXHJcbiAqIHBvciBcIi9cIiwgY2FkYSBzZWdtZW50bzogW0EtWmEtejAtOV8tXStcclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtSZWdFeHB9XHJcbiAqIEBjb25zdGFudFxyXG4gKi8gXHJcbmNvbnN0IF9jbGlwTmFtZVJlZ2V4cCA9IC9eW0EtWmEtejAtOV8tXSsoPzpcXC9bQS1aYS16MC05Xy1dKykqJC87XHJcblxyXG4vKipcclxuICogTG9uZ2l0dWQgbcOheGltYSBwZXJtaXRpZGEgcGFyYSBsb3Mgbm9tYnJlcyBkZSBjbGlwLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge251bWJlcn1cclxuICogQGNvbnN0YW50XHJcbiAqL1xyXG5jb25zdCBfY2xpcE5hbWVNYXhMZW5ndGggPSAyNTY7XHJcblxyXG4vKipcclxuICogQWp1c3RlcyBkZSBjb25maWd1cmFjacOzbi5cclxuICogQHR5cGUge09iamVjdH1cclxuICogQHByaXZhdGVcclxuICogQGNvbnN0YW50XHJcbiAqL1xyXG5jb25zdCBfc2V0dGluZ3MgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgYWN0aXZhciBlbCBtb2RvIGRlIGRlcHVyYWNpw7NuLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICBkZWJ1ZzogZmFsc2UsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSdXRhIGJhc2UgZG9uZGUgc2UgdWJpY2EgbGEgZGVmaW5pY2nDs24gZGUgbG9zIGNsaXBzLlxyXG4gICAgICogQHR5cGUge3N0cmluZ31cclxuICAgICAqIEBkZWZhdWx0ICcvY2xpcHMnXHJcbiAgICAgKi9cclxuICAgIGJhc2VQYXRoOiAnL2NsaXBzJyxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluZGljYSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRvcy5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgc3R5bGVzQnVuZGxlZDogZmFsc2UsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgbGFzIHBsYW50aWxsYXMgZXN0w6FuIHByZS1lbXBhcXVldGFkYXMuXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIHRlbXBsYXRlc0J1bmRsZWQ6IGZhbHNlXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBUaXBvcyBkZSBjbGlwcyByZWdpc3RyYWRvcyBwb3Igbm9tYnJlLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge01hcDxzdHJpbmcsIHR5cGVvZiBDbGlwPn1cclxuICovXHJcbmNvbnN0IF9jbGlwVHlwZXMgPSBuZXcgTWFwKClcclxuXHJcbi8qKlxyXG4gKiBJbXBvcnRhY2lvbmVzIGRlIGNsaXBzIHBlbmRpZW50ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIFByb21pc2U+fVxyXG4gKi9cclxuY29uc3QgX3BlbmRpbmdJbXBvcnRzID0gbmV3IE1hcCgpXHJcblxyXG4vKipcclxuICogRGVmaW5pY2lvbmVzIGRlIGNsaXBzIHBlbmRpZW50ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIFByb21pc2U+fVxyXG4gKi9cclxuY29uc3QgX3BlbmRpbmdEZWZpbml0aW9ucyA9IG5ldyBNYXAoKVxyXG5cclxuXHJcbi8qKlxyXG4gKiBUT0RPOiBGYWx0YSBkb2N1bWVudGFjacOzbi5cclxuICogXHJcbiAqIEBuYW1lc3BhY2VcclxuICovXHJcbmNvbnN0IGNsaXBzID0ge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQWN0dWFsaXphIGxvcyBhanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuIGVzcGVjaWZpY2Fkb3MuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gc2V0dGluZ3MgQWp1c3RlcyBkZSBjb25maWd1cmFjacOzbi5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLmRlYnVnXSBJbmRpY2Egc2kgYWN0aXZhciBlbCBtb2RvIGRlYnVnLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9ICBbc2V0dGluZ3MuYmFzZVBhdGhdIFJ1dGEgYmFzZSBkb25kZSBzZSBsb2NhbGl6YSBsYSBkZWZpbmljacOzbiBkZSBsb3MgY2xpcHMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy5zdHlsZXNCdW5kbGVkXSBJbmRpY2Egc2kgbG9zIGVzdGlsb3MgZXN0w6FuIHByZS1lbXBhcXVldGFkb3MuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy50ZW1wbGF0ZXNCdW5kbGVkXSBJbmRpY2Egc2kgbGFzIHBsYW50aWxsYXMgZXN0w6FuIHByZS1lbXBhcXVldGFkYXMuXHJcbiAgICAgKi9cclxuICAgIHNldHVwKHNldHRpbmdzKSB7XHJcbiAgICAgICAgT2JqZWN0LmFzc2lnbihfc2V0dGluZ3MsIHNldHRpbmdzKTtcclxuICAgIH0sXHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogRGVmaW5lcyBhIG5ldyBjbGlwIHR5cGUuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVW5pcXVlIGNsaXAgbmFtZS5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBwcm90byBDbGlwIHByb3RvdHlwZS5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gUmVzb2x2ZXMgdG8gdGhlIG5ldyBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBkZWZpbmUobmFtZSwgcHJvdG8pIHtcclxuICAgICAgICBpZiAoYXJndW1lbnRzLmxlbmd0aCA9PT0gMSAmJiB0eXBlb2YgbmFtZSA9PT0gJ29iamVjdCcgJiYgbmFtZSAhPT0gbnVsbCkge1xyXG4gICAgICAgICAgICBjb25zdCBlbnRyaWVzID0gbmFtZSBpbnN0YW5jZW9mIE1hcCA/IFsuLi5uYW1lXSA6IE9iamVjdC5lbnRyaWVzKG5hbWUpXHJcbiAgICAgICAgICAgIHJldHVybiBQcm9taXNlLmFsbChlbnRyaWVzLm1hcCgoW25hbWUsIHByb3RvXSkgPT4gY2xpcHMuZGVmaW5lKG5hbWUsIHByb3RvKSkpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSB2YWxpZGEgeSBub3JtYWxpemEgZWwgbm9tYnJlLlxyXG4gICAgICAgIGlmICh0eXBlb2YgbmFtZSAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IHN0cmluZyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbmFtZSA9IG5hbWUudHJpbSgpXHJcblxyXG4gICAgICAgIGlmICghbmFtZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogZW1wdHkgc3RyaW5nLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAobmFtZS5sZW5ndGggPiBfY2xpcE5hbWVNYXhMZW5ndGgpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFJhbmdlRXJyb3IoYEludmFsaWQgY2xpcCBuYW1lOiB0b28gbG9uZyAoJHtuYW1lLmxlbmd0aH0gPiAke19jbGlwTmFtZU1heExlbmd0aH0pLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIV9jbGlwTmFtZVJlZ2V4cC50ZXN0KG5hbWUpKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBleHBlY3RlZCBwYXRoLWxpa2Ugc3RyaW5nIHdpdGhvdXQgbGVhZGluZyBvciB0cmFpbGluZyBzbGFzaC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbGV0IHBlbmRpbmdcclxuICAgICAgICBcclxuICAgICAgICB3aGlsZSAoKHBlbmRpbmcgPSBfcGVuZGluZ0RlZmluaXRpb25zLmdldChuYW1lKSkpIHtcclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGF3YWl0IHBlbmRpbmdcclxuICAgICAgICAgICAgfSBjYXRjaCB7fVxyXG4gICAgICAgIH1cclxuICAgICAgICBcclxuICAgICAgICBwZW5kaW5nID0gUHJvbWlzZS5yZXNvbHZlKClcclxuICAgICAgICAgICAgLnRoZW4oKCkgPT4gX2RlZmluZUNsaXAobmFtZSwgcHJvdG8pKVxyXG4gICAgICAgICAgICAuZmluYWxseSgoKSA9PiBfcGVuZGluZ0RlZmluaXRpb25zLmRlbGV0ZShuYW1lKSlcclxuXHJcbiAgICAgICAgX3BlbmRpbmdEZWZpbml0aW9ucy5zZXQobmFtZSwgcGVuZGluZylcclxuXHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhIHVuYSBudWV2YSBpbnN0YW5jaWEgZGVsIHRpcG8gZGUgY2xpcCBlc3BlY2lmaWNhZG8gcG9yIG5vbWJyZS5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgdGlwbyBkZSBjbGlwIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7Q2xpcE9wdGlvbnN9IFtvcHRpb25zXSBPcGNpb25lcyBkZSBjcmVhY2nDs24gZGVsIGNsaXAuXHJcbiAgICAgKiBAcmV0dXJuIHtDbGlwfSBJbnN0YW5jaWEgZGVsIGNsaXAgY3JlYWRhLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBjcmVhdGUobmFtZSwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiBuYW1lICE9PSBcInN0cmluZ1wiIHx8ICEobmFtZSA9IG5hbWUudHJpbSgpKSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogbm9uLWVtcHR5IHN0cmluZyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuICAgICAgICBsZXQgY2xpcCA9IGF3YWl0IF9sb29rdXBDbGlwKG5hbWUpXHJcbiAgICAgICAgaWYgKCFjbGlwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYENsaXAgXCIke25hbWV9XCIgaXMgbm90IGRlZmluZWQuYCwgeyBjb2RlOiBDbGlwRXJyb3Iubm90RGVmaW5lZCB9KVxyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm4gbmV3IGNsaXAob3B0aW9ucylcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmNsdXllIHVuIGNsaXAgbyB1bmEgcGxhbnRpbGxhIGVuIGVsIGVsZW1lbnRvIG8gc2VsZWN0b3IgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCBjbGlwIG8gcGxhbnRpbGxhIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7RWxlbWVudH0gdGFyZ2V0IEVsZW1lbnRvIGVzcGVjaWZpY2Fkby4gXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIE9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8Q2xpcD59IEluc3RhbmNpYSBkZWwgY2xpcC5cclxuICAgICAqIEBzZWUgQ2xpcCNjcmVhdGVcclxuICAgICAqIEBzZWUgQ2xpcCNpbmNsdWRlXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGluY2x1ZGUobmFtZSwgdGFyZ2V0LCBvcHRpb25zKSB7XHJcbiAgICAgICAgcmV0dXJuIChhd2FpdCB0aGlzLmNyZWF0ZShuYW1lLCBvcHRpb25zKSkuaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMpOyBcclxuICAgIH1cclxuXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBMb29rcyB1cCBhIGNsaXAgYnkgbmFtZSwgaW1wb3J0aW5nIGl0cyBkZWZpbml0aW9uIGlmIGl0IGlzIG5vdCByZWdpc3RlcmVkLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBUaGUgY2xpcCBuYW1lLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IEEgcHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2xvb2t1cENsaXAobmFtZSkge1xyXG4gICAgY29uc3QgdHlwZSA9IF9jbGlwVHlwZXMuZ2V0KG5hbWUpXHJcbiAgICBpZiAodHlwZSkge1xyXG4gICAgICAgIHJldHVybiB0eXBlXHJcbiAgICB9XHJcblxyXG4gICAgbGV0IHBlbmRpbmcgXHJcbiAgICBcclxuICAgIHBlbmRpbmcgPSBfcGVuZGluZ0RlZmluaXRpb25zLmdldChuYW1lKVxyXG4gICAgaWYgKHBlbmRpbmcpIHtcclxuICAgICAgICByZXR1cm4gcGVuZGluZ1xyXG4gICAgfVxyXG5cclxuICAgIHBlbmRpbmcgPSBfcGVuZGluZ0ltcG9ydHMuZ2V0KG5hbWUpXHJcbiAgICBpZiAocGVuZGluZykge1xyXG4gICAgICAgIHJldHVybiBwZW5kaW5nXHJcbiAgICB9XHJcblxyXG4gICAgcGVuZGluZyA9IFByb21pc2UucmVzb2x2ZSgpXHJcbiAgICAgICAgLnRoZW4oKCkgPT4gX2ltcG9ydENsaXAobmFtZSkpXHJcbiAgICAgICAgLmZpbmFsbHkoKCkgPT4gX3BlbmRpbmdJbXBvcnRzLmRlbGV0ZShuYW1lKSlcclxuXHJcbiAgICBfcGVuZGluZ0ltcG9ydHMuc2V0KG5hbWUsIHBlbmRpbmcpXHJcblxyXG4gICAgcmV0dXJuIHBlbmRpbmdcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gX2xvYWRCdW5kbGUocGF0aCkge1xyXG4gICAgdHJ5IHtcclxuICAgICAgICBhd2FpdCBjbGlwcy5kZWZpbmUoYXdhaXQgaW1wb3J0KHBhdGgpKVxyXG4gICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gbG9hZCBidW5kbGUgXCIke3BhdGh9XCIuYCwge1xyXG4gICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgY2F1c2VcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG59XHJcblxyXG4vKipcclxuICogQ2FyZ2EgZWwgbWFuZWphZG9yIGRlIHVuIGNsaXAgZXNwZWNpZmljYWRvIHBvciBub21icmUuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIGNsaXAuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gVGlwbyBkZWwgY2xpcCBjYXJnYWRvLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2ltcG9ydENsaXAobmFtZSkge1xyXG4gICAgaWYgKF9zZXR0aW5ncy5idW5kbGVzKSB7XHJcbiAgICAgICAgZm9yIChjb25zdCBidW5kbGUgb2YgX3NldHRpbmdzLmJ1bmRsZXMpIHtcclxuICAgICAgICAgICAgaWYgKGJ1bmRsZS5wYXR0ZXJuLnRlc3QobmFtZSkpIHtcclxuICAgICAgICAgICAgICAgIGF3YWl0IF9sb2FkQnVuZGxlKGJ1bmRsZS5wYXRoKVxyXG4gICAgICAgICAgICAgICAgY29uc3QgdHlwZSA9IF9jbGlwVHlwZXMuZ2V0KG5hbWUpXHJcbiAgICAgICAgICAgICAgICBpZiAodHlwZSkge1xyXG4gICAgICAgICAgICAgICAgICAgIHJldHVybiB0eXBlXHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAvLyBUT0RPOiBFdmFsdWFyIHNpIGxhbnphciB1biBlcnJvciBzaSBlbCBjbGlwIG5vIHNlIGRlZmluacOzIGVuIGVsIGJ1bmRsZS4gXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgZXJyb3JzID0gW11cclxuXHJcbiAgICBmb3IgKGNvbnN0IHBhdGggb2YgW1xyXG4gICAgICAgICAgICBgJHtfc2V0dGluZ3MuYmFzZVBhdGh9LyR7bmFtZX0uanNgLFxyXG4gICAgICAgICAgICBgJHtfc2V0dGluZ3MuYmFzZVBhdGh9LyR7bmFtZX0vaW5kZXguanNgXSkge1xyXG4gICAgICAgICAgICAgICAgXHJcbiAgICAgICAgbGV0IHByb3RvXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICh7IGRlZmF1bHQ6IHByb3RvIH0gPSBhd2FpdCBpbXBvcnQocGF0aCkpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgZXJyb3JzLnB1c2gobmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGltcG9ydCBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCIuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZVxyXG4gICAgICAgICAgICB9KSlcclxuICAgICAgICAgICAgY29udGludWVcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNpIGxhIGRlZmluaWNpw7NuIGNhcmdhZGEgbm8gZXMgdsOhbGlkYSwgbm8gc2UgaW50ZW50YSBsYSBzaWd1aWVudGUgcnV0YS5cclxuICAgICAgICBpZiAocHJvdG8gPT09IG51bGwgfHwgdHlwZW9mIHByb3RvICE9PSAnb2JqZWN0Jykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGNsaXAgXCIke25hbWV9XCIgaW4gXCIke3BhdGh9XCI6IGRlZmF1bHQgZXhwb3J0IG11c3QgYmUgYW4gb2JqZWN0LmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSByZWdpc3RyYSB5IGRldnVlbHZlIGVsIHRpcG8gY2FyZ2Fkby5cclxuICAgICAgICByZXR1cm4gY2xpcHMuZGVmaW5lKG5hbWUsIHByb3RvKVxyXG4gICAgfVxyXG5cclxuICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEFsbCBpbXBvcnQgYXR0ZW1wdHMgZm9yIGNsaXAgXCIke25hbWV9XCIgZmFpbGVkLmAsIHtcclxuICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICBjYXVzZTogZXJyb3JzXHJcbiAgICB9KVxyXG59XHJcblxyXG4vKipcclxuICogRGVmaW5lcyBhIG5ldyBjbGlwIHR5cGUuXHJcbiAqXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIFVuaXF1ZSBjbGlwIG5hbWUuXHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBwcm90byBDbGlwIHByb3RvdHlwZS5cclxuICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBSZXNvbHZlcyB0byB0aGUgbmV3IGNsaXAgY29uc3RydWN0b3IuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfZGVmaW5lQ2xpcChuYW1lLCBwcm90bykge1xyXG5cclxuICAgIC8vIFNlIGNvbXBydWViYSBxdWUgZWwgdGlwbyBubyBlc3TDqSB5YSBkZWZpbmlkby5cclxuICAgIGlmIChfY2xpcFR5cGVzLmhhcyhuYW1lKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYENsaXAgXCIke25hbWV9XCIgaXMgYWxyZWFkeSBkZWZpbmVkLmAsIHtcclxuICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmFscmVhZHlEZWZpbmVkXHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSB2YWxpZGEgZWwgb2JqZXRvIHByb3RvdGlwby5cclxuICAgIGlmIChwcm90byA9PT0gbnVsbCB8fCB0eXBlb2YgcHJvdG8gIT09ICdvYmplY3QnKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBwcm90b3R5cGU6IG9iamVjdCByZXF1aXJlZC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlc3VlbHZlIGVsIHRpcG8gYmFzZSBkZWwgY2xpcC5cclxuICAgIGxldCBCYXNlQ2xpcCA9IENsaXBcclxuXHJcbiAgICBpZiAocHJvdG8uZXh0ZW5kcyAhPSBudWxsKSB7XHJcbiAgICAgICAgbGV0IGV4dCA9IHByb3RvLmV4dGVuZHNcclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBleHQgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgZXh0ZW5kczogc3RyaW5nIHJlcXVpcmVkLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBleHQgPSBleHQudHJpbSgpXHJcblxyXG4gICAgICAgIGlmICghZXh0KSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgZXh0ZW5kczogZW1wdHkgc3RyaW5nLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoZXh0ID09PSBuYW1lKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXh0ZW5kczogYSBjbGlwIGNhbm5vdCBleHRlbmQgaXRzZWxmLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICBCYXNlQ2xpcCA9IGF3YWl0IF9sb29rdXBDbGlwKGV4dClcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gbG9hZCBiYXNlIGNsaXAgXCIke2V4dH1cIiBmb3IgY2xpcCBcIiR7bmFtZX1cIi5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIUJhc2VDbGlwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgZXh0ZW5kczogY2xpcCBcIiR7ZXh0fVwiIG5vdCBkZWZpbmVkLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5ub3REZWZpbmVkXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGFkbWl0ZSB1biBvYmpldG8gcGxhbm8gbyB1bm8gcHJldmlhbWVudGUgdmluY3VsYWRvIGEgZXN0YSBjbGFzZSBiYXNlLlxyXG4gICAgY29uc3QgcGFyZW50ID0gT2JqZWN0LmdldFByb3RvdHlwZU9mKHByb3RvKVxyXG5cclxuICAgIGlmIChwYXJlbnQgIT09IE9iamVjdC5wcm90b3R5cGUgJiYgcGFyZW50ICE9PSBCYXNlQ2xpcC5wcm90b3R5cGUpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHByb3RvdHlwZTogcGxhaW4gb2JqZWN0IG9yIG9iamVjdCBsaW5rZWQgdG8gdGhlIGJhc2UgY2xpcCBwcm90b3R5cGUgcmVxdWlyZWQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBjcmVhIGxhIGNsYXNlIGRlbCBudWV2byBjbGlwLlxyXG4gICAgY29uc3QgQyA9IGNsYXNzIGV4dGVuZHMgQmFzZUNsaXAge31cclxuXHJcbiAgICAvLyBTZSBlc3RhYmxlY2UgZWwgcHJvdG90aXBvIGJhc2UgcGFyYSBwZXJtaXRpciBlbCB1c28gZGUgc3VwZXIuXHJcbiAgICBPYmplY3Quc2V0UHJvdG90eXBlT2YocHJvdG8sIEJhc2VDbGlwLnByb3RvdHlwZSlcclxuXHJcbiAgICAvLyBTZSBvYnRpZW5lbiBsb3MgZGVzY3JpcHRvcmVzLCBleGNsdXllbmRvIFwiY29uc3RydWN0b3JcIiwgXCJleHRlbmRzXCIgeSBcInN0eWxlc1wiLlxyXG4gICAgY29uc3QgZGVzYyA9IE9iamVjdC5nZXRPd25Qcm9wZXJ0eURlc2NyaXB0b3JzKHByb3RvKVxyXG4gICAgZGVsZXRlIGRlc2MuY29uc3RydWN0b3JcclxuICAgIGRlbGV0ZSBkZXNjLmV4dGVuZHNcclxuICAgIGRlbGV0ZSBkZXNjLnN0eWxlc1xyXG5cclxuICAgIC8vIFNlIGluY29ycG9yYW4gbG9zIG1pZW1icm9zIGFsIHByb3RvdGlwbyBkZSBsYSBjbGFzZS5cclxuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0aWVzKEMucHJvdG90eXBlLCBkZXNjKVxyXG5cclxuICAgIC8vIFNlIGFzaWduYSBhIGxhIGNsYXNlIGVsIG5vbWJyZSBkZWwgdGlwbyBkZSBjbGlwLlxyXG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KEMsICduYW1lJywge1xyXG4gICAgICAgIHZhbHVlOiBuYW1lLFxyXG4gICAgICAgIGNvbmZpZ3VyYWJsZTogdHJ1ZVxyXG4gICAgfSlcclxuXHJcbiAgICAvLyBTZSBpbXBvcnRhbiBsYSBlc3RpbG9zIHZpbmN1bGFkb3MgYWwgY2xpcC5cclxuICAgIGF3YWl0IF9pbXBvcnRDbGlwU3R5bGVzKG5hbWUsIHByb3RvLnN0eWxlcylcclxuXHJcbiAgICAvLyBTZSByZWdpc3RyYSB5IGRldnVlbHZlIGVsIGNvbnN0cnVjdG9yIGRlbCBudWV2byBjbGlwLlxyXG4gICAgX2NsaXBUeXBlcy5zZXQobmFtZSwgQylcclxuICAgIFxyXG4gICAgLy8gU2UgZGV2dWVsdmUgZWwgY29uc3RydWN0b3IgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICByZXR1cm4gQ1xyXG59XHJcblxyXG4vKipcclxuICogSW1wb3J0cyBzdHlsZXMgZm9yIHRoZSBzcGVjaWZpZWQgY2xpcC5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgQ2xpcCBuYW1lLlxyXG4gKiBAcGFyYW0ge3N0cmluZ3xGdW5jdGlvbnxIVE1MU3R5bGVFbGVtZW50fENTU1N0eWxlU2hlZXR9IFtzdHlsZXNdXHJcbiAqIFN0eWxlcyBvciBhIHN5bmNocm9ub3VzIG9yIGFzeW5jaHJvbm91cyBmdW5jdGlvbiB0aGF0IHJldHVybnMgdGhlbS5cclxuICogSWYgb21pdHRlZCBvciB1bmRlZmluZWQsIGF0dGVtcHRzIHRvIGxvYWQgdGhlIGRlZmF1bHQgc3R5bGVzaGVldCB1bmxlc3Mgc3R5bGVzIGFyZSBidW5kbGVkLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx2b2lkPn0gUmVzb2x2ZXMgd2hlbiBzdHlsZSBsb2FkaW5nIGFuZCBpbnNlcnRpb24gYXJlIGNvbXBsZXRlLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2ltcG9ydENsaXBTdHlsZXMobmFtZSwgc3R5bGVzKSB7XHJcbiAgICAvLyBMb3MgZXN0aWxvcyBzZSBwdWVkZW4gZGVmaW5pciBjb21vIHByb3BpZWRhZCBvIGNvbW8gZnVuY2nDs24uXHJcbiAgICBpZiAodHlwZW9mIHN0eWxlcyA9PT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgIHN0eWxlcyA9IGF3YWl0IHN0eWxlcygpXHJcbiAgICB9XHJcbiAgICAvLyBTaSBzZSBkZWZpbmVuIGNvbW8gSFRNTFN0eWxlRWxlbWVudCwgc2UgYcOxYWRlbiBkaXJlY3RhbWVudGUgYWwgaGVhZC5cclxuICAgIGlmIChzdHlsZXMgaW5zdGFuY2VvZiBIVE1MU3R5bGVFbGVtZW50KSB7XHJcbiAgICAgICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChzdHlsZXMpXHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcbiAgICAvLyBTaSBzZSBkZWZpbmVuIGNvbW8gQ1NTU3R5bGVTaGVldCwgc2UgYcOxYWRlbiBhIGxhcyBob2phcyBkZSBlc3RpbG8gYWRvcHRhZGFzLlxyXG4gICAgaWYgKHN0eWxlcyBpbnN0YW5jZW9mIENTU1N0eWxlU2hlZXQpIHtcclxuICAgICAgICBpZiAoIWRvY3VtZW50LmFkb3B0ZWRTdHlsZVNoZWV0cy5pbmNsdWRlcyhzdHlsZXMpKSB7XHJcbiAgICAgICAgICAgIGRvY3VtZW50LmFkb3B0ZWRTdHlsZVNoZWV0cyA9IFsuLi5kb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMsIHN0eWxlc11cclxuICAgICAgICB9XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2kgZWwgY2xpcCBubyBkZWZpbmUgZXN0aWxvcyBlbiBjw7NkaWdvIHkgbm8gZXN0w6FuIGVtcGFxdWV0YWRvcywgc2UgaW50ZW50YSBjYXJnYXIgbGEgaG9qYSBkZSBlc3RpbG9zIHBvciBkZWZlY3RvIFxyXG4gICAgLy8gdWJpY2FkYSBlbiBsYSBtaXNtYSB1YmljYWNpw7NuIHF1ZSBlbCBjbGlwLlxyXG4gICAgaWYgKHN0eWxlcyA9PSBudWxsICYmICFfc2V0dGluZ3Muc3R5bGVzQnVuZGxlZCkge1xyXG4gICAgICAgIC8vIFRPRE86IE3DoXMgcXVlIHVuIGZsYWcgcXVlIG5vcyBpbmRpcXVlIHNpIGxvcyBlc3RpbG9zIGVzdMOhbiBlbXBhcXVldGFkb3MgbyBubywgbG8gcXVlIHJlYWxtZW50ZSBuZWNlc2l0YW1vcyBlcyBcclxuICAgICAgICAvLyB1bmEgZGVmaW5pY2nDs24gZGUgYnVuZGxlcyBjb24gbGEgZXNwZWNpZmljYWNpw7NuIGRlIG5vbWJyZXMgbyBwYXRyb25lcyBkZSBjbGlwcyBpbmNsdWlkb3MgZW4gY2FkYSBidW5kbGUsIGRlIFxyXG4gICAgICAgIC8vIGZvcm1hIHF1ZSBwb2RhbW9zIGludHJvZHVjaXIgYXF1w60gbGEgbMOzZ2ljYSBkZSBjYXJnYSBhZGVjdWFkYS5cclxuICAgICAgICBjb25zdCBwYXRoID0gYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9LyR7Q2xpcC5kZWZhdWx0U3R5bGVzTmFtZX0uY3NzYFxyXG5cclxuICAgICAgICBsZXQgcmVzXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIHJlcyA9IGF3YWl0IGZldGNoKHBhdGgpXHJcblxyXG4gICAgICAgICAgICBpZiAocmVzLm9rKSB7XHJcbiAgICAgICAgICAgICAgICBzdHlsZXMgPSBhd2FpdCByZXMudGV4dCgpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9IGNhdGNoIChlcnIpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGZldGNoIHN0eWxlcyBmb3IgY2xpcCBcIiR7bmFtZX1cIiBmcm9tIFwiJHtwYXRofVwiOiAke2Vyci5tZXNzYWdlfWAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2U6IGVyclxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFyZXMub2spIHtcclxuICAgICAgICAgICAgaWYgKHJlcy5zdGF0dXMgIT09IDQwNCAmJiByZXMuc3RhdHVzICE9PSA0MTApIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBsb2FkIHN0eWxlcyBmb3IgY2xpcCBcIiR7bmFtZX1cIiBmcm9tIFwiJHtwYXRofVwiOiAke3Jlcy5zdGF0dXNUZXh0fSAoJHtyZXMuc3RhdHVzfSlgLCB7XHJcbiAgICAgICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWRcclxuICAgICAgICAgICAgICAgIH0pXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChfc2V0dGluZ3MuZGVidWcpIHtcclxuICAgICAgICAgICAgICAgIGNvbnNvbGUud2FybihgTm8gc3R5bGVzIGZvdW5kIGZvciBjbGlwIFwiJHtuYW1lfVwiIGF0IFwiJHtwYXRofVwiLmApXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcbiAgICAgICAgICAgIFxyXG4gICAgfVxyXG5cclxuICAgIGlmIChzdHlsZXMgPT0gbnVsbCkge1xyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG5cclxuICAgIGlmICh0eXBlb2Ygc3R5bGVzICE9PSAnc3RyaW5nJykge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYEludmFsaWQgc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiOiBzdHJpbmcsIEhUTUxTdHlsZUVsZW1lbnQgb3IgQ1NTU3R5bGVTaGVldCByZXF1aXJlZC5gKVxyXG4gICAgfVxyXG5cclxuICAgIHN0eWxlcyA9IHN0eWxlcy50cmltKClcclxuXHJcbiAgICBpZiAoIXN0eWxlcykge1xyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG5cclxuICAgIGlmICghX3N0eWxlRWxlbWVudCkge1xyXG4gICAgICAgIF9zdHlsZUVsZW1lbnQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzdHlsZScpO1xyXG4gICAgICAgIF9zdHlsZUVsZW1lbnQuaWQgPSAnY2xpcHMtc3R5bGVzJztcclxuICAgICAgICBfc3R5bGVFbGVtZW50LnNldEF0dHJpYnV0ZSgnZGF0YS1zb3VyY2UnLCAnY2xpcHMnKTtcclxuICAgICAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKF9zdHlsZUVsZW1lbnQpO1xyXG4gICAgfVxyXG5cclxuICAgIF9zdHlsZUVsZW1lbnQudGV4dENvbnRlbnQgKz0gYFxcbi8qICR7bmFtZX0gKi9cXG4ke3N0eWxlc31cXG5gO1xyXG59XHJcblxyXG4vLyBHbG9iYWwgc2NvcGVcclxuaWYgKHdpbmRvdykge1xyXG4gICAgd2luZG93LmNsaXBzID0gY2xpcHNcclxufVxyXG5cclxuLy8gRXhwb3J0c1xyXG5leHBvcnQgZGVmYXVsdCBjbGlwcyIsImltcG9ydCBjbGlwcyBmcm9tICcuLi9jbGlwcy5qcydcclxuaW1wb3J0IHVpIGZyb20gJ0Bnb2NsaXBzL3VpLWtpdCdcclxuXHJcbi8qKlxyXG4gKiBUaXBvIGRlIGNsaXAgYmFzZSBwYXJhIGxhIGRlZmluaWNpw7NuIGRlIHZpc3RhcyBxdWUgc2UgcHVlZGVuIGFicmlyIGRlbnRybyBkZSB1biB2aWV3cG9ydC5cclxuICogQGNsYXNzIFZpZXdDbGlwXHJcbiAqL1xyXG5jbGlwcy5kZWZpbmUoJ3ZpZXcnLCB7XHJcblxyXG4gICAgLyoqIEBzZWUgQ2xpcCNjcmVhdGUgKi9cclxuICAgIGNyZWF0ZShvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgc3R5bGVzOiAvKmNzcyovYFxyXG4gICAgICAgIC52aWV3IHtcclxuICAgICAgICAgICAgZGlzcGxheTogYmxvY2s7XHJcbiAgICAgICAgICAgIHBvc2l0aW9uOiBhYnNvbHV0ZTtcclxuICAgICAgICAgICAgdG9wOiAwO1xyXG4gICAgICAgICAgICBsZWZ0OiAwO1xyXG4gICAgICAgICAgICB3aWR0aDogMTAwJTtcclxuICAgICAgICAgICAgaGVpZ2h0OiAxMDAlO1xyXG4gICAgICAgICAgICBib3gtc2l6aW5nOiBib3JkZXItYm94OyAgICAgICAgICAgIFxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLnZpZXdbaGlkZGVuXSB7XHJcbiAgICAgICAgICAgIG9wYWNpdHk6IDA7XHJcbiAgICAgICAgICAgIGRpc3BsYXk6IG5vbmU7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIHRyYW5zaXRpb246IG9wYWNpdHkgMjAwbXMgZWFzZSwgZGlzcGxheSAyMDBtcyBhbGxvdy1kaXNjcmV0ZTtcclxuICAgIGBcclxuXHJcbn0pXHJcblxyXG5cclxuLyoqXHJcbiAqIEFuIGVudHJ5IGluIGEgdmlld3BvcnQncyBuYXZpZ2F0aW9uIHN0YWNrLlxyXG4gKlxyXG4gKiBAdHlwZWRlZiB7T2JqZWN0fSBWaWV3U3RhY2tFbnRyeVxyXG4gKiBAcHJvcGVydHkge3N0cmluZ30gcGF0aCBUaGUgcGF0aCB1c2VkIHRvIG9wZW4gdGhlIHZpZXcuXHJcbiAqIEBwcm9wZXJ0eSB7Vmlld30gdmlldyBUaGUgdmlldyBpbnN0YW5jZSByZXRhaW5lZCBmb3IgYmFjayBuYXZpZ2F0aW9uLlxyXG4gKiBAcHJpdmF0ZVxyXG4gKi9cclxuXHJcbi8qKlxyXG4gKiBUT0RPOiAuLi5cclxuICogQGNsYXNzIFZpZXdwb3J0Q2xpcFxyXG4gKi9cclxuY2xpcHMuZGVmaW5lKCd2aWV3cG9ydCcsIHtcclxuXHJcbiAgICAvKiogQHR5cGUge3N0cmluZ30gKi9cclxuICAgIGV4dGVuZHM6ICd2aWV3JyxcclxuXHJcbiAgICAvKiogQHR5cGUge3N0cmluZ30gKi9cclxuICAgIHN0eWxlczogLypjc3MqL2BcclxuICAgICAgICAudmlld3BvcnQge31cclxuICAgIGAsXHJcblxyXG4gICAgLyoqIEBzZWUgQ2xpcCNjcmVhdGUgKi9cclxuICAgIGNyZWF0ZShvcHRpb25zKSB7XHJcbiAgICAgICAgc3VwZXIuY3JlYXRlKG9wdGlvbnMpXHJcbiAgICAgICAgXHJcbiAgICAgICAgLyoqXHJcbiAgICAgICAgICogTWFwZW8gZGUgcnV0YXMuXHJcbiAgICAgICAgICogQHR5cGUge1ZpZXdwb3J0Um91dGVOb2RlW119XHJcbiAgICAgICAgICovXHJcbiAgICAgICAgdGhpcy5yb3V0ZXMgPSBvcHRpb25zLnJvdXRlcyB8fCBbXVxyXG5cclxuICAgICAgICAvKipcclxuICAgICAgICAgKiBQaWxhIGRlIHJ1dGFzIHkgdmlzdGFzIGNhcmdhZGFzLlxyXG4gICAgICAgICAqIEB0eXBlIHtWaWV3U3RhY2tFbnRyeVtdfVxyXG4gICAgICAgICAqL1xyXG4gICAgICAgIHRoaXMuc3RhY2sgPSBbXVxyXG4gICAgfSxcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI3JlbmRlciAqL1xyXG4gICAgYXN5bmMgcmVuZGVyKGN0eCwgb3B0aW9ucykge1xyXG4gICAgICAgIHJldHVybiAvKmh0bWwqL2BcclxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInZpZXdwb3J0IHZpZXdcIj48L2Rpdj5cclxuICAgICAgICBgXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogVE9ETzogRG9jdW1lbnRhci4uLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHBhdGhcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc11cclxuICAgICAqL1xyXG4gICAgYXN5bmMgb3BlbihwYXRoLCBvcHRpb25zID0ge30pIHtcclxuICAgICAgICBjb25zb2xlLmxvZyhgT3BlbmluZyAke3BhdGh9Li4uYCwgb3B0aW9ucylcclxuICAgICAgICBcclxuICAgICAgICBjb25zdCByb3V0ZSA9IHRoaXMucm91dGVzLmZpbmQociA9PiByLnBhdGggPT09IHBhdGgpXHJcbiAgICAgICAgaWYgKCFyb3V0ZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBSb3V0ZSBub3QgZm91bmQ6ICR7cGF0aH1gKVxyXG4gICAgICAgIH1cclxuXHJcblxyXG4gICAgICAgIGxldCB2aWV3XHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIHZpZXcgPSBhd2FpdCBjbGlwcy5jcmVhdGUocm91dGUudmlldywgeyAuLi5vcHRpb25zIH0pXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIGNyZWF0ZSB2aWV3ICR7cm91dGUudmlld30uYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgYXdhaXQgdmlldy5pbmNsdWRlKHRoaXMucm9vdCwgeyAuLi5vcHRpb25zLCBoaWRkZW46IHRydWUgfSlcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gaW5jbHVkZSB2aWV3OiAke3JvdXRlLnZpZXd9IG9uIHBhdGg6ICR7cGF0aH0uYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3QgY3VycmVudFZpZXcgPSB0aGlzLnN0YWNrLmF0KC0xKVxyXG4gICAgICAgIGlmIChjdXJyZW50Vmlldykge1xyXG4gICAgICAgICAgICBjdXJyZW50Vmlldy50b2dnbGUoZmFsc2UsIHsgcmVtb3ZlOiB0cnVlIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB2aWV3LnRvZ2dsZSh0cnVlKVxyXG5cclxuICAgICAgICB0aGlzLnN0YWNrLnB1c2goe1xyXG4gICAgICAgICAgICBwYXRoLCB2aWV3XHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgcmV0dXJuIFxyXG4gICAgfSxcclxuXHJcbiAgICBhc3luYyBiYWNrKCkge1xyXG4gICAgICAgIGlmICh0aGlzLnN0YWNrLmxlbmd0aCA+IDEpIHtcclxuICAgICAgICAgICAgY29uc3QgY3VyciA9IHRoaXMuc3RhY2sucG9wKClcclxuICAgICAgICAgICAgY29uc3QgcHJldiA9IHRoaXMuc3RhY2suYXQoLTEpXHJcblxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbn0pXHJcbiJdLCJuYW1lcyI6WyJDbGlwRXJyb3IiXSwibWFwcGluZ3MiOiJBQUFBLE1BQU0sWUFBWSxHQUFHO0FBQ3JCLElBQUksR0FBRyxFQUFFLE9BQU87QUFDaEIsSUFBSSxHQUFHLEVBQUUsTUFBTTtBQUNmLElBQUksR0FBRyxFQUFFLE1BQU07QUFDZixJQUFJLEdBQUcsRUFBRSxRQUFRO0FBQ2pCLElBQUksR0FBRyxFQUFFLE9BQU87QUFDaEIsQ0FBQyxDQUFDO0FBQ0Y7QUFDQSxhQUFlO0FBQ2Y7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxJQUFJLEVBQUUsQ0FBQyxDQUFDLEtBQUssTUFBTSxDQUFDLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxVQUFVLEVBQUUsQ0FBQyxFQUFFLEtBQUssWUFBWSxDQUFDLEVBQUUsQ0FBQyxDQUFDO0FBQ3hFO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksT0FBTyxFQUFFLENBQUMsR0FBRyxLQUFLLEdBQUc7QUFDekIsU0FBUyxPQUFPLENBQUMsS0FBSyxFQUFFLE1BQU0sQ0FBQztBQUMvQixTQUFTLE9BQU8sQ0FBQyxJQUFJLEVBQUUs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
