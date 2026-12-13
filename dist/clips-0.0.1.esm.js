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
 * Tracks pending hide operations by element.
 * @type {WeakMap<HTMLElement, Object>}
 */
const hidingElements = new WeakMap();

/**
 * Registers a pending hide operation and returns its completion promise.
 * @param {HTMLElement} el The element being hidden.
 * @param {Object} options The hide options.
 * @param {boolean} [options.remove=false] Whether to remove the element from the DOM after hiding it.
 * @param {string} [options.pseudo] The pseudo-element whose visibility transition is monitored.
 * @returns {Promise<boolean|undefined>} Resolves to true when hiding completes, or to undefined if the pending 
 * operation is canceled.
 */
function waitForHide(el, options) {
    const pending = {
        el,
        remove: options.remove,
        pseudo: (options.pseudo || '').replace(/^:(?!:)/, '::'),
        done(apply) {
            hidingElements.delete(el);
            if (apply) {
                applyHide(this.el, { remove: this.remove });
            }
            this.resolve(apply);
        }
    };
    pending.promise = new Promise(resolve =>  {
        pending.resolve = resolve;
    });
    hidingElements.set(el, pending);
    return pending.promise
}

/**
 * Completes the hide operation by setting the hidden attribute and optionally removing the element from the DOM.
 * @param {HTMLElement} el The element to hide.
 * @param {Object} options The hide options.
 * @param {boolean} [options.remove=false] Whether to remove the element from the DOM.
 * @returns {Promise<boolean>} A promise that resolves to true after hiding completes.
 */
function applyHide(el, options) {
    el.hidden = true;
    if (options.remove) {
        el.remove();
    }    
    return Promise.resolve(true)
}

/**
 * Completes a pending hide operation when a matching visibility transition ends or is canceled and the computed 
 * visibility is hidden.
 * @param {TransitionEvent} event A transitionend or transitioncancel event.
 */
function checkTransition(event) {
    const pending = hidingElements.get(event.target);
    if (pending && event.propertyName === 'visibility' && (event.pseudoElement || '') === pending.pseudo &&
            pending.el.classList.contains('is-hidden') && 
            window.getComputedStyle(pending.el, pending.pseudo || null).visibility === 'hidden') {
        pending.done(true);
    }
}

document.addEventListener('transitionend', checkTransition, true);
document.addEventListener('transitioncancel', checkTransition, true);


/**
 * Returns the effect name from the first class with the "fx-" prefix. Skips modifier classes with the "fx--" prefix.
 * @param {Element} el The element whose classes are inspected.
 * @returns {string|null} The effect name, or null if no effect class is present.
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
 * Shows, hides, or toggles an element by updating its "is-hidden" class. When hiding, sets the hidden attribute after 
 * any monitored visibility transition.
 * @param {HTMLElement} el The element to show or hide.
 * @param {boolean|Object|null} [show] True to show, false to hide, or an options object. If omitted or null, toggles 
 * the current "is-hidden" state.
 * @param {Object} [options] Options used when passing the desired state separately.
 * @param {boolean} [options.show] The desired state when passing the options object as the second argument.
 * @param {string} [options.transition] The effect to apply. Defaults to the current effect. Pass "none" or "custom" to 
 * clear the named effect without adding another.
 * @param {boolean} [options.reverse=false] Whether to apply the "fx--reverse" modifier.
 * @param {boolean} [options.remove=false] Whether to remove the element from the DOM after hiding it. An explicit value
 * updates this option if a hide operation is already pending.
 * @param {string} [options.pseudo] The pseudo-element whose visibility transition is monitored, such as "::before" or 
 * "::after". Defaults to monitoring the element itself.
 * @returns {Promise<boolean|undefined>} Resolves to true once the element is shown or hiding completes, or to undefined
 * if a pending hide operation is canceled. A show request resolves as soon as the visible state is applied.
 */
ui.toggle = function (el, show, options) {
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
    }

    // Se comprueba si el elemento se está ocultando.
    const pending = hidingElements.get(el);
    if (pending) {
        if (!show) {
            if (options.remove !== undefined) {
                pending.remove = options.remove;
            }
            return pending.promise
        }
        pending.done();
    }

    // Si el elemento ya está oculto, todavía se puede retirar el elemento.
    if (!show && isHidden) {
        return applyHide(el, options)
    }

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
    el.classList.toggle('fx--reverse', !!options.reverse);

    // Se retira el atributo "hidden" para visualizar el elemento.
    if (show && el.hidden) {
        el.hidden = false;
    }

    // Se fuerza el reflow en cualquier caso.
    ui.reflow(el);

    // Se añade o elimina la clase "is-hidden" según corresponda.
    el.classList.toggle('is-hidden', !show);

    // En caso de visualización, concluye el proceso.
    if (show) {
        return Promise.resolve(true)
    }

    // En caso de ocultación, se comprueba que haya una transición definida sobre "visiblity" y el elemento siga visible.
    const pseudo = (options.pseudo || '').replace(/^:(?!:)/, '::');
    const cs = window.getComputedStyle(el, pseudo || null);
    if (cs.visibility === 'visible' && 
            cs.transitionProperty.split(',').some(property => ['all', 'visibility'].includes(property.trim()))) {
        return waitForHide(el, options)
    }

    // En caso contrario, se completa directamente la ocultación.
    return applyHide(el, options)
};

/**
 * Returns the element's visibility state as tracked by the "is-hidden" class.
 * @param {Element} el The element to check.
 * @returns {boolean} True if the element lacks the "is-hidden" class.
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

        const currentEntry = this.stack.at(-1);
        if (currentEntry) {
            currentEntry.view.toggle(false, { remove: true });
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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuZXNtLmpzIiwic291cmNlcyI6WyIuLi91dGlsL2VzY2FwZS5qcyIsIi4uLy4uL3VpLWtpdC9kaXN0L3VpLWtpdC5tanMiLCIuLi9jbGlwcy5qcyIsIi4uL2FkZC1vbnMvdmlld3MuanMiXSwic291cmNlc0NvbnRlbnQiOlsiY29uc3QgSFRNTF9FU0NBUEVTID0ge1xyXG4gICAgJyYnOiAnJmFtcDsnLFxyXG4gICAgJzwnOiAnJmx0OycsXHJcbiAgICAnPic6ICcmZ3Q7JyxcclxuICAgICdcIic6ICcmcXVvdDsnLFxyXG4gICAgXCInXCI6ICcmIzM5OydcclxufTtcclxuXHJcbmV4cG9ydCBkZWZhdWx0IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEVzY2FwYSBsb3MgY2FyYWN0ZXJlcyBlc3BlY2lhbGVzIGVuIEhUTUwuXHJcbiAgICAgKiBAcGFyYW0geyp9IHggVmFsb3IgZXNwZWNpZmljYWRvLiBcclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENhZGVuYSBlc2NhcGFkYS5cclxuICAgICAqL1xyXG4gICAgaHRtbDogKHgpID0+IFN0cmluZyh4KS5yZXBsYWNlKC9bJjw+XCInXS9nLCAoY2gpID0+IEhUTUxfRVNDQVBFU1tjaF0pLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRXNjYXBhIGxvcyBjYXJhY3RlcmVzIGVzcGVjaWFsZXMgZW4gbGl0ZXJhbGVzIGRlIHBsYW50aWxsYS5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBzdHIgQ2FkZW5hIGVzcGVjaWZpY2FkYS4gXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBDYWRlbmEgZXNjYXBhZGEuXHJcbiAgICAgKi9cclxuICAgIGxpdGVyYWw6IChzdHIpID0+IHN0clxyXG4gICAgICAgIC5yZXBsYWNlKC9cXFxcL2csIFwiXFxcXFxcXFxcIilcclxuICAgICAgICAucmVwbGFjZSgvYC9nLCBcIlxcXFxgXCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcJFxcey9nLCBcIlxcXFwke1wiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9cXHIvZywgXCJcXFxcclwiKVxyXG5cclxufTsiLCJ2YXIgdWkgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBGb3JjZXMgYSBzeW5jaHJvbm91cyByZWZsb3cgZm9yIHRoZSBzcGVjaWZpZWQgZWxlbWVudHMuXHJcbiAgICAgKiBAcGFyYW0gey4uLkVsZW1lbnR9IGVsZW1lbnRzIEVsZW1lbnRzIHdob3NlIGxheW91dCBzaG91bGQgYmUgZmx1c2hlZC5cclxuICAgICAqL1xyXG4gICAgcmVmbG93OiBmdW5jdGlvbiguLi5lbGVtZW50cykge1xyXG4gICAgICAgIGZvciAoY29uc3QgZWwgb2YgZWxlbWVudHMpIHtcclxuICAgICAgICAgICAgdm9pZCAoZWwub2Zmc2V0V2lkdGggKyBlbC5vZmZzZXRIZWlnaHQpO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbn07XG5cbi8qKlxyXG4gKiBUcmFja3MgcGVuZGluZyBoaWRlIG9wZXJhdGlvbnMgYnkgZWxlbWVudC5cclxuICogQHR5cGUge1dlYWtNYXA8SFRNTEVsZW1lbnQsIE9iamVjdD59XHJcbiAqL1xyXG5jb25zdCBoaWRpbmdFbGVtZW50cyA9IG5ldyBXZWFrTWFwKCk7XHJcblxyXG4vKipcclxuICogUmVnaXN0ZXJzIGEgcGVuZGluZyBoaWRlIG9wZXJhdGlvbiBhbmQgcmV0dXJucyBpdHMgY29tcGxldGlvbiBwcm9taXNlLlxyXG4gKiBAcGFyYW0ge0hUTUxFbGVtZW50fSBlbCBUaGUgZWxlbWVudCBiZWluZyBoaWRkZW4uXHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIFRoZSBoaWRlIG9wdGlvbnMuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMucmVtb3ZlPWZhbHNlXSBXaGV0aGVyIHRvIHJlbW92ZSB0aGUgZWxlbWVudCBmcm9tIHRoZSBET00gYWZ0ZXIgaGlkaW5nIGl0LlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gW29wdGlvbnMucHNldWRvXSBUaGUgcHNldWRvLWVsZW1lbnQgd2hvc2UgdmlzaWJpbGl0eSB0cmFuc2l0aW9uIGlzIG1vbml0b3JlZC5cclxuICogQHJldHVybnMge1Byb21pc2U8Ym9vbGVhbnx1bmRlZmluZWQ+fSBSZXNvbHZlcyB0byB0cnVlIHdoZW4gaGlkaW5nIGNvbXBsZXRlcywgb3IgdG8gdW5kZWZpbmVkIGlmIHRoZSBwZW5kaW5nIFxyXG4gKiBvcGVyYXRpb24gaXMgY2FuY2VsZWQuXHJcbiAqL1xyXG5mdW5jdGlvbiB3YWl0Rm9ySGlkZShlbCwgb3B0aW9ucykge1xyXG4gICAgY29uc3QgcGVuZGluZyA9IHtcclxuICAgICAgICBlbCxcclxuICAgICAgICByZW1vdmU6IG9wdGlvbnMucmVtb3ZlLFxyXG4gICAgICAgIHBzZXVkbzogKG9wdGlvbnMucHNldWRvIHx8ICcnKS5yZXBsYWNlKC9eOig/ITopLywgJzo6JyksXHJcbiAgICAgICAgZG9uZShhcHBseSkge1xyXG4gICAgICAgICAgICBoaWRpbmdFbGVtZW50cy5kZWxldGUoZWwpO1xyXG4gICAgICAgICAgICBpZiAoYXBwbHkpIHtcclxuICAgICAgICAgICAgICAgIGFwcGx5SGlkZSh0aGlzLmVsLCB7IHJlbW92ZTogdGhpcy5yZW1vdmUgfSk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgdGhpcy5yZXNvbHZlKGFwcGx5KTtcclxuICAgICAgICB9XHJcbiAgICB9O1xyXG4gICAgcGVuZGluZy5wcm9taXNlID0gbmV3IFByb21pc2UocmVzb2x2ZSA9PiAge1xyXG4gICAgICAgIHBlbmRpbmcucmVzb2x2ZSA9IHJlc29sdmU7XHJcbiAgICB9KTtcclxuICAgIGhpZGluZ0VsZW1lbnRzLnNldChlbCwgcGVuZGluZyk7XHJcbiAgICByZXR1cm4gcGVuZGluZy5wcm9taXNlXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBDb21wbGV0ZXMgdGhlIGhpZGUgb3BlcmF0aW9uIGJ5IHNldHRpbmcgdGhlIGhpZGRlbiBhdHRyaWJ1dGUgYW5kIG9wdGlvbmFsbHkgcmVtb3ZpbmcgdGhlIGVsZW1lbnQgZnJvbSB0aGUgRE9NLlxyXG4gKiBAcGFyYW0ge0hUTUxFbGVtZW50fSBlbCBUaGUgZWxlbWVudCB0byBoaWRlLlxyXG4gKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBUaGUgaGlkZSBvcHRpb25zLlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLnJlbW92ZT1mYWxzZV0gV2hldGhlciB0byByZW1vdmUgdGhlIGVsZW1lbnQgZnJvbSB0aGUgRE9NLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTxib29sZWFuPn0gQSBwcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdHJ1ZSBhZnRlciBoaWRpbmcgY29tcGxldGVzLlxyXG4gKi9cclxuZnVuY3Rpb24gYXBwbHlIaWRlKGVsLCBvcHRpb25zKSB7XHJcbiAgICBlbC5oaWRkZW4gPSB0cnVlO1xyXG4gICAgaWYgKG9wdGlvbnMucmVtb3ZlKSB7XHJcbiAgICAgICAgZWwucmVtb3ZlKCk7XHJcbiAgICB9ICAgIFxyXG4gICAgcmV0dXJuIFByb21pc2UucmVzb2x2ZSh0cnVlKVxyXG59XHJcblxyXG4vKipcclxuICogQ29tcGxldGVzIGEgcGVuZGluZyBoaWRlIG9wZXJhdGlvbiB3aGVuIGEgbWF0Y2hpbmcgdmlzaWJpbGl0eSB0cmFuc2l0aW9uIGVuZHMgb3IgaXMgY2FuY2VsZWQgYW5kIHRoZSBjb21wdXRlZCBcclxuICogdmlzaWJpbGl0eSBpcyBoaWRkZW4uXHJcbiAqIEBwYXJhbSB7VHJhbnNpdGlvbkV2ZW50fSBldmVudCBBIHRyYW5zaXRpb25lbmQgb3IgdHJhbnNpdGlvbmNhbmNlbCBldmVudC5cclxuICovXHJcbmZ1bmN0aW9uIGNoZWNrVHJhbnNpdGlvbihldmVudCkge1xyXG4gICAgY29uc3QgcGVuZGluZyA9IGhpZGluZ0VsZW1lbnRzLmdldChldmVudC50YXJnZXQpO1xyXG4gICAgaWYgKHBlbmRpbmcgJiYgZXZlbnQucHJvcGVydHlOYW1lID09PSAndmlzaWJpbGl0eScgJiYgKGV2ZW50LnBzZXVkb0VsZW1lbnQgfHwgJycpID09PSBwZW5kaW5nLnBzZXVkbyAmJlxyXG4gICAgICAgICAgICBwZW5kaW5nLmVsLmNsYXNzTGlzdC5jb250YWlucygnaXMtaGlkZGVuJykgJiYgXHJcbiAgICAgICAgICAgIHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKHBlbmRpbmcuZWwsIHBlbmRpbmcucHNldWRvIHx8IG51bGwpLnZpc2liaWxpdHkgPT09ICdoaWRkZW4nKSB7XHJcbiAgICAgICAgcGVuZGluZy5kb25lKHRydWUpO1xyXG4gICAgfVxyXG59XHJcblxyXG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCd0cmFuc2l0aW9uZW5kJywgY2hlY2tUcmFuc2l0aW9uLCB0cnVlKTtcclxuZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigndHJhbnNpdGlvbmNhbmNlbCcsIGNoZWNrVHJhbnNpdGlvbiwgdHJ1ZSk7XHJcblxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIGVmZmVjdCBuYW1lIGZyb20gdGhlIGZpcnN0IGNsYXNzIHdpdGggdGhlIFwiZngtXCIgcHJlZml4LiBTa2lwcyBtb2RpZmllciBjbGFzc2VzIHdpdGggdGhlIFwiZngtLVwiIHByZWZpeC5cclxuICogQHBhcmFtIHtFbGVtZW50fSBlbCBUaGUgZWxlbWVudCB3aG9zZSBjbGFzc2VzIGFyZSBpbnNwZWN0ZWQuXHJcbiAqIEByZXR1cm5zIHtzdHJpbmd8bnVsbH0gVGhlIGVmZmVjdCBuYW1lLCBvciBudWxsIGlmIG5vIGVmZmVjdCBjbGFzcyBpcyBwcmVzZW50LlxyXG4gKi9cclxuZnVuY3Rpb24gZWZmZWN0TmFtZShlbCkge1xyXG4gICAgZm9yIChjb25zdCBuYW1lIG9mIGVsLmNsYXNzTGlzdCkge1xyXG4gICAgICAgIGlmIChuYW1lLnN0YXJ0c1dpdGgoJ2Z4LScpICYmICFuYW1lLnN0YXJ0c1dpdGgoJ2Z4LS0nKSkge1xyXG4gICAgICAgICAgICByZXR1cm4gbmFtZS5zbGljZSgzKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcbiAgICByZXR1cm4gbnVsbDtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBTaG93cywgaGlkZXMsIG9yIHRvZ2dsZXMgYW4gZWxlbWVudCBieSB1cGRhdGluZyBpdHMgXCJpcy1oaWRkZW5cIiBjbGFzcy4gV2hlbiBoaWRpbmcsIHNldHMgdGhlIGhpZGRlbiBhdHRyaWJ1dGUgYWZ0ZXIgXHJcbiAqIGFueSBtb25pdG9yZWQgdmlzaWJpbGl0eSB0cmFuc2l0aW9uLlxyXG4gKiBAcGFyYW0ge0hUTUxFbGVtZW50fSBlbCBUaGUgZWxlbWVudCB0byBzaG93IG9yIGhpZGUuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbnxPYmplY3R8bnVsbH0gW3Nob3ddIFRydWUgdG8gc2hvdywgZmFsc2UgdG8gaGlkZSwgb3IgYW4gb3B0aW9ucyBvYmplY3QuIElmIG9taXR0ZWQgb3IgbnVsbCwgdG9nZ2xlcyBcclxuICogdGhlIGN1cnJlbnQgXCJpcy1oaWRkZW5cIiBzdGF0ZS5cclxuICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBPcHRpb25zIHVzZWQgd2hlbiBwYXNzaW5nIHRoZSBkZXNpcmVkIHN0YXRlIHNlcGFyYXRlbHkuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuc2hvd10gVGhlIGRlc2lyZWQgc3RhdGUgd2hlbiBwYXNzaW5nIHRoZSBvcHRpb25zIG9iamVjdCBhcyB0aGUgc2Vjb25kIGFyZ3VtZW50LlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gW29wdGlvbnMudHJhbnNpdGlvbl0gVGhlIGVmZmVjdCB0byBhcHBseS4gRGVmYXVsdHMgdG8gdGhlIGN1cnJlbnQgZWZmZWN0LiBQYXNzIFwibm9uZVwiIG9yIFwiY3VzdG9tXCIgdG8gXHJcbiAqIGNsZWFyIHRoZSBuYW1lZCBlZmZlY3Qgd2l0aG91dCBhZGRpbmcgYW5vdGhlci5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5yZXZlcnNlPWZhbHNlXSBXaGV0aGVyIHRvIGFwcGx5IHRoZSBcImZ4LS1yZXZlcnNlXCIgbW9kaWZpZXIuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMucmVtb3ZlPWZhbHNlXSBXaGV0aGVyIHRvIHJlbW92ZSB0aGUgZWxlbWVudCBmcm9tIHRoZSBET00gYWZ0ZXIgaGlkaW5nIGl0LiBBbiBleHBsaWNpdCB2YWx1ZVxyXG4gKiB1cGRhdGVzIHRoaXMgb3B0aW9uIGlmIGEgaGlkZSBvcGVyYXRpb24gaXMgYWxyZWFkeSBwZW5kaW5nLlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gW29wdGlvbnMucHNldWRvXSBUaGUgcHNldWRvLWVsZW1lbnQgd2hvc2UgdmlzaWJpbGl0eSB0cmFuc2l0aW9uIGlzIG1vbml0b3JlZCwgc3VjaCBhcyBcIjo6YmVmb3JlXCIgb3IgXHJcbiAqIFwiOjphZnRlclwiLiBEZWZhdWx0cyB0byBtb25pdG9yaW5nIHRoZSBlbGVtZW50IGl0c2VsZi5cclxuICogQHJldHVybnMge1Byb21pc2U8Ym9vbGVhbnx1bmRlZmluZWQ+fSBSZXNvbHZlcyB0byB0cnVlIG9uY2UgdGhlIGVsZW1lbnQgaXMgc2hvd24gb3IgaGlkaW5nIGNvbXBsZXRlcywgb3IgdG8gdW5kZWZpbmVkXHJcbiAqIGlmIGEgcGVuZGluZyBoaWRlIG9wZXJhdGlvbiBpcyBjYW5jZWxlZC4gQSBzaG93IHJlcXVlc3QgcmVzb2x2ZXMgYXMgc29vbiBhcyB0aGUgdmlzaWJsZSBzdGF0ZSBpcyBhcHBsaWVkLlxyXG4gKi9cclxudWkudG9nZ2xlID0gZnVuY3Rpb24gKGVsLCBzaG93LCBvcHRpb25zKSB7XHJcbiAgICAvLyBUcmF0YW1pZW50byBkZSBwYXLDoW1ldHJvcy5cclxuICAgIGlmICh0eXBlb2Ygc2hvdyA9PT0gJ29iamVjdCcgJiYgc2hvdyAhPT0gbnVsbCkge1xyXG4gICAgICAgIG9wdGlvbnMgPSBzaG93O1xyXG4gICAgICAgIHNob3cgPSBvcHRpb25zLnNob3c7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICAgIG9wdGlvbnMgPSBvcHRpb25zIHx8IHt9O1xyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGNvbXBydWViYSBzaSBlbCBlbGVtZW50byBlc3TDoSBvY3VsdG8gbyBuby5cclxuICAgIGNvbnN0IGlzSGlkZGVuID0gZWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdpcy1oaWRkZW4nKTsgXHJcbiAgICBpZiAoc2hvdyA9PT0gbnVsbCB8fCBzaG93ID09PSB1bmRlZmluZWQpIHtcclxuICAgICAgICBzaG93ID0gaXNIaWRkZW47XHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgY29tcHJ1ZWJhIHNpIGVsIGVsZW1lbnRvIHNlIGVzdMOhIG9jdWx0YW5kby5cclxuICAgIGNvbnN0IHBlbmRpbmcgPSBoaWRpbmdFbGVtZW50cy5nZXQoZWwpO1xyXG4gICAgaWYgKHBlbmRpbmcpIHtcclxuICAgICAgICBpZiAoIXNob3cpIHtcclxuICAgICAgICAgICAgaWYgKG9wdGlvbnMucmVtb3ZlICE9PSB1bmRlZmluZWQpIHtcclxuICAgICAgICAgICAgICAgIHBlbmRpbmcucmVtb3ZlID0gb3B0aW9ucy5yZW1vdmU7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgcmV0dXJuIHBlbmRpbmcucHJvbWlzZVxyXG4gICAgICAgIH1cclxuICAgICAgICBwZW5kaW5nLmRvbmUoKTtcclxuICAgIH1cclxuXHJcbiAgICAvLyBTaSBlbCBlbGVtZW50byB5YSBlc3TDoSBvY3VsdG8sIHRvZGF2w61hIHNlIHB1ZWRlIHJldGlyYXIgZWwgZWxlbWVudG8uXHJcbiAgICBpZiAoIXNob3cgJiYgaXNIaWRkZW4pIHtcclxuICAgICAgICByZXR1cm4gYXBwbHlIaWRlKGVsLCBvcHRpb25zKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGV2YWzDumEgbGEgdHJhbnNpY2nDs24gYSByZWFsaXphciBlc3BlY2lmaWNhZGEgZW4gb3BjaW9uZXMgbyBtZWRpYW50ZSBsYSBjbGFzZSBkZSBlZmVjdG8gYXBsaWNhZGEuXHJcbiAgICBjb25zdCBlZmZlY3QgPSBlZmZlY3ROYW1lKGVsKTtcclxuICAgIGNvbnN0IHRyYW5zaXRpb24gPSBvcHRpb25zLnRyYW5zaXRpb24gfHwgZWZmZWN0O1xyXG4gICAgaWYgKHRyYW5zaXRpb24gIT09IGVmZmVjdCkge1xyXG4gICAgICAgIGlmIChlZmZlY3QpIHtcclxuICAgICAgICAgICAgZWwuY2xhc3NMaXN0LnJlbW92ZShgZngtJHtlZmZlY3R9YCk7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGlmICghWydub25lJywgJ2N1c3RvbSddLmluY2x1ZGVzKHRyYW5zaXRpb24pKSB7XHJcbiAgICAgICAgICAgIGVsLmNsYXNzTGlzdC5hZGQoYGZ4LSR7dHJhbnNpdGlvbn1gKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcbiAgICBlbC5jbGFzc0xpc3QudG9nZ2xlKCdmeC0tcmV2ZXJzZScsICEhb3B0aW9ucy5yZXZlcnNlKTtcclxuXHJcbiAgICAvLyBTZSByZXRpcmEgZWwgYXRyaWJ1dG8gXCJoaWRkZW5cIiBwYXJhIHZpc3VhbGl6YXIgZWwgZWxlbWVudG8uXHJcbiAgICBpZiAoc2hvdyAmJiBlbC5oaWRkZW4pIHtcclxuICAgICAgICBlbC5oaWRkZW4gPSBmYWxzZTtcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBmdWVyemEgZWwgcmVmbG93IGVuIGN1YWxxdWllciBjYXNvLlxyXG4gICAgdWkucmVmbG93KGVsKTtcclxuXHJcbiAgICAvLyBTZSBhw7FhZGUgbyBlbGltaW5hIGxhIGNsYXNlIFwiaXMtaGlkZGVuXCIgc2Vnw7puIGNvcnJlc3BvbmRhLlxyXG4gICAgZWwuY2xhc3NMaXN0LnRvZ2dsZSgnaXMtaGlkZGVuJywgIXNob3cpO1xyXG5cclxuICAgIC8vIEVuIGNhc28gZGUgdmlzdWFsaXphY2nDs24sIGNvbmNsdXllIGVsIHByb2Nlc28uXHJcbiAgICBpZiAoc2hvdykge1xyXG4gICAgICAgIHJldHVybiBQcm9taXNlLnJlc29sdmUodHJ1ZSlcclxuICAgIH1cclxuXHJcbiAgICAvLyBFbiBjYXNvIGRlIG9jdWx0YWNpw7NuLCBzZSBjb21wcnVlYmEgcXVlIGhheWEgdW5hIHRyYW5zaWNpw7NuIGRlZmluaWRhIHNvYnJlIFwidmlzaWJsaXR5XCIgeSBlbCBlbGVtZW50byBzaWdhIHZpc2libGUuXHJcbiAgICBjb25zdCBwc2V1ZG8gPSAob3B0aW9ucy5wc2V1ZG8gfHwgJycpLnJlcGxhY2UoL146KD8hOikvLCAnOjonKTtcclxuICAgIGNvbnN0IGNzID0gd2luZG93LmdldENvbXB1dGVkU3R5bGUoZWwsIHBzZXVkbyB8fCBudWxsKTtcclxuICAgIGlmIChjcy52aXNpYmlsaXR5ID09PSAndmlzaWJsZScgJiYgXHJcbiAgICAgICAgICAgIGNzLnRyYW5zaXRpb25Qcm9wZXJ0eS5zcGxpdCgnLCcpLnNvbWUocHJvcGVydHkgPT4gWydhbGwnLCAndmlzaWJpbGl0eSddLmluY2x1ZGVzKHByb3BlcnR5LnRyaW0oKSkpKSB7XHJcbiAgICAgICAgcmV0dXJuIHdhaXRGb3JIaWRlKGVsLCBvcHRpb25zKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIEVuIGNhc28gY29udHJhcmlvLCBzZSBjb21wbGV0YSBkaXJlY3RhbWVudGUgbGEgb2N1bHRhY2nDs24uXHJcbiAgICByZXR1cm4gYXBwbHlIaWRlKGVsLCBvcHRpb25zKVxyXG59O1xyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIGVsZW1lbnQncyB2aXNpYmlsaXR5IHN0YXRlIGFzIHRyYWNrZWQgYnkgdGhlIFwiaXMtaGlkZGVuXCIgY2xhc3MuXHJcbiAqIEBwYXJhbSB7RWxlbWVudH0gZWwgVGhlIGVsZW1lbnQgdG8gY2hlY2suXHJcbiAqIEByZXR1cm5zIHtib29sZWFufSBUcnVlIGlmIHRoZSBlbGVtZW50IGxhY2tzIHRoZSBcImlzLWhpZGRlblwiIGNsYXNzLlxyXG4gKi9cclxudWkuaXNWaXNpYmxlID0gZnVuY3Rpb24gKGVsKSB7XHJcbiAgICByZXR1cm4gIWVsLmNsYXNzTGlzdC5jb250YWlucygnaXMtaGlkZGVuJyk7XHJcbn07XHJcblxyXG51aS50b2dnbGU7XG5cbmNvbnN0IGVhc2luZyA9IHtcclxuXHJcbiAgICBsaW5lYXI6IHQgPT4gdCxcclxuXHJcbiAgICBlYXNlSW46IHQgPT4gdCAqIHQgKiB0LFxyXG5cclxuICAgIGVhc2VPdXQ6IHQgPT4gMSAtIE1hdGgucG93KDEgLSB0LCAzKSxcclxuXHJcbiAgICBlYXNlSW5PdXQ6IHQgPT4gKFxyXG4gICAgICAgIHQgPCAwLjVcclxuICAgICAgICAgICAgPyA0ICogdCAqIHQgKiB0XHJcbiAgICAgICAgICAgIDogMSAtIE1hdGgucG93KC0yICogdCArIDIsIDMpIC8gMlxyXG4gICAgKVxyXG5cclxufTtcblxuLyoqXHJcbiAqIEFjdGl2ZSBzY3JvbGwgYW5pbWF0aW9ucy5cclxuICogQHR5cGUge1dlYWtNYXA8V2luZG93fEVsZW1lbnQsIHsgZnJhbWU6IG51bWJlciwgY2FuY2VsOiAoKSA9PiB2b2lkIH0+fVxyXG4gKi9cclxuY29uc3QgYWN0aXZlQW5pbWF0aW9ucyA9IG5ldyBXZWFrTWFwKCk7XHJcblxyXG4vKipcclxuICogU21vb3RobHkgc2Nyb2xscyBhbiBlbGVtZW50IHRvIHRoZSBzcGVjaWZpZWQgcG9zaXRpb24uIFdoZW4gdGhlIGZpcnN0IGFyZ3VtZW50IGlzIG9taXR0ZWQsIHRoZSB3aW5kb3cgb2JqZWN0IGlzIHVzZWQuXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR8T2JqZWN0fSBlbGVtZW50XHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc11cclxuICogQHBhcmFtIHtudW1iZXJ8bnVsbH0gW29wdGlvbnMudG9wXVxyXG4gKiBAcGFyYW0ge251bWJlcnxudWxsfSBbb3B0aW9ucy5sZWZ0XVxyXG4gKiBAcGFyYW0ge251bWJlcn0gW29wdGlvbnMuZHVyYXRpb249MC4zNV1cclxuICogQHBhcmFtIHtzdHJpbmd8ZnVuY3Rpb24obnVtYmVyKTogbnVtYmVyfSBbb3B0aW9ucy5lYXNpbmc9J2Vhc2VPdXQnXVxyXG4gKiBAYXN5bmNcclxuICovXHJcbnVpLnNjcm9sbFRvID0gZnVuY3Rpb24gKGVsZW1lbnQsIG9wdGlvbnMpIHtcclxuICAgIGlmICghaXNTY3JvbGxhYmxlRWxlbWVudChlbGVtZW50KSkge1xyXG4gICAgICAgIG9wdGlvbnMgPSBlbGVtZW50IHx8IHt9O1xyXG4gICAgICAgIGVsZW1lbnQgPSB3aW5kb3c7XHJcbiAgICB9XHJcbiAgICBjb25zdCB7XHJcbiAgICAgICAgdG9wID0gbnVsbCxcclxuICAgICAgICBsZWZ0ID0gbnVsbCxcclxuICAgICAgICBkdXJhdGlvbiA9IDAuMzUsXHJcbiAgICAgICAgZWFzaW5nOiBlYXNpbmdPcCA9ICdlYXNlT3V0J1xyXG4gICAgfSA9IG9wdGlvbnM7XHJcblxyXG4gICAgY2FuY2VsU2Nyb2xsKGVsZW1lbnQpO1xyXG5cclxuICAgIGNvbnN0IGVhc2luZ0ZuID0gdHlwZW9mIGVhc2luZ09wID09PSAnZnVuY3Rpb24nID8gZWFzaW5nT3AgOiBlYXNpbmdbZWFzaW5nT3BdIHx8IGVhc2luZy5lYXNlT3V0O1xyXG5cclxuICAgIGNvbnN0IHN0YXJ0VG9wID0gZ2V0U2Nyb2xsVG9wKGVsZW1lbnQpO1xyXG4gICAgY29uc3Qgc3RhcnRMZWZ0ID0gZ2V0U2Nyb2xsTGVmdChlbGVtZW50KTtcclxuXHJcbiAgICBjb25zdCBlbmRUb3AgPSB0b3AgPz8gc3RhcnRUb3A7XHJcbiAgICBjb25zdCBlbmRMZWZ0ID0gbGVmdCA/PyBzdGFydExlZnQ7XHJcblxyXG4gICAgY29uc3QgZGVsdGFUb3AgPSBlbmRUb3AgLSBzdGFydFRvcDtcclxuICAgIGNvbnN0IGRlbHRhTGVmdCA9IGVuZExlZnQgLSBzdGFydExlZnQ7XHJcblxyXG4gICAgaWYgKGRlbHRhVG9wID09PSAwICYmIGRlbHRhTGVmdCA9PT0gMCkge1xyXG4gICAgICAgIHJldHVybiBQcm9taXNlLnJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICB9XHJcblxyXG4gICAgaWYgKGR1cmF0aW9uIDw9IDApIHtcclxuICAgICAgICBzZXRTY3JvbGwoZWxlbWVudCwgZW5kTGVmdCwgZW5kVG9wKTtcclxuICAgICAgICByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKHsgY29tcGxldGVkOiB0cnVlIH0pO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHN0YXJ0VGltZSA9IHBlcmZvcm1hbmNlLm5vdygpO1xyXG5cclxuICAgIHJldHVybiBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHtcclxuICAgICAgICBjb25zdCBhbmltYXRpb24gPSB7XHJcbiAgICAgICAgICAgIGNhbmNlbDogKCkgPT4gcmVzb2x2ZSh7IGNvbXBsZXRlZDogZmFsc2UgfSlcclxuICAgICAgICB9O1xyXG4gICAgICAgIGFjdGl2ZUFuaW1hdGlvbnMuc2V0KGVsZW1lbnQsIGFuaW1hdGlvbik7XHJcblxyXG4gICAgICAgIGNvbnN0IHRpY2sgPSBub3cgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBwcm9ncmVzcyA9IE1hdGgubWluKChub3cgLSBzdGFydFRpbWUpIC8gKGR1cmF0aW9uICogMTAwMCksIDEpO1xyXG4gICAgICAgICAgICBjb25zdCB2YWx1ZSA9IGVhc2luZ0ZuKHByb2dyZXNzKTtcclxuICAgICAgICAgICAgc2V0U2Nyb2xsKGVsZW1lbnQsIHN0YXJ0TGVmdCArIGRlbHRhTGVmdCAqIHZhbHVlLCBzdGFydFRvcCArIGRlbHRhVG9wICogdmFsdWUpO1xyXG4gICAgICAgICAgICBpZiAocHJvZ3Jlc3MgPCAxKSB7XHJcbiAgICAgICAgICAgICAgICBhbmltYXRpb24uZnJhbWUgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGljayk7XHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICBhY3RpdmVBbmltYXRpb25zLmRlbGV0ZShlbGVtZW50KTtcclxuICAgICAgICAgICAgICAgIHJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9O1xyXG4gICAgICAgIGFuaW1hdGlvbi5mcmFtZSA9IHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTtcclxuICAgIH0pO1xyXG59O1xyXG5cclxuLyoqXHJcbiAqIENhbmNlbHMgdGhlIGN1cnJlbnQgc2Nyb2xsIGFuaW1hdGlvbiBmb3IgYW4gZWxlbWVudC5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKi9cclxuZnVuY3Rpb24gY2FuY2VsU2Nyb2xsKGVsZW1lbnQpIHtcclxuICAgIGNvbnN0IGFuaW1hdGlvbiA9IGFjdGl2ZUFuaW1hdGlvbnMuZ2V0KGVsZW1lbnQpO1xyXG4gICAgaWYgKCFhbmltYXRpb24pIHtcclxuICAgICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBjYW5jZWxBbmltYXRpb25GcmFtZShhbmltYXRpb24uZnJhbWUpO1xyXG4gICAgYWN0aXZlQW5pbWF0aW9ucy5kZWxldGUoZWxlbWVudCk7XHJcbiAgICBhbmltYXRpb24uY2FuY2VsKCk7XHJcbn1cclxuXHJcbi8qKlxyXG4gKiBSZXR1cm5zIHdoZXRoZXIgdGhlIHZhbHVlIGNhbiBiZSB1c2VkIGFzIGEgc2Nyb2xsIHRhcmdldC5cclxuICogQHBhcmFtIHsqfSB2YWx1ZVxyXG4gKiBAcmV0dXJucyB7Ym9vbGVhbn1cclxuICovXHJcbmZ1bmN0aW9uIGlzU2Nyb2xsYWJsZUVsZW1lbnQodmFsdWUpIHtcclxuICAgIHJldHVybiB2YWx1ZSA9PT0gd2luZG93IHx8ICh2YWx1ZSAmJiB0eXBlb2YgdmFsdWUuc2Nyb2xsVG9wID09PSAnbnVtYmVyJyAmJiB0eXBlb2YgdmFsdWUuc2Nyb2xsTGVmdCA9PT0gJ251bWJlcicpO1xyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIGN1cnJlbnQgdmVydGljYWwgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEByZXR1cm5zIHtudW1iZXJ9XHJcbiAqL1xyXG5mdW5jdGlvbiBnZXRTY3JvbGxUb3AoZWxlbWVudCkge1xyXG4gICAgcmV0dXJuIGVsZW1lbnQgPT09IHdpbmRvdyA/IHdpbmRvdy5zY3JvbGxZIDogZWxlbWVudC5zY3JvbGxUb3A7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgY3VycmVudCBob3Jpem9udGFsIHNjcm9sbCBwb3NpdGlvbi5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKiBAcmV0dXJucyB7bnVtYmVyfVxyXG4gKi9cclxuZnVuY3Rpb24gZ2V0U2Nyb2xsTGVmdChlbGVtZW50KSB7XHJcbiAgICByZXR1cm4gZWxlbWVudCA9PT0gd2luZG93ID8gd2luZG93LnNjcm9sbFggOiBlbGVtZW50LnNjcm9sbExlZnQ7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogU2V0cyB0aGUgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEBwYXJhbSB7bnVtYmVyfSBsZWZ0XHJcbiAqIEBwYXJhbSB7bnVtYmVyfSB0b3BcclxuICovXHJcbmZ1bmN0aW9uIHNldFNjcm9sbChlbGVtZW50LCBsZWZ0LCB0b3ApIHtcclxuICAgIGlmIChlbGVtZW50ID09PSB3aW5kb3cpIHtcclxuICAgICAgICB3aW5kb3cuc2Nyb2xsVG8oeyBsZWZ0LCB0b3AsIGJlaGF2aW9yOiAnYXV0bycgfSk7XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgZWxlbWVudC5zY3JvbGxMZWZ0ID0gbGVmdDtcclxuICAgIGVsZW1lbnQuc2Nyb2xsVG9wID0gdG9wO1xyXG59XHJcblxyXG4vLyBFeHBvcnRcclxudWkuc2Nyb2xsVG87XG5cbi8vIFNlIGV4cG9uZSBsYSBpbnRlcmZheiBnbG9iYWwgXCJ1aVwiIGVuIGVsIGNvbnRleHRvIGRlbCBvYmpldG8gXCJ3aW5kb3dcIiBzaSBubyBleGlzdGUgcHJldmlhbWVudGUuXHJcbmlmICh3aW5kb3cgJiYgIXdpbmRvdy51aSkge1xyXG4gICAgd2luZG93LnVpID0gdWk7XHJcbn1cblxuZXhwb3J0IHsgdWkgYXMgZGVmYXVsdCB9O1xuLy8jIHNvdXJjZU1hcHBpbmdVUkw9ZGF0YTphcHBsaWNhdGlvbi9qc29uO2NoYXJzZXQ9dXRmLTg7YmFzZTY0LGV5SjJaWEp6YVc5dUlqb3pMQ0ptYVd4bElqb2lkV2t0YTJsMExtMXFjeUlzSW5OdmRYSmpaWE1pT2xzaUxpNHZZMjl5WlM1cWN5SXNJaTR1TDJGa1pDMXZibk12ZEc5bloyeGxMbXB6SWl3aUxpNHZkWFJwYkM5bFlYTnBibWN1YW5NaUxDSXVMaTloWkdRdGIyNXpMM05qY205c2JDMTBieTVxY3lJc0lpNHVMMmx1WkdWNExtcHpJbDBzSW5OdmRYSmpaWE5EYjI1MFpXNTBJanBiSW1WNGNHOXlkQ0JrWldaaGRXeDBJSHRjY2x4dVhISmNiaUFnSUNBdktpcGNjbHh1SUNBZ0lDQXFJRVp2Y21ObGN5QmhJSE41Ym1Ob2NtOXViM1Z6SUhKbFpteHZkeUJtYjNJZ2RHaGxJSE53WldOcFptbGxaQ0JsYkdWdFpXNTBjeTVjY2x4dUlDQWdJQ0FxSUVCd1lYSmhiU0I3TGk0dVJXeGxiV1Z1ZEgwZ1pXeGxiV1Z1ZEhNZ1JXeGxiV1Z1ZEhNZ2QyaHZjMlVnYkdGNWIzVjBJSE5vYjNWc1pDQmlaU0JtYkhWemFHVmtMbHh5WEc0Z0lDQWdJQ292WEhKY2JpQWdJQ0J5Wldac2IzYzZJR1oxYm1OMGFXOXVLQzR1TG1Wc1pXMWxiblJ6S1NCN1hISmNiaUFnSUNBZ0lDQWdabTl5SUNoamIyNXpkQ0JsYkNCdlppQmxiR1Z0Wlc1MGN5a2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQjJiMmxrSUNobGJDNXZabVp6WlhSWGFXUjBhQ0FySUdWc0xtOW1abk5sZEVobGFXZG9kQ2s3WEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzRnSUNBZ2ZWeHlYRzVjY2x4dWZUc2lMQ0pwYlhCdmNuUWdkV2tnWm5KdmJTQW5MaTR2WTI5eVpTYzdYSEpjYmx4eVhHNHZLaXBjY2x4dUlDb2dWSEpoWTJ0eklIQmxibVJwYm1jZ2FHbGtaU0J2Y0dWeVlYUnBiMjV6SUdKNUlHVnNaVzFsYm5RdVhISmNiaUFxSUVCMGVYQmxJSHRYWldGclRXRndQRWhVVFV4RmJHVnRaVzUwTENCUFltcGxZM1ErZlZ4eVhHNGdLaTljY2x4dVkyOXVjM1FnYUdsa2FXNW5SV3hsYldWdWRITWdQU0J1WlhjZ1YyVmhhMDFoY0NncE8xeHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlGSmxaMmx6ZEdWeWN5QmhJSEJsYm1ScGJtY2dhR2xrWlNCdmNHVnlZWFJwYjI0Z1lXNWtJSEpsZEhWeWJuTWdhWFJ6SUdOdmJYQnNaWFJwYjI0Z2NISnZiV2x6WlM1Y2NseHVJQ29nUUhCaGNtRnRJSHRJVkUxTVJXeGxiV1Z1ZEgwZ1pXd2dWR2hsSUdWc1pXMWxiblFnWW1WcGJtY2dhR2xrWkdWdUxseHlYRzRnS2lCQWNHRnlZVzBnZTA5aWFtVmpkSDBnYjNCMGFXOXVjeUJVYUdVZ2FHbGtaU0J2Y0hScGIyNXpMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UySnZiMnhsWVc1OUlGdHZjSFJwYjI1ekxuSmxiVzkyWlQxbVlXeHpaVjBnVjJobGRHaGxjaUIwYnlCeVpXMXZkbVVnZEdobElHVnNaVzFsYm5RZ1puSnZiU0IwYUdVZ1JFOU5JR0ZtZEdWeUlHaHBaR2x1WnlCcGRDNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0emRISnBibWQ5SUZ0dmNIUnBiMjV6TG5CelpYVmtiMTBnVkdobElIQnpaWFZrYnkxbGJHVnRaVzUwSUhkb2IzTmxJSFpwYzJsaWFXeHBkSGtnZEhKaGJuTnBkR2x2YmlCcGN5QnRiMjVwZEc5eVpXUXVYSEpjYmlBcUlFQnlaWFIxY201eklIdFFjbTl0YVhObFBHSnZiMnhsWVc1OGRXNWtaV1pwYm1Wa1BuMGdVbVZ6YjJ4MlpYTWdkRzhnZEhKMVpTQjNhR1Z1SUdocFpHbHVaeUJqYjIxd2JHVjBaWE1zSUc5eUlIUnZJSFZ1WkdWbWFXNWxaQ0JwWmlCMGFHVWdjR1Z1WkdsdVp5QmNjbHh1SUNvZ2IzQmxjbUYwYVc5dUlHbHpJR05oYm1ObGJHVmtMbHh5WEc0Z0tpOWNjbHh1Wm5WdVkzUnBiMjRnZDJGcGRFWnZja2hwWkdVb1pXd3NJRzl3ZEdsdmJuTXBJSHRjY2x4dUlDQWdJR052Ym5OMElIQmxibVJwYm1jZ1BTQjdYSEpjYmlBZ0lDQWdJQ0FnWld3c1hISmNiaUFnSUNBZ0lDQWdjbVZ0YjNabE9pQnZjSFJwYjI1ekxuSmxiVzkyWlN4Y2NseHVJQ0FnSUNBZ0lDQndjMlYxWkc4NklDaHZjSFJwYjI1ekxuQnpaWFZrYnlCOGZDQW5KeWt1Y21Wd2JHRmpaU2d2WGpvb1B5RTZLUzhzSUNjNk9pY3BMRnh5WEc0Z0lDQWdJQ0FnSUdSdmJtVW9ZWEJ3YkhrcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2FHbGthVzVuUld4bGJXVnVkSE11WkdWc1pYUmxLR1ZzS1Z4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0JwWmlBb1lYQndiSGtwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ0lHRndjR3g1U0dsa1pTaDBhR2x6TG1Wc0xDQjdJSEpsYlc5MlpUb2dkR2hwY3k1eVpXMXZkbVVnZlNsY2NseHVJQ0FnSUNBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0IwYUdsekxuSmxjMjlzZG1Vb1lYQndiSGtwWEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzRnSUNBZ2ZWeHlYRzRnSUNBZ2NHVnVaR2x1Wnk1d2NtOXRhWE5sSUQwZ2JtVjNJRkJ5YjIxcGMyVW9jbVZ6YjJ4MlpTQTlQaUFnZTF4eVhHNGdJQ0FnSUNBZ0lIQmxibVJwYm1jdWNtVnpiMngyWlNBOUlISmxjMjlzZG1WY2NseHVJQ0FnSUgwcFhISmNiaUFnSUNCb2FXUnBibWRGYkdWdFpXNTBjeTV6WlhRb1pXd3NJSEJsYm1ScGJtY3BYSEpjYmlBZ0lDQnlaWFIxY200Z2NHVnVaR2x1Wnk1d2NtOXRhWE5sWEhKY2JuMWNjbHh1WEhKY2JpOHFLbHh5WEc0Z0tpQkRiMjF3YkdWMFpYTWdkR2hsSUdocFpHVWdiM0JsY21GMGFXOXVJR0o1SUhObGRIUnBibWNnZEdobElHaHBaR1JsYmlCaGRIUnlhV0oxZEdVZ1lXNWtJRzl3ZEdsdmJtRnNiSGtnY21WdGIzWnBibWNnZEdobElHVnNaVzFsYm5RZ1puSnZiU0IwYUdVZ1JFOU5MbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UwaFVUVXhGYkdWdFpXNTBmU0JsYkNCVWFHVWdaV3hsYldWdWRDQjBieUJvYVdSbExseHlYRzRnS2lCQWNHRnlZVzBnZTA5aWFtVmpkSDBnYjNCMGFXOXVjeUJVYUdVZ2FHbGtaU0J2Y0hScGIyNXpMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UySnZiMnhsWVc1OUlGdHZjSFJwYjI1ekxuSmxiVzkyWlQxbVlXeHpaVjBnVjJobGRHaGxjaUIwYnlCeVpXMXZkbVVnZEdobElHVnNaVzFsYm5RZ1puSnZiU0IwYUdVZ1JFOU5MbHh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdVSEp2YldselpUeGliMjlzWldGdVBuMGdRU0J3Y205dGFYTmxJSFJvWVhRZ2NtVnpiMngyWlhNZ2RHOGdkSEoxWlNCaFpuUmxjaUJvYVdScGJtY2dZMjl0Y0d4bGRHVnpMbHh5WEc0Z0tpOWNjbHh1Wm5WdVkzUnBiMjRnWVhCd2JIbElhV1JsS0dWc0xDQnZjSFJwYjI1ektTQjdYSEpjYmlBZ0lDQmxiQzVvYVdSa1pXNGdQU0IwY25WbFhISmNiaUFnSUNCcFppQW9iM0IwYVc5dWN5NXlaVzF2ZG1VcElIdGNjbHh1SUNBZ0lDQWdJQ0JsYkM1eVpXMXZkbVVvS1Z4eVhHNGdJQ0FnZlNBZ0lDQmNjbHh1SUNBZ0lISmxkSFZ5YmlCUWNtOXRhWE5sTG5KbGMyOXNkbVVvZEhKMVpTbGNjbHh1ZlZ4eVhHNWNjbHh1THlvcVhISmNiaUFxSUVOdmJYQnNaWFJsY3lCaElIQmxibVJwYm1jZ2FHbGtaU0J2Y0dWeVlYUnBiMjRnZDJobGJpQmhJRzFoZEdOb2FXNW5JSFpwYzJsaWFXeHBkSGtnZEhKaGJuTnBkR2x2YmlCbGJtUnpJRzl5SUdseklHTmhibU5sYkdWa0lHRnVaQ0IwYUdVZ1kyOXRjSFYwWldRZ1hISmNiaUFxSUhacGMybGlhV3hwZEhrZ2FYTWdhR2xrWkdWdUxseHlYRzRnS2lCQWNHRnlZVzBnZTFSeVlXNXphWFJwYjI1RmRtVnVkSDBnWlhabGJuUWdRU0IwY21GdWMybDBhVzl1Wlc1a0lHOXlJSFJ5WVc1emFYUnBiMjVqWVc1alpXd2daWFpsYm5RdVhISmNiaUFxTDF4eVhHNW1kVzVqZEdsdmJpQmphR1ZqYTFSeVlXNXphWFJwYjI0b1pYWmxiblFwSUh0Y2NseHVJQ0FnSUdOdmJuTjBJSEJsYm1ScGJtY2dQU0JvYVdScGJtZEZiR1Z0Wlc1MGN5NW5aWFFvWlhabGJuUXVkR0Z5WjJWMEtWeHlYRzRnSUNBZ2FXWWdLSEJsYm1ScGJtY2dKaVlnWlhabGJuUXVjSEp2Y0dWeWRIbE9ZVzFsSUQwOVBTQW5kbWx6YVdKcGJHbDBlU2NnSmlZZ0tHVjJaVzUwTG5CelpYVmtiMFZzWlcxbGJuUWdmSHdnSnljcElEMDlQU0J3Wlc1a2FXNW5MbkJ6WlhWa2J5QW1KbHh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQndaVzVrYVc1bkxtVnNMbU5zWVhOelRHbHpkQzVqYjI1MFlXbHVjeWduYVhNdGFHbGtaR1Z1SnlrZ0ppWWdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lIZHBibVJ2ZHk1blpYUkRiMjF3ZFhSbFpGTjBlV3hsS0hCbGJtUnBibWN1Wld3c0lIQmxibVJwYm1jdWNITmxkV1J2SUh4OElHNTFiR3dwTG5acGMybGlhV3hwZEhrZ1BUMDlJQ2RvYVdSa1pXNG5LU0I3WEhKY2JpQWdJQ0FnSUNBZ2NHVnVaR2x1Wnk1a2IyNWxLSFJ5ZFdVcFhISmNiaUFnSUNCOVhISmNibjFjY2x4dVhISmNibVJ2WTNWdFpXNTBMbUZrWkVWMlpXNTBUR2x6ZEdWdVpYSW9KM1J5WVc1emFYUnBiMjVsYm1RbkxDQmphR1ZqYTFSeVlXNXphWFJwYjI0c0lIUnlkV1VwTzF4eVhHNWtiMk4xYldWdWRDNWhaR1JGZG1WdWRFeHBjM1JsYm1WeUtDZDBjbUZ1YzJsMGFXOXVZMkZ1WTJWc0p5d2dZMmhsWTJ0VWNtRnVjMmwwYVc5dUxDQjBjblZsS1R0Y2NseHVYSEpjYmx4eVhHNHZLaXBjY2x4dUlDb2dVbVYwZFhKdWN5QjBhR1VnWldabVpXTjBJRzVoYldVZ1puSnZiU0IwYUdVZ1ptbHljM1FnWTJ4aGMzTWdkMmwwYUNCMGFHVWdYQ0ptZUMxY0lpQndjbVZtYVhndUlGTnJhWEJ6SUcxdlpHbG1hV1Z5SUdOc1lYTnpaWE1nZDJsMGFDQjBhR1VnWENKbWVDMHRYQ0lnY0hKbFptbDRMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UwVnNaVzFsYm5SOUlHVnNJRlJvWlNCbGJHVnRaVzUwSUhkb2IzTmxJR05zWVhOelpYTWdZWEpsSUdsdWMzQmxZM1JsWkM1Y2NseHVJQ29nUUhKbGRIVnlibk1nZTNOMGNtbHVaM3h1ZFd4c2ZTQlVhR1VnWldabVpXTjBJRzVoYldVc0lHOXlJRzUxYkd3Z2FXWWdibThnWldabVpXTjBJR05zWVhOeklHbHpJSEJ5WlhObGJuUXVYSEpjYmlBcUwxeHlYRzVtZFc1amRHbHZiaUJsWm1abFkzUk9ZVzFsS0dWc0tTQjdYSEpjYmlBZ0lDQm1iM0lnS0dOdmJuTjBJRzVoYldVZ2IyWWdaV3d1WTJ4aGMzTk1hWE4wS1NCN1hISmNiaUFnSUNBZ0lDQWdhV1lnS0c1aGJXVXVjM1JoY25SelYybDBhQ2duWm5ndEp5a2dKaVlnSVc1aGJXVXVjM1JoY25SelYybDBhQ2duWm5ndExTY3BLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSEpsZEhWeWJpQnVZVzFsTG5Oc2FXTmxLRE1wTzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lIMWNjbHh1SUNBZ0lISmxkSFZ5YmlCdWRXeHNPMXh5WEc1OVhISmNibHh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRk5vYjNkekxDQm9hV1JsY3l3Z2IzSWdkRzluWjJ4bGN5QmhiaUJsYkdWdFpXNTBJR0o1SUhWd1pHRjBhVzVuSUdsMGN5QmNJbWx6TFdocFpHUmxibHdpSUdOc1lYTnpMaUJYYUdWdUlHaHBaR2x1Wnl3Z2MyVjBjeUIwYUdVZ2FHbGtaR1Z1SUdGMGRISnBZblYwWlNCaFpuUmxjaUJjY2x4dUlDb2dZVzU1SUcxdmJtbDBiM0psWkNCMmFYTnBZbWxzYVhSNUlIUnlZVzV6YVhScGIyNHVYSEpjYmlBcUlFQndZWEpoYlNCN1NGUk5URVZzWlcxbGJuUjlJR1ZzSUZSb1pTQmxiR1Z0Wlc1MElIUnZJSE5vYjNjZ2IzSWdhR2xrWlM1Y2NseHVJQ29nUUhCaGNtRnRJSHRpYjI5c1pXRnVmRTlpYW1WamRIeHVkV3hzZlNCYmMyaHZkMTBnVkhKMVpTQjBieUJ6YUc5M0xDQm1ZV3h6WlNCMGJ5Qm9hV1JsTENCdmNpQmhiaUJ2Y0hScGIyNXpJRzlpYW1WamRDNGdTV1lnYjIxcGRIUmxaQ0J2Y2lCdWRXeHNMQ0IwYjJkbmJHVnpJRnh5WEc0Z0tpQjBhR1VnWTNWeWNtVnVkQ0JjSW1sekxXaHBaR1JsYmx3aUlITjBZWFJsTGx4eVhHNGdLaUJBY0dGeVlXMGdlMDlpYW1WamRIMGdXMjl3ZEdsdmJuTmRJRTl3ZEdsdmJuTWdkWE5sWkNCM2FHVnVJSEJoYzNOcGJtY2dkR2hsSUdSbGMybHlaV1FnYzNSaGRHVWdjMlZ3WVhKaGRHVnNlUzVjY2x4dUlDb2dRSEJoY21GdElIdGliMjlzWldGdWZTQmJiM0IwYVc5dWN5NXphRzkzWFNCVWFHVWdaR1Z6YVhKbFpDQnpkR0YwWlNCM2FHVnVJSEJoYzNOcGJtY2dkR2hsSUc5d2RHbHZibk1nYjJKcVpXTjBJR0Z6SUhSb1pTQnpaV052Ym1RZ1lYSm5kVzFsYm5RdVhISmNiaUFxSUVCd1lYSmhiU0I3YzNSeWFXNW5mU0JiYjNCMGFXOXVjeTUwY21GdWMybDBhVzl1WFNCVWFHVWdaV1ptWldOMElIUnZJR0Z3Y0d4NUxpQkVaV1poZFd4MGN5QjBieUIwYUdVZ1kzVnljbVZ1ZENCbFptWmxZM1F1SUZCaGMzTWdYQ0p1YjI1bFhDSWdiM0lnWENKamRYTjBiMjFjSWlCMGJ5QmNjbHh1SUNvZ1kyeGxZWElnZEdobElHNWhiV1ZrSUdWbVptVmpkQ0IzYVhSb2IzVjBJR0ZrWkdsdVp5QmhibTkwYUdWeUxseHlYRzRnS2lCQWNHRnlZVzBnZTJKdmIyeGxZVzU5SUZ0dmNIUnBiMjV6TG5KbGRtVnljMlU5Wm1Gc2MyVmRJRmRvWlhSb1pYSWdkRzhnWVhCd2JIa2dkR2hsSUZ3aVpuZ3RMWEpsZG1WeWMyVmNJaUJ0YjJScFptbGxjaTVjY2x4dUlDb2dRSEJoY21GdElIdGliMjlzWldGdWZTQmJiM0IwYVc5dWN5NXlaVzF2ZG1VOVptRnNjMlZkSUZkb1pYUm9aWElnZEc4Z2NtVnRiM1psSUhSb1pTQmxiR1Z0Wlc1MElHWnliMjBnZEdobElFUlBUU0JoWm5SbGNpQm9hV1JwYm1jZ2FYUXVJRUZ1SUdWNGNHeHBZMmwwSUhaaGJIVmxYSEpjYmlBcUlIVndaR0YwWlhNZ2RHaHBjeUJ2Y0hScGIyNGdhV1lnWVNCb2FXUmxJRzl3WlhKaGRHbHZiaUJwY3lCaGJISmxZV1I1SUhCbGJtUnBibWN1WEhKY2JpQXFJRUJ3WVhKaGJTQjdjM1J5YVc1bmZTQmJiM0IwYVc5dWN5NXdjMlYxWkc5ZElGUm9aU0J3YzJWMVpHOHRaV3hsYldWdWRDQjNhRzl6WlNCMmFYTnBZbWxzYVhSNUlIUnlZVzV6YVhScGIyNGdhWE1nYlc5dWFYUnZjbVZrTENCemRXTm9JR0Z6SUZ3aU9qcGlaV1p2Y21WY0lpQnZjaUJjY2x4dUlDb2dYQ0k2T21GbWRHVnlYQ0l1SUVSbFptRjFiSFJ6SUhSdklHMXZibWwwYjNKcGJtY2dkR2hsSUdWc1pXMWxiblFnYVhSelpXeG1MbHh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdVSEp2YldselpUeGliMjlzWldGdWZIVnVaR1ZtYVc1bFpENTlJRkpsYzI5c2RtVnpJSFJ2SUhSeWRXVWdiMjVqWlNCMGFHVWdaV3hsYldWdWRDQnBjeUJ6YUc5M2JpQnZjaUJvYVdScGJtY2dZMjl0Y0d4bGRHVnpMQ0J2Y2lCMGJ5QjFibVJsWm1sdVpXUmNjbHh1SUNvZ2FXWWdZU0J3Wlc1a2FXNW5JR2hwWkdVZ2IzQmxjbUYwYVc5dUlHbHpJR05oYm1ObGJHVmtMaUJCSUhOb2IzY2djbVZ4ZFdWemRDQnlaWE52YkhabGN5QmhjeUJ6YjI5dUlHRnpJSFJvWlNCMmFYTnBZbXhsSUhOMFlYUmxJR2x6SUdGd2NHeHBaV1F1WEhKY2JpQXFMMXh5WEc1MWFTNTBiMmRuYkdVZ1BTQm1kVzVqZEdsdmJpQW9aV3dzSUhOb2IzY3NJRzl3ZEdsdmJuTXBJSHRjY2x4dUlDQWdJQzh2SUZSeVlYUmhiV2xsYm5SdklHUmxJSEJoY3NPaGJXVjBjbTl6TGx4eVhHNGdJQ0FnYVdZZ0tIUjVjR1Z2WmlCemFHOTNJRDA5UFNBbmIySnFaV04wSnlBbUppQnphRzkzSUNFOVBTQnVkV3hzS1NCN1hISmNiaUFnSUNBZ0lDQWdiM0IwYVc5dWN5QTlJSE5vYjNkY2NseHVJQ0FnSUNBZ0lDQnphRzkzSUQwZ2IzQjBhVzl1Y3k1emFHOTNYSEpjYmlBZ0lDQjlJR1ZzYzJVZ2UxeHlYRzRnSUNBZ0lDQWdJRzl3ZEdsdmJuTWdQU0J2Y0hScGIyNXpJSHg4SUh0OVhISmNiaUFnSUNCOVhISmNibHh5WEc0Z0lDQWdMeThnVTJVZ1kyOXRjSEoxWldKaElITnBJR1ZzSUdWc1pXMWxiblJ2SUdWemRNT2hJRzlqZFd4MGJ5QnZJRzV2TGx4eVhHNGdJQ0FnWTI5dWMzUWdhWE5JYVdSa1pXNGdQU0JsYkM1amJHRnpjMHhwYzNRdVkyOXVkR0ZwYm5Nb0oybHpMV2hwWkdSbGJpY3BPeUJjY2x4dUlDQWdJR2xtSUNoemFHOTNJRDA5UFNCdWRXeHNJSHg4SUhOb2IzY2dQVDA5SUhWdVpHVm1hVzVsWkNrZ2UxeHlYRzRnSUNBZ0lDQWdJSE5vYjNjZ1BTQnBjMGhwWkdSbGJseHlYRzRnSUNBZ2ZWeHlYRzVjY2x4dUlDQWdJQzh2SUZObElHTnZiWEJ5ZFdWaVlTQnphU0JsYkNCbGJHVnRaVzUwYnlCelpTQmxjM1REb1NCdlkzVnNkR0Z1Wkc4dVhISmNiaUFnSUNCamIyNXpkQ0J3Wlc1a2FXNW5JRDBnYUdsa2FXNW5SV3hsYldWdWRITXVaMlYwS0dWc0tWeHlYRzRnSUNBZ2FXWWdLSEJsYm1ScGJtY3BJSHRjY2x4dUlDQWdJQ0FnSUNCcFppQW9JWE5vYjNjcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2FXWWdLRzl3ZEdsdmJuTXVjbVZ0YjNabElDRTlQU0IxYm1SbFptbHVaV1FwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ0lIQmxibVJwYm1jdWNtVnRiM1psSUQwZ2IzQjBhVzl1Y3k1eVpXMXZkbVZjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdmVnh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnlaWFIxY200Z2NHVnVaR2x1Wnk1d2NtOXRhWE5sWEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzRnSUNBZ0lDQWdJSEJsYm1ScGJtY3VaRzl1WlNncFhISmNiaUFnSUNCOVhISmNibHh5WEc0Z0lDQWdMeThnVTJrZ1pXd2daV3hsYldWdWRHOGdlV0VnWlhOMHc2RWdiMk4xYkhSdkxDQjBiMlJoZHNPdFlTQnpaU0J3ZFdWa1pTQnlaWFJwY21GeUlHVnNJR1ZzWlcxbGJuUnZMbHh5WEc0Z0lDQWdhV1lnS0NGemFHOTNJQ1ltSUdselNHbGtaR1Z1S1NCN1hISmNiaUFnSUNBZ0lDQWdjbVYwZFhKdUlHRndjR3g1U0dsa1pTaGxiQ3dnYjNCMGFXOXVjeWxjY2x4dUlDQWdJSDFjY2x4dVhISmNiaUFnSUNBdkx5QlRaU0JsZG1Gc3c3cGhJR3hoSUhSeVlXNXphV05wdzdOdUlHRWdjbVZoYkdsNllYSWdaWE53WldOcFptbGpZV1JoSUdWdUlHOXdZMmx2Ym1WeklHOGdiV1ZrYVdGdWRHVWdiR0VnWTJ4aGMyVWdaR1VnWldabFkzUnZJR0Z3YkdsallXUmhMbHh5WEc0Z0lDQWdZMjl1YzNRZ1pXWm1aV04wSUQwZ1pXWm1aV04wVG1GdFpTaGxiQ2xjY2x4dUlDQWdJR052Ym5OMElIUnlZVzV6YVhScGIyNGdQU0J2Y0hScGIyNXpMblJ5WVc1emFYUnBiMjRnZkh3Z1pXWm1aV04wWEhKY2JpQWdJQ0JwWmlBb2RISmhibk5wZEdsdmJpQWhQVDBnWldabVpXTjBLU0I3WEhKY2JpQWdJQ0FnSUNBZ2FXWWdLR1ZtWm1WamRDa2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQmxiQzVqYkdGemMweHBjM1F1Y21WdGIzWmxLR0JtZUMwa2UyVm1abVZqZEgxZ0tWeHlYRzRnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJQ0FnSUNCcFppQW9JVnNuYm05dVpTY3NJQ2RqZFhOMGIyMG5YUzVwYm1Oc2RXUmxjeWgwY21GdWMybDBhVzl1S1NrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCbGJDNWpiR0Z6YzB4cGMzUXVZV1JrS0dCbWVDMGtlM1J5WVc1emFYUnBiMjU5WUNsY2NseHVJQ0FnSUNBZ0lDQjlYSEpjYmlBZ0lDQjlYSEpjYmlBZ0lDQmxiQzVqYkdGemMweHBjM1F1ZEc5bloyeGxLQ2RtZUMwdGNtVjJaWEp6WlNjc0lDRWhiM0IwYVc5dWN5NXlaWFpsY25ObEtWeHlYRzVjY2x4dUlDQWdJQzh2SUZObElISmxkR2x5WVNCbGJDQmhkSEpwWW5WMGJ5QmNJbWhwWkdSbGJsd2lJSEJoY21FZ2RtbHpkV0ZzYVhwaGNpQmxiQ0JsYkdWdFpXNTBieTVjY2x4dUlDQWdJR2xtSUNoemFHOTNJQ1ltSUdWc0xtaHBaR1JsYmlrZ2UxeHlYRzRnSUNBZ0lDQWdJR1ZzTG1ocFpHUmxiaUE5SUdaaGJITmxYSEpjYmlBZ0lDQjlYSEpjYmx4eVhHNGdJQ0FnTHk4Z1UyVWdablZsY25waElHVnNJSEpsWm14dmR5QmxiaUJqZFdGc2NYVnBaWElnWTJGemJ5NWNjbHh1SUNBZ0lIVnBMbkpsWm14dmR5aGxiQ2xjY2x4dVhISmNiaUFnSUNBdkx5QlRaU0JodzdGaFpHVWdieUJsYkdsdGFXNWhJR3hoSUdOc1lYTmxJRndpYVhNdGFHbGtaR1Z1WENJZ2MyVm53N3B1SUdOdmNuSmxjM0J2Ym1SaExseHlYRzRnSUNBZ1pXd3VZMnhoYzNOTWFYTjBMblJ2WjJkc1pTZ25hWE10YUdsa1pHVnVKeXdnSVhOb2IzY3BYSEpjYmx4eVhHNGdJQ0FnTHk4Z1JXNGdZMkZ6YnlCa1pTQjJhWE4xWVd4cGVtRmphY096Yml3Z1kyOXVZMngxZVdVZ1pXd2djSEp2WTJWemJ5NWNjbHh1SUNBZ0lHbG1JQ2h6YUc5M0tTQjdYSEpjYmlBZ0lDQWdJQ0FnY21WMGRYSnVJRkJ5YjIxcGMyVXVjbVZ6YjJ4MlpTaDBjblZsS1Z4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1SUNBZ0lDOHZJRVZ1SUdOaGMyOGdaR1VnYjJOMWJIUmhZMm5EczI0c0lITmxJR052YlhCeWRXVmlZU0J4ZFdVZ2FHRjVZU0IxYm1FZ2RISmhibk5wWTJuRHMyNGdaR1ZtYVc1cFpHRWdjMjlpY21VZ1hDSjJhWE5wWW14cGRIbGNJaUI1SUdWc0lHVnNaVzFsYm5SdklITnBaMkVnZG1semFXSnNaUzVjY2x4dUlDQWdJR052Ym5OMElIQnpaWFZrYnlBOUlDaHZjSFJwYjI1ekxuQnpaWFZrYnlCOGZDQW5KeWt1Y21Wd2JHRmpaU2d2WGpvb1B5RTZLUzhzSUNjNk9pY3BYSEpjYmlBZ0lDQmpiMjV6ZENCamN5QTlJSGRwYm1SdmR5NW5aWFJEYjIxd2RYUmxaRk4wZVd4bEtHVnNMQ0J3YzJWMVpHOGdmSHdnYm5Wc2JDbGNjbHh1SUNBZ0lHbG1JQ2hqY3k1MmFYTnBZbWxzYVhSNUlEMDlQU0FuZG1semFXSnNaU2NnSmlZZ1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUdOekxuUnlZVzV6YVhScGIyNVFjbTl3WlhKMGVTNXpjR3hwZENnbkxDY3BMbk52YldVb2NISnZjR1Z5ZEhrZ1BUNGdXeWRoYkd3bkxDQW5kbWx6YVdKcGJHbDBlU2RkTG1sdVkyeDFaR1Z6S0hCeWIzQmxjblI1TG5SeWFXMG9LU2twS1NCN1hISmNiaUFnSUNBZ0lDQWdjbVYwZFhKdUlIZGhhWFJHYjNKSWFXUmxLR1ZzTENCdmNIUnBiMjV6S1Z4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1SUNBZ0lDOHZJRVZ1SUdOaGMyOGdZMjl1ZEhKaGNtbHZMQ0J6WlNCamIyMXdiR1YwWVNCa2FYSmxZM1JoYldWdWRHVWdiR0VnYjJOMWJIUmhZMm5EczI0dVhISmNiaUFnSUNCeVpYUjFjbTRnWVhCd2JIbElhV1JsS0dWc0xDQnZjSFJwYjI1ektWeHlYRzU5WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVW1WMGRYSnVjeUIwYUdVZ1pXeGxiV1Z1ZENkeklIWnBjMmxpYVd4cGRIa2djM1JoZEdVZ1lYTWdkSEpoWTJ0bFpDQmllU0IwYUdVZ1hDSnBjeTFvYVdSa1pXNWNJaUJqYkdGemN5NWNjbHh1SUNvZ1FIQmhjbUZ0SUh0RmJHVnRaVzUwZlNCbGJDQlVhR1VnWld4bGJXVnVkQ0IwYnlCamFHVmpheTVjY2x4dUlDb2dRSEpsZEhWeWJuTWdlMkp2YjJ4bFlXNTlJRlJ5ZFdVZ2FXWWdkR2hsSUdWc1pXMWxiblFnYkdGamEzTWdkR2hsSUZ3aWFYTXRhR2xrWkdWdVhDSWdZMnhoYzNNdVhISmNiaUFxTDF4eVhHNTFhUzVwYzFacGMybGliR1VnUFNCbWRXNWpkR2x2YmlBb1pXd3BJSHRjY2x4dUlDQWdJSEpsZEhWeWJpQWhaV3d1WTJ4aGMzTk1hWE4wTG1OdmJuUmhhVzV6S0NkcGN5MW9hV1JrWlc0bktUdGNjbHh1ZlZ4eVhHNWNjbHh1Wlhod2IzSjBJR1JsWm1GMWJIUWdkV2t1ZEc5bloyeGxPeUlzSW1OdmJuTjBJR1ZoYzJsdVp5QTlJSHRjY2x4dVhISmNiaUFnSUNCc2FXNWxZWEk2SUhRZ1BUNGdkQ3hjY2x4dVhISmNiaUFnSUNCbFlYTmxTVzQ2SUhRZ1BUNGdkQ0FxSUhRZ0tpQjBMRnh5WEc1Y2NseHVJQ0FnSUdWaGMyVlBkWFE2SUhRZ1BUNGdNU0F0SUUxaGRHZ3VjRzkzS0RFZ0xTQjBMQ0F6S1N4Y2NseHVYSEpjYmlBZ0lDQmxZWE5sU1c1UGRYUTZJSFFnUFQ0Z0tGeHlYRzRnSUNBZ0lDQWdJSFFnUENBd0xqVmNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ1B5QTBJQ29nZENBcUlIUWdLaUIwWEhKY2JpQWdJQ0FnSUNBZ0lDQWdJRG9nTVNBdElFMWhkR2d1Y0c5M0tDMHlJQ29nZENBcklESXNJRE1wSUM4Z01seHlYRzRnSUNBZ0tWeHlYRzVjY2x4dWZUdGNjbHh1WEhKY2JtVjRjRzl5ZENCa1pXWmhkV3gwSUdWaGMybHVaenRjY2x4dUlpd2lhVzF3YjNKMElIVnBJR1p5YjIwZ0p5NHVMMk52Y21Vbk8xeHlYRzVwYlhCdmNuUWdaV0Z6YVc1bklHWnliMjBnSnk0dUwzVjBhV3d2WldGemFXNW5MbXB6Snp0Y2NseHVYSEpjYmk4cUtseHlYRzRnS2lCQlkzUnBkbVVnYzJOeWIyeHNJR0Z1YVcxaGRHbHZibk11WEhKY2JpQXFJRUIwZVhCbElIdFhaV0ZyVFdGd1BGZHBibVJ2ZDN4RmJHVnRaVzUwTENCN0lHWnlZVzFsT2lCdWRXMWlaWElzSUdOaGJtTmxiRG9nS0NrZ1BUNGdkbTlwWkNCOVBuMWNjbHh1SUNvdlhISmNibU52Ym5OMElHRmpkR2wyWlVGdWFXMWhkR2x2Ym5NZ1BTQnVaWGNnVjJWaGEwMWhjQ2dwTzF4eVhHNWNjbHh1THlvcVhISmNiaUFxSUZOdGIyOTBhR3g1SUhOamNtOXNiSE1nWVc0Z1pXeGxiV1Z1ZENCMGJ5QjBhR1VnYzNCbFkybG1hV1ZrSUhCdmMybDBhVzl1TGlCWGFHVnVJSFJvWlNCbWFYSnpkQ0JoY21kMWJXVnVkQ0JwY3lCdmJXbDBkR1ZrTENCMGFHVWdkMmx1Wkc5M0lHOWlhbVZqZENCcGN5QjFjMlZrTGx4eVhHNGdLaUJBY0dGeVlXMGdlMWRwYm1SdmQzeEZiR1Z0Wlc1MGZFOWlhbVZqZEgwZ1pXeGxiV1Z1ZEZ4eVhHNGdLaUJBY0dGeVlXMGdlMDlpYW1WamRIMGdXMjl3ZEdsdmJuTmRYSEpjYmlBcUlFQndZWEpoYlNCN2JuVnRZbVZ5Zkc1MWJHeDlJRnR2Y0hScGIyNXpMblJ2Y0YxY2NseHVJQ29nUUhCaGNtRnRJSHR1ZFcxaVpYSjhiblZzYkgwZ1cyOXdkR2x2Ym5NdWJHVm1kRjFjY2x4dUlDb2dRSEJoY21GdElIdHVkVzFpWlhKOUlGdHZjSFJwYjI1ekxtUjFjbUYwYVc5dVBUQXVNelZkWEhKY2JpQXFJRUJ3WVhKaGJTQjdjM1J5YVc1bmZHWjFibU4wYVc5dUtHNTFiV0psY2lrNklHNTFiV0psY24wZ1cyOXdkR2x2Ym5NdVpXRnphVzVuUFNkbFlYTmxUM1YwSjExY2NseHVJQ29nUUdGemVXNWpYSEpjYmlBcUwxeHlYRzUxYVM1elkzSnZiR3hVYnlBOUlHWjFibU4wYVc5dUlDaGxiR1Z0Wlc1MExDQnZjSFJwYjI1ektTQjdYSEpjYmlBZ0lDQnBaaUFvSVdselUyTnliMnhzWVdKc1pVVnNaVzFsYm5Rb1pXeGxiV1Z1ZENrcElIdGNjbHh1SUNBZ0lDQWdJQ0J2Y0hScGIyNXpJRDBnWld4bGJXVnVkQ0I4ZkNCN2ZUdGNjbHh1SUNBZ0lDQWdJQ0JsYkdWdFpXNTBJRDBnZDJsdVpHOTNPMXh5WEc0Z0lDQWdmVnh5WEc0Z0lDQWdZMjl1YzNRZ2UxeHlYRzRnSUNBZ0lDQWdJSFJ2Y0NBOUlHNTFiR3dzWEhKY2JpQWdJQ0FnSUNBZ2JHVm1kQ0E5SUc1MWJHd3NYSEpjYmlBZ0lDQWdJQ0FnWkhWeVlYUnBiMjRnUFNBd0xqTTFMRnh5WEc0Z0lDQWdJQ0FnSUdWaGMybHVaem9nWldGemFXNW5UM0FnUFNBblpXRnpaVTkxZENkY2NseHVJQ0FnSUgwZ1BTQnZjSFJwYjI1ek8xeHlYRzVjY2x4dUlDQWdJR05oYm1ObGJGTmpjbTlzYkNobGJHVnRaVzUwS1R0Y2NseHVYSEpjYmlBZ0lDQmpiMjV6ZENCbFlYTnBibWRHYmlBOUlIUjVjR1Z2WmlCbFlYTnBibWRQY0NBOVBUMGdKMloxYm1OMGFXOXVKeUEvSUdWaGMybHVaMDl3SURvZ1pXRnphVzVuVzJWaGMybHVaMDl3WFNCOGZDQmxZWE5wYm1jdVpXRnpaVTkxZER0Y2NseHVYSEpjYmlBZ0lDQmpiMjV6ZENCemRHRnlkRlJ2Y0NBOUlHZGxkRk5qY205c2JGUnZjQ2hsYkdWdFpXNTBLVHRjY2x4dUlDQWdJR052Ym5OMElITjBZWEowVEdWbWRDQTlJR2RsZEZOamNtOXNiRXhsWm5Rb1pXeGxiV1Z1ZENrN1hISmNibHh5WEc0Z0lDQWdZMjl1YzNRZ1pXNWtWRzl3SUQwZ2RHOXdJRDgvSUhOMFlYSjBWRzl3TzF4eVhHNGdJQ0FnWTI5dWMzUWdaVzVrVEdWbWRDQTlJR3hsWm5RZ1B6OGdjM1JoY25STVpXWjBPMXh5WEc1Y2NseHVJQ0FnSUdOdmJuTjBJR1JsYkhSaFZHOXdJRDBnWlc1a1ZHOXdJQzBnYzNSaGNuUlViM0E3WEhKY2JpQWdJQ0JqYjI1emRDQmtaV3gwWVV4bFpuUWdQU0JsYm1STVpXWjBJQzBnYzNSaGNuUk1aV1owTzF4eVhHNWNjbHh1SUNBZ0lHbG1JQ2hrWld4MFlWUnZjQ0E5UFQwZ01DQW1KaUJrWld4MFlVeGxablFnUFQwOUlEQXBJSHRjY2x4dUlDQWdJQ0FnSUNCeVpYUjFjbTRnVUhKdmJXbHpaUzV5WlhOdmJIWmxLSHNnWTI5dGNHeGxkR1ZrT2lCMGNuVmxJSDBwTzF4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1SUNBZ0lHbG1JQ2hrZFhKaGRHbHZiaUE4UFNBd0tTQjdYSEpjYmlBZ0lDQWdJQ0FnYzJWMFUyTnliMnhzS0dWc1pXMWxiblFzSUdWdVpFeGxablFzSUdWdVpGUnZjQ2s3WEhKY2JpQWdJQ0FnSUNBZ2NtVjBkWEp1SUZCeWIyMXBjMlV1Y21WemIyeDJaU2g3SUdOdmJYQnNaWFJsWkRvZ2RISjFaU0I5S1R0Y2NseHVJQ0FnSUgxY2NseHVYSEpjYmlBZ0lDQmpiMjV6ZENCemRHRnlkRlJwYldVZ1BTQndaWEptYjNKdFlXNWpaUzV1YjNjb0tUdGNjbHh1WEhKY2JpQWdJQ0J5WlhSMWNtNGdibVYzSUZCeWIyMXBjMlVvY21WemIyeDJaU0E5UGlCN1hISmNiaUFnSUNBZ0lDQWdZMjl1YzNRZ1lXNXBiV0YwYVc5dUlEMGdlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQmpZVzVqWld3NklDZ3BJRDArSUhKbGMyOXNkbVVvZXlCamIyMXdiR1YwWldRNklHWmhiSE5sSUgwcFhISmNiaUFnSUNBZ0lDQWdmVHRjY2x4dUlDQWdJQ0FnSUNCaFkzUnBkbVZCYm1sdFlYUnBiMjV6TG5ObGRDaGxiR1Z0Wlc1MExDQmhibWx0WVhScGIyNHBPMXh5WEc1Y2NseHVJQ0FnSUNBZ0lDQmpiMjV6ZENCMGFXTnJJRDBnYm05M0lEMCtJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdZMjl1YzNRZ2NISnZaM0psYzNNZ1BTQk5ZWFJvTG0xcGJpZ29ibTkzSUMwZ2MzUmhjblJVYVcxbEtTQXZJQ2hrZFhKaGRHbHZiaUFxSURFd01EQXBMQ0F4S1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnWTI5dWMzUWdkbUZzZFdVZ1BTQmxZWE5wYm1kR2JpaHdjbTluY21WemN5azdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lITmxkRk5qY205c2JDaGxiR1Z0Wlc1MExDQnpkR0Z5ZEV4bFpuUWdLeUJrWld4MFlVeGxablFnS2lCMllXeDFaU3dnYzNSaGNuUlViM0FnS3lCa1pXeDBZVlJ2Y0NBcUlIWmhiSFZsS1R0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnYVdZZ0tIQnliMmR5WlhOeklEd2dNU2tnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1lXNXBiV0YwYVc5dUxtWnlZVzFsSUQwZ2NtVnhkV1Z6ZEVGdWFXMWhkR2x2YmtaeVlXMWxLSFJwWTJzcE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCOUlHVnNjMlVnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0FnSUNBZ1lXTjBhWFpsUVc1cGJXRjBhVzl1Y3k1a1pXeGxkR1VvWld4bGJXVnVkQ2s3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJQ0FnSUNCeVpYTnZiSFpsS0hzZ1kyOXRjR3hsZEdWa09pQjBjblZsSUgwcE8xeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCOVhISmNiaUFnSUNBZ0lDQWdmVHRjY2x4dUlDQWdJQ0FnSUNCaGJtbHRZWFJwYjI0dVpuSmhiV1VnUFNCeVpYRjFaWE4wUVc1cGJXRjBhVzl1Um5KaGJXVW9kR2xqYXlrN1hISmNiaUFnSUNCOUtUdGNjbHh1ZlZ4eVhHNWNjbHh1THlvcVhISmNiaUFxSUVOaGJtTmxiSE1nZEdobElHTjFjbkpsYm5RZ2MyTnliMnhzSUdGdWFXMWhkR2x2YmlCbWIzSWdZVzRnWld4bGJXVnVkQzVjY2x4dUlDb2dRSEJoY21GdElIdFhhVzVrYjNkOFJXeGxiV1Z1ZEgwZ1pXeGxiV1Z1ZEZ4eVhHNGdLaTljY2x4dVpuVnVZM1JwYjI0Z1kyRnVZMlZzVTJOeWIyeHNLR1ZzWlcxbGJuUXBJSHRjY2x4dUlDQWdJR052Ym5OMElHRnVhVzFoZEdsdmJpQTlJR0ZqZEdsMlpVRnVhVzFoZEdsdmJuTXVaMlYwS0dWc1pXMWxiblFwTzF4eVhHNGdJQ0FnYVdZZ0tDRmhibWx0WVhScGIyNHBJSHRjY2x4dUlDQWdJQ0FnSUNCeVpYUjFjbTQ3WEhKY2JpQWdJQ0I5WEhKY2JpQWdJQ0JqWVc1alpXeEJibWx0WVhScGIyNUdjbUZ0WlNoaGJtbHRZWFJwYjI0dVpuSmhiV1VwTzF4eVhHNGdJQ0FnWVdOMGFYWmxRVzVwYldGMGFXOXVjeTVrWld4bGRHVW9aV3hsYldWdWRDazdYSEpjYmlBZ0lDQmhibWx0WVhScGIyNHVZMkZ1WTJWc0tDazdYSEpjYm4xY2NseHVYSEpjYmk4cUtseHlYRzRnS2lCU1pYUjFjbTV6SUhkb1pYUm9aWElnZEdobElIWmhiSFZsSUdOaGJpQmlaU0IxYzJWa0lHRnpJR0VnYzJOeWIyeHNJSFJoY21kbGRDNWNjbHh1SUNvZ1FIQmhjbUZ0SUhzcWZTQjJZV3gxWlZ4eVhHNGdLaUJBY21WMGRYSnVjeUI3WW05dmJHVmhibjFjY2x4dUlDb3ZYSEpjYm1aMWJtTjBhVzl1SUdselUyTnliMnhzWVdKc1pVVnNaVzFsYm5Rb2RtRnNkV1VwSUh0Y2NseHVJQ0FnSUhKbGRIVnliaUIyWVd4MVpTQTlQVDBnZDJsdVpHOTNJSHg4SUNoMllXeDFaU0FtSmlCMGVYQmxiMllnZG1Gc2RXVXVjMk55YjJ4c1ZHOXdJRDA5UFNBbmJuVnRZbVZ5SnlBbUppQjBlWEJsYjJZZ2RtRnNkV1V1YzJOeWIyeHNUR1ZtZENBOVBUMGdKMjUxYldKbGNpY3BPMXh5WEc1OVhISmNibHh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRkpsZEhWeWJuTWdkR2hsSUdOMWNuSmxiblFnZG1WeWRHbGpZV3dnYzJOeWIyeHNJSEJ2YzJsMGFXOXVMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZlNCbGJHVnRaVzUwWEhKY2JpQXFJRUJ5WlhSMWNtNXpJSHR1ZFcxaVpYSjlYSEpjYmlBcUwxeHlYRzVtZFc1amRHbHZiaUJuWlhSVFkzSnZiR3hVYjNBb1pXeGxiV1Z1ZENrZ2UxeHlYRzRnSUNBZ2NtVjBkWEp1SUdWc1pXMWxiblFnUFQwOUlIZHBibVJ2ZHlBL0lIZHBibVJ2ZHk1elkzSnZiR3haSURvZ1pXeGxiV1Z1ZEM1elkzSnZiR3hVYjNBN1hISmNibjFjY2x4dVhISmNibHh5WEc0dktpcGNjbHh1SUNvZ1VtVjBkWEp1Y3lCMGFHVWdZM1Z5Y21WdWRDQm9iM0pwZW05dWRHRnNJSE5qY205c2JDQndiM05wZEdsdmJpNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0WGFXNWtiM2Q4Uld4bGJXVnVkSDBnWld4bGJXVnVkRnh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdiblZ0WW1WeWZWeHlYRzRnS2k5Y2NseHVablZ1WTNScGIyNGdaMlYwVTJOeWIyeHNUR1ZtZENobGJHVnRaVzUwS1NCN1hISmNiaUFnSUNCeVpYUjFjbTRnWld4bGJXVnVkQ0E5UFQwZ2QybHVaRzkzSUQ4Z2QybHVaRzkzTG5OamNtOXNiRmdnT2lCbGJHVnRaVzUwTG5OamNtOXNiRXhsWm5RN1hISmNibjFjY2x4dVhISmNibHh5WEc0dktpcGNjbHh1SUNvZ1UyVjBjeUIwYUdVZ2MyTnliMnhzSUhCdmMybDBhVzl1TGx4eVhHNGdLaUJBY0dGeVlXMGdlMWRwYm1SdmQzeEZiR1Z0Wlc1MGZTQmxiR1Z0Wlc1MFhISmNiaUFxSUVCd1lYSmhiU0I3Ym5WdFltVnlmU0JzWldaMFhISmNiaUFxSUVCd1lYSmhiU0I3Ym5WdFltVnlmU0IwYjNCY2NseHVJQ292WEhKY2JtWjFibU4wYVc5dUlITmxkRk5qY205c2JDaGxiR1Z0Wlc1MExDQnNaV1owTENCMGIzQXBJSHRjY2x4dUlDQWdJR2xtSUNobGJHVnRaVzUwSUQwOVBTQjNhVzVrYjNjcElIdGNjbHh1SUNBZ0lDQWdJQ0IzYVc1a2IzY3VjMk55YjJ4c1ZHOG9leUJzWldaMExDQjBiM0FzSUdKbGFHRjJhVzl5T2lBbllYVjBieWNnZlNrN1hISmNiaUFnSUNBZ0lDQWdjbVYwZFhKdU8xeHlYRzRnSUNBZ2ZWeHlYRzRnSUNBZ1pXeGxiV1Z1ZEM1elkzSnZiR3hNWldaMElEMGdiR1ZtZER0Y2NseHVJQ0FnSUdWc1pXMWxiblF1YzJOeWIyeHNWRzl3SUQwZ2RHOXdPMXh5WEc1OVhISmNibHh5WEc0dkx5QkZlSEJ2Y25SY2NseHVaWGh3YjNKMElHUmxabUYxYkhRZ2RXa3VjMk55YjJ4c1ZHODdYSEpjYmlJc0ltbHRjRzl5ZENCMWFTQm1jbTl0SUNjdUwyTnZjbVVuTzF4eVhHNWNjbHh1THk4Z1FXUmtMVzl1YzF4eVhHNXBiWEJ2Y25RZ0p5NHZZV1JrTFc5dWN5OTBiMmRuYkdVbk8xeHlYRzVwYlhCdmNuUWdKeTR2WVdSa0xXOXVjeTl6WTNKdmJHd3RkRzhuTzF4eVhHNWNjbHh1THk4Z1JYaHdiM0owWEhKY2JtVjRjRzl5ZENCa1pXWmhkV3gwSUhWcE8xeHlYRzVjY2x4dUx5OGdVMlVnWlhod2IyNWxJR3hoSUdsdWRHVnlabUY2SUdkc2IySmhiQ0JjSW5WcFhDSWdaVzRnWld3Z1kyOXVkR1Y0ZEc4Z1pHVnNJRzlpYW1WMGJ5QmNJbmRwYm1SdmQxd2lJSE5wSUc1dklHVjRhWE4wWlNCd2NtVjJhV0Z0Wlc1MFpTNWNjbHh1YVdZZ0tIZHBibVJ2ZHlBbUppQWhkMmx1Wkc5M0xuVnBLU0I3WEhKY2JpQWdJQ0IzYVc1a2IzY3VkV2tnUFNCMWFUdGNjbHh1ZlZ4eVhHNGlYU3dpYm1GdFpYTWlPbHRkTENKdFlYQndhVzVuY3lJNklrRkJRVUVzVTBGQlpUdEJRVU5tTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hKUVVGSkxFMUJRVTBzUlVGQlJTeFRRVUZUTEVkQlFVY3NVVUZCVVN4RlFVRkZPMEZCUTJ4RExGRkJRVkVzUzBGQlN5eE5RVUZOTEVWQlFVVXNTVUZCU1N4UlFVRlJMRVZCUVVVN1FVRkRia01zV1VGQldTeE5RVUZOTEVWQlFVVXNRMEZCUXl4WFFVRlhMRWRCUVVjc1JVRkJSU3hEUVVGRExGbEJRVmtzUTBGQlF5eERRVUZETzBGQlEzQkVMRkZCUVZFc1EwRkJRenRCUVVOVUxFbEJRVWtzUTBGQlF6dEJRVU5NTzBGQlEwRXNRMEZCUXpzN1FVTldSRHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTEUxQlFVMHNZMEZCWXl4SFFVRkhMRWxCUVVrc1QwRkJUeXhGUVVGRkxFTkJRVU03UVVGRGNrTTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVN4VFFVRlRMRmRCUVZjc1EwRkJReXhGUVVGRkxFVkJRVVVzVDBGQlR5eEZRVUZGTzBGQlEyeERMRWxCUVVrc1RVRkJUU3hQUVVGUExFZEJRVWM3UVVGRGNFSXNVVUZCVVN4RlFVRkZPMEZCUTFZc1VVRkJVU3hOUVVGTkxFVkJRVVVzVDBGQlR5eERRVUZETEUxQlFVMDdRVUZET1VJc1VVRkJVU3hOUVVGTkxFVkJRVVVzUTBGQlF5eFBRVUZQTEVOQlFVTXNUVUZCVFN4SlFVRkpMRVZCUVVVc1JVRkJSU3hQUVVGUExFTkJRVU1zVTBGQlV5eEZRVUZGTEVsQlFVa3NRMEZCUXp0QlFVTXZSQ3hSUVVGUkxFbEJRVWtzUTBGQlF5eExRVUZMTEVWQlFVVTdRVUZEY0VJc1dVRkJXU3hqUVVGakxFTkJRVU1zVFVGQlRTeERRVUZETEVWQlFVVXNSVUZCUXp0QlFVTnlReXhaUVVGWkxFbEJRVWtzUzBGQlN5eEZRVUZGTzBGQlEzWkNMR2RDUVVGblFpeFRRVUZUTEVOQlFVTXNTVUZCU1N4RFFVRkRMRVZCUVVVc1JVRkJSU3hGUVVGRkxFMUJRVTBzUlVGQlJTeEpRVUZKTEVOQlFVTXNUVUZCVFN4RlFVRkZMRVZCUVVNN1FVRkRNMFFzV1VGQldTeERRVUZETzBGQlEySXNXVUZCV1N4SlFVRkpMRU5CUVVNc1QwRkJUeXhEUVVGRExFdEJRVXNzUlVGQlF6dEJRVU12UWl4UlFVRlJMRU5CUVVNN1FVRkRWQ3hOUVVGTE8wRkJRMHdzU1VGQlNTeFBRVUZQTEVOQlFVTXNUMEZCVHl4SFFVRkhMRWxCUVVrc1QwRkJUeXhEUVVGRExFOUJRVThzUzBGQlN6dEJRVU01UXl4UlFVRlJMRTlCUVU4c1EwRkJReXhQUVVGUExFZEJRVWNzVVVGQlR6dEJRVU5xUXl4SlFVRkpMRU5CUVVNc1JVRkJRenRCUVVOT0xFbEJRVWtzWTBGQll5eERRVUZETEVkQlFVY3NRMEZCUXl4RlFVRkZMRVZCUVVVc1QwRkJUeXhGUVVGRE8wRkJRMjVETEVsQlFVa3NUMEZCVHl4UFFVRlBMRU5CUVVNc1QwRkJUenRCUVVNeFFpeERRVUZETzBGQlEwUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTEZOQlFWTXNVMEZCVXl4RFFVRkRMRVZCUVVVc1JVRkJSU3hQUVVGUExFVkJRVVU3UVVGRGFFTXNTVUZCU1N4RlFVRkZMRU5CUVVNc1RVRkJUU3hIUVVGSExFdEJRVWs3UVVGRGNFSXNTVUZCU1N4SlFVRkpMRTlCUVU4c1EwRkJReXhOUVVGTkxFVkJRVVU3UVVGRGVFSXNVVUZCVVN4RlFVRkZMRU5CUVVNc1RVRkJUU3hIUVVGRk8wRkJRMjVDTEVsQlFVa3NRMEZCUXp0QlFVTk1MRWxCUVVrc1QwRkJUeXhQUVVGUExFTkJRVU1zVDBGQlR5eERRVUZETEVsQlFVa3NRMEZCUXp0QlFVTm9ReXhEUVVGRE8wRkJRMFE3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1UwRkJVeXhsUVVGbExFTkJRVU1zUzBGQlN5eEZRVUZGTzBGQlEyaERMRWxCUVVrc1RVRkJUU3hQUVVGUExFZEJRVWNzWTBGQll5eERRVUZETEVkQlFVY3NRMEZCUXl4TFFVRkxMRU5CUVVNc1RVRkJUU3hGUVVGRE8wRkJRM0JFTEVsQlFVa3NTVUZCU1N4UFFVRlBMRWxCUVVrc1MwRkJTeXhEUVVGRExGbEJRVmtzUzBGQlN5eFpRVUZaTEVsQlFVa3NRMEZCUXl4TFFVRkxMRU5CUVVNc1lVRkJZU3hKUVVGSkxFVkJRVVVzVFVGQlRTeFBRVUZQTEVOQlFVTXNUVUZCVFR0QlFVTjRSeXhaUVVGWkxFOUJRVThzUTBGQlF5eEZRVUZGTEVOQlFVTXNVMEZCVXl4RFFVRkRMRkZCUVZFc1EwRkJReXhYUVVGWExFTkJRVU03UVVGRGRFUXNXVUZCV1N4TlFVRk5MRU5CUVVNc1owSkJRV2RDTEVOQlFVTXNUMEZCVHl4RFFVRkRMRVZCUVVVc1JVRkJSU3hQUVVGUExFTkJRVU1zVFVGQlRTeEpRVUZKTEVsQlFVa3NRMEZCUXl4RFFVRkRMRlZCUVZVc1MwRkJTeXhSUVVGUkxFVkJRVVU3UVVGRGFrY3NVVUZCVVN4UFFVRlBMRU5CUVVNc1NVRkJTU3hEUVVGRExFbEJRVWtzUlVGQlF6dEJRVU14UWl4SlFVRkpMRU5CUVVNN1FVRkRUQ3hEUVVGRE8wRkJRMFE3UVVGRFFTeFJRVUZSTEVOQlFVTXNaMEpCUVdkQ0xFTkJRVU1zWlVGQlpTeEZRVUZGTEdWQlFXVXNSVUZCUlN4SlFVRkpMRU5CUVVNc1EwRkJRenRCUVVOc1JTeFJRVUZSTEVOQlFVTXNaMEpCUVdkQ0xFTkJRVU1zYTBKQlFXdENMRVZCUVVVc1pVRkJaU3hGUVVGRkxFbEJRVWtzUTBGQlF5eERRVUZETzBGQlEzSkZPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNVMEZCVXl4VlFVRlZMRU5CUVVNc1JVRkJSU3hGUVVGRk8wRkJRM2hDTEVsQlFVa3NTMEZCU3l4TlFVRk5MRWxCUVVrc1NVRkJTU3hGUVVGRkxFTkJRVU1zVTBGQlV5eEZRVUZGTzBGQlEzSkRMRkZCUVZFc1NVRkJTU3hKUVVGSkxFTkJRVU1zVlVGQlZTeERRVUZETEV0QlFVc3NRMEZCUXl4SlFVRkpMRU5CUVVNc1NVRkJTU3hEUVVGRExGVkJRVlVzUTBGQlF5eE5RVUZOTEVOQlFVTXNSVUZCUlR0QlFVTm9SU3haUVVGWkxFOUJRVThzU1VGQlNTeERRVUZETEV0QlFVc3NRMEZCUXl4RFFVRkRMRU5CUVVNc1EwRkJRenRCUVVOcVF5eFJRVUZSTEVOQlFVTTdRVUZEVkN4SlFVRkpMRU5CUVVNN1FVRkRUQ3hKUVVGSkxFOUJRVThzU1VGQlNTeERRVUZETzBGQlEyaENMRU5CUVVNN1FVRkRSRHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEVzUlVGQlJTeERRVUZETEUxQlFVMHNSMEZCUnl4VlFVRlZMRVZCUVVVc1JVRkJSU3hKUVVGSkxFVkJRVVVzVDBGQlR5eEZRVUZGTzBGQlEzcERPMEZCUTBFc1NVRkJTU3hKUVVGSkxFOUJRVThzU1VGQlNTeExRVUZMTEZGQlFWRXNTVUZCU1N4SlFVRkpMRXRCUVVzc1NVRkJTU3hGUVVGRk8wRkJRMjVFTEZGQlFWRXNUMEZCVHl4SFFVRkhMRXRCUVVrN1FVRkRkRUlzVVVGQlVTeEpRVUZKTEVkQlFVY3NUMEZCVHl4RFFVRkRMRXRCUVVrN1FVRkRNMElzU1VGQlNTeERRVUZETEUxQlFVMDdRVUZEV0N4UlFVRlJMRTlCUVU4c1IwRkJSeXhQUVVGUExFbEJRVWtzUjBGQlJUdEJRVU12UWl4SlFVRkpMRU5CUVVNN1FVRkRURHRCUVVOQk8wRkJRMEVzU1VGQlNTeE5RVUZOTEZGQlFWRXNSMEZCUnl4RlFVRkZMRU5CUVVNc1UwRkJVeXhEUVVGRExGRkJRVkVzUTBGQlF5eFhRVUZYTEVOQlFVTXNRMEZCUXp0QlFVTjRSQ3hKUVVGSkxFbEJRVWtzU1VGQlNTeExRVUZMTEVsQlFVa3NTVUZCU1N4SlFVRkpMRXRCUVVzc1UwRkJVeXhGUVVGRk8wRkJRemRETEZGQlFWRXNTVUZCU1N4SFFVRkhMRk5CUVZFN1FVRkRka0lzU1VGQlNTeERRVUZETzBGQlEwdzdRVUZEUVR0QlFVTkJMRWxCUVVrc1RVRkJUU3hQUVVGUExFZEJRVWNzWTBGQll5eERRVUZETEVkQlFVY3NRMEZCUXl4RlFVRkZMRVZCUVVNN1FVRkRNVU1zU1VGQlNTeEpRVUZKTEU5QlFVOHNSVUZCUlR0QlFVTnFRaXhSUVVGUkxFbEJRVWtzUTBGQlF5eEpRVUZKTEVWQlFVVTdRVUZEYmtJc1dVRkJXU3hKUVVGSkxFOUJRVThzUTBGQlF5eE5RVUZOTEV0QlFVc3NVMEZCVXl4RlFVRkZPMEZCUXpsRExHZENRVUZuUWl4UFFVRlBMRU5CUVVNc1RVRkJUU3hIUVVGSExFOUJRVThzUTBGQlF5eFBRVUZOTzBGQlF5OURMRmxCUVZrc1EwRkJRenRCUVVOaUxGbEJRVmtzVDBGQlR5eFBRVUZQTEVOQlFVTXNUMEZCVHp0QlFVTnNReXhSUVVGUkxFTkJRVU03UVVGRFZDeFJRVUZSTEU5QlFVOHNRMEZCUXl4SlFVRkpMRWRCUVVVN1FVRkRkRUlzU1VGQlNTeERRVUZETzBGQlEwdzdRVUZEUVR0QlFVTkJMRWxCUVVrc1NVRkJTU3hEUVVGRExFbEJRVWtzU1VGQlNTeFJRVUZSTEVWQlFVVTdRVUZETTBJc1VVRkJVU3hQUVVGUExGTkJRVk1zUTBGQlF5eEZRVUZGTEVWQlFVVXNUMEZCVHl4RFFVRkRPMEZCUTNKRExFbEJRVWtzUTBGQlF6dEJRVU5NTzBGQlEwRTdRVUZEUVN4SlFVRkpMRTFCUVUwc1RVRkJUU3hIUVVGSExGVkJRVlVzUTBGQlF5eEZRVUZGTEVWQlFVTTdRVUZEYWtNc1NVRkJTU3hOUVVGTkxGVkJRVlVzUjBGQlJ5eFBRVUZQTEVOQlFVTXNWVUZCVlN4SlFVRkpMRTlCUVUwN1FVRkRia1FzU1VGQlNTeEpRVUZKTEZWQlFWVXNTMEZCU3l4TlFVRk5MRVZCUVVVN1FVRkRMMElzVVVGQlVTeEpRVUZKTEUxQlFVMHNSVUZCUlR0QlFVTndRaXhaUVVGWkxFVkJRVVVzUTBGQlF5eFRRVUZUTEVOQlFVTXNUVUZCVFN4RFFVRkRMRU5CUVVNc1IwRkJSeXhGUVVGRkxFMUJRVTBzUTBGQlF5eERRVUZETEVWQlFVTTdRVUZETDBNc1VVRkJVU3hEUVVGRE8wRkJRMVFzVVVGQlVTeEpRVUZKTEVOQlFVTXNRMEZCUXl4TlFVRk5MRVZCUVVVc1VVRkJVU3hEUVVGRExFTkJRVU1zVVVGQlVTeERRVUZETEZWQlFWVXNRMEZCUXl4RlFVRkZPMEZCUTNSRUxGbEJRVmtzUlVGQlJTeERRVUZETEZOQlFWTXNRMEZCUXl4SFFVRkhMRU5CUVVNc1EwRkJReXhIUVVGSExFVkJRVVVzVlVGQlZTeERRVUZETEVOQlFVTXNSVUZCUXp0QlFVTm9SQ3hSUVVGUkxFTkJRVU03UVVGRFZDeEpRVUZKTEVOQlFVTTdRVUZEVEN4SlFVRkpMRVZCUVVVc1EwRkJReXhUUVVGVExFTkJRVU1zVFVGQlRTeERRVUZETEdGQlFXRXNSVUZCUlN4RFFVRkRMRU5CUVVNc1QwRkJUeXhEUVVGRExFOUJRVThzUlVGQlF6dEJRVU42UkR0QlFVTkJPMEZCUTBFc1NVRkJTU3hKUVVGSkxFbEJRVWtzU1VGQlNTeEZRVUZGTEVOQlFVTXNUVUZCVFN4RlFVRkZPMEZCUXpOQ0xGRkJRVkVzUlVGQlJTeERRVUZETEUxQlFVMHNSMEZCUnl4TlFVRkxPMEZCUTNwQ0xFbEJRVWtzUTBGQlF6dEJRVU5NTzBGQlEwRTdRVUZEUVN4SlFVRkpMRVZCUVVVc1EwRkJReXhOUVVGTkxFTkJRVU1zUlVGQlJTeEZRVUZETzBGQlEycENPMEZCUTBFN1FVRkRRU3hKUVVGSkxFVkJRVVVzUTBGQlF5eFRRVUZUTEVOQlFVTXNUVUZCVFN4RFFVRkRMRmRCUVZjc1JVRkJSU3hEUVVGRExFbEJRVWtzUlVGQlF6dEJRVU16UXp0QlFVTkJPMEZCUTBFc1NVRkJTU3hKUVVGSkxFbEJRVWtzUlVGQlJUdEJRVU5rTEZGQlFWRXNUMEZCVHl4UFFVRlBMRU5CUVVNc1QwRkJUeXhEUVVGRExFbEJRVWtzUTBGQlF6dEJRVU53UXl4SlFVRkpMRU5CUVVNN1FVRkRURHRCUVVOQk8wRkJRMEVzU1VGQlNTeE5RVUZOTEUxQlFVMHNSMEZCUnl4RFFVRkRMRTlCUVU4c1EwRkJReXhOUVVGTkxFbEJRVWtzUlVGQlJTeEZRVUZGTEU5QlFVOHNRMEZCUXl4VFFVRlRMRVZCUVVVc1NVRkJTU3hGUVVGRE8wRkJRMnhGTEVsQlFVa3NUVUZCVFN4RlFVRkZMRWRCUVVjc1RVRkJUU3hEUVVGRExHZENRVUZuUWl4RFFVRkRMRVZCUVVVc1JVRkJSU3hOUVVGTkxFbEJRVWtzU1VGQlNTeEZRVUZETzBGQlF6RkVMRWxCUVVrc1NVRkJTU3hGUVVGRkxFTkJRVU1zVlVGQlZTeExRVUZMTEZOQlFWTTdRVUZEYmtNc1dVRkJXU3hGUVVGRkxFTkJRVU1zYTBKQlFXdENMRU5CUVVNc1MwRkJTeXhEUVVGRExFZEJRVWNzUTBGQlF5eERRVUZETEVsQlFVa3NRMEZCUXl4UlFVRlJMRWxCUVVrc1EwRkJReXhMUVVGTExFVkJRVVVzV1VGQldTeERRVUZETEVOQlFVTXNVVUZCVVN4RFFVRkRMRkZCUVZFc1EwRkJReXhKUVVGSkxFVkJRVVVzUTBGQlF5eERRVUZETEVWQlFVVTdRVUZEYUVnc1VVRkJVU3hQUVVGUExGZEJRVmNzUTBGQlF5eEZRVUZGTEVWQlFVVXNUMEZCVHl4RFFVRkRPMEZCUTNaRExFbEJRVWtzUTBGQlF6dEJRVU5NTzBGQlEwRTdRVUZEUVN4SlFVRkpMRTlCUVU4c1UwRkJVeXhEUVVGRExFVkJRVVVzUlVGQlJTeFBRVUZQTEVOQlFVTTdRVUZEYWtNc1JVRkJRenRCUVVORU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRVZCUVVVc1EwRkJReXhUUVVGVExFZEJRVWNzVlVGQlZTeEZRVUZGTEVWQlFVVTdRVUZETjBJc1NVRkJTU3hQUVVGUExFTkJRVU1zUlVGQlJTeERRVUZETEZOQlFWTXNRMEZCUXl4UlFVRlJMRU5CUVVNc1YwRkJWeXhEUVVGRExFTkJRVU03UVVGREwwTXNSVUZCUXp0QlFVTkVPMEZCUTJVc1JVRkJSU3hEUVVGRExFMUJRVTA3TzBGRGVreDRRaXhOUVVGTkxFMUJRVTBzUjBGQlJ6dEJRVU5tTzBGQlEwRXNTVUZCU1N4TlFVRk5MRVZCUVVVc1EwRkJReXhKUVVGSkxFTkJRVU03UVVGRGJFSTdRVUZEUVN4SlFVRkpMRTFCUVUwc1JVRkJSU3hEUVVGRExFbEJRVWtzUTBGQlF5eEhRVUZITEVOQlFVTXNSMEZCUnl4RFFVRkRPMEZCUXpGQ08wRkJRMEVzU1VGQlNTeFBRVUZQTEVWQlFVVXNRMEZCUXl4SlFVRkpMRU5CUVVNc1IwRkJSeXhKUVVGSkxFTkJRVU1zUjBGQlJ5eERRVUZETEVOQlFVTXNSMEZCUnl4RFFVRkRMRVZCUVVVc1EwRkJReXhEUVVGRE8wRkJRM2hETzBGQlEwRXNTVUZCU1N4VFFVRlRMRVZCUVVVc1EwRkJRenRCUVVOb1FpeFJRVUZSTEVOQlFVTXNSMEZCUnl4SFFVRkhPMEZCUTJZc1kwRkJZeXhEUVVGRExFZEJRVWNzUTBGQlF5eEhRVUZITEVOQlFVTXNSMEZCUnl4RFFVRkRPMEZCUXpOQ0xHTkJRV01zUTBGQlF5eEhRVUZITEVsQlFVa3NRMEZCUXl4SFFVRkhMRU5CUVVNc1JVRkJSU3hIUVVGSExFTkJRVU1zUjBGQlJ5eERRVUZETEVWQlFVVXNRMEZCUXl4RFFVRkRMRWRCUVVjc1EwRkJRenRCUVVNM1F5eExRVUZMTzBGQlEwdzdRVUZEUVN4RFFVRkRPenRCUTFoRU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNUVUZCVFN4blFrRkJaMElzUjBGQlJ5eEpRVUZKTEU5QlFVOHNSVUZCUlN4RFFVRkRPMEZCUTNaRE8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeEZRVUZGTEVOQlFVTXNVVUZCVVN4SFFVRkhMRlZCUVZVc1QwRkJUeXhGUVVGRkxFOUJRVThzUlVGQlJUdEJRVU14UXl4SlFVRkpMRWxCUVVrc1EwRkJReXh0UWtGQmJVSXNRMEZCUXl4UFFVRlBMRU5CUVVNc1JVRkJSVHRCUVVOMlF5eFJRVUZSTEU5QlFVOHNSMEZCUnl4UFFVRlBMRWxCUVVrc1JVRkJSU3hEUVVGRE8wRkJRMmhETEZGQlFWRXNUMEZCVHl4SFFVRkhMRTFCUVUwc1EwRkJRenRCUVVONlFpeEpRVUZKTEVOQlFVTTdRVUZEVEN4SlFVRkpMRTFCUVUwN1FVRkRWaXhSUVVGUkxFZEJRVWNzUjBGQlJ5eEpRVUZKTzBGQlEyeENMRkZCUVZFc1NVRkJTU3hIUVVGSExFbEJRVWs3UVVGRGJrSXNVVUZCVVN4UlFVRlJMRWRCUVVjc1NVRkJTVHRCUVVOMlFpeFJRVUZSTEUxQlFVMHNSVUZCUlN4UlFVRlJMRWRCUVVjc1UwRkJVenRCUVVOd1F5eExRVUZMTEVkQlFVY3NUMEZCVHl4RFFVRkRPMEZCUTJoQ08wRkJRMEVzU1VGQlNTeFpRVUZaTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkRNVUk3UVVGRFFTeEpRVUZKTEUxQlFVMHNVVUZCVVN4SFFVRkhMRTlCUVU4c1VVRkJVU3hMUVVGTExGVkJRVlVzUjBGQlJ5eFJRVUZSTEVkQlFVY3NUVUZCVFN4RFFVRkRMRkZCUVZFc1EwRkJReXhKUVVGSkxFMUJRVTBzUTBGQlF5eFBRVUZQTEVOQlFVTTdRVUZEY0VjN1FVRkRRU3hKUVVGSkxFMUJRVTBzVVVGQlVTeEhRVUZITEZsQlFWa3NRMEZCUXl4UFFVRlBMRU5CUVVNc1EwRkJRenRCUVVNelF5eEpRVUZKTEUxQlFVMHNVMEZCVXl4SFFVRkhMR0ZCUVdFc1EwRkJReXhQUVVGUExFTkJRVU1zUTBGQlF6dEJRVU0zUXp0QlFVTkJMRWxCUVVrc1RVRkJUU3hOUVVGTkxFZEJRVWNzUjBGQlJ5eEpRVUZKTEZGQlFWRXNRMEZCUXp0QlFVTnVReXhKUVVGSkxFMUJRVTBzVDBGQlR5eEhRVUZITEVsQlFVa3NTVUZCU1N4VFFVRlRMRU5CUVVNN1FVRkRkRU03UVVGRFFTeEpRVUZKTEUxQlFVMHNVVUZCVVN4SFFVRkhMRTFCUVUwc1IwRkJSeXhSUVVGUkxFTkJRVU03UVVGRGRrTXNTVUZCU1N4TlFVRk5MRk5CUVZNc1IwRkJSeXhQUVVGUExFZEJRVWNzVTBGQlV5eERRVUZETzBGQlF6RkRPMEZCUTBFc1NVRkJTU3hKUVVGSkxGRkJRVkVzUzBGQlN5eERRVUZETEVsQlFVa3NVMEZCVXl4TFFVRkxMRU5CUVVNc1JVRkJSVHRCUVVNelF5eFJRVUZSTEU5QlFVOHNUMEZCVHl4RFFVRkRMRTlCUVU4c1EwRkJReXhGUVVGRkxGTkJRVk1zUlVGQlJTeEpRVUZKTEVWQlFVVXNRMEZCUXl4RFFVRkRPMEZCUTNCRUxFbEJRVWtzUTBGQlF6dEJRVU5NTzBGQlEwRXNTVUZCU1N4SlFVRkpMRkZCUVZFc1NVRkJTU3hEUVVGRExFVkJRVVU3UVVGRGRrSXNVVUZCVVN4VFFVRlRMRU5CUVVNc1QwRkJUeXhGUVVGRkxFOUJRVThzUlVGQlJTeE5RVUZOTEVOQlFVTXNRMEZCUXp0QlFVTTFReXhSUVVGUkxFOUJRVThzVDBGQlR5eERRVUZETEU5QlFVOHNRMEZCUXl4RlFVRkZMRk5CUVZNc1JVRkJSU3hKUVVGSkxFVkJRVVVzUTBGQlF5eERRVUZETzBGQlEzQkVMRWxCUVVrc1EwRkJRenRCUVVOTU8wRkJRMEVzU1VGQlNTeE5RVUZOTEZOQlFWTXNSMEZCUnl4WFFVRlhMRU5CUVVNc1IwRkJSeXhGUVVGRkxFTkJRVU03UVVGRGVFTTdRVUZEUVN4SlFVRkpMRTlCUVU4c1NVRkJTU3hQUVVGUExFTkJRVU1zVDBGQlR5eEpRVUZKTzBGQlEyeERMRkZCUVZFc1RVRkJUU3hUUVVGVExFZEJRVWM3UVVGRE1VSXNXVUZCV1N4TlFVRk5MRVZCUVVVc1RVRkJUU3hQUVVGUExFTkJRVU1zUlVGQlJTeFRRVUZUTEVWQlFVVXNTMEZCU3l4RlFVRkZMRU5CUVVNN1FVRkRka1FzVTBGQlV5eERRVUZETzBGQlExWXNVVUZCVVN4blFrRkJaMElzUTBGQlF5eEhRVUZITEVOQlFVTXNUMEZCVHl4RlFVRkZMRk5CUVZNc1EwRkJReXhEUVVGRE8wRkJRMnBFTzBGQlEwRXNVVUZCVVN4TlFVRk5MRWxCUVVrc1IwRkJSeXhIUVVGSExFbEJRVWs3UVVGRE5VSXNXVUZCV1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhKUVVGSkxFTkJRVU1zUjBGQlJ5eERRVUZETEVOQlFVTXNSMEZCUnl4SFFVRkhMRk5CUVZNc1MwRkJTeXhSUVVGUkxFZEJRVWNzU1VGQlNTeERRVUZETEVWQlFVVXNRMEZCUXl4RFFVRkRMRU5CUVVNN1FVRkRhRVlzV1VGQldTeE5RVUZOTEV0QlFVc3NSMEZCUnl4UlFVRlJMRU5CUVVNc1VVRkJVU3hEUVVGRExFTkJRVU03UVVGRE4wTXNXVUZCV1N4VFFVRlRMRU5CUVVNc1QwRkJUeXhGUVVGRkxGTkJRVk1zUjBGQlJ5eFRRVUZUTEVkQlFVY3NTMEZCU3l4RlFVRkZMRkZCUVZFc1IwRkJSeXhSUVVGUkxFZEJRVWNzUzBGQlN5eERRVUZETEVOQlFVTTdRVUZETTBZc1dVRkJXU3hKUVVGSkxGRkJRVkVzUjBGQlJ5eERRVUZETEVWQlFVVTdRVUZET1VJc1owSkJRV2RDTEZOQlFWTXNRMEZCUXl4TFFVRkxMRWRCUVVjc2NVSkJRWEZDTEVOQlFVTXNTVUZCU1N4RFFVRkRMRU5CUVVNN1FVRkRPVVFzV1VGQldTeERRVUZETEUxQlFVMDdRVUZEYmtJc1owSkJRV2RDTEdkQ1FVRm5RaXhEUVVGRExFMUJRVTBzUTBGQlF5eFBRVUZQTEVOQlFVTXNRMEZCUXp0QlFVTnFSQ3huUWtGQlowSXNUMEZCVHl4RFFVRkRMRVZCUVVVc1UwRkJVeXhGUVVGRkxFbEJRVWtzUlVGQlJTeERRVUZETEVOQlFVTTdRVUZETjBNc1dVRkJXU3hEUVVGRE8wRkJRMklzVVVGQlVTeERRVUZETEVOQlFVTTdRVUZEVml4UlFVRlJMRk5CUVZNc1EwRkJReXhMUVVGTExFZEJRVWNzY1VKQlFYRkNMRU5CUVVNc1NVRkJTU3hEUVVGRExFTkJRVU03UVVGRGRFUXNTVUZCU1N4RFFVRkRMRU5CUVVNc1EwRkJRenRCUVVOUUxFVkJRVU03UVVGRFJEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1UwRkJVeXhaUVVGWkxFTkJRVU1zVDBGQlR5eEZRVUZGTzBGQlF5OUNMRWxCUVVrc1RVRkJUU3hUUVVGVExFZEJRVWNzWjBKQlFXZENMRU5CUVVNc1IwRkJSeXhEUVVGRExFOUJRVThzUTBGQlF5eERRVUZETzBGQlEzQkVMRWxCUVVrc1NVRkJTU3hEUVVGRExGTkJRVk1zUlVGQlJUdEJRVU53UWl4UlFVRlJMRTlCUVU4N1FVRkRaaXhKUVVGSkxFTkJRVU03UVVGRFRDeEpRVUZKTEc5Q1FVRnZRaXhEUVVGRExGTkJRVk1zUTBGQlF5eExRVUZMTEVOQlFVTXNRMEZCUXp0QlFVTXhReXhKUVVGSkxHZENRVUZuUWl4RFFVRkRMRTFCUVUwc1EwRkJReXhQUVVGUExFTkJRVU1zUTBGQlF6dEJRVU55UXl4SlFVRkpMRk5CUVZNc1EwRkJReXhOUVVGTkxFVkJRVVVzUTBGQlF6dEJRVU4yUWl4RFFVRkRPMEZCUTBRN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNVMEZCVXl4dFFrRkJiVUlzUTBGQlF5eExRVUZMTEVWQlFVVTdRVUZEY0VNc1NVRkJTU3hQUVVGUExFdEJRVXNzUzBGQlN5eE5RVUZOTEV0QlFVc3NTMEZCU3l4SlFVRkpMRTlCUVU4c1MwRkJTeXhEUVVGRExGTkJRVk1zUzBGQlN5eFJRVUZSTEVsQlFVa3NUMEZCVHl4TFFVRkxMRU5CUVVNc1ZVRkJWU3hMUVVGTExGRkJRVkVzUTBGQlF5eERRVUZETzBGQlEzUklMRU5CUVVNN1FVRkRSRHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc1dVRkJXU3hEUVVGRExFOUJRVThzUlVGQlJUdEJRVU12UWl4SlFVRkpMRTlCUVU4c1QwRkJUeXhMUVVGTExFMUJRVTBzUjBGQlJ5eE5RVUZOTEVOQlFVTXNUMEZCVHl4SFFVRkhMRTlCUVU4c1EwRkJReXhUUVVGVExFTkJRVU03UVVGRGJrVXNRMEZCUXp0QlFVTkVPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNVMEZCVXl4aFFVRmhMRU5CUVVNc1QwRkJUeXhGUVVGRk8wRkJRMmhETEVsQlFVa3NUMEZCVHl4UFFVRlBMRXRCUVVzc1RVRkJUU3hIUVVGSExFMUJRVTBzUTBGQlF5eFBRVUZQTEVkQlFVY3NUMEZCVHl4RFFVRkRMRlZCUVZVc1EwRkJRenRCUVVOd1JTeERRVUZETzBGQlEwUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTEZOQlFWTXNVMEZCVXl4RFFVRkRMRTlCUVU4c1JVRkJSU3hKUVVGSkxFVkJRVVVzUjBGQlJ5eEZRVUZGTzBGQlEzWkRMRWxCUVVrc1NVRkJTU3hQUVVGUExFdEJRVXNzVFVGQlRTeEZRVUZGTzBGQlF6VkNMRkZCUVZFc1RVRkJUU3hEUVVGRExGRkJRVkVzUTBGQlF5eEZRVUZGTEVsQlFVa3NSVUZCUlN4SFFVRkhMRVZCUVVVc1VVRkJVU3hGUVVGRkxFMUJRVTBzUlVGQlJTeERRVUZETEVOQlFVTTdRVUZEZWtRc1VVRkJVU3hQUVVGUE8wRkJRMllzU1VGQlNTeERRVUZETzBGQlEwd3NTVUZCU1N4UFFVRlBMRU5CUVVNc1ZVRkJWU3hIUVVGSExFbEJRVWtzUTBGQlF6dEJRVU01UWl4SlFVRkpMRTlCUVU4c1EwRkJReXhUUVVGVExFZEJRVWNzUjBGQlJ5eERRVUZETzBGQlF6VkNMRU5CUVVNN1FVRkRSRHRCUVVOQk8wRkJRMlVzUlVGQlJTeERRVUZETEZGQlFWRTdPMEZETDBneFFqdEJRVU5CTEVsQlFVa3NUVUZCVFN4SlFVRkpMRU5CUVVNc1RVRkJUU3hEUVVGRExFVkJRVVVzUlVGQlJUdEJRVU14UWl4SlFVRkpMRTFCUVUwc1EwRkJReXhGUVVGRkxFZEJRVWNzUlVGQlJTeERRVUZETzBGQlEyNUNPenM3T3lKOVxuIiwiLy8gY2xpcHMuanNcclxuXHJcbi8vIGltcG9ydCBlanMgZnJvbSAnLi91dGlsL2Vqcy5qcydcclxuaW1wb3J0IGVzY2FwZSBmcm9tICcuL3V0aWwvZXNjYXBlLmpzJ1xyXG5cclxuaW1wb3J0IHVpIGZyb20gJ0Bnb2NsaXBzL3VpLWtpdCdcclxuXHJcbi8qKlxyXG4gKiBQcmVmaWpvIHBhcmEgZXNwZWNpZmljYXIgcmVmZXJlbmNpYXMgYSBjbGlwcyBlbiBpbmNsdXNpb25lcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtzdHJpbmd9XHJcbiAqL1xyXG5jb25zdCBfY2xpcFByZWZpeCA9ICdjbGlwOic7XHJcblxyXG4vKipcclxuICogRXhwcmVzacOzbiBwYXJhIHZlcmlmaWNhciBzaSB1bmEgY2FkZW5hIHNvbG8gY29udGllbmUgZXNwYWNpb3MuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7UmVnRXhwfVxyXG4gKi9cclxuLy8gY29uc3QgX3doaXRlc3BhY2VSZWdleHAgPSAvXlxccyokLztcclxuXHJcbi8qKlxyXG4gKiBNYXBzIHJvb3QgZWxlbWVudHMgdG8gY2xpcHMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxIVE1MRWxlbWVudCwgQ2xpcD59XHJcbiAqL1xyXG5jb25zdCBfcm9vdHMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogU3RvcmVzIHByaXZhdGUgc3RhdGUgZm9yIGNsaXBzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8Q2xpcCwge1xyXG4gKiAgICAgcm9vdDogSFRNTEVsZW1lbnR8bnVsbCxcclxuICogICAgIGxpc3RlbmVyczogTWFwLFxyXG4gKiAgICAgbG9hZFN0YXJ0ZWQ6IGZhbHNlLFxyXG4gKiAgICAgbG9hZFRpbWU6IDAgXHJcbiAqIH0+fVxyXG4gKi9cclxuY29uc3QgX3N0YXRlcyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBTaGFyZWQgc3R5bGUgZWxlbWVudCBjb250YWluaW5nIHRoZSBzdHlsZXMgb2YgcmVnaXN0ZXJlZCBjbGlwcy5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge0hUTUxTdHlsZUVsZW1lbnR8dW5kZWZpbmVkfVxyXG4gKi9cclxubGV0IF9zdHlsZUVsZW1lbnRcclxuXHJcblxyXG4vKipcclxuICogQmFzZSBjbGFzcyBmb3IgY2xpcHMuXHJcbiAqL1xyXG5jbGFzcyBDbGlwIHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEF2YWlsYWJsZSBpbmNsdXNpb24gcG9zaXRpb25zLlxyXG4gICAgICpcclxuICAgICAqIEBlbnVtIHtzdHJpbmd9XHJcbiAgICAgKi9cclxuICAgIHN0YXRpYyBQb3NpdGlvbiA9IE9iamVjdC5mcmVlemUoe1xyXG4gICAgICAgIHN0YXJ0OiAnc3RhcnQnLFxyXG4gICAgICAgIGVuZDogJ2VuZCcsXHJcbiAgICAgICAgYmVmb3JlOiAnYmVmb3JlJyxcclxuICAgICAgICBhZnRlcjogJ2FmdGVyJyxcclxuICAgICAgICByZXBsYWNlOiAncmVwbGFjZSdcclxuICAgIH0pXHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIENsaXAgaW5zdGFuY2UuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBDcmVhdGlvbiBvcHRpb25zLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihvcHRpb25zID0ge30pIHtcclxuICAgICAgICBfc3RhdGVzLnNldCh0aGlzLCB7XHJcbiAgICAgICAgICAgIHJvb3Q6IG51bGwsXHJcbiAgICAgICAgICAgIGxpc3RlbmVyczogbmV3IE1hcCgpLFxyXG4gICAgICAgICAgICBsb2FkU3RhcnRlZDogZmFsc2UsXHJcbiAgICAgICAgICAgIGxvYWRUaW1lOiAwXHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgdGhpcy5jcmVhdGUob3B0aW9ucylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgcm9vdCBlbGVtZW50LlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtFbGVtZW50fG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHJvb3QoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLnJvb3RcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgdHlwZSBuYW1lLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNsaXBOYW1lKCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLmNvbnN0cnVjdG9yLm5hbWVcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsb3Nlc3QgYW5jZXN0b3IgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBwYXJlbnRDbGlwKCkge1xyXG4gICAgICAgIGZvciAobGV0IGVsZW1lbnQgPSB0aGlzLnJvb3Q/LnBhcmVudEVsZW1lbnQ7IGVsZW1lbnQ7IGVsZW1lbnQgPSBlbGVtZW50LnBhcmVudEVsZW1lbnQpIHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICByZXR1cm4gY2xpcFxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gbnVsbFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW1tZWRpYXRlIGNoaWxkIGNsaXBzLCBleGNsdWRpbmcgdGhlaXIgZGVzY2VuZGFudHMuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXBbXX1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2hpbGRDbGlwcygpIHtcclxuICAgICAgICBjb25zdCBjbGlwcyA9IFtdXHJcblxyXG4gICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICBjbGlwcy5wdXNoKGNsaXApXHJcbiAgICAgICAgICAgICAgICByZXR1cm5cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBlbGVtZW50LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCByb290ID0gdGhpcy5yb290XHJcblxyXG4gICAgICAgIGlmIChyb290KSB7XHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2Ygcm9vdC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIGNsaXBzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBOdW1iZXIgb2YgaW1tZWRpYXRlIGNoaWxkIGNsaXBzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtudW1iZXJ9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNoaWxkQ291bnQoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuY2hpbGRDbGlwcy5sZW5ndGhcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFRpbWVzdGFtcCBvZiB0aGUgbGFzdCBzdWNjZXNzZnVsIGRhdGEgbG9hZCwgb3IgemVybyBpZiBub25lIGhhcyBjb21wbGV0ZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge251bWJlcn1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgbG9hZFRpbWUoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLmxvYWRUaW1lXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgY2xpcCBpbnN0YW5jZS4gQ2FsbGVkIGJ5IHRoZSBjb25zdHJ1Y3Rvci5cclxuICAgICAqIFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQ3JlYXRpb24gb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfVxyXG4gICAgICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluY2x1ZGVzIHRoZSBjbGlwIHJlbGF0aXZlIHRvIHRoZSBzcGVjaWZpZWQgdGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtFbGVtZW50fSB0YXJnZXQgVGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Q2xpcC5Qb3NpdGlvbn0gW29wdGlvbnMucG9zaXRpb249Q2xpcC5Qb3NpdGlvbi5lbmRdIFBvc2l0aW9uIHJlbGF0aXZlIHRvIHRoZSB0YXJnZXQgZWxlbWVudC5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuaGlkZGVuPWZhbHNlXSBJbml0aWFsIHZpc2liaWxpdHkgb2YgdGhlIGNsaXAuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxDbGlwPn0gUmVzb2x2ZXMgdG8gdGhpcyBjbGlwIGFmdGVyIHJlYWR5KCkgY29tcGxldGVzLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBpbmNsdWRlKHRhcmdldCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgb3B0aW9ucyA9IHsgLi4ub3B0aW9ucyB9XHJcblxyXG4gICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcyk7XHJcbiAgICAgICAgY29uc3QgcHJldmlvdXMgPSBzdGF0ZS5pbmNsdWRlUHJvbWlzZSA/PyBQcm9taXNlLnJlc29sdmUoKTtcclxuXHJcbiAgICAgICAgcmV0dXJuIGF3YWl0IChzdGF0ZS5pbmNsdWRlUHJvbWlzZSA9IHByZXZpb3VzLmNhdGNoKCgpID0+IHt9KS50aGVuKCgpID0+IFxyXG4gICAgICAgICAgICBfaW5jbHVkZS5jYWxsKHRoaXMsIHRhcmdldCwgb3B0aW9ucykpKTtcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbmRlcnMgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtSZW5kZXJDb250ZXh0fSBjdHggUmVuZGVyaW5nIGNvbnRleHQuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIEFkZGl0aW9uYWwgcmVuZGVyaW5nIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7RG9jdW1lbnRGcmFnbWVudHxFbGVtZW50fHN0cmluZ3xQcm9taXNlPERvY3VtZW50RnJhZ21lbnR8RWxlbWVudHxzdHJpbmc+fSBSZW5kZXJlZCBjb250ZW50LlxyXG4gICAgICovXHJcbiAgICBhc3luYyByZW5kZXIoY3R4LCBvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gVE9ETzogQ3JlbyBxdWUgbGEgaW1wbGVtZW50YWNpw7NuIHBvciBkZWZlY3RvIGRlYmVyw61hIGludGVudGFyIHJlbmRlcml6YXIgbGEgcGxhbnRpbGxhIHBvciBkZWZlY3RvLlxyXG4gICAgICAgIHJldHVybiAvKmh0bWwqL2A8ZGl2IGRhdGEtY2xpcD1cIiR7dGhpcy5jbGlwTmFtZX1cIj48L2Rpdj5gXHJcbiAgICAgICAgLy8gcmV0dXJuIF9yZW5kZXJUZW1wbGF0ZSh0aGlzKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGdlbmVyYXRlZCBjb250ZW50IGFuZCBhZGRzIHRoZSBuZWNlc3NhcnkgZXZlbnQgbGlzdGVuZXJzLiBDYWxsZWQgb24gZXZlcnkgaW5jbHVzaW9uLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5mcmVzaD1mYWxzZV0gV2hldGhlciB0aGUgcm9vdCBlbGVtZW50IHdhcyBuZXdseSBjcmVhdGVkLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR8UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgcmVhZHkob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIExvYWRzIGFkZGl0aW9uYWwgZGF0YS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7KnxQcm9taXNlPCo+fSBEYXRhIHBhc3NlZCB0byB1cGRhdGUoKS5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgbG9hZChvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogVXBkYXRlcyB0aGUgY2xpcCBjb250ZW50IGFmdGVyIGxvYWRpbmcgYWRkaXRpb25hbCBkYXRhLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Kn0gb3B0aW9ucy5kYXRhIExvYWRlZCBkYXRhLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR8UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgYXN5bmMgdXBkYXRlKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWF0ZXMgdGhlIHJlbG9hZCBvZiB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVsb2FkKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsZWFycyB0aGUgY2xpcCBjb250ZW50IHNvIGl0IGNhbiBiZSByZW5kZXJlZCBhZ2Fpbi5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKi9cclxuICAgIGNsZWFyKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFNob3dzIG9yIGhpZGVzIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3Nob3ddIFdoZXRoZXIgdG8gc2hvdyB0aGUgY2xpcC4gSWYgb21pdHRlZCwgdG9nZ2xlcyBpdHMgdmlzaWJpbGl0eS5cclxuICAgICAqL1xyXG4gICAgdG9nZ2xlKHNob3csIG9wdGlvbnMpIHtcclxuICAgICAgICB1aS50b2dnbGUodGhpcy5yb290LCBzaG93LCBvcHRpb25zKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2hlY2tzIHdoZXRoZXIgdGhlIGNsaXAgaXMgdmlzaWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gV2hldGhlciB0aGUgY2xpcCBpcyB2aXNpYmxlLlxyXG4gICAgICovXHJcbiAgICBpc1Zpc2libGUoKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIHRoZSBjbGlwIGZyb20gdGhlIERPTS5cclxuICAgICAqL1xyXG4gICAgcmVtb3ZlKCkge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRGVzdHJveXMgdGhlIGNsaXAgYW5kIHJlbGVhc2VzIGl0cyByZXNvdXJjZXMuXHJcbiAgICAgKi9cclxuICAgIGRlc3Ryb3koKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZWdpc3RlcnMgYW4gZXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oQ2xpcEV2ZW50KTogdm9pZH0gbGlzdGVuZXIgRXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBvbih0eXBlLCBsaXN0ZW5lcikge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICh0eXBlb2YgbGlzdGVuZXIgIT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCBsaXN0ZW5lcjogYSBmdW5jdGlvbiBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgICAgICBsZXQgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAoIWxpc3RlbmVycykge1xyXG4gICAgICAgICAgICBzdGF0ZS5saXN0ZW5lcnMuc2V0KHR5cGUsIGxpc3RlbmVycyA9IG5ldyBTZXQoKSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGxpc3RlbmVycy5hZGQobGlzdGVuZXIpXHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIGFuIGV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKENsaXBFdmVudCk6IHZvaWR9IGxpc3RlbmVyIEV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgb2ZmKHR5cGUsIGxpc3RlbmVyKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBsaXN0ZW5lciAhPT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IGxpc3RlbmVyOiBhIGZ1bmN0aW9uIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcbiAgICAgICAgY29uc3QgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgIGxpc3RlbmVycy5kZWxldGUobGlzdGVuZXIpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzLnNpemUgPT09IDApIHtcclxuICAgICAgICAgICAgICAgIHN0YXRlLmxpc3RlbmVycy5kZWxldGUodHlwZSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEZpcmVzIGFuIGV2ZW50IHN5bmNocm9ub3VzbHkuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd8Q2xpcEV2ZW50fHt0eXBlOiBzdHJpbmcsIGRldGFpbD86ICp9fSBldmVudCBFdmVudCB0byBmaXJlLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBEaXNwYXRjaCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufCdwb3N0J30gW29wdGlvbnMuc3ByZWFkPWZhbHNlXVxyXG4gICAgICogV2hldGhlciB0byBwcm9wYWdhdGUgdG8gZGVzY2VuZGFudHM6IHRydWUgZm9yIHByZW9yZGVyLCAncG9zdCcgZm9yIHBvc3RvcmRlci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIGZpcmUoZXZlbnQsIHsgc3ByZWFkID0gZmFsc2UgfSA9IHt9KSB7XHJcbiAgICAgICAgLy8gU2Ugbm9ybWFsaXphIGVsIGV2ZW50by5cclxuICAgICAgICBpZiAoIShldmVudCBpbnN0YW5jZW9mIENsaXBFdmVudCkpIHtcclxuICAgICAgICAgICAgaWYgKHR5cGVvZiBldmVudCA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50ID0gbmV3IENsaXBFdmVudChldmVudClcclxuICAgICAgICAgICAgfSBlbHNlIGlmICh0eXBlb2YgZXZlbnQgPT09ICdvYmplY3QnICYmIGV2ZW50ICE9PSBudWxsICYmIHR5cGVvZiBldmVudC50eXBlID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgZXZlbnQgPSBuZXcgQ2xpcEV2ZW50KGV2ZW50LnR5cGUsIGV2ZW50LmRldGFpbClcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoXHJcbiAgICAgICAgICAgICAgICAgICAgJ0ludmFsaWQgZXZlbnQ6IGV4cGVjdGVkIGEgdHlwZSBzdHJpbmcsIGEgQ2xpcEV2ZW50LCBvciBhbiBvYmplY3Qgd2l0aCBhIHN0cmluZyBcInR5cGVcIiBwcm9wZXJ0eS4nXHJcbiAgICAgICAgICAgICAgICApXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHZhbGlkYW4gbGFzIG9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICAgIGlmIChzcHJlYWQgIT09IGZhbHNlICYmIHNwcmVhZCAhPT0gdHJ1ZSAmJiBzcHJlYWQgIT09ICdwb3N0Jykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHNwcmVhZDogZXhwZWN0ZWQgZmFsc2UsIHRydWUsIG9yIFwicG9zdFwiLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBldmVudFN0YXRlID0gX2V2ZW50U3RhdGVzLmdldChldmVudClcclxuXHJcbiAgICAgICAgLy8gU2UgaW1waWRlIGVtaXRpciBsYSBtaXNtYSBpbnN0YW5jaWEgZGVsIGV2ZW50byBtaWVudHJhcyBzZSBlc3TDoSBwcm9jZXNhbmRvLlxyXG4gICAgICAgIGlmIChldmVudFN0YXRlLnRhcmdldCAhPT0gbnVsbCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgZXZlbnQgaXMgYWxyZWFkeSBiZWluZyBkaXNwYXRjaGVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBkaXNwYXRjaCA9IGNsaXAgPT4ge1xyXG4gICAgICAgICAgICAvLyBTZSBwcm9wYWdhIGVuIHBvc3RvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gJ3Bvc3QnKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGNsaXAuY2hpbGRDbGlwcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGRpc3BhdGNoKGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBTZSBlamVjdXRhbiBsb3MgbGlzdGVuZXJzIGRlIGVzdGUgY2xpcC5cclxuICAgICAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldChjbGlwKVxyXG4gICAgICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KGV2ZW50LnR5cGUpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBwcmV2aW91c1RhcmdldCA9IGV2ZW50U3RhdGUuY3VycmVudFRhcmdldFxyXG4gICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gY2xpcFxyXG5cclxuICAgICAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZm9yIChjb25zdCBsaXN0ZW5lciBvZiBbLi4ubGlzdGVuZXJzXSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbGlzdGVuZXIuY2FsbChjbGlwLCBldmVudClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zb2xlLmVycm9yKFxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGBFcnJvciBjYWxsaW5nIGV2ZW50IGxpc3RlbmVyIFwiJHtldmVudC50eXBlfVwiIGluIGNsaXAgXCIke2NsaXAuY2xpcE5hbWV9XCI6YCxcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBlcnJcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH0gZmluYWxseSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gcHJldmlvdXNUYXJnZXRcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgLy8gU2UgcHJvcGFnYSBlbiBwcmVvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gdHJ1ZSkge1xyXG4gICAgICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBjbGlwLmNoaWxkQ2xpcHMpIHtcclxuICAgICAgICAgICAgICAgICAgICBkaXNwYXRjaChjaGlsZClcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSB0aGlzXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIGRpc3BhdGNoKHRoaXMpXHJcbiAgICAgICAgfSBmaW5hbGx5IHtcclxuICAgICAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSBudWxsXHJcbiAgICAgICAgICAgIGV2ZW50U3RhdGUuY3VycmVudFRhcmdldCA9IG51bGxcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFBlcmZvcm1zIHRoZSBjbGlwIGluY2x1c2lvbi5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHRoaXMge0NsaXB9XHJcbiAqIEBzZWUgQ2xpcCNpbmNsdWRlXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgLy8gU2UgdmFsaWRhIGVsIGRlc3Rpbm8uXHJcbiAgICBpZiAoIXRhcmdldCB8fCAodGFyZ2V0Lm5vZGVUeXBlICE9PSBOb2RlLkVMRU1FTlRfTk9ERSAmJiB0YXJnZXQubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgdGFyZ2V0OiBtdXN0IGJlIGFuIEVsZW1lbnQgb3IgQ29tbWVudC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHZhbGlkYSBsYSBwb3NpY2nDs24gZXNwZWNpZmljYWRhIHkgc2UgcmV0aXJhIGxhIG9wY2nDs24gcGFyYSBldml0YXIgYXJyYXN0cmFybGEuXHJcbiAgICBjb25zdCBwb3NpdGlvbiA9IG9wdGlvbnMucG9zaXRpb24gPz8gQ2xpcC5Qb3NpdGlvbi5lbmRcclxuICAgIGlmICghT2JqZWN0LnZhbHVlcyhDbGlwLlBvc2l0aW9uKS5pbmNsdWRlcyhwb3NpdGlvbikpIHtcclxuICAgICAgICB0aHJvdyBuZXcgUmFuZ2VFcnJvcihgSW52YWxpZCBwb3NpdGlvbjogJHtTdHJpbmcocG9zaXRpb24pfS5gKVxyXG4gICAgfVxyXG4gICAgZGVsZXRlIG9wdGlvbnMucG9zaXRpb25cclxuXHJcbiAgICAvLyBMb3MgY29tZW50YXJpb3Mgbm8gcHVlZGVuIGNvbnRlbmVyIG5vZG9zLlxyXG4gICAgaWYgKHRhcmdldC5ub2RlVHlwZSA9PT0gTm9kZS5DT01NRU5UX05PREUgJiYgKHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLnN0YXJ0IHx8IHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLmVuZCkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHBvc2l0aW9uOiBzdGFydCBhbmQgZW5kIHJlcXVpcmUgYW4gRWxlbWVudCB0YXJnZXQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBjb21wcnVlYmEgbGFzIHBvc2ljaW9uZXMgcXVlIHJlcXVpZXJlbiBxdWUgZWwgZWxlbWVudG8gZGVzdGlubyBlc3TDqSBjb250ZW5pZG8gZW4gb3RybyBlbGVtZW50by5cclxuICAgIGlmIChbQ2xpcC5Qb3NpdGlvbi5iZWZvcmUsIENsaXAuUG9zaXRpb24uYWZ0ZXIsIENsaXAuUG9zaXRpb24ucmVwbGFjZV0uaW5jbHVkZXMocG9zaXRpb24pICYmICF0YXJnZXQucGFyZW50Tm9kZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgdGFyZ2V0OiBtdXN0IGhhdmUgYSBwYXJlbnQgbm9kZSBmb3IgcG9zaXRpb24gXCIke3Bvc2l0aW9ufVwiLmApXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVjdXBlcmEgZWwgZXN0YWRvIGRlbCBjbGlwLlxyXG4gICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgIC8vIFNlIGdlbmVyYSBsYSByYcOteiBzaSB0b2RhdsOtYSBubyBleGlzdGUuICAgIFxyXG4gICAgbGV0IHJvb3QgPSBzdGF0ZS5yb290LCBmcmVzaCA9IGZhbHNlXHJcbiAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICBjb25zdCBjdHggPSBuZXcgUmVuZGVyQ29udGV4dCh0aGlzKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGxldCByZXN1bHRcclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICByZXN1bHQgPSBhd2FpdCB0aGlzLnJlbmRlcihjdHgsIG9wdGlvbnMpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHJlbmRlciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSk7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0ID09IG51bGwpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgTWlzc2luZyByZW5kZXIgb3V0cHV0IGZvciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0Lm5vZGVUeXBlID09PSBOb2RlLkVMRU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICByb290ID0gcmVzdWx0O1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGlmICh0eXBlb2YgcmVzdWx0ID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgY3R4LnByaW50KHJlc3VsdClcclxuICAgICAgICAgICAgICAgIHJlc3VsdCA9IGF3YWl0IGN0eC5yZXNvbHZlKClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKHJlc3VsdC5ub2RlVHlwZSA9PT0gTm9kZS5ET0NVTUVOVF9GUkFHTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IG5vZGUgb2YgcmVzdWx0LmNoaWxkTm9kZXMpIHtcclxuICAgICAgICAgICAgICAgICAgICBpZiAobm9kZS5ub2RlVHlwZSA9PT0gTm9kZS5FTEVNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHJvb3QpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ011bHRpcGxlIHJvb3QgZWxlbWVudHMgYXJlIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICAgICAgcm9vdCA9IG5vZGVcclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgPT09IE5vZGUuVEVYVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChub2RlLmRhdGEudHJpbSgpLmxlbmd0aCA+IDApIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RleHQgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50IGlzIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuc3VwcG9ydGVkIG5vZGUgdHlwZSAoJHtub2RlLm5vZGVUeXBlfSkgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50LmApXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignTWlzc2luZyBjbGlwIHJvb3Q6IHJlbmRlcigpIG11c3QgcmV0dXJuIGFuIEVsZW1lbnQsICcgKyBcclxuICAgICAgICAgICAgICAgICdvciBhIERvY3VtZW50RnJhZ21lbnQvSFRNTCBzdHJpbmcgY29udGFpbmluZyBhIHNpbmdsZSByb290IGVsZW1lbnQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBxdWUgZWwgbWlzbW8gZWxlbWVudG8gbm8gZXN0w6kgYXNvY2lhZG8gYSBvdHJvIGNsaXAuXHJcbiAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQocm9vdClcclxuICAgICAgICBpZiAoY2xpcCAmJiBjbGlwICE9PSB0aGlzKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ0NsaXAgcm9vdCBhbHJlYWR5IGJlbG9uZ3MgdG8gYW5vdGhlciBjbGlwLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSBpZGVudGlmaWNhIGVsIGVsZW1lbnRvIHJhw616IGRlbCBjbGlwLlxyXG4gICAgICAgIHJvb3Quc2V0QXR0cmlidXRlKCdkYXRhLWNsaXAnLCB0aGlzLmNsaXBOYW1lKVxyXG5cclxuICAgICAgICAvLyBTZSBpbmRpY2EgcXVlIGxhIHJhw616IGVzIGRlIHJlY2llbnRlIGNyZWFjacOzbi5cclxuICAgICAgICBmcmVzaCA9IHRydWVcclxuICAgIH1cclxuXHJcbiAgICAvLyBFbCBkZXN0aW5vIHB1ZWRlIGhhYmVyIGNhbWJpYWRvIGR1cmFudGUgZWwgcmVuZGVyaXphZG8uXHJcbiAgICBpZiAoW0NsaXAuUG9zaXRpb24uYmVmb3JlLCBDbGlwLlBvc2l0aW9uLmFmdGVyLCBDbGlwLlBvc2l0aW9uLnJlcGxhY2VdLmluY2x1ZGVzKHBvc2l0aW9uKSAmJiAhdGFyZ2V0LnBhcmVudE5vZGUpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgdGFyZ2V0IGVsZW1lbnQgbXVzdCBoYXZlIGEgcGFyZW50IGZvciB0aGlzIGluY2x1c2lvbiBwb3NpdGlvbi4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlY2hhemFuIGRlc3Rpbm9zIGRlbnRybyBkZSBsYSBwcm9waWEgcmHDrXouXHJcbiAgICBpZiAocm9vdC5jb250YWlucyh0YXJnZXQpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGhlIHRhcmdldCBlbGVtZW50IGNhbm5vdCBiZSBjb250YWluZWQgd2l0aGluIHRoZSBjbGlwIHJvb3QuJylcclxuICAgIH1cclxuXHJcbiAgICBpZiAoZnJlc2gpIHtcclxuICAgICAgICAvLyBTZSB2aW5jdWxhIGVsIGVsZW1lbnRvIHJhw616IGNvbiBsYSBpbnN0YW5jaWEgZGVsIGNsaXAuIFxyXG4gICAgICAgIF9yb290cy5zZXQocm9vdCwgdGhpcylcclxuXHJcbiAgICAgICAgLy8gU2UgZ3VhcmRhIGVsIGVsZW1lbnRvIHJhw616IGVuIGVsIGVzdGFkbyBpbnRlcm5vIGRlIGxhIGluc3RhbmNpYS5cclxuICAgICAgICBzdGF0ZS5yb290ID0gcm9vdFxyXG5cclxuICAgICAgICAvLyBSZWZlcmVuY2lhIHBhcmEgZGVwdXJhY2nDs24uXHJcbiAgICAgICAgLy8gVE9ETzogRGFybGUgdW4gcGVuc2FkYSBhIGxhIG5vbWVuY2xhdHVyYSBkZSBsYSBwcm9waWVkYWQuXHJcbiAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHJvb3QsICdfX2NsaXAnLCB7XHJcbiAgICAgICAgICAgIHZhbHVlOiB0aGlzLFxyXG4gICAgICAgICAgICBjb25maWd1cmFibGU6IHRydWVcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGHDsWFkZSBlbCBhdHJpYnV0byBoaWRkZW4gY3VhbmRvIHNlIGhheWEgZXNwZWNpZmljYWRvLlxyXG4gICAgaWYgKG9wdGlvbnMuaGlkZGVuKSB7XHJcbiAgICAgICAgcm9vdC5oaWRkZW4gPSB0cnVlXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZ3VhcmRhIHNpIGxhIHJhw616IGVzdGFiYSBjb25lY3RhZGEgYW50ZXMgZGUgaW5jbHVpcmxhIGVuIGVsIGRlc3Rpbm8uXHJcbiAgICBjb25zdCB3YXNDb25uZWN0ZWQgPSByb290LmlzQ29ubmVjdGVkXHJcblxyXG4gICAgLy8gUmVjZXB0b3JlcyBkZSBldmVudG9zLlxyXG4gICAgY29uc3QgZXZlbnRUYXJnZXRzID0ge1xyXG4gICAgICAgIGRldGFjaDogW10sIGF0dGFjaDogW10gICAgICAgIFxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGluc2VydGEgbGEgcmHDrXouXHJcbiAgICBzd2l0Y2ggKHBvc2l0aW9uKSB7XHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLmFmdGVyOlxyXG4gICAgICAgICAgICB0YXJnZXQuYWZ0ZXIocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLmJlZm9yZTpcclxuICAgICAgICAgICAgdGFyZ2V0LmJlZm9yZShyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24ucmVwbGFjZTpcclxuICAgICAgICAgICAgY29uc3QgY29ubmVjdGVkID0gdGFyZ2V0LmlzQ29ubmVjdGVkXHJcblxyXG4gICAgICAgICAgICBpZiAodGFyZ2V0LmNvbnRhaW5zKHJvb3QpKSB7XHJcbiAgICAgICAgICAgICAgICB0YXJnZXQuYmVmb3JlKHJvb3QpXHJcbiAgICAgICAgICAgICAgICB0YXJnZXQucmVtb3ZlKClcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIHRhcmdldC5yZXBsYWNlV2l0aChyb290KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAoY29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBjb2xsZWN0ID0gZWxlbWVudCA9PiB7XHJcbiAgICAgICAgICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBbLi4uZWxlbWVudC5jaGlsZHJlbl0pIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgXHJcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuICAgICAgICAgICAgICAgICAgICBpZiAoY2xpcCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuZGV0YWNoLnB1c2goY2xpcClcclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAgICAgY29sbGVjdCh0YXJnZXQpO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5zdGFydDpcclxuICAgICAgICAgICAgdGFyZ2V0LnByZXBlbmQocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLmVuZDpcclxuICAgICAgICAgICAgdGFyZ2V0LmFwcGVuZChyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGRldGVybWluYSBzaSBlbWl0aXIgZWwgZXZlbnRvIFwiYXR0YWNoXCIgbyBcImRldGFjaFwiIHNvYnJlIGVsIGNsaXAgaW5jbHXDrWRvIHkgbG9zIGNsaXBzIGNvbnRlbmlkb3MuXHJcbiAgICBjb25zdCBpc0Nvbm5lY3RlZCA9IHJvb3QuaXNDb25uZWN0ZWRcclxuICAgIGlmIChpc0Nvbm5lY3RlZCAhPT0gd2FzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgY29uc3QgY29sbGVjdCA9IGVsZW1lbnQgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXAgJiYgaXNDb25uZWN0ZWQpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50VGFyZ2V0cy5hdHRhY2gucHVzaChjbGlwKTtcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBlbGVtZW50LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCAmJiAhaXNDb25uZWN0ZWQpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50VGFyZ2V0cy5kZXRhY2gucHVzaChjbGlwKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29sbGVjdChyb290KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGVtaXRlbiBsb3MgZXZlbnRvcyBjb3JyZXNwb25kaWVudGVzLlxyXG4gICAgZm9yIChjb25zdCBldmVudCBvZiBPYmplY3Qua2V5cyhldmVudFRhcmdldHMpKSB7XHJcbiAgICAgICAgZm9yIChjb25zdCBjbGlwIG9mIGV2ZW50VGFyZ2V0c1tldmVudF0pIHtcclxuICAgICAgICAgICAgLy8gVE9ETzogRXZhbHVhciBxdWUgcGFzYSBzaSBsYSBwcm9wYWdhY2nDs24gZGVsIGV2ZW50byBmYWxsYS5cclxuICAgICAgICAgICAgY2xpcC5maXJlKGV2ZW50KTtcclxuICAgICAgICB9ICAgIFxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGxsYW1hIGFsIHJlYWR5IGVuIGNhZGEgaW5jbHVzacOzbi5cclxuICAgIHRyeSB7XHJcbiAgICAgICAgYXdhaXQgdGhpcy5yZWFkeSh7IC4uLm9wdGlvbnMsIGZyZXNoLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICB9IGNhdGNoIChlcnIpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gcmVhZHkgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlOiBlcnIgfSlcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBpbmljaWEgbGEgY2FyZ2EgZGUgZGF0b3MgYWRpY2lvbmFsZXMuXHJcbiAgICBpZiAoIXN0YXRlLmxvYWRTdGFydGVkKSB7XHJcbiAgICAgICAgc3RhdGUubG9hZFN0YXJ0ZWQgPSB0cnVlO1xyXG5cclxuICAgICAgICB2b2lkIChhc3luYyAoKSA9PiB7XHJcbiAgICAgICAgICAgIGxldCBkYXRhXHJcbiAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICBkYXRhID0gYXdhaXQgdGhpcy5sb2FkKHsgLi4ub3B0aW9ucywgcmVsb2FkOiBmYWxzZSB9KVxyXG4gICAgICAgICAgICAgICAgc3RhdGUubG9hZFRpbWUgPSBEYXRlLm5vdygpICAgICAgICAgICAgXHJcbiAgICAgICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gbG9hZCBkYXRhIGZvciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSlcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGF3YWl0IHRoaXMudXBkYXRlKHsgLi4ub3B0aW9ucywgZGF0YSwgcmVsb2FkOiBmYWxzZSB9KVxyXG4gICAgICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHVwZGF0ZSBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0pKCkuY2F0Y2goZXJyID0+IHtcclxuICAgICAgICAgICAgY29uc29sZS5lcnJvcihlcnIpO1xyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcbiAgICBcclxuICAgIC8vIFNlIGRldnVlbHZlIGxhIHByb3BpYSBpbnN0YW5jaWEuXHJcbiAgICByZXR1cm4gdGhpc1xyXG59XHJcblxyXG5cclxuLyogQ0xJUCBFVkVOVFxyXG4gKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuLyoqXHJcbiAqIEludGVybmFsIGV2ZW50IHN0YXRlcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtXZWFrTWFwPENsaXBFdmVudCwge1xyXG4gKiAgICAgdGFyZ2V0OiBDbGlwfG51bGwsXHJcbiAqICAgICBjdXJyZW50VGFyZ2V0OiBDbGlwfG51bGxcclxuICogfT59XHJcbiAqL1xyXG5jb25zdCBfZXZlbnRTdGF0ZXMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogRXZlbnQgZGlzcGF0Y2hlZCBieSBhIGNsaXAuXHJcbiAqL1xyXG5jbGFzcyBDbGlwRXZlbnQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIGNsaXAgZXZlbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7Kn0gW2RldGFpbF0gRXZlbnQgZGF0YS5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3IodHlwZSwgZGV0YWlsKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgX2V2ZW50U3RhdGVzLnNldCh0aGlzLCB7XHJcbiAgICAgICAgICAgIHRhcmdldDogbnVsbCxcclxuICAgICAgICAgICAgY3VycmVudFRhcmdldDogbnVsbFxyXG4gICAgICAgIH0pXHJcblxyXG4gICAgICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0aWVzKHRoaXMsIHtcclxuICAgICAgICAgICAgdHlwZToge1xyXG4gICAgICAgICAgICAgICAgdmFsdWU6IHR5cGUsXHJcbiAgICAgICAgICAgICAgICBlbnVtZXJhYmxlOiB0cnVlXHJcbiAgICAgICAgICAgIH0sXHJcbiAgICAgICAgICAgIGRldGFpbDoge1xyXG4gICAgICAgICAgICAgICAgdmFsdWU6IGRldGFpbCxcclxuICAgICAgICAgICAgICAgIGVudW1lcmFibGU6IHRydWVcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHRoYXQgaW5pdGlhdGVkIHRoZSBjdXJyZW50IGRpc3BhdGNoLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHRhcmdldCgpIHtcclxuICAgICAgICByZXR1cm4gX2V2ZW50U3RhdGVzLmdldCh0aGlzKS50YXJnZXRcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgd2hvc2UgbGlzdGVuZXJzIGFyZSBjdXJyZW50bHkgYmVpbmcgY2FsbGVkLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGN1cnJlbnRUYXJnZXQoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9ldmVudFN0YXRlcy5nZXQodGhpcykuY3VycmVudFRhcmdldFxyXG4gICAgfVxyXG5cclxufVxyXG5cclxuXHJcbi8qID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogQ2xpcCBFcnJvci5cclxuICovXHJcbmNsYXNzIENsaXBFcnJvciBleHRlbmRzIEVycm9yIHtcclxuXHJcbiAgICAvLyBDw7NkaWdvcyBkZSBlcnJvcjpcclxuICAgIHN0YXRpYyBhbHJlYWR5RGVmaW5lZCAgID0gJ2FscmVhZHlfZGVmaW5lZCdcclxuICAgIHN0YXRpYyByb290UmVxdWlyZWQgICAgID0gJ3Jvb3RfcmVxdWlyZWQnXHJcbiAgICBzdGF0aWMgbG9hZEZhaWxlZCAgICAgICA9ICdsb2FkX2ZhaWxlZCdcclxuICAgIHN0YXRpYyBub3REZWZpbmVkICAgICAgID0gJ25vdF9kZWZpbmVkJ1xyXG4gICAgc3RhdGljIG5vdEZvdW5kICAgICAgICAgPSAnbm90X2ZvdW5kJ1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29uc3RydWN0b3IuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbWVzc2FnZSBEZXNjcmlwY2nDs24gZGVsIGVycm9yLlxyXG4gICAgICogQHBhcmFtIHt7IGNvZGU/OiBzdHJpbmcsIGNhdXNlPzogRXJyb3IgfCBFcnJvcltdIH19IFtvcHRpb25zXSBPcGNpb25lcyBhZGljaW9uYWxlcy5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3IobWVzc2FnZSwgeyBjb2RlID0gbnVsbCwgY2F1c2UgfSA9IHt9KSB7XHJcbiAgICAgICAgc3VwZXIoU3RyaW5nKG1lc3NhZ2UpLCBjYXVzZSAhPT0gdW5kZWZpbmVkID8geyBjYXVzZSB9IDogdW5kZWZpbmVkKVxyXG5cclxuICAgICAgICB0aGlzLm5hbWUgPSAnQ2xpcEVycm9yJ1xyXG4gICAgICAgIHRoaXMuY29kZSA9IGNvZGVcclxuXHJcbiAgICAgICAgaWYgKEVycm9yLmNhcHR1cmVTdGFja1RyYWNlKSB7XHJcbiAgICAgICAgICAgIEVycm9yLmNhcHR1cmVTdGFja1RyYWNlKHRoaXMsIENsaXBFcnJvcilcclxuICAgICAgICB9XHJcbiAgICB9XHJcbn1cclxuXHJcblxyXG4vKiBSRU5ERVIgQ09OVEVYVFxyXG4gKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuLyoqXHJcbiAqIEJ1aWxkcyBIVE1MIG91dHB1dCBhbmQgcmVzb2x2ZXMgbmVzdGVkIGNsaXAgYW5kIHRlbXBsYXRlIGluY2x1c2lvbnMuXHJcbiAqXHJcbiAqIEVhY2ggY29udGV4dCBiZWxvbmdzIHRvIGEgY2xpcCBhbmQgcmVwcmVzZW50cyBhIHNpbmdsZSByZW5kZXJpbmcgb3BlcmF0aW9uLiBJbmNsdXNpb24gbWFya2VycyBtdXN0IGFwcGVhciBleGFjdGx5IFxyXG4gKiBvbmNlIGluIHRoZSBnZW5lcmF0ZWQgSFRNTC5cclxuICovXHJcbmNsYXNzIFJlbmRlckNvbnRleHQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogSFRNTCBvdXRwdXQgY2h1bmtzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtzdHJpbmdbXX1cclxuICAgICAqL1xyXG4gICAgI291dCA9IFtdXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIGFzc29jaWF0ZWQgd2l0aCB0aGlzIHJlbmRlcmluZyBvcGVyYXRpb24uXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB9XHJcbiAgICAgKi9cclxuICAgICNjbGlwID0gbnVsbFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUGVuZGluZyBpbmNsdXNpb25zLCBpbiByZWdpc3RyYXRpb24gb3JkZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0FycmF5PHtuYW1lOiBzdHJpbmcsIG9wdGlvbnM6IE9iamVjdH0+fVxyXG4gICAgICovXHJcbiAgICAjaW5jbHVkZXMgPSBbXVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogV2hldGhlciByZXNvbHV0aW9uIGhhcyBzdGFydGVkLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICovXHJcbiAgICAjcmVzb2x2ZVN0YXJ0ZWQgPSBmYWxzZVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIHJlbmRlcmluZyBjb250ZXh0IGFzc29jaWF0ZWQgd2l0aCBhIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtDbGlwfSBjbGlwIEFzc29jaWF0ZWQgY2xpcC5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3IoY2xpcCkge1xyXG4gICAgICAgIHRoaXMuI2NsaXAgPSBjbGlwXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZWdpc3RlcnMgYW4gaW5jbHVzaW9uIGFuZCByZXR1cm5zIGl0cyBIVE1MIGNvbW1lbnQgbWFya2VyLlxyXG4gICAgICpcclxuICAgICAqIE5hbWVzIGJlZ2lubmluZyB3aXRoIHRoZSBjbGlwIHByZWZpeCBpZGVudGlmeSBjbGlwcy4gT3RoZXIgbmFtZXMgaWRlbnRpZnkgdGVtcGxhdGVzLlxyXG4gICAgICpcclxuICAgICAqIFRoZSByZXR1cm5lZCBtYXJrZXIgbXVzdCBiZSBpbmNvcnBvcmF0ZWQgaW50byB0aGUgSFRNTCBvdXRwdXQuIEluY2x1c2lvbiBvcHRpb25zIGFyZSBzaGFsbG93LWNvcGllZCB3aGVuIHJlZ2lzdGVyZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgQ2xpcCBvciB0ZW1wbGF0ZSBuYW1lLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBJbmNsdXNpb24gb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IEhUTUwgY29tbWVudCBtYXJrZXIuXHJcbiAgICAgKi9cclxuICAgIGluY2x1ZGUobmFtZSwgb3B0aW9ucykge1xyXG4gICAgICAgIHRoaXMuI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKClcclxuXHJcbiAgICAgICAgY29uc3QgaW5kZXggPSB0aGlzLiNpbmNsdWRlcy5sZW5ndGhcclxuICAgICAgICB0aGlzLiNpbmNsdWRlcy5wdXNoKHsgbmFtZSwgb3B0aW9ucyB9KVxyXG5cclxuICAgICAgICByZXR1cm4gYDwhLS1bY2xpcC1zbG90OiR7aW5kZXh9XS0tPmBcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEFwcGVuZHMgYSB2YWx1ZSB0byB0aGUgSFRNTCBvdXRwdXQuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIHZhbHVlIGlzIGNvbnZlcnRlZCB0byBhIHN0cmluZyBiZWZvcmUgb3B0aW9uYWxseSBiZWluZyBlc2NhcGVkLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Kn0gdmFsdWUgVmFsdWUgdG8gYXBwZW5kLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbZXNjPWZhbHNlXSBXaGV0aGVyIHRvIGVzY2FwZSBIVE1MIHNwZWNpYWwgY2hhcmFjdGVycy5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfVxyXG4gICAgICovXHJcbiAgICBwcmludCh2YWx1ZSwgZXNjID0gZmFsc2UpIHtcclxuICAgICAgICB0aGlzLiNhc3NlcnRSZXNvbHZlTm90U3RhcnRlZCgpXHJcblxyXG4gICAgICAgIHZhbHVlID0gU3RyaW5nKHZhbHVlKVxyXG4gICAgICAgIHRoaXMuI291dC5wdXNoKGVzYyA/IHRoaXMuZXNjYXBlKHZhbHVlKSA6IHZhbHVlKVxyXG4gICAgfVxyXG4gICAgXHJcbiAgICAvKipcclxuICAgICAqIFBhcnNlcyB0aGUgYWNjdW11bGF0ZWQgSFRNTCBhbmQgcmVzb2x2ZXMgYWxsIHJlZ2lzdGVyZWQgaW5jbHVzaW9ucy5cclxuICAgICAqXHJcbiAgICAgKiBJbmNsdXNpb24gbWFya2VycyBhcmUgbG9jYXRlZCBiZWZvcmUgcmVzb2x2aW5nIGFueSBpbmNsdXNpb24uXHJcbiAgICAgKiBJbmNsdXNpb25zIGFyZSB0aGVuIHJlc29sdmVkIHNlcXVlbnRpYWxseSBpbiByZWdpc3RyYXRpb24gb3JkZXIuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIHJlc3VsdGluZyBub2RlcyBiZWxvbmcgdG8gYSBkZXRhY2hlZCBEb2N1bWVudEZyYWdtZW50LlxyXG4gICAgICpcclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPERvY3VtZW50RnJhZ21lbnQ+fSBSZW5kZXJlZCBIVE1MIGZyYWdtZW50LlxyXG4gICAgICogQHRocm93cyB7RXJyb3J9IElmIGFuIGluY2x1c2lvbiBtYXJrZXIgaXMgaW52YWxpZCwgZHVwbGljYXRlZCBvciBtaXNzaW5nLlxyXG4gICAgICovXHJcbiAgICBhc3luYyByZXNvbHZlKCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNyZXNvbHZlU3RhcnRlZCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdSZW5kZXIgY29udGV4dCByZXNvbHV0aW9uIGhhcyBhbHJlYWR5IHN0YXJ0ZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHRoaXMuI3Jlc29sdmVTdGFydGVkID0gdHJ1ZVxyXG5cclxuICAgICAgICBjb25zdCB0ZW1wbGF0ZSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3RlbXBsYXRlJylcclxuICAgICAgICB0ZW1wbGF0ZS5pbm5lckhUTUwgPSB0aGlzLiNvdXQuam9pbignJylcclxuXHJcbiAgICAgICAgY29uc3Qgc2xvdHMgPSBuZXcgTWFwKClcclxuXHJcbiAgICAgICAgY29uc3Qgd2Fsa2VyID0gZG9jdW1lbnQuY3JlYXRlVHJlZVdhbGtlcih0ZW1wbGF0ZS5jb250ZW50LCBOb2RlRmlsdGVyLlNIT1dfQ09NTUVOVClcclxuXHJcbiAgICAgICAgd2hpbGUgKHdhbGtlci5uZXh0Tm9kZSgpKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IG5vZGUgPSB3YWxrZXIuY3VycmVudE5vZGVcclxuICAgICAgICAgICAgY29uc3QgbWF0Y2ggPSAvXlxcW2NsaXAtc2xvdDooMHxbMS05XVxcZCopXFxdJC8uZXhlYyhub2RlLmRhdGEpXHJcblxyXG4gICAgICAgICAgICBpZiAoIW1hdGNoKSB7XHJcbiAgICAgICAgICAgICAgICBjb250aW51ZVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBjb25zdCBpbmRleCA9IE51bWJlcihtYXRjaFsxXSlcclxuXHJcbiAgICAgICAgICAgIGlmIChpbmRleCA+PSB0aGlzLiNpbmNsdWRlcy5sZW5ndGggfHwgc2xvdHMuaGFzKGluZGV4KSkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBpbmNsdWRlIHNsb3Q6ICR7bm9kZS5kYXRhfWApXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIHNsb3RzLnNldChpbmRleCwgbm9kZSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChzbG90cy5zaXplICE9PSB0aGlzLiNpbmNsdWRlcy5sZW5ndGgpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW5jbHVkZXMgbWlzbWF0Y2g6ICR7c2xvdHMuc2l6ZX0gdnMgJHt0aGlzLiNpbmNsdWRlcy5sZW5ndGh9YClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy4jaW5jbHVkZXMubGVuZ3RoOyBpKyspIHtcclxuICAgICAgICAgICAgY29uc3QgeyBuYW1lLCBvcHRpb25zIH0gPSB0aGlzLiNpbmNsdWRlc1tpXVxyXG5cclxuICAgICAgICAgICAgaWYgKG5hbWUuc3RhcnRzV2l0aChfY2xpcFByZWZpeCkpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBhd2FpdCBjbGlwcy5jcmVhdGUobmFtZS5zdWJzdHJpbmcoX2NsaXBQcmVmaXgubGVuZ3RoKSwgb3B0aW9ucylcclxuXHJcbiAgICAgICAgICAgICAgICBhd2FpdCBjbGlwLmluY2x1ZGUoc2xvdHMuZ2V0KGkpLCB7IC4uLm9wdGlvbnMsIHBvc2l0aW9uOiBDbGlwLlBvc2l0aW9uLnJlcGxhY2UgfSlcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IGZyYWdtZW50ID0gYXdhaXQgY2xpcHMucmVuZGVyKHRoaXMuI2NsaXAsIG5hbWUsIG9wdGlvbnMpXHJcblxyXG4gICAgICAgICAgICAgICAgc2xvdHMuZ2V0KGkpLnJlcGxhY2VXaXRoKGZyYWdtZW50KVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gdGVtcGxhdGUuY29udGVudFxyXG4gICAgfVxyXG5cclxuICAgICNhc3NlcnRSZXNvbHZlTm90U3RhcnRlZCgpIHtcclxuICAgICAgICBpZiAodGhpcy4jcmVzb2x2ZVN0YXJ0ZWQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignQ2Fubm90IG1vZGlmeSBhIHJlbmRlciBjb250ZXh0IGFmdGVyIHJlc29sdXRpb24gaGFzIHN0YXJ0ZWQuJylcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb25jYXRlbmF0ZXMgdGhlIHJlc3VsdHMgb2YgYSBzeW5jaHJvbm91cyBjYWxsYmFjayBvdmVyIGFuIGl0ZXJhYmxlLlxyXG4gICAgICpcclxuICAgICAqIFRoZSBjYWxsYmFjayByZWNlaXZlcyBlYWNoIGl0ZW0gYW5kIGl0cyB6ZXJvLWJhc2VkIGl0ZXJhdGlvbiBpbmRleCxcclxuICAgICAqIHdpdGggdGhlIGFzc29jaWF0ZWQgY2xpcCBhcyBpdHMgdGhpcyB2YWx1ZS5cclxuICAgICAqIE51bGwgYW5kIHVuZGVmaW5lZCByZXN1bHRzIGFyZSBvbWl0dGVkLiBSZXN1bHRzIGFyZSBub3QgSFRNTC1lc2NhcGVkLlxyXG4gICAgICogTnVsbCBvciB1bmRlZmluZWQgaXRlbXMgYXJlIHRyZWF0ZWQgYXMgYW4gZW1wdHkgaXRlcmFibGUuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtJdGVyYWJsZTwqPnxudWxsfHVuZGVmaW5lZH0gaXRlbXMgSXRlbXMgdG8gaXRlcmF0ZSBvdmVyLlxyXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbigqLCBudW1iZXIpOiAqfSBjYWxsYmFjayBTeW5jaHJvbm91cyByZW5kZXJpbmcgY2FsbGJhY2suXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBDb25jYXRlbmF0ZWQgY2FsbGJhY2sgcmVzdWx0cy5cclxuICAgICAqL1xyXG4gICAgZWFjaChpdGVtcywgY2FsbGJhY2spIHtcclxuICAgICAgICBjb25zdCBvdXQgPSBbXVxyXG4gICAgICAgIFxyXG4gICAgICAgIGxldCBpbmRleCA9IDBcclxuICAgICAgICBmb3IgKGNvbnN0IGl0ZW0gb2YgaXRlbXMgPz8gW10pIHtcclxuICAgICAgICAgICAgY29uc3QgdmFsdWUgPSBjYWxsYmFjay5jYWxsKHRoaXMuI2NsaXAsIGl0ZW0sIGluZGV4KyspXHJcblxyXG4gICAgICAgICAgICBpZiAodmFsdWUgIT0gbnVsbCkge1xyXG4gICAgICAgICAgICAgICAgb3V0LnB1c2godmFsdWUpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiBvdXQuam9pbignJylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbnZlcnRzIGEgdmFsdWUgdG8gYSBzdHJpbmcgYW5kIGVzY2FwZXMgSFRNTCBzcGVjaWFsIGNoYXJhY3RlcnMuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHsqfSB2YWx1ZSBWYWx1ZSB0byBlc2NhcGUuXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBFc2NhcGVkIHN0cmluZy5cclxuICAgICAqL1xyXG4gICAgZXNjYXBlKHZhbHVlKSB7XHJcbiAgICAgICAgcmV0dXJuIGVzY2FwZS5odG1sKHZhbHVlKVxyXG4gICAgfVxyXG5cclxufVxyXG5cclxuXHJcbi8qIENMSVBTIE9CSkVDVFxyXG4gKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuXHJcbi8qKlxyXG4gKiBGb3JtYXRvIGRlbCBub21icmUgZGUgbG9zIGNsaXBzIChwYXRoLWxpa2UpLCB1bm8gbyB2YXJpb3Mgc2VnbWVudG9zIHNlcGFyYWRvcyBcclxuICogcG9yIFwiL1wiLCBjYWRhIHNlZ21lbnRvOiBbQS1aYS16MC05Xy1dK1xyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1JlZ0V4cH1cclxuICogQGNvbnN0YW50XHJcbiAqLyBcclxuY29uc3QgX2NsaXBOYW1lUmVnZXhwID0gL15bQS1aYS16MC05Xy1dKyg/OlxcL1tBLVphLXowLTlfLV0rKSokLztcclxuXHJcbi8qKlxyXG4gKiBMb25naXR1ZCBtw6F4aW1hIHBlcm1pdGlkYSBwYXJhIGxvcyBub21icmVzIGRlIGNsaXAuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7bnVtYmVyfVxyXG4gKiBAY29uc3RhbnRcclxuICovXHJcbmNvbnN0IF9jbGlwTmFtZU1heExlbmd0aCA9IDI1NjtcclxuXHJcbi8qKlxyXG4gKiBBanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuLlxyXG4gKiBAdHlwZSB7T2JqZWN0fVxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAY29uc3RhbnRcclxuICovXHJcbmNvbnN0IF9zZXR0aW5ncyA9IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluZGljYSBzaSBhY3RpdmFyIGVsIG1vZG8gZGUgZGVwdXJhY2nDs24uXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIGRlYnVnOiBmYWxzZSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIFJ1dGEgYmFzZSBkb25kZSBzZSB1YmljYSBsYSBkZWZpbmljacOzbiBkZSBsb3MgY2xpcHMuXHJcbiAgICAgKiBAdHlwZSB7c3RyaW5nfVxyXG4gICAgICogQGRlZmF1bHQgJy9jbGlwcydcclxuICAgICAqL1xyXG4gICAgYmFzZVBhdGg6ICcvY2xpcHMnLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGxvcyBlc3RpbG9zIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZG9zLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICBzdHlsZXNCdW5kbGVkOiBmYWxzZSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluZGljYSBzaSBsYXMgcGxhbnRpbGxhcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRhcy5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgdGVtcGxhdGVzQnVuZGxlZDogZmFsc2VcclxufVxyXG5cclxuLyoqXHJcbiAqIFRpcG9zIGRlIGNsaXBzIHJlZ2lzdHJhZG9zIHBvciBub21icmUuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIENsaXA+fVxyXG4gKi9cclxuY29uc3QgX2NsaXBUeXBlcyA9IG5ldyBNYXAoKVxyXG5cclxuLyoqXHJcbiAqIEltcG9ydGFjaW9uZXMgZGUgY2xpcHMgcGVuZGllbnRlcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtNYXA8c3RyaW5nLCB0eXBlb2YgUHJvbWlzZT59XHJcbiAqL1xyXG5jb25zdCBfcGVuZGluZ0ltcG9ydHMgPSBuZXcgTWFwKClcclxuXHJcbi8qKlxyXG4gKiBEZWZpbmljaW9uZXMgZGUgY2xpcHMgcGVuZGllbnRlcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtNYXA8c3RyaW5nLCB0eXBlb2YgUHJvbWlzZT59XHJcbiAqL1xyXG5jb25zdCBfcGVuZGluZ0RlZmluaXRpb25zID0gbmV3IE1hcCgpXHJcblxyXG5cclxuLyoqXHJcbiAqIFRPRE86IEZhbHRhIGRvY3VtZW50YWNpw7NuLlxyXG4gKiBcclxuICogQG5hbWVzcGFjZVxyXG4gKi9cclxuY29uc3QgY2xpcHMgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBY3R1YWxpemEgbG9zIGFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24gZXNwZWNpZmljYWRvcy5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBzZXR0aW5ncyBBanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2V0dGluZ3MuZGVidWddIEluZGljYSBzaSBhY3RpdmFyIGVsIG1vZG8gZGVidWcuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gIFtzZXR0aW5ncy5iYXNlUGF0aF0gUnV0YSBiYXNlIGRvbmRlIHNlIGxvY2FsaXphIGxhIGRlZmluaWNpw7NuIGRlIGxvcyBjbGlwcy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLnN0eWxlc0J1bmRsZWRdIEluZGljYSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRvcy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLnRlbXBsYXRlc0J1bmRsZWRdIEluZGljYSBzaSBsYXMgcGxhbnRpbGxhcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRhcy5cclxuICAgICAqL1xyXG4gICAgc2V0dXAoc2V0dGluZ3MpIHtcclxuICAgICAgICBPYmplY3QuYXNzaWduKF9zZXR0aW5ncywgc2V0dGluZ3MpO1xyXG4gICAgfSxcclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBEZWZpbmVzIGEgbmV3IGNsaXAgdHlwZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBVbmlxdWUgY2xpcCBuYW1lLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHByb3RvIENsaXAgcHJvdG90eXBlLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBSZXNvbHZlcyB0byB0aGUgbmV3IGNsaXAgY29uc3RydWN0b3IuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGRlZmluZShuYW1lLCBwcm90bykge1xyXG4gICAgICAgIGlmIChhcmd1bWVudHMubGVuZ3RoID09PSAxICYmIHR5cGVvZiBuYW1lID09PSAnb2JqZWN0JyAmJiBuYW1lICE9PSBudWxsKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGVudHJpZXMgPSBuYW1lIGluc3RhbmNlb2YgTWFwID8gWy4uLm5hbWVdIDogT2JqZWN0LmVudHJpZXMobmFtZSlcclxuICAgICAgICAgICAgcmV0dXJuIFByb21pc2UuYWxsKGVudHJpZXMubWFwKChbbmFtZSwgcHJvdG9dKSA9PiBjbGlwcy5kZWZpbmUobmFtZSwgcHJvdG8pKSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHZhbGlkYSB5IG5vcm1hbGl6YSBlbCBub21icmUuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBuYW1lICE9PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogc3RyaW5nIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBuYW1lID0gbmFtZS50cmltKClcclxuXHJcbiAgICAgICAgaWYgKCFuYW1lKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBlbXB0eSBzdHJpbmcuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChuYW1lLmxlbmd0aCA+IF9jbGlwTmFtZU1heExlbmd0aCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgUmFuZ2VFcnJvcihgSW52YWxpZCBjbGlwIG5hbWU6IHRvbyBsb25nICgke25hbWUubGVuZ3RofSA+ICR7X2NsaXBOYW1lTWF4TGVuZ3RofSkuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghX2NsaXBOYW1lUmVnZXhwLnRlc3QobmFtZSkpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IGV4cGVjdGVkIHBhdGgtbGlrZSBzdHJpbmcgd2l0aG91dCBsZWFkaW5nIG9yIHRyYWlsaW5nIHNsYXNoLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBsZXQgcGVuZGluZ1xyXG4gICAgICAgIFxyXG4gICAgICAgIHdoaWxlICgocGVuZGluZyA9IF9wZW5kaW5nRGVmaW5pdGlvbnMuZ2V0KG5hbWUpKSkge1xyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgYXdhaXQgcGVuZGluZ1xyXG4gICAgICAgICAgICB9IGNhdGNoIHt9XHJcbiAgICAgICAgfVxyXG4gICAgICAgIFxyXG4gICAgICAgIHBlbmRpbmcgPSBQcm9taXNlLnJlc29sdmUoKVxyXG4gICAgICAgICAgICAudGhlbigoKSA9PiBfZGVmaW5lQ2xpcChuYW1lLCBwcm90bykpXHJcbiAgICAgICAgICAgIC5maW5hbGx5KCgpID0+IF9wZW5kaW5nRGVmaW5pdGlvbnMuZGVsZXRlKG5hbWUpKVxyXG5cclxuICAgICAgICBfcGVuZGluZ0RlZmluaXRpb25zLnNldChuYW1lLCBwZW5kaW5nKVxyXG5cclxuICAgICAgICByZXR1cm4gcGVuZGluZ1xyXG4gICAgfSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWEgdW5hIG51ZXZhIGluc3RhbmNpYSBkZWwgdGlwbyBkZSBjbGlwIGVzcGVjaWZpY2FkbyBwb3Igbm9tYnJlLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCB0aXBvIGRlIGNsaXAgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtDbGlwT3B0aW9uc30gW29wdGlvbnNdIE9wY2lvbmVzIGRlIGNyZWFjacOzbiBkZWwgY2xpcC5cclxuICAgICAqIEByZXR1cm4ge0NsaXB9IEluc3RhbmNpYSBkZWwgY2xpcCBjcmVhZGEuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGNyZWF0ZShuYW1lLCBvcHRpb25zID0ge30pIHtcclxuICAgICAgICBpZiAodHlwZW9mIG5hbWUgIT09IFwic3RyaW5nXCIgfHwgIShuYW1lID0gbmFtZS50cmltKCkpKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBub24tZW1wdHkgc3RyaW5nIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG4gICAgICAgIGxldCBjbGlwID0gYXdhaXQgX2xvb2t1cENsaXAobmFtZSlcclxuICAgICAgICBpZiAoIWNsaXApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQ2xpcCBcIiR7bmFtZX1cIiBpcyBub3QgZGVmaW5lZC5gLCB7IGNvZGU6IENsaXBFcnJvci5ub3REZWZpbmVkIH0pXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVybiBuZXcgY2xpcChvcHRpb25zKVxyXG4gICAgfSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluY2x1eWUgdW4gY2xpcCBvIHVuYSBwbGFudGlsbGEgZW4gZWwgZWxlbWVudG8gbyBzZWxlY3RvciBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIGNsaXAgbyBwbGFudGlsbGEgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtFbGVtZW50fSB0YXJnZXQgRWxlbWVudG8gZXNwZWNpZmljYWRvLiBcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gT3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxDbGlwPn0gSW5zdGFuY2lhIGRlbCBjbGlwLlxyXG4gICAgICogQHNlZSBDbGlwI2NyZWF0ZVxyXG4gICAgICogQHNlZSBDbGlwI2luY2x1ZGVcclxuICAgICAqL1xyXG4gICAgYXN5bmMgaW5jbHVkZShuYW1lLCB0YXJnZXQsIG9wdGlvbnMpIHtcclxuICAgICAgICByZXR1cm4gKGF3YWl0IHRoaXMuY3JlYXRlKG5hbWUsIG9wdGlvbnMpKS5pbmNsdWRlKHRhcmdldCwgb3B0aW9ucyk7IFxyXG4gICAgfVxyXG5cclxufVxyXG5cclxuLyoqXHJcbiAqIExvb2tzIHVwIGEgY2xpcCBieSBuYW1lLCBpbXBvcnRpbmcgaXRzIGRlZmluaXRpb24gaWYgaXQgaXMgbm90IHJlZ2lzdGVyZWQuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIFRoZSBjbGlwIG5hbWUuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gQSBwcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIGNsaXAgY29uc3RydWN0b3IuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfbG9va3VwQ2xpcChuYW1lKSB7XHJcbiAgICBjb25zdCB0eXBlID0gX2NsaXBUeXBlcy5nZXQobmFtZSlcclxuICAgIGlmICh0eXBlKSB7XHJcbiAgICAgICAgcmV0dXJuIHR5cGVcclxuICAgIH1cclxuXHJcbiAgICBsZXQgcGVuZGluZyBcclxuICAgIFxyXG4gICAgcGVuZGluZyA9IF9wZW5kaW5nRGVmaW5pdGlvbnMuZ2V0KG5hbWUpXHJcbiAgICBpZiAocGVuZGluZykge1xyXG4gICAgICAgIHJldHVybiBwZW5kaW5nXHJcbiAgICB9XHJcblxyXG4gICAgcGVuZGluZyA9IF9wZW5kaW5nSW1wb3J0cy5nZXQobmFtZSlcclxuICAgIGlmIChwZW5kaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH1cclxuXHJcbiAgICBwZW5kaW5nID0gUHJvbWlzZS5yZXNvbHZlKClcclxuICAgICAgICAudGhlbigoKSA9PiBfaW1wb3J0Q2xpcChuYW1lKSlcclxuICAgICAgICAuZmluYWxseSgoKSA9PiBfcGVuZGluZ0ltcG9ydHMuZGVsZXRlKG5hbWUpKVxyXG5cclxuICAgIF9wZW5kaW5nSW1wb3J0cy5zZXQobmFtZSwgcGVuZGluZylcclxuXHJcbiAgICByZXR1cm4gcGVuZGluZ1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBfbG9hZEJ1bmRsZShwYXRoKSB7XHJcbiAgICB0cnkge1xyXG4gICAgICAgIGF3YWl0IGNsaXBzLmRlZmluZShhd2FpdCBpbXBvcnQocGF0aCkpXHJcbiAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBsb2FkIGJ1bmRsZSBcIiR7cGF0aH1cIi5gLCB7XHJcbiAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICBjYXVzZVxyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcbn1cclxuXHJcbi8qKlxyXG4gKiBDYXJnYSBlbCBtYW5lamFkb3IgZGUgdW4gY2xpcCBlc3BlY2lmaWNhZG8gcG9yIG5vbWJyZS5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgY2xpcC5cclxuICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBUaXBvIGRlbCBjbGlwIGNhcmdhZG8uXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW1wb3J0Q2xpcChuYW1lKSB7XHJcbiAgICBpZiAoX3NldHRpbmdzLmJ1bmRsZXMpIHtcclxuICAgICAgICBmb3IgKGNvbnN0IGJ1bmRsZSBvZiBfc2V0dGluZ3MuYnVuZGxlcykge1xyXG4gICAgICAgICAgICBpZiAoYnVuZGxlLnBhdHRlcm4udGVzdChuYW1lKSkge1xyXG4gICAgICAgICAgICAgICAgYXdhaXQgX2xvYWRCdW5kbGUoYnVuZGxlLnBhdGgpXHJcbiAgICAgICAgICAgICAgICBjb25zdCB0eXBlID0gX2NsaXBUeXBlcy5nZXQobmFtZSlcclxuICAgICAgICAgICAgICAgIGlmICh0eXBlKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHR5cGVcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIC8vIFRPRE86IEV2YWx1YXIgc2kgbGFuemFyIHVuIGVycm9yIHNpIGVsIGNsaXAgbm8gc2UgZGVmaW5pw7MgZW4gZWwgYnVuZGxlLiBcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBlcnJvcnMgPSBbXVxyXG5cclxuICAgIGZvciAoY29uc3QgcGF0aCBvZiBbXHJcbiAgICAgICAgICAgIGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS5qc2AsXHJcbiAgICAgICAgICAgIGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS9pbmRleC5qc2BdKSB7XHJcbiAgICAgICAgICAgICAgICBcclxuICAgICAgICBsZXQgcHJvdG9cclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgKHsgZGVmYXVsdDogcHJvdG8gfSA9IGF3YWl0IGltcG9ydChwYXRoKSlcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICBlcnJvcnMucHVzaChuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gaW1wb3J0IGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIi5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlXHJcbiAgICAgICAgICAgIH0pKVxyXG4gICAgICAgICAgICBjb250aW51ZVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2kgbGEgZGVmaW5pY2nDs24gY2FyZ2FkYSBubyBlcyB2w6FsaWRhLCBubyBzZSBpbnRlbnRhIGxhIHNpZ3VpZW50ZSBydXRhLlxyXG4gICAgICAgIGlmIChwcm90byA9PT0gbnVsbCB8fCB0eXBlb2YgcHJvdG8gIT09ICdvYmplY3QnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgY2xpcCBcIiR7bmFtZX1cIiBpbiBcIiR7cGF0aH1cIjogZGVmYXVsdCBleHBvcnQgbXVzdCBiZSBhbiBvYmplY3QuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWRcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHJlZ2lzdHJhIHkgZGV2dWVsdmUgZWwgdGlwbyBjYXJnYWRvLlxyXG4gICAgICAgIHJldHVybiBjbGlwcy5kZWZpbmUobmFtZSwgcHJvdG8pXHJcbiAgICB9XHJcblxyXG4gICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQWxsIGltcG9ydCBhdHRlbXB0cyBmb3IgY2xpcCBcIiR7bmFtZX1cIiBmYWlsZWQuYCwge1xyXG4gICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgIGNhdXNlOiBlcnJvcnNcclxuICAgIH0pXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBEZWZpbmVzIGEgbmV3IGNsaXAgdHlwZS5cclxuICpcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVW5pcXVlIGNsaXAgbmFtZS5cclxuICogQHBhcmFtIHtPYmplY3R9IHByb3RvIENsaXAgcHJvdG90eXBlLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFJlc29sdmVzIHRvIHRoZSBuZXcgY2xpcCBjb25zdHJ1Y3Rvci5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9kZWZpbmVDbGlwKG5hbWUsIHByb3RvKSB7XHJcblxyXG4gICAgLy8gU2UgY29tcHJ1ZWJhIHF1ZSBlbCB0aXBvIG5vIGVzdMOpIHlhIGRlZmluaWRvLlxyXG4gICAgaWYgKF9jbGlwVHlwZXMuaGFzKG5hbWUpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQ2xpcCBcIiR7bmFtZX1cIiBpcyBhbHJlYWR5IGRlZmluZWQuYCwge1xyXG4gICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IuYWxyZWFkeURlZmluZWRcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHZhbGlkYSBlbCBvYmpldG8gcHJvdG90aXBvLlxyXG4gICAgaWYgKHByb3RvID09PSBudWxsIHx8IHR5cGVvZiBwcm90byAhPT0gJ29iamVjdCcpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHByb3RvdHlwZTogb2JqZWN0IHJlcXVpcmVkLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVzdWVsdmUgZWwgdGlwbyBiYXNlIGRlbCBjbGlwLlxyXG4gICAgbGV0IEJhc2VDbGlwID0gQ2xpcFxyXG5cclxuICAgIGlmIChwcm90by5leHRlbmRzICE9IG51bGwpIHtcclxuICAgICAgICBsZXQgZXh0ID0gcHJvdG8uZXh0ZW5kc1xyXG5cclxuICAgICAgICBpZiAodHlwZW9mIGV4dCAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBleHRlbmRzOiBzdHJpbmcgcmVxdWlyZWQuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGV4dCA9IGV4dC50cmltKClcclxuXHJcbiAgICAgICAgaWYgKCFleHQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBleHRlbmRzOiBlbXB0eSBzdHJpbmcuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChleHQgPT09IG5hbWUpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBleHRlbmRzOiBhIGNsaXAgY2Fubm90IGV4dGVuZCBpdHNlbGYuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIEJhc2VDbGlwID0gYXdhaXQgX2xvb2t1cENsaXAoZXh0KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBsb2FkIGJhc2UgY2xpcCBcIiR7ZXh0fVwiIGZvciBjbGlwIFwiJHtuYW1lfVwiLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2VcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghQmFzZUNsaXApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBleHRlbmRzOiBjbGlwIFwiJHtleHR9XCIgbm90IGRlZmluZWQuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLm5vdERlZmluZWRcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgYWRtaXRlIHVuIG9iamV0byBwbGFubyBvIHVubyBwcmV2aWFtZW50ZSB2aW5jdWxhZG8gYSBlc3RhIGNsYXNlIGJhc2UuXHJcbiAgICBjb25zdCBwYXJlbnQgPSBPYmplY3QuZ2V0UHJvdG90eXBlT2YocHJvdG8pXHJcblxyXG4gICAgaWYgKHBhcmVudCAhPT0gT2JqZWN0LnByb3RvdHlwZSAmJiBwYXJlbnQgIT09IEJhc2VDbGlwLnByb3RvdHlwZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcHJvdG90eXBlOiBwbGFpbiBvYmplY3Qgb3Igb2JqZWN0IGxpbmtlZCB0byB0aGUgYmFzZSBjbGlwIHByb3RvdHlwZSByZXF1aXJlZC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGNyZWEgbGEgY2xhc2UgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICBjb25zdCBDID0gY2xhc3MgZXh0ZW5kcyBCYXNlQ2xpcCB7fVxyXG5cclxuICAgIC8vIFNlIGVzdGFibGVjZSBlbCBwcm90b3RpcG8gYmFzZSBwYXJhIHBlcm1pdGlyIGVsIHVzbyBkZSBzdXBlci5cclxuICAgIE9iamVjdC5zZXRQcm90b3R5cGVPZihwcm90bywgQmFzZUNsaXAucHJvdG90eXBlKVxyXG5cclxuICAgIC8vIFNlIG9idGllbmVuIGxvcyBkZXNjcmlwdG9yZXMsIGV4Y2x1eWVuZG8gXCJjb25zdHJ1Y3RvclwiLCBcImV4dGVuZHNcIiB5IFwic3R5bGVzXCIuXHJcbiAgICBjb25zdCBkZXNjID0gT2JqZWN0LmdldE93blByb3BlcnR5RGVzY3JpcHRvcnMocHJvdG8pXHJcbiAgICBkZWxldGUgZGVzYy5jb25zdHJ1Y3RvclxyXG4gICAgZGVsZXRlIGRlc2MuZXh0ZW5kc1xyXG4gICAgZGVsZXRlIGRlc2Muc3R5bGVzXHJcblxyXG4gICAgLy8gU2UgaW5jb3Jwb3JhbiBsb3MgbWllbWJyb3MgYWwgcHJvdG90aXBvIGRlIGxhIGNsYXNlLlxyXG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnRpZXMoQy5wcm90b3R5cGUsIGRlc2MpXHJcblxyXG4gICAgLy8gU2UgYXNpZ25hIGEgbGEgY2xhc2UgZWwgbm9tYnJlIGRlbCB0aXBvIGRlIGNsaXAuXHJcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkoQywgJ25hbWUnLCB7XHJcbiAgICAgICAgdmFsdWU6IG5hbWUsXHJcbiAgICAgICAgY29uZmlndXJhYmxlOiB0cnVlXHJcbiAgICB9KVxyXG5cclxuICAgIC8vIFNlIGltcG9ydGFuIGxhIGVzdGlsb3MgdmluY3VsYWRvcyBhbCBjbGlwLlxyXG4gICAgYXdhaXQgX2ltcG9ydENsaXBTdHlsZXMobmFtZSwgcHJvdG8uc3R5bGVzKVxyXG5cclxuICAgIC8vIFNlIHJlZ2lzdHJhIHkgZGV2dWVsdmUgZWwgY29uc3RydWN0b3IgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICBfY2xpcFR5cGVzLnNldChuYW1lLCBDKVxyXG4gICAgXHJcbiAgICAvLyBTZSBkZXZ1ZWx2ZSBlbCBjb25zdHJ1Y3RvciBkZWwgbnVldm8gY2xpcC5cclxuICAgIHJldHVybiBDXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBJbXBvcnRzIHN0eWxlcyBmb3IgdGhlIHNwZWNpZmllZCBjbGlwLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBDbGlwIG5hbWUuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfEZ1bmN0aW9ufEhUTUxTdHlsZUVsZW1lbnR8Q1NTU3R5bGVTaGVldH0gW3N0eWxlc11cclxuICogU3R5bGVzIG9yIGEgc3luY2hyb25vdXMgb3IgYXN5bmNocm9ub3VzIGZ1bmN0aW9uIHRoYXQgcmV0dXJucyB0aGVtLlxyXG4gKiBJZiBvbWl0dGVkIG9yIHVuZGVmaW5lZCwgYXR0ZW1wdHMgdG8gbG9hZCB0aGUgZGVmYXVsdCBzdHlsZXNoZWV0IHVubGVzcyBzdHlsZXMgYXJlIGJ1bmRsZWQuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHZvaWQ+fSBSZXNvbHZlcyB3aGVuIHN0eWxlIGxvYWRpbmcgYW5kIGluc2VydGlvbiBhcmUgY29tcGxldGUuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW1wb3J0Q2xpcFN0eWxlcyhuYW1lLCBzdHlsZXMpIHtcclxuICAgIC8vIExvcyBlc3RpbG9zIHNlIHB1ZWRlbiBkZWZpbmlyIGNvbW8gcHJvcGllZGFkIG8gY29tbyBmdW5jacOzbi5cclxuICAgIGlmICh0eXBlb2Ygc3R5bGVzID09PSAnZnVuY3Rpb24nKSB7XHJcbiAgICAgICAgc3R5bGVzID0gYXdhaXQgc3R5bGVzKClcclxuICAgIH1cclxuICAgIC8vIFNpIHNlIGRlZmluZW4gY29tbyBIVE1MU3R5bGVFbGVtZW50LCBzZSBhw7FhZGVuIGRpcmVjdGFtZW50ZSBhbCBoZWFkLlxyXG4gICAgaWYgKHN0eWxlcyBpbnN0YW5jZW9mIEhUTUxTdHlsZUVsZW1lbnQpIHtcclxuICAgICAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKHN0eWxlcylcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuICAgIC8vIFNpIHNlIGRlZmluZW4gY29tbyBDU1NTdHlsZVNoZWV0LCBzZSBhw7FhZGVuIGEgbGFzIGhvamFzIGRlIGVzdGlsbyBhZG9wdGFkYXMuXHJcbiAgICBpZiAoc3R5bGVzIGluc3RhbmNlb2YgQ1NTU3R5bGVTaGVldCkge1xyXG4gICAgICAgIGlmICghZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzLmluY2x1ZGVzKHN0eWxlcykpIHtcclxuICAgICAgICAgICAgZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzID0gWy4uLmRvY3VtZW50LmFkb3B0ZWRTdHlsZVNoZWV0cywgc3R5bGVzXVxyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICAvLyBTaSBlbCBjbGlwIG5vIGRlZmluZSBlc3RpbG9zIGVuIGPDs2RpZ28geSBubyBlc3TDoW4gZW1wYXF1ZXRhZG9zLCBzZSBpbnRlbnRhIGNhcmdhciBsYSBob2phIGRlIGVzdGlsb3MgcG9yIGRlZmVjdG8gXHJcbiAgICAvLyB1YmljYWRhIGVuIGxhIG1pc21hIHViaWNhY2nDs24gcXVlIGVsIGNsaXAuXHJcbiAgICBpZiAoc3R5bGVzID09IG51bGwgJiYgIV9zZXR0aW5ncy5zdHlsZXNCdW5kbGVkKSB7XHJcbiAgICAgICAgLy8gVE9ETzogTcOhcyBxdWUgdW4gZmxhZyBxdWUgbm9zIGluZGlxdWUgc2kgbG9zIGVzdGlsb3MgZXN0w6FuIGVtcGFxdWV0YWRvcyBvIG5vLCBsbyBxdWUgcmVhbG1lbnRlIG5lY2VzaXRhbW9zIGVzIFxyXG4gICAgICAgIC8vIHVuYSBkZWZpbmljacOzbiBkZSBidW5kbGVzIGNvbiBsYSBlc3BlY2lmaWNhY2nDs24gZGUgbm9tYnJlcyBvIHBhdHJvbmVzIGRlIGNsaXBzIGluY2x1aWRvcyBlbiBjYWRhIGJ1bmRsZSwgZGUgXHJcbiAgICAgICAgLy8gZm9ybWEgcXVlIHBvZGFtb3MgaW50cm9kdWNpciBhcXXDrSBsYSBsw7NnaWNhIGRlIGNhcmdhIGFkZWN1YWRhLlxyXG4gICAgICAgIGNvbnN0IHBhdGggPSBgJHtfc2V0dGluZ3MuYmFzZVBhdGh9LyR7bmFtZX0vJHtDbGlwLmRlZmF1bHRTdHlsZXNOYW1lfS5jc3NgXHJcblxyXG4gICAgICAgIGxldCByZXNcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgcmVzID0gYXdhaXQgZmV0Y2gocGF0aClcclxuXHJcbiAgICAgICAgICAgIGlmIChyZXMub2spIHtcclxuICAgICAgICAgICAgICAgIHN0eWxlcyA9IGF3YWl0IHJlcy50ZXh0KClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0gY2F0Y2ggKGVycikge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gZmV0Y2ggc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCI6ICR7ZXJyLm1lc3NhZ2V9YCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZTogZXJyXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIXJlcy5vaykge1xyXG4gICAgICAgICAgICBpZiAocmVzLnN0YXR1cyAhPT0gNDA0ICYmIHJlcy5zdGF0dXMgIT09IDQxMCkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGxvYWQgc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCI6ICR7cmVzLnN0YXR1c1RleHR9ICgke3Jlcy5zdGF0dXN9KWAsIHtcclxuICAgICAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZFxyXG4gICAgICAgICAgICAgICAgfSlcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKF9zZXR0aW5ncy5kZWJ1Zykge1xyXG4gICAgICAgICAgICAgICAgY29uc29sZS53YXJuKGBObyBzdHlsZXMgZm91bmQgZm9yIGNsaXAgXCIke25hbWV9XCIgYXQgXCIke3BhdGh9XCIuYClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgICAgICAgICAgXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKHN0eWxlcyA9PSBudWxsKSB7XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKHR5cGVvZiBzdHlsZXMgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCI6IHN0cmluZywgSFRNTFN0eWxlRWxlbWVudCBvciBDU1NTdHlsZVNoZWV0IHJlcXVpcmVkLmApXHJcbiAgICB9XHJcblxyXG4gICAgc3R5bGVzID0gc3R5bGVzLnRyaW0oKVxyXG5cclxuICAgIGlmICghc3R5bGVzKSB7XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKCFfc3R5bGVFbGVtZW50KSB7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudC5pZCA9ICdjbGlwcy1zdHlsZXMnO1xyXG4gICAgICAgIF9zdHlsZUVsZW1lbnQuc2V0QXR0cmlidXRlKCdkYXRhLXNvdXJjZScsICdjbGlwcycpO1xyXG4gICAgICAgIGRvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoX3N0eWxlRWxlbWVudCk7XHJcbiAgICB9XHJcblxyXG4gICAgX3N0eWxlRWxlbWVudC50ZXh0Q29udGVudCArPSBgXFxuLyogJHtuYW1lfSAqL1xcbiR7c3R5bGVzfVxcbmA7XHJcbn1cclxuXHJcbi8vIEdsb2JhbCBzY29wZVxyXG5pZiAod2luZG93KSB7XHJcbiAgICB3aW5kb3cuY2xpcHMgPSBjbGlwc1xyXG59XHJcblxyXG4vLyBFeHBvcnRzXHJcbmV4cG9ydCBkZWZhdWx0IGNsaXBzIiwiaW1wb3J0IGNsaXBzIGZyb20gJy4uL2NsaXBzLmpzJ1xyXG5pbXBvcnQgdWkgZnJvbSAnQGdvY2xpcHMvdWkta2l0J1xyXG5cclxuLyoqXHJcbiAqIFRpcG8gZGUgY2xpcCBiYXNlIHBhcmEgbGEgZGVmaW5pY2nDs24gZGUgdmlzdGFzIHF1ZSBzZSBwdWVkZW4gYWJyaXIgZGVudHJvIGRlIHVuIHZpZXdwb3J0LlxyXG4gKiBAY2xhc3MgVmlld0NsaXBcclxuICovXHJcbmNsaXBzLmRlZmluZSgndmlldycsIHtcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH0sXHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBzdHlsZXM6IC8qY3NzKi9gXHJcbiAgICAgICAgLnZpZXcge1xyXG4gICAgICAgICAgICBkaXNwbGF5OiBibG9jaztcclxuICAgICAgICAgICAgcG9zaXRpb246IGFic29sdXRlO1xyXG4gICAgICAgICAgICB0b3A6IDA7XHJcbiAgICAgICAgICAgIGxlZnQ6IDA7XHJcbiAgICAgICAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICAgICAgICBoZWlnaHQ6IDEwMCU7XHJcbiAgICAgICAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7ICAgICAgICAgICAgXHJcbiAgICAgICAgfVxyXG4gICAgYFxyXG5cclxufSlcclxuXHJcblxyXG4vKipcclxuICogQW4gZW50cnkgaW4gYSB2aWV3cG9ydCdzIG5hdmlnYXRpb24gc3RhY2suXHJcbiAqXHJcbiAqIEB0eXBlZGVmIHtPYmplY3R9IFZpZXdTdGFja0VudHJ5XHJcbiAqIEBwcm9wZXJ0eSB7c3RyaW5nfSBwYXRoIFRoZSBwYXRoIHVzZWQgdG8gb3BlbiB0aGUgdmlldy5cclxuICogQHByb3BlcnR5IHtWaWV3fSB2aWV3IFRoZSB2aWV3IGluc3RhbmNlIHJldGFpbmVkIGZvciBiYWNrIG5hdmlnYXRpb24uXHJcbiAqIEBwcml2YXRlXHJcbiAqL1xyXG5cclxuLyoqXHJcbiAqIFRPRE86IC4uLlxyXG4gKiBAY2xhc3MgVmlld3BvcnRDbGlwXHJcbiAqL1xyXG5jbGlwcy5kZWZpbmUoJ3ZpZXdwb3J0Jywge1xyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgZXh0ZW5kczogJ3ZpZXcnLFxyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgc3R5bGVzOiAvKmNzcyovYFxyXG4gICAgICAgIC52aWV3cG9ydCB7fVxyXG4gICAgYCxcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICBzdXBlci5jcmVhdGUob3B0aW9ucylcclxuICAgICAgICBcclxuICAgICAgICAvKipcclxuICAgICAgICAgKiBNYXBlbyBkZSBydXRhcy5cclxuICAgICAgICAgKiBAdHlwZSB7Vmlld3BvcnRSb3V0ZU5vZGVbXX1cclxuICAgICAgICAgKi9cclxuICAgICAgICB0aGlzLnJvdXRlcyA9IG9wdGlvbnMucm91dGVzIHx8IFtdXHJcblxyXG4gICAgICAgIC8qKlxyXG4gICAgICAgICAqIFBpbGEgZGUgcnV0YXMgeSB2aXN0YXMgY2FyZ2FkYXMuXHJcbiAgICAgICAgICogQHR5cGUge1ZpZXdTdGFja0VudHJ5W119XHJcbiAgICAgICAgICovXHJcbiAgICAgICAgdGhpcy5zdGFjayA9IFtdXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjcmVuZGVyICovXHJcbiAgICBhc3luYyByZW5kZXIoY3R4LCBvcHRpb25zKSB7XHJcbiAgICAgICAgcmV0dXJuIC8qaHRtbCovYFxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidmlld3BvcnQgdmlld1wiPjwvZGl2PlxyXG4gICAgICAgIGBcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBUT0RPOiBEb2N1bWVudGFyLi4uXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gcGF0aFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXVxyXG4gICAgICovXHJcbiAgICBhc3luYyBvcGVuKHBhdGgsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIGNvbnNvbGUubG9nKGBPcGVuaW5nICR7cGF0aH0uLi5gLCBvcHRpb25zKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGNvbnN0IHJvdXRlID0gdGhpcy5yb3V0ZXMuZmluZChyID0+IHIucGF0aCA9PT0gcGF0aClcclxuICAgICAgICBpZiAoIXJvdXRlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFJvdXRlIG5vdCBmb3VuZDogJHtwYXRofWApXHJcbiAgICAgICAgfVxyXG5cclxuXHJcbiAgICAgICAgbGV0IHZpZXdcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgdmlldyA9IGF3YWl0IGNsaXBzLmNyZWF0ZShyb3V0ZS52aWV3LCB7IC4uLm9wdGlvbnMgfSlcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gY3JlYXRlIHZpZXcgJHtyb3V0ZS52aWV3fS5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICBhd2FpdCB2aWV3LmluY2x1ZGUodGhpcy5yb290LCB7IC4uLm9wdGlvbnMsIGhpZGRlbjogdHJ1ZSB9KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBpbmNsdWRlIHZpZXc6ICR7cm91dGUudmlld30gb24gcGF0aDogJHtwYXRofS5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBjdXJyZW50RW50cnkgPSB0aGlzLnN0YWNrLmF0KC0xKVxyXG4gICAgICAgIGlmIChjdXJyZW50RW50cnkpIHtcclxuICAgICAgICAgICAgY3VycmVudEVudHJ5LnZpZXcudG9nZ2xlKGZhbHNlLCB7IHJlbW92ZTogdHJ1ZSB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdmlldy50b2dnbGUodHJ1ZSlcclxuXHJcbiAgICAgICAgdGhpcy5zdGFjay5wdXNoKHtcclxuICAgICAgICAgICAgcGF0aCwgdmlld1xyXG4gICAgICAgIH0pXHJcblxyXG4gICAgICAgIHJldHVybiBcclxuICAgIH0sXHJcblxyXG4gICAgYXN5bmMgYmFjaygpIHtcclxuICAgICAgICBpZiAodGhpcy5zdGFjay5sZW5ndGggPiAxKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGN1cnIgPSB0aGlzLnN0YWNrLnBvcCgpXHJcbiAgICAgICAgICAgIGNvbnN0IHByZXYgPSB0aGlzLnN0YWNrLmF0KC0xKVxyXG5cclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG59KVxyXG4iXSwibmFtZXMiOlsiQ2xpcEVycm9yIl0sIm1hcHBpbmdzIjoiQUFBQSxNQUFNLFlBQVksR0FBRztBQUNyQixJQUFJLEdBQUcsRUFBRSxPQUFPO0FBQ2hCLElBQUksR0FBRyxFQUFFLE1BQU07QUFDZixJQUFJLEdBQUcsRUFBRSxNQUFNO0FBQ2YsSUFBSSxHQUFHLEVBQUUsUUFBUTtBQUNqQixJQUFJLEdBQUcsRUFBRSxPQUFPO0FBQ2hCLENBQUMsQ0FBQztBQUNGO0FBQ0EsYUFBZTtBQUNmO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQUksSUFBSSxFQUFFLENBQUMsQ0FBQyxLQUFLLE1BQU0sQ0FBQyxDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsVUFBVSxFQUFFLENBQUMsRUFBRSxLQUFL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TUFBTSxHQUFHLEdBQUcsSUFBSSxRQUFRLENBQUM7QUFDbkMsSUFBSSxNQUFNLE9BQU8sR0FBRyxJQUFJLElBQUksU0FBUyxDQUFDO0FBQ3RDO0FBQ0EsSUFBSSxNQUFNLFFBQVEsR0FBRyxNQUFNLEdBQUcsUUFBUSxDQUFDO0FBQ3ZDLElBQUksTUFBTSxTQUFTLEdBQUcsT0FBTyxHQUFHLFNBQVMsQ0FBQztBQUMxQztBQUNBLElBQUksSUFBSSxRQUFRLEtBQUssQ0FBQyxJQUFJLFNBQVMsS0FBSyxDQUFDLEVBQUU7QUFDM0MsUUFBUSxPQUFPLE9BQU8sQ0FBQyxPQUFPLENBQUMsRUFBRSxTQUFTLEVBQUUsSUFBSSxFQUFFLENBQUMsQ0FBQztBQUNwRCxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksSUFBSSxRQUFRLElBQUksQ0FBQyxFQUFFO0FBQ3ZCLFFBQVEsU0FBUyxDQUFDLE9BQU8sRUFBRSxPQUFPLEVBQUUsTUFBTSxDQUFDLENBQUM7QUFDNUMsUUFBUSxPQUFPLE9BQU8sQ0FBQyxPQUFPLENBQUMsRUFBRSxTQUFTLEVBQUUsSUFBSSxFQUFFLENBQUMsQ0FBQztBQUNwRCxJQUFJLENBQUM7QUFDTDtBQUNBLElBQUksTUFBTSxTQUFTLEdBQUcsV0FBVyxDQUFDLEdBQUcsRUFBRSxDQUFDO0FBQ3hDO0FBQ0EsSUFBSSxPQUFPLElBQUksT0FBTyxDQUFDLE9BQU8sSUFBSTtBQUNsQyxRQUFRLE1BQU0sU0FBUyxHQUFHO0FBQzFCLFlBQVksTUFBTSxFQUFFLE1BQU0sT0FBTyxDQUFDLEVBQUUsU0FBUyxFQUFFLEtBQUssRUFBRSxDQUFDO0FBQ3ZELFNBQVMsQ0FBQztBQUNWLFFBQVEsZ0JBQWdCLENBQUMsR0FBRyxDQUFDLE9BQU8sRUFBRSxTQUFTLENBQUMsQ0FBQztBQUNqRDtBQUNBLFFBQVEsTUFBTSxJQUFJLEdBQUcsR0FBRyxJQUFJO0FBQzVCLFlBQVksTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxDQUFDLEdBQUcsR0FBRyxTQUFTLEtBQUssUUFBUSxHQUFHLElBQUksQ0FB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Q0FBQyxFQUFDO0FBQ0Y7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsS0FBSyxDQUFDLE1BQU0sQ0FBQyxVQUFVLEVBQUU7QUFDekI7QUFDQTtBQUNBLElBQUksT0FBTyxFQUFFLE1BQU07QUFDbkI7QUFDQTtBQUNBLElBQUksTUFBTSxTQUFTLENBQUM7QUFDcEI7QUFDQSxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0EsSUFBSSxNQUFNLENBQUMsT0FBTyxFQUFFO0FBQ3BCLFFBQVEsS0FBSyxDQUFDLE1BQU0sQ0FBQyxPQUFPLEVBQUM7QUFDN0I7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLFFBQVEsSUFBSSxDQUFDLE1BQU0sR0FBRyxPQUFPLENBQUMsTUFBTSxJQUFJLEdBQUU7QUFDMUM7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLFFBQVEsSUFBSSxDQUFDLEtBQUssR0FBRyxHQUFFO0FBQ3ZCLElBQUksQ0FBQztBQUNMO0FBQ0E7QUFDQSxJQUFJLE1BQU0sTUFBTSxDQUFDLEdBQUcsRUFBRSxPQUFPLEVBQUU7QUFDL0IsUUFBUSxlQUFlLENBQUM7QUFDeEI7QUFDQSxRQUFRLENBQUM7QUFDVCxJQUFJLENBQUM7QUFDTDtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFJLE1BQU0sSUFBSSxDQUFDLElBQUksRUFBRSxPQUFPLEdBQUcsRUFBRSxFQUFFO0FBQ25DLFFBQVEsT0FBTyxDQUFDLEdBQUcsQ0FBQyxDQUFDLFFBQVEsRUFBRSxJQUFJLENBQUMsR0FBRyxDQUFDLEVBQUUsT0FBTyxFQUFDO0FBQ2xEO0FBQ0EsUUFBUSxNQUFNLEtBQUssR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxDQUFDLElBQUksQ0FBQyxDQUFDLElBQUksS0FBSyxJQUFJLEVBQUM7QUFDNUQsUUFBUSxJQUFJLENBQUMsS0FBSyxFQUFFO0FBQ3BCLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxDQUFDLGlCQUFpQixFQUFFLElBQUksQ0FBQyxDQUFDLENBQUM7QUFDM0QsUUFBUSxDQUFDO0FBQ1Q7QUFDQTtBQUNBLFFBQVEsSUFBSSxLQUFJO0FBQ2hCO0FBQ0EsUUFBUSxJQUFJO0FBQ1osWUFBWSxJQUFJLEdBQUcsTUFBTSxLQUFLLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsRUFBRSxHQUFHLE9BQU8sRUFBRSxFQUFDO0FBQ2pFLFFBQVEsQ0FBQyxDQUFDLE9BQU8sS0FBSyxFQUFFO0FBQ3hCLFlBQVksTUFBTSxJQUFJLFNBQVMsQ0FBQyxDQUFDLHNCQUFzQixFQUFFLEtBQUssQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLEVBQUUsRUFBRSxLQUFLLEVBQUUsQ0FBQztBQUNsRixRQUFRLENBQUM7QUFDVDtBQUNBLFFBQVEsSUFBSTtBQUNaLFlBQVksTUFBTSxJQUFJLENBQUMsT0FBTyxDQUFDLElBQUksQ0FBQyxJQUFJLEVBQUUsRUFBRSxHQUFHLE9BQU8sRUFBRSxNQUFNLEVBQUUsSUFBSSxFQUFFLEVBQUM7QUFDdkUsUUFBUSxDQUFDLENBQUMsT0FBTyxLQUFLLEVBQUU7QUFDeEIsWUFBWSxNQUFNLElBQUksU0FBUyxDQUFDLENBQUMsd0JBQXdCLEVBQUUsS0FBSyxDQUFDLElBQUksQ0FBQyxVQUFVLEVBQUUsSUFBSSxDQUFDLENBQUMsQ0FBQyxFQUFFLEVBQUUsS0FBSyxFQUFFLENBQUM7QUFDckcsUUFBUSxDQUFDO0FBQ1Q7QUFDQSxRQUFRLE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxLQUFLLENBQUMsRUFBRSxDQUFDLEVBQUUsRUFBQztBQUM5QyxRQUFRLElBQUksWUFBWSxFQUFFO0FBQzFCLFlBQVksWUFBWSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsS0FBSyxFQUFFLEVBQUUsTUFBTSxFQUFFLElBQUksRUFBRSxFQUFDO0FBQzdELFFBQVEsQ0FBQztBQUNUO0FBQ0EsUUFBUSxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksRUFBQztBQUN6QjtBQUNBLFFBQVEsSUFBSSxDQUFDLEtBQUssQ0FBQyxJQUFJLENBQUM7QUFDeEIsWUFBWSxJQUFJLEVBQUUsSUFBSTtBQUN0QixTQUFTLEVBQUM7QUFDVjtBQUNBLFFBQVEsTUFBTTtBQUNkLElBQUksQ0FBQztBQUNMO0FBQ0EsSUFBSSxNQUFNLElBQUksR0FBRztBQUNqQixRQUFRLElBQUksSUFBSSxDQUFDLEtBQUssQ0FBQyxNQUFNLEdBQUcsQ0FBQyxFQUFFO0FBQ25DLFlBQXlCLElBQUksQ0FBQyxLQUFLLENBQUMsR0FBRyxHQUFFO0FBQ3pDLFlBQXlCLElBQUksQ0FBQyxLQUFLLENBQUMsRUFBRSxDQUFDLEVBQUUsRUFBQztBQUMxQztBQUNBLFFBQVEsQ0FBQztBQUNULElBQUksQ0FBQztBQUNMO0FBQ0EsQ0FBQzs7OzsifQ==
