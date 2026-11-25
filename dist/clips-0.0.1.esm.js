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
 * Toggle visibility of an element by adding or removing the "is-hidden" class.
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

        // Se comprueba si el elemento está oculto o no.
        const isHidden = el.classList.contains('is-hidden');
        if (show === null || show === undefined) {
            show = isHidden;
        } else if (show === !isHidden) {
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

        // Se añade o elimina la clase "is-hidden".
        el.classList.toggle('is-hidden', !show);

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
 * Checks if an element is visible by verifying the absence of the "is-hidden" class.
 * @param {Element} el Specified element.
 * @returns {boolean} True if the element is visible, false otherwise.
 */
ui.isVisible = function (el) {
    return !el.classList.contains('is-hidden');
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

        currentView.toggle(false, { remove: true });

        view.toogle(true);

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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuZXNtLmpzIiwic291cmNlcyI6WyIuLi91dGlsL2VzY2FwZS5qcyIsIi4uL25vZGVfbW9kdWxlcy8ucG5wbS9AZ29jbGlwcyt1aS1raXRAZmlsZSsuLit1aS1raXQvbm9kZV9tb2R1bGVzL0Bnb2NsaXBzL3VpLWtpdC9kaXN0L3VpLWtpdC5tanMiLCIuLi9jbGlwcy5qcyIsIi4uL2FkZC1vbnMvdmlld3MuanMiXSwic291cmNlc0NvbnRlbnQiOlsiY29uc3QgSFRNTF9FU0NBUEVTID0ge1xyXG4gICAgJyYnOiAnJmFtcDsnLFxyXG4gICAgJzwnOiAnJmx0OycsXHJcbiAgICAnPic6ICcmZ3Q7JyxcclxuICAgICdcIic6ICcmcXVvdDsnLFxyXG4gICAgXCInXCI6ICcmIzM5OydcclxufTtcclxuXHJcbmV4cG9ydCBkZWZhdWx0IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEVzY2FwYSBsb3MgY2FyYWN0ZXJlcyBlc3BlY2lhbGVzIGVuIEhUTUwuXHJcbiAgICAgKiBAcGFyYW0geyp9IHggVmFsb3IgZXNwZWNpZmljYWRvLiBcclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENhZGVuYSBlc2NhcGFkYS5cclxuICAgICAqL1xyXG4gICAgaHRtbDogKHgpID0+IFN0cmluZyh4KS5yZXBsYWNlKC9bJjw+XCInXS9nLCAoY2gpID0+IEhUTUxfRVNDQVBFU1tjaF0pLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRXNjYXBhIGxvcyBjYXJhY3RlcmVzIGVzcGVjaWFsZXMgZW4gbGl0ZXJhbGVzIGRlIHBsYW50aWxsYS5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBzdHIgQ2FkZW5hIGVzcGVjaWZpY2FkYS4gXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBDYWRlbmEgZXNjYXBhZGEuXHJcbiAgICAgKi9cclxuICAgIGxpdGVyYWw6IChzdHIpID0+IHN0clxyXG4gICAgICAgIC5yZXBsYWNlKC9cXFxcL2csIFwiXFxcXFxcXFxcIilcclxuICAgICAgICAucmVwbGFjZSgvYC9nLCBcIlxcXFxgXCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcJFxcey9nLCBcIlxcXFwke1wiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9cXHIvZywgXCJcXFxcclwiKVxyXG5cclxufTsiLCJ2YXIgdWkgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBGb3JjZXMgYSBzeW5jaHJvbm91cyByZWZsb3cgZm9yIHRoZSBzcGVjaWZpZWQgZWxlbWVudHMuXHJcbiAgICAgKiBAcGFyYW0gey4uLkVsZW1lbnR9IGVsZW1lbnRzIEVsZW1lbnRzIHdob3NlIGxheW91dCBzaG91bGQgYmUgZmx1c2hlZC5cclxuICAgICAqL1xyXG4gICAgcmVmbG93OiBmdW5jdGlvbiguLi5lbGVtZW50cykge1xyXG4gICAgICAgIGZvciAoY29uc3QgZWwgb2YgZWxlbWVudHMpIHtcclxuICAgICAgICAgICAgdm9pZCAoZWwub2Zmc2V0V2lkdGggKyBlbC5vZmZzZXRIZWlnaHQpO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbn07XG5cbi8qKlxyXG4gKiBNYXBhIGRlIGVsZW1lbnRvcyBlbiBvY3VsdGFjacOzbiB5IGVuIGVzcGVyYSBkZSByZWNpYmlyIGVsIGV2ZW50byBcInRyYW5zaXRpb25lbmRcIiBzb2JyZSBsYSBwcm9waWVkYWQgXCJ2aXNpYmlsaXR5XCIuXHJcbiAqIEB0eXBlIHtXZWFrTWFwPEVsZW1lbnQsIGZ1bmN0aW9uPn1cclxuICogQGNvbnN0XHJcbiAqL1xyXG5jb25zdCBtYXAgPSBuZXcgV2Vha01hcCgpO1xyXG5cclxuLyoqXHJcbiAqIENvbXBydWViYSBzaSBmaW5hbGl6YXIgbGEgdHJhbnNpY2nDs24gdmluY3VsYWRhIGFsIGVsZW1lbnRvIGVzcGVjaWZpY2FkbyBlbiBlbCBldmVudG8gXCJ0cmFuc2l0aW9uZW5kXCIuXHJcbiAqIEBwYXJhbSB7VHJhbnNpdGlvbkV2ZW50fSBldmVudCBFdmVudG8gZGUgdHJhbnNpY2nDs24gcmVjaWJpZG8uXHJcbiAqL1xyXG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCd0cmFuc2l0aW9uZW5kJywgZXZlbnQgPT4ge1xyXG4gICAgY29uc3QgZG9uZSA9IG1hcC5nZXQoZXZlbnQudGFyZ2V0KTtcclxuICAgIGlmIChkb25lICYmIGV2ZW50LnByb3BlcnR5TmFtZSA9PT0gJ3Zpc2liaWxpdHknKSB7XHJcbiAgICAgICAgbWFwLmRlbGV0ZShldmVudC50YXJnZXQpO1xyXG4gICAgICAgIGRvbmUoKTtcclxuICAgIH1cclxufSwgdHJ1ZSk7XHJcblxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIG5hbWUgb2YgdGhlIHRyYW5zaXRpb24gZWZmZWN0IGFwcGxpZWQgdG8gYW4gZWxlbWVudCBieSBleHRyYWN0aW5nIHRoZSBuYW1lIGZyb20gdGhlIGZpcnN0IGNsYXNzIHdpdGggdGhlIFxyXG4gKiBcImZ4LVwiIHByZWZpeC5cclxuICogQHBhcmFtIHtFbGVtZW50fSBlbCBTcGVjaWZpZWQgZWxlbWVudC4gXHJcbiAqIEByZXR1cm4ge3N0cmluZ3xudWxsfSBUaGUgbmFtZSBvZiB0aGUgdHJhbnNpdGlvbiBlZmZlY3Qgb3IgbnVsbCBpZiBubyBlZmZlY3QgaXMgYXBwbGllZC5cclxuICovXHJcbmZ1bmN0aW9uIGVmZmVjdE5hbWUoZWwpIHtcclxuICAgIGZvciAoY29uc3QgbmFtZSBvZiBlbC5jbGFzc0xpc3QpIHtcclxuICAgICAgICBpZiAobmFtZS5zdGFydHNXaXRoKCdmeC0nKSAmJiAhbmFtZS5zdGFydHNXaXRoKCdmeC0tJykpIHtcclxuICAgICAgICAgICAgcmV0dXJuIG5hbWUuc2xpY2UoMyk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG4gICAgcmV0dXJuIG51bGw7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogVG9nZ2xlIHZpc2liaWxpdHkgb2YgYW4gZWxlbWVudCBieSBhZGRpbmcgb3IgcmVtb3ZpbmcgdGhlIFwiaXMtaGlkZGVuXCIgY2xhc3MuXHJcbiAqIEBwYXJhbSB7RWxlbWVudH0gZWwgQW4gZWxlbWVudC5cclxuICogQHBhcmFtIHtib29sZWFufE9iamVjdH0gW3Nob3ddIEluZGljYXRlcyB3aGV0aGVyIHRvIHNob3cgb3IgaGlkZSB0aGUgZWxlbWVudC4gSWYgbm90IHNwZWNpZmllZCwgdGhlIHZpc2liaWxpdHkgaXNcclxuICogc3dpdGNoZWQuIEluc3RlYWQsIHRoZSBmb2xsb3dpbmcgb3B0aW9ucyBjYW4gYmUgc3BlY2lmaWVkLlxyXG4gKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIE9wdGlvbnMuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuc2hvd10gSW5kaWNhdGVzIHdoZXRoZXIgdG8gc2hvdyBvciBoaWRlIHRoZSBlbGVtZW50LlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gW29wdGlvbnMudHJhbnNpdGlvbl0gVHJhbnNpdGlvbiBlZmZlY3QgdG8gYXBwbHkgdG8gdGhlIGVsZW1lbnQuXHJcbiAqIEBwYXJhbSB7bnVtYmVyfSBbb3B0aW9ucy5kdXJhdGlvbl0gRHVyYXRpb24gb2YgdGhlIHRyYW5zaXRpb24gaW4gc2Vjb25kcy5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5yZXZlcnNlXSBJbmRpY2F0ZXMgd2hldGhlciB0byBhcHBseSB0aGUgcmV2ZXJzZSBtb2RpZmllciB0byB0aGUgdHJhbnNpdGlvbi5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5yZW1vdmVdIEluZGljYXRlcyB3aGV0aGVyIHRvIHJlbW92ZSB0aGUgZWxlbWVudCBmcm9tIHRoZSBET00gd2hlbiBoaWRpbmcuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBbb3B0aW9ucy5wc2V1ZG9dIFBzZXVkby1lbGVtZW50IHVzZWQgdG8gY2hlY2sgdGhlIHRyYW5zaXRpb24sIHN1Y2ggYXMgXCI6OmJlZm9yZVwiIG9yIFwiOjphZnRlclwiLlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLmRpc3BsYXlOb25lPXRydWVdIEluZGljYXRlcyB3aGV0aGVyIHRvIHNldCBkaXNwbGF5IHRvIFwibm9uZVwiIHdoZW4gaGlkaW5nLlxyXG4gKiBAYXN5bmNcclxuICovXHJcbnVpLnRvZ2dsZSA9IGZ1bmN0aW9uIChlbCwgc2hvdywgb3B0aW9ucykge1xyXG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKHJlc29sdmUgPT4ge1xyXG4gICAgICAgIC8vIFRyYXRhbWllbnRvIGRlIHBhcsOhbWV0cm9zLlxyXG4gICAgICAgIGlmICh0eXBlb2Ygc2hvdyA9PT0gJ29iamVjdCcgJiYgc2hvdyAhPT0gbnVsbCkge1xyXG4gICAgICAgICAgICBvcHRpb25zID0gc2hvdztcclxuICAgICAgICAgICAgc2hvdyA9IG9wdGlvbnMuc2hvdztcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICBvcHRpb25zID0gb3B0aW9ucyB8fCB7fTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBzaSBlbCBlbGVtZW50byBlc3TDoSBvY3VsdG8gbyBuby5cclxuICAgICAgICBjb25zdCBpc0hpZGRlbiA9IGVsLmNsYXNzTGlzdC5jb250YWlucygnaXMtaGlkZGVuJyk7XHJcbiAgICAgICAgaWYgKHNob3cgPT09IG51bGwgfHwgc2hvdyA9PT0gdW5kZWZpbmVkKSB7XHJcbiAgICAgICAgICAgIHNob3cgPSBpc0hpZGRlbjtcclxuICAgICAgICB9IGVsc2UgaWYgKHNob3cgPT09ICFpc0hpZGRlbikge1xyXG4gICAgICAgICAgICByZXNvbHZlKCk7XHJcbiAgICAgICAgICAgIHJldHVybjtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNpIGVsIGVsZW1lbnRvIGVzdMOhIGVuIGVzcGVyYSBkZSByZWNpYmlyIGVsIGV2ZW50byBcInRyYW5zaXRpb25lbmRcIiBzZSBlbGltaW5hIGxhIGVudHJhZGEgY29ycmVzcG9uZGllbnRlLlxyXG4gICAgICAgIG1hcC5kZWxldGUoZWwpO1xyXG5cclxuICAgICAgICAvLyBTZSBldmFsw7phIGxhIHRyYW5zaWNpw7NuIGEgcmVhbGl6YXIgZXNwZWNpZmljYWRhIGVuIG9wY2lvbmVzIG8gbWVkaWFudGUgbGEgY2xhc2UgZGUgZWZlY3RvIGFwbGljYWRhLlxyXG4gICAgICAgIGNvbnN0IGVmZmVjdCA9IGVmZmVjdE5hbWUoZWwpO1xyXG4gICAgICAgIGNvbnN0IHRyYW5zaXRpb24gPSBvcHRpb25zLnRyYW5zaXRpb24gfHwgZWZmZWN0O1xyXG4gICAgICAgIGlmICh0cmFuc2l0aW9uICE9PSBlZmZlY3QpIHtcclxuICAgICAgICAgICAgaWYgKGVmZmVjdCkge1xyXG4gICAgICAgICAgICAgICAgZWwuY2xhc3NMaXN0LnJlbW92ZShgZngtJHtlZmZlY3R9YCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgaWYgKCFbJ25vbmUnLCAnY3VzdG9tJ10uaW5jbHVkZXModHJhbnNpdGlvbikpIHtcclxuICAgICAgICAgICAgICAgIGVsLmNsYXNzTGlzdC5hZGQoYGZ4LSR7dHJhbnNpdGlvbn1gKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgICAgICBpZiAob3B0aW9ucy5kdXJhdGlvbikge1xyXG4gICAgICAgICAgICBlbC5zdHlsZS50cmFuc2l0aW9uRHVyYXRpb24gPSBgJHtvcHRpb25zLmR1cmF0aW9ufXNgO1xyXG4gICAgICAgIH1cclxuICAgICAgICBlbC5jbGFzc0xpc3QudG9nZ2xlKCdmeC0tcmV2ZXJzZScsICEhb3B0aW9ucy5yZXZlcnNlKTtcclxuXHJcbiAgICAgICAgLy8gU2UgY29tcHJ1ZWJhIGxhIHByb3BpZWRhZCBcImRpc3BsYXlcIiBhbCB2aXN1YWxpemFyIGVsIGVsZW1lbnRvLlxyXG4gICAgICAgIGlmIChzaG93ICYmIGVsLnN0eWxlLmRpc3BsYXkgPT09ICdub25lJykge1xyXG4gICAgICAgICAgICBlbC5zdHlsZS5kaXNwbGF5ID0gJyc7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIC8vIFNlIGZ1ZXJ6YSBlbCByZWZsb3cgZW4gY3VhbHF1aWVyIGNhc28uXHJcbiAgICAgICAgZWwub2Zmc2V0V2lkdGggKyBlbC5vZmZzZXRIZWlnaHQ7XHJcblxyXG4gICAgICAgIC8vIFNlIGHDsWFkZSBvIGVsaW1pbmEgbGEgY2xhc2UgXCJpcy1oaWRkZW5cIi5cclxuICAgICAgICBlbC5jbGFzc0xpc3QudG9nZ2xlKCdpcy1oaWRkZW4nLCAhc2hvdyk7XHJcblxyXG4gICAgICAgIC8vIFNpIHNlIGVzdMOhIHZpc3VhbGl6YW5kbyBlbCBlbGVtZW50bywgc2UgcmVzdWVsdmUgZGlyZWN0YW1lbnRlIGxhIHByb21lc2EuXHJcbiAgICAgICAgaWYgKHNob3cpIHtcclxuICAgICAgICAgICAgcmVzb2x2ZSgpO1xyXG4gICAgICAgICAgICByZXR1cm47XHJcbiAgICAgICAgfVxyXG4gICAgICAgIC8vIEVuIGNhc28gZGUgb2N1bHRhY2nDs24sIHNlIGVzcGVyYSBxdWUgZmluYWxpY2UgbGEgdHJhbnNpY2nDs24uXHJcbiAgICAgICAgY29uc3QgY3MgPSB3aW5kb3cuZ2V0Q29tcHV0ZWRTdHlsZShlbCwgb3B0aW9ucy5wc2V1ZG8pO1xyXG4gICAgICAgIGNvbnN0IGRvbmUgPSAoKSA9PiB7XHJcbiAgICAgICAgICAgIGlmIChvcHRpb25zLnJlbW92ZSkge1xyXG4gICAgICAgICAgICAgICAgZWwucmVtb3ZlKCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgaWYgKG9wdGlvbnMuZGlzcGxheU5vbmUgPT09IHVuZGVmaW5lZCB8fCBvcHRpb25zLmRpc3BsYXlOb25lKSB7XHJcbiAgICAgICAgICAgICAgICBlbC5zdHlsZS5kaXNwbGF5ID0gJ25vbmUnO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIHJlc29sdmUoKTtcclxuICAgICAgICB9O1xyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBzaSBsYSB0cmFuc2ljacOzbiBhcGxpY2Egc29icmUgbGEgcHJvcGllZGFkIFwidmlzaWJpbGl0eVwiIHkgc2kgZWwgZWxlbWVudG8gZXMgdmlzaWJsZSwgZW4gY3V5byBcclxuICAgICAgICAvLyBjYXNvIHNlIGVzcGVyYSBlbCBldmVudG8gXCJ0cmFuc2l0aW9uZW5kXCIuXHJcbiAgICAgICAgaWYgKC9cXGIoYWxsfHZpc2liaWxpdHkpXFxiL2kudGVzdChjcy5nZXRQcm9wZXJ0eVZhbHVlKCd0cmFuc2l0aW9uLXByb3BlcnR5JykpICYmXHJcbiAgICAgICAgICAgICAgICBjcy5nZXRQcm9wZXJ0eVZhbHVlKCd2aXNpYmlsaXR5JykgPT09ICd2aXNpYmxlJykge1xyXG4gICAgICAgICAgICBtYXAuc2V0KGVsLCBkb25lKTtcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICBkb25lKCk7XHJcbiAgICAgICAgfVxyXG4gICAgfSk7XHJcbn07XHJcblxyXG4vKipcclxuICogQ2hlY2tzIGlmIGFuIGVsZW1lbnQgaXMgdmlzaWJsZSBieSB2ZXJpZnlpbmcgdGhlIGFic2VuY2Ugb2YgdGhlIFwiaXMtaGlkZGVuXCIgY2xhc3MuXHJcbiAqIEBwYXJhbSB7RWxlbWVudH0gZWwgU3BlY2lmaWVkIGVsZW1lbnQuXHJcbiAqIEByZXR1cm5zIHtib29sZWFufSBUcnVlIGlmIHRoZSBlbGVtZW50IGlzIHZpc2libGUsIGZhbHNlIG90aGVyd2lzZS5cclxuICovXHJcbnVpLmlzVmlzaWJsZSA9IGZ1bmN0aW9uIChlbCkge1xyXG4gICAgcmV0dXJuICFlbC5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLWhpZGRlbicpO1xyXG59O1xyXG5cclxudWkudG9nZ2xlO1xuXG5jb25zdCBlYXNpbmcgPSB7XHJcblxyXG4gICAgbGluZWFyOiB0ID0+IHQsXHJcblxyXG4gICAgZWFzZUluOiB0ID0+IHQgKiB0ICogdCxcclxuXHJcbiAgICBlYXNlT3V0OiB0ID0+IDEgLSBNYXRoLnBvdygxIC0gdCwgMyksXHJcblxyXG4gICAgZWFzZUluT3V0OiB0ID0+IChcclxuICAgICAgICB0IDwgMC41XHJcbiAgICAgICAgICAgID8gNCAqIHQgKiB0ICogdFxyXG4gICAgICAgICAgICA6IDEgLSBNYXRoLnBvdygtMiAqIHQgKyAyLCAzKSAvIDJcclxuICAgIClcclxuXHJcbn07XG5cbi8qKlxyXG4gKiBBY3RpdmUgc2Nyb2xsIGFuaW1hdGlvbnMuXHJcbiAqIEB0eXBlIHtXZWFrTWFwPFdpbmRvd3xFbGVtZW50LCB7IGZyYW1lOiBudW1iZXIsIGNhbmNlbDogKCkgPT4gdm9pZCB9Pn1cclxuICovXHJcbmNvbnN0IGFjdGl2ZUFuaW1hdGlvbnMgPSBuZXcgV2Vha01hcCgpO1xyXG5cclxuLyoqXHJcbiAqIFNtb290aGx5IHNjcm9sbHMgYW4gZWxlbWVudCB0byB0aGUgc3BlY2lmaWVkIHBvc2l0aW9uLiBXaGVuIHRoZSBmaXJzdCBhcmd1bWVudCBpcyBvbWl0dGVkLCB0aGUgd2luZG93IG9iamVjdCBpcyB1c2VkLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fE9iamVjdH0gZWxlbWVudFxyXG4gKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdXHJcbiAqIEBwYXJhbSB7bnVtYmVyfG51bGx9IFtvcHRpb25zLnRvcF1cclxuICogQHBhcmFtIHtudW1iZXJ8bnVsbH0gW29wdGlvbnMubGVmdF1cclxuICogQHBhcmFtIHtudW1iZXJ9IFtvcHRpb25zLmR1cmF0aW9uPTAuMzVdXHJcbiAqIEBwYXJhbSB7c3RyaW5nfGZ1bmN0aW9uKG51bWJlcik6IG51bWJlcn0gW29wdGlvbnMuZWFzaW5nPSdlYXNlT3V0J11cclxuICogQGFzeW5jXHJcbiAqL1xyXG51aS5zY3JvbGxUbyA9IGZ1bmN0aW9uIChlbGVtZW50LCBvcHRpb25zKSB7XHJcbiAgICBpZiAoIWlzU2Nyb2xsYWJsZUVsZW1lbnQoZWxlbWVudCkpIHtcclxuICAgICAgICBvcHRpb25zID0gZWxlbWVudCB8fCB7fTtcclxuICAgICAgICBlbGVtZW50ID0gd2luZG93O1xyXG4gICAgfVxyXG4gICAgY29uc3Qge1xyXG4gICAgICAgIHRvcCA9IG51bGwsXHJcbiAgICAgICAgbGVmdCA9IG51bGwsXHJcbiAgICAgICAgZHVyYXRpb24gPSAwLjM1LFxyXG4gICAgICAgIGVhc2luZzogZWFzaW5nT3AgPSAnZWFzZU91dCdcclxuICAgIH0gPSBvcHRpb25zO1xyXG5cclxuICAgIGNhbmNlbFNjcm9sbChlbGVtZW50KTtcclxuXHJcbiAgICBjb25zdCBlYXNpbmdGbiA9IHR5cGVvZiBlYXNpbmdPcCA9PT0gJ2Z1bmN0aW9uJyA/IGVhc2luZ09wIDogZWFzaW5nW2Vhc2luZ09wXSB8fCBlYXNpbmcuZWFzZU91dDtcclxuXHJcbiAgICBjb25zdCBzdGFydFRvcCA9IGdldFNjcm9sbFRvcChlbGVtZW50KTtcclxuICAgIGNvbnN0IHN0YXJ0TGVmdCA9IGdldFNjcm9sbExlZnQoZWxlbWVudCk7XHJcblxyXG4gICAgY29uc3QgZW5kVG9wID0gdG9wID8/IHN0YXJ0VG9wO1xyXG4gICAgY29uc3QgZW5kTGVmdCA9IGxlZnQgPz8gc3RhcnRMZWZ0O1xyXG5cclxuICAgIGNvbnN0IGRlbHRhVG9wID0gZW5kVG9wIC0gc3RhcnRUb3A7XHJcbiAgICBjb25zdCBkZWx0YUxlZnQgPSBlbmRMZWZ0IC0gc3RhcnRMZWZ0O1xyXG5cclxuICAgIGlmIChkZWx0YVRvcCA9PT0gMCAmJiBkZWx0YUxlZnQgPT09IDApIHtcclxuICAgICAgICByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKHsgY29tcGxldGVkOiB0cnVlIH0pO1xyXG4gICAgfVxyXG5cclxuICAgIGlmIChkdXJhdGlvbiA8PSAwKSB7XHJcbiAgICAgICAgc2V0U2Nyb2xsKGVsZW1lbnQsIGVuZExlZnQsIGVuZFRvcCk7XHJcbiAgICAgICAgcmV0dXJuIFByb21pc2UucmVzb2x2ZSh7IGNvbXBsZXRlZDogdHJ1ZSB9KTtcclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBzdGFydFRpbWUgPSBwZXJmb3JtYW5jZS5ub3coKTtcclxuXHJcbiAgICByZXR1cm4gbmV3IFByb21pc2UocmVzb2x2ZSA9PiB7XHJcbiAgICAgICAgY29uc3QgYW5pbWF0aW9uID0ge1xyXG4gICAgICAgICAgICBjYW5jZWw6ICgpID0+IHJlc29sdmUoeyBjb21wbGV0ZWQ6IGZhbHNlIH0pXHJcbiAgICAgICAgfTtcclxuICAgICAgICBhY3RpdmVBbmltYXRpb25zLnNldChlbGVtZW50LCBhbmltYXRpb24pO1xyXG5cclxuICAgICAgICBjb25zdCB0aWNrID0gbm93ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgcHJvZ3Jlc3MgPSBNYXRoLm1pbigobm93IC0gc3RhcnRUaW1lKSAvIChkdXJhdGlvbiAqIDEwMDApLCAxKTtcclxuICAgICAgICAgICAgY29uc3QgdmFsdWUgPSBlYXNpbmdGbihwcm9ncmVzcyk7XHJcbiAgICAgICAgICAgIHNldFNjcm9sbChlbGVtZW50LCBzdGFydExlZnQgKyBkZWx0YUxlZnQgKiB2YWx1ZSwgc3RhcnRUb3AgKyBkZWx0YVRvcCAqIHZhbHVlKTtcclxuICAgICAgICAgICAgaWYgKHByb2dyZXNzIDwgMSkge1xyXG4gICAgICAgICAgICAgICAgYW5pbWF0aW9uLmZyYW1lID0gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKHRpY2spO1xyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgYWN0aXZlQW5pbWF0aW9ucy5kZWxldGUoZWxlbWVudCk7XHJcbiAgICAgICAgICAgICAgICByZXNvbHZlKHsgY29tcGxldGVkOiB0cnVlIH0pO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfTtcclxuICAgICAgICBhbmltYXRpb24uZnJhbWUgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGljayk7XHJcbiAgICB9KTtcclxufTtcclxuXHJcbi8qKlxyXG4gKiBDYW5jZWxzIHRoZSBjdXJyZW50IHNjcm9sbCBhbmltYXRpb24gZm9yIGFuIGVsZW1lbnQuXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR9IGVsZW1lbnRcclxuICovXHJcbmZ1bmN0aW9uIGNhbmNlbFNjcm9sbChlbGVtZW50KSB7XHJcbiAgICBjb25zdCBhbmltYXRpb24gPSBhY3RpdmVBbmltYXRpb25zLmdldChlbGVtZW50KTtcclxuICAgIGlmICghYW5pbWF0aW9uKSB7XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgY2FuY2VsQW5pbWF0aW9uRnJhbWUoYW5pbWF0aW9uLmZyYW1lKTtcclxuICAgIGFjdGl2ZUFuaW1hdGlvbnMuZGVsZXRlKGVsZW1lbnQpO1xyXG4gICAgYW5pbWF0aW9uLmNhbmNlbCgpO1xyXG59XHJcblxyXG4vKipcclxuICogUmV0dXJucyB3aGV0aGVyIHRoZSB2YWx1ZSBjYW4gYmUgdXNlZCBhcyBhIHNjcm9sbCB0YXJnZXQuXHJcbiAqIEBwYXJhbSB7Kn0gdmFsdWVcclxuICogQHJldHVybnMge2Jvb2xlYW59XHJcbiAqL1xyXG5mdW5jdGlvbiBpc1Njcm9sbGFibGVFbGVtZW50KHZhbHVlKSB7XHJcbiAgICByZXR1cm4gdmFsdWUgPT09IHdpbmRvdyB8fCAodmFsdWUgJiYgdHlwZW9mIHZhbHVlLnNjcm9sbFRvcCA9PT0gJ251bWJlcicgJiYgdHlwZW9mIHZhbHVlLnNjcm9sbExlZnQgPT09ICdudW1iZXInKTtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBSZXR1cm5zIHRoZSBjdXJyZW50IHZlcnRpY2FsIHNjcm9sbCBwb3NpdGlvbi5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKiBAcmV0dXJucyB7bnVtYmVyfVxyXG4gKi9cclxuZnVuY3Rpb24gZ2V0U2Nyb2xsVG9wKGVsZW1lbnQpIHtcclxuICAgIHJldHVybiBlbGVtZW50ID09PSB3aW5kb3cgPyB3aW5kb3cuc2Nyb2xsWSA6IGVsZW1lbnQuc2Nyb2xsVG9wO1xyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIGN1cnJlbnQgaG9yaXpvbnRhbCBzY3JvbGwgcG9zaXRpb24uXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR9IGVsZW1lbnRcclxuICogQHJldHVybnMge251bWJlcn1cclxuICovXHJcbmZ1bmN0aW9uIGdldFNjcm9sbExlZnQoZWxlbWVudCkge1xyXG4gICAgcmV0dXJuIGVsZW1lbnQgPT09IHdpbmRvdyA/IHdpbmRvdy5zY3JvbGxYIDogZWxlbWVudC5zY3JvbGxMZWZ0O1xyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFNldHMgdGhlIHNjcm9sbCBwb3NpdGlvbi5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKiBAcGFyYW0ge251bWJlcn0gbGVmdFxyXG4gKiBAcGFyYW0ge251bWJlcn0gdG9wXHJcbiAqL1xyXG5mdW5jdGlvbiBzZXRTY3JvbGwoZWxlbWVudCwgbGVmdCwgdG9wKSB7XHJcbiAgICBpZiAoZWxlbWVudCA9PT0gd2luZG93KSB7XHJcbiAgICAgICAgd2luZG93LnNjcm9sbFRvKHsgbGVmdCwgdG9wLCBiZWhhdmlvcjogJ2F1dG8nIH0pO1xyXG4gICAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGVsZW1lbnQuc2Nyb2xsTGVmdCA9IGxlZnQ7XHJcbiAgICBlbGVtZW50LnNjcm9sbFRvcCA9IHRvcDtcclxufVxyXG5cclxuLy8gRXhwb3J0XHJcbnVpLnNjcm9sbFRvO1xuXG4vLyBTZSBleHBvbmUgbGEgaW50ZXJmYXogZ2xvYmFsIFwidWlcIiBlbiBlbCBjb250ZXh0byBkZWwgb2JqZXRvIFwid2luZG93XCIgc2kgbm8gZXhpc3RlIHByZXZpYW1lbnRlLlxyXG5pZiAod2luZG93ICYmICF3aW5kb3cudWkpIHtcclxuICAgIHdpbmRvdy51aSA9IHVpO1xyXG59XG5cbmV4cG9ydCB7IHVpIGFzIGRlZmF1bHQgfTtcbi8vIyBzb3VyY2VNYXBwaW5nVVJMPWRhdGE6YXBwbGljYXRpb24vanNvbjtjaGFyc2V0PXV0Zi04O2Jhc2U2NCxleUoyWlhKemFXOXVJam96TENKbWFXeGxJam9pZFdrdGEybDBMbTFxY3lJc0luTnZkWEpqWlhNaU9sc2lMaTR2WTI5eVpTNXFjeUlzSWk0dUwyRmtaQzF2Ym5NdmRHOW5aMnhsTG1weklpd2lMaTR2ZFhScGJDOWxZWE5wYm1jdWFuTWlMQ0l1TGk5aFpHUXRiMjV6TDNOamNtOXNiQzEwYnk1cWN5SXNJaTR1TDJsdVpHVjRMbXB6SWwwc0luTnZkWEpqWlhORGIyNTBaVzUwSWpwYkltVjRjRzl5ZENCa1pXWmhkV3gwSUh0Y2NseHVYSEpjYmlBZ0lDQXZLaXBjY2x4dUlDQWdJQ0FxSUVadmNtTmxjeUJoSUhONWJtTm9jbTl1YjNWeklISmxabXh2ZHlCbWIzSWdkR2hsSUhOd1pXTnBabWxsWkNCbGJHVnRaVzUwY3k1Y2NseHVJQ0FnSUNBcUlFQndZWEpoYlNCN0xpNHVSV3hsYldWdWRIMGdaV3hsYldWdWRITWdSV3hsYldWdWRITWdkMmh2YzJVZ2JHRjViM1YwSUhOb2IzVnNaQ0JpWlNCbWJIVnphR1ZrTGx4eVhHNGdJQ0FnSUNvdlhISmNiaUFnSUNCeVpXWnNiM2M2SUdaMWJtTjBhVzl1S0M0dUxtVnNaVzFsYm5SektTQjdYSEpjYmlBZ0lDQWdJQ0FnWm05eUlDaGpiMjV6ZENCbGJDQnZaaUJsYkdWdFpXNTBjeWtnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0IyYjJsa0lDaGxiQzV2Wm1aelpYUlhhV1IwYUNBcklHVnNMbTltWm5ObGRFaGxhV2RvZENrN1hISmNiaUFnSUNBZ0lDQWdmVnh5WEc0Z0lDQWdmVnh5WEc1Y2NseHVmVHNpTENKcGJYQnZjblFnZFdrZ1puSnZiU0FuTGk0dlkyOXlaU2M3WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVFdGd1lTQmtaU0JsYkdWdFpXNTBiM01nWlc0Z2IyTjFiSFJoWTJuRHMyNGdlU0JsYmlCbGMzQmxjbUVnWkdVZ2NtVmphV0pwY2lCbGJDQmxkbVZ1ZEc4Z1hDSjBjbUZ1YzJsMGFXOXVaVzVrWENJZ2MyOWljbVVnYkdFZ2NISnZjR2xsWkdGa0lGd2lkbWx6YVdKcGJHbDBlVndpTGx4eVhHNGdLaUJBZEhsd1pTQjdWMlZoYTAxaGNEeEZiR1Z0Wlc1MExDQm1kVzVqZEdsdmJqNTlYSEpjYmlBcUlFQmpiMjV6ZEZ4eVhHNGdLaTljY2x4dVkyOXVjM1FnYldGd0lEMGdibVYzSUZkbFlXdE5ZWEFvS1R0Y2NseHVYSEpjYmk4cUtseHlYRzRnS2lCRGIyMXdjblZsWW1FZ2Mya2dabWx1WVd4cGVtRnlJR3hoSUhSeVlXNXphV05wdzdOdUlIWnBibU4xYkdGa1lTQmhiQ0JsYkdWdFpXNTBieUJsYzNCbFkybG1hV05oWkc4Z1pXNGdaV3dnWlhabGJuUnZJRndpZEhKaGJuTnBkR2x2Ym1WdVpGd2lMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxUnlZVzV6YVhScGIyNUZkbVZ1ZEgwZ1pYWmxiblFnUlhabGJuUnZJR1JsSUhSeVlXNXphV05wdzdOdUlISmxZMmxpYVdSdkxseHlYRzRnS2k5Y2NseHVaRzlqZFcxbGJuUXVZV1JrUlhabGJuUk1hWE4wWlc1bGNpZ25kSEpoYm5OcGRHbHZibVZ1WkNjc0lHVjJaVzUwSUQwK0lIdGNjbHh1SUNBZ0lHTnZibk4wSUdSdmJtVWdQU0J0WVhBdVoyVjBLR1YyWlc1MExuUmhjbWRsZENrN1hISmNiaUFnSUNCcFppQW9aRzl1WlNBbUppQmxkbVZ1ZEM1d2NtOXdaWEowZVU1aGJXVWdQVDA5SUNkMmFYTnBZbWxzYVhSNUp5a2dlMXh5WEc0Z0lDQWdJQ0FnSUcxaGNDNWtaV3hsZEdVb1pYWmxiblF1ZEdGeVoyVjBLVHRjY2x4dUlDQWdJQ0FnSUNCa2IyNWxLQ2s3WEhKY2JpQWdJQ0I5WEhKY2JuMHNJSFJ5ZFdVcE8xeHlYRzVjY2x4dVhISmNiaThxS2x4eVhHNGdLaUJTWlhSMWNtNXpJSFJvWlNCdVlXMWxJRzltSUhSb1pTQjBjbUZ1YzJsMGFXOXVJR1ZtWm1WamRDQmhjSEJzYVdWa0lIUnZJR0Z1SUdWc1pXMWxiblFnWW5rZ1pYaDBjbUZqZEdsdVp5QjBhR1VnYm1GdFpTQm1jbTl0SUhSb1pTQm1hWEp6ZENCamJHRnpjeUIzYVhSb0lIUm9aU0JjY2x4dUlDb2dYQ0ptZUMxY0lpQndjbVZtYVhndVhISmNiaUFxSUVCd1lYSmhiU0I3Uld4bGJXVnVkSDBnWld3Z1UzQmxZMmxtYVdWa0lHVnNaVzFsYm5RdUlGeHlYRzRnS2lCQWNtVjBkWEp1SUh0emRISnBibWQ4Ym5Wc2JIMGdWR2hsSUc1aGJXVWdiMllnZEdobElIUnlZVzV6YVhScGIyNGdaV1ptWldOMElHOXlJRzUxYkd3Z2FXWWdibThnWldabVpXTjBJR2x6SUdGd2NHeHBaV1F1WEhKY2JpQXFMMXh5WEc1bWRXNWpkR2x2YmlCbFptWmxZM1JPWVcxbEtHVnNLU0I3WEhKY2JpQWdJQ0JtYjNJZ0tHTnZibk4wSUc1aGJXVWdiMllnWld3dVkyeGhjM05NYVhOMEtTQjdYSEpjYmlBZ0lDQWdJQ0FnYVdZZ0tHNWhiV1V1YzNSaGNuUnpWMmwwYUNnblpuZ3RKeWtnSmlZZ0lXNWhiV1V1YzNSaGNuUnpWMmwwYUNnblpuZ3RMU2NwS1NCN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhKbGRIVnliaUJ1WVcxbExuTnNhV05sS0RNcE8xeHlYRzRnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJSDFjY2x4dUlDQWdJSEpsZEhWeWJpQnVkV3hzTzF4eVhHNTlYSEpjYmx4eVhHNWNjbHh1THlvcVhISmNiaUFxSUZSdloyZHNaU0IyYVhOcFltbHNhWFI1SUc5bUlHRnVJR1ZzWlcxbGJuUWdZbmtnWVdSa2FXNW5JRzl5SUhKbGJXOTJhVzVuSUhSb1pTQmNJbWx6TFdocFpHUmxibHdpSUdOc1lYTnpMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UwVnNaVzFsYm5SOUlHVnNJRUZ1SUdWc1pXMWxiblF1WEhKY2JpQXFJRUJ3WVhKaGJTQjdZbTl2YkdWaGJueFBZbXBsWTNSOUlGdHphRzkzWFNCSmJtUnBZMkYwWlhNZ2QyaGxkR2hsY2lCMGJ5QnphRzkzSUc5eUlHaHBaR1VnZEdobElHVnNaVzFsYm5RdUlFbG1JRzV2ZENCemNHVmphV1pwWldRc0lIUm9aU0IyYVhOcFltbHNhWFI1SUdselhISmNiaUFxSUhOM2FYUmphR1ZrTGlCSmJuTjBaV0ZrTENCMGFHVWdabTlzYkc5M2FXNW5JRzl3ZEdsdmJuTWdZMkZ1SUdKbElITndaV05wWm1sbFpDNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0UFltcGxZM1I5SUZ0dmNIUnBiMjV6WFNCUGNIUnBiMjV6TGx4eVhHNGdLaUJBY0dGeVlXMGdlMkp2YjJ4bFlXNTlJRnR2Y0hScGIyNXpMbk5vYjNkZElFbHVaR2xqWVhSbGN5QjNhR1YwYUdWeUlIUnZJSE5vYjNjZ2IzSWdhR2xrWlNCMGFHVWdaV3hsYldWdWRDNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0emRISnBibWQ5SUZ0dmNIUnBiMjV6TG5SeVlXNXphWFJwYjI1ZElGUnlZVzV6YVhScGIyNGdaV1ptWldOMElIUnZJR0Z3Y0d4NUlIUnZJSFJvWlNCbGJHVnRaVzUwTGx4eVhHNGdLaUJBY0dGeVlXMGdlMjUxYldKbGNuMGdXMjl3ZEdsdmJuTXVaSFZ5WVhScGIyNWRJRVIxY21GMGFXOXVJRzltSUhSb1pTQjBjbUZ1YzJsMGFXOXVJR2x1SUhObFkyOXVaSE11WEhKY2JpQXFJRUJ3WVhKaGJTQjdZbTl2YkdWaGJuMGdXMjl3ZEdsdmJuTXVjbVYyWlhKelpWMGdTVzVrYVdOaGRHVnpJSGRvWlhSb1pYSWdkRzhnWVhCd2JIa2dkR2hsSUhKbGRtVnljMlVnYlc5a2FXWnBaWElnZEc4Z2RHaGxJSFJ5WVc1emFYUnBiMjR1WEhKY2JpQXFJRUJ3WVhKaGJTQjdZbTl2YkdWaGJuMGdXMjl3ZEdsdmJuTXVjbVZ0YjNabFhTQkpibVJwWTJGMFpYTWdkMmhsZEdobGNpQjBieUJ5WlcxdmRtVWdkR2hsSUdWc1pXMWxiblFnWm5KdmJTQjBhR1VnUkU5TklIZG9aVzRnYUdsa2FXNW5MbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UzTjBjbWx1WjMwZ1cyOXdkR2x2Ym5NdWNITmxkV1J2WFNCUWMyVjFaRzh0Wld4bGJXVnVkQ0IxYzJWa0lIUnZJR05vWldOcklIUm9aU0IwY21GdWMybDBhVzl1TENCemRXTm9JR0Z6SUZ3aU9qcGlaV1p2Y21WY0lpQnZjaUJjSWpvNllXWjBaWEpjSWk1Y2NseHVJQ29nUUhCaGNtRnRJSHRpYjI5c1pXRnVmU0JiYjNCMGFXOXVjeTVrYVhOd2JHRjVUbTl1WlQxMGNuVmxYU0JKYm1ScFkyRjBaWE1nZDJobGRHaGxjaUIwYnlCelpYUWdaR2x6Y0d4aGVTQjBieUJjSW01dmJtVmNJaUIzYUdWdUlHaHBaR2x1Wnk1Y2NseHVJQ29nUUdGemVXNWpYSEpjYmlBcUwxeHlYRzUxYVM1MGIyZG5iR1VnUFNCbWRXNWpkR2x2YmlBb1pXd3NJSE5vYjNjc0lHOXdkR2x2Ym5NcElIdGNjbHh1SUNBZ0lISmxkSFZ5YmlCdVpYY2dVSEp2YldselpTaHlaWE52YkhabElEMCtJSHRjY2x4dUlDQWdJQ0FnSUNBdkx5QlVjbUYwWVcxcFpXNTBieUJrWlNCd1lYTERvVzFsZEhKdmN5NWNjbHh1SUNBZ0lDQWdJQ0JwWmlBb2RIbHdaVzltSUhOb2IzY2dQVDA5SUNkdlltcGxZM1FuSUNZbUlITm9iM2NnSVQwOUlHNTFiR3dwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnYjNCMGFXOXVjeUE5SUhOb2IzYzdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lITm9iM2NnUFNCdmNIUnBiMjV6TG5Ob2IzYzdYSEpjYmlBZ0lDQWdJQ0FnZlNCbGJITmxJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdiM0IwYVc5dWN5QTlJRzl3ZEdsdmJuTWdmSHdnZTMwN1hISmNiaUFnSUNBZ0lDQWdmVnh5WEc1Y2NseHVJQ0FnSUNBZ0lDQXZMeUJUWlNCamIyMXdjblZsWW1FZ2Mya2daV3dnWld4bGJXVnVkRzhnWlhOMHc2RWdiMk4xYkhSdklHOGdibTh1WEhKY2JpQWdJQ0FnSUNBZ1kyOXVjM1FnYVhOSWFXUmtaVzRnUFNCbGJDNWpiR0Z6YzB4cGMzUXVZMjl1ZEdGcGJuTW9KMmx6TFdocFpHUmxiaWNwTzF4eVhHNGdJQ0FnSUNBZ0lHbG1JQ2h6YUc5M0lEMDlQU0J1ZFd4c0lIeDhJSE5vYjNjZ1BUMDlJSFZ1WkdWbWFXNWxaQ2tnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0J6YUc5M0lEMGdhWE5JYVdSa1pXNDdYSEpjYmlBZ0lDQWdJQ0FnZlNCbGJITmxJR2xtSUNoemFHOTNJRDA5UFNBaGFYTklhV1JrWlc0cElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2NtVnpiMngyWlNncE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCeVpYUjFjbTQ3WEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzVjY2x4dUlDQWdJQ0FnSUNBdkx5QlRhU0JsYkNCbGJHVnRaVzUwYnlCbGMzVERvU0JsYmlCbGMzQmxjbUVnWkdVZ2NtVmphV0pwY2lCbGJDQmxkbVZ1ZEc4Z1hDSjBjbUZ1YzJsMGFXOXVaVzVrWENJZ2MyVWdaV3hwYldsdVlTQnNZU0JsYm5SeVlXUmhJR052Y25KbGMzQnZibVJwWlc1MFpTNWNjbHh1SUNBZ0lDQWdJQ0J0WVhBdVpHVnNaWFJsS0dWc0tUdGNjbHh1WEhKY2JpQWdJQ0FnSUNBZ0x5OGdVMlVnWlhaaGJNTzZZU0JzWVNCMGNtRnVjMmxqYWNPemJpQmhJSEpsWVd4cGVtRnlJR1Z6Y0dWamFXWnBZMkZrWVNCbGJpQnZjR05wYjI1bGN5QnZJRzFsWkdsaGJuUmxJR3hoSUdOc1lYTmxJR1JsSUdWbVpXTjBieUJoY0d4cFkyRmtZUzVjY2x4dUlDQWdJQ0FnSUNCamIyNXpkQ0JsWm1abFkzUWdQU0JsWm1abFkzUk9ZVzFsS0dWc0tUdGNjbHh1SUNBZ0lDQWdJQ0JqYjI1emRDQjBjbUZ1YzJsMGFXOXVJRDBnYjNCMGFXOXVjeTUwY21GdWMybDBhVzl1SUh4OElHVm1abVZqZER0Y2NseHVJQ0FnSUNBZ0lDQnBaaUFvZEhKaGJuTnBkR2x2YmlBaFBUMGdaV1ptWldOMEtTQjdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lHbG1JQ2hsWm1abFkzUXBJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdJQ0FnSUdWc0xtTnNZWE56VEdsemRDNXlaVzF2ZG1Vb1lHWjRMU1I3WldabVpXTjBmV0FwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0I5WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJR2xtSUNnaFd5ZHViMjVsSnl3Z0oyTjFjM1J2YlNkZExtbHVZMngxWkdWektIUnlZVzV6YVhScGIyNHBLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJQ0FnSUNCbGJDNWpiR0Z6YzB4cGMzUXVZV1JrS0dCbWVDMGtlM1J5WVc1emFYUnBiMjU5WUNrN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUNBZ0lDQjlYSEpjYmlBZ0lDQWdJQ0FnYVdZZ0tHOXdkR2x2Ym5NdVpIVnlZWFJwYjI0cElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ1pXd3VjM1I1YkdVdWRISmhibk5wZEdsdmJrUjFjbUYwYVc5dUlEMGdZQ1I3YjNCMGFXOXVjeTVrZFhKaGRHbHZibjF6WUR0Y2NseHVJQ0FnSUNBZ0lDQjlYSEpjYmlBZ0lDQWdJQ0FnWld3dVkyeGhjM05NYVhOMExuUnZaMmRzWlNnblpuZ3RMWEpsZG1WeWMyVW5MQ0FoSVc5d2RHbHZibk11Y21WMlpYSnpaU2s3WEhKY2JseHlYRzRnSUNBZ0lDQWdJQzh2SUZObElHTnZiWEJ5ZFdWaVlTQnNZU0J3Y205d2FXVmtZV1FnWENKa2FYTndiR0Y1WENJZ1lXd2dkbWx6ZFdGc2FYcGhjaUJsYkNCbGJHVnRaVzUwYnk1Y2NseHVJQ0FnSUNBZ0lDQnBaaUFvYzJodmR5QW1KaUJsYkM1emRIbHNaUzVrYVhOd2JHRjVJRDA5UFNBbmJtOXVaU2NwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnWld3dWMzUjViR1V1WkdsemNHeGhlU0E5SUNjbk8xeHlYRzRnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJQ0FnSUNBdkx5QlRaU0JtZFdWeWVtRWdaV3dnY21WbWJHOTNJR1Z1SUdOMVlXeHhkV2xsY2lCallYTnZMbHh5WEc0Z0lDQWdJQ0FnSUdWc0xtOW1abk5sZEZkcFpIUm9JQ3NnWld3dWIyWm1jMlYwU0dWcFoyaDBPMXh5WEc1Y2NseHVJQ0FnSUNBZ0lDQXZMeUJUWlNCaHc3RmhaR1VnYnlCbGJHbHRhVzVoSUd4aElHTnNZWE5sSUZ3aWFYTXRhR2xrWkdWdVhDSXVYSEpjYmlBZ0lDQWdJQ0FnWld3dVkyeGhjM05NYVhOMExuUnZaMmRzWlNnbmFYTXRhR2xrWkdWdUp5d2dJWE5vYjNjcE8xeHlYRzVjY2x4dUlDQWdJQ0FnSUNBdkx5QlRhU0J6WlNCbGMzVERvU0IyYVhOMVlXeHBlbUZ1Wkc4Z1pXd2daV3hsYldWdWRHOHNJSE5sSUhKbGMzVmxiSFpsSUdScGNtVmpkR0Z0Wlc1MFpTQnNZU0J3Y205dFpYTmhMbHh5WEc0Z0lDQWdJQ0FnSUdsbUlDaHphRzkzS1NCN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhKbGMyOXNkbVVvS1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnY21WMGRYSnVPMXh5WEc0Z0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUNBZ0lDQXZMeUJGYmlCallYTnZJR1JsSUc5amRXeDBZV05wdzdOdUxDQnpaU0JsYzNCbGNtRWdjWFZsSUdacGJtRnNhV05sSUd4aElIUnlZVzV6YVdOcHc3TnVMbHh5WEc0Z0lDQWdJQ0FnSUdOdmJuTjBJR056SUQwZ2QybHVaRzkzTG1kbGRFTnZiWEIxZEdWa1UzUjViR1VvWld3c0lHOXdkR2x2Ym5NdWNITmxkV1J2S1R0Y2NseHVJQ0FnSUNBZ0lDQmpiMjV6ZENCa2IyNWxJRDBnS0NrZ1BUNGdlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnBaaUFvYjNCMGFXOXVjeTV5WlcxdmRtVXBJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdJQ0FnSUdWc0xuSmxiVzkyWlNncE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCOVhISmNiaUFnSUNBZ0lDQWdJQ0FnSUdsbUlDaHZjSFJwYjI1ekxtUnBjM0JzWVhsT2IyNWxJRDA5UFNCMWJtUmxabWx1WldRZ2ZId2diM0IwYVc5dWN5NWthWE53YkdGNVRtOXVaU2tnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1pXd3VjM1I1YkdVdVpHbHpjR3hoZVNBOUlDZHViMjVsSnp0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0J5WlhOdmJIWmxLQ2s3WEhKY2JpQWdJQ0FnSUNBZ2ZUdGNjbHh1SUNBZ0lDQWdJQ0F2THlCVFpTQmpiMjF3Y25WbFltRWdjMmtnYkdFZ2RISmhibk5wWTJuRHMyNGdZWEJzYVdOaElITnZZbkpsSUd4aElIQnliM0JwWldSaFpDQmNJblpwYzJsaWFXeHBkSGxjSWlCNUlITnBJR1ZzSUdWc1pXMWxiblJ2SUdWeklIWnBjMmxpYkdVc0lHVnVJR04xZVc4Z1hISmNiaUFnSUNBZ0lDQWdMeThnWTJGemJ5QnpaU0JsYzNCbGNtRWdaV3dnWlhabGJuUnZJRndpZEhKaGJuTnBkR2x2Ym1WdVpGd2lMbHh5WEc0Z0lDQWdJQ0FnSUdsbUlDZ3ZYRnhpS0dGc2JIeDJhWE5wWW1sc2FYUjVLVnhjWWk5cExuUmxjM1FvWTNNdVoyVjBVSEp2Y0dWeWRIbFdZV3gxWlNnbmRISmhibk5wZEdsdmJpMXdjbTl3WlhKMGVTY3BLU0FtSmx4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1kzTXVaMlYwVUhKdmNHVnlkSGxXWVd4MVpTZ25kbWx6YVdKcGJHbDBlU2NwSUQwOVBTQW5kbWx6YVdKc1pTY3BJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdiV0Z3TG5ObGRDaGxiQ3dnWkc5dVpTazdYSEpjYmlBZ0lDQWdJQ0FnZlNCbGJITmxJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdaRzl1WlNncE8xeHlYRzRnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJSDBwTzF4eVhHNTlPMXh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRU5vWldOcmN5QnBaaUJoYmlCbGJHVnRaVzUwSUdseklIWnBjMmxpYkdVZ1lua2dkbVZ5YVdaNWFXNW5JSFJvWlNCaFluTmxibU5sSUc5bUlIUm9aU0JjSW1sekxXaHBaR1JsYmx3aUlHTnNZWE56TGx4eVhHNGdLaUJBY0dGeVlXMGdlMFZzWlcxbGJuUjlJR1ZzSUZOd1pXTnBabWxsWkNCbGJHVnRaVzUwTGx4eVhHNGdLaUJBY21WMGRYSnVjeUI3WW05dmJHVmhibjBnVkhKMVpTQnBaaUIwYUdVZ1pXeGxiV1Z1ZENCcGN5QjJhWE5wWW14bExDQm1ZV3h6WlNCdmRHaGxjbmRwYzJVdVhISmNiaUFxTDF4eVhHNTFhUzVwYzFacGMybGliR1VnUFNCbWRXNWpkR2x2YmlBb1pXd3BJSHRjY2x4dUlDQWdJSEpsZEhWeWJpQWhaV3d1WTJ4aGMzTk1hWE4wTG1OdmJuUmhhVzV6S0NkcGN5MW9hV1JrWlc0bktUdGNjbHh1ZlZ4eVhHNWNjbHh1Wlhod2IzSjBJR1JsWm1GMWJIUWdkV2t1ZEc5bloyeGxPeUlzSW1OdmJuTjBJR1ZoYzJsdVp5QTlJSHRjY2x4dVhISmNiaUFnSUNCc2FXNWxZWEk2SUhRZ1BUNGdkQ3hjY2x4dVhISmNiaUFnSUNCbFlYTmxTVzQ2SUhRZ1BUNGdkQ0FxSUhRZ0tpQjBMRnh5WEc1Y2NseHVJQ0FnSUdWaGMyVlBkWFE2SUhRZ1BUNGdNU0F0SUUxaGRHZ3VjRzkzS0RFZ0xTQjBMQ0F6S1N4Y2NseHVYSEpjYmlBZ0lDQmxZWE5sU1c1UGRYUTZJSFFnUFQ0Z0tGeHlYRzRnSUNBZ0lDQWdJSFFnUENBd0xqVmNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ1B5QTBJQ29nZENBcUlIUWdLaUIwWEhKY2JpQWdJQ0FnSUNBZ0lDQWdJRG9nTVNBdElFMWhkR2d1Y0c5M0tDMHlJQ29nZENBcklESXNJRE1wSUM4Z01seHlYRzRnSUNBZ0tWeHlYRzVjY2x4dWZUdGNjbHh1WEhKY2JtVjRjRzl5ZENCa1pXWmhkV3gwSUdWaGMybHVaenRjY2x4dUlpd2lhVzF3YjNKMElIVnBJR1p5YjIwZ0p5NHVMMk52Y21Vbk8xeHlYRzVwYlhCdmNuUWdaV0Z6YVc1bklHWnliMjBnSnk0dUwzVjBhV3d2WldGemFXNW5MbXB6Snp0Y2NseHVYSEpjYmk4cUtseHlYRzRnS2lCQlkzUnBkbVVnYzJOeWIyeHNJR0Z1YVcxaGRHbHZibk11WEhKY2JpQXFJRUIwZVhCbElIdFhaV0ZyVFdGd1BGZHBibVJ2ZDN4RmJHVnRaVzUwTENCN0lHWnlZVzFsT2lCdWRXMWlaWElzSUdOaGJtTmxiRG9nS0NrZ1BUNGdkbTlwWkNCOVBuMWNjbHh1SUNvdlhISmNibU52Ym5OMElHRmpkR2wyWlVGdWFXMWhkR2x2Ym5NZ1BTQnVaWGNnVjJWaGEwMWhjQ2dwTzF4eVhHNWNjbHh1THlvcVhISmNiaUFxSUZOdGIyOTBhR3g1SUhOamNtOXNiSE1nWVc0Z1pXeGxiV1Z1ZENCMGJ5QjBhR1VnYzNCbFkybG1hV1ZrSUhCdmMybDBhVzl1TGlCWGFHVnVJSFJvWlNCbWFYSnpkQ0JoY21kMWJXVnVkQ0JwY3lCdmJXbDBkR1ZrTENCMGFHVWdkMmx1Wkc5M0lHOWlhbVZqZENCcGN5QjFjMlZrTGx4eVhHNGdLaUJBY0dGeVlXMGdlMWRwYm1SdmQzeEZiR1Z0Wlc1MGZFOWlhbVZqZEgwZ1pXeGxiV1Z1ZEZ4eVhHNGdLaUJBY0dGeVlXMGdlMDlpYW1WamRIMGdXMjl3ZEdsdmJuTmRYSEpjYmlBcUlFQndZWEpoYlNCN2JuVnRZbVZ5Zkc1MWJHeDlJRnR2Y0hScGIyNXpMblJ2Y0YxY2NseHVJQ29nUUhCaGNtRnRJSHR1ZFcxaVpYSjhiblZzYkgwZ1cyOXdkR2x2Ym5NdWJHVm1kRjFjY2x4dUlDb2dRSEJoY21GdElIdHVkVzFpWlhKOUlGdHZjSFJwYjI1ekxtUjFjbUYwYVc5dVBUQXVNelZkWEhKY2JpQXFJRUJ3WVhKaGJTQjdjM1J5YVc1bmZHWjFibU4wYVc5dUtHNTFiV0psY2lrNklHNTFiV0psY24wZ1cyOXdkR2x2Ym5NdVpXRnphVzVuUFNkbFlYTmxUM1YwSjExY2NseHVJQ29nUUdGemVXNWpYSEpjYmlBcUwxeHlYRzUxYVM1elkzSnZiR3hVYnlBOUlHWjFibU4wYVc5dUlDaGxiR1Z0Wlc1MExDQnZjSFJwYjI1ektTQjdYSEpjYmlBZ0lDQnBaaUFvSVdselUyTnliMnhzWVdKc1pVVnNaVzFsYm5Rb1pXeGxiV1Z1ZENrcElIdGNjbHh1SUNBZ0lDQWdJQ0J2Y0hScGIyNXpJRDBnWld4bGJXVnVkQ0I4ZkNCN2ZUdGNjbHh1SUNBZ0lDQWdJQ0JsYkdWdFpXNTBJRDBnZDJsdVpHOTNPMXh5WEc0Z0lDQWdmVnh5WEc0Z0lDQWdZMjl1YzNRZ2UxeHlYRzRnSUNBZ0lDQWdJSFJ2Y0NBOUlHNTFiR3dzWEhKY2JpQWdJQ0FnSUNBZ2JHVm1kQ0E5SUc1MWJHd3NYSEpjYmlBZ0lDQWdJQ0FnWkhWeVlYUnBiMjRnUFNBd0xqTTFMRnh5WEc0Z0lDQWdJQ0FnSUdWaGMybHVaem9nWldGemFXNW5UM0FnUFNBblpXRnpaVTkxZENkY2NseHVJQ0FnSUgwZ1BTQnZjSFJwYjI1ek8xeHlYRzVjY2x4dUlDQWdJR05oYm1ObGJGTmpjbTlzYkNobGJHVnRaVzUwS1R0Y2NseHVYSEpjYmlBZ0lDQmpiMjV6ZENCbFlYTnBibWRHYmlBOUlIUjVjR1Z2WmlCbFlYTnBibWRQY0NBOVBUMGdKMloxYm1OMGFXOXVKeUEvSUdWaGMybHVaMDl3SURvZ1pXRnphVzVuVzJWaGMybHVaMDl3WFNCOGZDQmxZWE5wYm1jdVpXRnpaVTkxZER0Y2NseHVYSEpjYmlBZ0lDQmpiMjV6ZENCemRHRnlkRlJ2Y0NBOUlHZGxkRk5qY205c2JGUnZjQ2hsYkdWdFpXNTBLVHRjY2x4dUlDQWdJR052Ym5OMElITjBZWEowVEdWbWRDQTlJR2RsZEZOamNtOXNiRXhsWm5Rb1pXeGxiV1Z1ZENrN1hISmNibHh5WEc0Z0lDQWdZMjl1YzNRZ1pXNWtWRzl3SUQwZ2RHOXdJRDgvSUhOMFlYSjBWRzl3TzF4eVhHNGdJQ0FnWTI5dWMzUWdaVzVrVEdWbWRDQTlJR3hsWm5RZ1B6OGdjM1JoY25STVpXWjBPMXh5WEc1Y2NseHVJQ0FnSUdOdmJuTjBJR1JsYkhSaFZHOXdJRDBnWlc1a1ZHOXdJQzBnYzNSaGNuUlViM0E3WEhKY2JpQWdJQ0JqYjI1emRDQmtaV3gwWVV4bFpuUWdQU0JsYm1STVpXWjBJQzBnYzNSaGNuUk1aV1owTzF4eVhHNWNjbHh1SUNBZ0lHbG1JQ2hrWld4MFlWUnZjQ0E5UFQwZ01DQW1KaUJrWld4MFlVeGxablFnUFQwOUlEQXBJSHRjY2x4dUlDQWdJQ0FnSUNCeVpYUjFjbTRnVUhKdmJXbHpaUzV5WlhOdmJIWmxLSHNnWTI5dGNHeGxkR1ZrT2lCMGNuVmxJSDBwTzF4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1SUNBZ0lHbG1JQ2hrZFhKaGRHbHZiaUE4UFNBd0tTQjdYSEpjYmlBZ0lDQWdJQ0FnYzJWMFUyTnliMnhzS0dWc1pXMWxiblFzSUdWdVpFeGxablFzSUdWdVpGUnZjQ2s3WEhKY2JpQWdJQ0FnSUNBZ2NtVjBkWEp1SUZCeWIyMXBjMlV1Y21WemIyeDJaU2g3SUdOdmJYQnNaWFJsWkRvZ2RISjFaU0I5S1R0Y2NseHVJQ0FnSUgxY2NseHVYSEpjYmlBZ0lDQmpiMjV6ZENCemRHRnlkRlJwYldVZ1BTQndaWEptYjNKdFlXNWpaUzV1YjNjb0tUdGNjbHh1WEhKY2JpQWdJQ0J5WlhSMWNtNGdibVYzSUZCeWIyMXBjMlVvY21WemIyeDJaU0E5UGlCN1hISmNiaUFnSUNBZ0lDQWdZMjl1YzNRZ1lXNXBiV0YwYVc5dUlEMGdlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQmpZVzVqWld3NklDZ3BJRDArSUhKbGMyOXNkbVVvZXlCamIyMXdiR1YwWldRNklHWmhiSE5sSUgwcFhISmNiaUFnSUNBZ0lDQWdmVHRjY2x4dUlDQWdJQ0FnSUNCaFkzUnBkbVZCYm1sdFlYUnBiMjV6TG5ObGRDaGxiR1Z0Wlc1MExDQmhibWx0WVhScGIyNHBPMXh5WEc1Y2NseHVJQ0FnSUNBZ0lDQmpiMjV6ZENCMGFXTnJJRDBnYm05M0lEMCtJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdZMjl1YzNRZ2NISnZaM0psYzNNZ1BTQk5ZWFJvTG0xcGJpZ29ibTkzSUMwZ2MzUmhjblJVYVcxbEtTQXZJQ2hrZFhKaGRHbHZiaUFxSURFd01EQXBMQ0F4S1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnWTI5dWMzUWdkbUZzZFdVZ1BTQmxZWE5wYm1kR2JpaHdjbTluY21WemN5azdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lITmxkRk5qY205c2JDaGxiR1Z0Wlc1MExDQnpkR0Z5ZEV4bFpuUWdLeUJrWld4MFlVeGxablFnS2lCMllXeDFaU3dnYzNSaGNuUlViM0FnS3lCa1pXeDBZVlJ2Y0NBcUlIWmhiSFZsS1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnYVdZZ0tIQnliMmR5WlhOeklEd2dNU2tnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1lXNXBiV0YwYVc5dUxtWnlZVzFsSUQwZ2NtVnhkV1Z6ZEVGdWFXMWhkR2x2YmtaeVlXMWxLSFJwWTJzcE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCOUlHVnNjMlVnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1lXTjBhWFpsUVc1cGJXRjBhVzl1Y3k1a1pXeGxkR1VvWld4bGJXVnVkQ2s3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJQ0FnSUNCeVpYTnZiSFpsS0hzZ1kyOXRjR3hsZEdWa09pQjBjblZsSUgwcE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCOVhISmNiaUFnSUNBZ0lDQWdmVHRjY2x4dUlDQWdJQ0FnSUNCaGJtbHRZWFJwYjI0dVpuSmhiV1VnUFNCeVpYRjFaWE4wUVc1cGJXRjBhVzl1Um5KaGJXVW9kR2xqYXlrN1hISmNiaUFnSUNCOUtUdGNjbHh1ZlZ4eVhHNWNjbHh1THlvcVhISmNiaUFxSUVOaGJtTmxiSE1nZEdobElHTjFjbkpsYm5RZ2MyTnliMnhzSUdGdWFXMWhkR2x2YmlCbWIzSWdZVzRnWld4bGJXVnVkQzVjY2x4dUlDb2dRSEJoY21GdElIdFhhVzVrYjNkOFJXeGxiV1Z1ZEgwZ1pXeGxiV1Z1ZEZ4eVhHNGdLaTljY2x4dVpuVnVZM1JwYjI0Z1kyRnVZMlZzVTJOeWIyeHNLR1ZzWlcxbGJuUXBJSHRjY2x4dUlDQWdJR052Ym5OMElHRnVhVzFoZEdsdmJpQTlJR0ZqZEdsMlpVRnVhVzFoZEdsdmJuTXVaMlYwS0dWc1pXMWxiblFwTzF4eVhHNGdJQ0FnYVdZZ0tDRmhibWx0WVhScGIyNHBJSHRjY2x4dUlDQWdJQ0FnSUNCeVpYUjFjbTQ3WEhKY2JpQWdJQ0I5WEhKY2JpQWdJQ0JqWVc1alpXeEJibWx0WVhScGIyNUdjbUZ0WlNoaGJtbHRZWFJwYjI0dVpuSmhiV1VwTzF4eVhHNGdJQ0FnWVdOMGFYWmxRVzVwYldGMGFXOXVjeTVrWld4bGRHVW9aV3hsYldWdWRDazdYSEpjYmlBZ0lDQmhibWx0WVhScGIyNHVZMkZ1WTJWc0tDazdYSEpjYm4xY2NseHVYSEpjYmk4cUtseHlYRzRnS2lCU1pYUjFjbTV6SUhkb1pYUm9aWElnZEdobElIWmhiSFZsSUdOaGJpQmlaU0IxYzJWa0lHRnpJR0VnYzJOeWIyeHNJSFJoY21kbGRDNWNjbHh1SUNvZ1FIQmhjbUZ0SUhzcWZTQjJZV3gxWlZ4eVhHNGdLaUJBY21WMGRYSnVjeUI3WW05dmJHVmhibjFjY2x4dUlDb3ZYSEpjYm1aMWJtTjBhVzl1SUdselUyTnliMnhzWVdKc1pVVnNaVzFsYm5Rb2RtRnNkV1VwSUh0Y2NseHVJQ0FnSUhKbGRIVnliaUIyWVd4MVpTQTlQVDBnZDJsdVpHOTNJSHg4SUNoMllXeDFaU0FtSmlCMGVYQmxiMllnZG1Gc2RXVXVjMk55YjJ4c1ZHOXdJRDA5UFNBbmJuVnRZbVZ5SnlBbUppQjBlWEJsYjJZZ2RtRnNkV1V1YzJOeWIyeHNUR1ZtZENBOVBUMGdKMjUxYldKbGNpY3BPMXh5WEc1OVhISmNibHh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRkpsZEhWeWJuTWdkR2hsSUdOMWNuSmxiblFnZG1WeWRHbGpZV3dnYzJOeWIyeHNJSEJ2YzJsMGFXOXVMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZlNCbGJHVnRaVzUwWEhKY2JpQXFJRUJ5WlhSMWNtNXpJSHR1ZFcxaVpYSjlYSEpjYmlBcUwxeHlYRzVtZFc1amRHbHZiaUJuWlhSVFkzSnZiR3hVYjNBb1pXeGxiV1Z1ZENrZ2UxeHlYRzRnSUNBZ2NtVjBkWEp1SUdWc1pXMWxiblFnUFQwOUlIZHBibVJ2ZHlBL0lIZHBibVJ2ZHk1elkzSnZiR3haSURvZ1pXeGxiV1Z1ZEM1elkzSnZiR3hVYjNBN1hISmNibjFjY2x4dVhISmNibHh5WEc0dktpcGNjbHh1SUNvZ1VtVjBkWEp1Y3lCMGFHVWdZM1Z5Y21WdWRDQm9iM0pwZW05dWRHRnNJSE5qY205c2JDQndiM05wZEdsdmJpNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0WGFXNWtiM2Q4Uld4bGJXVnVkSDBnWld4bGJXVnVkRnh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdiblZ0WW1WeWZWeHlYRzRnS2k5Y2NseHVablZ1WTNScGIyNGdaMlYwVTJOeWIyeHNUR1ZtZENobGJHVnRaVzUwS1NCN1hISmNiaUFnSUNCeVpYUjFjbTRnWld4bGJXVnVkQ0E5UFQwZ2QybHVaRzkzSUQ4Z2QybHVaRzkzTG5OamNtOXNiRmdnT2lCbGJHVnRaVzUwTG5OamNtOXNiRXhsWm5RN1hISmNibjFjY2x4dVhISmNibHh5WEc0dktpcGNjbHh1SUNvZ1UyVjBjeUIwYUdVZ2MyTnliMnhzSUhCdmMybDBhVzl1TGx4eVhHNGdLaUJBY0dGeVlXMGdlMWRwYm1SdmQzeEZiR1Z0Wlc1MGZTQmxiR1Z0Wlc1MFhISmNiaUFxSUVCd1lYSmhiU0I3Ym5WdFltVnlmU0JzWldaMFhISmNiaUFxSUVCd1lYSmhiU0I3Ym5WdFltVnlmU0IwYjNCY2NseHVJQ292WEhKY2JtWjFibU4wYVc5dUlITmxkRk5qY205c2JDaGxiR1Z0Wlc1MExDQnNaV1owTENCMGIzQXBJSHRjY2x4dUlDQWdJR2xtSUNobGJHVnRaVzUwSUQwOVBTQjNhVzVrYjNjcElIdGNjbHh1SUNBZ0lDQWdJQ0IzYVc1a2IzY3VjMk55YjJ4c1ZHOG9leUJzWldaMExDQjBiM0FzSUdKbGFHRjJhVzl5T2lBbllYVjBieWNnZlNrN1hISmNiaUFnSUNBZ0lDQWdjbVYwZFhKdU8xeHlYRzRnSUNBZ2ZWeHlYRzRnSUNBZ1pXeGxiV1Z1ZEM1elkzSnZiR3hNWldaMElEMGdiR1ZtZER0Y2NseHVJQ0FnSUdWc1pXMWxiblF1YzJOeWIyeHNWRzl3SUQwZ2RHOXdPMXh5WEc1OVhISmNibHh5WEc0dkx5QkZlSEJ2Y25SY2NseHVaWGh3YjNKMElHUmxabUYxYkhRZ2RXa3VjMk55YjJ4c1ZHODdYSEpjYmlJc0ltbHRjRzl5ZENCMWFTQm1jbTl0SUNjdUwyTnZjbVVuTzF4eVhHNWNjbHh1THk4Z1FXUmtMVzl1YzF4eVhHNXBiWEJ2Y25RZ0p5NHZZV1JrTFc5dWN5OTBiMmRuYkdVbk8xeHlYRzVwYlhCdmNuUWdKeTR2WVdSa0xXOXVjeTl6WTNKdmJHd3RkRzhuTzF4eVhHNWNjbHh1THk4Z1JYaHdiM0owWEhKY2JtVjRjRzl5ZENCa1pXWmhkV3gwSUhWcE8xeHlYRzVjY2x4dUx5OGdVMlVnWlhod2IyNWxJR3hoSUdsdWRHVnlabUY2SUdkc2IySmhiQ0JjSW5WcFhDSWdaVzRnWld3Z1kyOXVkR1Y0ZEc4Z1pHVnNJRzlpYW1WMGJ5QmNJbmRwYm1SdmQxd2lJSE5wSUc1dklHVjRhWE4wWlNCd2NtVjJhV0Z0Wlc1MFpTNWNjbHh1YVdZZ0tIZHBibVJ2ZHlBbUppQWhkMmx1Wkc5M0xuVnBLU0I3WEhKY2JpQWdJQ0IzYVc1a2IzY3VkV2tnUFNCMWFUdGNjbHh1ZlZ4eVhHNGlYU3dpYm1GdFpYTWlPbHRkTENKdFlYQndhVzVuY3lJNklrRkJRVUVzVTBGQlpUdEJRVU5tTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hKUVVGSkxFMUJRVTBzUlVGQlJTeFRRVUZUTEVkQlFVY3NVVUZCVVN4RlFVRkZPMEZCUTJ4RExGRkJRVkVzUzBGQlN5eE5RVUZOTEVWQlFVVXNTVUZCU1N4UlFVRlJMRVZCUVVVN1FVRkRia01zV1VGQldTeE5RVUZOTEVWQlFVVXNRMEZCUXl4WFFVRlhMRWRCUVVjc1JVRkJSU3hEUVVGRExGbEJRVmtzUTBGQlF5eERRVUZETzBGQlEzQkVMRkZCUVZFc1EwRkJRenRCUVVOVUxFbEJRVWtzUTBGQlF6dEJRVU5NTzBGQlEwRXNRMEZCUXpzN1FVTldSRHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNUVUZCVFN4SFFVRkhMRWRCUVVjc1NVRkJTU3hQUVVGUExFVkJRVVVzUTBGQlF6dEJRVU14UWp0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEVzVVVGQlVTeERRVUZETEdkQ1FVRm5RaXhEUVVGRExHVkJRV1VzUlVGQlJTeExRVUZMTEVsQlFVazdRVUZEY0VRc1NVRkJTU3hOUVVGTkxFbEJRVWtzUjBGQlJ5eEhRVUZITEVOQlFVTXNSMEZCUnl4RFFVRkRMRXRCUVVzc1EwRkJReXhOUVVGTkxFTkJRVU1zUTBGQlF6dEJRVU4yUXl4SlFVRkpMRWxCUVVrc1NVRkJTU3hKUVVGSkxFdEJRVXNzUTBGQlF5eFpRVUZaTEV0QlFVc3NXVUZCV1N4RlFVRkZPMEZCUTNKRUxGRkJRVkVzUjBGQlJ5eERRVUZETEUxQlFVMHNRMEZCUXl4TFFVRkxMRU5CUVVNc1RVRkJUU3hEUVVGRExFTkJRVU03UVVGRGFrTXNVVUZCVVN4SlFVRkpMRVZCUVVVc1EwRkJRenRCUVVObUxFbEJRVWtzUTBGQlF6dEJRVU5NTEVOQlFVTXNSVUZCUlN4SlFVRkpMRU5CUVVNc1EwRkJRenRCUVVOVU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hUUVVGVExGVkJRVlVzUTBGQlF5eEZRVUZGTEVWQlFVVTdRVUZEZUVJc1NVRkJTU3hMUVVGTExFMUJRVTBzU1VGQlNTeEpRVUZKTEVWQlFVVXNRMEZCUXl4VFFVRlRMRVZCUVVVN1FVRkRja01zVVVGQlVTeEpRVUZKTEVsQlFVa3NRMEZCUXl4VlFVRlZMRU5CUVVNc1MwRkJTeXhEUVVGRExFbEJRVWtzUTBGQlF5eEpRVUZKTEVOQlFVTXNWVUZCVlN4RFFVRkRMRTFCUVUwc1EwRkJReXhGUVVGRk8wRkJRMmhGTEZsQlFWa3NUMEZCVHl4SlFVRkpMRU5CUVVNc1MwRkJTeXhEUVVGRExFTkJRVU1zUTBGQlF5eERRVUZETzBGQlEycERMRkZCUVZFc1EwRkJRenRCUVVOVUxFbEJRVWtzUTBGQlF6dEJRVU5NTEVsQlFVa3NUMEZCVHl4SlFVRkpMRU5CUVVNN1FVRkRhRUlzUTBGQlF6dEJRVU5FTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeEZRVUZGTEVOQlFVTXNUVUZCVFN4SFFVRkhMRlZCUVZVc1JVRkJSU3hGUVVGRkxFbEJRVWtzUlVGQlJTeFBRVUZQTEVWQlFVVTdRVUZEZWtNc1NVRkJTU3hQUVVGUExFbEJRVWtzVDBGQlR5eERRVUZETEU5QlFVOHNTVUZCU1R0QlFVTnNRenRCUVVOQkxGRkJRVkVzU1VGQlNTeFBRVUZQTEVsQlFVa3NTMEZCU3l4UlFVRlJMRWxCUVVrc1NVRkJTU3hMUVVGTExFbEJRVWtzUlVGQlJUdEJRVU4yUkN4WlFVRlpMRTlCUVU4c1IwRkJSeXhKUVVGSkxFTkJRVU03UVVGRE0wSXNXVUZCV1N4SlFVRkpMRWRCUVVjc1QwRkJUeXhEUVVGRExFbEJRVWtzUTBGQlF6dEJRVU5vUXl4UlFVRlJMRU5CUVVNc1RVRkJUVHRCUVVObUxGbEJRVmtzVDBGQlR5eEhRVUZITEU5QlFVOHNTVUZCU1N4RlFVRkZMRU5CUVVNN1FVRkRjRU1zVVVGQlVTeERRVUZETzBGQlExUTdRVUZEUVR0QlFVTkJMRkZCUVZFc1RVRkJUU3hSUVVGUkxFZEJRVWNzUlVGQlJTeERRVUZETEZOQlFWTXNRMEZCUXl4UlFVRlJMRU5CUVVNc1YwRkJWeXhEUVVGRExFTkJRVU03UVVGRE5VUXNVVUZCVVN4SlFVRkpMRWxCUVVrc1MwRkJTeXhKUVVGSkxFbEJRVWtzU1VGQlNTeExRVUZMTEZOQlFWTXNSVUZCUlR0QlFVTnFSQ3haUVVGWkxFbEJRVWtzUjBGQlJ5eFJRVUZSTEVOQlFVTTdRVUZETlVJc1VVRkJVU3hEUVVGRExFMUJRVTBzU1VGQlNTeEpRVUZKTEV0QlFVc3NRMEZCUXl4UlFVRlJMRVZCUVVVN1FVRkRka01zV1VGQldTeFBRVUZQTEVWQlFVVXNRMEZCUXp0QlFVTjBRaXhaUVVGWkxFOUJRVTg3UVVGRGJrSXNVVUZCVVN4RFFVRkRPMEZCUTFRN1FVRkRRVHRCUVVOQkxGRkJRVkVzUjBGQlJ5eERRVUZETEUxQlFVMHNRMEZCUXl4RlFVRkZMRU5CUVVNc1EwRkJRenRCUVVOMlFqdEJRVU5CTzBGQlEwRXNVVUZCVVN4TlFVRk5MRTFCUVUwc1IwRkJSeXhWUVVGVkxFTkJRVU1zUlVGQlJTeERRVUZETEVOQlFVTTdRVUZEZEVNc1VVRkJVU3hOUVVGTkxGVkJRVlVzUjBGQlJ5eFBRVUZQTEVOQlFVTXNWVUZCVlN4SlFVRkpMRTFCUVUwc1EwRkJRenRCUVVONFJDeFJRVUZSTEVsQlFVa3NWVUZCVlN4TFFVRkxMRTFCUVUwc1JVRkJSVHRCUVVOdVF5eFpRVUZaTEVsQlFVa3NUVUZCVFN4RlFVRkZPMEZCUTNoQ0xHZENRVUZuUWl4RlFVRkZMRU5CUVVNc1UwRkJVeXhEUVVGRExFMUJRVTBzUTBGQlF5eERRVUZETEVkQlFVY3NSVUZCUlN4TlFVRk5MRU5CUVVNc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRGNFUXNXVUZCV1N4RFFVRkRPMEZCUTJJc1dVRkJXU3hKUVVGSkxFTkJRVU1zUTBGQlF5eE5RVUZOTEVWQlFVVXNVVUZCVVN4RFFVRkRMRU5CUVVNc1VVRkJVU3hEUVVGRExGVkJRVlVzUTBGQlF5eEZRVUZGTzBGQlF6RkVMR2RDUVVGblFpeEZRVUZGTEVOQlFVTXNVMEZCVXl4RFFVRkRMRWRCUVVjc1EwRkJReXhEUVVGRExFZEJRVWNzUlVGQlJTeFZRVUZWTEVOQlFVTXNRMEZCUXl4RFFVRkRMRU5CUVVNN1FVRkRja1FzV1VGQldTeERRVUZETzBGQlEySXNVVUZCVVN4RFFVRkRPMEZCUTFRc1VVRkJVU3hKUVVGSkxFOUJRVThzUTBGQlF5eFJRVUZSTEVWQlFVVTdRVUZET1VJc1dVRkJXU3hGUVVGRkxFTkJRVU1zUzBGQlN5eERRVUZETEd0Q1FVRnJRaXhIUVVGSExFTkJRVU1zUlVGQlJTeFBRVUZQTEVOQlFVTXNVVUZCVVN4RFFVRkRMRU5CUVVNc1EwRkJReXhEUVVGRE8wRkJRMnBGTEZGQlFWRXNRMEZCUXp0QlFVTlVMRkZCUVZFc1JVRkJSU3hEUVVGRExGTkJRVk1zUTBGQlF5eE5RVUZOTEVOQlFVTXNZVUZCWVN4RlFVRkZMRU5CUVVNc1EwRkJReXhQUVVGUExFTkJRVU1zVDBGQlR5eERRVUZETEVOQlFVTTdRVUZET1VRN1FVRkRRVHRCUVVOQkxGRkJRVkVzU1VGQlNTeEpRVUZKTEVsQlFVa3NSVUZCUlN4RFFVRkRMRXRCUVVzc1EwRkJReXhQUVVGUExFdEJRVXNzVFVGQlRTeEZRVUZGTzBGQlEycEVMRmxCUVZrc1JVRkJSU3hEUVVGRExFdEJRVXNzUTBGQlF5eFBRVUZQTEVkQlFVY3NSVUZCUlN4RFFVRkRPMEZCUTJ4RExGRkJRVkVzUTBGQlF6dEJRVU5VTzBGQlEwRXNVVUZCVVN4RlFVRkZMRU5CUVVNc1YwRkJWeXhIUVVGSExFVkJRVVVzUTBGQlF5eFpRVUZaTEVOQlFVTTdRVUZEZWtNN1FVRkRRVHRCUVVOQkxGRkJRVkVzUlVGQlJTeERRVUZETEZOQlFWTXNRMEZCUXl4TlFVRk5MRU5CUVVNc1YwRkJWeXhGUVVGRkxFTkJRVU1zU1VGQlNTeERRVUZETEVOQlFVTTdRVUZEYUVRN1FVRkRRVHRCUVVOQkxGRkJRVkVzU1VGQlNTeEpRVUZKTEVWQlFVVTdRVUZEYkVJc1dVRkJXU3hQUVVGUExFVkJRVVVzUTBGQlF6dEJRVU4wUWl4WlFVRlpMRTlCUVU4N1FVRkRia0lzVVVGQlVTeERRVUZETzBGQlExUTdRVUZEUVN4UlFVRlJMRTFCUVUwc1JVRkJSU3hIUVVGSExFMUJRVTBzUTBGQlF5eG5Ra0ZCWjBJc1EwRkJReXhGUVVGRkxFVkJRVVVzVDBGQlR5eERRVUZETEUxQlFVMHNRMEZCUXl4RFFVRkRPMEZCUXk5RUxGRkJRVkVzVFVGQlRTeEpRVUZKTEVkQlFVY3NUVUZCVFR0QlFVTXpRaXhaUVVGWkxFbEJRVWtzVDBGQlR5eERRVUZETEUxQlFVMHNSVUZCUlR0QlFVTm9ReXhuUWtGQlowSXNSVUZCUlN4RFFVRkRMRTFCUVUwc1JVRkJSU3hEUVVGRE8wRkJRelZDTEZsQlFWa3NRMEZCUXp0QlFVTmlMRmxCUVZrc1NVRkJTU3hQUVVGUExFTkJRVU1zVjBGQlZ5eExRVUZMTEZOQlFWTXNTVUZCU1N4UFFVRlBMRU5CUVVNc1YwRkJWeXhGUVVGRk8wRkJRekZGTEdkQ1FVRm5RaXhGUVVGRkxFTkJRVU1zUzBGQlN5eERRVUZETEU5QlFVOHNSMEZCUnl4TlFVRk5MRU5CUVVNN1FVRkRNVU1zV1VGQldTeERRVUZETzBGQlEySXNXVUZCV1N4UFFVRlBMRVZCUVVVc1EwRkJRenRCUVVOMFFpeFJRVUZSTEVOQlFVTXNRMEZCUXp0QlFVTldPMEZCUTBFN1FVRkRRU3hSUVVGUkxFbEJRVWtzZFVKQlFYVkNMRU5CUVVNc1NVRkJTU3hEUVVGRExFVkJRVVVzUTBGQlF5eG5Ra0ZCWjBJc1EwRkJReXh4UWtGQmNVSXNRMEZCUXl4RFFVRkRPMEZCUTNCR0xHZENRVUZuUWl4RlFVRkZMRU5CUVVNc1owSkJRV2RDTEVOQlFVTXNXVUZCV1N4RFFVRkRMRXRCUVVzc1UwRkJVeXhGUVVGRk8wRkJRMnBGTEZsQlFWa3NSMEZCUnl4RFFVRkRMRWRCUVVjc1EwRkJReXhGUVVGRkxFVkJRVVVzU1VGQlNTeERRVUZETEVOQlFVTTdRVUZET1VJc1VVRkJVU3hEUVVGRExFMUJRVTA3UVVGRFppeFpRVUZaTEVsQlFVa3NSVUZCUlN4RFFVRkRPMEZCUTI1Q0xGRkJRVkVzUTBGQlF6dEJRVU5VTEVsQlFVa3NRMEZCUXl4RFFVRkRMRU5CUVVNN1FVRkRVQ3hEUVVGRExFTkJRVU03UVVGRFJqdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hGUVVGRkxFTkJRVU1zVTBGQlV5eEhRVUZITEZWQlFWVXNSVUZCUlN4RlFVRkZPMEZCUXpkQ0xFbEJRVWtzVDBGQlR5eERRVUZETEVWQlFVVXNRMEZCUXl4VFFVRlRMRU5CUVVNc1VVRkJVU3hEUVVGRExGZEJRVmNzUTBGQlF5eERRVUZETzBGQlF5OURMRVZCUVVNN1FVRkRSRHRCUVVObExFVkJRVVVzUTBGQlF5eE5RVUZOT3p0QlEzcEplRUlzVFVGQlRTeE5RVUZOTEVkQlFVYzdRVUZEWmp0QlFVTkJMRWxCUVVrc1RVRkJUU3hGUVVGRkxFTkJRVU1zU1VGQlNTeERRVUZETzBGQlEyeENPMEZCUTBFc1NVRkJTU3hOUVVGTkxFVkJRVVVzUTBGQlF5eEpRVUZKTEVOQlFVTXNSMEZCUnl4RFFVRkRMRWRCUVVjc1EwRkJRenRCUVVNeFFqdEJRVU5CTEVsQlFVa3NUMEZCVHl4RlFVRkZMRU5CUVVNc1NVRkJTU3hEUVVGRExFZEJRVWNzU1VGQlNTeERRVUZETEVkQlFVY3NRMEZCUXl4RFFVRkRMRWRCUVVjc1EwRkJReXhGUVVGRkxFTkJRVU1zUTBGQlF6dEJRVU40UXp0QlFVTkJMRWxCUVVrc1UwRkJVeXhGUVVGRkxFTkJRVU03UVVGRGFFSXNVVUZCVVN4RFFVRkRMRWRCUVVjc1IwRkJSenRCUVVObUxHTkJRV01zUTBGQlF5eEhRVUZITEVOQlFVTXNSMEZCUnl4RFFVRkRMRWRCUVVjc1EwRkJRenRCUVVNelFpeGpRVUZqTEVOQlFVTXNSMEZCUnl4SlFVRkpMRU5CUVVNc1IwRkJSeXhEUVVGRExFVkJRVVVzUjBGQlJ5eERRVUZETEVkQlFVY3NRMEZCUXl4RlFVRkZMRU5CUVVNc1EwRkJReXhIUVVGSExFTkJRVU03UVVGRE4wTXNTMEZCU3p0QlFVTk1PMEZCUTBFc1EwRkJRenM3UVVOWVJEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRTFCUVUwc1owSkJRV2RDTEVkQlFVY3NTVUZCU1N4UFFVRlBMRVZCUVVVc1EwRkJRenRCUVVOMlF6dEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNSVUZCUlN4RFFVRkRMRkZCUVZFc1IwRkJSeXhWUVVGVkxFOUJRVThzUlVGQlJTeFBRVUZQTEVWQlFVVTdRVUZETVVNc1NVRkJTU3hKUVVGSkxFTkJRVU1zYlVKQlFXMUNMRU5CUVVNc1QwRkJUeXhEUVVGRExFVkJRVVU3UVVGRGRrTXNVVUZCVVN4UFFVRlBMRWRCUVVjc1QwRkJUeXhKUVVGSkxFVkJRVVVzUTBGQlF6dEJRVU5vUXl4UlFVRlJMRTlCUVU4c1IwRkJSeXhOUVVGTkxFTkJRVU03UVVGRGVrSXNTVUZCU1N4RFFVRkRPMEZCUTB3c1NVRkJTU3hOUVVGTk8wRkJRMVlzVVVGQlVTeEhRVUZITEVkQlFVY3NTVUZCU1R0QlFVTnNRaXhSUVVGUkxFbEJRVWtzUjBGQlJ5eEpRVUZKTzBGQlEyNUNMRkZCUVZFc1VVRkJVU3hIUVVGSExFbEJRVWs3UVVGRGRrSXNVVUZCVVN4TlFVRk5MRVZCUVVVc1VVRkJVU3hIUVVGSExGTkJRVk03UVVGRGNFTXNTMEZCU3l4SFFVRkhMRTlCUVU4c1EwRkJRenRCUVVOb1FqdEJRVU5CTEVsQlFVa3NXVUZCV1N4RFFVRkRMRTlCUVU4c1EwRkJReXhEUVVGRE8wRkJRekZDTzBGQlEwRXNTVUZCU1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhQUVVGUExGRkJRVkVzUzBGQlN5eFZRVUZWTEVkQlFVY3NVVUZCVVN4SFFVRkhMRTFCUVUwc1EwRkJReXhSUVVGUkxFTkJRVU1zU1VGQlNTeE5RVUZOTEVOQlFVTXNUMEZCVHl4RFFVRkRPMEZCUTNCSE8wRkJRMEVzU1VGQlNTeE5RVUZOTEZGQlFWRXNSMEZCUnl4WlFVRlpMRU5CUVVNc1QwRkJUeXhEUVVGRExFTkJRVU03UVVGRE0wTXNTVUZCU1N4TlFVRk5MRk5CUVZNc1IwRkJSeXhoUVVGaExFTkJRVU1zVDBGQlR5eERRVUZETEVOQlFVTTdRVUZETjBNN1FVRkRRU3hKUVVGSkxFMUJRVTBzVFVGQlRTeEhRVUZITEVkQlFVY3NTVUZCU1N4UlFVRlJMRU5CUVVNN1FVRkRia01zU1VGQlNTeE5RVUZOTEU5QlFVOHNSMEZCUnl4SlFVRkpMRWxCUVVrc1UwRkJVeXhEUVVGRE8wRkJRM1JETzBGQlEwRXNTVUZCU1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhOUVVGTkxFZEJRVWNzVVVGQlVTeERRVUZETzBGQlEzWkRMRWxCUVVrc1RVRkJUU3hUUVVGVExFZEJRVWNzVDBGQlR5eEhRVUZITEZOQlFWTXNRMEZCUXp0QlFVTXhRenRCUVVOQkxFbEJRVWtzU1VGQlNTeFJRVUZSTEV0QlFVc3NRMEZCUXl4SlFVRkpMRk5CUVZNc1MwRkJTeXhEUVVGRExFVkJRVVU3UVVGRE0wTXNVVUZCVVN4UFFVRlBMRTlCUVU4c1EwRkJReXhQUVVGUExFTkJRVU1zUlVGQlJTeFRRVUZUTEVWQlFVVXNTVUZCU1N4RlFVRkZMRU5CUVVNc1EwRkJRenRCUVVOd1JDeEpRVUZKTEVOQlFVTTdRVUZEVER0QlFVTkJMRWxCUVVrc1NVRkJTU3hSUVVGUkxFbEJRVWtzUTBGQlF5eEZRVUZGTzBGQlEzWkNMRkZCUVZFc1UwRkJVeXhEUVVGRExFOUJRVThzUlVGQlJTeFBRVUZQTEVWQlFVVXNUVUZCVFN4RFFVRkRMRU5CUVVNN1FVRkROVU1zVVVGQlVTeFBRVUZQTEU5QlFVOHNRMEZCUXl4UFFVRlBMRU5CUVVNc1JVRkJSU3hUUVVGVExFVkJRVVVzU1VGQlNTeEZRVUZGTEVOQlFVTXNRMEZCUXp0QlFVTndSQ3hKUVVGSkxFTkJRVU03UVVGRFREdEJRVU5CTEVsQlFVa3NUVUZCVFN4VFFVRlRMRWRCUVVjc1YwRkJWeXhEUVVGRExFZEJRVWNzUlVGQlJTeERRVUZETzBGQlEzaERPMEZCUTBFc1NVRkJTU3hQUVVGUExFbEJRVWtzVDBGQlR5eERRVUZETEU5QlFVOHNTVUZCU1R0QlFVTnNReXhSUVVGUkxFMUJRVTBzVTBGQlV5eEhRVUZITzBGQlF6RkNMRmxCUVZrc1RVRkJUU3hGUVVGRkxFMUJRVTBzVDBGQlR5eERRVUZETEVWQlFVVXNVMEZCVXl4RlFVRkZMRXRCUVVzc1JVRkJSU3hEUVVGRE8wRkJRM1pFTEZOQlFWTXNRMEZCUXp0QlFVTldMRkZCUVZFc1owSkJRV2RDTEVOQlFVTXNSMEZCUnl4RFFVRkRMRTlCUVU4c1JVRkJSU3hUUVVGVExFTkJRVU1zUTBGQlF6dEJRVU5xUkR0QlFVTkJMRkZCUVZFc1RVRkJUU3hKUVVGSkxFZEJRVWNzUjBGQlJ5eEpRVUZKTzBGQlF6VkNMRmxCUVZrc1RVRkJUU3hSUVVGUkxFZEJRVWNzU1VGQlNTeERRVUZETEVkQlFVY3NRMEZCUXl4RFFVRkRMRWRCUVVjc1IwRkJSeXhUUVVGVExFdEJRVXNzVVVGQlVTeEhRVUZITEVsQlFVa3NRMEZCUXl4RlFVRkZMRU5CUVVNc1EwRkJReXhEUVVGRE8wRkJRMmhHTEZsQlFWa3NUVUZCVFN4TFFVRkxMRWRCUVVjc1VVRkJVU3hEUVVGRExGRkJRVkVzUTBGQlF5eERRVUZETzBGQlF6ZERMRmxCUVZrc1UwRkJVeXhEUVVGRExFOUJRVThzUlVGQlJTeFRRVUZUTEVkQlFVY3NVMEZCVXl4SFFVRkhMRXRCUVVzc1JVRkJSU3hSUVVGUkxFZEJRVWNzVVVGQlVTeEhRVUZITEV0QlFVc3NRMEZCUXl4RFFVRkRPMEZCUXpOR0xGbEJRVmtzU1VGQlNTeFJRVUZSTEVkQlFVY3NRMEZCUXl4RlFVRkZPMEZCUXpsQ0xHZENRVUZuUWl4VFFVRlRMRU5CUVVNc1MwRkJTeXhIUVVGSExIRkNRVUZ4UWl4RFFVRkRMRWxCUVVrc1EwRkJReXhEUVVGRE8wRkJRemxFTEZsQlFWa3NRMEZCUXl4TlFVRk5PMEZCUTI1Q0xHZENRVUZuUWl4blFrRkJaMElzUTBGQlF5eE5RVUZOTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkRha1FzWjBKQlFXZENMRTlCUVU4c1EwRkJReXhGUVVGRkxGTkJRVk1zUlVGQlJTeEpRVUZKTEVWQlFVVXNRMEZCUXl4RFFVRkRPMEZCUXpkRExGbEJRVmtzUTBGQlF6dEJRVU5pTEZGQlFWRXNRMEZCUXl4RFFVRkRPMEZCUTFZc1VVRkJVU3hUUVVGVExFTkJRVU1zUzBGQlN5eEhRVUZITEhGQ1FVRnhRaXhEUVVGRExFbEJRVWtzUTBGQlF5eERRVUZETzBGQlEzUkVMRWxCUVVrc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRFVDeEZRVUZETzBGQlEwUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxGTkJRVk1zV1VGQldTeERRVUZETEU5QlFVOHNSVUZCUlR0QlFVTXZRaXhKUVVGSkxFMUJRVTBzVTBGQlV5eEhRVUZITEdkQ1FVRm5RaXhEUVVGRExFZEJRVWNzUTBGQlF5eFBRVUZQTEVOQlFVTXNRMEZCUXp0QlFVTndSQ3hKUVVGSkxFbEJRVWtzUTBGQlF5eFRRVUZUTEVWQlFVVTdRVUZEY0VJc1VVRkJVU3hQUVVGUE8wRkJRMllzU1VGQlNTeERRVUZETzBGQlEwd3NTVUZCU1N4dlFrRkJiMElzUTBGQlF5eFRRVUZUTEVOQlFVTXNTMEZCU3l4RFFVRkRMRU5CUVVNN1FVRkRNVU1zU1VGQlNTeG5Ra0ZCWjBJc1EwRkJReXhOUVVGTkxFTkJRVU1zVDBGQlR5eERRVUZETEVOQlFVTTdRVUZEY2tNc1NVRkJTU3hUUVVGVExFTkJRVU1zVFVGQlRTeEZRVUZGTEVOQlFVTTdRVUZEZGtJc1EwRkJRenRCUVVORU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc2JVSkJRVzFDTEVOQlFVTXNTMEZCU3l4RlFVRkZPMEZCUTNCRExFbEJRVWtzVDBGQlR5eExRVUZMTEV0QlFVc3NUVUZCVFN4TFFVRkxMRXRCUVVzc1NVRkJTU3hQUVVGUExFdEJRVXNzUTBGQlF5eFRRVUZUTEV0QlFVc3NVVUZCVVN4SlFVRkpMRTlCUVU4c1MwRkJTeXhEUVVGRExGVkJRVlVzUzBGQlN5eFJRVUZSTEVOQlFVTXNRMEZCUXp0QlFVTjBTQ3hEUVVGRE8wRkJRMFE3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hUUVVGVExGbEJRVmtzUTBGQlF5eFBRVUZQTEVWQlFVVTdRVUZETDBJc1NVRkJTU3hQUVVGUExFOUJRVThzUzBGQlN5eE5RVUZOTEVkQlFVY3NUVUZCVFN4RFFVRkRMRTlCUVU4c1IwRkJSeXhQUVVGUExFTkJRVU1zVTBGQlV5eERRVUZETzBGQlEyNUZMRU5CUVVNN1FVRkRSRHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc1lVRkJZU3hEUVVGRExFOUJRVThzUlVGQlJUdEJRVU5vUXl4SlFVRkpMRTlCUVU4c1QwRkJUeXhMUVVGTExFMUJRVTBzUjBGQlJ5eE5RVUZOTEVOQlFVTXNUMEZCVHl4SFFVRkhMRTlCUVU4c1EwRkJReXhWUVVGVkxFTkJRVU03UVVGRGNFVXNRMEZCUXp0QlFVTkVPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVN4VFFVRlRMRk5CUVZNc1EwRkJReXhQUVVGUExFVkJRVVVzU1VGQlNTeEZRVUZGTEVkQlFVY3NSVUZCUlR0QlFVTjJReXhKUVVGSkxFbEJRVWtzVDBGQlR5eExRVUZMTEUxQlFVMHNSVUZCUlR0QlFVTTFRaXhSUVVGUkxFMUJRVTBzUTBGQlF5eFJRVUZSTEVOQlFVTXNSVUZCUlN4SlFVRkpMRVZCUVVVc1IwRkJSeXhGUVVGRkxGRkJRVkVzUlVGQlJTeE5RVUZOTEVWQlFVVXNRMEZCUXl4RFFVRkRPMEZCUTNwRUxGRkJRVkVzVDBGQlR6dEJRVU5tTEVsQlFVa3NRMEZCUXp0QlFVTk1MRWxCUVVrc1QwRkJUeXhEUVVGRExGVkJRVlVzUjBGQlJ5eEpRVUZKTEVOQlFVTTdRVUZET1VJc1NVRkJTU3hQUVVGUExFTkJRVU1zVTBGQlV5eEhRVUZITEVkQlFVY3NRMEZCUXp0QlFVTTFRaXhEUVVGRE8wRkJRMFE3UVVGRFFUdEJRVU5sTEVWQlFVVXNRMEZCUXl4UlFVRlJPenRCUXk5SU1VSTdRVUZEUVN4SlFVRkpMRTFCUVUwc1NVRkJTU3hEUVVGRExFMUJRVTBzUTBGQlF5eEZRVUZGTEVWQlFVVTdRVUZETVVJc1NVRkJTU3hOUVVGTkxFTkJRVU1zUlVGQlJTeEhRVUZITEVWQlFVVXNRMEZCUXp0QlFVTnVRanM3T3pzaWZRPT1cbiIsIi8vIGNsaXBzLmpzXHJcblxyXG4vLyBpbXBvcnQgZWpzIGZyb20gJy4vdXRpbC9lanMuanMnXHJcbmltcG9ydCBlc2NhcGUgZnJvbSAnLi91dGlsL2VzY2FwZS5qcydcclxuXHJcbmltcG9ydCB1aSBmcm9tICdAZ29jbGlwcy91aS1raXQnXHJcblxyXG4vKipcclxuICogUHJlZmlqbyBwYXJhIGVzcGVjaWZpY2FyIHJlZmVyZW5jaWFzIGEgY2xpcHMgZW4gaW5jbHVzaW9uZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7c3RyaW5nfVxyXG4gKi9cclxuY29uc3QgX2NsaXBQcmVmaXggPSAnY2xpcDonO1xyXG5cclxuLyoqXHJcbiAqIEV4cHJlc2nDs24gcGFyYSB2ZXJpZmljYXIgc2kgdW5hIGNhZGVuYSBzb2xvIGNvbnRpZW5lIGVzcGFjaW9zLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1JlZ0V4cH1cclxuICovXHJcbi8vIGNvbnN0IF93aGl0ZXNwYWNlUmVnZXhwID0gL15cXHMqJC87XHJcblxyXG4vKipcclxuICogTWFwcyByb290IGVsZW1lbnRzIHRvIGNsaXBzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8SFRNTEVsZW1lbnQsIENsaXA+fVxyXG4gKi9cclxuY29uc3QgX3Jvb3RzID0gbmV3IFdlYWtNYXAoKVxyXG5cclxuLyoqXHJcbiAqIFN0b3JlcyBwcml2YXRlIHN0YXRlIGZvciBjbGlwcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtXZWFrTWFwPENsaXAsIHtcclxuICogICAgIHJvb3Q6IEhUTUxFbGVtZW50fG51bGwsXHJcbiAqICAgICBsaXN0ZW5lcnM6IE1hcCxcclxuICogICAgIGxvYWRTdGFydGVkOiBmYWxzZSxcclxuICogICAgIGxvYWRUaW1lOiAwIFxyXG4gKiB9Pn1cclxuICovXHJcbmNvbnN0IF9zdGF0ZXMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogU2hhcmVkIHN0eWxlIGVsZW1lbnQgY29udGFpbmluZyB0aGUgc3R5bGVzIG9mIHJlZ2lzdGVyZWQgY2xpcHMuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtIVE1MU3R5bGVFbGVtZW50fHVuZGVmaW5lZH1cclxuICovXHJcbmxldCBfc3R5bGVFbGVtZW50XHJcblxyXG5cclxuLyoqXHJcbiAqIEJhc2UgY2xhc3MgZm9yIGNsaXBzLlxyXG4gKi9cclxuY2xhc3MgQ2xpcCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBdmFpbGFibGUgaW5jbHVzaW9uIHBvc2l0aW9ucy5cclxuICAgICAqXHJcbiAgICAgKiBAZW51bSB7c3RyaW5nfVxyXG4gICAgICovXHJcbiAgICBzdGF0aWMgUG9zaXRpb24gPSBPYmplY3QuZnJlZXplKHtcclxuICAgICAgICBzdGFydDogJ3N0YXJ0JyxcclxuICAgICAgICBlbmQ6ICdlbmQnLFxyXG4gICAgICAgIGJlZm9yZTogJ2JlZm9yZScsXHJcbiAgICAgICAgYWZ0ZXI6ICdhZnRlcicsXHJcbiAgICAgICAgcmVwbGFjZTogJ3JlcGxhY2UnXHJcbiAgICB9KVxyXG4gICAgXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSBDbGlwIGluc3RhbmNlLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gQ3JlYXRpb24gb3B0aW9ucy5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3Iob3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgX3N0YXRlcy5zZXQodGhpcywge1xyXG4gICAgICAgICAgICByb290OiBudWxsLFxyXG4gICAgICAgICAgICBsaXN0ZW5lcnM6IG5ldyBNYXAoKSxcclxuICAgICAgICAgICAgbG9hZFN0YXJ0ZWQ6IGZhbHNlLFxyXG4gICAgICAgICAgICBsb2FkVGltZTogMFxyXG4gICAgICAgIH0pXHJcblxyXG4gICAgICAgIHRoaXMuY3JlYXRlKG9wdGlvbnMpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHJvb3QgZWxlbWVudC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7RWxlbWVudHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCByb290KCkge1xyXG4gICAgICAgIHJldHVybiBfc3RhdGVzLmdldCh0aGlzKS5yb290XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHR5cGUgbmFtZS5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7c3RyaW5nfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjbGlwTmFtZSgpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy5jb25zdHJ1Y3Rvci5uYW1lXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbG9zZXN0IGFuY2VzdG9yIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgcGFyZW50Q2xpcCgpIHtcclxuICAgICAgICBmb3IgKGxldCBlbGVtZW50ID0gdGhpcy5yb290Py5wYXJlbnRFbGVtZW50OyBlbGVtZW50OyBlbGVtZW50ID0gZWxlbWVudC5wYXJlbnRFbGVtZW50KSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCkge1xyXG4gICAgICAgICAgICAgICAgcmV0dXJuIGNsaXBcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIG51bGxcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEltbWVkaWF0ZSBjaGlsZCBjbGlwcywgZXhjbHVkaW5nIHRoZWlyIGRlc2NlbmRhbnRzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwW119XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNoaWxkQ2xpcHMoKSB7XHJcbiAgICAgICAgY29uc3QgY2xpcHMgPSBbXVxyXG5cclxuICAgICAgICBjb25zdCBjb2xsZWN0ID0gZWxlbWVudCA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCkge1xyXG4gICAgICAgICAgICAgICAgY2xpcHMucHVzaChjbGlwKVxyXG4gICAgICAgICAgICAgICAgcmV0dXJuXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgZWxlbWVudC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qgcm9vdCA9IHRoaXMucm9vdFxyXG5cclxuICAgICAgICBpZiAocm9vdCkge1xyXG4gICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIHJvb3QuY2hpbGRyZW4pIHtcclxuICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiBjbGlwc1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogTnVtYmVyIG9mIGltbWVkaWF0ZSBjaGlsZCBjbGlwcy5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7bnVtYmVyfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjaGlsZENvdW50KCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLmNoaWxkQ2xpcHMubGVuZ3RoXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBUaW1lc3RhbXAgb2YgdGhlIGxhc3Qgc3VjY2Vzc2Z1bCBkYXRhIGxvYWQsIG9yIHplcm8gaWYgbm9uZSBoYXMgY29tcGxldGVkLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtudW1iZXJ9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGxvYWRUaW1lKCkge1xyXG4gICAgICAgIHJldHVybiBfc3RhdGVzLmdldCh0aGlzKS5sb2FkVGltZVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGNsaXAgaW5zdGFuY2UuIENhbGxlZCBieSB0aGUgY29uc3RydWN0b3IuXHJcbiAgICAgKiBcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIENyZWF0aW9uIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZH1cclxuICAgICAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmNsdWRlcyB0aGUgY2xpcCByZWxhdGl2ZSB0byB0aGUgc3BlY2lmaWVkIHRhcmdldCBlbGVtZW50LlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7RWxlbWVudH0gdGFyZ2V0IFRhcmdldCBlbGVtZW50LlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge0NsaXAuUG9zaXRpb259IFtvcHRpb25zLnBvc2l0aW9uPUNsaXAuUG9zaXRpb24uZW5kXSBQb3NpdGlvbiByZWxhdGl2ZSB0byB0aGUgdGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxDbGlwPn0gUmVzb2x2ZXMgdG8gdGhpcyBjbGlwIGFmdGVyIHJlYWR5KCkgY29tcGxldGVzLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBpbmNsdWRlKHRhcmdldCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgb3B0aW9ucyA9IHsgLi4ub3B0aW9ucyB9XHJcblxyXG4gICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcyk7XHJcbiAgICAgICAgY29uc3QgcHJldmlvdXMgPSBzdGF0ZS5pbmNsdWRlUHJvbWlzZSA/PyBQcm9taXNlLnJlc29sdmUoKTtcclxuXHJcbiAgICAgICAgcmV0dXJuIGF3YWl0IChzdGF0ZS5pbmNsdWRlUHJvbWlzZSA9IHByZXZpb3VzLmNhdGNoKCgpID0+IHt9KS50aGVuKCgpID0+IFxyXG4gICAgICAgICAgICBfaW5jbHVkZS5jYWxsKHRoaXMsIHRhcmdldCwgb3B0aW9ucykpKTtcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbmRlcnMgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtSZW5kZXJDb250ZXh0fSBjdHggUmVuZGVyaW5nIGNvbnRleHQuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIEFkZGl0aW9uYWwgcmVuZGVyaW5nIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7RG9jdW1lbnRGcmFnbWVudHxFbGVtZW50fHN0cmluZ3xQcm9taXNlPERvY3VtZW50RnJhZ21lbnR8RWxlbWVudHxzdHJpbmc+fSBSZW5kZXJlZCBjb250ZW50LlxyXG4gICAgICovXHJcbiAgICBhc3luYyByZW5kZXIoY3R4LCBvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gVE9ETzogQ3JlbyBxdWUgbGEgaW1wbGVtZW50YWNpw7NuIHBvciBkZWZlY3RvIGRlYmVyw61hIGludGVudGFyIHJlbmRlcml6YXIgbGEgcGxhbnRpbGxhIHBvciBkZWZlY3RvLlxyXG4gICAgICAgIHJldHVybiAvKmh0bWwqL2A8ZGl2IGRhdGEtY2xpcD1cIiR7dGhpcy5jbGlwTmFtZX1cIj48L2Rpdj5gXHJcbiAgICAgICAgLy8gcmV0dXJuIF9yZW5kZXJUZW1wbGF0ZSh0aGlzKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGdlbmVyYXRlZCBjb250ZW50IGFuZCBhZGRzIHRoZSBuZWNlc3NhcnkgZXZlbnQgbGlzdGVuZXJzLiBDYWxsZWQgb24gZXZlcnkgaW5jbHVzaW9uLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5mcmVzaD1mYWxzZV0gV2hldGhlciB0aGUgcm9vdCBlbGVtZW50IHdhcyBuZXdseSBjcmVhdGVkLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR8UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgcmVhZHkob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIExvYWRzIGFkZGl0aW9uYWwgZGF0YS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7KnxQcm9taXNlPCo+fSBEYXRhIHBhc3NlZCB0byB1cGRhdGUoKS5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgbG9hZChvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogVXBkYXRlcyB0aGUgY2xpcCBjb250ZW50IGFmdGVyIGxvYWRpbmcgYWRkaXRpb25hbCBkYXRhLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Kn0gb3B0aW9ucy5kYXRhIExvYWRlZCBkYXRhLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR8UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgYXN5bmMgdXBkYXRlKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWF0ZXMgdGhlIHJlbG9hZCBvZiB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVsb2FkKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsZWFycyB0aGUgY2xpcCBjb250ZW50IHNvIGl0IGNhbiBiZSByZW5kZXJlZCBhZ2Fpbi5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKi9cclxuICAgIGNsZWFyKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFNob3dzIG9yIGhpZGVzIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3Nob3ddIFdoZXRoZXIgdG8gc2hvdyB0aGUgY2xpcC4gSWYgb21pdHRlZCwgdG9nZ2xlcyBpdHMgdmlzaWJpbGl0eS5cclxuICAgICAqL1xyXG4gICAgdG9nZ2xlKHNob3csIG9wdGlvbnMpIHtcclxuICAgICAgICB1aS50b2dnbGUodGhpcy5yb290LCBzaG93LCBvcHRpb25zKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2hlY2tzIHdoZXRoZXIgdGhlIGNsaXAgaXMgdmlzaWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gV2hldGhlciB0aGUgY2xpcCBpcyB2aXNpYmxlLlxyXG4gICAgICovXHJcbiAgICBpc1Zpc2libGUoKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIHRoZSBjbGlwIGZyb20gdGhlIERPTS5cclxuICAgICAqL1xyXG4gICAgcmVtb3ZlKCkge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRGVzdHJveXMgdGhlIGNsaXAgYW5kIHJlbGVhc2VzIGl0cyByZXNvdXJjZXMuXHJcbiAgICAgKi9cclxuICAgIGRlc3Ryb3koKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZWdpc3RlcnMgYW4gZXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oQ2xpcEV2ZW50KTogdm9pZH0gbGlzdGVuZXIgRXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBvbih0eXBlLCBsaXN0ZW5lcikge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICh0eXBlb2YgbGlzdGVuZXIgIT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCBsaXN0ZW5lcjogYSBmdW5jdGlvbiBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgICAgICBsZXQgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAoIWxpc3RlbmVycykge1xyXG4gICAgICAgICAgICBzdGF0ZS5saXN0ZW5lcnMuc2V0KHR5cGUsIGxpc3RlbmVycyA9IG5ldyBTZXQoKSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGxpc3RlbmVycy5hZGQobGlzdGVuZXIpXHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIGFuIGV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKENsaXBFdmVudCk6IHZvaWR9IGxpc3RlbmVyIEV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgb2ZmKHR5cGUsIGxpc3RlbmVyKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBsaXN0ZW5lciAhPT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IGxpc3RlbmVyOiBhIGZ1bmN0aW9uIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcbiAgICAgICAgY29uc3QgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgIGxpc3RlbmVycy5kZWxldGUobGlzdGVuZXIpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzLnNpemUgPT09IDApIHtcclxuICAgICAgICAgICAgICAgIHN0YXRlLmxpc3RlbmVycy5kZWxldGUodHlwZSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEZpcmVzIGFuIGV2ZW50IHN5bmNocm9ub3VzbHkuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd8Q2xpcEV2ZW50fHt0eXBlOiBzdHJpbmcsIGRldGFpbD86ICp9fSBldmVudCBFdmVudCB0byBmaXJlLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBEaXNwYXRjaCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufCdwb3N0J30gW29wdGlvbnMuc3ByZWFkPWZhbHNlXVxyXG4gICAgICogV2hldGhlciB0byBwcm9wYWdhdGUgdG8gZGVzY2VuZGFudHM6IHRydWUgZm9yIHByZW9yZGVyLCAncG9zdCcgZm9yIHBvc3RvcmRlci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIGZpcmUoZXZlbnQsIHsgc3ByZWFkID0gZmFsc2UgfSA9IHt9KSB7XHJcbiAgICAgICAgLy8gU2Ugbm9ybWFsaXphIGVsIGV2ZW50by5cclxuICAgICAgICBpZiAoIShldmVudCBpbnN0YW5jZW9mIENsaXBFdmVudCkpIHtcclxuICAgICAgICAgICAgaWYgKHR5cGVvZiBldmVudCA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50ID0gbmV3IENsaXBFdmVudChldmVudClcclxuICAgICAgICAgICAgfSBlbHNlIGlmICh0eXBlb2YgZXZlbnQgPT09ICdvYmplY3QnICYmIGV2ZW50ICE9PSBudWxsICYmIHR5cGVvZiBldmVudC50eXBlID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgZXZlbnQgPSBuZXcgQ2xpcEV2ZW50KGV2ZW50LnR5cGUsIGV2ZW50LmRldGFpbClcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoXHJcbiAgICAgICAgICAgICAgICAgICAgJ0ludmFsaWQgZXZlbnQ6IGV4cGVjdGVkIGEgdHlwZSBzdHJpbmcsIGEgQ2xpcEV2ZW50LCBvciBhbiBvYmplY3Qgd2l0aCBhIHN0cmluZyBcInR5cGVcIiBwcm9wZXJ0eS4nXHJcbiAgICAgICAgICAgICAgICApXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHZhbGlkYW4gbGFzIG9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICAgIGlmIChzcHJlYWQgIT09IGZhbHNlICYmIHNwcmVhZCAhPT0gdHJ1ZSAmJiBzcHJlYWQgIT09ICdwb3N0Jykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHNwcmVhZDogZXhwZWN0ZWQgZmFsc2UsIHRydWUsIG9yIFwicG9zdFwiLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBldmVudFN0YXRlID0gX2V2ZW50U3RhdGVzLmdldChldmVudClcclxuXHJcbiAgICAgICAgLy8gU2UgaW1waWRlIGVtaXRpciBsYSBtaXNtYSBpbnN0YW5jaWEgZGVsIGV2ZW50byBtaWVudHJhcyBzZSBlc3TDoSBwcm9jZXNhbmRvLlxyXG4gICAgICAgIGlmIChldmVudFN0YXRlLnRhcmdldCAhPT0gbnVsbCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgZXZlbnQgaXMgYWxyZWFkeSBiZWluZyBkaXNwYXRjaGVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBkaXNwYXRjaCA9IGNsaXAgPT4ge1xyXG4gICAgICAgICAgICAvLyBTZSBwcm9wYWdhIGVuIHBvc3RvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gJ3Bvc3QnKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGNsaXAuY2hpbGRDbGlwcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGRpc3BhdGNoKGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBTZSBlamVjdXRhbiBsb3MgbGlzdGVuZXJzIGRlIGVzdGUgY2xpcC5cclxuICAgICAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldChjbGlwKVxyXG4gICAgICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KGV2ZW50LnR5cGUpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBwcmV2aW91c1RhcmdldCA9IGV2ZW50U3RhdGUuY3VycmVudFRhcmdldFxyXG4gICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gY2xpcFxyXG5cclxuICAgICAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZm9yIChjb25zdCBsaXN0ZW5lciBvZiBbLi4ubGlzdGVuZXJzXSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbGlzdGVuZXIuY2FsbChjbGlwLCBldmVudClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zb2xlLmVycm9yKFxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGBFcnJvciBjYWxsaW5nIGV2ZW50IGxpc3RlbmVyIFwiJHtldmVudC50eXBlfVwiIGluIGNsaXAgXCIke2NsaXAuY2xpcE5hbWV9XCI6YCxcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBlcnJcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH0gZmluYWxseSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gcHJldmlvdXNUYXJnZXRcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgLy8gU2UgcHJvcGFnYSBlbiBwcmVvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gdHJ1ZSkge1xyXG4gICAgICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBjbGlwLmNoaWxkQ2xpcHMpIHtcclxuICAgICAgICAgICAgICAgICAgICBkaXNwYXRjaChjaGlsZClcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSB0aGlzXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIGRpc3BhdGNoKHRoaXMpXHJcbiAgICAgICAgfSBmaW5hbGx5IHtcclxuICAgICAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSBudWxsXHJcbiAgICAgICAgICAgIGV2ZW50U3RhdGUuY3VycmVudFRhcmdldCA9IG51bGxcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFBlcmZvcm1zIHRoZSBjbGlwIGluY2x1c2lvbi5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHRoaXMge0NsaXB9XHJcbiAqIEBzZWUgQ2xpcCNpbmNsdWRlXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgLy8gU2UgdmFsaWRhIGVsIGRlc3Rpbm8uXHJcbiAgICBpZiAoIXRhcmdldCB8fCAodGFyZ2V0Lm5vZGVUeXBlICE9PSBOb2RlLkVMRU1FTlRfTk9ERSAmJiB0YXJnZXQubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgdGFyZ2V0OiBtdXN0IGJlIGFuIEVsZW1lbnQgb3IgQ29tbWVudC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHZhbGlkYSBsYSBwb3NpY2nDs24gZXNwZWNpZmljYWRhIHkgc2UgcmV0aXJhIGxhIG9wY2nDs24gcGFyYSBldml0YXIgYXJyYXN0cmFybGEuXHJcbiAgICBjb25zdCBwb3NpdGlvbiA9IG9wdGlvbnMucG9zaXRpb24gPz8gQ2xpcC5Qb3NpdGlvbi5lbmRcclxuICAgIGlmICghT2JqZWN0LnZhbHVlcyhDbGlwLlBvc2l0aW9uKS5pbmNsdWRlcyhwb3NpdGlvbikpIHtcclxuICAgICAgICB0aHJvdyBuZXcgUmFuZ2VFcnJvcihgSW52YWxpZCBwb3NpdGlvbjogJHtTdHJpbmcocG9zaXRpb24pfS5gKVxyXG4gICAgfVxyXG4gICAgZGVsZXRlIG9wdGlvbnMucG9zaXRpb25cclxuXHJcbiAgICAvLyBMb3MgY29tZW50YXJpb3Mgbm8gcHVlZGVuIGNvbnRlbmVyIG5vZG9zLlxyXG4gICAgaWYgKHRhcmdldC5ub2RlVHlwZSA9PT0gTm9kZS5DT01NRU5UX05PREUgJiYgKHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLnN0YXJ0IHx8IHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLmVuZCkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHBvc2l0aW9uOiBzdGFydCBhbmQgZW5kIHJlcXVpcmUgYW4gRWxlbWVudCB0YXJnZXQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBjb21wcnVlYmEgbGFzIHBvc2ljaW9uZXMgcXVlIHJlcXVpZXJlbiBxdWUgZWwgZWxlbWVudG8gZGVzdGlubyBlc3TDqSBjb250ZW5pZG8gZW4gb3RybyBlbGVtZW50by5cclxuICAgIGlmIChbQ2xpcC5Qb3NpdGlvbi5iZWZvcmUsIENsaXAuUG9zaXRpb24uYWZ0ZXIsIENsaXAuUG9zaXRpb24ucmVwbGFjZV0uaW5jbHVkZXMocG9zaXRpb24pICYmICF0YXJnZXQucGFyZW50Tm9kZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgdGFyZ2V0OiBtdXN0IGhhdmUgYSBwYXJlbnQgbm9kZSBmb3IgcG9zaXRpb24gXCIke3Bvc2l0aW9ufVwiLmApXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVjdXBlcmEgZWwgZXN0YWRvIGRlbCBjbGlwLlxyXG4gICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgIC8vIFNlIGdlbmVyYSBsYSByYcOteiBzaSB0b2RhdsOtYSBubyBleGlzdGUuICAgIFxyXG4gICAgbGV0IHJvb3QgPSBzdGF0ZS5yb290LCBmcmVzaCA9IGZhbHNlXHJcbiAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICBjb25zdCBjdHggPSBuZXcgUmVuZGVyQ29udGV4dCh0aGlzKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGxldCByZXN1bHRcclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICByZXN1bHQgPSBhd2FpdCB0aGlzLnJlbmRlcihjdHgsIG9wdGlvbnMpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHJlbmRlciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSk7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0ID09IG51bGwpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgTWlzc2luZyByZW5kZXIgb3V0cHV0IGZvciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0Lm5vZGVUeXBlID09PSBOb2RlLkVMRU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICByb290ID0gcmVzdWx0O1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGlmICh0eXBlb2YgcmVzdWx0ID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgY3R4LnByaW50KHJlc3VsdClcclxuICAgICAgICAgICAgICAgIHJlc3VsdCA9IGF3YWl0IGN0eC5yZXNvbHZlKClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKHJlc3VsdC5ub2RlVHlwZSA9PT0gTm9kZS5ET0NVTUVOVF9GUkFHTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IG5vZGUgb2YgcmVzdWx0LmNoaWxkTm9kZXMpIHtcclxuICAgICAgICAgICAgICAgICAgICBpZiAobm9kZS5ub2RlVHlwZSA9PT0gTm9kZS5FTEVNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHJvb3QpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ011bHRpcGxlIHJvb3QgZWxlbWVudHMgYXJlIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICAgICAgcm9vdCA9IG5vZGVcclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgPT09IE5vZGUuVEVYVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChub2RlLmRhdGEudHJpbSgpLmxlbmd0aCA+IDApIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RleHQgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50IGlzIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuc3VwcG9ydGVkIG5vZGUgdHlwZSAoJHtub2RlLm5vZGVUeXBlfSkgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50LmApXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignTWlzc2luZyBjbGlwIHJvb3Q6IHJlbmRlcigpIG11c3QgcmV0dXJuIGFuIEVsZW1lbnQsICcgKyBcclxuICAgICAgICAgICAgICAgICdvciBhIERvY3VtZW50RnJhZ21lbnQvSFRNTCBzdHJpbmcgY29udGFpbmluZyBhIHNpbmdsZSByb290IGVsZW1lbnQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBxdWUgZWwgbWlzbW8gZWxlbWVudG8gbm8gZXN0w6kgYXNvY2lhZG8gYSBvdHJvIGNsaXAuXHJcbiAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQocm9vdClcclxuICAgICAgICBpZiAoY2xpcCAmJiBjbGlwICE9PSB0aGlzKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ0NsaXAgcm9vdCBhbHJlYWR5IGJlbG9uZ3MgdG8gYW5vdGhlciBjbGlwLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSBpZGVudGlmaWNhIGVsIGVsZW1lbnRvIHJhw616IGRlbCBjbGlwLlxyXG4gICAgICAgIHJvb3Quc2V0QXR0cmlidXRlKCdkYXRhLWNsaXAnLCB0aGlzLmNsaXBOYW1lKVxyXG5cclxuICAgICAgICAvLyBTZSBpbmRpY2EgcXVlIGxhIHJhw616IGVzIGRlIHJlY2llbnRlIGNyZWFjacOzbi5cclxuICAgICAgICBmcmVzaCA9IHRydWVcclxuICAgIH1cclxuXHJcbiAgICAvLyBFbCBkZXN0aW5vIHB1ZWRlIGhhYmVyIGNhbWJpYWRvIGR1cmFudGUgZWwgcmVuZGVyaXphZG8uXHJcbiAgICBpZiAoW0NsaXAuUG9zaXRpb24uYmVmb3JlLCBDbGlwLlBvc2l0aW9uLmFmdGVyLCBDbGlwLlBvc2l0aW9uLnJlcGxhY2VdLmluY2x1ZGVzKHBvc2l0aW9uKSAmJiAhdGFyZ2V0LnBhcmVudE5vZGUpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgdGFyZ2V0IGVsZW1lbnQgbXVzdCBoYXZlIGEgcGFyZW50IGZvciB0aGlzIGluY2x1c2lvbiBwb3NpdGlvbi4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlY2hhemFuIGRlc3Rpbm9zIGRlbnRybyBkZSBsYSBwcm9waWEgcmHDrXouXHJcbiAgICBpZiAocm9vdC5jb250YWlucyh0YXJnZXQpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGhlIHRhcmdldCBlbGVtZW50IGNhbm5vdCBiZSBjb250YWluZWQgd2l0aGluIHRoZSBjbGlwIHJvb3QuJylcclxuICAgIH1cclxuXHJcbiAgICBpZiAoZnJlc2gpIHtcclxuICAgICAgICAvLyBTZSB2aW5jdWxhIGVsIGVsZW1lbnRvIHJhw616IGNvbiBsYSBpbnN0YW5jaWEgZGVsIGNsaXAuIFxyXG4gICAgICAgIF9yb290cy5zZXQocm9vdCwgdGhpcylcclxuXHJcbiAgICAgICAgLy8gU2UgZ3VhcmRhIGVsIGVsZW1lbnRvIHJhw616IGVuIGVsIGVzdGFkbyBpbnRlcm5vIGRlIGxhIGluc3RhbmNpYS5cclxuICAgICAgICBzdGF0ZS5yb290ID0gcm9vdFxyXG5cclxuICAgICAgICAvLyBSZWZlcmVuY2lhIHBhcmEgZGVwdXJhY2nDs24uXHJcbiAgICAgICAgLy8gVE9ETzogRGFybGUgdW4gcGVuc2FkYSBhIGxhIG5vbWVuY2xhdHVyYSBkZSBsYSBwcm9waWVkYWQuXHJcbiAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHJvb3QsICdfX2NsaXAnLCB7XHJcbiAgICAgICAgICAgIHZhbHVlOiB0aGlzLFxyXG4gICAgICAgICAgICBjb25maWd1cmFibGU6IHRydWVcclxuICAgICAgICB9KVxyXG4gICAgfSBcclxuXHJcbiAgICAvLyBTZSBndWFyZGEgc2kgbGEgcmHDrXogZXN0YWJhIGNvbmVjdGFkYSBhbnRlcyBkZSBpbmNsdWlybGEgZW4gZWwgZGVzdGluby5cclxuICAgIGNvbnN0IHdhc0Nvbm5lY3RlZCA9IHJvb3QuaXNDb25uZWN0ZWRcclxuXHJcbiAgICAvLyBSZWNlcHRvcmVzIGRlIGV2ZW50b3MuXHJcbiAgICBjb25zdCBldmVudFRhcmdldHMgPSB7XHJcbiAgICAgICAgZGV0YWNoOiBbXSwgYXR0YWNoOiBbXSAgICAgICAgXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgaW5zZXJ0YSBsYSByYcOtei5cclxuICAgIHN3aXRjaCAocG9zaXRpb24pIHtcclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uYWZ0ZXI6XHJcbiAgICAgICAgICAgIHRhcmdldC5hZnRlcihyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uYmVmb3JlOlxyXG4gICAgICAgICAgICB0YXJnZXQuYmVmb3JlKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlOlxyXG4gICAgICAgICAgICBjb25zdCBjb25uZWN0ZWQgPSB0YXJnZXQuaXNDb25uZWN0ZWRcclxuXHJcbiAgICAgICAgICAgIGlmICh0YXJnZXQuY29udGFpbnMocm9vdCkpIHtcclxuICAgICAgICAgICAgICAgIHRhcmdldC5iZWZvcmUocm9vdClcclxuICAgICAgICAgICAgICAgIHRhcmdldC5yZW1vdmUoKVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LnJlcGxhY2VXaXRoKHJvb3QpXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChjb25uZWN0ZWQpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIFsuLi5lbGVtZW50LmNoaWxkcmVuXSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICBcclxuICAgICAgICAgICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG4gICAgICAgICAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGV2ZW50VGFyZ2V0cy5kZXRhY2gucHVzaChjbGlwKVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KHRhcmdldCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLnN0YXJ0OlxyXG4gICAgICAgICAgICB0YXJnZXQucHJlcGVuZChyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uZW5kOlxyXG4gICAgICAgICAgICB0YXJnZXQuYXBwZW5kKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZGV0ZXJtaW5hIHNpIGVtaXRpciBlbCBldmVudG8gXCJhdHRhY2hcIiBvIFwiZGV0YWNoXCIgc29icmUgZWwgY2xpcCBpbmNsdcOtZG8geSBsb3MgY2xpcHMgY29udGVuaWRvcy5cclxuICAgIGNvbnN0IGlzQ29ubmVjdGVkID0gcm9vdC5pc0Nvbm5lY3RlZFxyXG4gICAgaWYgKGlzQ29ubmVjdGVkICE9PSB3YXNDb25uZWN0ZWQpIHtcclxuICAgICAgICBjb25zdCBjb2xsZWN0ID0gZWxlbWVudCA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCAmJiBpc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmF0dGFjaC5wdXNoKGNsaXApO1xyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGVsZW1lbnQuY2hpbGRyZW4pIHtcclxuICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwICYmICFpc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmRldGFjaC5wdXNoKGNsaXApO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb2xsZWN0KHJvb3QpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZW1pdGVuIGxvcyBldmVudG9zIGNvcnJlc3BvbmRpZW50ZXMuXHJcbiAgICBmb3IgKGNvbnN0IGV2ZW50IG9mIE9iamVjdC5rZXlzKGV2ZW50VGFyZ2V0cykpIHtcclxuICAgICAgICBmb3IgKGNvbnN0IGNsaXAgb2YgZXZlbnRUYXJnZXRzW2V2ZW50XSkge1xyXG4gICAgICAgICAgICAvLyBUT0RPOiBFdmFsdWFyIHF1ZSBwYXNhIHNpIGxhIHByb3BhZ2FjacOzbiBkZWwgZXZlbnRvIGZhbGxhLlxyXG4gICAgICAgICAgICBjbGlwLmZpcmUoZXZlbnQpO1xyXG4gICAgICAgIH0gICAgXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgbGxhbWEgYWwgcmVhZHkgZW4gY2FkYSBpbmNsdXNpw7NuLlxyXG4gICAgdHJ5IHtcclxuICAgICAgICBhd2FpdCB0aGlzLnJlYWR5KHsgLi4ub3B0aW9ucywgZnJlc2gsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgIH0gY2F0Y2ggKGVycikge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byByZWFkeSBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2U6IGVyciB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGluaWNpYSBsYSBjYXJnYSBkZSBkYXRvcyBhZGljaW9uYWxlcy5cclxuICAgIGlmICghc3RhdGUubG9hZFN0YXJ0ZWQpIHtcclxuICAgICAgICBzdGF0ZS5sb2FkU3RhcnRlZCA9IHRydWU7XHJcblxyXG4gICAgICAgIHZvaWQgKGFzeW5jICgpID0+IHtcclxuICAgICAgICAgICAgbGV0IGRhdGFcclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGRhdGEgPSBhd2FpdCB0aGlzLmxvYWQoeyAuLi5vcHRpb25zLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICAgICAgICAgICAgICBzdGF0ZS5sb2FkVGltZSA9IERhdGUubm93KCkgICAgICAgICAgICBcclxuICAgICAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBsb2FkIGRhdGEgZm9yIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgYXdhaXQgdGhpcy51cGRhdGUoeyAuLi5vcHRpb25zLCBkYXRhLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICAgICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gdXBkYXRlIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSkoKS5jYXRjaChlcnIgPT4ge1xyXG4gICAgICAgICAgICBjb25zb2xlLmVycm9yKGVycik7XHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuICAgIFxyXG4gICAgLy8gU2UgZGV2dWVsdmUgbGEgcHJvcGlhIGluc3RhbmNpYS5cclxuICAgIHJldHVybiB0aGlzXHJcbn1cclxuXHJcblxyXG4vKiBDTElQIEVWRU5UXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogSW50ZXJuYWwgZXZlbnQgc3RhdGVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8Q2xpcEV2ZW50LCB7XHJcbiAqICAgICB0YXJnZXQ6IENsaXB8bnVsbCxcclxuICogICAgIGN1cnJlbnRUYXJnZXQ6IENsaXB8bnVsbFxyXG4gKiB9Pn1cclxuICovXHJcbmNvbnN0IF9ldmVudFN0YXRlcyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBFdmVudCBkaXNwYXRjaGVkIGJ5IGEgY2xpcC5cclxuICovXHJcbmNsYXNzIENsaXBFdmVudCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgY2xpcCBldmVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSBFdmVudCB0eXBlLlxyXG4gICAgICogQHBhcmFtIHsqfSBbZGV0YWlsXSBFdmVudCBkYXRhLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3Rvcih0eXBlLCBkZXRhaWwpIHtcclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgIT09ICdzdHJpbmcnIHx8IHR5cGUubGVuZ3RoID09PSAwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgdHlwZTogYSBub24tZW1wdHkgc3RyaW5nIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBfZXZlbnRTdGF0ZXMuc2V0KHRoaXMsIHtcclxuICAgICAgICAgICAgdGFyZ2V0OiBudWxsLFxyXG4gICAgICAgICAgICBjdXJyZW50VGFyZ2V0OiBudWxsXHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnRpZXModGhpcywge1xyXG4gICAgICAgICAgICB0eXBlOiB7XHJcbiAgICAgICAgICAgICAgICB2YWx1ZTogdHlwZSxcclxuICAgICAgICAgICAgICAgIGVudW1lcmFibGU6IHRydWVcclxuICAgICAgICAgICAgfSxcclxuICAgICAgICAgICAgZGV0YWlsOiB7XHJcbiAgICAgICAgICAgICAgICB2YWx1ZTogZGV0YWlsLFxyXG4gICAgICAgICAgICAgICAgZW51bWVyYWJsZTogdHJ1ZVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgdGhhdCBpbml0aWF0ZWQgdGhlIGN1cnJlbnQgZGlzcGF0Y2guXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgdGFyZ2V0KCkge1xyXG4gICAgICAgIHJldHVybiBfZXZlbnRTdGF0ZXMuZ2V0KHRoaXMpLnRhcmdldFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB3aG9zZSBsaXN0ZW5lcnMgYXJlIGN1cnJlbnRseSBiZWluZyBjYWxsZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY3VycmVudFRhcmdldCgpIHtcclxuICAgICAgICByZXR1cm4gX2V2ZW50U3RhdGVzLmdldCh0aGlzKS5jdXJyZW50VGFyZ2V0XHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBDbGlwIEVycm9yLlxyXG4gKi9cclxuY2xhc3MgQ2xpcEVycm9yIGV4dGVuZHMgRXJyb3Ige1xyXG5cclxuICAgIC8vIEPDs2RpZ29zIGRlIGVycm9yOlxyXG4gICAgc3RhdGljIGFscmVhZHlEZWZpbmVkICAgPSAnYWxyZWFkeV9kZWZpbmVkJ1xyXG4gICAgc3RhdGljIHJvb3RSZXF1aXJlZCAgICAgPSAncm9vdF9yZXF1aXJlZCdcclxuICAgIHN0YXRpYyBsb2FkRmFpbGVkICAgICAgID0gJ2xvYWRfZmFpbGVkJ1xyXG4gICAgc3RhdGljIG5vdERlZmluZWQgICAgICAgPSAnbm90X2RlZmluZWQnXHJcbiAgICBzdGF0aWMgbm90Rm91bmQgICAgICAgICA9ICdub3RfZm91bmQnXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb25zdHJ1Y3Rvci5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBtZXNzYWdlIERlc2NyaXBjacOzbiBkZWwgZXJyb3IuXHJcbiAgICAgKiBAcGFyYW0ge3sgY29kZT86IHN0cmluZywgY2F1c2U/OiBFcnJvciB8IEVycm9yW10gfX0gW29wdGlvbnNdIE9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihtZXNzYWdlLCB7IGNvZGUgPSBudWxsLCBjYXVzZSB9ID0ge30pIHtcclxuICAgICAgICBzdXBlcihTdHJpbmcobWVzc2FnZSksIGNhdXNlICE9PSB1bmRlZmluZWQgPyB7IGNhdXNlIH0gOiB1bmRlZmluZWQpXHJcblxyXG4gICAgICAgIHRoaXMubmFtZSA9ICdDbGlwRXJyb3InXHJcbiAgICAgICAgdGhpcy5jb2RlID0gY29kZVxyXG5cclxuICAgICAgICBpZiAoRXJyb3IuY2FwdHVyZVN0YWNrVHJhY2UpIHtcclxuICAgICAgICAgICAgRXJyb3IuY2FwdHVyZVN0YWNrVHJhY2UodGhpcywgQ2xpcEVycm9yKVxyXG4gICAgICAgIH1cclxuICAgIH1cclxufVxyXG5cclxuXHJcbi8qIFJFTkRFUiBDT05URVhUXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogQnVpbGRzIEhUTUwgb3V0cHV0IGFuZCByZXNvbHZlcyBuZXN0ZWQgY2xpcCBhbmQgdGVtcGxhdGUgaW5jbHVzaW9ucy5cclxuICpcclxuICogRWFjaCBjb250ZXh0IGJlbG9uZ3MgdG8gYSBjbGlwIGFuZCByZXByZXNlbnRzIGEgc2luZ2xlIHJlbmRlcmluZyBvcGVyYXRpb24uIEluY2x1c2lvbiBtYXJrZXJzIG11c3QgYXBwZWFyIGV4YWN0bHkgXHJcbiAqIG9uY2UgaW4gdGhlIGdlbmVyYXRlZCBIVE1MLlxyXG4gKi9cclxuY2xhc3MgUmVuZGVyQ29udGV4dCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBIVE1MIG91dHB1dCBjaHVua3MuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge3N0cmluZ1tdfVxyXG4gICAgICovXHJcbiAgICAjb3V0ID0gW11cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgYXNzb2NpYXRlZCB3aXRoIHRoaXMgcmVuZGVyaW5nIG9wZXJhdGlvbi5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcH1cclxuICAgICAqL1xyXG4gICAgI2NsaXAgPSBudWxsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBQZW5kaW5nIGluY2x1c2lvbnMsIGluIHJlZ2lzdHJhdGlvbiBvcmRlci5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7QXJyYXk8e25hbWU6IHN0cmluZywgb3B0aW9uczogT2JqZWN0fT59XHJcbiAgICAgKi9cclxuICAgICNpbmNsdWRlcyA9IFtdXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBXaGV0aGVyIHJlc29sdXRpb24gaGFzIHN0YXJ0ZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKi9cclxuICAgICNyZXNvbHZlU3RhcnRlZCA9IGZhbHNlXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgcmVuZGVyaW5nIGNvbnRleHQgYXNzb2NpYXRlZCB3aXRoIGEgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0NsaXB9IGNsaXAgQXNzb2NpYXRlZCBjbGlwLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihjbGlwKSB7XHJcbiAgICAgICAgdGhpcy4jY2xpcCA9IGNsaXBcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlZ2lzdGVycyBhbiBpbmNsdXNpb24gYW5kIHJldHVybnMgaXRzIEhUTUwgY29tbWVudCBtYXJrZXIuXHJcbiAgICAgKlxyXG4gICAgICogTmFtZXMgYmVnaW5uaW5nIHdpdGggdGhlIGNsaXAgcHJlZml4IGlkZW50aWZ5IGNsaXBzLiBPdGhlciBuYW1lcyBpZGVudGlmeSB0ZW1wbGF0ZXMuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIHJldHVybmVkIG1hcmtlciBtdXN0IGJlIGluY29ycG9yYXRlZCBpbnRvIHRoZSBIVE1MIG91dHB1dC4gSW5jbHVzaW9uIG9wdGlvbnMgYXJlIHNoYWxsb3ctY29waWVkIHdoZW4gcmVnaXN0ZXJlZC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBDbGlwIG9yIHRlbXBsYXRlIG5hbWUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIEluY2x1c2lvbiBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gSFRNTCBjb21tZW50IG1hcmtlci5cclxuICAgICAqL1xyXG4gICAgaW5jbHVkZShuYW1lLCBvcHRpb25zKSB7XHJcbiAgICAgICAgdGhpcy4jYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKVxyXG5cclxuICAgICAgICBjb25zdCBpbmRleCA9IHRoaXMuI2luY2x1ZGVzLmxlbmd0aFxyXG4gICAgICAgIHRoaXMuI2luY2x1ZGVzLnB1c2goeyBuYW1lLCBvcHRpb25zIH0pXHJcblxyXG4gICAgICAgIHJldHVybiBgPCEtLVtjbGlwLXNsb3Q6JHtpbmRleH1dLS0+YFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQXBwZW5kcyBhIHZhbHVlIHRvIHRoZSBIVE1MIG91dHB1dC5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgdmFsdWUgaXMgY29udmVydGVkIHRvIGEgc3RyaW5nIGJlZm9yZSBvcHRpb25hbGx5IGJlaW5nIGVzY2FwZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHsqfSB2YWx1ZSBWYWx1ZSB0byBhcHBlbmQuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtlc2M9ZmFsc2VdIFdoZXRoZXIgdG8gZXNjYXBlIEhUTUwgc3BlY2lhbCBjaGFyYWN0ZXJzLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR9XHJcbiAgICAgKi9cclxuICAgIHByaW50KHZhbHVlLCBlc2MgPSBmYWxzZSkge1xyXG4gICAgICAgIHRoaXMuI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKClcclxuXHJcbiAgICAgICAgdmFsdWUgPSBTdHJpbmcodmFsdWUpXHJcbiAgICAgICAgdGhpcy4jb3V0LnB1c2goZXNjID8gdGhpcy5lc2NhcGUodmFsdWUpIDogdmFsdWUpXHJcbiAgICB9XHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogUGFyc2VzIHRoZSBhY2N1bXVsYXRlZCBIVE1MIGFuZCByZXNvbHZlcyBhbGwgcmVnaXN0ZXJlZCBpbmNsdXNpb25zLlxyXG4gICAgICpcclxuICAgICAqIEluY2x1c2lvbiBtYXJrZXJzIGFyZSBsb2NhdGVkIGJlZm9yZSByZXNvbHZpbmcgYW55IGluY2x1c2lvbi5cclxuICAgICAqIEluY2x1c2lvbnMgYXJlIHRoZW4gcmVzb2x2ZWQgc2VxdWVudGlhbGx5IGluIHJlZ2lzdHJhdGlvbiBvcmRlci5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgcmVzdWx0aW5nIG5vZGVzIGJlbG9uZyB0byBhIGRldGFjaGVkIERvY3VtZW50RnJhZ21lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8RG9jdW1lbnRGcmFnbWVudD59IFJlbmRlcmVkIEhUTUwgZnJhZ21lbnQuXHJcbiAgICAgKiBAdGhyb3dzIHtFcnJvcn0gSWYgYW4gaW5jbHVzaW9uIG1hcmtlciBpcyBpbnZhbGlkLCBkdXBsaWNhdGVkIG9yIG1pc3NpbmcuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlc29sdmUoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuI3Jlc29sdmVTdGFydGVkKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1JlbmRlciBjb250ZXh0IHJlc29sdXRpb24gaGFzIGFscmVhZHkgc3RhcnRlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdGhpcy4jcmVzb2x2ZVN0YXJ0ZWQgPSB0cnVlXHJcblxyXG4gICAgICAgIGNvbnN0IHRlbXBsYXRlID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgndGVtcGxhdGUnKVxyXG4gICAgICAgIHRlbXBsYXRlLmlubmVySFRNTCA9IHRoaXMuI291dC5qb2luKCcnKVxyXG5cclxuICAgICAgICBjb25zdCBzbG90cyA9IG5ldyBNYXAoKVxyXG5cclxuICAgICAgICBjb25zdCB3YWxrZXIgPSBkb2N1bWVudC5jcmVhdGVUcmVlV2Fsa2VyKHRlbXBsYXRlLmNvbnRlbnQsIE5vZGVGaWx0ZXIuU0hPV19DT01NRU5UKVxyXG5cclxuICAgICAgICB3aGlsZSAod2Fsa2VyLm5leHROb2RlKCkpIHtcclxuICAgICAgICAgICAgY29uc3Qgbm9kZSA9IHdhbGtlci5jdXJyZW50Tm9kZVxyXG4gICAgICAgICAgICBjb25zdCBtYXRjaCA9IC9eXFxbY2xpcC1zbG90OigwfFsxLTldXFxkKilcXF0kLy5leGVjKG5vZGUuZGF0YSlcclxuXHJcbiAgICAgICAgICAgIGlmICghbWF0Y2gpIHtcclxuICAgICAgICAgICAgICAgIGNvbnRpbnVlXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGNvbnN0IGluZGV4ID0gTnVtYmVyKG1hdGNoWzFdKVxyXG5cclxuICAgICAgICAgICAgaWYgKGluZGV4ID49IHRoaXMuI2luY2x1ZGVzLmxlbmd0aCB8fCBzbG90cy5oYXMoaW5kZXgpKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGluY2x1ZGUgc2xvdDogJHtub2RlLmRhdGF9YClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgc2xvdHMuc2V0KGluZGV4LCBub2RlKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHNsb3RzLnNpemUgIT09IHRoaXMuI2luY2x1ZGVzLmxlbmd0aCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbmNsdWRlcyBtaXNtYXRjaDogJHtzbG90cy5zaXplfSB2cyAke3RoaXMuI2luY2x1ZGVzLmxlbmd0aH1gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLiNpbmNsdWRlcy5sZW5ndGg7IGkrKykge1xyXG4gICAgICAgICAgICBjb25zdCB7IG5hbWUsIG9wdGlvbnMgfSA9IHRoaXMuI2luY2x1ZGVzW2ldXHJcblxyXG4gICAgICAgICAgICBpZiAobmFtZS5zdGFydHNXaXRoKF9jbGlwUHJlZml4KSkge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgY2xpcCA9IGF3YWl0IGNsaXBzLmNyZWF0ZShuYW1lLnN1YnN0cmluZyhfY2xpcFByZWZpeC5sZW5ndGgpLCBvcHRpb25zKVxyXG5cclxuICAgICAgICAgICAgICAgIGF3YWl0IGNsaXAuaW5jbHVkZShzbG90cy5nZXQoaSksIHsgLi4ub3B0aW9ucywgcG9zaXRpb246IENsaXAuUG9zaXRpb24ucmVwbGFjZSB9KVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgZnJhZ21lbnQgPSBhd2FpdCBjbGlwcy5yZW5kZXIodGhpcy4jY2xpcCwgbmFtZSwgb3B0aW9ucylcclxuXHJcbiAgICAgICAgICAgICAgICBzbG90cy5nZXQoaSkucmVwbGFjZVdpdGgoZnJhZ21lbnQpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0ZW1wbGF0ZS5jb250ZW50XHJcbiAgICB9XHJcblxyXG4gICAgI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNyZXNvbHZlU3RhcnRlZCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdDYW5ub3QgbW9kaWZ5IGEgcmVuZGVyIGNvbnRleHQgYWZ0ZXIgcmVzb2x1dGlvbiBoYXMgc3RhcnRlZC4nKVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbmNhdGVuYXRlcyB0aGUgcmVzdWx0cyBvZiBhIHN5bmNocm9ub3VzIGNhbGxiYWNrIG92ZXIgYW4gaXRlcmFibGUuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIGNhbGxiYWNrIHJlY2VpdmVzIGVhY2ggaXRlbSBhbmQgaXRzIHplcm8tYmFzZWQgaXRlcmF0aW9uIGluZGV4LFxyXG4gICAgICogd2l0aCB0aGUgYXNzb2NpYXRlZCBjbGlwIGFzIGl0cyB0aGlzIHZhbHVlLlxyXG4gICAgICogTnVsbCBhbmQgdW5kZWZpbmVkIHJlc3VsdHMgYXJlIG9taXR0ZWQuIFJlc3VsdHMgYXJlIG5vdCBIVE1MLWVzY2FwZWQuXHJcbiAgICAgKiBOdWxsIG9yIHVuZGVmaW5lZCBpdGVtcyBhcmUgdHJlYXRlZCBhcyBhbiBlbXB0eSBpdGVyYWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0l0ZXJhYmxlPCo+fG51bGx8dW5kZWZpbmVkfSBpdGVtcyBJdGVtcyB0byBpdGVyYXRlIG92ZXIuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKCosIG51bWJlcik6ICp9IGNhbGxiYWNrIFN5bmNocm9ub3VzIHJlbmRlcmluZyBjYWxsYmFjay5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENvbmNhdGVuYXRlZCBjYWxsYmFjayByZXN1bHRzLlxyXG4gICAgICovXHJcbiAgICBlYWNoKGl0ZW1zLCBjYWxsYmFjaykge1xyXG4gICAgICAgIGNvbnN0IG91dCA9IFtdXHJcbiAgICAgICAgXHJcbiAgICAgICAgbGV0IGluZGV4ID0gMFxyXG4gICAgICAgIGZvciAoY29uc3QgaXRlbSBvZiBpdGVtcyA/PyBbXSkge1xyXG4gICAgICAgICAgICBjb25zdCB2YWx1ZSA9IGNhbGxiYWNrLmNhbGwodGhpcy4jY2xpcCwgaXRlbSwgaW5kZXgrKylcclxuXHJcbiAgICAgICAgICAgIGlmICh2YWx1ZSAhPSBudWxsKSB7XHJcbiAgICAgICAgICAgICAgICBvdXQucHVzaCh2YWx1ZSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIG91dC5qb2luKCcnKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29udmVydHMgYSB2YWx1ZSB0byBhIHN0cmluZyBhbmQgZXNjYXBlcyBIVE1MIHNwZWNpYWwgY2hhcmFjdGVycy5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0geyp9IHZhbHVlIFZhbHVlIHRvIGVzY2FwZS5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IEVzY2FwZWQgc3RyaW5nLlxyXG4gICAgICovXHJcbiAgICBlc2NhcGUodmFsdWUpIHtcclxuICAgICAgICByZXR1cm4gZXNjYXBlLmh0bWwodmFsdWUpXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyogQ0xJUFMgT0JKRUNUXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG5cclxuLyoqXHJcbiAqIEZvcm1hdG8gZGVsIG5vbWJyZSBkZSBsb3MgY2xpcHMgKHBhdGgtbGlrZSksIHVubyBvIHZhcmlvcyBzZWdtZW50b3Mgc2VwYXJhZG9zIFxyXG4gKiBwb3IgXCIvXCIsIGNhZGEgc2VnbWVudG86IFtBLVphLXowLTlfLV0rXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7UmVnRXhwfVxyXG4gKiBAY29uc3RhbnRcclxuICovIFxyXG5jb25zdCBfY2xpcE5hbWVSZWdleHAgPSAvXltBLVphLXowLTlfLV0rKD86XFwvW0EtWmEtejAtOV8tXSspKiQvO1xyXG5cclxuLyoqXHJcbiAqIExvbmdpdHVkIG3DoXhpbWEgcGVybWl0aWRhIHBhcmEgbG9zIG5vbWJyZXMgZGUgY2xpcC5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtudW1iZXJ9XHJcbiAqIEBjb25zdGFudFxyXG4gKi9cclxuY29uc3QgX2NsaXBOYW1lTWF4TGVuZ3RoID0gMjU2O1xyXG5cclxuLyoqXHJcbiAqIEFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24uXHJcbiAqIEB0eXBlIHtPYmplY3R9XHJcbiAqIEBwcml2YXRlXHJcbiAqIEBjb25zdGFudFxyXG4gKi9cclxuY29uc3QgX3NldHRpbmdzID0ge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGFjdGl2YXIgZWwgbW9kbyBkZSBkZXB1cmFjacOzbi5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgZGVidWc6IGZhbHNlLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUnV0YSBiYXNlIGRvbmRlIHNlIHViaWNhIGxhIGRlZmluaWNpw7NuIGRlIGxvcyBjbGlwcy5cclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XHJcbiAgICAgKiBAZGVmYXVsdCAnL2NsaXBzJ1xyXG4gICAgICovXHJcbiAgICBiYXNlUGF0aDogJy9jbGlwcycsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgbG9zIGVzdGlsb3MgZXN0w6FuIHByZS1lbXBhcXVldGFkb3MuXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIHN0eWxlc0J1bmRsZWQ6IGZhbHNlLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGxhcyBwbGFudGlsbGFzIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZGFzLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICB0ZW1wbGF0ZXNCdW5kbGVkOiBmYWxzZVxyXG59XHJcblxyXG4vKipcclxuICogVGlwb3MgZGUgY2xpcHMgcmVnaXN0cmFkb3MgcG9yIG5vbWJyZS5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtNYXA8c3RyaW5nLCB0eXBlb2YgQ2xpcD59XHJcbiAqL1xyXG5jb25zdCBfY2xpcFR5cGVzID0gbmV3IE1hcCgpXHJcblxyXG4vKipcclxuICogSW1wb3J0YWNpb25lcyBkZSBjbGlwcyBwZW5kaWVudGVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge01hcDxzdHJpbmcsIHR5cGVvZiBQcm9taXNlPn1cclxuICovXHJcbmNvbnN0IF9wZW5kaW5nSW1wb3J0cyA9IG5ldyBNYXAoKVxyXG5cclxuLyoqXHJcbiAqIERlZmluaWNpb25lcyBkZSBjbGlwcyBwZW5kaWVudGVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge01hcDxzdHJpbmcsIHR5cGVvZiBQcm9taXNlPn1cclxuICovXHJcbmNvbnN0IF9wZW5kaW5nRGVmaW5pdGlvbnMgPSBuZXcgTWFwKClcclxuXHJcblxyXG4vKipcclxuICogVE9ETzogRmFsdGEgZG9jdW1lbnRhY2nDs24uXHJcbiAqIFxyXG4gKiBAbmFtZXNwYWNlXHJcbiAqL1xyXG5jb25zdCBjbGlwcyA9IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEFjdHVhbGl6YSBsb3MgYWp1c3RlcyBkZSBjb25maWd1cmFjacOzbiBlc3BlY2lmaWNhZG9zLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHNldHRpbmdzIEFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24uXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy5kZWJ1Z10gSW5kaWNhIHNpIGFjdGl2YXIgZWwgbW9kbyBkZWJ1Zy5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSAgW3NldHRpbmdzLmJhc2VQYXRoXSBSdXRhIGJhc2UgZG9uZGUgc2UgbG9jYWxpemEgbGEgZGVmaW5pY2nDs24gZGUgbG9zIGNsaXBzLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2V0dGluZ3Muc3R5bGVzQnVuZGxlZF0gSW5kaWNhIHNpIGxvcyBlc3RpbG9zIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZG9zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2V0dGluZ3MudGVtcGxhdGVzQnVuZGxlZF0gSW5kaWNhIHNpIGxhcyBwbGFudGlsbGFzIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZGFzLlxyXG4gICAgICovXHJcbiAgICBzZXR1cChzZXR0aW5ncykge1xyXG4gICAgICAgIE9iamVjdC5hc3NpZ24oX3NldHRpbmdzLCBzZXR0aW5ncyk7XHJcbiAgICB9LFxyXG4gICAgXHJcbiAgICAvKipcclxuICAgICAqIERlZmluZXMgYSBuZXcgY2xpcCB0eXBlLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIFVuaXF1ZSBjbGlwIG5hbWUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcHJvdG8gQ2xpcCBwcm90b3R5cGUuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFJlc29sdmVzIHRvIHRoZSBuZXcgY2xpcCBjb25zdHJ1Y3Rvci5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgZGVmaW5lKG5hbWUsIHByb3RvKSB7XHJcbiAgICAgICAgLy8gU2UgdmFsaWRhIHkgbm9ybWFsaXphIGVsIG5vbWJyZS5cclxuICAgICAgICBpZiAodHlwZW9mIG5hbWUgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBzdHJpbmcgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIG5hbWUgPSBuYW1lLnRyaW0oKVxyXG5cclxuICAgICAgICBpZiAoIW5hbWUpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IGVtcHR5IHN0cmluZy4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKG5hbWUubGVuZ3RoID4gX2NsaXBOYW1lTWF4TGVuZ3RoKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBSYW5nZUVycm9yKGBJbnZhbGlkIGNsaXAgbmFtZTogdG9vIGxvbmcgKCR7bmFtZS5sZW5ndGh9ID4gJHtfY2xpcE5hbWVNYXhMZW5ndGh9KS5gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFfY2xpcE5hbWVSZWdleHAudGVzdChuYW1lKSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogZXhwZWN0ZWQgcGF0aC1saWtlIHN0cmluZyB3aXRob3V0IGxlYWRpbmcgb3IgdHJhaWxpbmcgc2xhc2guJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGxldCBwZW5kaW5nXHJcbiAgICAgICAgXHJcbiAgICAgICAgd2hpbGUgKChwZW5kaW5nID0gX3BlbmRpbmdEZWZpbml0aW9ucy5nZXQobmFtZSkpKSB7XHJcbiAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICBhd2FpdCBwZW5kaW5nXHJcbiAgICAgICAgICAgIH0gY2F0Y2gge31cclxuICAgICAgICB9XHJcbiAgICAgICAgXHJcbiAgICAgICAgcGVuZGluZyA9IFByb21pc2UucmVzb2x2ZSgpXHJcbiAgICAgICAgICAgIC50aGVuKCgpID0+IF9kZWZpbmVDbGlwKG5hbWUsIHByb3RvKSlcclxuICAgICAgICAgICAgLmZpbmFsbHkoKCkgPT4gX3BlbmRpbmdEZWZpbml0aW9ucy5kZWxldGUobmFtZSkpXHJcblxyXG4gICAgICAgIF9wZW5kaW5nRGVmaW5pdGlvbnMuc2V0KG5hbWUsIHBlbmRpbmcpXHJcblxyXG4gICAgICAgIHJldHVybiBwZW5kaW5nXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ3JlYSB1bmEgbnVldmEgaW5zdGFuY2lhIGRlbCB0aXBvIGRlIGNsaXAgZXNwZWNpZmljYWRvIHBvciBub21icmUuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIHRpcG8gZGUgY2xpcCBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge0NsaXBPcHRpb25zfSBbb3B0aW9uc10gT3BjaW9uZXMgZGUgY3JlYWNpw7NuIGRlbCBjbGlwLlxyXG4gICAgICogQHJldHVybiB7Q2xpcH0gSW5zdGFuY2lhIGRlbCBjbGlwIGNyZWFkYS5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgY3JlYXRlKG5hbWUsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIGlmICh0eXBlb2YgbmFtZSAhPT0gXCJzdHJpbmdcIiB8fCAhKG5hbWUgPSBuYW1lLnRyaW0oKSkpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IG5vbi1lbXB0eSBzdHJpbmcgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcbiAgICAgICAgbGV0IGNsaXAgPSBhd2FpdCBfbG9va3VwQ2xpcChuYW1lKVxyXG4gICAgICAgIGlmICghY2xpcCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBDbGlwIFwiJHtuYW1lfVwiIGlzIG5vdCBkZWZpbmVkLmAsIHsgY29kZTogQ2xpcEVycm9yLm5vdERlZmluZWQgfSlcclxuICAgICAgICB9XHJcbiAgICAgICAgcmV0dXJuIG5ldyBjbGlwKG9wdGlvbnMpXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5jbHV5ZSB1biBjbGlwIG8gdW5hIHBsYW50aWxsYSBlbiBlbCBlbGVtZW50byBvIHNlbGVjdG9yIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgY2xpcCBvIHBsYW50aWxsYSBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge0VsZW1lbnR9IHRhcmdldCBFbGVtZW50byBlc3BlY2lmaWNhZG8uIFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBPcGNpb25lcyBhZGljaW9uYWxlcy5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPENsaXA+fSBJbnN0YW5jaWEgZGVsIGNsaXAuXHJcbiAgICAgKiBAc2VlIENsaXAjY3JlYXRlXHJcbiAgICAgKiBAc2VlIENsaXAjaW5jbHVkZVxyXG4gICAgICovXHJcbiAgICBhc3luYyBpbmNsdWRlKG5hbWUsIHRhcmdldCwgb3B0aW9ucykge1xyXG4gICAgICAgIHJldHVybiAoYXdhaXQgdGhpcy5jcmVhdGUobmFtZSwgb3B0aW9ucykpLmluY2x1ZGUodGFyZ2V0LCBvcHRpb25zKTsgXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG4vKipcclxuICogTG9va3MgdXAgYSBjbGlwIGJ5IG5hbWUsIGltcG9ydGluZyBpdHMgZGVmaW5pdGlvbiBpZiBpdCBpcyBub3QgcmVnaXN0ZXJlZC5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVGhlIGNsaXAgbmFtZS5cclxuICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBBIHByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgY2xpcCBjb25zdHJ1Y3Rvci5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9sb29rdXBDbGlwKG5hbWUpIHtcclxuICAgIGNvbnN0IHR5cGUgPSBfY2xpcFR5cGVzLmdldChuYW1lKVxyXG4gICAgaWYgKHR5cGUpIHtcclxuICAgICAgICByZXR1cm4gdHlwZVxyXG4gICAgfVxyXG5cclxuICAgIGxldCBwZW5kaW5nIFxyXG4gICAgXHJcbiAgICBwZW5kaW5nID0gX3BlbmRpbmdEZWZpbml0aW9ucy5nZXQobmFtZSlcclxuICAgIGlmIChwZW5kaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH1cclxuXHJcbiAgICBwZW5kaW5nID0gX3BlbmRpbmdJbXBvcnRzLmdldChuYW1lKVxyXG4gICAgaWYgKHBlbmRpbmcpIHtcclxuICAgICAgICByZXR1cm4gcGVuZGluZ1xyXG4gICAgfVxyXG5cclxuICAgIHBlbmRpbmcgPSBQcm9taXNlLnJlc29sdmUoKVxyXG4gICAgICAgIC50aGVuKCgpID0+IF9pbXBvcnRDbGlwKG5hbWUpKVxyXG4gICAgICAgIC5maW5hbGx5KCgpID0+IF9wZW5kaW5nSW1wb3J0cy5kZWxldGUobmFtZSkpXHJcblxyXG4gICAgX3BlbmRpbmdJbXBvcnRzLnNldChuYW1lLCBwZW5kaW5nKVxyXG5cclxuICAgIHJldHVybiBwZW5kaW5nXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBDYXJnYSBlbCBtYW5lamFkb3IgZGUgdW4gY2xpcCBlc3BlY2lmaWNhZG8gcG9yIG5vbWJyZS5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgY2xpcC5cclxuICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBUaXBvIGRlbCBjbGlwIGNhcmdhZG8uXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW1wb3J0Q2xpcChuYW1lKSB7XHJcbiAgICAvLyBUT0RPOiBJbnRyb2R1Y2lyIGFxdcOtIHBvc2libGVzIG1hcGVvcyBwYXJhIGJ1bmRsZXMuXHJcbiAgICAvKlxyXG4gICAgICAgIF9zZXR0aW5ncy5idW5kbGVzPy5mb3JFYWNoKGJ1bmRsZSA9PiB7XHJcbiAgICAgICAgICAgIGlmIChidW5kbGUucGF0dGVybi50ZXN0KG5hbWUpKSB7XHJcbiAgICAgICAgICAgICAgICBsb2FkQnVuZGxlKGJ1bmRsZS5wYXRoKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0pO1xyXG4gICAgKi9cclxuXHJcbiAgICBjb25zdCBlcnJvcnMgPSBbXVxyXG5cclxuICAgIGZvciAoY29uc3QgcGF0aCBvZiBbXHJcbiAgICAgICAgICAgIGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS5qc2AsXHJcbiAgICAgICAgICAgIGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS9pbmRleC5qc2BdKSB7XHJcbiAgICAgICAgICAgICAgICBcclxuICAgICAgICBsZXQgcHJvdG9cclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgKHsgZGVmYXVsdDogcHJvdG8gfSA9IGF3YWl0IGltcG9ydChwYXRoKSlcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICBlcnJvcnMucHVzaChuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gaW1wb3J0IGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIi5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlXHJcbiAgICAgICAgICAgIH0pKVxyXG4gICAgICAgICAgICBjb250aW51ZVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2kgbGEgZGVmaW5pY2nDs24gY2FyZ2FkYSBubyBlcyB2w6FsaWRhLCBubyBzZSBpbnRlbnRhIGxhIHNpZ3VpZW50ZSBydXRhLlxyXG4gICAgICAgIGlmIChwcm90byA9PT0gbnVsbCB8fCB0eXBlb2YgcHJvdG8gIT09ICdvYmplY3QnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgY2xpcCBcIiR7bmFtZX1cIiBpbiBcIiR7cGF0aH1cIjogZGVmYXVsdCBleHBvcnQgbXVzdCBiZSBhbiBvYmplY3QuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWRcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHJlZ2lzdHJhIHkgZGV2dWVsdmUgZWwgdGlwbyBjYXJnYWRvLlxyXG4gICAgICAgIHJldHVybiBjbGlwcy5kZWZpbmUobmFtZSwgcHJvdG8pXHJcbiAgICB9XHJcblxyXG4gICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQWxsIGltcG9ydCBhdHRlbXB0cyBmb3IgY2xpcCBcIiR7bmFtZX1cIiBmYWlsZWQuYCwge1xyXG4gICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgIGNhdXNlOiBlcnJvcnNcclxuICAgIH0pXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBEZWZpbmVzIGEgbmV3IGNsaXAgdHlwZS5cclxuICpcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVW5pcXVlIGNsaXAgbmFtZS5cclxuICogQHBhcmFtIHtPYmplY3R9IHByb3RvIENsaXAgcHJvdG90eXBlLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFJlc29sdmVzIHRvIHRoZSBuZXcgY2xpcCBjb25zdHJ1Y3Rvci5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9kZWZpbmVDbGlwKG5hbWUsIHByb3RvKSB7XHJcblxyXG4gICAgLy8gU2UgY29tcHJ1ZWJhIHF1ZSBlbCB0aXBvIG5vIGVzdMOpIHlhIGRlZmluaWRvLlxyXG4gICAgaWYgKF9jbGlwVHlwZXMuaGFzKG5hbWUpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQ2xpcCBcIiR7bmFtZX1cIiBpcyBhbHJlYWR5IGRlZmluZWQuYCwge1xyXG4gICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IuYWxyZWFkeURlZmluZWRcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHZhbGlkYSBlbCBvYmpldG8gcHJvdG90aXBvLlxyXG4gICAgaWYgKHByb3RvID09PSBudWxsIHx8IHR5cGVvZiBwcm90byAhPT0gJ29iamVjdCcpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHByb3RvdHlwZTogb2JqZWN0IHJlcXVpcmVkLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVzdWVsdmUgZWwgdGlwbyBiYXNlIGRlbCBjbGlwLlxyXG4gICAgbGV0IEJhc2VDbGlwID0gQ2xpcFxyXG5cclxuICAgIGlmIChwcm90by5leHRlbmRzICE9IG51bGwpIHtcclxuICAgICAgICBsZXQgZXh0ID0gcHJvdG8uZXh0ZW5kc1xyXG5cclxuICAgICAgICBpZiAodHlwZW9mIGV4dCAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBleHRlbmRzOiBzdHJpbmcgcmVxdWlyZWQuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGV4dCA9IGV4dC50cmltKClcclxuXHJcbiAgICAgICAgaWYgKCFleHQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBleHRlbmRzOiBlbXB0eSBzdHJpbmcuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChleHQgPT09IG5hbWUpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBleHRlbmRzOiBhIGNsaXAgY2Fubm90IGV4dGVuZCBpdHNlbGYuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIEJhc2VDbGlwID0gYXdhaXQgX2xvb2t1cENsaXAoZXh0KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBsb2FkIGJhc2UgY2xpcCBcIiR7ZXh0fVwiIGZvciBjbGlwIFwiJHtuYW1lfVwiLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2VcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghQmFzZUNsaXApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBleHRlbmRzOiBjbGlwIFwiJHtleHR9XCIgbm90IGRlZmluZWQuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLm5vdERlZmluZWRcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgYWRtaXRlIHVuIG9iamV0byBwbGFubyBvIHVubyBwcmV2aWFtZW50ZSB2aW5jdWxhZG8gYSBlc3RhIGNsYXNlIGJhc2UuXHJcbiAgICBjb25zdCBwYXJlbnQgPSBPYmplY3QuZ2V0UHJvdG90eXBlT2YocHJvdG8pXHJcblxyXG4gICAgaWYgKHBhcmVudCAhPT0gT2JqZWN0LnByb3RvdHlwZSAmJiBwYXJlbnQgIT09IEJhc2VDbGlwLnByb3RvdHlwZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcHJvdG90eXBlOiBwbGFpbiBvYmplY3Qgb3Igb2JqZWN0IGxpbmtlZCB0byB0aGUgYmFzZSBjbGlwIHByb3RvdHlwZSByZXF1aXJlZC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGNyZWEgbGEgY2xhc2UgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICBjb25zdCBDID0gY2xhc3MgZXh0ZW5kcyBCYXNlQ2xpcCB7fVxyXG5cclxuICAgIC8vIFNlIGVzdGFibGVjZSBlbCBwcm90b3RpcG8gYmFzZSBwYXJhIHBlcm1pdGlyIGVsIHVzbyBkZSBzdXBlci5cclxuICAgIE9iamVjdC5zZXRQcm90b3R5cGVPZihwcm90bywgQmFzZUNsaXAucHJvdG90eXBlKVxyXG5cclxuICAgIC8vIFNlIG9idGllbmVuIGxvcyBkZXNjcmlwdG9yZXMsIGV4Y2x1eWVuZG8gXCJjb25zdHJ1Y3RvclwiLCBcImV4dGVuZHNcIiB5IFwic3R5bGVzXCIuXHJcbiAgICBjb25zdCBkZXNjID0gT2JqZWN0LmdldE93blByb3BlcnR5RGVzY3JpcHRvcnMocHJvdG8pXHJcbiAgICBkZWxldGUgZGVzYy5jb25zdHJ1Y3RvclxyXG4gICAgZGVsZXRlIGRlc2MuZXh0ZW5kc1xyXG4gICAgZGVsZXRlIGRlc2Muc3R5bGVzXHJcblxyXG4gICAgLy8gU2UgaW5jb3Jwb3JhbiBsb3MgbWllbWJyb3MgYWwgcHJvdG90aXBvIGRlIGxhIGNsYXNlLlxyXG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnRpZXMoQy5wcm90b3R5cGUsIGRlc2MpXHJcblxyXG4gICAgLy8gU2UgYXNpZ25hIGEgbGEgY2xhc2UgZWwgbm9tYnJlIGRlbCB0aXBvIGRlIGNsaXAuXHJcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkoQywgJ25hbWUnLCB7XHJcbiAgICAgICAgdmFsdWU6IG5hbWUsXHJcbiAgICAgICAgY29uZmlndXJhYmxlOiB0cnVlXHJcbiAgICB9KVxyXG5cclxuICAgIC8vIFNlIGltcG9ydGFuIGxhIGVzdGlsb3MgdmluY3VsYWRvcyBhbCBjbGlwLlxyXG4gICAgYXdhaXQgX2ltcG9ydENsaXBTdHlsZXMobmFtZSwgcHJvdG8uc3R5bGVzKVxyXG5cclxuICAgIC8vIFNlIHJlZ2lzdHJhIHkgZGV2dWVsdmUgZWwgY29uc3RydWN0b3IgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICBfY2xpcFR5cGVzLnNldChuYW1lLCBDKVxyXG4gICAgXHJcbiAgICAvLyBTZSBkZXZ1ZWx2ZSBlbCBjb25zdHJ1Y3RvciBkZWwgbnVldm8gY2xpcC5cclxuICAgIHJldHVybiBDXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBJbXBvcnRzIHN0eWxlcyBmb3IgdGhlIHNwZWNpZmllZCBjbGlwLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBDbGlwIG5hbWUuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfEZ1bmN0aW9ufEhUTUxTdHlsZUVsZW1lbnR8Q1NTU3R5bGVTaGVldH0gW3N0eWxlc11cclxuICogU3R5bGVzIG9yIGEgc3luY2hyb25vdXMgb3IgYXN5bmNocm9ub3VzIGZ1bmN0aW9uIHRoYXQgcmV0dXJucyB0aGVtLlxyXG4gKiBJZiBvbWl0dGVkIG9yIHVuZGVmaW5lZCwgYXR0ZW1wdHMgdG8gbG9hZCB0aGUgZGVmYXVsdCBzdHlsZXNoZWV0IHVubGVzcyBzdHlsZXMgYXJlIGJ1bmRsZWQuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHZvaWQ+fSBSZXNvbHZlcyB3aGVuIHN0eWxlIGxvYWRpbmcgYW5kIGluc2VydGlvbiBhcmUgY29tcGxldGUuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW1wb3J0Q2xpcFN0eWxlcyhuYW1lLCBzdHlsZXMpIHtcclxuICAgIC8vIExvcyBlc3RpbG9zIHNlIHB1ZWRlbiBkZWZpbmlyIGNvbW8gcHJvcGllZGFkIG8gY29tbyBmdW5jacOzbi5cclxuICAgIGlmICh0eXBlb2Ygc3R5bGVzID09PSAnZnVuY3Rpb24nKSB7XHJcbiAgICAgICAgc3R5bGVzID0gYXdhaXQgc3R5bGVzKClcclxuICAgIH1cclxuICAgIC8vIFNpIHNlIGRlZmluZW4gY29tbyBIVE1MU3R5bGVFbGVtZW50LCBzZSBhw7FhZGVuIGRpcmVjdGFtZW50ZSBhbCBoZWFkLlxyXG4gICAgaWYgKHN0eWxlcyBpbnN0YW5jZW9mIEhUTUxTdHlsZUVsZW1lbnQpIHtcclxuICAgICAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKHN0eWxlcylcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuICAgIC8vIFNpIHNlIGRlZmluZW4gY29tbyBDU1NTdHlsZVNoZWV0LCBzZSBhw7FhZGVuIGEgbGFzIGhvamFzIGRlIGVzdGlsbyBhZG9wdGFkYXMuXHJcbiAgICBpZiAoc3R5bGVzIGluc3RhbmNlb2YgQ1NTU3R5bGVTaGVldCkge1xyXG4gICAgICAgIGlmICghZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzLmluY2x1ZGVzKHN0eWxlcykpIHtcclxuICAgICAgICAgICAgZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzID0gWy4uLmRvY3VtZW50LmFkb3B0ZWRTdHlsZVNoZWV0cywgc3R5bGVzXVxyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICAvLyBTaSBlbCBjbGlwIG5vIGRlZmluZSBlc3RpbG9zIGVuIGPDs2RpZ28geSBubyBlc3TDoW4gZW1wYXF1ZXRhZG9zLCBzZSBpbnRlbnRhIGNhcmdhciBsYSBob2phIGRlIGVzdGlsb3MgcG9yIGRlZmVjdG8gXHJcbiAgICAvLyB1YmljYWRhIGVuIGxhIG1pc21hIHViaWNhY2nDs24gcXVlIGVsIGNsaXAuXHJcbiAgICBpZiAoc3R5bGVzID09IG51bGwgJiYgIV9zZXR0aW5ncy5zdHlsZXNCdW5kbGVkKSB7XHJcbiAgICAgICAgLy8gVE9ETzogTcOhcyBxdWUgdW4gZmxhZyBxdWUgbm9zIGluZGlxdWUgc2kgbG9zIGVzdGlsb3MgZXN0w6FuIGVtcGFxdWV0YWRvcyBvIG5vLCBsbyBxdWUgcmVhbG1lbnRlIG5lY2VzaXRhbW9zIGVzIFxyXG4gICAgICAgIC8vIHVuYSBkZWZpbmljacOzbiBkZSBidW5kbGVzIGNvbiBsYSBlc3BlY2lmaWNhY2nDs24gZGUgbm9tYnJlcyBvIHBhdHJvbmVzIGRlIGNsaXBzIGluY2x1aWRvcyBlbiBjYWRhIGJ1bmRsZSwgZGUgXHJcbiAgICAgICAgLy8gZm9ybWEgcXVlIHBvZGFtb3MgaW50cm9kdWNpciBhcXXDrSBsYSBsw7NnaWNhIGRlIGNhcmdhIGFkZWN1YWRhLlxyXG4gICAgICAgIGNvbnN0IHBhdGggPSBgJHtfc2V0dGluZ3MuYmFzZVBhdGh9LyR7bmFtZX0vJHtDbGlwLmRlZmF1bHRTdHlsZXNOYW1lfS5jc3NgXHJcblxyXG4gICAgICAgIGxldCByZXNcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgcmVzID0gYXdhaXQgZmV0Y2gocGF0aClcclxuXHJcbiAgICAgICAgICAgIGlmIChyZXMub2spIHtcclxuICAgICAgICAgICAgICAgIHN0eWxlcyA9IGF3YWl0IHJlcy50ZXh0KClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0gY2F0Y2ggKGVycikge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gZmV0Y2ggc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCI6ICR7ZXJyLm1lc3NhZ2V9YCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZTogZXJyXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIXJlcy5vaykge1xyXG4gICAgICAgICAgICBpZiAocmVzLnN0YXR1cyAhPT0gNDA0ICYmIHJlcy5zdGF0dXMgIT09IDQxMCkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGxvYWQgc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCI6ICR7cmVzLnN0YXR1c1RleHR9ICgke3Jlcy5zdGF0dXN9KWAsIHtcclxuICAgICAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZFxyXG4gICAgICAgICAgICAgICAgfSlcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKF9zZXR0aW5ncy5kZWJ1Zykge1xyXG4gICAgICAgICAgICAgICAgY29uc29sZS53YXJuKGBObyBzdHlsZXMgZm91bmQgZm9yIGNsaXAgXCIke25hbWV9XCIgYXQgXCIke3BhdGh9XCIuYClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgICAgICAgICAgXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKHN0eWxlcyA9PSBudWxsKSB7XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKHR5cGVvZiBzdHlsZXMgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCI6IHN0cmluZywgSFRNTFN0eWxlRWxlbWVudCBvciBDU1NTdHlsZVNoZWV0IHJlcXVpcmVkLmApXHJcbiAgICB9XHJcblxyXG4gICAgc3R5bGVzID0gc3R5bGVzLnRyaW0oKVxyXG5cclxuICAgIGlmICghc3R5bGVzKSB7XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKCFfc3R5bGVFbGVtZW50KSB7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudC5pZCA9ICdjbGlwcy1zdHlsZXMnO1xyXG4gICAgICAgIF9zdHlsZUVsZW1lbnQuc2V0QXR0cmlidXRlKCdkYXRhLXNvdXJjZScsICdjbGlwcycpO1xyXG4gICAgICAgIGRvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoX3N0eWxlRWxlbWVudCk7XHJcbiAgICB9XHJcblxyXG4gICAgX3N0eWxlRWxlbWVudC50ZXh0Q29udGVudCArPSBgXFxuLyogJHtuYW1lfSAqL1xcbiR7c3R5bGVzfVxcbmA7XHJcbn1cclxuXHJcbi8vIEdsb2JhbCBzY29wZVxyXG5pZiAod2luZG93KSB7XHJcbiAgICB3aW5kb3cuY2xpcHMgPSBjbGlwc1xyXG59XHJcblxyXG4vLyBFeHBvcnRzXHJcbmV4cG9ydCBkZWZhdWx0IGNsaXBzIiwiaW1wb3J0IGNsaXBzIGZyb20gJy4uL2NsaXBzLmpzJ1xyXG5pbXBvcnQgdWkgZnJvbSAnQGdvY2xpcHMvdWkta2l0J1xyXG5cclxuLyoqXHJcbiAqIFRpcG8gZGUgY2xpcCBiYXNlIHBhcmEgbGEgZGVmaW5pY2nDs24gZGUgdmlzdGFzIHF1ZSBzZSBwdWVkZW4gYWJyaXIgZGVudHJvIGRlIHVuIHZpZXdwb3J0LlxyXG4gKiBAY2xhc3MgVmlld0NsaXBcclxuICovXHJcbmNsaXBzLmRlZmluZSgndmlldycsIHtcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH0sXHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBzdHlsZXM6IC8qY3NzKi9gXHJcbiAgICAgICAgLnZpZXcge1xyXG4gICAgICAgICAgICBkaXNwbGF5OiBibG9jaztcclxuICAgICAgICAgICAgcG9zaXRpb246IGFic29sdXRlO1xyXG4gICAgICAgICAgICB0b3A6IDA7XHJcbiAgICAgICAgICAgIGxlZnQ6IDA7XHJcbiAgICAgICAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICAgICAgICBoZWlnaHQ6IDEwMCU7XHJcbiAgICAgICAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7ICAgICAgICAgICAgXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAudmlld1toaWRkZW5dIHtcclxuICAgICAgICAgICAgb3BhY2l0eTogMDtcclxuICAgICAgICAgICAgZGlzcGxheTogbm9uZTtcclxuICAgICAgICB9XHJcbiAgICAgICAgdHJhbnNpdGlvbjogb3BhY2l0eSAyMDBtcyBlYXNlLCBkaXNwbGF5IDIwMG1zIGFsbG93LWRpc2NyZXRlO1xyXG4gICAgYFxyXG5cclxufSlcclxuXHJcblxyXG4vKipcclxuICogQW4gZW50cnkgaW4gYSB2aWV3cG9ydCdzIG5hdmlnYXRpb24gc3RhY2suXHJcbiAqXHJcbiAqIEB0eXBlZGVmIHtPYmplY3R9IFZpZXdTdGFja0VudHJ5XHJcbiAqIEBwcm9wZXJ0eSB7c3RyaW5nfSBwYXRoIFRoZSBwYXRoIHVzZWQgdG8gb3BlbiB0aGUgdmlldy5cclxuICogQHByb3BlcnR5IHtWaWV3fSB2aWV3IFRoZSB2aWV3IGluc3RhbmNlIHJldGFpbmVkIGZvciBiYWNrIG5hdmlnYXRpb24uXHJcbiAqIEBwcml2YXRlXHJcbiAqL1xyXG5cclxuLyoqXHJcbiAqIFRPRE86IC4uLlxyXG4gKiBAY2xhc3MgVmlld3BvcnRDbGlwXHJcbiAqL1xyXG5jbGlwcy5kZWZpbmUoJ3ZpZXdwb3J0Jywge1xyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgZXh0ZW5kczogJ3ZpZXcnLFxyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgc3R5bGVzOiAvKmNzcyovYFxyXG4gICAgICAgIC52aWV3cG9ydCB7fVxyXG4gICAgYCxcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICBzdXBlci5jcmVhdGUob3B0aW9ucylcclxuICAgICAgICBcclxuICAgICAgICAvKipcclxuICAgICAgICAgKiBNYXBlbyBkZSBydXRhcy5cclxuICAgICAgICAgKiBAdHlwZSB7Vmlld3BvcnRSb3V0ZU5vZGVbXX1cclxuICAgICAgICAgKi9cclxuICAgICAgICB0aGlzLnJvdXRlcyA9IG9wdGlvbnMucm91dGVzIHx8IFtdXHJcblxyXG4gICAgICAgIC8qKlxyXG4gICAgICAgICAqIFBpbGEgZGUgcnV0YXMgeSB2aXN0YXMgY2FyZ2FkYXMuXHJcbiAgICAgICAgICogQHR5cGUge1ZpZXdTdGFja0VudHJ5W119XHJcbiAgICAgICAgICovXHJcbiAgICAgICAgdGhpcy5zdGFjayA9IFtdXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjcmVuZGVyICovXHJcbiAgICBhc3luYyByZW5kZXIoY3R4LCBvcHRpb25zKSB7XHJcbiAgICAgICAgcmV0dXJuIC8qaHRtbCovYFxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidmlld3BvcnQgdmlld1wiPjwvZGl2PlxyXG4gICAgICAgIGBcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBUT0RPOiBEb2N1bWVudGFyLi4uXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gcGF0aFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXVxyXG4gICAgICovXHJcbiAgICBhc3luYyBvcGVuKHBhdGgsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIGNvbnNvbGUubG9nKGBPcGVuaW5nICR7cGF0aH0uLi5gLCBvcHRpb25zKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGNvbnN0IHJvdXRlID0gdGhpcy5yb3V0ZXMuZmluZChyID0+IHIucGF0aCA9PT0gcGF0aClcclxuICAgICAgICBpZiAoIXJvdXRlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFJvdXRlIG5vdCBmb3VuZDogJHtwYXRofWApXHJcbiAgICAgICAgfVxyXG5cclxuXHJcbiAgICAgICAgbGV0IHZpZXdcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgdmlldyA9IGF3YWl0IGNsaXBzLmNyZWF0ZShyb3V0ZS52aWV3LCB7IC4uLm9wdGlvbnMgfSlcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gY3JlYXRlIHZpZXcgJHtyb3V0ZS52aWV3fS5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICBhd2FpdCB2aWV3LmluY2x1ZGUodGhpcy5yb290LCB7IC4uLm9wdGlvbnMsIGhpZGRlbjogdHJ1ZSB9KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBpbmNsdWRlIHZpZXc6ICR7cm91dGUudmlld30gb24gcGF0aDogJHtwYXRofS5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBjdXJyZW50VmlldyA9IHRoaXMuc3RhY2suYXQoLTEpXHJcblxyXG4gICAgICAgIGN1cnJlbnRWaWV3LnRvZ2dsZShmYWxzZSwgeyByZW1vdmU6IHRydWUgfSlcclxuXHJcbiAgICAgICAgdmlldy50b29nbGUodHJ1ZSlcclxuXHJcbiAgICAgICAgdGhpcy5zdGFjay5wdXNoKHtcclxuICAgICAgICAgICAgcGF0aCwgdmlld1xyXG4gICAgICAgIH0pXHJcblxyXG4gICAgICAgIHJldHVybiBcclxuICAgIH0sXHJcblxyXG4gICAgYXN5bmMgYmFjaygpIHtcclxuICAgICAgICBpZiAodGhpcy5zdGFjay5sZW5ndGggPiAxKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGN1cnIgPSB0aGlzLnN0YWNrLnBvcCgpXHJcbiAgICAgICAgICAgIGNvbnN0IHByZXYgPSB0aGlzLnN0YWNrLmF0KC0xKVxyXG5cclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG59KVxyXG4iXSwibmFtZXMiOlsiQ2xpcEVycm9yIl0sIm1hcHBpbmdzIjoiQUFBQSxNQUFNLFlBQVksR0FBRztBQUNyQixJQUFJLEdBQUcsRUFBRSxPQUFPO0FBQ2hCLElBQUksR0FBRyxFQUFFLE1BQU07QUFDZixJQUFJLEdBQUcsRUFBRSxNQUFNO0FBQ2YsSUFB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LENBQUMsQ0FBQyxDQUFDLENBQUMsSUFBSSxDQUFDO0FBQzNFLFlBQVksUUFBUSxDQUFDLElBQUksQ0FBQyxJQUFJLEVBQUUsTUFBTSxFQUFFLE9BQU8sQ0FBQyxDQUFDLENBQUMsQ0FBQztBQUNuRCxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxHQUFHLEVBQUUsT0FBTyxFQUFFO0FBQy9CO0FBQ0EsUUFBUSxlQUFlLENBQUMsZ0JBQWdCLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUM7QUFDakU7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxLQUFLLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztBQUNyQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztBQUMxQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxPQUFPLEVBQUUsQ0FBQyxDQUFDO0FBQzVCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxPQUFPLEVBQUU7QUFDMUI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEtBQUssQ0FBQyxPQUFPLEVBQUU7QUFDbkI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLE1BQU0sQ0FBQyxJQUFJLEVBQUUsT0FBTyxFQUFFO0FBQzFCLFFBQVEsRUFBRSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLElBQUksRUFBRSxPQUFPLEVBQUM7QUFDM0MsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxTQUFTLEdBQUc7QUFDaEI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxHQUFHO0FBQ2I7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksT0FBTyxHQUFHO0FBQ2Q7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxFQUFFLENBQUMsSUFBSSxFQUFFLFFBQVEsRUFBRTtBQUN2QixRQUFRLElBQUksT0FBTyxJQUFJLEtBQUssUUFBUSxJQUFJLElBQUksQ0FBQyxNQUFNLEtBQUssQ0FBQyxFQUFFO0FBQzNELFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxxREFBcUQsQ0FBQztBQUN0RixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxPQUFPLFFBQVEsS0FBSyxVQUFVLEVBQUU7QUFDNUMsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLGlEQUFpRCxDQUFDO0FBQ2xGLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxNQUFNLEtBQUssR0FBRyxPQUFPLENBQUMsR0FBRyxDQUFDLElBQUksRUFBQztBQUN2QztBQUNBLFFBQVEsSUFBSSxTQUFTLEdBQUcsS0FBSyxDQUFDLFNBQVMsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQ2pEO0FBQ0EsUUFBUSxJQUFJLENBQUMsU0FBUyxFQUFFO0FBQ3hCLFlBQVksS0FBSyxDQUFDLFNBQVMsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFLFNBQVMsR0FBRyxJQUFJLEdBQUcsRUFBRSxFQUFDO0FBQzVELFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxTQUFTLENBQUMsR0FBRyxDQUFDLFFBQVEsRUFBQztBQUMvQjtBQUNBLFFBQVEsT0FBTyxJQUFJO0FBQ25CLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEdBQUcsQ0FBQyxJQUFJLEVBQUUsUUFBUSxFQUFFO0FBQ3hCLFFBQVEsSUFBSSxPQUFPLElBQUksS0FBSyxRQUFRLElBQUksSUFBSSxDQUFDLE1BQU0sS0FBSyxDQUFDLEVBQUU7QUFDM0QsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLHFEQUFxRCxDQUFDO0FBQ3RGLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLE9BQU8sUUFBUSxLQUFLLFVBQVUsRUFBRTtBQUM1QyxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsaURBQWlELENBQUM7QUFDbEYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE1BQU0sS0FBSyxHQUFHLE9BQU8sQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQ3ZDLFFBQVEsTUFBTSxTQUFTLEdBQUcsS0FBSyxDQUFDLFNBQVMsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQ25EO0FBQ0EsUUFBUSxJQUFJLFNBQVMsRUFBRTtBQUN2QixZQUFZLFNBQVMsQ0FBQyxNQUFNLENBQUMsUUFBUSxFQUFDO0FBQ3RDO0FBQ0EsWUFBWSxJQUFJLFNBQVMsQ0FBQyxJQUFJLEtBQUssQ0FBQyxFQUFFO0FBQ3RDLGdCQUFnQixLQUFLLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxJQUFJLEVBQUM7QUFDNUMsWUFBWSxDQUFDO0FBQ2IsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE9BQU8sSUFBSTtBQUNuQixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksSUFBSSxDQUFDLEtBQUssRUFBRSxFQUFFLE1BQU0sR0FBRyxLQUFLLEVBQUUsR0FBRyxFQUFFLEVBQUU7QUFDekM7QUFDQSxRQUFRLElBQUksRUFBRSxLQUFLLFlBQVksU0FBUyxDQUFDLEVBQUU7QUFDM0MsWUFBWSxJQUFJLE9BQU8sS0FBSyxLQUFLLFFBQVEsRUFBRTtBQUMzQyxnQkFBZ0IsS0FBSyxHQUFHLElBQUksU0FBUyxDQUFDLEtBQUssRUFBQztBQUM1QyxZQUFZLENBQUMsTUFBTSxJQUFJLE9BQU8sS0FBSyxLQUFLLFFBQVEsSUFBSSxLQUFLLEtBQUssSUFBSSxJQUFJLE9BQU8sS0FBSyxDQUFDLElBQUksS0FBSyxRQUFRLEVBQUU7QUFDdEcsZ0JBQWdCLEtBQUssR0FBRyxJQUFJLFNBQVMsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLEtBQUssQ0FBQyxNQUFNLEVBQUM7QUFDL0QsWUFBWSxDQUFDLE1BQU07QUFDbkIsZ0JBQWdCLE1BQU0sSUFBSSxTQUFTO0FBQ25DLG9CQUFvQixpR0FBaUc7QUFDckgsaUJBQWlCO0FBQ2pCLFlBQVksQ0FBQztBQUNiLFFBQVEsQ0FBQztBQUNUO0FBQ0E7QUFDQSxRQUFRLElBQUksTUFBTSxLQUFLLEtBQUssSUFBSSxNQUFNLEtBQUssSUFBSSxJQUFJLE1BQU0sS0FBSyxNQUFNLEVBQUU7QUFDdEUsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLHdEQUF3RCxDQUFDO0FBQ3pGLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxNQUFNLFVBQVUsR0FBRyxZQUFZLENBQUMsR0FBRyxDQUFDLEtBQUssRUFBQztBQUNsRDtBQUNBO0FBQ0EsUUFBUSxJQUFJLFVBQVUsQ0FBQyxNQUFNLEtBQUssSUFBSSxFQUFFO0FBQ3hDLFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsd0NBQXdDLENBQUM7QUFDekUsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE1BQU0sUUFBUSxHQUFHLElBQUksSUFBSTtBQUNqQztBQUNBLFlBQVksSUFBSSxNQUFNLEtBQUssTUFBTSxFQUFFO0FBQ25DLGdCQUFnQixLQUFLLE1BQU0sS0FBSyxJQUFJLElBQUksQ0FBQyxVQUFVLEVBQUU7QUFDckQsb0JBQW9CLFFBQVEsQ0FBQyxLQUFLLEVBQUM7QUFDbkMsZ0JBQWdCLENBQUM7QUFDakIsWUFBWSxDQUFDO0FBQ2I7QUFDQTtBQUNBLFlBQVksTUFBTSxLQUFLLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUM7QUFDM0MsWUFBWSxNQUFNLFNBQVMsR0FBRyxLQUFLLENBQUMsU0FBUyxDQUFDLEdBQUcsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFDO0FBQzdEO0FBQ0EsWUFBWSxJQUFJLFNBQVMsRUFBRTtBQUMzQixnQkFBZ0IsTUFBTSxjQUFjLEdBQUcsVUFBVSxDQUFDLGNBQWE7QUFDL0QsZ0JBQWdCLFVBQVUsQ0FBQyxhQUFhLEdBQUcsS0FBSTtBQUMvQztBQUNBLGdCQUFnQixJQUFJO0FBQ3BCLG9CQUFvQixLQUFLLE1BQU0sUUFBUSxJQUFJLENBQUMsR0FBRyxTQUFTLENBQUMsRUFBRTtBQUMzRCx3QkFBd0IsSUFBSTtBQUM1Qiw0QkFBNEIsUUFBUSxDQUFDLElBQUksQ0FBQyxJQUFJLEVBQUUsS0FBSyxFQUFDO0FBQ3RELHdCQUF3QixDQUFDLENBQUMsT0FBTyxHQUFHLEVBQUU7QUFDdEMsNEJBQTRCLE9BQU8sQ0FBQyxLQUFLO0FBQ3pDLGdDQUFnQyxDQUFDLDhCQUE4QixFQUFFLEtBQUssQ0FBQyxJQUFJLENBQUMsV0FBVyxFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDO0FBQzFHLGdDQUFnQyxHQUFHO0FBQ25DLDhCQUE2QjtBQUM3Qix3QkFBd0IsQ0FBQztBQUN6QixvQkFBb0IsQ0FBQztBQUNyQixnQkFBZ0IsQ0FBQyxTQUFTO0FBQzFCLG9CQUFvQixVQUFVLENBQUMsYUFBYSxHQUFHLGVBQWM7QUFDN0QsZ0JBQWdCLENBQUM7QUFDakIsWUFBWSxDQUFDO0FBQ2I7QUFDQTtBQUNBLFlBQVksSUFBSSxNQUFNLEtBQUssSUFBSSxFQUFFO0FBQ2pDLGdCQUFnQixLQUFLLE1BQU0sS0FBSyxJQUFJLElBQUksQ0FBQyxVQUFVLEVBQUU7QUFDckQsb0JBQW9CLFFBQVEsQ0FBQyxLQUFLLEVBQUM7QUFDbkMsZ0JBQWdCLENBQUM7QUFDakIsWUFBWSxDQUFDO0FBQ2IsUUFBUSxFQUFDO0FBQ1Q7QUFDQSxRQUFRLFVBQVUsQ0FBQyxNQUFNLEdBQUcsS0FBSTtBQUNoQztBQUNBLFFBQVEsSUFBSTtBQUNaLFlBQVksUUFBUSxDQUFDLElBQUksRUFBQztBQUMxQixRQUFRLENBQUMsU0FBUztBQUNsQixZQUFZLFVBQVUsQ0FBQyxNQUFNLEdBQUcsS0FBSTtBQUNwQyxZQUFZLFVBQVUsQ0FBQyxhQUFhLEdBQUcsS0FBSTtBQUMzQyxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsT0FBTyxJQUFJO0FBQ25CLElBQUksQ0FBQztBQUNMO0FBQ0EsQ0FBQztBQUNEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLGVBQWUsUUFBUSxDQUFDLE1BQU0sRUFBRSxPQUFPLEdBQUcsRUFBRSxFQUFFO0FBQzlDO0FBQ0EsSUFBSSxJQUFJLENBQUMsTUFBTSxLQUFLLE1BQU0sQ0FBQyxRQUFRLEtBQUssSUFBSSxDQUFDLFlBQVksSUFBSSxNQUFNLENBQUMsUUFBUSxLQUFLLElBQUksQ0FBQyxZQUFZLENBQUMsRUFBRTtBQUNyRyxRQUFRLE1BQU0sSUFBSSxTQUFTLENBQUMsZ0RBQWdELENBQUM7QUFDN0UsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksTUFBTSxRQUFRLEdBQUcsT0FBTyxDQUFDLFFBQVEsSUFBSSxJQUFJLENBQUMsUUFBUSxDQUFDLElBQUc7QUFDMUQsSUFBSSxJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsUUFBUSxDQUFDLENBQUMsUUFBUSxDQUFDLFFBQVEsQ0FBQyxFQUFFO0FBQzFELFFBQVEsTUFBTSxJQUFJLFVBQVUsQ0FBQyxDQUFDLGtCQUFrQixFQUFFLE1BQU0sQ0FBQyxRQUFRLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQztBQUN0RSxJQUFJLENBQUM7QUFDTCxJQUFJLE9BQU8sT0FBTyxDQUFDLFNBQVE7QUFDM0I7QUFDQTtBQUNBLElBQUksSUFBSSxNQUFNLENBQUMsUUFBUSxLQUFLLElBQUksQ0FBQyxZQUFZLEtBQUssUUFBUSxLQUFLLElBQUksQ0FBQyxRQUFRLENBQUMsS0FBSyxJQUFJLFFBQVEsS0FBSyxJQUFJLENBQUMsUUFBUSxDQUFDLEdBQUcsQ0FBQyxFQUFFO0FBQ3ZILFFBQVEsTUFBTSxJQUFJLFNBQVMsQ0FBQyw0REFBNEQsQ0FBQztBQUN6RixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxJQUFJLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxNQUFNLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxLQUFLLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsVUFBVSxFQUFFO0FBQ3JILFFBQVEsTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxzREFBc0QsRUFBRSxRQUFRLENBQUMsRUFBRSxDQUFDLENBQUM7QUFDbEcsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksTUFBTSxLQUFLLEdBQUcsT0FBTyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUM7QUFDbkM7QUFDQTtBQUNBLElBQUksSUFBSSxJQUFJLEdBQUcsS0FBSyxDQUFDLElBQUksRUFBRSxLQUFLLEdBQUcsTUFBSztBQUN4QyxJQUFJLElBQUksQ0FBQyxJQUFJLEVBQUU7QUFDZixRQUFRLE1BQU0sR0FBRyxHQUFHLElBQUksYUFBYSxDQUFDLElBQUksRUFBQztBQUMzQztBQUNBLFFBQVEsSUFBSSxPQUFNO0FBQ2xCLFFBQVEsSUFBSTtBQUNaLFlBQVksTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLE1BQU0sQ0FBQyxHQUFHLEVBQUUsT0FBTyxFQUFDO0FBQ3BELFFBQVEsQ0FBQyxDQUFDLE9BQU8sS0FBSyxFQUFFO0FBQ3hCLFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyx1QkFBdUIsRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLEVBQUUsQ0FBQyxFQUFFLEVBQUUsS0FBSyxFQUFFLENBQUMsQ0FBQztBQUN4RixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxNQUFNLElBQUksSUFBSSxFQUFFO0FBQzVCLFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxnQ0FBZ0MsRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLEVBQUUsQ0FBQyxDQUFDO0FBQ3JGLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLE1BQU0sQ0FBQyxRQUFRLEtBQUssSUFBSSxDQUFDLFlBQVksRUFBRTtBQUNuRCxZQUFZLElBQUksR0FBRyxNQUFNLENBQUM7QUFDMUIsUUFBUSxDQUFDLE1BQU07QUFDZixZQUFZLElBQUksT0FBTyxNQUFNLEtBQUssUUFBUSxFQUFFO0FBQzVDLGdCQUFnQixHQUFHLENBQUMsS0FBSyxDQUFDLE1BQU0sRUFBQztBQUNqQyxnQkFBZ0IsTUFBTSxHQUFHLE1BQU0sR0FBRyxDQUFDLE9BQU8sR0FBRTtBQUM1QyxZQUFZLENBQUM7QUFDYjtBQUNBLFlBQVksSUFBSSxNQUFNLENBQUMsUUFBUSxLQUFLLElBQUksQ0FBQyxzQkFBc0IsRUFBRTtBQUNqRSxnQkFBZ0IsS0FBSyxNQUFNLElBQUksSUFBSSxNQUFNLENBQUMsVUFBVSxFQUFFO0FBQ3RELG9CQUFvQixJQUFJLElBQUksQ0FBQyxRQUFRLEtBQUssSUFBSSxDQUFDLFlBQVksRUFBRTtBQUM3RCx3QkFBd0IsSUFBSSxJQUFJLEVBQUU7QUFDbEMsNEJBQTRCLE1BQU0sSUFBSUEsV0FBUyxDQUFDLHlDQUF5QyxDQUFDO0FBQzFGLHdCQUF3QixDQUFDO0FBQ3pCLHdCQUF3QixJQUFJLEdBQUcsS0FBSTtBQUNuQyxvQkFBb0IsQ0FBQyxNQUFNLElBQUksSUFBSSxDQUFDLFFBQVEsS0FBSyxJQUFJLENBQUMsU0FBUyxFQUFFO0FBQ2pFLHdCQUF3QixJQUFJLElBQUksQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRTtBQUN6RCw0QkFBNEIsTUFBTSxJQUFJQSxXQUFTLENBQUMsK0NBQStDLENBQUM7QUFDaEcsd0JBQXdCLENBQUM7QUFDekIsb0JBQW9CLENBQUMsTUFBTSxJQUFJLElBQUksQ0FBQyxRQUFRLEtBQUssSUFBSSxDQUFDLFlBQVksRUFBRTtBQUNwRSx3QkFBd0IsTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyx1QkFBdUIsRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLDJCQUEyQixDQUFDLENBQUM7QUFDakgsb0JBQW9CLENBQUM7QUFDckIsZ0JBQWdCLENBQUM7QUFDakIsWUFBWSxDQUFDO0FBQ2IsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksQ0FBQyxJQUFJLEVBQUU7QUFDbkIsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxzREFBc0Q7QUFDdEYsZ0JBQWdCLHFFQUFxRSxDQUFDO0FBQ3RGLFFBQVEsQ0FBQztBQUNUO0FBQ0E7QUFDQSxRQUFRLE1BQU0sSUFBSSxHQUFHLE1BQU0sQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQ3JDLFFBQVEsSUFBSSxJQUFJLElBQUksSUFBSSxLQUFLLElBQUksRUFBRTtBQUNuQyxZQUFZLE1BQU0sSUFBSUEsV0FBUyxDQUFDLDRDQUE0QyxDQUFDO0FBQzdFLFFBQVEsQ0FBQztBQUNUO0FBQ0E7QUFDQSxRQUFRLElBQUksQ0FBQyxZQUFZLENBQUMsV0FBVyxFQUFFLElBQUksQ0FBQyxRQUFRLEVBQUM7QUFDckQ7QUFDQTtBQUNBLFFBQVEsS0FBSyxHQUFHLEtBQUk7QUFDcEIsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksSUFBSSxDQUFDLElBQUksQ0FBQyxRQUFRLENBQUMsTUFBTSxFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsS0FBSyxFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLENBQUMsUUFBUSxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLFVBQVUsRUFBRTtBQUNySCxRQUFRLE1BQU0sSUFBSUEsV0FBUyxDQUFDLG9FQUFvRSxDQUFDO0FBQ2pHLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxNQUFNLENBQUMsRUFBRTtBQUMvQixRQUFRLE1BQU0sSUFBSUEsV0FBUyxDQUFDLDhEQUE4RCxDQUFDO0FBQzNGLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxJQUFJLEtBQUssRUFBRTtBQUNmO0FBQ0EsUUFBUSxNQUFNLENBQUMsR0FBRyxDQUFDLElBQUksRUFBRSxJQUFJLEVBQUM7QUFDOUI7QUFDQTtBQUNBLFFBQVEsS0FBSyxDQUFDLElBQUksR0FBRyxLQUFJO0FBQ3pCO0FBQ0E7QUFDQTtBQUNBLFFBQVEsTUFBTSxDQUFDLGNBQWMsQ0FBQyxJQUFJLEVBQUUsUUFBUSxFQUFFO0FBQzlDLFlBQVksS0FBSyxFQUFFLElBQUk7QUFDdkIsWUFBWSxZQUFZLEVBQUUsSUFBSTtBQUM5QixTQUFTLEVBQUM7QUFDVixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLFlBQVksR0FBRyxJQUFJLENBQUMsWUFBVztBQUN6QztBQUNBO0FBQ0EsSUFBSSxNQUFNLFlBQVksR0FBRztBQUN6QixRQUFRLE1BQU0sRUFBRSxFQUFFLEVBQUUsTUFBTSxFQUFFLEVBQUU7QUFDOUIsTUFBSztBQUNMO0FBQ0E7QUFDQSxJQUFJLFFBQVEsUUFBUTtBQUNwQixRQUFRLEtBQUssSUFBSSxDQUFDLFFBQVEsQ0FBQyxLQUFLO0FBQ2hDLFlBQVksTUFBTSxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUM7QUFDOUIsWUFBWSxLQUFLO0FBQ2pCO0FBQ0EsUUFBUSxLQUFLLElBQUksQ0FBQyxRQUFRLENBQUMsTUFBTTtBQUNqQyxZQUFZLE1BQU0sQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFDO0FBQy9CLFlBQVksS0FBSztBQUNqQjtBQUNBLFFBQVEsS0FBSyxJQUFJLENBQUMsUUFBUSxDQUFDLE9BQU87QUFDbEMsWUFBWSxNQUFNLFNBQVMsR0FBRyxNQUFNLENBQUMsWUFBVztBQUNoRDtBQUNBLFlBQVksSUFBSSxNQUFNLENBQUMsUUFBUSxDQUFDLElBQUksQ0FBQyxFQUFFO0FBQ3ZDLGdCQUFnQixNQUFNLENBQUMsTUFBTSxDQUFDLElBQUksRUFBQztBQUNuQyxnQkFBZ0IsTUFBTSxDQUFDLE1BQU0sR0FBRTtBQUMvQixZQUFZLENBQUMsTUFBTTtBQUNuQixnQkFBZ0IsTUFBTSxDQUFDLFdBQVcsQ0FBQyxJQUFJLEVBQUM7QUFDeEMsWUFBWSxDQUFDO0FBQ2I7QUFDQSxZQUFZLElBQUksU0FBUyxFQUFFO0FBQzNCLGdCQUFnQixNQUFNLE9BQU8sR0FBRyxPQUFPLElBQUk7QUFDM0Msb0JBQW9CLEtBQUssTUFBTSxLQUFLLElBQUksQ0FBQyxHQUFHLE9BQU8sQ0FBQyxRQUFRLENBQUMsRUFBRTtBQUMvRCx3QkFBd0IsT0FBTyxDQUFDLEtBQUssRUFBQztBQUN0QyxvQkFBb0IsQ0FBQztBQUNyQjtBQUNBLG9CQUFvQixNQUFNLElBQUksR0FBRyxNQUFNLENBQUMsR0FBRyxDQUFDLE9BQU8sRUFBQztBQUNwRCxvQkFBb0IsSUFBSSxJQUFJLEVBQUU7QUFDOUIsd0JBQXdCLFlBQVksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLElBQUksRUFBQztBQUN0RCxvQkFBb0IsQ0FBQztBQUNyQixnQkFBZ0IsRUFBQztBQUNqQjtBQUNBLGdCQUFnQixPQUFPLENBQUMsTUFBTSxDQUFDLENBQUM7QUFDaEMsWUFBWSxDQUFDO0FBQ2IsWUFBWSxLQUFLO0FBQ2pCO0FBQ0EsUUFBUSxLQUFLLElBQUksQ0FBQyxRQUFRLENBQUMsS0FBSztBQUNoQyxZQUFZLE1BQU0sQ0FBQyxPQUFPLENBQUMsSUFBSSxFQUFDO0FBQ2hDLFlBQVksS0FBSztBQUNqQjtBQUNBLFFBQVEsS0FBSyxJQUFJLENBQUMsUUFBUSxDQUFDLEdBQUc7QUFDOUIsWUFBWSxNQUFNLENBQUMsTUFBTSxDQUFDLElBQUksRUFBQztBQUMvQixZQUFZLEtBQUs7QUFDakIsS0FBSztBQUNMO0FBQ0E7QUFDQSxJQUFJLE1BQU0sV0FBVyxHQUFHLElBQUksQ0FBQyxZQUFXO0FBQ3hDLElBQUksSUFBSSxXQUFXLEtBQUssWUFBWSxFQUFFO0FBQ3RDLFFBQVEsTUFBTSxPQUFPLEdBQUcsT0FBTyxJQUFJO0FBQ25DLFlBQVksTUFBTSxJQUFJLEdBQUcsTUFBTSxDQUFDLEdBQUcsQ0FBQyxPQUFPLEVBQUM7QUFDNUM7QUFDQSxZQUFZLElBQUksSUFBSSxJQUFJLFdBQVcsRUFBRTtBQUNyQyxnQkFBZ0IsWUFBWSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLENBQUM7QUFDL0MsWUFBWSxDQUFDO0FBQ2I7QUFDQSxZQUFZLEtBQUssTUFBTSxLQUFLLElBQUksT0FBTyxDQUFDLFFBQVEsRUFBRTtBQUNsRCxnQkFBZ0IsT0FBTyxDQUFDLEtBQUssRUFBQztBQUM5QixZQUFZLENBQUM7QUFDYjtBQUNBLFlBQVksSUFBSSxJQUFJLElBQUksQ0FBQyxXQUFXLEVBQUU7QUFDdEMsZ0JBQWdCLFlBQVksQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDO0FBQy9DLFlBQVksQ0FBQztBQUNiLFFBQVEsRUFBQztBQUNUO0FBQ0EsUUFBUSxPQUFPLENBQUMsSUFBSSxFQUFDO0FBQ3JCLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLEtBQUssTUFBTSxLQUFLLElBQUksTUFBTSxDQUFDLElBQUksQ0FBQyxZQUFZLENBQUMsRUFBRTtBQUNuRCxRQUFRLEtBQUssTUFBTSxJQUFJLElBQUksWUFBWSxDQUFDLEtBQUssQ0FBQyxFQUFFO0FBQ2hEO0FBQ0EsWUFBWSxJQUFJLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxDQUFDO0FBQzdCLFFBQVEsQ0FBQztBQUNULElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLElBQUk7QUFDUixRQUFRLE1BQU0sSUFBSSxDQUFDLEtBQUssQ0FBQyxFQUFFLEdBQUcsT0FBTyxFQUFFLEtBQUssRUFBRSxNQUFNLEVBQUUsS0FBSyxFQUFFLEVBQUM7QUFDOUQsSUFBSSxDQUFDLENBQUMsT0FBTyxHQUFHLEVBQUU7QUFDbEIsUUFBUSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLHNCQUFzQixFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDLEVBQUUsRUFBRSxLQUFLLEVBQUUsR0FBRyxFQUFFLENBQUM7QUFDdkYsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksSUFBSSxDQUFDLEtBQUssQ0FBQyxXQUFXLEVBQUU7QUFDNUIsUUFBUSxLQUFLLENBQUMsV0FBVyxHQUFHLElBQUksQ0FBQztBQUNqQztBQUNBLFFBQVEsS0FBSyxDQUFDLFlBQVk7QUFDMUIsWUFBWSxJQUFJLEtBQUk7QUFDcEIsWUFBWSxJQUFJO0FBQ2hCLGdCQUFnQixJQUFJLEdBQUcsTUFBTSxJQUFJLENBQUMsSUFBSSxDQUFDLEVBQUUsR0FBRyxPQUFPLEVBQUUsTUFBTSxFQUFFLEtBQUssRUFBRSxFQUFDO0FBQ3JFLGdCQUFnQixLQUFLLENBQUMsUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEdBQUU7QUFDM0MsWUFBWSxDQUFDLENBQUMsT0FBTyxLQUFLLEVBQUU7QUFDNUIsZ0JBQWdCLE1BQU0sSUFBSUEsV0FBUyxDQUFDLENBQUMsOEJBQThCLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxFQUFFLENBQUMsRUFBRSxFQUFFLEtBQUssRUFBRSxDQUFDO0FBQ2xHLFlBQVksQ0FBQztBQUNiO0FBQ0EsWUFBWSxJQUFJO0FBQ2hCLGdCQUFnQixNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsRUFBRSxHQUFHLE9BQU8sRUFBRSxJQUFJLEVBQUUsTUFBTSxFQUFFLEtBQUssRUFBRSxFQUFDO0FBQ3RFLFlBQVksQ0FBQyxDQUFDLE9BQU8sS0FBSyxFQUFFO0FBQzVCLGdCQUFnQixNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLHVCQUF1QixFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDLEVBQUUsRUFBRSxLQUFLLEVBQUUsQ0FBQztBQUMzRixZQUFZLENBQUM7QUFDYixRQUFRLENBQUMsR0FBRyxDQUFDLEtBQUssQ0FBQyxHQUFHLElBQUk7QUFDMUIsWUFBWSxPQUFPLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxDQUFDO0FBQy9CLFFBQVEsQ0FBQyxFQUFDO0FBQ1YsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksT0FBTyxJQUFJO0FBQ2YsQ0FBQztBQUNEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsTUFBTSxZQUFZLEdBQUcsSUFBSSxPQUFPLEdBQUU7QUFDbEM7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLFNBQVMsQ0FBQztBQUNoQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksV0FBVyxDQUFDLElBQUksRUFBRSxNQUFNLEVBQUU7QUFDOUIsUUFBUSxJQUFJLE9BQU8sSUFBSSxLQUFLLFFBQVEsSUFBSSxJQUFJLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRTtBQUMzRCxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMscURBQXFELENBQUM7QUFDdEYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLFlBQVksQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFO0FBQy9CLFlBQVksTUFBTSxFQUFFLElBQUk7QUFDeEIsWUFBWSxhQUFhLEVBQUUsSUFBSTtBQUMvQixTQUFTLEVBQUM7QUFDVjtBQUNBLFFBQVEsTUFBTSxDQUFDLGdCQUFnQixDQUFDLElBQUksRUFBRTtBQUN0QyxZQUFZLElBQUksRUFBRTtBQUNsQixnQkFBZ0IsS0FBSyxFQUFFLElBQUk7QUFDM0IsZ0JBQWdCLFVBQVUsRUFBRSxJQUFJO0FBQ2hDLGFBQWE7QUFDYixZQUFZLE1BQU0sRUFBRTtBQUNwQixnQkFBZ0IsS0FBSyxFQUFFLE1BQU07QUFDN0IsZ0JBQWdCLFVBQVUsRUFBRSxJQUFJO0FBQ2hDLGFBQWE7QUFDYixTQUFTLEVBQUM7QUFDVixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksSUFBSSxNQUFNLEdBQUc7QUFDakIsUUFBUSxPQUFPLFlBQVksQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLENBQUMsTUFBTTtBQUM1QyxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksSUFBSSxhQUFhLEdBQUc7QUFDeEIsUUFBUSxPQUFPLFlBQVksQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLENBQUMsYUFBYTtBQUNuRCxJQUFJLENBQUM7QUFDTDtBQUNBLENBQUM7QUFDRDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7a0JBQ0EsTUFBTSxTQUFTLFNBQVMsS0FBSyxDQUFDO0FBQzlCO0FBQ0E7QUFDQSxJQUFJLE9BQU8sY0FBYyxLQUFLLGlCQUFpQjtBQUMvQyxJQUFJLE9BQU8sWUFBWSxPQUFPLGVBQWU7QUFDN0MsSUFBSSxPQUFPLFVBQVUsU0FBUyxhQUFhO0FBQzNDLElBQUksT0FBTyxVQUFVLFNBQVMsYUFBYTtBQUMzQyxJQUFJLE9BQU8sUUFBUSxXQUFXLFdBQVc7QUFDekM7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxXQUFXLENBQUMsT0FBTyxFQUFFLEVBQUUsSUFBSSxHQUFHLElBQUksRUFBRSxLQUFLLEVBQUUsR0FBRyxFQUFFLEVBQUU7QUFDdEQsUUFBUSxLQUFLLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyxFQUFFLEtBQUssS0FBSyxTQUFTLEdBQUcsRUFBRSxLQUFLLEVBQUUsR0FBRyxTQUFTLEVBQUM7QUFDM0U7QUFDQSxRQUFRLElBQUksQ0FBQyxJQUFJLEdBQUcsWUFBVztBQUMvQixRQUFRLElBQUksQ0FBQyxJQUFJLEdBQUcsS0FBSTtBQUN4QjtBQUNBLFFBQVEsSUFBSSxLQUFLLENBQUMsaUJBQWlCLEVBQUU7QUFDckMsWUFBWSxLQUFLLENBQUMsaUJBQWlCLENBQUMsSUFBSSxFQUFFLFNBQVMsRUFBQztBQUNwRCxRQUFRLENBQUM7QUFDVCxJQUFJLENBQUM7QUFDTCxFQUFDO0FBQ0Q7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLGFBQWEsQ0FBQztBQUNwQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLElBQUksR0FBRyxFQUFFO0FBQ2I7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxLQUFLLEdBQUcsSUFBSTtBQUNoQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLFNBQVMsR0FBRyxFQUFFO0FBQ2xCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksZUFBZSxHQUFHLEtBQUs7QUFDM0I7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxXQUFXLENBQUMsSUFBSSxFQUFFO0FBQ3RCLFFBQVEsSUFBSSxDQUFDLEtBQUssR0FBRyxLQUFJO0FBQ3pCLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksT0FBTyxDQUFDLElBQUksRUFBRSxPQUFPLEVBQUU7QUFDM0IsUUFBUSxJQUFJLENBQUMsd0JBQXdCLEdBQUU7QUFDdkM7QUFDQSxRQUFRLE1BQU0sS0FBSyxHQUFHLElBQUksQ0FBQyxTQUFTLENBQUMsT0FBTTtBQUMzQyxRQUFRLElBQUksQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLEVBQUUsSUFBSSxFQUFFLE9BQU8sRUFBRSxFQUFDO0FBQzlDO0FBQ0EsUUFBUSxPQUFPLENBQUMsZUFBZSxFQUFFLEtBQUssQ0FBQyxJQUFJLENBQUM7QUFDNUMsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEtBQUssQ0FBQyxLQUFLLEVBQUUsR0FBRyxHQUFHLEtBQUssRUFBRTtBQUM5QixRQUFRLElBQUksQ0FBQyx3QkFBd0IsR0FBRTtBQUN2QztBQUNBLFFBQVEsS0FBSyxHQUFHLE1BQU0sQ0FBQyxLQUFLLEVBQUM7QUFDN0IsUUFBUSxJQUFJLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUMsR0FBRyxLQUFLLEVBQUM7QUFDeEQsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE9BQU8sR0FBRztBQUNwQixRQUFRLElBQUksSUFBSSxDQUFDLGVBQWUsRUFBRTtBQUNsQyxZQUFZLE1BQU0sSUFBSUEsV0FBUyxDQUFDLGdEQUFnRCxDQUFDO0FBQ2pGLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLENBQUMsZUFBZSxHQUFHLEtBQUk7QUFDbkM7QUFDQSxRQUFRLE1BQU0sUUFBUSxHQUFHLFFBQVEsQ0FBQyxhQUFhLENBQUMsVUFBVSxFQUFDO0FBQzNELFFBQVEsUUFBUSxDQUFDLFNBQVMsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxFQUFFLEVBQUM7QUFDL0M7QUFDQSxRQUFRLE1BQU0sS0FBSyxHQUFHLElBQUksR0FBRyxHQUFFO0FBQy9CO0FBQ0EsUUFBUSxNQUFNLE1BQU0sR0FBRyxRQUFRLENBQUMsZ0JBQWdCLENBQUMsUUFBUSxDQUFDLE9BQU8sRUFBRSxVQUFVLENBQUMsWUFBWSxFQUFDO0FBQzNGO0FBQ0EsUUFBUSxPQUFPLE1BQU0sQ0FBQyxRQUFRLEVBQUUsRUFBRTtBQUNsQyxZQUFZLE1BQU0sSUFBSSxHQUFHLE1BQU0sQ0FBQyxZQUFXO0FBQzNDLFlBQVksTUFBTSxLQUFLLEdBQUcsOEJBQThCLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxJQUFJLEVBQUM7QUFDeEU7QUFDQSxZQUFZLElBQUksQ0FBQyxLQUFLLEVBQUU7QUFDeEIsZ0JBQWdCLFFBQVE7QUFDeEIsWUFBWSxDQUFDO0FBQ2I7QUFDQSxZQUFZLE1BQU0sS0FBSyxHQUFHLE1BQU0sQ0FBQyxLQUFLLENBQUMsQ0FBQyxDQUFDLEVBQUM7QUFDMUM7QUFDQSxZQUFZLElBQUksS0FBSyxJQUFJLElBQUksQ0FBQyxTQUFTLENBQUMsTUFBTSxJQUFJLEtBQUssQ0FBQyxHQUFHLENBQUMsS0FBSyxDQUFDLEVBQUU7QUFDcEUsZ0JBQWdCLE1BQU0sSUFBSUEsV0FBUyxDQUFDLENBQUMsc0JBQXNCLEVBQUUsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUM7QUFDekUsWUFBWSxDQUFDO0FBQ2I7QUFDQSxZQUFZLEtBQUssQ0FBQyxHQUFHLENBQUMsS0FBSyxFQUFFLElBQUksRUFBQztBQUNsQyxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxLQUFLLENBQUMsSUFBSSxLQUFLLElBQUksQ0FBQyxTQUFTLENBQUMsTUFBTSxFQUFFO0FBQ2xELFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxtQkFBbUIsRUFBRSxLQUFLLENBQUMsSUFBSSxDQUFDLElBQUksRUFBRSxJQUFJLENBQUMsU0FBUyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUM7QUFDL0YsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLEtBQUssSUFBSSxDQUFDLEdBQUcsQ0FBQyxFQUFFLENBQUMsR0FBRyxJQUFJLENBQUMsU0FBUyxDQUFDLE1BQU0sRUFBRSxDQUFDLEVBQUUsRUFBRTtBQUN4RCxZQUFZLE1BQU0sRUFBRSxJQUFJLEVBQUUsT0FBTyxFQUFFLEdBQUcsSUFBSSxDQUFDLFNBQVMsQ0FBQyxDQUFDLEVBQUM7QUFDdkQ7QUFDQSxZQUFZLElBQUksSUFBSSxDQUFDLFVBQVUsQ0FBQyxXQUFXLENBQUMsRUFBRTtBQUM5QyxnQkFBZ0IsTUFBTSxJQUFJLEdBQUcsTUFBTSxLQUFLLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxTQUFTLENBQUMsV0FBVyxDQUFDLE1BQU0sQ0FBQyxFQUFFLE9BQU8sRUFBQztBQUM1RjtBQUNBLGdCQUFnQixNQUFNLElBQUksQ0FBQyxPQUFPLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxDQUFDLENBQUMsRUFBRSxFQUFFLEdBQUcsT0FBTyxFQUFFLFFBQVEsRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLE9BQU8sRUFBRSxFQUFDO0FBQ2pHLFlBQVksQ0FBQyxNQUFNO0FBQ25CLGdCQUFnQixNQUFNLFFBQVEsR0FBRyxNQUFNLEtBQUssQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLEtBQUssRUFBRSxJQUFJLEVBQUUsT0FBTyxFQUFDO0FBQzlFO0FBQ0EsZ0JBQWdCLEtBQUssQ0FBQyxHQUFHLENBQUMsQ0FBQyxDQUFDLENBQUMsV0FBVyxDQUFDLFFBQVEsRUFBQztBQUNsRCxZQUFZLENBQUM7QUFDYixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsT0FBTyxRQUFRLENBQUMsT0FBTztBQUMvQixJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksd0JBQXdCLEdBQUc7QUFDL0IsUUFBUSxJQUFJLElBQUksQ0FBQyxlQUFlLEVBQUU7QUFDbEMsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyw4REFBOEQsQ0FBQztBQUMvRixRQUFRLENBQUM7QUFDVCxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksSUFBSSxDQUFDLEtBQUssRUFBRSxRQUFRLEVBQUU7QUFDMUIsUUFBUSxNQUFNLEdBQUcsR0FBRyxHQUFFO0FBQ3RCO0FBQ0EsUUFBUSxJQUFJLEtBQUssR0FBRyxFQUFDO0FBQ3JCLFFBQVEsS0FBSyxNQUFNLElBQUksSUFBSSxLQUFLLElBQUksRUFBRSxFQUFFO0FBQ3hDLFlBQVksTUFBTSxLQUFLLEdBQUcsUUFBUSxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsS0FBSyxFQUFFLElBQUksRUFBRSxLQUFLLEVBQUUsRUFBQztBQUNsRTtBQUNBLFlBQVksSUFBSSxLQUFLLElBQUksSUFBSSxFQUFFO0FBQy9CLGdCQUFnQixHQUFHLENBQUMsSUFBSSxDQUFDLEtBQUssRUFBQztBQUMvQixZQUFZLENBQUM7QUFDYixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsT0FBTyxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQztBQUMzQixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxDQUFDLEtBQUssRUFBRTtBQUNsQixRQUFRLE9BQU8sTUFBTSxDQUFDLElBQUksQ0FBQyxLQUFLLENBQUM7QUFDakMsSUFBSSxDQUFDO0FBQ0w7QUFDQSxDQUFDO0FBQ0Q7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLGVBQWUsR0FBRyx1Q0FBdUMsQ0FBQztBQUNoRTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsTUFBTSxrQkFBa0IsR0FBRyxHQUFHLENBQUM7QUFDL0I7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLFNBQVMsR0FBRztBQUNsQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLEtBQUssRUFBRSxLQUFLO0FBQ2hCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksUUFBUSxFQUFFLFFBQVE7QUFDdEI7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxhQUFhLEVBQUUsS0FBSztBQUN4QjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLGdCQUFnQixFQUFFLEtBQUs7QUFDM0IsRUFBQztBQUNEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsTUFBTSxVQUFVLEdBQUcsSUFBSSxHQUFHLEdBQUU7QUFDNUI7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxNQUFNLGVBQWUsR0FBRyxJQUFJLEdBQUcsR0FBRTtBQUNqQztBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLE1BQU0sbUJBQW1CLEdBQUcsSUFBSSxHQUFHLEdBQUU7QUFDckM7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDSyxNQUFDLEtBQUssR0FBRztBQUNkO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksS0FBSyxDQUFDLFFBQVEsRUFBRTtBQUNwQixRQUFRLE1BQU0sQ0FBQyxNQUFNLENBQUMsU0FBUyxFQUFFLFFBQVEsQ0FBQyxDQUFDO0FBQzNDLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLE1BQU0sTUFBTSxDQUFDLElBQUksRUFBRSxLQUFLLEVBQUU7QUFDOUI7QUFDQSxRQUFRLElBQUksT0FBTyxJQUFJLEtBQUssUUFBUSxFQUFFO0FBQ3RDLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxxQ0FBcUMsQ0FBQztBQUN0RSxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxHQUFHLElBQUksQ0FBQyxJQUFJLEdBQUU7QUFDMUI7QUFDQSxRQUFRLElBQUksQ0FBQyxJQUFJLEVBQUU7QUFDbkIsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLGtDQUFrQyxDQUFDO0FBQ25FLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLElBQUksQ0FBQyxNQUFNLEdBQUcsa0JBQWtCLEVBQUU7QUFDOUMsWUFBWSxNQUFNLElBQUksVUFBVSxDQUFDLENBQUMsNkJBQTZCLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxHQUFHLEVBQUUsa0JBQWtCLENBQUMsRUFBRSxDQUFDLENBQUM7QUFDekcsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksQ0FBQyxlQUFlLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxFQUFFO0FBQ3pDLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxpRkFBaUYsQ0FBQztBQUNsSCxRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSSxRQUFPO0FBQ25CO0FBQ0EsUUFBUSxRQUFRLE9BQU8sR0FBRyxtQkFBbUIsQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLEdBQUc7QUFDMUQsWUFBWSxJQUFJO0FBQ2hCLGdCQUFnQixNQUFNLFFBQU87QUFDN0IsWUFBWSxDQUFDLENBQUMsTUFBTSxDQUFDLENBQUM7QUFDdEIsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE9BQU8sR0FBRyxPQUFPLENBQUMsT0FBTyxFQUFFO0FBQ25DLGFBQWEsSUFBSSxDQUFDLE1BQU0sV0FBVyxDQUFDLElBQUksRUFBRSxLQUFLLENBQUMsQ0FBQztBQUNqRCxhQUFhLE9BQU8sQ0FBQyxNQUFNLG1CQUFtQixDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsRUFBQztBQUM1RDtBQUNBLFFBQVEsbUJBQW1CLENBQUMsR0FBRyxDQUFDLElBQUksRUFBRSxPQUFPLEVBQUM7QUFDOUM7QUFDQSxRQUFRLE9BQU8sT0FBTztBQUN0QixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxNQUFNLENBQUMsSUFBSSxFQUFFLE9BQU8sR0FBRyxFQUFFLEVBQUU7QUFDckMsUUFBUSxJQUFJLE9BQU8sSUFBSSxLQUFLLFFBQVEsSUFBSSxFQUFFLElBQUksR0FBRyxJQUFJLENBQUMsSUFBSSxFQUFFLENBQUMsRUFBRTtBQUMvRCxZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsK0NBQStDLENBQUM7QUFDaEYsUUFBUSxDQUFDO0FBQ1QsUUFBUSxJQUFJLElBQUksR0FBRyxNQUFNLFdBQVcsQ0FBQyxJQUFJLEVBQUM7QUFDMUMsUUFBUSxJQUFJLENBQUMsSUFBSSxFQUFFO0FBQ25CLFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxNQUFNLEVBQUUsSUFBSSxDQUFDLGlCQUFpQixDQUFDLEVBQUUsRUFBRSxJQUFJLEVBQUVBLFdBQVMsQ0FBQyxVQUFVLEVBQUUsQ0FBQztBQUNqRyxRQUFRLENBQUM7QUFDVCxRQUFRLE9BQU8sSUFBSSxJQUFJLENBQUMsT0FBTyxDQUFDO0FBQ2hDLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLE9BQU8sQ0FBQyxJQUFJLEVBQUUsTUFBTSxFQUFFLE9BQU8sRUFBRTtBQUN6QyxRQUFRLE9BQU8sQ0FBQyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFFLE9BQU8sQ0FBQyxFQUFFLE9BQU8sQ0FBQyxNQUFNLEVBQUUsT0FBTyxDQUFDLENBQUM7QUFDM0UsSUFBSSxDQUFDO0FBQ0w7QUFDQSxFQUFDO0FBQ0Q7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLGVBQWUsV0FBVyxDQUFDLElBQUksRUFBRTtBQUNqQyxJQUFJLE1BQU0sSUFBSSxHQUFHLFVBQVUsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQ3JDLElBQUksSUFBSSxJQUFJLEVBQUU7QUFDZCxRQUFRLE9BQU8sSUFBSTtBQUNuQixJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksSUFBSSxRQUFPO0FBQ2Y7QUFDQSxJQUFJLE9BQU8sR0FBRyxtQkFBbUIsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFDO0FBQzNDLElBQUksSUFBSSxPQUFPLEVBQUU7QUFDakIsUUFBUSxPQUFPLE9BQU87QUFDdEIsSUFBSSxDQUFDO0FBQ0w7QUFDQSxJQUFJLE9BQU8sR0FBRyxlQUFlLENBQUMsR0FBRyxDQUFDLElBQUksRUFBQztBQUN2QyxJQUFJLElBQUksT0FBTyxFQUFFO0FBQ2pCLFFBQVEsT0FBTyxPQUFPO0FBQ3RCLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxPQUFPLEdBQUcsT0FBTyxDQUFDLE9BQU8sRUFBRTtBQUMvQixTQUFTLElBQUksQ0FBQyxNQUFNLFdBQVcsQ0FBQyxJQUFJLENBQUMsQ0FBQztBQUN0QyxTQUFTLE9BQU8sQ0FBQyxNQUFNLGVBQWUsQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUM7QUFDcEQ7QUFDQSxJQUFJLGVBQWUsQ0FBQyxHQUFHLENBQUMsSUFBSSxFQUFFLE9BQU8sRUFBQztBQUN0QztBQUNBLElBQUksT0FBTyxPQUFPO0FBQ2xCLENBQUM7QUFDRDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsZUFBZSxXQUFXLENBQUMsSUFBSSxFQUFFO0FBQ2pDO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksTUFBTSxNQUFNLEdBQUcsR0FBRTtBQUNyQjtBQUNBLElBQUksS0FBSyxNQUFNLElBQUksSUFBSTtBQUN2QixZQUFZLENBQUMsRUFBRSxTQUFTLENBQUMsUUFBUSxDQUFDLENBQUMsRUFBRSxJQUFJLENBQUMsR0FBRyxDQUFDO0FBQzlDLFlBQVksQ0FBQyxFQUFFLFNBQVMsQ0FBQyxRQUFRLENBQUMsQ0FBQyxFQUFFLElBQUksQ0FBQyxTQUFTLENBQUMsQ0FBQyxFQUFFO0FBQ3ZEO0FBQ0EsUUFBUSxJQUFJLE1BQUs7QUFDakI7QUFDQSxRQUFRLElBQUk7QUFDWixZQUFZLENBQUMsRUFBRSxPQUFPLEVBQUUsS0FBSyxFQUFFLEdBQUcsTUFBTSxPQUFPLElBQUksQ0FBQyxFQUFDO0FBQ3JELFFBQVEsQ0FBQyxDQUFDLE9BQU8sS0FBSyxFQUFFO0FBQ3hCLFlBQVksTUFBTSxDQUFDLElBQUksQ0FBQyxJQUFJQSxXQUFTLENBQUMsQ0FBQyx1QkFBdUIsRUFBRSxJQUFJLENBQUMsUUFBUSxFQUFFLElBQUksQ0FBQyxFQUFFLENBQUMsRUFBRTtBQUN6RixnQkFBZ0IsSUFBSSxFQUFFQSxXQUFTLENBQUMsVUFBVTtBQUMxQyxnQkFBZ0IsS0FBSztBQUNyQixhQUFhLENBQUMsRUFBQztBQUNmLFlBQVksUUFBUTtBQUNwQixRQUFRLENBQUM7QUFDVDtBQUNBO0FBQ0EsUUFBUSxJQUFJLEtBQUssS0FBSyxJQUFJLElBQUksT0FBTyxLQUFLLEtBQUssUUFBUSxFQUFFO0FBQ3pELFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxjQUFjLEVBQUUsSUFBSSxDQUFDLE1BQU0sRUFBRSxJQUFJLENBQUMsb0NBQW9DLENBQUMsRUFBRTtBQUMxRyxnQkFBZ0IsSUFBSSxFQUFFQSxXQUFTLENBQUMsVUFBVTtBQUMxQyxhQUFhLENBQUM7QUFDZCxRQUFRLENBQUM7QUFDVDtBQUNBO0FBQ0EsUUFBUSxPQUFPLEtBQUssQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFFLEtBQUssQ0FBQztBQUN4QyxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyw4QkFBOEIsRUFBRSxJQUFJLENBQUMsU0FBUyxDQUFDLEVBQUU7QUFDMUUsUUFBUSxJQUFJLEVBQUVBLFdBQVMsQ0FBQyxVQUFVO0FBQ2xDLFFBQVEsS0FBSyxFQUFFLE1BQU07QUFDckIsS0FBSyxDQUFDO0FBQ04sQ0FBQztBQUNEO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxlQUFlLFdBQVcsQ0FBQyxJQUFJLEVBQUUsS0FBSyxFQUFFO0FBQ3hDO0FBQ0E7QUFDQSxJQUFJLElBQUksVUFBVSxDQUFDLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRTtBQUM5QixRQUFRLE1BQU0sSUFBSUEsV0FBUyxDQUFDLENBQUMsTUFBTSxFQUFFLElBQUksQ0FBQyxxQkFBcUIsQ0FBQyxFQUFFO0FBQ2xFLFlBQVksSUFBSSxFQUFFQSxXQUFTLENBQUMsY0FBYztBQUMxQyxTQUFTLENBQUM7QUFDVixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxJQUFJLEtBQUssS0FBSyxJQUFJLElBQUksT0FBTyxLQUFLLEtBQUssUUFBUSxFQUFFO0FBQ3JELFFBQVEsTUFBTSxJQUFJLFNBQVMsQ0FBQyxxQ0FBcUMsQ0FBQztBQUNsRSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxJQUFJLFFBQVEsR0FBRyxLQUFJO0FBQ3ZCO0FBQ0EsSUFBSSxJQUFJLEtBQUssQ0FBQyxPQUFPLElBQUksSUFBSSxFQUFFO0FBQy9CLFFBQVEsSUFBSSxHQUFHLEdBQUcsS0FBSyxDQUFDLFFBQU87QUFDL0I7QUFDQSxRQUFRLElBQUksT0FBTyxHQUFHLEtBQUssUUFBUSxFQUFFO0FBQ3JDLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxDQUFDLGlDQUFpQyxDQUFDLENBQUM7QUFDcEUsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLEdBQUcsR0FBRyxHQUFHLENBQUMsSUFBSSxHQUFFO0FBQ3hCO0FBQ0EsUUFBUSxJQUFJLENBQUMsR0FBRyxFQUFFO0FBQ2xCLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxDQUFDLDhCQUE4QixDQUFDLENBQUM7QUFDakUsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksR0FBRyxLQUFLLElBQUksRUFBRTtBQUMxQixZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsK0NBQStDLENBQUM7QUFDaEYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUk7QUFDWixZQUFZLFFBQVEsR0FBRyxNQUFNLFdBQVcsQ0FBQyxHQUFHLEVBQUM7QUFDN0MsUUFBUSxDQUFDLENBQUMsT0FBTyxLQUFLLEVBQUU7QUFDeEIsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLDBCQUEwQixFQUFFLEdBQUcsQ0FBQyxZQUFZLEVBQUUsSUFBSSxDQUFDLEVBQUUsQ0FBQyxFQUFFO0FBQ3pGLGdCQUFnQixJQUFJLEVBQUVBLFdBQVMsQ0FBQyxVQUFVO0FBQzFDLGdCQUFnQixLQUFLO0FBQ3JCLGFBQWEsQ0FBQztBQUNkLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLENBQUMsUUFBUSxFQUFFO0FBQ3ZCLFlBQVksTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyx1QkFBdUIsRUFBRSxHQUFHLENBQUMsY0FBYyxDQUFDLEVBQUU7QUFDL0UsZ0JBQWdCLElBQUksRUFBRUEsV0FBUyxDQUFDLFVBQVU7QUFDMUMsYUFBYSxDQUFDO0FBQ2QsUUFBUSxDQUFDO0FBQ1QsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksTUFBTSxNQUFNLEdBQUcsTUFBTSxDQUFDLGNBQWMsQ0FBQyxLQUFLLEVBQUM7QUFDL0M7QUFDQSxJQUFJLElBQUksTUFBTSxLQUFLLE1BQU0sQ0FBQyxTQUFTLElBQUksTUFBTSxLQUFLLFFBQVEsQ0FBQyxTQUFTLEVBQUU7QUFDdEUsUUFBUSxNQUFNLElBQUksU0FBUyxDQUFDLHVGQUF1RixDQUFDO0FBQ3BILElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLE1BQU0sQ0FBQyxHQUFHLGNBQWMsUUFBUSxDQUFDLEdBQUU7QUFDdkM7QUFDQTtBQUNBLElBQUksTUFBTSxDQUFDLGNBQWMsQ0FBQyxLQUFLLEVBQUUsUUFBUSxDQUFDLFNBQVMsRUFBQztBQUNwRDtBQUNBO0FBQ0EsSUFBSSxNQUFNLElBQUksR0FBRyxNQUFNLENBQUMseUJBQXlCLENBQUMsS0FBSyxFQUFDO0FBQ3hELElBQUksT0FBTyxJQUFJLENBQUMsWUFBVztBQUMzQixJQUFJLE9BQU8sSUFBSSxDQUFDLFFBQU87QUFDdkIsSUFBSSxPQUFPLElBQUksQ0FBQyxPQUFNO0FBQ3RCO0FBQ0E7QUFDQSxJQUFJLE1BQU0sQ0FBQyxnQkFBZ0IsQ0FBQyxDQUFDLENBQUMsU0FBUyxFQUFFLElBQUksRUFBQztBQUM5QztBQUNBO0FBQ0EsSUFBSSxNQUFNLENBQUMsY0FBYyxDQUFDLENBQUMsRUFBRSxNQUFNLEVBQUU7QUFDckMsUUFBUSxLQUFLLEVBQUUsSUFBSTtBQUNuQixRQUFRLFlBQVksRUFBRSxJQUFJO0FBQzFCLEtBQUssRUFBQztBQUNOO0FBQ0E7QUFDQSxJQUFJLE1BQU0saUJBQWlCLENBQUMsSUFBSSxFQUFFLEtBQUssQ0FBQyxNQUFNLEVBQUM7QUFDL0M7QUFDQTtBQUNBLElBQUksVUFBVSxDQUFDLEdBQUcsQ0FBQyxJQUFJLEVBQUUsQ0FBQyxFQUFDO0FBQzNCO0FBQ0E7QUFDQSxJQUFJLE9BQU8sQ0FBQztBQUNaLENBQUM7QUFDRDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsZUFBZSxpQkFBaUIsQ0FBQyxJQUFJLEVBQUUsTUFBTSxFQUFFO0FBQy9DO0FBQ0EsSUFBSSxJQUFJLE9BQU8sTUFBTSxLQUFLLFVBQVUsRUFBRTtBQUN0QyxRQUFRLE1BQU0sR0FBRyxNQUFNLE1BQU0sR0FBRTtBQUMvQixJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksSUFBSSxNQUFNLFlBQVksZ0JBQWdCLEVBQUU7QUFDNUMsUUFBUSxRQUFRLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxNQUFNLEVBQUM7QUFDekMsUUFBUSxNQUFNO0FBQ2QsSUFBSSxDQUFDO0FBQ0w7QUFDQSxJQUFJLElBQUksTUFBTSxZQUFZLGFBQWEsRUFBRTtBQUN6QyxRQUFRLElBQUksQ0FBQyxRQUFRLENBQUMsa0JBQWtCLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxFQUFFO0FBQzNELFlBQVksUUFBUSxDQUFDLGtCQUFrQixHQUFHLENBQUMsR0FBRyxRQUFRLENBQUMsa0JBQWtCLEVBQUUsTUFBTSxFQUFDO0FBQ2xGLFFBQVEsQ0FBQztBQUNULFFBQVEsTUFBTTtBQUNkLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQTtBQUNBLElBQUksSUFBSSxNQUFNLElBQUksSUFBSSxJQUFJLENBQUMsU0FBUyxDQUFDLGFBQWEsRUFBRTtBQUNwRDtBQUNBO0FBQ0E7QUFDQSxRQUFRLE1BQU0sSUFBSSxHQUFHLENBQUMsRUFBRSxTQUFTLENBQUMsUUFBUSxDQUFDLENBQUMsRUFBRSxJQUFJLENBQUMsQ0FBQyxFQUFFLElBQUksQ0FBQyxpQkFBaUIsQ0FBQyxJQUFJLEVBQUM7QUFDbEY7QUFDQSxRQUFRLElBQUksSUFBRztBQUNmO0FBQ0EsUUFBUSxJQUFJO0FBQ1osWUFBWSxHQUFHLEdBQUcsTUFBTSxLQUFLLENBQUMsSUFBSSxFQUFDO0FBQ25DO0FBQ0EsWUFBWSxJQUFJLEdBQUcsQ0FBQyxFQUFFLEVBQUU7QUFDeEIsZ0JBQWdCLE1BQU0sR0FBRyxNQUFNLEdBQUcsQ0FBQyxJQUFJLEdBQUU7QUFDekMsWUFBWSxDQUFDO0FBQ2IsUUFBUSxDQUFDLENBQUMsT0FBTyxHQUFHLEVBQUU7QUFDdEIsWUFBWSxNQUFNLElBQUlBLFdBQVMsQ0FBQyxDQUFDLGlDQUFpQyxFQUFFLElBQUksQ0FBQyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLENBQUMsT0FBTyxDQUFDLENBQUMsRUFBRTtBQUM1RyxnQkFBZ0IsSUFBSSxFQUFFQSxXQUFTLENBQUMsVUFBVTtBQUMxQyxnQkFBZ0IsS0FBSyxFQUFFLEdBQUc7QUFDMUIsYUFBYSxDQUFDO0FBQ2QsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUksQ0FBQyxHQUFHLENBQUMsRUFBRSxFQUFFO0FBQ3JCLFlBQVksSUFBSSxHQUFHLENBQUMsTUFBTSxLQUFLLEdBQUcsSUFBSSxHQUFHLENBQUMsTUFBTSxLQUFLLEdBQUcsRUFBRTtBQUMxRCxnQkFBZ0IsTUFBTSxJQUFJQSxXQUFTLENBQUMsQ0FBQyxnQ0FBZ0MsRUFBRSxJQUFJLENBQUMsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxDQUFDLFVBQVUsQ0FBQyxFQUFFLEVBQUUsR0FBRyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRTtBQUNsSSxvQkFBb0IsSUFBSSxFQUFFQSxXQUFTLENBQUMsVUFBVTtBQUM5QyxpQkFBaUIsQ0FBQztBQUNsQixZQUFZLENBQUM7QUFDYjtBQUNBLFlBQVksSUFBSSxTQUFTLENBQUMsS0FBSyxFQUFFO0FBQ2pDLGdCQUFnQixPQUFPLENBQUMsSUFBSSxDQUFDLENBQUMsMEJBQTBCLEVBQUUsSUFBSSxDQUFDLE1BQU0sRUFBRSxJQUFJLENBQUMsRUFBRSxDQUFDLEVBQUM7QUFDaEYsWUFBWSxDQUFDO0FBQ2IsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksSUFBSSxNQUFNLElBQUksSUFBSSxFQUFFO0FBQ3hCLFFBQVEsTUFBTTtBQUNkLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxJQUFJLE9BQU8sTUFBTSxLQUFLLFFBQVEsRUFBRTtBQUNwQyxRQUFRLE1BQU0sSUFBSSxTQUFTLENBQUMsQ0FBQyx5QkFBeUIsRUFBRSxJQUFJLENBQUMsc0RBQXNELENBQUMsQ0FBQztBQUNySCxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksTUFBTSxHQUFHLE1BQU0sQ0FBQyxJQUFJLEdBQUU7QUFDMUI7QUFDQSxJQUFJLElBQUksQ0FBQyxNQUFNLEVBQUU7QUFDakIsUUFBUSxNQUFNO0FBQ2QsSUFBSSxDQUFDO0FBQ0w7QUFDQSxJQUFJLElBQUksQ0FBQyxhQUFhLEVBQUU7QUFDeEIsUUFBUSxhQUFhLEdBQUcsUUFBUSxDQUFDLGFBQWEsQ0FBQyxPQUFPLENBQUMsQ0FBQztBQUN4RCxRQUFRLGFBQWEsQ0FBQyxFQUFFLEdBQUcsY0FBYyxDQUFDO0FBQzFDLFFBQVEsYUFBYSxDQUFDLFlBQVksQ0FBQyxhQUFhLEVBQUUsT0FBTyxDQUFDLENBQUM7QUFDM0QsUUFBUSxRQUFRLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxhQUFhLENBQUMsQ0FBQztBQUNqRCxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksYUFBYSxDQUFDLFdBQVcsSUFBSSxDQUFDLEtBQUssRUFBRSxJQUFJLENBQUMsS0FBSyxFQUFFLE1BQU0sQ0FBQyxFQUFFLENBQUMsQ0FBQztBQUNoRSxDQUFDO0FBQ0Q7QUFDQTtBQUNBLElBQUksTUFBTSxFQUFFO0FBQ1osSUFBSSxNQUFNLENBQUMsS0FBSyxHQUFHLE1BQUs7QUFDeEI7O0FDNTRDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLEtBQUssQ0FBQyxNQUFNLENBQUMsTUFBTSxFQUFFO0FBQ3JCO0FBQ0E7QUFDQSxJQUFJLE1BQU0sQ0FBQyxPQUFPLEVBQUU7QUFDcEI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLFNBQVMsQ0FBQztBQUNwQjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBLENBQUMsRUFBQztBQUNGO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLEtBQUssQ0FBQyxNQUFNLENBQUMsVUFBVSxFQUFFO0FBQ3pCO0FBQ0E7QUFDQSxJQUFJLE9BQU8sRUFBRSxNQUFNO0FBQ25CO0FBQ0E7QUFDQSxJQUFJLE1BQU0sU0FBUyxDQUFDO0FBQ3BCO0FBQ0EsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBLElBQUksTUFBTSxDQUFDLE9BQU8sRUFBRTtBQUNwQixRQUFRLEtBQUssQ0FBQyxNQUFNLENBQUMsT0FBTyxFQUFDO0FBQzdCO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxRQUFRLElBQUksQ0FBQyxNQUFNLEdBQUcsT0FBTyxDQUFDLE1BQU0sSUFBSSxHQUFFO0FBQzFDO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxRQUFRLElBQUksQ0FBQyxLQUFLLEdBQUcsR0FBRTtBQUN2QixJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxHQUFHLEVBQUUsT0FBTyxFQUFFO0FBQy9CLFFBQVEsZUFBZSxDQUFDO0FBQ3hCO0FBQ0EsUUFBUSxDQUFDO0FBQ1QsSUFBSSxDQUFDO0FBQ0w7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBSSxNQUFNLElBQUksQ0FBQyxJQUFJLEVBQUUsT0FBTyxHQUFHLEVBQUUsRUFBRTtBQUNuQyxRQUFRLE9BQU8sQ0FBQyxHQUFHLENBQUMsQ0FBQyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsQ0FBQyxFQUFFLE9BQU8sRUFBQztBQUNsRDtBQUNBLFFBQVEsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsQ0FBQyxJQUFJLENBQUMsQ0FBQyxJQUFJLEtBQUssSUFBSSxFQUFDO0FBQzVELFFBQVEsSUFBSSxDQUFDLEtBQUssRUFBRTtBQUNwQixZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsQ0FBQyxpQkFBaUIsRUFBRSxJQUFJLENBQUMsQ0FBQyxDQUFDO0FBQzNELFFBQVEsQ0FBQztBQUNUO0FBQ0E7QUFDQSxRQUFRLElBQUksS0FBSTtBQUNoQjtBQUNBLFFBQVEsSUFBSTtBQUNaLFlBQVksSUFBSSxHQUFHLE1BQU0sS0FBSyxDQUFDLE1BQU0sQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLEVBQUUsR0FBRyxPQUFPLEVBQUUsRUFBQztBQUNqRSxRQUFRLENBQUMsQ0FBQyxPQUFPLEtBQUssRUFBRTtBQUN4QixZQUFZLE1BQU0sSUFBSSxTQUFTLENBQUMsQ0FBQyxzQkFBc0IsRUFBRSxLQUFLLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxFQUFFLEVBQUUsS0FBSyxFQUFFLENBQUM7QUFDbEYsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLElBQUk7QUFDWixZQUFZLE1BQU0sSUFBSSxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLEVBQUUsR0FBRyxPQUFPLEVBQUUsTUFBTSxFQUFFLElBQUksRUFBRSxFQUFDO0FBQ3ZFLFFBQVEsQ0FBQyxDQUFDLE9BQU8sS0FBSyxFQUFFO0FBQ3hCLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxDQUFDLHdCQUF3QixFQUFFLEtBQUssQ0FBQyxJQUFJLENBQUMsVUFBVSxFQUFFLElBQUksQ0FBQyxDQUFDLENBQUMsRUFBRSxFQUFFLEtBQUssRUFBRSxDQUFDO0FBQ3JHLFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxNQUFNLFdBQVcsR0FBRyxJQUFJLENBQUMsS0FBSyxDQUFDLEVBQUUsQ0FBQyxFQUFFLEVBQUM7QUFDN0M7QUFDQSxRQUFRLFdBQVcsQ0FBQyxNQUFNLENBQUMsS0FBSyxFQUFFLEVBQUUsTUFBTSxFQUFFLElBQUksRUFBRSxFQUFDO0FBQ25EO0FBQ0EsUUFBUSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksRUFBQztBQUN6QjtBQUNBLFFBQVEsSUFBSSxDQUFDLEtBQUssQ0FBQyxJQUFJLENBQUM7QUFDeEIsWUFBWSxJQUFJLEVBQUUsSUFBSTtBQUN0QixTQUFTLEVBQUM7QUFDVjtBQUNBLFFBQVEsTUFBTTtBQUNkLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxNQUFNLElBQUksR0FBRztBQUNqQixRQUFRLElBQUksSUFBSSxDQUFDLEtBQUssQ0FBQyxNQUFNLEdBQUcsQ0FBQyxFQUFFO0FBQ25DLFlBQXlCLElBQUksQ0FBQyxLQUFLLENBQUMsR0FBRyxHQUFFO0FBQ3pDLFlBQXlCLElBQUksQ0FBQyxLQUFLLENBQUMsRUFBRSxDQUFDLEVBQUUsRUFBQztBQUMxQztBQUNBLFFBQVEsQ0FBQztBQUNULElBQUksQ0FBQztBQUNMO0FBQ0EsQ0FBQzs7OzsiLCJ4X2dvb2dsZV9pZ25vcmVMaXN0IjpbMV19
