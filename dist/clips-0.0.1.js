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

    return clips;

})();
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuanMiLCJzb3VyY2VzIjpbIi4uL3V0aWwvZXNjYXBlLmpzIiwiLi4vLi4vdWkta2l0L2Rpc3QvdWkta2l0Lm1qcyIsIi4uL2NsaXBzLmpzIiwiLi4vYWRkLW9ucy92aWV3cy5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyJjb25zdCBIVE1MX0VTQ0FQRVMgPSB7XHJcbiAgICAnJic6ICcmYW1wOycsXHJcbiAgICAnPCc6ICcmbHQ7JyxcclxuICAgICc+JzogJyZndDsnLFxyXG4gICAgJ1wiJzogJyZxdW90OycsXHJcbiAgICBcIidcIjogJyYjMzk7J1xyXG59O1xyXG5cclxuZXhwb3J0IGRlZmF1bHQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogRXNjYXBhIGxvcyBjYXJhY3RlcmVzIGVzcGVjaWFsZXMgZW4gSFRNTC5cclxuICAgICAqIEBwYXJhbSB7Kn0geCBWYWxvciBlc3BlY2lmaWNhZG8uIFxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ2FkZW5hIGVzY2FwYWRhLlxyXG4gICAgICovXHJcbiAgICBodG1sOiAoeCkgPT4gU3RyaW5nKHgpLnJlcGxhY2UoL1smPD5cIiddL2csIChjaCkgPT4gSFRNTF9FU0NBUEVTW2NoXSksXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBFc2NhcGEgbG9zIGNhcmFjdGVyZXMgZXNwZWNpYWxlcyBlbiBsaXRlcmFsZXMgZGUgcGxhbnRpbGxhLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHN0ciBDYWRlbmEgZXNwZWNpZmljYWRhLiBcclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENhZGVuYSBlc2NhcGFkYS5cclxuICAgICAqL1xyXG4gICAgbGl0ZXJhbDogKHN0cikgPT4gc3RyXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcXFwvZywgXCJcXFxcXFxcXFwiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9gL2csIFwiXFxcXGBcIilcclxuICAgICAgICAucmVwbGFjZSgvXFwkXFx7L2csIFwiXFxcXCR7XCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcci9nLCBcIlxcXFxyXCIpXHJcblxyXG59OyIsInZhciB1aSA9IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEZvcmNlcyBhIHN5bmNocm9ub3VzIHJlZmxvdyBmb3IgdGhlIHNwZWNpZmllZCBlbGVtZW50cy5cclxuICAgICAqIEBwYXJhbSB7Li4uRWxlbWVudH0gZWxlbWVudHMgRWxlbWVudHMgd2hvc2UgbGF5b3V0IHNob3VsZCBiZSBmbHVzaGVkLlxyXG4gICAgICovXHJcbiAgICByZWZsb3c6IGZ1bmN0aW9uKC4uLmVsZW1lbnRzKSB7XHJcbiAgICAgICAgZm9yIChjb25zdCBlbCBvZiBlbGVtZW50cykge1xyXG4gICAgICAgICAgICB2b2lkIChlbC5vZmZzZXRXaWR0aCArIGVsLm9mZnNldEhlaWdodCk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxufTtcblxuLyoqXHJcbiAqIFRyYWNrcyBwZW5kaW5nIGhpZGUgb3BlcmF0aW9ucyBieSBlbGVtZW50LlxyXG4gKiBAdHlwZSB7V2Vha01hcDxIVE1MRWxlbWVudCwgT2JqZWN0Pn1cclxuICovXHJcbmNvbnN0IGhpZGluZ0VsZW1lbnRzID0gbmV3IFdlYWtNYXAoKTtcclxuXHJcbi8qKlxyXG4gKiBSZWdpc3RlcnMgYSBwZW5kaW5nIGhpZGUgb3BlcmF0aW9uIGFuZCByZXR1cm5zIGl0cyBjb21wbGV0aW9uIHByb21pc2UuXHJcbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IGVsIFRoZSBlbGVtZW50IGJlaW5nIGhpZGRlbi5cclxuICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgVGhlIGhpZGUgb3B0aW9ucy5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5yZW1vdmU9ZmFsc2VdIFdoZXRoZXIgdG8gcmVtb3ZlIHRoZSBlbGVtZW50IGZyb20gdGhlIERPTSBhZnRlciBoaWRpbmcgaXQuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBbb3B0aW9ucy5wc2V1ZG9dIFRoZSBwc2V1ZG8tZWxlbWVudCB3aG9zZSB2aXNpYmlsaXR5IHRyYW5zaXRpb24gaXMgbW9uaXRvcmVkLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTxib29sZWFufHVuZGVmaW5lZD59IFJlc29sdmVzIHRvIHRydWUgd2hlbiBoaWRpbmcgY29tcGxldGVzLCBvciB0byB1bmRlZmluZWQgaWYgdGhlIHBlbmRpbmcgXHJcbiAqIG9wZXJhdGlvbiBpcyBjYW5jZWxlZC5cclxuICovXHJcbmZ1bmN0aW9uIHdhaXRGb3JIaWRlKGVsLCBvcHRpb25zKSB7XHJcbiAgICBjb25zdCBwZW5kaW5nID0ge1xyXG4gICAgICAgIGVsLFxyXG4gICAgICAgIHJlbW92ZTogb3B0aW9ucy5yZW1vdmUsXHJcbiAgICAgICAgcHNldWRvOiAob3B0aW9ucy5wc2V1ZG8gfHwgJycpLnJlcGxhY2UoL146KD8hOikvLCAnOjonKSxcclxuICAgICAgICBkb25lKGFwcGx5KSB7XHJcbiAgICAgICAgICAgIGhpZGluZ0VsZW1lbnRzLmRlbGV0ZShlbCk7XHJcbiAgICAgICAgICAgIGlmIChhcHBseSkge1xyXG4gICAgICAgICAgICAgICAgYXBwbHlIaWRlKHRoaXMuZWwsIHsgcmVtb3ZlOiB0aGlzLnJlbW92ZSB9KTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB0aGlzLnJlc29sdmUoYXBwbHkpO1xyXG4gICAgICAgIH1cclxuICAgIH07XHJcbiAgICBwZW5kaW5nLnByb21pc2UgPSBuZXcgUHJvbWlzZShyZXNvbHZlID0+ICB7XHJcbiAgICAgICAgcGVuZGluZy5yZXNvbHZlID0gcmVzb2x2ZTtcclxuICAgIH0pO1xyXG4gICAgaGlkaW5nRWxlbWVudHMuc2V0KGVsLCBwZW5kaW5nKTtcclxuICAgIHJldHVybiBwZW5kaW5nLnByb21pc2VcclxufVxyXG5cclxuLyoqXHJcbiAqIENvbXBsZXRlcyB0aGUgaGlkZSBvcGVyYXRpb24gYnkgc2V0dGluZyB0aGUgaGlkZGVuIGF0dHJpYnV0ZSBhbmQgb3B0aW9uYWxseSByZW1vdmluZyB0aGUgZWxlbWVudCBmcm9tIHRoZSBET00uXHJcbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IGVsIFRoZSBlbGVtZW50IHRvIGhpZGUuXHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIFRoZSBoaWRlIG9wdGlvbnMuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMucmVtb3ZlPWZhbHNlXSBXaGV0aGVyIHRvIHJlbW92ZSB0aGUgZWxlbWVudCBmcm9tIHRoZSBET00uXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPGJvb2xlYW4+fSBBIHByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0cnVlIGFmdGVyIGhpZGluZyBjb21wbGV0ZXMuXHJcbiAqL1xyXG5mdW5jdGlvbiBhcHBseUhpZGUoZWwsIG9wdGlvbnMpIHtcclxuICAgIGVsLmhpZGRlbiA9IHRydWU7XHJcbiAgICBpZiAob3B0aW9ucy5yZW1vdmUpIHtcclxuICAgICAgICBlbC5yZW1vdmUoKTtcclxuICAgIH0gICAgXHJcbiAgICByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKHRydWUpXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBDb21wbGV0ZXMgYSBwZW5kaW5nIGhpZGUgb3BlcmF0aW9uIHdoZW4gYSBtYXRjaGluZyB2aXNpYmlsaXR5IHRyYW5zaXRpb24gZW5kcyBvciBpcyBjYW5jZWxlZCBhbmQgdGhlIGNvbXB1dGVkIFxyXG4gKiB2aXNpYmlsaXR5IGlzIGhpZGRlbi5cclxuICogQHBhcmFtIHtUcmFuc2l0aW9uRXZlbnR9IGV2ZW50IEEgdHJhbnNpdGlvbmVuZCBvciB0cmFuc2l0aW9uY2FuY2VsIGV2ZW50LlxyXG4gKi9cclxuZnVuY3Rpb24gY2hlY2tUcmFuc2l0aW9uKGV2ZW50KSB7XHJcbiAgICBjb25zdCBwZW5kaW5nID0gaGlkaW5nRWxlbWVudHMuZ2V0KGV2ZW50LnRhcmdldCk7XHJcbiAgICBpZiAocGVuZGluZyAmJiBldmVudC5wcm9wZXJ0eU5hbWUgPT09ICd2aXNpYmlsaXR5JyAmJiAoZXZlbnQucHNldWRvRWxlbWVudCB8fCAnJykgPT09IHBlbmRpbmcucHNldWRvICYmXHJcbiAgICAgICAgICAgIHBlbmRpbmcuZWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdpcy1oaWRkZW4nKSAmJiBcclxuICAgICAgICAgICAgd2luZG93LmdldENvbXB1dGVkU3R5bGUocGVuZGluZy5lbCwgcGVuZGluZy5wc2V1ZG8gfHwgbnVsbCkudmlzaWJpbGl0eSA9PT0gJ2hpZGRlbicpIHtcclxuICAgICAgICBwZW5kaW5nLmRvbmUodHJ1ZSk7XHJcbiAgICB9XHJcbn1cclxuXHJcbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3RyYW5zaXRpb25lbmQnLCBjaGVja1RyYW5zaXRpb24sIHRydWUpO1xyXG5kb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCd0cmFuc2l0aW9uY2FuY2VsJywgY2hlY2tUcmFuc2l0aW9uLCB0cnVlKTtcclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgZWZmZWN0IG5hbWUgZnJvbSB0aGUgZmlyc3QgY2xhc3Mgd2l0aCB0aGUgXCJmeC1cIiBwcmVmaXguIFNraXBzIG1vZGlmaWVyIGNsYXNzZXMgd2l0aCB0aGUgXCJmeC0tXCIgcHJlZml4LlxyXG4gKiBAcGFyYW0ge0VsZW1lbnR9IGVsIFRoZSBlbGVtZW50IHdob3NlIGNsYXNzZXMgYXJlIGluc3BlY3RlZC5cclxuICogQHJldHVybnMge3N0cmluZ3xudWxsfSBUaGUgZWZmZWN0IG5hbWUsIG9yIG51bGwgaWYgbm8gZWZmZWN0IGNsYXNzIGlzIHByZXNlbnQuXHJcbiAqL1xyXG5mdW5jdGlvbiBlZmZlY3ROYW1lKGVsKSB7XHJcbiAgICBmb3IgKGNvbnN0IG5hbWUgb2YgZWwuY2xhc3NMaXN0KSB7XHJcbiAgICAgICAgaWYgKG5hbWUuc3RhcnRzV2l0aCgnZngtJykgJiYgIW5hbWUuc3RhcnRzV2l0aCgnZngtLScpKSB7XHJcbiAgICAgICAgICAgIHJldHVybiBuYW1lLnNsaWNlKDMpO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuICAgIHJldHVybiBudWxsO1xyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFNob3dzLCBoaWRlcywgb3IgdG9nZ2xlcyBhbiBlbGVtZW50IGJ5IHVwZGF0aW5nIGl0cyBcImlzLWhpZGRlblwiIGNsYXNzLiBXaGVuIGhpZGluZywgc2V0cyB0aGUgaGlkZGVuIGF0dHJpYnV0ZSBhZnRlciBcclxuICogYW55IG1vbml0b3JlZCB2aXNpYmlsaXR5IHRyYW5zaXRpb24uXHJcbiAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IGVsIFRoZSBlbGVtZW50IHRvIHNob3cgb3IgaGlkZS5cclxuICogQHBhcmFtIHtib29sZWFufE9iamVjdHxudWxsfSBbc2hvd10gVHJ1ZSB0byBzaG93LCBmYWxzZSB0byBoaWRlLCBvciBhbiBvcHRpb25zIG9iamVjdC4gSWYgb21pdHRlZCBvciBudWxsLCB0b2dnbGVzIFxyXG4gKiB0aGUgY3VycmVudCBcImlzLWhpZGRlblwiIHN0YXRlLlxyXG4gKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIE9wdGlvbnMgdXNlZCB3aGVuIHBhc3NpbmcgdGhlIGRlc2lyZWQgc3RhdGUgc2VwYXJhdGVseS5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5zaG93XSBUaGUgZGVzaXJlZCBzdGF0ZSB3aGVuIHBhc3NpbmcgdGhlIG9wdGlvbnMgb2JqZWN0IGFzIHRoZSBzZWNvbmQgYXJndW1lbnQuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBbb3B0aW9ucy50cmFuc2l0aW9uXSBUaGUgZWZmZWN0IHRvIGFwcGx5LiBEZWZhdWx0cyB0byB0aGUgY3VycmVudCBlZmZlY3QuIFBhc3MgXCJub25lXCIgb3IgXCJjdXN0b21cIiB0byBcclxuICogY2xlYXIgdGhlIG5hbWVkIGVmZmVjdCB3aXRob3V0IGFkZGluZyBhbm90aGVyLlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLnJldmVyc2U9ZmFsc2VdIFdoZXRoZXIgdG8gYXBwbHkgdGhlIFwiZngtLXJldmVyc2VcIiBtb2RpZmllci5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5yZW1vdmU9ZmFsc2VdIFdoZXRoZXIgdG8gcmVtb3ZlIHRoZSBlbGVtZW50IGZyb20gdGhlIERPTSBhZnRlciBoaWRpbmcgaXQuIEFuIGV4cGxpY2l0IHZhbHVlXHJcbiAqIHVwZGF0ZXMgdGhpcyBvcHRpb24gaWYgYSBoaWRlIG9wZXJhdGlvbiBpcyBhbHJlYWR5IHBlbmRpbmcuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBbb3B0aW9ucy5wc2V1ZG9dIFRoZSBwc2V1ZG8tZWxlbWVudCB3aG9zZSB2aXNpYmlsaXR5IHRyYW5zaXRpb24gaXMgbW9uaXRvcmVkLCBzdWNoIGFzIFwiOjpiZWZvcmVcIiBvciBcclxuICogXCI6OmFmdGVyXCIuIERlZmF1bHRzIHRvIG1vbml0b3JpbmcgdGhlIGVsZW1lbnQgaXRzZWxmLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTxib29sZWFufHVuZGVmaW5lZD59IFJlc29sdmVzIHRvIHRydWUgb25jZSB0aGUgZWxlbWVudCBpcyBzaG93biBvciBoaWRpbmcgY29tcGxldGVzLCBvciB0byB1bmRlZmluZWRcclxuICogaWYgYSBwZW5kaW5nIGhpZGUgb3BlcmF0aW9uIGlzIGNhbmNlbGVkLiBBIHNob3cgcmVxdWVzdCByZXNvbHZlcyBhcyBzb29uIGFzIHRoZSB2aXNpYmxlIHN0YXRlIGlzIGFwcGxpZWQuXHJcbiAqL1xyXG51aS50b2dnbGUgPSBmdW5jdGlvbiAoZWwsIHNob3csIG9wdGlvbnMpIHtcclxuICAgIC8vIFRyYXRhbWllbnRvIGRlIHBhcsOhbWV0cm9zLlxyXG4gICAgaWYgKHR5cGVvZiBzaG93ID09PSAnb2JqZWN0JyAmJiBzaG93ICE9PSBudWxsKSB7XHJcbiAgICAgICAgb3B0aW9ucyA9IHNob3c7XHJcbiAgICAgICAgc2hvdyA9IG9wdGlvbnMuc2hvdztcclxuICAgIH0gZWxzZSB7XHJcbiAgICAgICAgb3B0aW9ucyA9IG9wdGlvbnMgfHwge307XHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgY29tcHJ1ZWJhIHNpIGVsIGVsZW1lbnRvIGVzdMOhIG9jdWx0byBvIG5vLlxyXG4gICAgY29uc3QgaXNIaWRkZW4gPSBlbC5jbGFzc0xpc3QuY29udGFpbnMoJ2lzLWhpZGRlbicpOyBcclxuICAgIGlmIChzaG93ID09PSBudWxsIHx8IHNob3cgPT09IHVuZGVmaW5lZCkge1xyXG4gICAgICAgIHNob3cgPSBpc0hpZGRlbjtcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBjb21wcnVlYmEgc2kgZWwgZWxlbWVudG8gc2UgZXN0w6Egb2N1bHRhbmRvLlxyXG4gICAgY29uc3QgcGVuZGluZyA9IGhpZGluZ0VsZW1lbnRzLmdldChlbCk7XHJcbiAgICBpZiAocGVuZGluZykge1xyXG4gICAgICAgIGlmICghc2hvdykge1xyXG4gICAgICAgICAgICBpZiAob3B0aW9ucy5yZW1vdmUgIT09IHVuZGVmaW5lZCkge1xyXG4gICAgICAgICAgICAgICAgcGVuZGluZy5yZW1vdmUgPSBvcHRpb25zLnJlbW92ZTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICByZXR1cm4gcGVuZGluZy5wcm9taXNlXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHBlbmRpbmcuZG9uZSgpO1xyXG4gICAgfVxyXG5cclxuICAgIC8vIFNpIGVsIGVsZW1lbnRvIHlhIGVzdMOhIG9jdWx0bywgdG9kYXbDrWEgc2UgcHVlZGUgcmV0aXJhciBlbCBlbGVtZW50by5cclxuICAgIGlmICghc2hvdyAmJiBpc0hpZGRlbikge1xyXG4gICAgICAgIHJldHVybiBhcHBseUhpZGUoZWwsIG9wdGlvbnMpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZXZhbMO6YSBsYSB0cmFuc2ljacOzbiBhIHJlYWxpemFyIGVzcGVjaWZpY2FkYSBlbiBvcGNpb25lcyBvIG1lZGlhbnRlIGxhIGNsYXNlIGRlIGVmZWN0byBhcGxpY2FkYS5cclxuICAgIGNvbnN0IGVmZmVjdCA9IGVmZmVjdE5hbWUoZWwpO1xyXG4gICAgY29uc3QgdHJhbnNpdGlvbiA9IG9wdGlvbnMudHJhbnNpdGlvbiB8fCBlZmZlY3Q7XHJcbiAgICBpZiAodHJhbnNpdGlvbiAhPT0gZWZmZWN0KSB7XHJcbiAgICAgICAgaWYgKGVmZmVjdCkge1xyXG4gICAgICAgICAgICBlbC5jbGFzc0xpc3QucmVtb3ZlKGBmeC0ke2VmZmVjdH1gKTtcclxuICAgICAgICB9XHJcbiAgICAgICAgaWYgKCFbJ25vbmUnLCAnY3VzdG9tJ10uaW5jbHVkZXModHJhbnNpdGlvbikpIHtcclxuICAgICAgICAgICAgZWwuY2xhc3NMaXN0LmFkZChgZngtJHt0cmFuc2l0aW9ufWApO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuICAgIGVsLmNsYXNzTGlzdC50b2dnbGUoJ2Z4LS1yZXZlcnNlJywgISFvcHRpb25zLnJldmVyc2UpO1xyXG5cclxuICAgIC8vIFNlIHJldGlyYSBlbCBhdHJpYnV0byBcImhpZGRlblwiIHBhcmEgdmlzdWFsaXphciBlbCBlbGVtZW50by5cclxuICAgIGlmIChzaG93ICYmIGVsLmhpZGRlbikge1xyXG4gICAgICAgIGVsLmhpZGRlbiA9IGZhbHNlO1xyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGZ1ZXJ6YSBlbCByZWZsb3cgZW4gY3VhbHF1aWVyIGNhc28uXHJcbiAgICB1aS5yZWZsb3coZWwpO1xyXG5cclxuICAgIC8vIFNlIGHDsWFkZSBvIGVsaW1pbmEgbGEgY2xhc2UgXCJpcy1oaWRkZW5cIiBzZWfDum4gY29ycmVzcG9uZGEuXHJcbiAgICBlbC5jbGFzc0xpc3QudG9nZ2xlKCdpcy1oaWRkZW4nLCAhc2hvdyk7XHJcblxyXG4gICAgLy8gRW4gY2FzbyBkZSB2aXN1YWxpemFjacOzbiwgY29uY2x1eWUgZWwgcHJvY2Vzby5cclxuICAgIGlmIChzaG93KSB7XHJcbiAgICAgICAgcmV0dXJuIFByb21pc2UucmVzb2x2ZSh0cnVlKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIEVuIGNhc28gZGUgb2N1bHRhY2nDs24sIHNlIGNvbXBydWViYSBxdWUgaGF5YSB1bmEgdHJhbnNpY2nDs24gZGVmaW5pZGEgc29icmUgXCJ2aXNpYmxpdHlcIiB5IGVsIGVsZW1lbnRvIHNpZ2EgdmlzaWJsZS5cclxuICAgIGNvbnN0IHBzZXVkbyA9IChvcHRpb25zLnBzZXVkbyB8fCAnJykucmVwbGFjZSgvXjooPyE6KS8sICc6OicpO1xyXG4gICAgY29uc3QgY3MgPSB3aW5kb3cuZ2V0Q29tcHV0ZWRTdHlsZShlbCwgcHNldWRvIHx8IG51bGwpO1xyXG4gICAgaWYgKGNzLnZpc2liaWxpdHkgPT09ICd2aXNpYmxlJyAmJiBcclxuICAgICAgICAgICAgY3MudHJhbnNpdGlvblByb3BlcnR5LnNwbGl0KCcsJykuc29tZShwcm9wZXJ0eSA9PiBbJ2FsbCcsICd2aXNpYmlsaXR5J10uaW5jbHVkZXMocHJvcGVydHkudHJpbSgpKSkpIHtcclxuICAgICAgICByZXR1cm4gd2FpdEZvckhpZGUoZWwsIG9wdGlvbnMpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gRW4gY2FzbyBjb250cmFyaW8sIHNlIGNvbXBsZXRhIGRpcmVjdGFtZW50ZSBsYSBvY3VsdGFjacOzbi5cclxuICAgIHJldHVybiBhcHBseUhpZGUoZWwsIG9wdGlvbnMpXHJcbn07XHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgZWxlbWVudCdzIHZpc2liaWxpdHkgc3RhdGUgYXMgdHJhY2tlZCBieSB0aGUgXCJpcy1oaWRkZW5cIiBjbGFzcy5cclxuICogQHBhcmFtIHtFbGVtZW50fSBlbCBUaGUgZWxlbWVudCB0byBjaGVjay5cclxuICogQHJldHVybnMge2Jvb2xlYW59IFRydWUgaWYgdGhlIGVsZW1lbnQgbGFja3MgdGhlIFwiaXMtaGlkZGVuXCIgY2xhc3MuXHJcbiAqL1xyXG51aS5pc1Zpc2libGUgPSBmdW5jdGlvbiAoZWwpIHtcclxuICAgIHJldHVybiAhZWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdpcy1oaWRkZW4nKTtcclxufTtcclxuXHJcbnVpLnRvZ2dsZTtcblxuY29uc3QgZWFzaW5nID0ge1xyXG5cclxuICAgIGxpbmVhcjogdCA9PiB0LFxyXG5cclxuICAgIGVhc2VJbjogdCA9PiB0ICogdCAqIHQsXHJcblxyXG4gICAgZWFzZU91dDogdCA9PiAxIC0gTWF0aC5wb3coMSAtIHQsIDMpLFxyXG5cclxuICAgIGVhc2VJbk91dDogdCA9PiAoXHJcbiAgICAgICAgdCA8IDAuNVxyXG4gICAgICAgICAgICA/IDQgKiB0ICogdCAqIHRcclxuICAgICAgICAgICAgOiAxIC0gTWF0aC5wb3coLTIgKiB0ICsgMiwgMykgLyAyXHJcbiAgICApXHJcblxyXG59O1xuXG4vKipcclxuICogQWN0aXZlIHNjcm9sbCBhbmltYXRpb25zLlxyXG4gKiBAdHlwZSB7V2Vha01hcDxXaW5kb3d8RWxlbWVudCwgeyBmcmFtZTogbnVtYmVyLCBjYW5jZWw6ICgpID0+IHZvaWQgfT59XHJcbiAqL1xyXG5jb25zdCBhY3RpdmVBbmltYXRpb25zID0gbmV3IFdlYWtNYXAoKTtcclxuXHJcbi8qKlxyXG4gKiBTbW9vdGhseSBzY3JvbGxzIGFuIGVsZW1lbnQgdG8gdGhlIHNwZWNpZmllZCBwb3NpdGlvbi4gV2hlbiB0aGUgZmlyc3QgYXJndW1lbnQgaXMgb21pdHRlZCwgdGhlIHdpbmRvdyBvYmplY3QgaXMgdXNlZC5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudHxPYmplY3R9IGVsZW1lbnRcclxuICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXVxyXG4gKiBAcGFyYW0ge251bWJlcnxudWxsfSBbb3B0aW9ucy50b3BdXHJcbiAqIEBwYXJhbSB7bnVtYmVyfG51bGx9IFtvcHRpb25zLmxlZnRdXHJcbiAqIEBwYXJhbSB7bnVtYmVyfSBbb3B0aW9ucy5kdXJhdGlvbj0wLjM1XVxyXG4gKiBAcGFyYW0ge3N0cmluZ3xmdW5jdGlvbihudW1iZXIpOiBudW1iZXJ9IFtvcHRpb25zLmVhc2luZz0nZWFzZU91dCddXHJcbiAqIEBhc3luY1xyXG4gKi9cclxudWkuc2Nyb2xsVG8gPSBmdW5jdGlvbiAoZWxlbWVudCwgb3B0aW9ucykge1xyXG4gICAgaWYgKCFpc1Njcm9sbGFibGVFbGVtZW50KGVsZW1lbnQpKSB7XHJcbiAgICAgICAgb3B0aW9ucyA9IGVsZW1lbnQgfHwge307XHJcbiAgICAgICAgZWxlbWVudCA9IHdpbmRvdztcclxuICAgIH1cclxuICAgIGNvbnN0IHtcclxuICAgICAgICB0b3AgPSBudWxsLFxyXG4gICAgICAgIGxlZnQgPSBudWxsLFxyXG4gICAgICAgIGR1cmF0aW9uID0gMC4zNSxcclxuICAgICAgICBlYXNpbmc6IGVhc2luZ09wID0gJ2Vhc2VPdXQnXHJcbiAgICB9ID0gb3B0aW9ucztcclxuXHJcbiAgICBjYW5jZWxTY3JvbGwoZWxlbWVudCk7XHJcblxyXG4gICAgY29uc3QgZWFzaW5nRm4gPSB0eXBlb2YgZWFzaW5nT3AgPT09ICdmdW5jdGlvbicgPyBlYXNpbmdPcCA6IGVhc2luZ1tlYXNpbmdPcF0gfHwgZWFzaW5nLmVhc2VPdXQ7XHJcblxyXG4gICAgY29uc3Qgc3RhcnRUb3AgPSBnZXRTY3JvbGxUb3AoZWxlbWVudCk7XHJcbiAgICBjb25zdCBzdGFydExlZnQgPSBnZXRTY3JvbGxMZWZ0KGVsZW1lbnQpO1xyXG5cclxuICAgIGNvbnN0IGVuZFRvcCA9IHRvcCA/PyBzdGFydFRvcDtcclxuICAgIGNvbnN0IGVuZExlZnQgPSBsZWZ0ID8/IHN0YXJ0TGVmdDtcclxuXHJcbiAgICBjb25zdCBkZWx0YVRvcCA9IGVuZFRvcCAtIHN0YXJ0VG9wO1xyXG4gICAgY29uc3QgZGVsdGFMZWZ0ID0gZW5kTGVmdCAtIHN0YXJ0TGVmdDtcclxuXHJcbiAgICBpZiAoZGVsdGFUb3AgPT09IDAgJiYgZGVsdGFMZWZ0ID09PSAwKSB7XHJcbiAgICAgICAgcmV0dXJuIFByb21pc2UucmVzb2x2ZSh7IGNvbXBsZXRlZDogdHJ1ZSB9KTtcclxuICAgIH1cclxuXHJcbiAgICBpZiAoZHVyYXRpb24gPD0gMCkge1xyXG4gICAgICAgIHNldFNjcm9sbChlbGVtZW50LCBlbmRMZWZ0LCBlbmRUb3ApO1xyXG4gICAgICAgIHJldHVybiBQcm9taXNlLnJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3Qgc3RhcnRUaW1lID0gcGVyZm9ybWFuY2Uubm93KCk7XHJcblxyXG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKHJlc29sdmUgPT4ge1xyXG4gICAgICAgIGNvbnN0IGFuaW1hdGlvbiA9IHtcclxuICAgICAgICAgICAgY2FuY2VsOiAoKSA9PiByZXNvbHZlKHsgY29tcGxldGVkOiBmYWxzZSB9KVxyXG4gICAgICAgIH07XHJcbiAgICAgICAgYWN0aXZlQW5pbWF0aW9ucy5zZXQoZWxlbWVudCwgYW5pbWF0aW9uKTtcclxuXHJcbiAgICAgICAgY29uc3QgdGljayA9IG5vdyA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IHByb2dyZXNzID0gTWF0aC5taW4oKG5vdyAtIHN0YXJ0VGltZSkgLyAoZHVyYXRpb24gKiAxMDAwKSwgMSk7XHJcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gZWFzaW5nRm4ocHJvZ3Jlc3MpO1xyXG4gICAgICAgICAgICBzZXRTY3JvbGwoZWxlbWVudCwgc3RhcnRMZWZ0ICsgZGVsdGFMZWZ0ICogdmFsdWUsIHN0YXJ0VG9wICsgZGVsdGFUb3AgKiB2YWx1ZSk7XHJcbiAgICAgICAgICAgIGlmIChwcm9ncmVzcyA8IDEpIHtcclxuICAgICAgICAgICAgICAgIGFuaW1hdGlvbi5mcmFtZSA9IHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTtcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIGFjdGl2ZUFuaW1hdGlvbnMuZGVsZXRlKGVsZW1lbnQpO1xyXG4gICAgICAgICAgICAgICAgcmVzb2x2ZSh7IGNvbXBsZXRlZDogdHJ1ZSB9KTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH07XHJcbiAgICAgICAgYW5pbWF0aW9uLmZyYW1lID0gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKHRpY2spO1xyXG4gICAgfSk7XHJcbn07XHJcblxyXG4vKipcclxuICogQ2FuY2VscyB0aGUgY3VycmVudCBzY3JvbGwgYW5pbWF0aW9uIGZvciBhbiBlbGVtZW50LlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqL1xyXG5mdW5jdGlvbiBjYW5jZWxTY3JvbGwoZWxlbWVudCkge1xyXG4gICAgY29uc3QgYW5pbWF0aW9uID0gYWN0aXZlQW5pbWF0aW9ucy5nZXQoZWxlbWVudCk7XHJcbiAgICBpZiAoIWFuaW1hdGlvbikge1xyXG4gICAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGNhbmNlbEFuaW1hdGlvbkZyYW1lKGFuaW1hdGlvbi5mcmFtZSk7XHJcbiAgICBhY3RpdmVBbmltYXRpb25zLmRlbGV0ZShlbGVtZW50KTtcclxuICAgIGFuaW1hdGlvbi5jYW5jZWwoKTtcclxufVxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgd2hldGhlciB0aGUgdmFsdWUgY2FuIGJlIHVzZWQgYXMgYSBzY3JvbGwgdGFyZ2V0LlxyXG4gKiBAcGFyYW0geyp9IHZhbHVlXHJcbiAqIEByZXR1cm5zIHtib29sZWFufVxyXG4gKi9cclxuZnVuY3Rpb24gaXNTY3JvbGxhYmxlRWxlbWVudCh2YWx1ZSkge1xyXG4gICAgcmV0dXJuIHZhbHVlID09PSB3aW5kb3cgfHwgKHZhbHVlICYmIHR5cGVvZiB2YWx1ZS5zY3JvbGxUb3AgPT09ICdudW1iZXInICYmIHR5cGVvZiB2YWx1ZS5zY3JvbGxMZWZ0ID09PSAnbnVtYmVyJyk7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgY3VycmVudCB2ZXJ0aWNhbCBzY3JvbGwgcG9zaXRpb24uXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR9IGVsZW1lbnRcclxuICogQHJldHVybnMge251bWJlcn1cclxuICovXHJcbmZ1bmN0aW9uIGdldFNjcm9sbFRvcChlbGVtZW50KSB7XHJcbiAgICByZXR1cm4gZWxlbWVudCA9PT0gd2luZG93ID8gd2luZG93LnNjcm9sbFkgOiBlbGVtZW50LnNjcm9sbFRvcDtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBSZXR1cm5zIHRoZSBjdXJyZW50IGhvcml6b250YWwgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEByZXR1cm5zIHtudW1iZXJ9XHJcbiAqL1xyXG5mdW5jdGlvbiBnZXRTY3JvbGxMZWZ0KGVsZW1lbnQpIHtcclxuICAgIHJldHVybiBlbGVtZW50ID09PSB3aW5kb3cgPyB3aW5kb3cuc2Nyb2xsWCA6IGVsZW1lbnQuc2Nyb2xsTGVmdDtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBTZXRzIHRoZSBzY3JvbGwgcG9zaXRpb24uXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR9IGVsZW1lbnRcclxuICogQHBhcmFtIHtudW1iZXJ9IGxlZnRcclxuICogQHBhcmFtIHtudW1iZXJ9IHRvcFxyXG4gKi9cclxuZnVuY3Rpb24gc2V0U2Nyb2xsKGVsZW1lbnQsIGxlZnQsIHRvcCkge1xyXG4gICAgaWYgKGVsZW1lbnQgPT09IHdpbmRvdykge1xyXG4gICAgICAgIHdpbmRvdy5zY3JvbGxUbyh7IGxlZnQsIHRvcCwgYmVoYXZpb3I6ICdhdXRvJyB9KTtcclxuICAgICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBlbGVtZW50LnNjcm9sbExlZnQgPSBsZWZ0O1xyXG4gICAgZWxlbWVudC5zY3JvbGxUb3AgPSB0b3A7XHJcbn1cclxuXHJcbi8vIEV4cG9ydFxyXG51aS5zY3JvbGxUbztcblxuLy8gU2UgZXhwb25lIGxhIGludGVyZmF6IGdsb2JhbCBcInVpXCIgZW4gZWwgY29udGV4dG8gZGVsIG9iamV0byBcIndpbmRvd1wiIHNpIG5vIGV4aXN0ZSBwcmV2aWFtZW50ZS5cclxuaWYgKHdpbmRvdyAmJiAhd2luZG93LnVpKSB7XHJcbiAgICB3aW5kb3cudWkgPSB1aTtcclxufVxuXG5leHBvcnQgeyB1aSBhcyBkZWZhdWx0IH07XG4vLyMgc291cmNlTWFwcGluZ1VSTD1kYXRhOmFwcGxpY2F0aW9uL2pzb247Y2hhcnNldD11dGYtODtiYXNlNjQsZXlKMlpYSnphVzl1SWpvekxDSm1hV3hsSWpvaWRXa3RhMmwwTG0xcWN5SXNJbk52ZFhKalpYTWlPbHNpTGk0dlkyOXlaUzVxY3lJc0lpNHVMMkZrWkMxdmJuTXZkRzluWjJ4bExtcHpJaXdpTGk0dmRYUnBiQzlsWVhOcGJtY3Vhbk1pTENJdUxpOWhaR1F0YjI1ekwzTmpjbTlzYkMxMGJ5NXFjeUlzSWk0dUwybHVaR1Y0TG1weklsMHNJbk52ZFhKalpYTkRiMjUwWlc1MElqcGJJbVY0Y0c5eWRDQmtaV1poZFd4MElIdGNjbHh1WEhKY2JpQWdJQ0F2S2lwY2NseHVJQ0FnSUNBcUlFWnZjbU5sY3lCaElITjVibU5vY205dWIzVnpJSEpsWm14dmR5Qm1iM0lnZEdobElITndaV05wWm1sbFpDQmxiR1Z0Wlc1MGN5NWNjbHh1SUNBZ0lDQXFJRUJ3WVhKaGJTQjdMaTR1Uld4bGJXVnVkSDBnWld4bGJXVnVkSE1nUld4bGJXVnVkSE1nZDJodmMyVWdiR0Y1YjNWMElITm9iM1ZzWkNCaVpTQm1iSFZ6YUdWa0xseHlYRzRnSUNBZ0lDb3ZYSEpjYmlBZ0lDQnlaV1pzYjNjNklHWjFibU4wYVc5dUtDNHVMbVZzWlcxbGJuUnpLU0I3WEhKY2JpQWdJQ0FnSUNBZ1ptOXlJQ2hqYjI1emRDQmxiQ0J2WmlCbGJHVnRaVzUwY3lrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCMmIybGtJQ2hsYkM1dlptWnpaWFJYYVdSMGFDQXJJR1ZzTG05bVpuTmxkRWhsYVdkb2RDazdYSEpjYmlBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1ZlRzaUxDSnBiWEJ2Y25RZ2RXa2dabkp2YlNBbkxpNHZZMjl5WlNjN1hISmNibHh5WEc0dktpcGNjbHh1SUNvZ1ZISmhZMnR6SUhCbGJtUnBibWNnYUdsa1pTQnZjR1Z5WVhScGIyNXpJR0o1SUdWc1pXMWxiblF1WEhKY2JpQXFJRUIwZVhCbElIdFhaV0ZyVFdGd1BFaFVUVXhGYkdWdFpXNTBMQ0JQWW1wbFkzUStmVnh5WEc0Z0tpOWNjbHh1WTI5dWMzUWdhR2xrYVc1blJXeGxiV1Z1ZEhNZ1BTQnVaWGNnVjJWaGEwMWhjQ2dwTzF4eVhHNWNjbHh1THlvcVhISmNiaUFxSUZKbFoybHpkR1Z5Y3lCaElIQmxibVJwYm1jZ2FHbGtaU0J2Y0dWeVlYUnBiMjRnWVc1a0lISmxkSFZ5Ym5NZ2FYUnpJR052YlhCc1pYUnBiMjRnY0hKdmJXbHpaUzVjY2x4dUlDb2dRSEJoY21GdElIdElWRTFNUld4bGJXVnVkSDBnWld3Z1ZHaGxJR1ZzWlcxbGJuUWdZbVZwYm1jZ2FHbGtaR1Z1TGx4eVhHNGdLaUJBY0dGeVlXMGdlMDlpYW1WamRIMGdiM0IwYVc5dWN5QlVhR1VnYUdsa1pTQnZjSFJwYjI1ekxseHlYRzRnS2lCQWNHRnlZVzBnZTJKdmIyeGxZVzU5SUZ0dmNIUnBiMjV6TG5KbGJXOTJaVDFtWVd4elpWMGdWMmhsZEdobGNpQjBieUJ5WlcxdmRtVWdkR2hsSUdWc1pXMWxiblFnWm5KdmJTQjBhR1VnUkU5TklHRm1kR1Z5SUdocFpHbHVaeUJwZEM1Y2NseHVJQ29nUUhCaGNtRnRJSHR6ZEhKcGJtZDlJRnR2Y0hScGIyNXpMbkJ6WlhWa2IxMGdWR2hsSUhCelpYVmtieTFsYkdWdFpXNTBJSGRvYjNObElIWnBjMmxpYVd4cGRIa2dkSEpoYm5OcGRHbHZiaUJwY3lCdGIyNXBkRzl5WldRdVhISmNiaUFxSUVCeVpYUjFjbTV6SUh0UWNtOXRhWE5sUEdKdmIyeGxZVzU4ZFc1a1pXWnBibVZrUG4wZ1VtVnpiMngyWlhNZ2RHOGdkSEoxWlNCM2FHVnVJR2hwWkdsdVp5QmpiMjF3YkdWMFpYTXNJRzl5SUhSdklIVnVaR1ZtYVc1bFpDQnBaaUIwYUdVZ2NHVnVaR2x1WnlCY2NseHVJQ29nYjNCbGNtRjBhVzl1SUdseklHTmhibU5sYkdWa0xseHlYRzRnS2k5Y2NseHVablZ1WTNScGIyNGdkMkZwZEVadmNraHBaR1VvWld3c0lHOXdkR2x2Ym5NcElIdGNjbHh1SUNBZ0lHTnZibk4wSUhCbGJtUnBibWNnUFNCN1hISmNiaUFnSUNBZ0lDQWdaV3dzWEhKY2JpQWdJQ0FnSUNBZ2NtVnRiM1psT2lCdmNIUnBiMjV6TG5KbGJXOTJaU3hjY2x4dUlDQWdJQ0FnSUNCd2MyVjFaRzg2SUNodmNIUnBiMjV6TG5CelpYVmtieUI4ZkNBbkp5a3VjbVZ3YkdGalpTZ3ZYam9vUHlFNktTOHNJQ2M2T2ljcExGeHlYRzRnSUNBZ0lDQWdJR1J2Ym1Vb1lYQndiSGtwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnYUdsa2FXNW5SV3hsYldWdWRITXVaR1ZzWlhSbEtHVnNLVnh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnBaaUFvWVhCd2JIa3BJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdJQ0FnSUdGd2NHeDVTR2xrWlNoMGFHbHpMbVZzTENCN0lISmxiVzkyWlRvZ2RHaHBjeTV5WlcxdmRtVWdmU2xjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdmVnh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQjBhR2x6TG5KbGMyOXNkbVVvWVhCd2JIa3BYSEpjYmlBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnZlZ4eVhHNGdJQ0FnY0dWdVpHbHVaeTV3Y205dGFYTmxJRDBnYm1WM0lGQnliMjFwYzJVb2NtVnpiMngyWlNBOVBpQWdlMXh5WEc0Z0lDQWdJQ0FnSUhCbGJtUnBibWN1Y21WemIyeDJaU0E5SUhKbGMyOXNkbVZjY2x4dUlDQWdJSDBwWEhKY2JpQWdJQ0JvYVdScGJtZEZiR1Z0Wlc1MGN5NXpaWFFvWld3c0lIQmxibVJwYm1jcFhISmNiaUFnSUNCeVpYUjFjbTRnY0dWdVpHbHVaeTV3Y205dGFYTmxYSEpjYm4xY2NseHVYSEpjYmk4cUtseHlYRzRnS2lCRGIyMXdiR1YwWlhNZ2RHaGxJR2hwWkdVZ2IzQmxjbUYwYVc5dUlHSjVJSE5sZEhScGJtY2dkR2hsSUdocFpHUmxiaUJoZEhSeWFXSjFkR1VnWVc1a0lHOXdkR2x2Ym1Gc2JIa2djbVZ0YjNacGJtY2dkR2hsSUdWc1pXMWxiblFnWm5KdmJTQjBhR1VnUkU5TkxseHlYRzRnS2lCQWNHRnlZVzBnZTBoVVRVeEZiR1Z0Wlc1MGZTQmxiQ0JVYUdVZ1pXeGxiV1Z1ZENCMGJ5Qm9hV1JsTGx4eVhHNGdLaUJBY0dGeVlXMGdlMDlpYW1WamRIMGdiM0IwYVc5dWN5QlVhR1VnYUdsa1pTQnZjSFJwYjI1ekxseHlYRzRnS2lCQWNHRnlZVzBnZTJKdmIyeGxZVzU5SUZ0dmNIUnBiMjV6TG5KbGJXOTJaVDFtWVd4elpWMGdWMmhsZEdobGNpQjBieUJ5WlcxdmRtVWdkR2hsSUdWc1pXMWxiblFnWm5KdmJTQjBhR1VnUkU5TkxseHlYRzRnS2lCQWNtVjBkWEp1Y3lCN1VISnZiV2x6WlR4aWIyOXNaV0Z1UG4wZ1FTQndjbTl0YVhObElIUm9ZWFFnY21WemIyeDJaWE1nZEc4Z2RISjFaU0JoWm5SbGNpQm9hV1JwYm1jZ1kyOXRjR3hsZEdWekxseHlYRzRnS2k5Y2NseHVablZ1WTNScGIyNGdZWEJ3YkhsSWFXUmxLR1ZzTENCdmNIUnBiMjV6S1NCN1hISmNiaUFnSUNCbGJDNW9hV1JrWlc0Z1BTQjBjblZsWEhKY2JpQWdJQ0JwWmlBb2IzQjBhVzl1Y3k1eVpXMXZkbVVwSUh0Y2NseHVJQ0FnSUNBZ0lDQmxiQzV5WlcxdmRtVW9LVnh5WEc0Z0lDQWdmU0FnSUNCY2NseHVJQ0FnSUhKbGRIVnliaUJRY205dGFYTmxMbkpsYzI5c2RtVW9kSEoxWlNsY2NseHVmVnh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRU52YlhCc1pYUmxjeUJoSUhCbGJtUnBibWNnYUdsa1pTQnZjR1Z5WVhScGIyNGdkMmhsYmlCaElHMWhkR05vYVc1bklIWnBjMmxpYVd4cGRIa2dkSEpoYm5OcGRHbHZiaUJsYm1SeklHOXlJR2x6SUdOaGJtTmxiR1ZrSUdGdVpDQjBhR1VnWTI5dGNIVjBaV1FnWEhKY2JpQXFJSFpwYzJsaWFXeHBkSGtnYVhNZ2FHbGtaR1Z1TGx4eVhHNGdLaUJBY0dGeVlXMGdlMVJ5WVc1emFYUnBiMjVGZG1WdWRIMGdaWFpsYm5RZ1FTQjBjbUZ1YzJsMGFXOXVaVzVrSUc5eUlIUnlZVzV6YVhScGIyNWpZVzVqWld3Z1pYWmxiblF1WEhKY2JpQXFMMXh5WEc1bWRXNWpkR2x2YmlCamFHVmphMVJ5WVc1emFYUnBiMjRvWlhabGJuUXBJSHRjY2x4dUlDQWdJR052Ym5OMElIQmxibVJwYm1jZ1BTQm9hV1JwYm1kRmJHVnRaVzUwY3k1blpYUW9aWFpsYm5RdWRHRnlaMlYwS1Z4eVhHNGdJQ0FnYVdZZ0tIQmxibVJwYm1jZ0ppWWdaWFpsYm5RdWNISnZjR1Z5ZEhsT1lXMWxJRDA5UFNBbmRtbHphV0pwYkdsMGVTY2dKaVlnS0dWMlpXNTBMbkJ6WlhWa2IwVnNaVzFsYm5RZ2ZId2dKeWNwSUQwOVBTQndaVzVrYVc1bkxuQnpaWFZrYnlBbUpseHlYRzRnSUNBZ0lDQWdJQ0FnSUNCd1pXNWthVzVuTG1Wc0xtTnNZWE56VEdsemRDNWpiMjUwWVdsdWN5Z25hWE10YUdsa1pHVnVKeWtnSmlZZ1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhkcGJtUnZkeTVuWlhSRGIyMXdkWFJsWkZOMGVXeGxLSEJsYm1ScGJtY3VaV3dzSUhCbGJtUnBibWN1Y0hObGRXUnZJSHg4SUc1MWJHd3BMblpwYzJsaWFXeHBkSGtnUFQwOUlDZG9hV1JrWlc0bktTQjdYSEpjYmlBZ0lDQWdJQ0FnY0dWdVpHbHVaeTVrYjI1bEtIUnlkV1VwWEhKY2JpQWdJQ0I5WEhKY2JuMWNjbHh1WEhKY2JtUnZZM1Z0Wlc1MExtRmtaRVYyWlc1MFRHbHpkR1Z1WlhJb0ozUnlZVzV6YVhScGIyNWxibVFuTENCamFHVmphMVJ5WVc1emFYUnBiMjRzSUhSeWRXVXBPMXh5WEc1a2IyTjFiV1Z1ZEM1aFpHUkZkbVZ1ZEV4cGMzUmxibVZ5S0NkMGNtRnVjMmwwYVc5dVkyRnVZMlZzSnl3Z1kyaGxZMnRVY21GdWMybDBhVzl1TENCMGNuVmxLVHRjY2x4dVhISmNibHh5WEc0dktpcGNjbHh1SUNvZ1VtVjBkWEp1Y3lCMGFHVWdaV1ptWldOMElHNWhiV1VnWm5KdmJTQjBhR1VnWm1seWMzUWdZMnhoYzNNZ2QybDBhQ0IwYUdVZ1hDSm1lQzFjSWlCd2NtVm1hWGd1SUZOcmFYQnpJRzF2WkdsbWFXVnlJR05zWVhOelpYTWdkMmwwYUNCMGFHVWdYQ0ptZUMwdFhDSWdjSEpsWm1sNExseHlYRzRnS2lCQWNHRnlZVzBnZTBWc1pXMWxiblI5SUdWc0lGUm9aU0JsYkdWdFpXNTBJSGRvYjNObElHTnNZWE56WlhNZ1lYSmxJR2x1YzNCbFkzUmxaQzVjY2x4dUlDb2dRSEpsZEhWeWJuTWdlM04wY21sdVozeHVkV3hzZlNCVWFHVWdaV1ptWldOMElHNWhiV1VzSUc5eUlHNTFiR3dnYVdZZ2JtOGdaV1ptWldOMElHTnNZWE56SUdseklIQnlaWE5sYm5RdVhISmNiaUFxTDF4eVhHNW1kVzVqZEdsdmJpQmxabVpsWTNST1lXMWxLR1ZzS1NCN1hISmNiaUFnSUNCbWIzSWdLR052Ym5OMElHNWhiV1VnYjJZZ1pXd3VZMnhoYzNOTWFYTjBLU0I3WEhKY2JpQWdJQ0FnSUNBZ2FXWWdLRzVoYldVdWMzUmhjblJ6VjJsMGFDZ25abmd0SnlrZ0ppWWdJVzVoYldVdWMzUmhjblJ6VjJsMGFDZ25abmd0TFNjcEtTQjdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lISmxkSFZ5YmlCdVlXMWxMbk5zYVdObEtETXBPMXh5WEc0Z0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUgxY2NseHVJQ0FnSUhKbGRIVnliaUJ1ZFd4c08xeHlYRzU5WEhKY2JseHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlGTm9iM2R6TENCb2FXUmxjeXdnYjNJZ2RHOW5aMnhsY3lCaGJpQmxiR1Z0Wlc1MElHSjVJSFZ3WkdGMGFXNW5JR2wwY3lCY0ltbHpMV2hwWkdSbGJsd2lJR05zWVhOekxpQlhhR1Z1SUdocFpHbHVaeXdnYzJWMGN5QjBhR1VnYUdsa1pHVnVJR0YwZEhKcFluVjBaU0JoWm5SbGNpQmNjbHh1SUNvZ1lXNTVJRzF2Ym1sMGIzSmxaQ0IyYVhOcFltbHNhWFI1SUhSeVlXNXphWFJwYjI0dVhISmNiaUFxSUVCd1lYSmhiU0I3U0ZSTlRFVnNaVzFsYm5SOUlHVnNJRlJvWlNCbGJHVnRaVzUwSUhSdklITm9iM2NnYjNJZ2FHbGtaUzVjY2x4dUlDb2dRSEJoY21GdElIdGliMjlzWldGdWZFOWlhbVZqZEh4dWRXeHNmU0JiYzJodmQxMGdWSEoxWlNCMGJ5QnphRzkzTENCbVlXeHpaU0IwYnlCb2FXUmxMQ0J2Y2lCaGJpQnZjSFJwYjI1eklHOWlhbVZqZEM0Z1NXWWdiMjFwZEhSbFpDQnZjaUJ1ZFd4c0xDQjBiMmRuYkdWeklGeHlYRzRnS2lCMGFHVWdZM1Z5Y21WdWRDQmNJbWx6TFdocFpHUmxibHdpSUhOMFlYUmxMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UwOWlhbVZqZEgwZ1cyOXdkR2x2Ym5OZElFOXdkR2x2Ym5NZ2RYTmxaQ0IzYUdWdUlIQmhjM05wYm1jZ2RHaGxJR1JsYzJseVpXUWdjM1JoZEdVZ2MyVndZWEpoZEdWc2VTNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0aWIyOXNaV0Z1ZlNCYmIzQjBhVzl1Y3k1emFHOTNYU0JVYUdVZ1pHVnphWEpsWkNCemRHRjBaU0IzYUdWdUlIQmhjM05wYm1jZ2RHaGxJRzl3ZEdsdmJuTWdiMkpxWldOMElHRnpJSFJvWlNCelpXTnZibVFnWVhKbmRXMWxiblF1WEhKY2JpQXFJRUJ3WVhKaGJTQjdjM1J5YVc1bmZTQmJiM0IwYVc5dWN5NTBjbUZ1YzJsMGFXOXVYU0JVYUdVZ1pXWm1aV04wSUhSdklHRndjR3g1TGlCRVpXWmhkV3gwY3lCMGJ5QjBhR1VnWTNWeWNtVnVkQ0JsWm1abFkzUXVJRkJoYzNNZ1hDSnViMjVsWENJZ2IzSWdYQ0pqZFhOMGIyMWNJaUIwYnlCY2NseHVJQ29nWTJ4bFlYSWdkR2hsSUc1aGJXVmtJR1ZtWm1WamRDQjNhWFJvYjNWMElHRmtaR2x1WnlCaGJtOTBhR1Z5TGx4eVhHNGdLaUJBY0dGeVlXMGdlMkp2YjJ4bFlXNTlJRnR2Y0hScGIyNXpMbkpsZG1WeWMyVTlabUZzYzJWZElGZG9aWFJvWlhJZ2RHOGdZWEJ3YkhrZ2RHaGxJRndpWm5ndExYSmxkbVZ5YzJWY0lpQnRiMlJwWm1sbGNpNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0aWIyOXNaV0Z1ZlNCYmIzQjBhVzl1Y3k1eVpXMXZkbVU5Wm1Gc2MyVmRJRmRvWlhSb1pYSWdkRzhnY21WdGIzWmxJSFJvWlNCbGJHVnRaVzUwSUdaeWIyMGdkR2hsSUVSUFRTQmhablJsY2lCb2FXUnBibWNnYVhRdUlFRnVJR1Y0Y0d4cFkybDBJSFpoYkhWbFhISmNiaUFxSUhWd1pHRjBaWE1nZEdocGN5QnZjSFJwYjI0Z2FXWWdZU0JvYVdSbElHOXdaWEpoZEdsdmJpQnBjeUJoYkhKbFlXUjVJSEJsYm1ScGJtY3VYSEpjYmlBcUlFQndZWEpoYlNCN2MzUnlhVzVuZlNCYmIzQjBhVzl1Y3k1d2MyVjFaRzlkSUZSb1pTQndjMlYxWkc4dFpXeGxiV1Z1ZENCM2FHOXpaU0IyYVhOcFltbHNhWFI1SUhSeVlXNXphWFJwYjI0Z2FYTWdiVzl1YVhSdmNtVmtMQ0J6ZFdOb0lHRnpJRndpT2pwaVpXWnZjbVZjSWlCdmNpQmNjbHh1SUNvZ1hDSTZPbUZtZEdWeVhDSXVJRVJsWm1GMWJIUnpJSFJ2SUcxdmJtbDBiM0pwYm1jZ2RHaGxJR1ZzWlcxbGJuUWdhWFJ6Wld4bUxseHlYRzRnS2lCQWNtVjBkWEp1Y3lCN1VISnZiV2x6WlR4aWIyOXNaV0Z1ZkhWdVpHVm1hVzVsWkQ1OUlGSmxjMjlzZG1WeklIUnZJSFJ5ZFdVZ2IyNWpaU0IwYUdVZ1pXeGxiV1Z1ZENCcGN5QnphRzkzYmlCdmNpQm9hV1JwYm1jZ1kyOXRjR3hsZEdWekxDQnZjaUIwYnlCMWJtUmxabWx1WldSY2NseHVJQ29nYVdZZ1lTQndaVzVrYVc1bklHaHBaR1VnYjNCbGNtRjBhVzl1SUdseklHTmhibU5sYkdWa0xpQkJJSE5vYjNjZ2NtVnhkV1Z6ZENCeVpYTnZiSFpsY3lCaGN5QnpiMjl1SUdGeklIUm9aU0IyYVhOcFlteGxJSE4wWVhSbElHbHpJR0Z3Y0d4cFpXUXVYSEpjYmlBcUwxeHlYRzUxYVM1MGIyZG5iR1VnUFNCbWRXNWpkR2x2YmlBb1pXd3NJSE5vYjNjc0lHOXdkR2x2Ym5NcElIdGNjbHh1SUNBZ0lDOHZJRlJ5WVhSaGJXbGxiblJ2SUdSbElIQmhjc09oYldWMGNtOXpMbHh5WEc0Z0lDQWdhV1lnS0hSNWNHVnZaaUJ6YUc5M0lEMDlQU0FuYjJKcVpXTjBKeUFtSmlCemFHOTNJQ0U5UFNCdWRXeHNLU0I3WEhKY2JpQWdJQ0FnSUNBZ2IzQjBhVzl1Y3lBOUlITm9iM2RjY2x4dUlDQWdJQ0FnSUNCemFHOTNJRDBnYjNCMGFXOXVjeTV6YUc5M1hISmNiaUFnSUNCOUlHVnNjMlVnZTF4eVhHNGdJQ0FnSUNBZ0lHOXdkR2x2Ym5NZ1BTQnZjSFJwYjI1eklIeDhJSHQ5WEhKY2JpQWdJQ0I5WEhKY2JseHlYRzRnSUNBZ0x5OGdVMlVnWTI5dGNISjFaV0poSUhOcElHVnNJR1ZzWlcxbGJuUnZJR1Z6ZE1PaElHOWpkV3gwYnlCdklHNXZMbHh5WEc0Z0lDQWdZMjl1YzNRZ2FYTklhV1JrWlc0Z1BTQmxiQzVqYkdGemMweHBjM1F1WTI5dWRHRnBibk1vSjJsekxXaHBaR1JsYmljcE95QmNjbHh1SUNBZ0lHbG1JQ2h6YUc5M0lEMDlQU0J1ZFd4c0lIeDhJSE5vYjNjZ1BUMDlJSFZ1WkdWbWFXNWxaQ2tnZTF4eVhHNGdJQ0FnSUNBZ0lITm9iM2NnUFNCcGMwaHBaR1JsYmx4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1SUNBZ0lDOHZJRk5sSUdOdmJYQnlkV1ZpWVNCemFTQmxiQ0JsYkdWdFpXNTBieUJ6WlNCbGMzVERvU0J2WTNWc2RHRnVaRzh1WEhKY2JpQWdJQ0JqYjI1emRDQndaVzVrYVc1bklEMGdhR2xrYVc1blJXeGxiV1Z1ZEhNdVoyVjBLR1ZzS1Z4eVhHNGdJQ0FnYVdZZ0tIQmxibVJwYm1jcElIdGNjbHh1SUNBZ0lDQWdJQ0JwWmlBb0lYTm9iM2NwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnYVdZZ0tHOXdkR2x2Ym5NdWNtVnRiM1psSUNFOVBTQjFibVJsWm1sdVpXUXBJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdJQ0FnSUhCbGJtUnBibWN1Y21WdGIzWmxJRDBnYjNCMGFXOXVjeTV5WlcxdmRtVmNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2ZWeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCeVpYUjFjbTRnY0dWdVpHbHVaeTV3Y205dGFYTmxYSEpjYmlBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnSUNBZ0lIQmxibVJwYm1jdVpHOXVaU2dwWEhKY2JpQWdJQ0I5WEhKY2JseHlYRzRnSUNBZ0x5OGdVMmtnWld3Z1pXeGxiV1Z1ZEc4Z2VXRWdaWE4wdzZFZ2IyTjFiSFJ2TENCMGIyUmhkc090WVNCelpTQndkV1ZrWlNCeVpYUnBjbUZ5SUdWc0lHVnNaVzFsYm5SdkxseHlYRzRnSUNBZ2FXWWdLQ0Z6YUc5M0lDWW1JR2x6U0dsa1pHVnVLU0I3WEhKY2JpQWdJQ0FnSUNBZ2NtVjBkWEp1SUdGd2NHeDVTR2xrWlNobGJDd2diM0IwYVc5dWN5bGNjbHh1SUNBZ0lIMWNjbHh1WEhKY2JpQWdJQ0F2THlCVFpTQmxkbUZzdzdwaElHeGhJSFJ5WVc1emFXTnB3N051SUdFZ2NtVmhiR2w2WVhJZ1pYTndaV05wWm1sallXUmhJR1Z1SUc5d1kybHZibVZ6SUc4Z2JXVmthV0Z1ZEdVZ2JHRWdZMnhoYzJVZ1pHVWdaV1psWTNSdklHRndiR2xqWVdSaExseHlYRzRnSUNBZ1kyOXVjM1FnWldabVpXTjBJRDBnWldabVpXTjBUbUZ0WlNobGJDbGNjbHh1SUNBZ0lHTnZibk4wSUhSeVlXNXphWFJwYjI0Z1BTQnZjSFJwYjI1ekxuUnlZVzV6YVhScGIyNGdmSHdnWldabVpXTjBYSEpjYmlBZ0lDQnBaaUFvZEhKaGJuTnBkR2x2YmlBaFBUMGdaV1ptWldOMEtTQjdYSEpjYmlBZ0lDQWdJQ0FnYVdZZ0tHVm1abVZqZENrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCbGJDNWpiR0Z6YzB4cGMzUXVjbVZ0YjNabEtHQm1lQzBrZTJWbVptVmpkSDFnS1Z4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lDQWdJQ0JwWmlBb0lWc25ibTl1WlNjc0lDZGpkWE4wYjIwblhTNXBibU5zZFdSbGN5aDBjbUZ1YzJsMGFXOXVLU2tnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0JsYkM1amJHRnpjMHhwYzNRdVlXUmtLR0JtZUMwa2UzUnlZVzV6YVhScGIyNTlZQ2xjY2x4dUlDQWdJQ0FnSUNCOVhISmNiaUFnSUNCOVhISmNiaUFnSUNCbGJDNWpiR0Z6YzB4cGMzUXVkRzluWjJ4bEtDZG1lQzB0Y21WMlpYSnpaU2NzSUNFaGIzQjBhVzl1Y3k1eVpYWmxjbk5sS1Z4eVhHNWNjbHh1SUNBZ0lDOHZJRk5sSUhKbGRHbHlZU0JsYkNCaGRISnBZblYwYnlCY0ltaHBaR1JsYmx3aUlIQmhjbUVnZG1semRXRnNhWHBoY2lCbGJDQmxiR1Z0Wlc1MGJ5NWNjbHh1SUNBZ0lHbG1JQ2h6YUc5M0lDWW1JR1ZzTG1ocFpHUmxiaWtnZTF4eVhHNGdJQ0FnSUNBZ0lHVnNMbWhwWkdSbGJpQTlJR1poYkhObFhISmNiaUFnSUNCOVhISmNibHh5WEc0Z0lDQWdMeThnVTJVZ1puVmxjbnBoSUdWc0lISmxabXh2ZHlCbGJpQmpkV0ZzY1hWcFpYSWdZMkZ6Ynk1Y2NseHVJQ0FnSUhWcExuSmxabXh2ZHlobGJDbGNjbHh1WEhKY2JpQWdJQ0F2THlCVFpTQmh3N0ZoWkdVZ2J5QmxiR2x0YVc1aElHeGhJR05zWVhObElGd2lhWE10YUdsa1pHVnVYQ0lnYzJWbnc3cHVJR052Y25KbGMzQnZibVJoTGx4eVhHNGdJQ0FnWld3dVkyeGhjM05NYVhOMExuUnZaMmRzWlNnbmFYTXRhR2xrWkdWdUp5d2dJWE5vYjNjcFhISmNibHh5WEc0Z0lDQWdMeThnUlc0Z1kyRnpieUJrWlNCMmFYTjFZV3hwZW1GamFjT3piaXdnWTI5dVkyeDFlV1VnWld3Z2NISnZZMlZ6Ynk1Y2NseHVJQ0FnSUdsbUlDaHphRzkzS1NCN1hISmNiaUFnSUNBZ0lDQWdjbVYwZFhKdUlGQnliMjFwYzJVdWNtVnpiMngyWlNoMGNuVmxLVnh5WEc0Z0lDQWdmVnh5WEc1Y2NseHVJQ0FnSUM4dklFVnVJR05oYzI4Z1pHVWdiMk4xYkhSaFkybkRzMjRzSUhObElHTnZiWEJ5ZFdWaVlTQnhkV1VnYUdGNVlTQjFibUVnZEhKaGJuTnBZMm5EczI0Z1pHVm1hVzVwWkdFZ2MyOWljbVVnWENKMmFYTnBZbXhwZEhsY0lpQjVJR1ZzSUdWc1pXMWxiblJ2SUhOcFoyRWdkbWx6YVdKc1pTNWNjbHh1SUNBZ0lHTnZibk4wSUhCelpYVmtieUE5SUNodmNIUnBiMjV6TG5CelpYVmtieUI4ZkNBbkp5a3VjbVZ3YkdGalpTZ3ZYam9vUHlFNktTOHNJQ2M2T2ljcFhISmNiaUFnSUNCamIyNXpkQ0JqY3lBOUlIZHBibVJ2ZHk1blpYUkRiMjF3ZFhSbFpGTjBlV3hsS0dWc0xDQndjMlYxWkc4Z2ZId2diblZzYkNsY2NseHVJQ0FnSUdsbUlDaGpjeTUyYVhOcFltbHNhWFI1SUQwOVBTQW5kbWx6YVdKc1pTY2dKaVlnWEhKY2JpQWdJQ0FnSUNBZ0lDQWdJR056TG5SeVlXNXphWFJwYjI1UWNtOXdaWEowZVM1emNHeHBkQ2duTENjcExuTnZiV1VvY0hKdmNHVnlkSGtnUFQ0Z1d5ZGhiR3duTENBbmRtbHphV0pwYkdsMGVTZGRMbWx1WTJ4MVpHVnpLSEJ5YjNCbGNuUjVMblJ5YVcwb0tTa3BLU0I3WEhKY2JpQWdJQ0FnSUNBZ2NtVjBkWEp1SUhkaGFYUkdiM0pJYVdSbEtHVnNMQ0J2Y0hScGIyNXpLVnh5WEc0Z0lDQWdmVnh5WEc1Y2NseHVJQ0FnSUM4dklFVnVJR05oYzI4Z1kyOXVkSEpoY21sdkxDQnpaU0JqYjIxd2JHVjBZU0JrYVhKbFkzUmhiV1Z1ZEdVZ2JHRWdiMk4xYkhSaFkybkRzMjR1WEhKY2JpQWdJQ0J5WlhSMWNtNGdZWEJ3YkhsSWFXUmxLR1ZzTENCdmNIUnBiMjV6S1Z4eVhHNTlYSEpjYmx4eVhHNHZLaXBjY2x4dUlDb2dVbVYwZFhKdWN5QjBhR1VnWld4bGJXVnVkQ2R6SUhacGMybGlhV3hwZEhrZ2MzUmhkR1VnWVhNZ2RISmhZMnRsWkNCaWVTQjBhR1VnWENKcGN5MW9hV1JrWlc1Y0lpQmpiR0Z6Y3k1Y2NseHVJQ29nUUhCaGNtRnRJSHRGYkdWdFpXNTBmU0JsYkNCVWFHVWdaV3hsYldWdWRDQjBieUJqYUdWamF5NWNjbHh1SUNvZ1FISmxkSFZ5Ym5NZ2UySnZiMnhsWVc1OUlGUnlkV1VnYVdZZ2RHaGxJR1ZzWlcxbGJuUWdiR0ZqYTNNZ2RHaGxJRndpYVhNdGFHbGtaR1Z1WENJZ1kyeGhjM011WEhKY2JpQXFMMXh5WEc1MWFTNXBjMVpwYzJsaWJHVWdQU0JtZFc1amRHbHZiaUFvWld3cElIdGNjbHh1SUNBZ0lISmxkSFZ5YmlBaFpXd3VZMnhoYzNOTWFYTjBMbU52Ym5SaGFXNXpLQ2RwY3kxb2FXUmtaVzRuS1R0Y2NseHVmVnh5WEc1Y2NseHVaWGh3YjNKMElHUmxabUYxYkhRZ2RXa3VkRzluWjJ4bE95SXNJbU52Ym5OMElHVmhjMmx1WnlBOUlIdGNjbHh1WEhKY2JpQWdJQ0JzYVc1bFlYSTZJSFFnUFQ0Z2RDeGNjbHh1WEhKY2JpQWdJQ0JsWVhObFNXNDZJSFFnUFQ0Z2RDQXFJSFFnS2lCMExGeHlYRzVjY2x4dUlDQWdJR1ZoYzJWUGRYUTZJSFFnUFQ0Z01TQXRJRTFoZEdndWNHOTNLREVnTFNCMExDQXpLU3hjY2x4dVhISmNiaUFnSUNCbFlYTmxTVzVQZFhRNklIUWdQVDRnS0Z4eVhHNGdJQ0FnSUNBZ0lIUWdQQ0F3TGpWY2NseHVJQ0FnSUNBZ0lDQWdJQ0FnUHlBMElDb2dkQ0FxSUhRZ0tpQjBYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lEb2dNU0F0SUUxaGRHZ3VjRzkzS0MweUlDb2dkQ0FySURJc0lETXBJQzhnTWx4eVhHNGdJQ0FnS1Z4eVhHNWNjbHh1ZlR0Y2NseHVYSEpjYm1WNGNHOXlkQ0JrWldaaGRXeDBJR1ZoYzJsdVp6dGNjbHh1SWl3aWFXMXdiM0owSUhWcElHWnliMjBnSnk0dUwyTnZjbVVuTzF4eVhHNXBiWEJ2Y25RZ1pXRnphVzVuSUdaeWIyMGdKeTR1TDNWMGFXd3ZaV0Z6YVc1bkxtcHpKenRjY2x4dVhISmNiaThxS2x4eVhHNGdLaUJCWTNScGRtVWdjMk55YjJ4c0lHRnVhVzFoZEdsdmJuTXVYSEpjYmlBcUlFQjBlWEJsSUh0WFpXRnJUV0Z3UEZkcGJtUnZkM3hGYkdWdFpXNTBMQ0I3SUdaeVlXMWxPaUJ1ZFcxaVpYSXNJR05oYm1ObGJEb2dLQ2tnUFQ0Z2RtOXBaQ0I5UG4xY2NseHVJQ292WEhKY2JtTnZibk4wSUdGamRHbDJaVUZ1YVcxaGRHbHZibk1nUFNCdVpYY2dWMlZoYTAxaGNDZ3BPMXh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRk50YjI5MGFHeDVJSE5qY205c2JITWdZVzRnWld4bGJXVnVkQ0IwYnlCMGFHVWdjM0JsWTJsbWFXVmtJSEJ2YzJsMGFXOXVMaUJYYUdWdUlIUm9aU0JtYVhKemRDQmhjbWQxYldWdWRDQnBjeUJ2YldsMGRHVmtMQ0IwYUdVZ2QybHVaRzkzSUc5aWFtVmpkQ0JwY3lCMWMyVmtMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZkU5aWFtVmpkSDBnWld4bGJXVnVkRnh5WEc0Z0tpQkFjR0Z5WVcwZ2UwOWlhbVZqZEgwZ1cyOXdkR2x2Ym5OZFhISmNiaUFxSUVCd1lYSmhiU0I3Ym5WdFltVnlmRzUxYkd4OUlGdHZjSFJwYjI1ekxuUnZjRjFjY2x4dUlDb2dRSEJoY21GdElIdHVkVzFpWlhKOGJuVnNiSDBnVzI5d2RHbHZibk11YkdWbWRGMWNjbHh1SUNvZ1FIQmhjbUZ0SUh0dWRXMWlaWEo5SUZ0dmNIUnBiMjV6TG1SMWNtRjBhVzl1UFRBdU16VmRYSEpjYmlBcUlFQndZWEpoYlNCN2MzUnlhVzVuZkdaMWJtTjBhVzl1S0c1MWJXSmxjaWs2SUc1MWJXSmxjbjBnVzI5d2RHbHZibk11WldGemFXNW5QU2RsWVhObFQzVjBKMTFjY2x4dUlDb2dRR0Z6ZVc1alhISmNiaUFxTDF4eVhHNTFhUzV6WTNKdmJHeFVieUE5SUdaMWJtTjBhVzl1SUNobGJHVnRaVzUwTENCdmNIUnBiMjV6S1NCN1hISmNiaUFnSUNCcFppQW9JV2x6VTJOeWIyeHNZV0pzWlVWc1pXMWxiblFvWld4bGJXVnVkQ2twSUh0Y2NseHVJQ0FnSUNBZ0lDQnZjSFJwYjI1eklEMGdaV3hsYldWdWRDQjhmQ0I3ZlR0Y2NseHVJQ0FnSUNBZ0lDQmxiR1Z0Wlc1MElEMGdkMmx1Wkc5M08xeHlYRzRnSUNBZ2ZWeHlYRzRnSUNBZ1kyOXVjM1FnZTF4eVhHNGdJQ0FnSUNBZ0lIUnZjQ0E5SUc1MWJHd3NYSEpjYmlBZ0lDQWdJQ0FnYkdWbWRDQTlJRzUxYkd3c1hISmNiaUFnSUNBZ0lDQWdaSFZ5WVhScGIyNGdQU0F3TGpNMUxGeHlYRzRnSUNBZ0lDQWdJR1ZoYzJsdVp6b2daV0Z6YVc1blQzQWdQU0FuWldGelpVOTFkQ2RjY2x4dUlDQWdJSDBnUFNCdmNIUnBiMjV6TzF4eVhHNWNjbHh1SUNBZ0lHTmhibU5sYkZOamNtOXNiQ2hsYkdWdFpXNTBLVHRjY2x4dVhISmNiaUFnSUNCamIyNXpkQ0JsWVhOcGJtZEdiaUE5SUhSNWNHVnZaaUJsWVhOcGJtZFBjQ0E5UFQwZ0oyWjFibU4wYVc5dUp5QS9JR1ZoYzJsdVowOXdJRG9nWldGemFXNW5XMlZoYzJsdVowOXdYU0I4ZkNCbFlYTnBibWN1WldGelpVOTFkRHRjY2x4dVhISmNiaUFnSUNCamIyNXpkQ0J6ZEdGeWRGUnZjQ0E5SUdkbGRGTmpjbTlzYkZSdmNDaGxiR1Z0Wlc1MEtUdGNjbHh1SUNBZ0lHTnZibk4wSUhOMFlYSjBUR1ZtZENBOUlHZGxkRk5qY205c2JFeGxablFvWld4bGJXVnVkQ2s3WEhKY2JseHlYRzRnSUNBZ1kyOXVjM1FnWlc1a1ZHOXdJRDBnZEc5d0lEOC9JSE4wWVhKMFZHOXdPMXh5WEc0Z0lDQWdZMjl1YzNRZ1pXNWtUR1ZtZENBOUlHeGxablFnUHo4Z2MzUmhjblJNWldaME8xeHlYRzVjY2x4dUlDQWdJR052Ym5OMElHUmxiSFJoVkc5d0lEMGdaVzVrVkc5d0lDMGdjM1JoY25SVWIzQTdYSEpjYmlBZ0lDQmpiMjV6ZENCa1pXeDBZVXhsWm5RZ1BTQmxibVJNWldaMElDMGdjM1JoY25STVpXWjBPMXh5WEc1Y2NseHVJQ0FnSUdsbUlDaGtaV3gwWVZSdmNDQTlQVDBnTUNBbUppQmtaV3gwWVV4bFpuUWdQVDA5SURBcElIdGNjbHh1SUNBZ0lDQWdJQ0J5WlhSMWNtNGdVSEp2YldselpTNXlaWE52YkhabEtIc2dZMjl0Y0d4bGRHVmtPaUIwY25WbElIMHBPMXh5WEc0Z0lDQWdmVnh5WEc1Y2NseHVJQ0FnSUdsbUlDaGtkWEpoZEdsdmJpQThQU0F3S1NCN1hISmNiaUFnSUNBZ0lDQWdjMlYwVTJOeWIyeHNLR1ZzWlcxbGJuUXNJR1Z1WkV4bFpuUXNJR1Z1WkZSdmNDazdYSEpjYmlBZ0lDQWdJQ0FnY21WMGRYSnVJRkJ5YjIxcGMyVXVjbVZ6YjJ4MlpTaDdJR052YlhCc1pYUmxaRG9nZEhKMVpTQjlLVHRjY2x4dUlDQWdJSDFjY2x4dVhISmNiaUFnSUNCamIyNXpkQ0J6ZEdGeWRGUnBiV1VnUFNCd1pYSm1iM0p0WVc1alpTNXViM2NvS1R0Y2NseHVYSEpjYmlBZ0lDQnlaWFIxY200Z2JtVjNJRkJ5YjIxcGMyVW9jbVZ6YjJ4MlpTQTlQaUI3WEhKY2JpQWdJQ0FnSUNBZ1kyOXVjM1FnWVc1cGJXRjBhVzl1SUQwZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCallXNWpaV3c2SUNncElEMCtJSEpsYzI5c2RtVW9leUJqYjIxd2JHVjBaV1E2SUdaaGJITmxJSDBwWEhKY2JpQWdJQ0FnSUNBZ2ZUdGNjbHh1SUNBZ0lDQWdJQ0JoWTNScGRtVkJibWx0WVhScGIyNXpMbk5sZENobGJHVnRaVzUwTENCaGJtbHRZWFJwYjI0cE8xeHlYRzVjY2x4dUlDQWdJQ0FnSUNCamIyNXpkQ0IwYVdOcklEMGdibTkzSUQwK0lIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ1kyOXVjM1FnY0hKdlozSmxjM01nUFNCTllYUm9MbTFwYmlnb2JtOTNJQzBnYzNSaGNuUlVhVzFsS1NBdklDaGtkWEpoZEdsdmJpQXFJREV3TURBcExDQXhLVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdZMjl1YzNRZ2RtRnNkV1VnUFNCbFlYTnBibWRHYmlod2NtOW5jbVZ6Y3lrN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhObGRGTmpjbTlzYkNobGJHVnRaVzUwTENCemRHRnlkRXhsWm5RZ0t5QmtaV3gwWVV4bFpuUWdLaUIyWVd4MVpTd2djM1JoY25SVWIzQWdLeUJrWld4MFlWUnZjQ0FxSUhaaGJIVmxLVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdhV1lnS0hCeWIyZHlaWE56SUR3Z01Ta2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWVc1cGJXRjBhVzl1TG1aeVlXMWxJRDBnY21WeGRXVnpkRUZ1YVcxaGRHbHZia1p5WVcxbEtIUnBZMnNwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0I5SUdWc2MyVWdlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWVdOMGFYWmxRVzVwYldGMGFXOXVjeTVrWld4bGRHVW9aV3hsYldWdWRDazdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lDQWdJQ0J5WlhOdmJIWmxLSHNnWTI5dGNHeGxkR1ZrT2lCMGNuVmxJSDBwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0I5WEhKY2JpQWdJQ0FnSUNBZ2ZUdGNjbHh1SUNBZ0lDQWdJQ0JoYm1sdFlYUnBiMjR1Wm5KaGJXVWdQU0J5WlhGMVpYTjBRVzVwYldGMGFXOXVSbkpoYldVb2RHbGpheWs3WEhKY2JpQWdJQ0I5S1R0Y2NseHVmVnh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRU5oYm1ObGJITWdkR2hsSUdOMWNuSmxiblFnYzJOeWIyeHNJR0Z1YVcxaGRHbHZiaUJtYjNJZ1lXNGdaV3hsYldWdWRDNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0WGFXNWtiM2Q4Uld4bGJXVnVkSDBnWld4bGJXVnVkRnh5WEc0Z0tpOWNjbHh1Wm5WdVkzUnBiMjRnWTJGdVkyVnNVMk55YjJ4c0tHVnNaVzFsYm5RcElIdGNjbHh1SUNBZ0lHTnZibk4wSUdGdWFXMWhkR2x2YmlBOUlHRmpkR2wyWlVGdWFXMWhkR2x2Ym5NdVoyVjBLR1ZzWlcxbGJuUXBPMXh5WEc0Z0lDQWdhV1lnS0NGaGJtbHRZWFJwYjI0cElIdGNjbHh1SUNBZ0lDQWdJQ0J5WlhSMWNtNDdYSEpjYmlBZ0lDQjlYSEpjYmlBZ0lDQmpZVzVqWld4QmJtbHRZWFJwYjI1R2NtRnRaU2hoYm1sdFlYUnBiMjR1Wm5KaGJXVXBPMXh5WEc0Z0lDQWdZV04wYVhabFFXNXBiV0YwYVc5dWN5NWtaV3hsZEdVb1pXeGxiV1Z1ZENrN1hISmNiaUFnSUNCaGJtbHRZWFJwYjI0dVkyRnVZMlZzS0NrN1hISmNibjFjY2x4dVhISmNiaThxS2x4eVhHNGdLaUJTWlhSMWNtNXpJSGRvWlhSb1pYSWdkR2hsSUhaaGJIVmxJR05oYmlCaVpTQjFjMlZrSUdGeklHRWdjMk55YjJ4c0lIUmhjbWRsZEM1Y2NseHVJQ29nUUhCaGNtRnRJSHNxZlNCMllXeDFaVnh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdZbTl2YkdWaGJuMWNjbHh1SUNvdlhISmNibVoxYm1OMGFXOXVJR2x6VTJOeWIyeHNZV0pzWlVWc1pXMWxiblFvZG1Gc2RXVXBJSHRjY2x4dUlDQWdJSEpsZEhWeWJpQjJZV3gxWlNBOVBUMGdkMmx1Wkc5M0lIeDhJQ2gyWVd4MVpTQW1KaUIwZVhCbGIyWWdkbUZzZFdVdWMyTnliMnhzVkc5d0lEMDlQU0FuYm5WdFltVnlKeUFtSmlCMGVYQmxiMllnZG1Gc2RXVXVjMk55YjJ4c1RHVm1kQ0E5UFQwZ0oyNTFiV0psY2ljcE8xeHlYRzU5WEhKY2JseHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlGSmxkSFZ5Ym5NZ2RHaGxJR04xY25KbGJuUWdkbVZ5ZEdsallXd2djMk55YjJ4c0lIQnZjMmwwYVc5dUxseHlYRzRnS2lCQWNHRnlZVzBnZTFkcGJtUnZkM3hGYkdWdFpXNTBmU0JsYkdWdFpXNTBYSEpjYmlBcUlFQnlaWFIxY201eklIdHVkVzFpWlhKOVhISmNiaUFxTDF4eVhHNW1kVzVqZEdsdmJpQm5aWFJUWTNKdmJHeFViM0FvWld4bGJXVnVkQ2tnZTF4eVhHNGdJQ0FnY21WMGRYSnVJR1ZzWlcxbGJuUWdQVDA5SUhkcGJtUnZkeUEvSUhkcGJtUnZkeTV6WTNKdmJHeFpJRG9nWld4bGJXVnVkQzV6WTNKdmJHeFViM0E3WEhKY2JuMWNjbHh1WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVW1WMGRYSnVjeUIwYUdVZ1kzVnljbVZ1ZENCb2IzSnBlbTl1ZEdGc0lITmpjbTlzYkNCd2IzTnBkR2x2Ymk1Y2NseHVJQ29nUUhCaGNtRnRJSHRYYVc1a2IzZDhSV3hsYldWdWRIMGdaV3hsYldWdWRGeHlYRzRnS2lCQWNtVjBkWEp1Y3lCN2JuVnRZbVZ5ZlZ4eVhHNGdLaTljY2x4dVpuVnVZM1JwYjI0Z1oyVjBVMk55YjJ4c1RHVm1kQ2hsYkdWdFpXNTBLU0I3WEhKY2JpQWdJQ0J5WlhSMWNtNGdaV3hsYldWdWRDQTlQVDBnZDJsdVpHOTNJRDhnZDJsdVpHOTNMbk5qY205c2JGZ2dPaUJsYkdWdFpXNTBMbk5qY205c2JFeGxablE3WEhKY2JuMWNjbHh1WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVTJWMGN5QjBhR1VnYzJOeWIyeHNJSEJ2YzJsMGFXOXVMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZlNCbGJHVnRaVzUwWEhKY2JpQXFJRUJ3WVhKaGJTQjdiblZ0WW1WeWZTQnNaV1owWEhKY2JpQXFJRUJ3WVhKaGJTQjdiblZ0WW1WeWZTQjBiM0JjY2x4dUlDb3ZYSEpjYm1aMWJtTjBhVzl1SUhObGRGTmpjbTlzYkNobGJHVnRaVzUwTENCc1pXWjBMQ0IwYjNBcElIdGNjbHh1SUNBZ0lHbG1JQ2hsYkdWdFpXNTBJRDA5UFNCM2FXNWtiM2NwSUh0Y2NseHVJQ0FnSUNBZ0lDQjNhVzVrYjNjdWMyTnliMnhzVkc4b2V5QnNaV1owTENCMGIzQXNJR0psYUdGMmFXOXlPaUFuWVhWMGJ5Y2dmU2s3WEhKY2JpQWdJQ0FnSUNBZ2NtVjBkWEp1TzF4eVhHNGdJQ0FnZlZ4eVhHNGdJQ0FnWld4bGJXVnVkQzV6WTNKdmJHeE1aV1owSUQwZ2JHVm1kRHRjY2x4dUlDQWdJR1ZzWlcxbGJuUXVjMk55YjJ4c1ZHOXdJRDBnZEc5d08xeHlYRzU5WEhKY2JseHlYRzR2THlCRmVIQnZjblJjY2x4dVpYaHdiM0owSUdSbFptRjFiSFFnZFdrdWMyTnliMnhzVkc4N1hISmNiaUlzSW1sdGNHOXlkQ0IxYVNCbWNtOXRJQ2N1TDJOdmNtVW5PMXh5WEc1Y2NseHVMeThnUVdSa0xXOXVjMXh5WEc1cGJYQnZjblFnSnk0dllXUmtMVzl1Y3k5MGIyZG5iR1VuTzF4eVhHNXBiWEJ2Y25RZ0p5NHZZV1JrTFc5dWN5OXpZM0p2Ykd3dGRHOG5PMXh5WEc1Y2NseHVMeThnUlhod2IzSjBYSEpjYm1WNGNHOXlkQ0JrWldaaGRXeDBJSFZwTzF4eVhHNWNjbHh1THk4Z1UyVWdaWGh3YjI1bElHeGhJR2x1ZEdWeVptRjZJR2RzYjJKaGJDQmNJblZwWENJZ1pXNGdaV3dnWTI5dWRHVjRkRzhnWkdWc0lHOWlhbVYwYnlCY0luZHBibVJ2ZDF3aUlITnBJRzV2SUdWNGFYTjBaU0J3Y21WMmFXRnRaVzUwWlM1Y2NseHVhV1lnS0hkcGJtUnZkeUFtSmlBaGQybHVaRzkzTG5WcEtTQjdYSEpjYmlBZ0lDQjNhVzVrYjNjdWRXa2dQU0IxYVR0Y2NseHVmVnh5WEc0aVhTd2libUZ0WlhNaU9sdGRMQ0p0WVhCd2FXNW5jeUk2SWtGQlFVRXNVMEZCWlR0QlFVTm1PMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeEpRVUZKTEUxQlFVMHNSVUZCUlN4VFFVRlRMRWRCUVVjc1VVRkJVU3hGUVVGRk8wRkJRMnhETEZGQlFWRXNTMEZCU3l4TlFVRk5MRVZCUVVVc1NVRkJTU3hSUVVGUkxFVkJRVVU3UVVGRGJrTXNXVUZCV1N4TlFVRk5MRVZCUVVVc1EwRkJReXhYUVVGWExFZEJRVWNzUlVGQlJTeERRVUZETEZsQlFWa3NRMEZCUXl4RFFVRkRPMEZCUTNCRUxGRkJRVkVzUTBGQlF6dEJRVU5VTEVsQlFVa3NRMEZCUXp0QlFVTk1PMEZCUTBFc1EwRkJRenM3UVVOV1JEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRTFCUVUwc1kwRkJZeXhIUVVGSExFbEJRVWtzVDBGQlR5eEZRVUZGTEVOQlFVTTdRVUZEY2tNN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hUUVVGVExGZEJRVmNzUTBGQlF5eEZRVUZGTEVWQlFVVXNUMEZCVHl4RlFVRkZPMEZCUTJ4RExFbEJRVWtzVFVGQlRTeFBRVUZQTEVkQlFVYzdRVUZEY0VJc1VVRkJVU3hGUVVGRk8wRkJRMVlzVVVGQlVTeE5RVUZOTEVWQlFVVXNUMEZCVHl4RFFVRkRMRTFCUVUwN1FVRkRPVUlzVVVGQlVTeE5RVUZOTEVWQlFVVXNRMEZCUXl4UFFVRlBMRU5CUVVNc1RVRkJUU3hKUVVGSkxFVkJRVVVzUlVGQlJTeFBRVUZQTEVOQlFVTXNVMEZCVXl4RlFVRkZMRWxCUVVrc1EwRkJRenRCUVVNdlJDeFJRVUZSTEVsQlFVa3NRMEZCUXl4TFFVRkxMRVZCUVVVN1FVRkRjRUlzV1VGQldTeGpRVUZqTEVOQlFVTXNUVUZCVFN4RFFVRkRMRVZCUVVVc1JVRkJRenRCUVVOeVF5eFpRVUZaTEVsQlFVa3NTMEZCU3l4RlFVRkZPMEZCUTNaQ0xHZENRVUZuUWl4VFFVRlRMRU5CUVVNc1NVRkJTU3hEUVVGRExFVkJRVVVzUlVGQlJTeEZRVUZGTEUxQlFVMHNSVUZCUlN4SlFVRkpMRU5CUVVNc1RVRkJUU3hGUVVGRkxFVkJRVU03UVVGRE0wUXNXVUZCV1N4RFFVRkRPMEZCUTJJc1dVRkJXU3hKUVVGSkxFTkJRVU1zVDBGQlR5eERRVUZETEV0QlFVc3NSVUZCUXp0QlFVTXZRaXhSUVVGUkxFTkJRVU03UVVGRFZDeE5RVUZMTzBGQlEwd3NTVUZCU1N4UFFVRlBMRU5CUVVNc1QwRkJUeXhIUVVGSExFbEJRVWtzVDBGQlR5eERRVUZETEU5QlFVOHNTMEZCU3p0QlFVTTVReXhSUVVGUkxFOUJRVThzUTBGQlF5eFBRVUZQTEVkQlFVY3NVVUZCVHp0QlFVTnFReXhKUVVGSkxFTkJRVU1zUlVGQlF6dEJRVU5PTEVsQlFVa3NZMEZCWXl4RFFVRkRMRWRCUVVjc1EwRkJReXhGUVVGRkxFVkJRVVVzVDBGQlR5eEZRVUZETzBGQlEyNURMRWxCUVVrc1QwRkJUeXhQUVVGUExFTkJRVU1zVDBGQlR6dEJRVU14UWl4RFFVRkRPMEZCUTBRN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc1UwRkJVeXhEUVVGRExFVkJRVVVzUlVGQlJTeFBRVUZQTEVWQlFVVTdRVUZEYUVNc1NVRkJTU3hGUVVGRkxFTkJRVU1zVFVGQlRTeEhRVUZITEV0QlFVazdRVUZEY0VJc1NVRkJTU3hKUVVGSkxFOUJRVThzUTBGQlF5eE5RVUZOTEVWQlFVVTdRVUZEZUVJc1VVRkJVU3hGUVVGRkxFTkJRVU1zVFVGQlRTeEhRVUZGTzBGQlEyNUNMRWxCUVVrc1EwRkJRenRCUVVOTUxFbEJRVWtzVDBGQlR5eFBRVUZQTEVOQlFVTXNUMEZCVHl4RFFVRkRMRWxCUVVrc1EwRkJRenRCUVVOb1F5eERRVUZETzBGQlEwUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEVzVTBGQlV5eGxRVUZsTEVOQlFVTXNTMEZCU3l4RlFVRkZPMEZCUTJoRExFbEJRVWtzVFVGQlRTeFBRVUZQTEVkQlFVY3NZMEZCWXl4RFFVRkRMRWRCUVVjc1EwRkJReXhMUVVGTExFTkJRVU1zVFVGQlRTeEZRVUZETzBGQlEzQkVMRWxCUVVrc1NVRkJTU3hQUVVGUExFbEJRVWtzUzBGQlN5eERRVUZETEZsQlFWa3NTMEZCU3l4WlFVRlpMRWxCUVVrc1EwRkJReXhMUVVGTExFTkJRVU1zWVVGQllTeEpRVUZKTEVWQlFVVXNUVUZCVFN4UFFVRlBMRU5CUVVNc1RVRkJUVHRCUVVONFJ5eFpRVUZaTEU5QlFVOHNRMEZCUXl4RlFVRkZMRU5CUVVNc1UwRkJVeXhEUVVGRExGRkJRVkVzUTBGQlF5eFhRVUZYTEVOQlFVTTdRVUZEZEVRc1dVRkJXU3hOUVVGTkxFTkJRVU1zWjBKQlFXZENMRU5CUVVNc1QwRkJUeXhEUVVGRExFVkJRVVVzUlVGQlJTeFBRVUZQTEVOQlFVTXNUVUZCVFN4SlFVRkpMRWxCUVVrc1EwRkJReXhEUVVGRExGVkJRVlVzUzBGQlN5eFJRVUZSTEVWQlFVVTdRVUZEYWtjc1VVRkJVU3hQUVVGUExFTkJRVU1zU1VGQlNTeERRVUZETEVsQlFVa3NSVUZCUXp0QlFVTXhRaXhKUVVGSkxFTkJRVU03UVVGRFRDeERRVUZETzBGQlEwUTdRVUZEUVN4UlFVRlJMRU5CUVVNc1owSkJRV2RDTEVOQlFVTXNaVUZCWlN4RlFVRkZMR1ZCUVdVc1JVRkJSU3hKUVVGSkxFTkJRVU1zUTBGQlF6dEJRVU5zUlN4UlFVRlJMRU5CUVVNc1owSkJRV2RDTEVOQlFVTXNhMEpCUVd0Q0xFVkJRVVVzWlVGQlpTeEZRVUZGTEVsQlFVa3NRMEZCUXl4RFFVRkRPMEZCUTNKRk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1UwRkJVeXhWUVVGVkxFTkJRVU1zUlVGQlJTeEZRVUZGTzBGQlEzaENMRWxCUVVrc1MwRkJTeXhOUVVGTkxFbEJRVWtzU1VGQlNTeEZRVUZGTEVOQlFVTXNVMEZCVXl4RlFVRkZPMEZCUTNKRExGRkJRVkVzU1VGQlNTeEpRVUZKTEVOQlFVTXNWVUZCVlN4RFFVRkRMRXRCUVVzc1EwRkJReXhKUVVGSkxFTkJRVU1zU1VGQlNTeERRVUZETEZWQlFWVXNRMEZCUXl4TlFVRk5MRU5CUVVNc1JVRkJSVHRCUVVOb1JTeFpRVUZaTEU5QlFVOHNTVUZCU1N4RFFVRkRMRXRCUVVzc1EwRkJReXhEUVVGRExFTkJRVU1zUTBGQlF6dEJRVU5xUXl4UlFVRlJMRU5CUVVNN1FVRkRWQ3hKUVVGSkxFTkJRVU03UVVGRFRDeEpRVUZKTEU5QlFVOHNTVUZCU1N4RFFVRkRPMEZCUTJoQ0xFTkJRVU03UVVGRFJEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNSVUZCUlN4RFFVRkRMRTFCUVUwc1IwRkJSeXhWUVVGVkxFVkJRVVVzUlVGQlJTeEpRVUZKTEVWQlFVVXNUMEZCVHl4RlFVRkZPMEZCUTNwRE8wRkJRMEVzU1VGQlNTeEpRVUZKTEU5QlFVOHNTVUZCU1N4TFFVRkxMRkZCUVZFc1NVRkJTU3hKUVVGSkxFdEJRVXNzU1VGQlNTeEZRVUZGTzBGQlEyNUVMRkZCUVZFc1QwRkJUeXhIUVVGSExFdEJRVWs3UVVGRGRFSXNVVUZCVVN4SlFVRkpMRWRCUVVjc1QwRkJUeXhEUVVGRExFdEJRVWs3UVVGRE0wSXNTVUZCU1N4RFFVRkRMRTFCUVUwN1FVRkRXQ3hSUVVGUkxFOUJRVThzUjBGQlJ5eFBRVUZQTEVsQlFVa3NSMEZCUlR0QlFVTXZRaXhKUVVGSkxFTkJRVU03UVVGRFREdEJRVU5CTzBGQlEwRXNTVUZCU1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhGUVVGRkxFTkJRVU1zVTBGQlV5eERRVUZETEZGQlFWRXNRMEZCUXl4WFFVRlhMRU5CUVVNc1EwRkJRenRCUVVONFJDeEpRVUZKTEVsQlFVa3NTVUZCU1N4TFFVRkxMRWxCUVVrc1NVRkJTU3hKUVVGSkxFdEJRVXNzVTBGQlV5eEZRVUZGTzBGQlF6ZERMRkZCUVZFc1NVRkJTU3hIUVVGSExGTkJRVkU3UVVGRGRrSXNTVUZCU1N4RFFVRkRPMEZCUTB3N1FVRkRRVHRCUVVOQkxFbEJRVWtzVFVGQlRTeFBRVUZQTEVkQlFVY3NZMEZCWXl4RFFVRkRMRWRCUVVjc1EwRkJReXhGUVVGRkxFVkJRVU03UVVGRE1VTXNTVUZCU1N4SlFVRkpMRTlCUVU4c1JVRkJSVHRCUVVOcVFpeFJRVUZSTEVsQlFVa3NRMEZCUXl4SlFVRkpMRVZCUVVVN1FVRkRia0lzV1VGQldTeEpRVUZKTEU5QlFVOHNRMEZCUXl4TlFVRk5MRXRCUVVzc1UwRkJVeXhGUVVGRk8wRkJRemxETEdkQ1FVRm5RaXhQUVVGUExFTkJRVU1zVFVGQlRTeEhRVUZITEU5QlFVOHNRMEZCUXl4UFFVRk5PMEZCUXk5RExGbEJRVmtzUTBGQlF6dEJRVU5pTEZsQlFWa3NUMEZCVHl4UFFVRlBMRU5CUVVNc1QwRkJUenRCUVVOc1F5eFJRVUZSTEVOQlFVTTdRVUZEVkN4UlFVRlJMRTlCUVU4c1EwRkJReXhKUVVGSkxFZEJRVVU3UVVGRGRFSXNTVUZCU1N4RFFVRkRPMEZCUTB3N1FVRkRRVHRCUVVOQkxFbEJRVWtzU1VGQlNTeERRVUZETEVsQlFVa3NTVUZCU1N4UlFVRlJMRVZCUVVVN1FVRkRNMElzVVVGQlVTeFBRVUZQTEZOQlFWTXNRMEZCUXl4RlFVRkZMRVZCUVVVc1QwRkJUeXhEUVVGRE8wRkJRM0pETEVsQlFVa3NRMEZCUXp0QlFVTk1PMEZCUTBFN1FVRkRRU3hKUVVGSkxFMUJRVTBzVFVGQlRTeEhRVUZITEZWQlFWVXNRMEZCUXl4RlFVRkZMRVZCUVVNN1FVRkRha01zU1VGQlNTeE5RVUZOTEZWQlFWVXNSMEZCUnl4UFFVRlBMRU5CUVVNc1ZVRkJWU3hKUVVGSkxFOUJRVTA3UVVGRGJrUXNTVUZCU1N4SlFVRkpMRlZCUVZVc1MwRkJTeXhOUVVGTkxFVkJRVVU3UVVGREwwSXNVVUZCVVN4SlFVRkpMRTFCUVUwc1JVRkJSVHRCUVVOd1FpeFpRVUZaTEVWQlFVVXNRMEZCUXl4VFFVRlRMRU5CUVVNc1RVRkJUU3hEUVVGRExFTkJRVU1zUjBGQlJ5eEZRVUZGTEUxQlFVMHNRMEZCUXl4RFFVRkRMRVZCUVVNN1FVRkRMME1zVVVGQlVTeERRVUZETzBGQlExUXNVVUZCVVN4SlFVRkpMRU5CUVVNc1EwRkJReXhOUVVGTkxFVkJRVVVzVVVGQlVTeERRVUZETEVOQlFVTXNVVUZCVVN4RFFVRkRMRlZCUVZVc1EwRkJReXhGUVVGRk8wRkJRM1JFTEZsQlFWa3NSVUZCUlN4RFFVRkRMRk5CUVZNc1EwRkJReXhIUVVGSExFTkJRVU1zUTBGQlF5eEhRVUZITEVWQlFVVXNWVUZCVlN4RFFVRkRMRU5CUVVNc1JVRkJRenRCUVVOb1JDeFJRVUZSTEVOQlFVTTdRVUZEVkN4SlFVRkpMRU5CUVVNN1FVRkRUQ3hKUVVGSkxFVkJRVVVzUTBGQlF5eFRRVUZUTEVOQlFVTXNUVUZCVFN4RFFVRkRMR0ZCUVdFc1JVRkJSU3hEUVVGRExFTkJRVU1zVDBGQlR5eERRVUZETEU5QlFVOHNSVUZCUXp0QlFVTjZSRHRCUVVOQk8wRkJRMEVzU1VGQlNTeEpRVUZKTEVsQlFVa3NTVUZCU1N4RlFVRkZMRU5CUVVNc1RVRkJUU3hGUVVGRk8wRkJRek5DTEZGQlFWRXNSVUZCUlN4RFFVRkRMRTFCUVUwc1IwRkJSeXhOUVVGTE8wRkJRM3BDTEVsQlFVa3NRMEZCUXp0QlFVTk1PMEZCUTBFN1FVRkRRU3hKUVVGSkxFVkJRVVVzUTBGQlF5eE5RVUZOTEVOQlFVTXNSVUZCUlN4RlFVRkRPMEZCUTJwQ08wRkJRMEU3UVVGRFFTeEpRVUZKTEVWQlFVVXNRMEZCUXl4VFFVRlRMRU5CUVVNc1RVRkJUU3hEUVVGRExGZEJRVmNzUlVGQlJTeERRVUZETEVsQlFVa3NSVUZCUXp0QlFVTXpRenRCUVVOQk8wRkJRMEVzU1VGQlNTeEpRVUZKTEVsQlFVa3NSVUZCUlR0QlFVTmtMRkZCUVZFc1QwRkJUeXhQUVVGUExFTkJRVU1zVDBGQlR5eERRVUZETEVsQlFVa3NRMEZCUXp0QlFVTndReXhKUVVGSkxFTkJRVU03UVVGRFREdEJRVU5CTzBGQlEwRXNTVUZCU1N4TlFVRk5MRTFCUVUwc1IwRkJSeXhEUVVGRExFOUJRVThzUTBGQlF5eE5RVUZOTEVsQlFVa3NSVUZCUlN4RlFVRkZMRTlCUVU4c1EwRkJReXhUUVVGVExFVkJRVVVzU1VGQlNTeEZRVUZETzBGQlEyeEZMRWxCUVVrc1RVRkJUU3hGUVVGRkxFZEJRVWNzVFVGQlRTeERRVUZETEdkQ1FVRm5RaXhEUVVGRExFVkJRVVVzUlVGQlJTeE5RVUZOTEVsQlFVa3NTVUZCU1N4RlFVRkRPMEZCUXpGRUxFbEJRVWtzU1VGQlNTeEZRVUZGTEVOQlFVTXNWVUZCVlN4TFFVRkxMRk5CUVZNN1FVRkRia01zV1VGQldTeEZRVUZGTEVOQlFVTXNhMEpCUVd0Q0xFTkJRVU1zUzBGQlN5eERRVUZETEVkQlFVY3NRMEZCUXl4RFFVRkRMRWxCUVVrc1EwRkJReXhSUVVGUkxFbEJRVWtzUTBGQlF5eExRVUZMTEVWQlFVVXNXVUZCV1N4RFFVRkRMRU5CUVVNc1VVRkJVU3hEUVVGRExGRkJRVkVzUTBGQlF5eEpRVUZKTEVWQlFVVXNRMEZCUXl4RFFVRkRMRVZCUVVVN1FVRkRhRWdzVVVGQlVTeFBRVUZQTEZkQlFWY3NRMEZCUXl4RlFVRkZMRVZCUVVVc1QwRkJUeXhEUVVGRE8wRkJRM1pETEVsQlFVa3NRMEZCUXp0QlFVTk1PMEZCUTBFN1FVRkRRU3hKUVVGSkxFOUJRVThzVTBGQlV5eERRVUZETEVWQlFVVXNSVUZCUlN4UFFVRlBMRU5CUVVNN1FVRkRha01zUlVGQlF6dEJRVU5FTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxFVkJRVVVzUTBGQlF5eFRRVUZUTEVkQlFVY3NWVUZCVlN4RlFVRkZMRVZCUVVVN1FVRkROMElzU1VGQlNTeFBRVUZQTEVOQlFVTXNSVUZCUlN4RFFVRkRMRk5CUVZNc1EwRkJReXhSUVVGUkxFTkJRVU1zVjBGQlZ5eERRVUZETEVOQlFVTTdRVUZETDBNc1JVRkJRenRCUVVORU8wRkJRMlVzUlVGQlJTeERRVUZETEUxQlFVMDdPMEZEZWt4NFFpeE5RVUZOTEUxQlFVMHNSMEZCUnp0QlFVTm1PMEZCUTBFc1NVRkJTU3hOUVVGTkxFVkJRVVVzUTBGQlF5eEpRVUZKTEVOQlFVTTdRVUZEYkVJN1FVRkRRU3hKUVVGSkxFMUJRVTBzUlVGQlJTeERRVUZETEVsQlFVa3NRMEZCUXl4SFFVRkhMRU5CUVVNc1IwRkJSeXhEUVVGRE8wRkJRekZDTzBGQlEwRXNTVUZCU1N4UFFVRlBMRVZCUVVVc1EwRkJReXhKUVVGSkxFTkJRVU1zUjBGQlJ5eEpRVUZKTEVOQlFVTXNSMEZCUnl4RFFVRkRMRU5CUVVNc1IwRkJSeXhEUVVGRExFVkJRVVVzUTBGQlF5eERRVUZETzBGQlEzaERPMEZCUTBFc1NVRkJTU3hUUVVGVExFVkJRVVVzUTBGQlF6dEJRVU5vUWl4UlFVRlJMRU5CUVVNc1IwRkJSeXhIUVVGSE8wRkJRMllzWTBGQll5eERRVUZETEVkQlFVY3NRMEZCUXl4SFFVRkhMRU5CUVVNc1IwRkJSeXhEUVVGRE8wRkJRek5DTEdOQlFXTXNRMEZCUXl4SFFVRkhMRWxCUVVrc1EwRkJReXhIUVVGSExFTkJRVU1zUlVGQlJTeEhRVUZITEVOQlFVTXNSMEZCUnl4RFFVRkRMRVZCUVVVc1EwRkJReXhEUVVGRExFZEJRVWNzUTBGQlF6dEJRVU0zUXl4TFFVRkxPMEZCUTB3N1FVRkRRU3hEUVVGRE96dEJRMWhFTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1RVRkJUU3huUWtGQlowSXNSMEZCUnl4SlFVRkpMRTlCUVU4c1JVRkJSU3hEUVVGRE8wRkJRM1pETzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVN4RlFVRkZMRU5CUVVNc1VVRkJVU3hIUVVGSExGVkJRVlVzVDBGQlR5eEZRVUZGTEU5QlFVOHNSVUZCUlR0QlFVTXhReXhKUVVGSkxFbEJRVWtzUTBGQlF5eHRRa0ZCYlVJc1EwRkJReXhQUVVGUExFTkJRVU1zUlVGQlJUdEJRVU4yUXl4UlFVRlJMRTlCUVU4c1IwRkJSeXhQUVVGUExFbEJRVWtzUlVGQlJTeERRVUZETzBGQlEyaERMRkZCUVZFc1QwRkJUeXhIUVVGSExFMUJRVTBzUTBGQlF6dEJRVU42UWl4SlFVRkpMRU5CUVVNN1FVRkRUQ3hKUVVGSkxFMUJRVTA3UVVGRFZpeFJRVUZSTEVkQlFVY3NSMEZCUnl4SlFVRkpPMEZCUTJ4Q0xGRkJRVkVzU1VGQlNTeEhRVUZITEVsQlFVazdRVUZEYmtJc1VVRkJVU3hSUVVGUkxFZEJRVWNzU1VGQlNUdEJRVU4yUWl4UlFVRlJMRTFCUVUwc1JVRkJSU3hSUVVGUkxFZEJRVWNzVTBGQlV6dEJRVU53UXl4TFFVRkxMRWRCUVVjc1QwRkJUeXhEUVVGRE8wRkJRMmhDTzBGQlEwRXNTVUZCU1N4WlFVRlpMRU5CUVVNc1QwRkJUeXhEUVVGRExFTkJRVU03UVVGRE1VSTdRVUZEUVN4SlFVRkpMRTFCUVUwc1VVRkJVU3hIUVVGSExFOUJRVThzVVVGQlVTeExRVUZMTEZWQlFWVXNSMEZCUnl4UlFVRlJMRWRCUVVjc1RVRkJUU3hEUVVGRExGRkJRVkVzUTBGQlF5eEpRVUZKTEUxQlFVMHNRMEZCUXl4UFFVRlBMRU5CUVVNN1FVRkRjRWM3UVVGRFFTeEpRVUZKTEUxQlFVMHNVVUZCVVN4SFFVRkhMRmxCUVZrc1EwRkJReXhQUVVGUExFTkJRVU1zUTBGQlF6dEJRVU16UXl4SlFVRkpMRTFCUVUwc1UwRkJVeXhIUVVGSExHRkJRV0VzUTBGQlF5eFBRVUZQTEVOQlFVTXNRMEZCUXp0QlFVTTNRenRCUVVOQkxFbEJRVWtzVFVGQlRTeE5RVUZOTEVkQlFVY3NSMEZCUnl4SlFVRkpMRkZCUVZFc1EwRkJRenRCUVVOdVF5eEpRVUZKTEUxQlFVMHNUMEZCVHl4SFFVRkhMRWxCUVVrc1NVRkJTU3hUUVVGVExFTkJRVU03UVVGRGRFTTdRVUZEUVN4SlFVRkpMRTFCUVUwc1VVRkJVU3hIUVVGSExFMUJRVTBzUjBGQlJ5eFJRVUZSTEVOQlFVTTdRVUZEZGtNc1NVRkJTU3hOUVVGTkxGTkJRVk1zUjBGQlJ5eFBRVUZQTEVkQlFVY3NVMEZCVXl4RFFVRkRPMEZCUXpGRE8wRkJRMEVzU1VGQlNTeEpRVUZKTEZGQlFWRXNTMEZCU3l4RFFVRkRMRWxCUVVrc1UwRkJVeXhMUVVGTExFTkJRVU1zUlVGQlJUdEJRVU16UXl4UlFVRlJMRTlCUVU4c1QwRkJUeXhEUVVGRExFOUJRVThzUTBGQlF5eEZRVUZGTEZOQlFWTXNSVUZCUlN4SlFVRkpMRVZCUVVVc1EwRkJReXhEUVVGRE8wRkJRM0JFTEVsQlFVa3NRMEZCUXp0QlFVTk1PMEZCUTBFc1NVRkJTU3hKUVVGSkxGRkJRVkVzU1VGQlNTeERRVUZETEVWQlFVVTdRVUZEZGtJc1VVRkJVU3hUUVVGVExFTkJRVU1zVDBGQlR5eEZRVUZGTEU5QlFVOHNSVUZCUlN4TlFVRk5MRU5CUVVNc1EwRkJRenRCUVVNMVF5eFJRVUZSTEU5QlFVOHNUMEZCVHl4RFFVRkRMRTlCUVU4c1EwRkJReXhGUVVGRkxGTkJRVk1zUlVGQlJTeEpRVUZKTEVWQlFVVXNRMEZCUXl4RFFVRkRPMEZCUTNCRUxFbEJRVWtzUTBGQlF6dEJRVU5NTzBGQlEwRXNTVUZCU1N4TlFVRk5MRk5CUVZNc1IwRkJSeXhYUVVGWExFTkJRVU1zUjBGQlJ5eEZRVUZGTEVOQlFVTTdRVUZEZUVNN1FVRkRRU3hKUVVGSkxFOUJRVThzU1VGQlNTeFBRVUZQTEVOQlFVTXNUMEZCVHl4SlFVRkpPMEZCUTJ4RExGRkJRVkVzVFVGQlRTeFRRVUZUTEVkQlFVYzdRVUZETVVJc1dVRkJXU3hOUVVGTkxFVkJRVVVzVFVGQlRTeFBRVUZQTEVOQlFVTXNSVUZCUlN4VFFVRlRMRVZCUVVVc1MwRkJTeXhGUVVGRkxFTkJRVU03UVVGRGRrUXNVMEZCVXl4RFFVRkRPMEZCUTFZc1VVRkJVU3huUWtGQlowSXNRMEZCUXl4SFFVRkhMRU5CUVVNc1QwRkJUeXhGUVVGRkxGTkJRVk1zUTBGQlF5eERRVUZETzBGQlEycEVPMEZCUTBFc1VVRkJVU3hOUVVGTkxFbEJRVWtzUjBGQlJ5eEhRVUZITEVsQlFVazdRVUZETlVJc1dVRkJXU3hOUVVGTkxGRkJRVkVzUjBGQlJ5eEpRVUZKTEVOQlFVTXNSMEZCUnl4RFFVRkRMRU5CUVVNc1IwRkJSeXhIUVVGSExGTkJRVk1zUzBGQlN5eFJRVUZSTEVkQlFVY3NTVUZCU1N4RFFVRkRMRVZCUVVVc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRGFFWXNXVUZCV1N4TlFVRk5MRXRCUVVzc1IwRkJSeXhSUVVGUkxFTkJRVU1zVVVGQlVTeERRVUZETEVOQlFVTTdRVUZETjBNc1dVRkJXU3hUUVVGVExFTkJRVU1zVDBGQlR5eEZRVUZGTEZOQlFWTXNSMEZCUnl4VFFVRlRMRWRCUVVjc1MwRkJTeXhGUVVGRkxGRkJRVkVzUjBGQlJ5eFJRVUZSTEVkQlFVY3NTMEZCU3l4RFFVRkRMRU5CUVVNN1FVRkRNMFlzV1VGQldTeEpRVUZKTEZGQlFWRXNSMEZCUnl4RFFVRkRMRVZCUVVVN1FVRkRPVUlzWjBKQlFXZENMRk5CUVZNc1EwRkJReXhMUVVGTExFZEJRVWNzY1VKQlFYRkNMRU5CUVVNc1NVRkJTU3hEUVVGRExFTkJRVU03UVVGRE9VUXNXVUZCV1N4RFFVRkRMRTFCUVUwN1FVRkRia0lzWjBKQlFXZENMR2RDUVVGblFpeERRVUZETEUxQlFVMHNRMEZCUXl4UFFVRlBMRU5CUVVNc1EwRkJRenRCUVVOcVJDeG5Ra0ZCWjBJc1QwRkJUeXhEUVVGRExFVkJRVVVzVTBGQlV5eEZRVUZGTEVsQlFVa3NSVUZCUlN4RFFVRkRMRU5CUVVNN1FVRkROME1zV1VGQldTeERRVUZETzBGQlEySXNVVUZCVVN4RFFVRkRMRU5CUVVNN1FVRkRWaXhSUVVGUkxGTkJRVk1zUTBGQlF5eExRVUZMTEVkQlFVY3NjVUpCUVhGQ0xFTkJRVU1zU1VGQlNTeERRVUZETEVOQlFVTTdRVUZEZEVRc1NVRkJTU3hEUVVGRExFTkJRVU1zUTBGQlF6dEJRVU5RTEVWQlFVTTdRVUZEUkR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEVzVTBGQlV5eFpRVUZaTEVOQlFVTXNUMEZCVHl4RlFVRkZPMEZCUXk5Q0xFbEJRVWtzVFVGQlRTeFRRVUZUTEVkQlFVY3NaMEpCUVdkQ0xFTkJRVU1zUjBGQlJ5eERRVUZETEU5QlFVOHNRMEZCUXl4RFFVRkRPMEZCUTNCRUxFbEJRVWtzU1VGQlNTeERRVUZETEZOQlFWTXNSVUZCUlR0QlFVTndRaXhSUVVGUkxFOUJRVTg3UVVGRFppeEpRVUZKTEVOQlFVTTdRVUZEVEN4SlFVRkpMRzlDUVVGdlFpeERRVUZETEZOQlFWTXNRMEZCUXl4TFFVRkxMRU5CUVVNc1EwRkJRenRCUVVNeFF5eEpRVUZKTEdkQ1FVRm5RaXhEUVVGRExFMUJRVTBzUTBGQlF5eFBRVUZQTEVOQlFVTXNRMEZCUXp0QlFVTnlReXhKUVVGSkxGTkJRVk1zUTBGQlF5eE5RVUZOTEVWQlFVVXNRMEZCUXp0QlFVTjJRaXhEUVVGRE8wRkJRMFE3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1UwRkJVeXh0UWtGQmJVSXNRMEZCUXl4TFFVRkxMRVZCUVVVN1FVRkRjRU1zU1VGQlNTeFBRVUZQTEV0QlFVc3NTMEZCU3l4TlFVRk5MRXRCUVVzc1MwRkJTeXhKUVVGSkxFOUJRVThzUzBGQlN5eERRVUZETEZOQlFWTXNTMEZCU3l4UlFVRlJMRWxCUVVrc1QwRkJUeXhMUVVGTExFTkJRVU1zVlVGQlZTeExRVUZMTEZGQlFWRXNRMEZCUXl4RFFVRkRPMEZCUTNSSUxFTkJRVU03UVVGRFJEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxGTkJRVk1zV1VGQldTeERRVUZETEU5QlFVOHNSVUZCUlR0QlFVTXZRaXhKUVVGSkxFOUJRVThzVDBGQlR5eExRVUZMTEUxQlFVMHNSMEZCUnl4TlFVRk5MRU5CUVVNc1QwRkJUeXhIUVVGSExFOUJRVThzUTBGQlF5eFRRVUZUTEVOQlFVTTdRVUZEYmtVc1EwRkJRenRCUVVORU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1UwRkJVeXhoUVVGaExFTkJRVU1zVDBGQlR5eEZRVUZGTzBGQlEyaERMRWxCUVVrc1QwRkJUeXhQUVVGUExFdEJRVXNzVFVGQlRTeEhRVUZITEUxQlFVMHNRMEZCUXl4UFFVRlBMRWRCUVVjc1QwRkJUeXhEUVVGRExGVkJRVlVzUTBGQlF6dEJRVU53UlN4RFFVRkRPMEZCUTBRN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc1UwRkJVeXhEUVVGRExFOUJRVThzUlVGQlJTeEpRVUZKTEVWQlFVVXNSMEZCUnl4RlFVRkZPMEZCUTNaRExFbEJRVWtzU1VGQlNTeFBRVUZQTEV0QlFVc3NUVUZCVFN4RlFVRkZPMEZCUXpWQ0xGRkJRVkVzVFVGQlRTeERRVUZETEZGQlFWRXNRMEZCUXl4RlFVRkZMRWxCUVVrc1JVRkJSU3hIUVVGSExFVkJRVVVzVVVGQlVTeEZRVUZGTEUxQlFVMHNSVUZCUlN4RFFVRkRMRU5CUVVNN1FVRkRla1FzVVVGQlVTeFBRVUZQTzBGQlEyWXNTVUZCU1N4RFFVRkRPMEZCUTB3c1NVRkJTU3hQUVVGUExFTkJRVU1zVlVGQlZTeEhRVUZITEVsQlFVa3NRMEZCUXp0QlFVTTVRaXhKUVVGSkxFOUJRVThzUTBGQlF5eFRRVUZUTEVkQlFVY3NSMEZCUnl4RFFVRkRPMEZCUXpWQ0xFTkJRVU03UVVGRFJEdEJRVU5CTzBGQlEyVXNSVUZCUlN4RFFVRkRMRkZCUVZFN08wRkRMMGd4UWp0QlFVTkJMRWxCUVVrc1RVRkJUU3hKUVVGSkxFTkJRVU1zVFVGQlRTeERRVUZETEVWQlFVVXNSVUZCUlR0QlFVTXhRaXhKUVVGSkxFMUJRVTBzUTBGQlF5eEZRVUZGTEVkQlFVY3NSVUZCUlN4RFFVRkRPMEZCUTI1Q096czdPeUo5XG4iLCIvLyBjbGlwcy5qc1xyXG5cclxuLy8gaW1wb3J0IGVqcyBmcm9tICcuL3V0aWwvZWpzLmpzJ1xyXG5pbXBvcnQgZXNjYXBlIGZyb20gJy4vdXRpbC9lc2NhcGUuanMnXHJcblxyXG5pbXBvcnQgdWkgZnJvbSAnQGdvY2xpcHMvdWkta2l0J1xyXG5cclxuLyoqXHJcbiAqIFByZWZpam8gcGFyYSBlc3BlY2lmaWNhciByZWZlcmVuY2lhcyBhIGNsaXBzIGVuIGluY2x1c2lvbmVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge3N0cmluZ31cclxuICovXHJcbmNvbnN0IF9jbGlwUHJlZml4ID0gJ2NsaXA6JztcclxuXHJcbi8qKlxyXG4gKiBFeHByZXNpw7NuIHBhcmEgdmVyaWZpY2FyIHNpIHVuYSBjYWRlbmEgc29sbyBjb250aWVuZSBlc3BhY2lvcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtSZWdFeHB9XHJcbiAqL1xyXG4vLyBjb25zdCBfd2hpdGVzcGFjZVJlZ2V4cCA9IC9eXFxzKiQvO1xyXG5cclxuLyoqXHJcbiAqIE1hcHMgcm9vdCBlbGVtZW50cyB0byBjbGlwcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtXZWFrTWFwPEhUTUxFbGVtZW50LCBDbGlwPn1cclxuICovXHJcbmNvbnN0IF9yb290cyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBTdG9yZXMgcHJpdmF0ZSBzdGF0ZSBmb3IgY2xpcHMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxDbGlwLCB7XHJcbiAqICAgICByb290OiBIVE1MRWxlbWVudHxudWxsLFxyXG4gKiAgICAgbGlzdGVuZXJzOiBNYXAsXHJcbiAqICAgICBsb2FkU3RhcnRlZDogZmFsc2UsXHJcbiAqICAgICBsb2FkVGltZTogMCBcclxuICogfT59XHJcbiAqL1xyXG5jb25zdCBfc3RhdGVzID0gbmV3IFdlYWtNYXAoKVxyXG5cclxuLyoqXHJcbiAqIFNoYXJlZCBzdHlsZSBlbGVtZW50IGNvbnRhaW5pbmcgdGhlIHN0eWxlcyBvZiByZWdpc3RlcmVkIGNsaXBzLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7SFRNTFN0eWxlRWxlbWVudHx1bmRlZmluZWR9XHJcbiAqL1xyXG5sZXQgX3N0eWxlRWxlbWVudFxyXG5cclxuXHJcbi8qKlxyXG4gKiBCYXNlIGNsYXNzIGZvciBjbGlwcy5cclxuICovXHJcbmNsYXNzIENsaXAge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQXZhaWxhYmxlIGluY2x1c2lvbiBwb3NpdGlvbnMuXHJcbiAgICAgKlxyXG4gICAgICogQGVudW0ge3N0cmluZ31cclxuICAgICAqL1xyXG4gICAgc3RhdGljIFBvc2l0aW9uID0gT2JqZWN0LmZyZWV6ZSh7XHJcbiAgICAgICAgc3RhcnQ6ICdzdGFydCcsXHJcbiAgICAgICAgZW5kOiAnZW5kJyxcclxuICAgICAgICBiZWZvcmU6ICdiZWZvcmUnLFxyXG4gICAgICAgIGFmdGVyOiAnYWZ0ZXInLFxyXG4gICAgICAgIHJlcGxhY2U6ICdyZXBsYWNlJ1xyXG4gICAgfSlcclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgQ2xpcCBpbnN0YW5jZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIENyZWF0aW9uIG9wdGlvbnMuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIF9zdGF0ZXMuc2V0KHRoaXMsIHtcclxuICAgICAgICAgICAgcm9vdDogbnVsbCxcclxuICAgICAgICAgICAgbGlzdGVuZXJzOiBuZXcgTWFwKCksXHJcbiAgICAgICAgICAgIGxvYWRTdGFydGVkOiBmYWxzZSxcclxuICAgICAgICAgICAgbG9hZFRpbWU6IDBcclxuICAgICAgICB9KVxyXG5cclxuICAgICAgICB0aGlzLmNyZWF0ZShvcHRpb25zKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCByb290IGVsZW1lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0VsZW1lbnR8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgcm9vdCgpIHtcclxuICAgICAgICByZXR1cm4gX3N0YXRlcy5nZXQodGhpcykucm9vdFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB0eXBlIG5hbWUuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge3N0cmluZ31cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2xpcE5hbWUoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuY29uc3RydWN0b3IubmFtZVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xvc2VzdCBhbmNlc3RvciBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHBhcmVudENsaXAoKSB7XHJcbiAgICAgICAgZm9yIChsZXQgZWxlbWVudCA9IHRoaXMucm9vdD8ucGFyZW50RWxlbWVudDsgZWxlbWVudDsgZWxlbWVudCA9IGVsZW1lbnQucGFyZW50RWxlbWVudCkge1xyXG4gICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXApIHtcclxuICAgICAgICAgICAgICAgIHJldHVybiBjbGlwXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiBudWxsXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbW1lZGlhdGUgY2hpbGQgY2xpcHMsIGV4Y2x1ZGluZyB0aGVpciBkZXNjZW5kYW50cy5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcFtdfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjaGlsZENsaXBzKCkge1xyXG4gICAgICAgIGNvbnN0IGNsaXBzID0gW11cclxuXHJcbiAgICAgICAgY29uc3QgY29sbGVjdCA9IGVsZW1lbnQgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXApIHtcclxuICAgICAgICAgICAgICAgIGNsaXBzLnB1c2goY2xpcClcclxuICAgICAgICAgICAgICAgIHJldHVyblxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGVsZW1lbnQuY2hpbGRyZW4pIHtcclxuICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHJvb3QgPSB0aGlzLnJvb3RcclxuXHJcbiAgICAgICAgaWYgKHJvb3QpIHtcclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiByb290LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gY2xpcHNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIE51bWJlciBvZiBpbW1lZGlhdGUgY2hpbGQgY2xpcHMuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge251bWJlcn1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2hpbGRDb3VudCgpIHtcclxuICAgICAgICByZXR1cm4gdGhpcy5jaGlsZENsaXBzLmxlbmd0aFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogVGltZXN0YW1wIG9mIHRoZSBsYXN0IHN1Y2Nlc3NmdWwgZGF0YSBsb2FkLCBvciB6ZXJvIGlmIG5vbmUgaGFzIGNvbXBsZXRlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7bnVtYmVyfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBsb2FkVGltZSgpIHtcclxuICAgICAgICByZXR1cm4gX3N0YXRlcy5nZXQodGhpcykubG9hZFRpbWVcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluaXRpYWxpemVzIHRoZSBjbGlwIGluc3RhbmNlLiBDYWxsZWQgYnkgdGhlIGNvbnN0cnVjdG9yLlxyXG4gICAgICogXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBDcmVhdGlvbiBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR9XHJcbiAgICAgKi9cclxuICAgIGNyZWF0ZShvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5jbHVkZXMgdGhlIGNsaXAgcmVsYXRpdmUgdG8gdGhlIHNwZWNpZmllZCB0YXJnZXQgZWxlbWVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0VsZW1lbnR9IHRhcmdldCBUYXJnZXQgZWxlbWVudC5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtDbGlwLlBvc2l0aW9ufSBbb3B0aW9ucy5wb3NpdGlvbj1DbGlwLlBvc2l0aW9uLmVuZF0gUG9zaXRpb24gcmVsYXRpdmUgdG8gdGhlIHRhcmdldCBlbGVtZW50LlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5oaWRkZW49ZmFsc2VdIEluaXRpYWwgdmlzaWJpbGl0eSBvZiB0aGUgY2xpcC5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPENsaXA+fSBSZXNvbHZlcyB0byB0aGlzIGNsaXAgYWZ0ZXIgcmVhZHkoKSBjb21wbGV0ZXMuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGluY2x1ZGUodGFyZ2V0LCBvcHRpb25zID0ge30pIHtcclxuICAgICAgICBvcHRpb25zID0geyAuLi5vcHRpb25zIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKTtcclxuICAgICAgICBjb25zdCBwcmV2aW91cyA9IHN0YXRlLmluY2x1ZGVQcm9taXNlID8/IFByb21pc2UucmVzb2x2ZSgpO1xyXG5cclxuICAgICAgICByZXR1cm4gYXdhaXQgKHN0YXRlLmluY2x1ZGVQcm9taXNlID0gcHJldmlvdXMuY2F0Y2goKCkgPT4ge30pLnRoZW4oKCkgPT4gXHJcbiAgICAgICAgICAgIF9pbmNsdWRlLmNhbGwodGhpcywgdGFyZ2V0LCBvcHRpb25zKSkpO1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVuZGVycyB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge1JlbmRlckNvbnRleHR9IGN0eCBSZW5kZXJpbmcgY29udGV4dC5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gQWRkaXRpb25hbCByZW5kZXJpbmcgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtEb2N1bWVudEZyYWdtZW50fEVsZW1lbnR8c3RyaW5nfFByb21pc2U8RG9jdW1lbnRGcmFnbWVudHxFbGVtZW50fHN0cmluZz59IFJlbmRlcmVkIGNvbnRlbnQuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlbmRlcihjdHgsIG9wdGlvbnMpIHtcclxuICAgICAgICAvLyBUT0RPOiBDcmVvIHF1ZSBsYSBpbXBsZW1lbnRhY2nDs24gcG9yIGRlZmVjdG8gZGViZXLDrWEgaW50ZW50YXIgcmVuZGVyaXphciBsYSBwbGFudGlsbGEgcG9yIGRlZmVjdG8uXHJcbiAgICAgICAgcmV0dXJuIC8qaHRtbCovYDxkaXYgZGF0YS1jbGlwPVwiJHt0aGlzLmNsaXBOYW1lfVwiPjwvZGl2PmBcclxuICAgICAgICAvLyByZXR1cm4gX3JlbmRlclRlbXBsYXRlKHRoaXMpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgZ2VuZXJhdGVkIGNvbnRlbnQgYW5kIGFkZHMgdGhlIG5lY2Vzc2FyeSBldmVudCBsaXN0ZW5lcnMuIENhbGxlZCBvbiBldmVyeSBpbmNsdXNpb24uXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLmZyZXNoPWZhbHNlXSBXaGV0aGVyIHRoZSByb290IGVsZW1lbnQgd2FzIG5ld2x5IGNyZWF0ZWQuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZHxQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICByZWFkeShvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogTG9hZHMgYWRkaXRpb25hbCBkYXRhLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHsqfFByb21pc2U8Kj59IERhdGEgcGFzc2VkIHRvIHVwZGF0ZSgpLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBsb2FkKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBVcGRhdGVzIHRoZSBjbGlwIGNvbnRlbnQgYWZ0ZXIgbG9hZGluZyBhZGRpdGlvbmFsIGRhdGEuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHsqfSBvcHRpb25zLmRhdGEgTG9hZGVkIGRhdGEuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZHxQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICBhc3luYyB1cGRhdGUob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluaXRpYXRlcyB0aGUgcmVsb2FkIG9mIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICBhc3luYyByZWxvYWQob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xlYXJzIHRoZSBjbGlwIGNvbnRlbnQgc28gaXQgY2FuIGJlIHJlbmRlcmVkIGFnYWluLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqL1xyXG4gICAgY2xlYXIob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogU2hvd3Mgb3IgaGlkZXMgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2hvd10gV2hldGhlciB0byBzaG93IHRoZSBjbGlwLiBJZiBvbWl0dGVkLCB0b2dnbGVzIGl0cyB2aXNpYmlsaXR5LlxyXG4gICAgICovXHJcbiAgICB0b2dnbGUoc2hvdywgb3B0aW9ucykge1xyXG4gICAgICAgIHVpLnRvZ2dsZSh0aGlzLnJvb3QsIHNob3csIG9wdGlvbnMpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDaGVja3Mgd2hldGhlciB0aGUgY2xpcCBpcyB2aXNpYmxlLlxyXG4gICAgICpcclxuICAgICAqIEByZXR1cm5zIHtib29sZWFufSBXaGV0aGVyIHRoZSBjbGlwIGlzIHZpc2libGUuXHJcbiAgICAgKi9cclxuICAgIGlzVmlzaWJsZSgpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbW92ZXMgdGhlIGNsaXAgZnJvbSB0aGUgRE9NLlxyXG4gICAgICovXHJcbiAgICByZW1vdmUoKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBEZXN0cm95cyB0aGUgY2xpcCBhbmQgcmVsZWFzZXMgaXRzIHJlc291cmNlcy5cclxuICAgICAqL1xyXG4gICAgZGVzdHJveSgpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlZ2lzdGVycyBhbiBldmVudCBsaXN0ZW5lci5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSBFdmVudCB0eXBlLlxyXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbihDbGlwRXZlbnQpOiB2b2lkfSBsaXN0ZW5lciBFdmVudCBsaXN0ZW5lci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIG9uKHR5cGUsIGxpc3RlbmVyKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBsaXN0ZW5lciAhPT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IGxpc3RlbmVyOiBhIGZ1bmN0aW9uIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcblxyXG4gICAgICAgIGxldCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KHR5cGUpXHJcblxyXG4gICAgICAgIGlmICghbGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgIHN0YXRlLmxpc3RlbmVycy5zZXQodHlwZSwgbGlzdGVuZXJzID0gbmV3IFNldCgpKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbGlzdGVuZXJzLmFkZChsaXN0ZW5lcilcclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbW92ZXMgYW4gZXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oQ2xpcEV2ZW50KTogdm9pZH0gbGlzdGVuZXIgRXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBvZmYodHlwZSwgbGlzdGVuZXIpIHtcclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgIT09ICdzdHJpbmcnIHx8IHR5cGUubGVuZ3RoID09PSAwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgdHlwZTogYSBub24tZW1wdHkgc3RyaW5nIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAodHlwZW9mIGxpc3RlbmVyICE9PSAnZnVuY3Rpb24nKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgbGlzdGVuZXI6IGEgZnVuY3Rpb24gaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcylcclxuICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KHR5cGUpXHJcblxyXG4gICAgICAgIGlmIChsaXN0ZW5lcnMpIHtcclxuICAgICAgICAgICAgbGlzdGVuZXJzLmRlbGV0ZShsaXN0ZW5lcilcclxuXHJcbiAgICAgICAgICAgIGlmIChsaXN0ZW5lcnMuc2l6ZSA9PT0gMCkge1xyXG4gICAgICAgICAgICAgICAgc3RhdGUubGlzdGVuZXJzLmRlbGV0ZSh0eXBlKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gdGhpc1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRmlyZXMgYW4gZXZlbnQgc3luY2hyb25vdXNseS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ3xDbGlwRXZlbnR8e3R5cGU6IHN0cmluZywgZGV0YWlsPzogKn19IGV2ZW50IEV2ZW50IHRvIGZpcmUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIERpc3BhdGNoIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW58J3Bvc3QnfSBbb3B0aW9ucy5zcHJlYWQ9ZmFsc2VdXHJcbiAgICAgKiBXaGV0aGVyIHRvIHByb3BhZ2F0ZSB0byBkZXNjZW5kYW50czogdHJ1ZSBmb3IgcHJlb3JkZXIsICdwb3N0JyBmb3IgcG9zdG9yZGVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgZmlyZShldmVudCwgeyBzcHJlYWQgPSBmYWxzZSB9ID0ge30pIHtcclxuICAgICAgICAvLyBTZSBub3JtYWxpemEgZWwgZXZlbnRvLlxyXG4gICAgICAgIGlmICghKGV2ZW50IGluc3RhbmNlb2YgQ2xpcEV2ZW50KSkge1xyXG4gICAgICAgICAgICBpZiAodHlwZW9mIGV2ZW50ID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgZXZlbnQgPSBuZXcgQ2xpcEV2ZW50KGV2ZW50KVxyXG4gICAgICAgICAgICB9IGVsc2UgaWYgKHR5cGVvZiBldmVudCA9PT0gJ29iamVjdCcgJiYgZXZlbnQgIT09IG51bGwgJiYgdHlwZW9mIGV2ZW50LnR5cGUgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudCA9IG5ldyBDbGlwRXZlbnQoZXZlbnQudHlwZSwgZXZlbnQuZGV0YWlsKVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihcclxuICAgICAgICAgICAgICAgICAgICAnSW52YWxpZCBldmVudDogZXhwZWN0ZWQgYSB0eXBlIHN0cmluZywgYSBDbGlwRXZlbnQsIG9yIGFuIG9iamVjdCB3aXRoIGEgc3RyaW5nIFwidHlwZVwiIHByb3BlcnR5LidcclxuICAgICAgICAgICAgICAgIClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgdmFsaWRhbiBsYXMgb3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgICAgaWYgKHNwcmVhZCAhPT0gZmFsc2UgJiYgc3ByZWFkICE9PSB0cnVlICYmIHNwcmVhZCAhPT0gJ3Bvc3QnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgc3ByZWFkOiBleHBlY3RlZCBmYWxzZSwgdHJ1ZSwgb3IgXCJwb3N0XCIuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGV2ZW50U3RhdGUgPSBfZXZlbnRTdGF0ZXMuZ2V0KGV2ZW50KVxyXG5cclxuICAgICAgICAvLyBTZSBpbXBpZGUgZW1pdGlyIGxhIG1pc21hIGluc3RhbmNpYSBkZWwgZXZlbnRvIG1pZW50cmFzIHNlIGVzdMOhIHByb2Nlc2FuZG8uXHJcbiAgICAgICAgaWYgKGV2ZW50U3RhdGUudGFyZ2V0ICE9PSBudWxsKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RoZSBldmVudCBpcyBhbHJlYWR5IGJlaW5nIGRpc3BhdGNoZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGRpc3BhdGNoID0gY2xpcCA9PiB7XHJcbiAgICAgICAgICAgIC8vIFNlIHByb3BhZ2EgZW4gcG9zdG9yZGVuLlxyXG4gICAgICAgICAgICBpZiAoc3ByZWFkID09PSAncG9zdCcpIHtcclxuICAgICAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgY2xpcC5jaGlsZENsaXBzKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZGlzcGF0Y2goY2hpbGQpXHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIC8vIFNlIGVqZWN1dGFuIGxvcyBsaXN0ZW5lcnMgZGUgZXN0ZSBjbGlwLlxyXG4gICAgICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KGNsaXApXHJcbiAgICAgICAgICAgIGNvbnN0IGxpc3RlbmVycyA9IHN0YXRlLmxpc3RlbmVycy5nZXQoZXZlbnQudHlwZSlcclxuXHJcbiAgICAgICAgICAgIGlmIChsaXN0ZW5lcnMpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IHByZXZpb3VzVGFyZ2V0ID0gZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0XHJcbiAgICAgICAgICAgICAgICBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXQgPSBjbGlwXHJcblxyXG4gICAgICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGxpc3RlbmVyIG9mIFsuLi5saXN0ZW5lcnNdKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBsaXN0ZW5lci5jYWxsKGNsaXAsIGV2ZW50KVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9IGNhdGNoIChlcnIpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYEVycm9yIGNhbGxpbmcgZXZlbnQgbGlzdGVuZXIgXCIke2V2ZW50LnR5cGV9XCIgaW4gY2xpcCBcIiR7Y2xpcC5jbGlwTmFtZX1cIjpgLFxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGVyclxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgKVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfSBmaW5hbGx5IHtcclxuICAgICAgICAgICAgICAgICAgICBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXQgPSBwcmV2aW91c1RhcmdldFxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBTZSBwcm9wYWdhIGVuIHByZW9yZGVuLlxyXG4gICAgICAgICAgICBpZiAoc3ByZWFkID09PSB0cnVlKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGNsaXAuY2hpbGRDbGlwcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGRpc3BhdGNoKGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBldmVudFN0YXRlLnRhcmdldCA9IHRoaXNcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgZGlzcGF0Y2godGhpcylcclxuICAgICAgICB9IGZpbmFsbHkge1xyXG4gICAgICAgICAgICBldmVudFN0YXRlLnRhcmdldCA9IG51bGxcclxuICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gbnVsbFxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUGVyZm9ybXMgdGhlIGNsaXAgaW5jbHVzaW9uLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdGhpcyB7Q2xpcH1cclxuICogQHNlZSBDbGlwI2luY2x1ZGVcclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbmNsdWRlKHRhcmdldCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAvLyBTZSB2YWxpZGEgZWwgZGVzdGluby5cclxuICAgIGlmICghdGFyZ2V0IHx8ICh0YXJnZXQubm9kZVR5cGUgIT09IE5vZGUuRUxFTUVOVF9OT0RFICYmIHRhcmdldC5ub2RlVHlwZSAhPT0gTm9kZS5DT01NRU5UX05PREUpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCB0YXJnZXQ6IG11c3QgYmUgYW4gRWxlbWVudCBvciBDb21tZW50LicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgdmFsaWRhIGxhIHBvc2ljacOzbiBlc3BlY2lmaWNhZGEgeSBzZSByZXRpcmEgbGEgb3BjacOzbiBwYXJhIGV2aXRhciBhcnJhc3RyYXJsYS5cclxuICAgIGNvbnN0IHBvc2l0aW9uID0gb3B0aW9ucy5wb3NpdGlvbiA/PyBDbGlwLlBvc2l0aW9uLmVuZFxyXG4gICAgaWYgKCFPYmplY3QudmFsdWVzKENsaXAuUG9zaXRpb24pLmluY2x1ZGVzKHBvc2l0aW9uKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBSYW5nZUVycm9yKGBJbnZhbGlkIHBvc2l0aW9uOiAke1N0cmluZyhwb3NpdGlvbil9LmApXHJcbiAgICB9XHJcbiAgICBkZWxldGUgb3B0aW9ucy5wb3NpdGlvblxyXG5cclxuICAgIC8vIExvcyBjb21lbnRhcmlvcyBubyBwdWVkZW4gY29udGVuZXIgbm9kb3MuXHJcbiAgICBpZiAodGFyZ2V0Lm5vZGVUeXBlID09PSBOb2RlLkNPTU1FTlRfTk9ERSAmJiAocG9zaXRpb24gPT09IENsaXAuUG9zaXRpb24uc3RhcnQgfHwgcG9zaXRpb24gPT09IENsaXAuUG9zaXRpb24uZW5kKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcG9zaXRpb246IHN0YXJ0IGFuZCBlbmQgcmVxdWlyZSBhbiBFbGVtZW50IHRhcmdldC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGNvbXBydWViYSBsYXMgcG9zaWNpb25lcyBxdWUgcmVxdWllcmVuIHF1ZSBlbCBlbGVtZW50byBkZXN0aW5vIGVzdMOpIGNvbnRlbmlkbyBlbiBvdHJvIGVsZW1lbnRvLlxyXG4gICAgaWYgKFtDbGlwLlBvc2l0aW9uLmJlZm9yZSwgQ2xpcC5Qb3NpdGlvbi5hZnRlciwgQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlXS5pbmNsdWRlcyhwb3NpdGlvbikgJiYgIXRhcmdldC5wYXJlbnROb2RlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCB0YXJnZXQ6IG11c3QgaGF2ZSBhIHBhcmVudCBub2RlIGZvciBwb3NpdGlvbiBcIiR7cG9zaXRpb259XCIuYClcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSByZWN1cGVyYSBlbCBlc3RhZG8gZGVsIGNsaXAuXHJcbiAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcblxyXG4gICAgLy8gU2UgZ2VuZXJhIGxhIHJhw616IHNpIHRvZGF2w61hIG5vIGV4aXN0ZS4gICAgXHJcbiAgICBsZXQgcm9vdCA9IHN0YXRlLnJvb3QsIGZyZXNoID0gZmFsc2VcclxuICAgIGlmICghcm9vdCkge1xyXG4gICAgICAgIGNvbnN0IGN0eCA9IG5ldyBSZW5kZXJDb250ZXh0KHRoaXMpXHJcbiAgICAgICAgXHJcbiAgICAgICAgbGV0IHJlc3VsdFxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIHJlc3VsdCA9IGF3YWl0IHRoaXMucmVuZGVyKGN0eCwgb3B0aW9ucylcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gcmVuZGVyIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChyZXN1bHQgPT0gbnVsbCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBNaXNzaW5nIHJlbmRlciBvdXRwdXQgZm9yIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChyZXN1bHQubm9kZVR5cGUgPT09IE5vZGUuRUxFTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgIHJvb3QgPSByZXN1bHQ7XHJcbiAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgaWYgKHR5cGVvZiByZXN1bHQgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICBjdHgucHJpbnQocmVzdWx0KVxyXG4gICAgICAgICAgICAgICAgcmVzdWx0ID0gYXdhaXQgY3R4LnJlc29sdmUoKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAocmVzdWx0Lm5vZGVUeXBlID09PSBOb2RlLkRPQ1VNRU5UX0ZSQUdNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgIGZvciAoY29uc3Qgbm9kZSBvZiByZXN1bHQuY2hpbGROb2Rlcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGlmIChub2RlLm5vZGVUeXBlID09PSBOb2RlLkVMRU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAocm9vdCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignTXVsdGlwbGUgcm9vdCBlbGVtZW50cyBhcmUgbm90IGFsbG93ZWQuJylcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgICAgICByb290ID0gbm9kZVxyXG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAobm9kZS5ub2RlVHlwZSA9PT0gTm9kZS5URVhUX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKG5vZGUuZGF0YS50cmltKCkubGVuZ3RoID4gMCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGV4dCBvdXRzaWRlIHRoZSByb290IGVsZW1lbnQgaXMgbm90IGFsbG93ZWQuJylcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAobm9kZS5ub2RlVHlwZSAhPT0gTm9kZS5DT01NRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5zdXBwb3J0ZWQgbm9kZSB0eXBlICgke25vZGUubm9kZVR5cGV9KSBvdXRzaWRlIHRoZSByb290IGVsZW1lbnQuYClcclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghcm9vdCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdNaXNzaW5nIGNsaXAgcm9vdDogcmVuZGVyKCkgbXVzdCByZXR1cm4gYW4gRWxlbWVudCwgJyArIFxyXG4gICAgICAgICAgICAgICAgJ29yIGEgRG9jdW1lbnRGcmFnbWVudC9IVE1MIHN0cmluZyBjb250YWluaW5nIGEgc2luZ2xlIHJvb3QgZWxlbWVudC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgY29tcHJ1ZWJhIHF1ZSBlbCBtaXNtbyBlbGVtZW50byBubyBlc3TDqSBhc29jaWFkbyBhIG90cm8gY2xpcC5cclxuICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChyb290KVxyXG4gICAgICAgIGlmIChjbGlwICYmIGNsaXAgIT09IHRoaXMpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignQ2xpcCByb290IGFscmVhZHkgYmVsb25ncyB0byBhbm90aGVyIGNsaXAuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGlkZW50aWZpY2EgZWwgZWxlbWVudG8gcmHDrXogZGVsIGNsaXAuXHJcbiAgICAgICAgcm9vdC5zZXRBdHRyaWJ1dGUoJ2RhdGEtY2xpcCcsIHRoaXMuY2xpcE5hbWUpXHJcblxyXG4gICAgICAgIC8vIFNlIGluZGljYSBxdWUgbGEgcmHDrXogZXMgZGUgcmVjaWVudGUgY3JlYWNpw7NuLlxyXG4gICAgICAgIGZyZXNoID0gdHJ1ZVxyXG4gICAgfVxyXG5cclxuICAgIC8vIEVsIGRlc3Rpbm8gcHVlZGUgaGFiZXIgY2FtYmlhZG8gZHVyYW50ZSBlbCByZW5kZXJpemFkby5cclxuICAgIGlmIChbQ2xpcC5Qb3NpdGlvbi5iZWZvcmUsIENsaXAuUG9zaXRpb24uYWZ0ZXIsIENsaXAuUG9zaXRpb24ucmVwbGFjZV0uaW5jbHVkZXMocG9zaXRpb24pICYmICF0YXJnZXQucGFyZW50Tm9kZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RoZSB0YXJnZXQgZWxlbWVudCBtdXN0IGhhdmUgYSBwYXJlbnQgZm9yIHRoaXMgaW5jbHVzaW9uIHBvc2l0aW9uLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVjaGF6YW4gZGVzdGlub3MgZGVudHJvIGRlIGxhIHByb3BpYSByYcOtei5cclxuICAgIGlmIChyb290LmNvbnRhaW5zKHRhcmdldCkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgdGFyZ2V0IGVsZW1lbnQgY2Fubm90IGJlIGNvbnRhaW5lZCB3aXRoaW4gdGhlIGNsaXAgcm9vdC4nKVxyXG4gICAgfVxyXG5cclxuICAgIGlmIChmcmVzaCkge1xyXG4gICAgICAgIC8vIFNlIHZpbmN1bGEgZWwgZWxlbWVudG8gcmHDrXogY29uIGxhIGluc3RhbmNpYSBkZWwgY2xpcC4gXHJcbiAgICAgICAgX3Jvb3RzLnNldChyb290LCB0aGlzKVxyXG5cclxuICAgICAgICAvLyBTZSBndWFyZGEgZWwgZWxlbWVudG8gcmHDrXogZW4gZWwgZXN0YWRvIGludGVybm8gZGUgbGEgaW5zdGFuY2lhLlxyXG4gICAgICAgIHN0YXRlLnJvb3QgPSByb290XHJcblxyXG4gICAgICAgIC8vIFJlZmVyZW5jaWEgcGFyYSBkZXB1cmFjacOzbi5cclxuICAgICAgICAvLyBUT0RPOiBEYXJsZSB1biBwZW5zYWRhIGEgbGEgbm9tZW5jbGF0dXJhIGRlIGxhIHByb3BpZWRhZC5cclxuICAgICAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkocm9vdCwgJ19fY2xpcCcsIHtcclxuICAgICAgICAgICAgdmFsdWU6IHRoaXMsXHJcbiAgICAgICAgICAgIGNvbmZpZ3VyYWJsZTogdHJ1ZVxyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgYcOxYWRlIGVsIGF0cmlidXRvIGhpZGRlbiBjdWFuZG8gc2UgaGF5YSBlc3BlY2lmaWNhZG8uXHJcbiAgICBpZiAob3B0aW9ucy5oaWRkZW4pIHtcclxuICAgICAgICByb290LmhpZGRlbiA9IHRydWVcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBndWFyZGEgc2kgbGEgcmHDrXogZXN0YWJhIGNvbmVjdGFkYSBhbnRlcyBkZSBpbmNsdWlybGEgZW4gZWwgZGVzdGluby5cclxuICAgIGNvbnN0IHdhc0Nvbm5lY3RlZCA9IHJvb3QuaXNDb25uZWN0ZWRcclxuXHJcbiAgICAvLyBSZWNlcHRvcmVzIGRlIGV2ZW50b3MuXHJcbiAgICBjb25zdCBldmVudFRhcmdldHMgPSB7XHJcbiAgICAgICAgZGV0YWNoOiBbXSwgYXR0YWNoOiBbXSAgICAgICAgXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgaW5zZXJ0YSBsYSByYcOtei5cclxuICAgIHN3aXRjaCAocG9zaXRpb24pIHtcclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uYWZ0ZXI6XHJcbiAgICAgICAgICAgIHRhcmdldC5hZnRlcihyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uYmVmb3JlOlxyXG4gICAgICAgICAgICB0YXJnZXQuYmVmb3JlKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlOlxyXG4gICAgICAgICAgICBjb25zdCBjb25uZWN0ZWQgPSB0YXJnZXQuaXNDb25uZWN0ZWRcclxuXHJcbiAgICAgICAgICAgIGlmICh0YXJnZXQuY29udGFpbnMocm9vdCkpIHtcclxuICAgICAgICAgICAgICAgIHRhcmdldC5iZWZvcmUocm9vdClcclxuICAgICAgICAgICAgICAgIHRhcmdldC5yZW1vdmUoKVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LnJlcGxhY2VXaXRoKHJvb3QpXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChjb25uZWN0ZWQpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIFsuLi5lbGVtZW50LmNoaWxkcmVuXSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICBcclxuICAgICAgICAgICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG4gICAgICAgICAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGV2ZW50VGFyZ2V0cy5kZXRhY2gucHVzaChjbGlwKVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KHRhcmdldCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLnN0YXJ0OlxyXG4gICAgICAgICAgICB0YXJnZXQucHJlcGVuZChyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uZW5kOlxyXG4gICAgICAgICAgICB0YXJnZXQuYXBwZW5kKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZGV0ZXJtaW5hIHNpIGVtaXRpciBlbCBldmVudG8gXCJhdHRhY2hcIiBvIFwiZGV0YWNoXCIgc29icmUgZWwgY2xpcCBpbmNsdcOtZG8geSBsb3MgY2xpcHMgY29udGVuaWRvcy5cclxuICAgIGNvbnN0IGlzQ29ubmVjdGVkID0gcm9vdC5pc0Nvbm5lY3RlZFxyXG4gICAgaWYgKGlzQ29ubmVjdGVkICE9PSB3YXNDb25uZWN0ZWQpIHtcclxuICAgICAgICBjb25zdCBjb2xsZWN0ID0gZWxlbWVudCA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCAmJiBpc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmF0dGFjaC5wdXNoKGNsaXApO1xyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGVsZW1lbnQuY2hpbGRyZW4pIHtcclxuICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwICYmICFpc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmRldGFjaC5wdXNoKGNsaXApO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb2xsZWN0KHJvb3QpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZW1pdGVuIGxvcyBldmVudG9zIGNvcnJlc3BvbmRpZW50ZXMuXHJcbiAgICBmb3IgKGNvbnN0IGV2ZW50IG9mIE9iamVjdC5rZXlzKGV2ZW50VGFyZ2V0cykpIHtcclxuICAgICAgICBmb3IgKGNvbnN0IGNsaXAgb2YgZXZlbnRUYXJnZXRzW2V2ZW50XSkge1xyXG4gICAgICAgICAgICAvLyBUT0RPOiBFdmFsdWFyIHF1ZSBwYXNhIHNpIGxhIHByb3BhZ2FjacOzbiBkZWwgZXZlbnRvIGZhbGxhLlxyXG4gICAgICAgICAgICBjbGlwLmZpcmUoZXZlbnQpO1xyXG4gICAgICAgIH0gICAgXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgbGxhbWEgYWwgcmVhZHkgZW4gY2FkYSBpbmNsdXNpw7NuLlxyXG4gICAgdHJ5IHtcclxuICAgICAgICBhd2FpdCB0aGlzLnJlYWR5KHsgLi4ub3B0aW9ucywgZnJlc2gsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgIH0gY2F0Y2ggKGVycikge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byByZWFkeSBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2U6IGVyciB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGluaWNpYSBsYSBjYXJnYSBkZSBkYXRvcyBhZGljaW9uYWxlcy5cclxuICAgIGlmICghc3RhdGUubG9hZFN0YXJ0ZWQpIHtcclxuICAgICAgICBzdGF0ZS5sb2FkU3RhcnRlZCA9IHRydWU7XHJcblxyXG4gICAgICAgIHZvaWQgKGFzeW5jICgpID0+IHtcclxuICAgICAgICAgICAgbGV0IGRhdGFcclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGRhdGEgPSBhd2FpdCB0aGlzLmxvYWQoeyAuLi5vcHRpb25zLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICAgICAgICAgICAgICBzdGF0ZS5sb2FkVGltZSA9IERhdGUubm93KCkgICAgICAgICAgICBcclxuICAgICAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBsb2FkIGRhdGEgZm9yIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgYXdhaXQgdGhpcy51cGRhdGUoeyAuLi5vcHRpb25zLCBkYXRhLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICAgICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gdXBkYXRlIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSkoKS5jYXRjaChlcnIgPT4ge1xyXG4gICAgICAgICAgICBjb25zb2xlLmVycm9yKGVycik7XHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuICAgIFxyXG4gICAgLy8gU2UgZGV2dWVsdmUgbGEgcHJvcGlhIGluc3RhbmNpYS5cclxuICAgIHJldHVybiB0aGlzXHJcbn1cclxuXHJcblxyXG4vKiBDTElQIEVWRU5UXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogSW50ZXJuYWwgZXZlbnQgc3RhdGVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8Q2xpcEV2ZW50LCB7XHJcbiAqICAgICB0YXJnZXQ6IENsaXB8bnVsbCxcclxuICogICAgIGN1cnJlbnRUYXJnZXQ6IENsaXB8bnVsbFxyXG4gKiB9Pn1cclxuICovXHJcbmNvbnN0IF9ldmVudFN0YXRlcyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBFdmVudCBkaXNwYXRjaGVkIGJ5IGEgY2xpcC5cclxuICovXHJcbmNsYXNzIENsaXBFdmVudCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgY2xpcCBldmVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSBFdmVudCB0eXBlLlxyXG4gICAgICogQHBhcmFtIHsqfSBbZGV0YWlsXSBFdmVudCBkYXRhLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3Rvcih0eXBlLCBkZXRhaWwpIHtcclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgIT09ICdzdHJpbmcnIHx8IHR5cGUubGVuZ3RoID09PSAwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgdHlwZTogYSBub24tZW1wdHkgc3RyaW5nIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBfZXZlbnRTdGF0ZXMuc2V0KHRoaXMsIHtcclxuICAgICAgICAgICAgdGFyZ2V0OiBudWxsLFxyXG4gICAgICAgICAgICBjdXJyZW50VGFyZ2V0OiBudWxsXHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnRpZXModGhpcywge1xyXG4gICAgICAgICAgICB0eXBlOiB7XHJcbiAgICAgICAgICAgICAgICB2YWx1ZTogdHlwZSxcclxuICAgICAgICAgICAgICAgIGVudW1lcmFibGU6IHRydWVcclxuICAgICAgICAgICAgfSxcclxuICAgICAgICAgICAgZGV0YWlsOiB7XHJcbiAgICAgICAgICAgICAgICB2YWx1ZTogZGV0YWlsLFxyXG4gICAgICAgICAgICAgICAgZW51bWVyYWJsZTogdHJ1ZVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSlcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgdGhhdCBpbml0aWF0ZWQgdGhlIGN1cnJlbnQgZGlzcGF0Y2guXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgdGFyZ2V0KCkge1xyXG4gICAgICAgIHJldHVybiBfZXZlbnRTdGF0ZXMuZ2V0KHRoaXMpLnRhcmdldFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB3aG9zZSBsaXN0ZW5lcnMgYXJlIGN1cnJlbnRseSBiZWluZyBjYWxsZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB8bnVsbH1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY3VycmVudFRhcmdldCgpIHtcclxuICAgICAgICByZXR1cm4gX2V2ZW50U3RhdGVzLmdldCh0aGlzKS5jdXJyZW50VGFyZ2V0XHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBDbGlwIEVycm9yLlxyXG4gKi9cclxuY2xhc3MgQ2xpcEVycm9yIGV4dGVuZHMgRXJyb3Ige1xyXG5cclxuICAgIC8vIEPDs2RpZ29zIGRlIGVycm9yOlxyXG4gICAgc3RhdGljIGFscmVhZHlEZWZpbmVkICAgPSAnYWxyZWFkeV9kZWZpbmVkJ1xyXG4gICAgc3RhdGljIHJvb3RSZXF1aXJlZCAgICAgPSAncm9vdF9yZXF1aXJlZCdcclxuICAgIHN0YXRpYyBsb2FkRmFpbGVkICAgICAgID0gJ2xvYWRfZmFpbGVkJ1xyXG4gICAgc3RhdGljIG5vdERlZmluZWQgICAgICAgPSAnbm90X2RlZmluZWQnXHJcbiAgICBzdGF0aWMgbm90Rm91bmQgICAgICAgICA9ICdub3RfZm91bmQnXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb25zdHJ1Y3Rvci5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBtZXNzYWdlIERlc2NyaXBjacOzbiBkZWwgZXJyb3IuXHJcbiAgICAgKiBAcGFyYW0ge3sgY29kZT86IHN0cmluZywgY2F1c2U/OiBFcnJvciB8IEVycm9yW10gfX0gW29wdGlvbnNdIE9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihtZXNzYWdlLCB7IGNvZGUgPSBudWxsLCBjYXVzZSB9ID0ge30pIHtcclxuICAgICAgICBzdXBlcihTdHJpbmcobWVzc2FnZSksIGNhdXNlICE9PSB1bmRlZmluZWQgPyB7IGNhdXNlIH0gOiB1bmRlZmluZWQpXHJcblxyXG4gICAgICAgIHRoaXMubmFtZSA9ICdDbGlwRXJyb3InXHJcbiAgICAgICAgdGhpcy5jb2RlID0gY29kZVxyXG5cclxuICAgICAgICBpZiAoRXJyb3IuY2FwdHVyZVN0YWNrVHJhY2UpIHtcclxuICAgICAgICAgICAgRXJyb3IuY2FwdHVyZVN0YWNrVHJhY2UodGhpcywgQ2xpcEVycm9yKVxyXG4gICAgICAgIH1cclxuICAgIH1cclxufVxyXG5cclxuXHJcbi8qIFJFTkRFUiBDT05URVhUXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogQnVpbGRzIEhUTUwgb3V0cHV0IGFuZCByZXNvbHZlcyBuZXN0ZWQgY2xpcCBhbmQgdGVtcGxhdGUgaW5jbHVzaW9ucy5cclxuICpcclxuICogRWFjaCBjb250ZXh0IGJlbG9uZ3MgdG8gYSBjbGlwIGFuZCByZXByZXNlbnRzIGEgc2luZ2xlIHJlbmRlcmluZyBvcGVyYXRpb24uIEluY2x1c2lvbiBtYXJrZXJzIG11c3QgYXBwZWFyIGV4YWN0bHkgXHJcbiAqIG9uY2UgaW4gdGhlIGdlbmVyYXRlZCBIVE1MLlxyXG4gKi9cclxuY2xhc3MgUmVuZGVyQ29udGV4dCB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBIVE1MIG91dHB1dCBjaHVua3MuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge3N0cmluZ1tdfVxyXG4gICAgICovXHJcbiAgICAjb3V0ID0gW11cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgYXNzb2NpYXRlZCB3aXRoIHRoaXMgcmVuZGVyaW5nIG9wZXJhdGlvbi5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcH1cclxuICAgICAqL1xyXG4gICAgI2NsaXAgPSBudWxsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBQZW5kaW5nIGluY2x1c2lvbnMsIGluIHJlZ2lzdHJhdGlvbiBvcmRlci5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7QXJyYXk8e25hbWU6IHN0cmluZywgb3B0aW9uczogT2JqZWN0fT59XHJcbiAgICAgKi9cclxuICAgICNpbmNsdWRlcyA9IFtdXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBXaGV0aGVyIHJlc29sdXRpb24gaGFzIHN0YXJ0ZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKi9cclxuICAgICNyZXNvbHZlU3RhcnRlZCA9IGZhbHNlXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhdGVzIGEgcmVuZGVyaW5nIGNvbnRleHQgYXNzb2NpYXRlZCB3aXRoIGEgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0NsaXB9IGNsaXAgQXNzb2NpYXRlZCBjbGlwLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihjbGlwKSB7XHJcbiAgICAgICAgdGhpcy4jY2xpcCA9IGNsaXBcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlZ2lzdGVycyBhbiBpbmNsdXNpb24gYW5kIHJldHVybnMgaXRzIEhUTUwgY29tbWVudCBtYXJrZXIuXHJcbiAgICAgKlxyXG4gICAgICogTmFtZXMgYmVnaW5uaW5nIHdpdGggdGhlIGNsaXAgcHJlZml4IGlkZW50aWZ5IGNsaXBzLiBPdGhlciBuYW1lcyBpZGVudGlmeSB0ZW1wbGF0ZXMuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIHJldHVybmVkIG1hcmtlciBtdXN0IGJlIGluY29ycG9yYXRlZCBpbnRvIHRoZSBIVE1MIG91dHB1dC4gSW5jbHVzaW9uIG9wdGlvbnMgYXJlIHNoYWxsb3ctY29waWVkIHdoZW4gcmVnaXN0ZXJlZC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBDbGlwIG9yIHRlbXBsYXRlIG5hbWUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIEluY2x1c2lvbiBvcHRpb25zLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gSFRNTCBjb21tZW50IG1hcmtlci5cclxuICAgICAqL1xyXG4gICAgaW5jbHVkZShuYW1lLCBvcHRpb25zKSB7XHJcbiAgICAgICAgdGhpcy4jYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKVxyXG5cclxuICAgICAgICBjb25zdCBpbmRleCA9IHRoaXMuI2luY2x1ZGVzLmxlbmd0aFxyXG4gICAgICAgIHRoaXMuI2luY2x1ZGVzLnB1c2goeyBuYW1lLCBvcHRpb25zIH0pXHJcblxyXG4gICAgICAgIHJldHVybiBgPCEtLVtjbGlwLXNsb3Q6JHtpbmRleH1dLS0+YFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQXBwZW5kcyBhIHZhbHVlIHRvIHRoZSBIVE1MIG91dHB1dC5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgdmFsdWUgaXMgY29udmVydGVkIHRvIGEgc3RyaW5nIGJlZm9yZSBvcHRpb25hbGx5IGJlaW5nIGVzY2FwZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHsqfSB2YWx1ZSBWYWx1ZSB0byBhcHBlbmQuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtlc2M9ZmFsc2VdIFdoZXRoZXIgdG8gZXNjYXBlIEhUTUwgc3BlY2lhbCBjaGFyYWN0ZXJzLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR9XHJcbiAgICAgKi9cclxuICAgIHByaW50KHZhbHVlLCBlc2MgPSBmYWxzZSkge1xyXG4gICAgICAgIHRoaXMuI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKClcclxuXHJcbiAgICAgICAgdmFsdWUgPSBTdHJpbmcodmFsdWUpXHJcbiAgICAgICAgdGhpcy4jb3V0LnB1c2goZXNjID8gdGhpcy5lc2NhcGUodmFsdWUpIDogdmFsdWUpXHJcbiAgICB9XHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogUGFyc2VzIHRoZSBhY2N1bXVsYXRlZCBIVE1MIGFuZCByZXNvbHZlcyBhbGwgcmVnaXN0ZXJlZCBpbmNsdXNpb25zLlxyXG4gICAgICpcclxuICAgICAqIEluY2x1c2lvbiBtYXJrZXJzIGFyZSBsb2NhdGVkIGJlZm9yZSByZXNvbHZpbmcgYW55IGluY2x1c2lvbi5cclxuICAgICAqIEluY2x1c2lvbnMgYXJlIHRoZW4gcmVzb2x2ZWQgc2VxdWVudGlhbGx5IGluIHJlZ2lzdHJhdGlvbiBvcmRlci5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgcmVzdWx0aW5nIG5vZGVzIGJlbG9uZyB0byBhIGRldGFjaGVkIERvY3VtZW50RnJhZ21lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8RG9jdW1lbnRGcmFnbWVudD59IFJlbmRlcmVkIEhUTUwgZnJhZ21lbnQuXHJcbiAgICAgKiBAdGhyb3dzIHtFcnJvcn0gSWYgYW4gaW5jbHVzaW9uIG1hcmtlciBpcyBpbnZhbGlkLCBkdXBsaWNhdGVkIG9yIG1pc3NpbmcuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlc29sdmUoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuI3Jlc29sdmVTdGFydGVkKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1JlbmRlciBjb250ZXh0IHJlc29sdXRpb24gaGFzIGFscmVhZHkgc3RhcnRlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdGhpcy4jcmVzb2x2ZVN0YXJ0ZWQgPSB0cnVlXHJcblxyXG4gICAgICAgIGNvbnN0IHRlbXBsYXRlID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgndGVtcGxhdGUnKVxyXG4gICAgICAgIHRlbXBsYXRlLmlubmVySFRNTCA9IHRoaXMuI291dC5qb2luKCcnKVxyXG5cclxuICAgICAgICBjb25zdCBzbG90cyA9IG5ldyBNYXAoKVxyXG5cclxuICAgICAgICBjb25zdCB3YWxrZXIgPSBkb2N1bWVudC5jcmVhdGVUcmVlV2Fsa2VyKHRlbXBsYXRlLmNvbnRlbnQsIE5vZGVGaWx0ZXIuU0hPV19DT01NRU5UKVxyXG5cclxuICAgICAgICB3aGlsZSAod2Fsa2VyLm5leHROb2RlKCkpIHtcclxuICAgICAgICAgICAgY29uc3Qgbm9kZSA9IHdhbGtlci5jdXJyZW50Tm9kZVxyXG4gICAgICAgICAgICBjb25zdCBtYXRjaCA9IC9eXFxbY2xpcC1zbG90OigwfFsxLTldXFxkKilcXF0kLy5leGVjKG5vZGUuZGF0YSlcclxuXHJcbiAgICAgICAgICAgIGlmICghbWF0Y2gpIHtcclxuICAgICAgICAgICAgICAgIGNvbnRpbnVlXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGNvbnN0IGluZGV4ID0gTnVtYmVyKG1hdGNoWzFdKVxyXG5cclxuICAgICAgICAgICAgaWYgKGluZGV4ID49IHRoaXMuI2luY2x1ZGVzLmxlbmd0aCB8fCBzbG90cy5oYXMoaW5kZXgpKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGluY2x1ZGUgc2xvdDogJHtub2RlLmRhdGF9YClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgc2xvdHMuc2V0KGluZGV4LCBub2RlKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHNsb3RzLnNpemUgIT09IHRoaXMuI2luY2x1ZGVzLmxlbmd0aCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbmNsdWRlcyBtaXNtYXRjaDogJHtzbG90cy5zaXplfSB2cyAke3RoaXMuI2luY2x1ZGVzLmxlbmd0aH1gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLiNpbmNsdWRlcy5sZW5ndGg7IGkrKykge1xyXG4gICAgICAgICAgICBjb25zdCB7IG5hbWUsIG9wdGlvbnMgfSA9IHRoaXMuI2luY2x1ZGVzW2ldXHJcblxyXG4gICAgICAgICAgICBpZiAobmFtZS5zdGFydHNXaXRoKF9jbGlwUHJlZml4KSkge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgY2xpcCA9IGF3YWl0IGNsaXBzLmNyZWF0ZShuYW1lLnN1YnN0cmluZyhfY2xpcFByZWZpeC5sZW5ndGgpLCBvcHRpb25zKVxyXG5cclxuICAgICAgICAgICAgICAgIGF3YWl0IGNsaXAuaW5jbHVkZShzbG90cy5nZXQoaSksIHsgLi4ub3B0aW9ucywgcG9zaXRpb246IENsaXAuUG9zaXRpb24ucmVwbGFjZSB9KVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgZnJhZ21lbnQgPSBhd2FpdCBjbGlwcy5yZW5kZXIodGhpcy4jY2xpcCwgbmFtZSwgb3B0aW9ucylcclxuXHJcbiAgICAgICAgICAgICAgICBzbG90cy5nZXQoaSkucmVwbGFjZVdpdGgoZnJhZ21lbnQpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0ZW1wbGF0ZS5jb250ZW50XHJcbiAgICB9XHJcblxyXG4gICAgI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNyZXNvbHZlU3RhcnRlZCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdDYW5ub3QgbW9kaWZ5IGEgcmVuZGVyIGNvbnRleHQgYWZ0ZXIgcmVzb2x1dGlvbiBoYXMgc3RhcnRlZC4nKVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbmNhdGVuYXRlcyB0aGUgcmVzdWx0cyBvZiBhIHN5bmNocm9ub3VzIGNhbGxiYWNrIG92ZXIgYW4gaXRlcmFibGUuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIGNhbGxiYWNrIHJlY2VpdmVzIGVhY2ggaXRlbSBhbmQgaXRzIHplcm8tYmFzZWQgaXRlcmF0aW9uIGluZGV4LFxyXG4gICAgICogd2l0aCB0aGUgYXNzb2NpYXRlZCBjbGlwIGFzIGl0cyB0aGlzIHZhbHVlLlxyXG4gICAgICogTnVsbCBhbmQgdW5kZWZpbmVkIHJlc3VsdHMgYXJlIG9taXR0ZWQuIFJlc3VsdHMgYXJlIG5vdCBIVE1MLWVzY2FwZWQuXHJcbiAgICAgKiBOdWxsIG9yIHVuZGVmaW5lZCBpdGVtcyBhcmUgdHJlYXRlZCBhcyBhbiBlbXB0eSBpdGVyYWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge0l0ZXJhYmxlPCo+fG51bGx8dW5kZWZpbmVkfSBpdGVtcyBJdGVtcyB0byBpdGVyYXRlIG92ZXIuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKCosIG51bWJlcik6ICp9IGNhbGxiYWNrIFN5bmNocm9ub3VzIHJlbmRlcmluZyBjYWxsYmFjay5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENvbmNhdGVuYXRlZCBjYWxsYmFjayByZXN1bHRzLlxyXG4gICAgICovXHJcbiAgICBlYWNoKGl0ZW1zLCBjYWxsYmFjaykge1xyXG4gICAgICAgIGNvbnN0IG91dCA9IFtdXHJcbiAgICAgICAgXHJcbiAgICAgICAgbGV0IGluZGV4ID0gMFxyXG4gICAgICAgIGZvciAoY29uc3QgaXRlbSBvZiBpdGVtcyA/PyBbXSkge1xyXG4gICAgICAgICAgICBjb25zdCB2YWx1ZSA9IGNhbGxiYWNrLmNhbGwodGhpcy4jY2xpcCwgaXRlbSwgaW5kZXgrKylcclxuXHJcbiAgICAgICAgICAgIGlmICh2YWx1ZSAhPSBudWxsKSB7XHJcbiAgICAgICAgICAgICAgICBvdXQucHVzaCh2YWx1ZSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIG91dC5qb2luKCcnKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29udmVydHMgYSB2YWx1ZSB0byBhIHN0cmluZyBhbmQgZXNjYXBlcyBIVE1MIHNwZWNpYWwgY2hhcmFjdGVycy5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0geyp9IHZhbHVlIFZhbHVlIHRvIGVzY2FwZS5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IEVzY2FwZWQgc3RyaW5nLlxyXG4gICAgICovXHJcbiAgICBlc2NhcGUodmFsdWUpIHtcclxuICAgICAgICByZXR1cm4gZXNjYXBlLmh0bWwodmFsdWUpXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyogQ0xJUFMgT0JKRUNUXHJcbiAqID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG5cclxuLyoqXHJcbiAqIEZvcm1hdG8gZGVsIG5vbWJyZSBkZSBsb3MgY2xpcHMgKHBhdGgtbGlrZSksIHVubyBvIHZhcmlvcyBzZWdtZW50b3Mgc2VwYXJhZG9zIFxyXG4gKiBwb3IgXCIvXCIsIGNhZGEgc2VnbWVudG86IFtBLVphLXowLTlfLV0rXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7UmVnRXhwfVxyXG4gKiBAY29uc3RhbnRcclxuICovIFxyXG5jb25zdCBfY2xpcE5hbWVSZWdleHAgPSAvXltBLVphLXowLTlfLV0rKD86XFwvW0EtWmEtejAtOV8tXSspKiQvO1xyXG5cclxuLyoqXHJcbiAqIExvbmdpdHVkIG3DoXhpbWEgcGVybWl0aWRhIHBhcmEgbG9zIG5vbWJyZXMgZGUgY2xpcC5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtudW1iZXJ9XHJcbiAqIEBjb25zdGFudFxyXG4gKi9cclxuY29uc3QgX2NsaXBOYW1lTWF4TGVuZ3RoID0gMjU2O1xyXG5cclxuLyoqXHJcbiAqIEFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24uXHJcbiAqIEB0eXBlIHtPYmplY3R9XHJcbiAqIEBwcml2YXRlXHJcbiAqIEBjb25zdGFudFxyXG4gKi9cclxuY29uc3QgX3NldHRpbmdzID0ge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGFjdGl2YXIgZWwgbW9kbyBkZSBkZXB1cmFjacOzbi5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgZGVidWc6IGZhbHNlLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUnV0YSBiYXNlIGRvbmRlIHNlIHViaWNhIGxhIGRlZmluaWNpw7NuIGRlIGxvcyBjbGlwcy5cclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XHJcbiAgICAgKiBAZGVmYXVsdCAnL2NsaXBzJ1xyXG4gICAgICovXHJcbiAgICBiYXNlUGF0aDogJy9jbGlwcycsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgbG9zIGVzdGlsb3MgZXN0w6FuIHByZS1lbXBhcXVldGFkb3MuXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIHN0eWxlc0J1bmRsZWQ6IGZhbHNlLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGxhcyBwbGFudGlsbGFzIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZGFzLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICB0ZW1wbGF0ZXNCdW5kbGVkOiBmYWxzZVxyXG59XHJcblxyXG4vKipcclxuICogVGlwb3MgZGUgY2xpcHMgcmVnaXN0cmFkb3MgcG9yIG5vbWJyZS5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtNYXA8c3RyaW5nLCB0eXBlb2YgQ2xpcD59XHJcbiAqL1xyXG5jb25zdCBfY2xpcFR5cGVzID0gbmV3IE1hcCgpXHJcblxyXG4vKipcclxuICogSW1wb3J0YWNpb25lcyBkZSBjbGlwcyBwZW5kaWVudGVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge01hcDxzdHJpbmcsIHR5cGVvZiBQcm9taXNlPn1cclxuICovXHJcbmNvbnN0IF9wZW5kaW5nSW1wb3J0cyA9IG5ldyBNYXAoKVxyXG5cclxuLyoqXHJcbiAqIERlZmluaWNpb25lcyBkZSBjbGlwcyBwZW5kaWVudGVzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge01hcDxzdHJpbmcsIHR5cGVvZiBQcm9taXNlPn1cclxuICovXHJcbmNvbnN0IF9wZW5kaW5nRGVmaW5pdGlvbnMgPSBuZXcgTWFwKClcclxuXHJcblxyXG4vKipcclxuICogVE9ETzogRmFsdGEgZG9jdW1lbnRhY2nDs24uXHJcbiAqIFxyXG4gKiBAbmFtZXNwYWNlXHJcbiAqL1xyXG5jb25zdCBjbGlwcyA9IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEFjdHVhbGl6YSBsb3MgYWp1c3RlcyBkZSBjb25maWd1cmFjacOzbiBlc3BlY2lmaWNhZG9zLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHNldHRpbmdzIEFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24uXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy5kZWJ1Z10gSW5kaWNhIHNpIGFjdGl2YXIgZWwgbW9kbyBkZWJ1Zy5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSAgW3NldHRpbmdzLmJhc2VQYXRoXSBSdXRhIGJhc2UgZG9uZGUgc2UgbG9jYWxpemEgbGEgZGVmaW5pY2nDs24gZGUgbG9zIGNsaXBzLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2V0dGluZ3Muc3R5bGVzQnVuZGxlZF0gSW5kaWNhIHNpIGxvcyBlc3RpbG9zIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZG9zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2V0dGluZ3MudGVtcGxhdGVzQnVuZGxlZF0gSW5kaWNhIHNpIGxhcyBwbGFudGlsbGFzIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZGFzLlxyXG4gICAgICovXHJcbiAgICBzZXR1cChzZXR0aW5ncykge1xyXG4gICAgICAgIE9iamVjdC5hc3NpZ24oX3NldHRpbmdzLCBzZXR0aW5ncyk7XHJcbiAgICB9LFxyXG4gICAgXHJcbiAgICAvKipcclxuICAgICAqIERlZmluZXMgYSBuZXcgY2xpcCB0eXBlLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIFVuaXF1ZSBjbGlwIG5hbWUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcHJvdG8gQ2xpcCBwcm90b3R5cGUuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFJlc29sdmVzIHRvIHRoZSBuZXcgY2xpcCBjb25zdHJ1Y3Rvci5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgZGVmaW5lKG5hbWUsIHByb3RvKSB7XHJcbiAgICAgICAgaWYgKGFyZ3VtZW50cy5sZW5ndGggPT09IDEgJiYgdHlwZW9mIG5hbWUgPT09ICdvYmplY3QnICYmIG5hbWUgIT09IG51bGwpIHtcclxuICAgICAgICAgICAgY29uc3QgZW50cmllcyA9IG5hbWUgaW5zdGFuY2VvZiBNYXAgPyBbLi4ubmFtZV0gOiBPYmplY3QuZW50cmllcyhuYW1lKVxyXG4gICAgICAgICAgICByZXR1cm4gUHJvbWlzZS5hbGwoZW50cmllcy5tYXAoKFtuYW1lLCBwcm90b10pID0+IGNsaXBzLmRlZmluZShuYW1lLCBwcm90bykpKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgdmFsaWRhIHkgbm9ybWFsaXphIGVsIG5vbWJyZS5cclxuICAgICAgICBpZiAodHlwZW9mIG5hbWUgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBzdHJpbmcgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIG5hbWUgPSBuYW1lLnRyaW0oKVxyXG5cclxuICAgICAgICBpZiAoIW5hbWUpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IGVtcHR5IHN0cmluZy4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKG5hbWUubGVuZ3RoID4gX2NsaXBOYW1lTWF4TGVuZ3RoKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBSYW5nZUVycm9yKGBJbnZhbGlkIGNsaXAgbmFtZTogdG9vIGxvbmcgKCR7bmFtZS5sZW5ndGh9ID4gJHtfY2xpcE5hbWVNYXhMZW5ndGh9KS5gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFfY2xpcE5hbWVSZWdleHAudGVzdChuYW1lKSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogZXhwZWN0ZWQgcGF0aC1saWtlIHN0cmluZyB3aXRob3V0IGxlYWRpbmcgb3IgdHJhaWxpbmcgc2xhc2guJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGxldCBwZW5kaW5nXHJcbiAgICAgICAgXHJcbiAgICAgICAgd2hpbGUgKChwZW5kaW5nID0gX3BlbmRpbmdEZWZpbml0aW9ucy5nZXQobmFtZSkpKSB7XHJcbiAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICBhd2FpdCBwZW5kaW5nXHJcbiAgICAgICAgICAgIH0gY2F0Y2gge31cclxuICAgICAgICB9XHJcbiAgICAgICAgXHJcbiAgICAgICAgcGVuZGluZyA9IFByb21pc2UucmVzb2x2ZSgpXHJcbiAgICAgICAgICAgIC50aGVuKCgpID0+IF9kZWZpbmVDbGlwKG5hbWUsIHByb3RvKSlcclxuICAgICAgICAgICAgLmZpbmFsbHkoKCkgPT4gX3BlbmRpbmdEZWZpbml0aW9ucy5kZWxldGUobmFtZSkpXHJcblxyXG4gICAgICAgIF9wZW5kaW5nRGVmaW5pdGlvbnMuc2V0KG5hbWUsIHBlbmRpbmcpXHJcblxyXG4gICAgICAgIHJldHVybiBwZW5kaW5nXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ3JlYSB1bmEgbnVldmEgaW5zdGFuY2lhIGRlbCB0aXBvIGRlIGNsaXAgZXNwZWNpZmljYWRvIHBvciBub21icmUuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIHRpcG8gZGUgY2xpcCBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge0NsaXBPcHRpb25zfSBbb3B0aW9uc10gT3BjaW9uZXMgZGUgY3JlYWNpw7NuIGRlbCBjbGlwLlxyXG4gICAgICogQHJldHVybiB7Q2xpcH0gSW5zdGFuY2lhIGRlbCBjbGlwIGNyZWFkYS5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgY3JlYXRlKG5hbWUsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIGlmICh0eXBlb2YgbmFtZSAhPT0gXCJzdHJpbmdcIiB8fCAhKG5hbWUgPSBuYW1lLnRyaW0oKSkpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IG5vbi1lbXB0eSBzdHJpbmcgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcbiAgICAgICAgbGV0IGNsaXAgPSBhd2FpdCBfbG9va3VwQ2xpcChuYW1lKVxyXG4gICAgICAgIGlmICghY2xpcCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBDbGlwIFwiJHtuYW1lfVwiIGlzIG5vdCBkZWZpbmVkLmAsIHsgY29kZTogQ2xpcEVycm9yLm5vdERlZmluZWQgfSlcclxuICAgICAgICB9XHJcbiAgICAgICAgcmV0dXJuIG5ldyBjbGlwKG9wdGlvbnMpXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5jbHV5ZSB1biBjbGlwIG8gdW5hIHBsYW50aWxsYSBlbiBlbCBlbGVtZW50byBvIHNlbGVjdG9yIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgY2xpcCBvIHBsYW50aWxsYSBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge0VsZW1lbnR9IHRhcmdldCBFbGVtZW50byBlc3BlY2lmaWNhZG8uIFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBPcGNpb25lcyBhZGljaW9uYWxlcy5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPENsaXA+fSBJbnN0YW5jaWEgZGVsIGNsaXAuXHJcbiAgICAgKiBAc2VlIENsaXAjY3JlYXRlXHJcbiAgICAgKiBAc2VlIENsaXAjaW5jbHVkZVxyXG4gICAgICovXHJcbiAgICBhc3luYyBpbmNsdWRlKG5hbWUsIHRhcmdldCwgb3B0aW9ucykge1xyXG4gICAgICAgIHJldHVybiAoYXdhaXQgdGhpcy5jcmVhdGUobmFtZSwgb3B0aW9ucykpLmluY2x1ZGUodGFyZ2V0LCBvcHRpb25zKTsgXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG4vKipcclxuICogTG9va3MgdXAgYSBjbGlwIGJ5IG5hbWUsIGltcG9ydGluZyBpdHMgZGVmaW5pdGlvbiBpZiBpdCBpcyBub3QgcmVnaXN0ZXJlZC5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVGhlIGNsaXAgbmFtZS5cclxuICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBBIHByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgY2xpcCBjb25zdHJ1Y3Rvci5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9sb29rdXBDbGlwKG5hbWUpIHtcclxuICAgIGNvbnN0IHR5cGUgPSBfY2xpcFR5cGVzLmdldChuYW1lKVxyXG4gICAgaWYgKHR5cGUpIHtcclxuICAgICAgICByZXR1cm4gdHlwZVxyXG4gICAgfVxyXG5cclxuICAgIGxldCBwZW5kaW5nIFxyXG4gICAgXHJcbiAgICBwZW5kaW5nID0gX3BlbmRpbmdEZWZpbml0aW9ucy5nZXQobmFtZSlcclxuICAgIGlmIChwZW5kaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH1cclxuXHJcbiAgICBwZW5kaW5nID0gX3BlbmRpbmdJbXBvcnRzLmdldChuYW1lKVxyXG4gICAgaWYgKHBlbmRpbmcpIHtcclxuICAgICAgICByZXR1cm4gcGVuZGluZ1xyXG4gICAgfVxyXG5cclxuICAgIHBlbmRpbmcgPSBQcm9taXNlLnJlc29sdmUoKVxyXG4gICAgICAgIC50aGVuKCgpID0+IF9pbXBvcnRDbGlwKG5hbWUpKVxyXG4gICAgICAgIC5maW5hbGx5KCgpID0+IF9wZW5kaW5nSW1wb3J0cy5kZWxldGUobmFtZSkpXHJcblxyXG4gICAgX3BlbmRpbmdJbXBvcnRzLnNldChuYW1lLCBwZW5kaW5nKVxyXG5cclxuICAgIHJldHVybiBwZW5kaW5nXHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIF9sb2FkQnVuZGxlKHBhdGgpIHtcclxuICAgIHRyeSB7XHJcbiAgICAgICAgYXdhaXQgY2xpcHMuZGVmaW5lKGF3YWl0IGltcG9ydChwYXRoKSlcclxuICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGxvYWQgYnVuZGxlIFwiJHtwYXRofVwiLmAsIHtcclxuICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgIGNhdXNlXHJcbiAgICAgICAgfSlcclxuICAgIH1cclxufVxyXG5cclxuLyoqXHJcbiAqIENhcmdhIGVsIG1hbmVqYWRvciBkZSB1biBjbGlwIGVzcGVjaWZpY2FkbyBwb3Igbm9tYnJlLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCBjbGlwLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFRpcG8gZGVsIGNsaXAgY2FyZ2Fkby5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbXBvcnRDbGlwKG5hbWUpIHtcclxuICAgIGlmIChfc2V0dGluZ3MuYnVuZGxlcykge1xyXG4gICAgICAgIGZvciAoY29uc3QgYnVuZGxlIG9mIF9zZXR0aW5ncy5idW5kbGVzKSB7XHJcbiAgICAgICAgICAgIGlmIChidW5kbGUucGF0dGVybi50ZXN0KG5hbWUpKSB7XHJcbiAgICAgICAgICAgICAgICBhd2FpdCBfbG9hZEJ1bmRsZShidW5kbGUucGF0aClcclxuICAgICAgICAgICAgICAgIGNvbnN0IHR5cGUgPSBfY2xpcFR5cGVzLmdldChuYW1lKVxyXG4gICAgICAgICAgICAgICAgaWYgKHR5cGUpIHtcclxuICAgICAgICAgICAgICAgICAgICByZXR1cm4gdHlwZVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgLy8gVE9ETzogRXZhbHVhciBzaSBsYW56YXIgdW4gZXJyb3Igc2kgZWwgY2xpcCBubyBzZSBkZWZpbmnDsyBlbiBlbCBidW5kbGUuIFxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IGVycm9ycyA9IFtdXHJcblxyXG4gICAgZm9yIChjb25zdCBwYXRoIG9mIFtcclxuICAgICAgICAgICAgYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9LmpzYCxcclxuICAgICAgICAgICAgYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9L2luZGV4LmpzYF0pIHtcclxuICAgICAgICAgICAgICAgIFxyXG4gICAgICAgIGxldCBwcm90b1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAoeyBkZWZhdWx0OiBwcm90byB9ID0gYXdhaXQgaW1wb3J0KHBhdGgpKVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIGVycm9ycy5wdXNoKG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBpbXBvcnQgY2xpcCBcIiR7bmFtZX1cIiBmcm9tIFwiJHtwYXRofVwiLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2VcclxuICAgICAgICAgICAgfSkpXHJcbiAgICAgICAgICAgIGNvbnRpbnVlXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTaSBsYSBkZWZpbmljacOzbiBjYXJnYWRhIG5vIGVzIHbDoWxpZGEsIG5vIHNlIGludGVudGEgbGEgc2lndWllbnRlIHJ1dGEuXHJcbiAgICAgICAgaWYgKHByb3RvID09PSBudWxsIHx8IHR5cGVvZiBwcm90byAhPT0gJ29iamVjdCcpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBjbGlwIFwiJHtuYW1lfVwiIGluIFwiJHtwYXRofVwiOiBkZWZhdWx0IGV4cG9ydCBtdXN0IGJlIGFuIG9iamVjdC5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZFxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgcmVnaXN0cmEgeSBkZXZ1ZWx2ZSBlbCB0aXBvIGNhcmdhZG8uXHJcbiAgICAgICAgcmV0dXJuIGNsaXBzLmRlZmluZShuYW1lLCBwcm90bylcclxuICAgIH1cclxuXHJcbiAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBBbGwgaW1wb3J0IGF0dGVtcHRzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZhaWxlZC5gLCB7XHJcbiAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgY2F1c2U6IGVycm9yc1xyXG4gICAgfSlcclxufVxyXG5cclxuLyoqXHJcbiAqIERlZmluZXMgYSBuZXcgY2xpcCB0eXBlLlxyXG4gKlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBVbmlxdWUgY2xpcCBuYW1lLlxyXG4gKiBAcGFyYW0ge09iamVjdH0gcHJvdG8gQ2xpcCBwcm90b3R5cGUuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gUmVzb2x2ZXMgdG8gdGhlIG5ldyBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2RlZmluZUNsaXAobmFtZSwgcHJvdG8pIHtcclxuXHJcbiAgICAvLyBTZSBjb21wcnVlYmEgcXVlIGVsIHRpcG8gbm8gZXN0w6kgeWEgZGVmaW5pZG8uXHJcbiAgICBpZiAoX2NsaXBUeXBlcy5oYXMobmFtZSkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBDbGlwIFwiJHtuYW1lfVwiIGlzIGFscmVhZHkgZGVmaW5lZC5gLCB7XHJcbiAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5hbHJlYWR5RGVmaW5lZFxyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgdmFsaWRhIGVsIG9iamV0byBwcm90b3RpcG8uXHJcbiAgICBpZiAocHJvdG8gPT09IG51bGwgfHwgdHlwZW9mIHByb3RvICE9PSAnb2JqZWN0Jykge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcHJvdG90eXBlOiBvYmplY3QgcmVxdWlyZWQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSByZXN1ZWx2ZSBlbCB0aXBvIGJhc2UgZGVsIGNsaXAuXHJcbiAgICBsZXQgQmFzZUNsaXAgPSBDbGlwXHJcblxyXG4gICAgaWYgKHByb3RvLmV4dGVuZHMgIT0gbnVsbCkge1xyXG4gICAgICAgIGxldCBleHQgPSBwcm90by5leHRlbmRzXHJcblxyXG4gICAgICAgIGlmICh0eXBlb2YgZXh0ICE9PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBJbnZhbGlkIGV4dGVuZHM6IHN0cmluZyByZXF1aXJlZC5gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZXh0ID0gZXh0LnRyaW0oKVxyXG5cclxuICAgICAgICBpZiAoIWV4dCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBJbnZhbGlkIGV4dGVuZHM6IGVtcHR5IHN0cmluZy5gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKGV4dCA9PT0gbmFtZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV4dGVuZHM6IGEgY2xpcCBjYW5ub3QgZXh0ZW5kIGl0c2VsZi4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgQmFzZUNsaXAgPSBhd2FpdCBfbG9va3VwQ2xpcChleHQpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGxvYWQgYmFzZSBjbGlwIFwiJHtleHR9XCIgZm9yIGNsaXAgXCIke25hbWV9XCIuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZVxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFCYXNlQ2xpcCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGV4dGVuZHM6IGNsaXAgXCIke2V4dH1cIiBub3QgZGVmaW5lZC5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3Iubm90RGVmaW5lZFxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBhZG1pdGUgdW4gb2JqZXRvIHBsYW5vIG8gdW5vIHByZXZpYW1lbnRlIHZpbmN1bGFkbyBhIGVzdGEgY2xhc2UgYmFzZS5cclxuICAgIGNvbnN0IHBhcmVudCA9IE9iamVjdC5nZXRQcm90b3R5cGVPZihwcm90bylcclxuXHJcbiAgICBpZiAocGFyZW50ICE9PSBPYmplY3QucHJvdG90eXBlICYmIHBhcmVudCAhPT0gQmFzZUNsaXAucHJvdG90eXBlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBwcm90b3R5cGU6IHBsYWluIG9iamVjdCBvciBvYmplY3QgbGlua2VkIHRvIHRoZSBiYXNlIGNsaXAgcHJvdG90eXBlIHJlcXVpcmVkLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgY3JlYSBsYSBjbGFzZSBkZWwgbnVldm8gY2xpcC5cclxuICAgIGNvbnN0IEMgPSBjbGFzcyBleHRlbmRzIEJhc2VDbGlwIHt9XHJcblxyXG4gICAgLy8gU2UgZXN0YWJsZWNlIGVsIHByb3RvdGlwbyBiYXNlIHBhcmEgcGVybWl0aXIgZWwgdXNvIGRlIHN1cGVyLlxyXG4gICAgT2JqZWN0LnNldFByb3RvdHlwZU9mKHByb3RvLCBCYXNlQ2xpcC5wcm90b3R5cGUpXHJcblxyXG4gICAgLy8gU2Ugb2J0aWVuZW4gbG9zIGRlc2NyaXB0b3JlcywgZXhjbHV5ZW5kbyBcImNvbnN0cnVjdG9yXCIsIFwiZXh0ZW5kc1wiIHkgXCJzdHlsZXNcIi5cclxuICAgIGNvbnN0IGRlc2MgPSBPYmplY3QuZ2V0T3duUHJvcGVydHlEZXNjcmlwdG9ycyhwcm90bylcclxuICAgIGRlbGV0ZSBkZXNjLmNvbnN0cnVjdG9yXHJcbiAgICBkZWxldGUgZGVzYy5leHRlbmRzXHJcbiAgICBkZWxldGUgZGVzYy5zdHlsZXNcclxuXHJcbiAgICAvLyBTZSBpbmNvcnBvcmFuIGxvcyBtaWVtYnJvcyBhbCBwcm90b3RpcG8gZGUgbGEgY2xhc2UuXHJcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydGllcyhDLnByb3RvdHlwZSwgZGVzYylcclxuXHJcbiAgICAvLyBTZSBhc2lnbmEgYSBsYSBjbGFzZSBlbCBub21icmUgZGVsIHRpcG8gZGUgY2xpcC5cclxuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShDLCAnbmFtZScsIHtcclxuICAgICAgICB2YWx1ZTogbmFtZSxcclxuICAgICAgICBjb25maWd1cmFibGU6IHRydWVcclxuICAgIH0pXHJcblxyXG4gICAgLy8gU2UgaW1wb3J0YW4gbGEgZXN0aWxvcyB2aW5jdWxhZG9zIGFsIGNsaXAuXHJcbiAgICBhd2FpdCBfaW1wb3J0Q2xpcFN0eWxlcyhuYW1lLCBwcm90by5zdHlsZXMpXHJcblxyXG4gICAgLy8gU2UgcmVnaXN0cmEgeSBkZXZ1ZWx2ZSBlbCBjb25zdHJ1Y3RvciBkZWwgbnVldm8gY2xpcC5cclxuICAgIF9jbGlwVHlwZXMuc2V0KG5hbWUsIEMpXHJcbiAgICBcclxuICAgIC8vIFNlIGRldnVlbHZlIGVsIGNvbnN0cnVjdG9yIGRlbCBudWV2byBjbGlwLlxyXG4gICAgcmV0dXJuIENcclxufVxyXG5cclxuLyoqXHJcbiAqIEltcG9ydHMgc3R5bGVzIGZvciB0aGUgc3BlY2lmaWVkIGNsaXAuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIENsaXAgbmFtZS5cclxuICogQHBhcmFtIHtzdHJpbmd8RnVuY3Rpb258SFRNTFN0eWxlRWxlbWVudHxDU1NTdHlsZVNoZWV0fSBbc3R5bGVzXVxyXG4gKiBTdHlsZXMgb3IgYSBzeW5jaHJvbm91cyBvciBhc3luY2hyb25vdXMgZnVuY3Rpb24gdGhhdCByZXR1cm5zIHRoZW0uXHJcbiAqIElmIG9taXR0ZWQgb3IgdW5kZWZpbmVkLCBhdHRlbXB0cyB0byBsb2FkIHRoZSBkZWZhdWx0IHN0eWxlc2hlZXQgdW5sZXNzIHN0eWxlcyBhcmUgYnVuZGxlZC5cclxuICogQHJldHVybnMge1Byb21pc2U8dm9pZD59IFJlc29sdmVzIHdoZW4gc3R5bGUgbG9hZGluZyBhbmQgaW5zZXJ0aW9uIGFyZSBjb21wbGV0ZS5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbXBvcnRDbGlwU3R5bGVzKG5hbWUsIHN0eWxlcykge1xyXG4gICAgLy8gTG9zIGVzdGlsb3Mgc2UgcHVlZGVuIGRlZmluaXIgY29tbyBwcm9waWVkYWQgbyBjb21vIGZ1bmNpw7NuLlxyXG4gICAgaWYgKHR5cGVvZiBzdHlsZXMgPT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICBzdHlsZXMgPSBhd2FpdCBzdHlsZXMoKVxyXG4gICAgfVxyXG4gICAgLy8gU2kgc2UgZGVmaW5lbiBjb21vIEhUTUxTdHlsZUVsZW1lbnQsIHNlIGHDsWFkZW4gZGlyZWN0YW1lbnRlIGFsIGhlYWQuXHJcbiAgICBpZiAoc3R5bGVzIGluc3RhbmNlb2YgSFRNTFN0eWxlRWxlbWVudCkge1xyXG4gICAgICAgIGRvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoc3R5bGVzKVxyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG4gICAgLy8gU2kgc2UgZGVmaW5lbiBjb21vIENTU1N0eWxlU2hlZXQsIHNlIGHDsWFkZW4gYSBsYXMgaG9qYXMgZGUgZXN0aWxvIGFkb3B0YWRhcy5cclxuICAgIGlmIChzdHlsZXMgaW5zdGFuY2VvZiBDU1NTdHlsZVNoZWV0KSB7XHJcbiAgICAgICAgaWYgKCFkb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMuaW5jbHVkZXMoc3R5bGVzKSkge1xyXG4gICAgICAgICAgICBkb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMgPSBbLi4uZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzLCBzdHlsZXNdXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNpIGVsIGNsaXAgbm8gZGVmaW5lIGVzdGlsb3MgZW4gY8OzZGlnbyB5IG5vIGVzdMOhbiBlbXBhcXVldGFkb3MsIHNlIGludGVudGEgY2FyZ2FyIGxhIGhvamEgZGUgZXN0aWxvcyBwb3IgZGVmZWN0byBcclxuICAgIC8vIHViaWNhZGEgZW4gbGEgbWlzbWEgdWJpY2FjacOzbiBxdWUgZWwgY2xpcC5cclxuICAgIGlmIChzdHlsZXMgPT0gbnVsbCAmJiAhX3NldHRpbmdzLnN0eWxlc0J1bmRsZWQpIHtcclxuICAgICAgICAvLyBUT0RPOiBNw6FzIHF1ZSB1biBmbGFnIHF1ZSBub3MgaW5kaXF1ZSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gZW1wYXF1ZXRhZG9zIG8gbm8sIGxvIHF1ZSByZWFsbWVudGUgbmVjZXNpdGFtb3MgZXMgXHJcbiAgICAgICAgLy8gdW5hIGRlZmluaWNpw7NuIGRlIGJ1bmRsZXMgY29uIGxhIGVzcGVjaWZpY2FjacOzbiBkZSBub21icmVzIG8gcGF0cm9uZXMgZGUgY2xpcHMgaW5jbHVpZG9zIGVuIGNhZGEgYnVuZGxlLCBkZSBcclxuICAgICAgICAvLyBmb3JtYSBxdWUgcG9kYW1vcyBpbnRyb2R1Y2lyIGFxdcOtIGxhIGzDs2dpY2EgZGUgY2FyZ2EgYWRlY3VhZGEuXHJcbiAgICAgICAgY29uc3QgcGF0aCA9IGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS8ke0NsaXAuZGVmYXVsdFN0eWxlc05hbWV9LmNzc2BcclxuXHJcbiAgICAgICAgbGV0IHJlc1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICByZXMgPSBhd2FpdCBmZXRjaChwYXRoKVxyXG5cclxuICAgICAgICAgICAgaWYgKHJlcy5vaykge1xyXG4gICAgICAgICAgICAgICAgc3R5bGVzID0gYXdhaXQgcmVzLnRleHQoKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBmZXRjaCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIjogJHtlcnIubWVzc2FnZX1gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlOiBlcnJcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghcmVzLm9rKSB7XHJcbiAgICAgICAgICAgIGlmIChyZXMuc3RhdHVzICE9PSA0MDQgJiYgcmVzLnN0YXR1cyAhPT0gNDEwKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gbG9hZCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIjogJHtyZXMuc3RhdHVzVGV4dH0gKCR7cmVzLnN0YXR1c30pYCwge1xyXG4gICAgICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkXHJcbiAgICAgICAgICAgICAgICB9KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAoX3NldHRpbmdzLmRlYnVnKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zb2xlLndhcm4oYE5vIHN0eWxlcyBmb3VuZCBmb3IgY2xpcCBcIiR7bmFtZX1cIiBhdCBcIiR7cGF0aH1cIi5gKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgICAgICAgICBcclxuICAgIH1cclxuXHJcbiAgICBpZiAoc3R5bGVzID09IG51bGwpIHtcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICBpZiAodHlwZW9mIHN0eWxlcyAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBJbnZhbGlkIHN0eWxlcyBmb3IgY2xpcCBcIiR7bmFtZX1cIjogc3RyaW5nLCBIVE1MU3R5bGVFbGVtZW50IG9yIENTU1N0eWxlU2hlZXQgcmVxdWlyZWQuYClcclxuICAgIH1cclxuXHJcbiAgICBzdHlsZXMgPSBzdHlsZXMudHJpbSgpXHJcblxyXG4gICAgaWYgKCFzdHlsZXMpIHtcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICBpZiAoIV9zdHlsZUVsZW1lbnQpIHtcclxuICAgICAgICBfc3R5bGVFbGVtZW50ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcclxuICAgICAgICBfc3R5bGVFbGVtZW50LmlkID0gJ2NsaXBzLXN0eWxlcyc7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudC5zZXRBdHRyaWJ1dGUoJ2RhdGEtc291cmNlJywgJ2NsaXBzJyk7XHJcbiAgICAgICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChfc3R5bGVFbGVtZW50KTtcclxuICAgIH1cclxuXHJcbiAgICBfc3R5bGVFbGVtZW50LnRleHRDb250ZW50ICs9IGBcXG4vKiAke25hbWV9ICovXFxuJHtzdHlsZXN9XFxuYDtcclxufVxyXG5cclxuLy8gR2xvYmFsIHNjb3BlXHJcbmlmICh3aW5kb3cpIHtcclxuICAgIHdpbmRvdy5jbGlwcyA9IGNsaXBzXHJcbn1cclxuXHJcbi8vIEV4cG9ydHNcclxuZXhwb3J0IGRlZmF1bHQgY2xpcHMiLCJpbXBvcnQgY2xpcHMgZnJvbSAnLi4vY2xpcHMuanMnXHJcbmltcG9ydCB1aSBmcm9tICdAZ29jbGlwcy91aS1raXQnXHJcblxyXG4vKipcclxuICogVGlwbyBkZSBjbGlwIGJhc2UgcGFyYSBsYSBkZWZpbmljacOzbiBkZSB2aXN0YXMgcXVlIHNlIHB1ZWRlbiBhYnJpciBkZW50cm8gZGUgdW4gdmlld3BvcnQuXHJcbiAqIEBjbGFzcyBWaWV3Q2xpcFxyXG4gKi9cclxuY2xpcHMuZGVmaW5lKCd2aWV3Jywge1xyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjY3JlYXRlICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfSxcclxuXHJcbiAgICAvKiogQHR5cGUge3N0cmluZ30gKi9cclxuICAgIHN0eWxlczogLypjc3MqL2BcclxuICAgICAgICAudmlldyB7XHJcbiAgICAgICAgICAgIGRpc3BsYXk6IGJsb2NrO1xyXG4gICAgICAgICAgICBwb3NpdGlvbjogYWJzb2x1dGU7XHJcbiAgICAgICAgICAgIHRvcDogMDtcclxuICAgICAgICAgICAgbGVmdDogMDtcclxuICAgICAgICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgICAgICAgIGhlaWdodDogMTAwJTtcclxuICAgICAgICAgICAgYm94LXNpemluZzogYm9yZGVyLWJveDsgICAgICAgICAgICBcclxuICAgICAgICB9XHJcbiAgICBgXHJcblxyXG59KVxyXG5cclxuXHJcbi8qKlxyXG4gKiBBbiBlbnRyeSBpbiBhIHZpZXdwb3J0J3MgbmF2aWdhdGlvbiBzdGFjay5cclxuICpcclxuICogQHR5cGVkZWYge09iamVjdH0gVmlld1N0YWNrRW50cnlcclxuICogQHByb3BlcnR5IHtzdHJpbmd9IHBhdGggVGhlIHBhdGggdXNlZCB0byBvcGVuIHRoZSB2aWV3LlxyXG4gKiBAcHJvcGVydHkge1ZpZXd9IHZpZXcgVGhlIHZpZXcgaW5zdGFuY2UgcmV0YWluZWQgZm9yIGJhY2sgbmF2aWdhdGlvbi5cclxuICogQHByaXZhdGVcclxuICovXHJcblxyXG4vKipcclxuICogVE9ETzogLi4uXHJcbiAqIEBjbGFzcyBWaWV3cG9ydENsaXBcclxuICovXHJcbmNsaXBzLmRlZmluZSgndmlld3BvcnQnLCB7XHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBleHRlbmRzOiAndmlldycsXHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBzdHlsZXM6IC8qY3NzKi9gXHJcbiAgICAgICAgLnZpZXdwb3J0IHt9XHJcbiAgICBgLFxyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjY3JlYXRlICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge1xyXG4gICAgICAgIHN1cGVyLmNyZWF0ZShvcHRpb25zKVxyXG4gICAgICAgIFxyXG4gICAgICAgIC8qKlxyXG4gICAgICAgICAqIE1hcGVvIGRlIHJ1dGFzLlxyXG4gICAgICAgICAqIEB0eXBlIHtWaWV3cG9ydFJvdXRlTm9kZVtdfVxyXG4gICAgICAgICAqL1xyXG4gICAgICAgIHRoaXMucm91dGVzID0gb3B0aW9ucy5yb3V0ZXMgfHwgW11cclxuXHJcbiAgICAgICAgLyoqXHJcbiAgICAgICAgICogUGlsYSBkZSBydXRhcyB5IHZpc3RhcyBjYXJnYWRhcy5cclxuICAgICAgICAgKiBAdHlwZSB7Vmlld1N0YWNrRW50cnlbXX1cclxuICAgICAgICAgKi9cclxuICAgICAgICB0aGlzLnN0YWNrID0gW11cclxuICAgIH0sXHJcblxyXG4gICAgLyoqIEBzZWUgQ2xpcCNyZW5kZXIgKi9cclxuICAgIGFzeW5jIHJlbmRlcihjdHgsIG9wdGlvbnMpIHtcclxuICAgICAgICByZXR1cm4gLypodG1sKi9gXHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ2aWV3cG9ydCB2aWV3XCI+PC9kaXY+XHJcbiAgICAgICAgYFxyXG4gICAgfSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIFRPRE86IERvY3VtZW50YXIuLi5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBwYXRoXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIG9wZW4ocGF0aCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgY29uc29sZS5sb2coYE9wZW5pbmcgJHtwYXRofS4uLmAsIG9wdGlvbnMpXHJcbiAgICAgICAgXHJcbiAgICAgICAgY29uc3Qgcm91dGUgPSB0aGlzLnJvdXRlcy5maW5kKHIgPT4gci5wYXRoID09PSBwYXRoKVxyXG4gICAgICAgIGlmICghcm91dGUpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgUm91dGUgbm90IGZvdW5kOiAke3BhdGh9YClcclxuICAgICAgICB9XHJcblxyXG5cclxuICAgICAgICBsZXQgdmlld1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICB2aWV3ID0gYXdhaXQgY2xpcHMuY3JlYXRlKHJvdXRlLnZpZXcsIHsgLi4ub3B0aW9ucyB9KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBjcmVhdGUgdmlldyAke3JvdXRlLnZpZXd9LmAsIHsgY2F1c2UgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIGF3YWl0IHZpZXcuaW5jbHVkZSh0aGlzLnJvb3QsIHsgLi4ub3B0aW9ucywgaGlkZGVuOiB0cnVlIH0pXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIGluY2x1ZGUgdmlldzogJHtyb3V0ZS52aWV3fSBvbiBwYXRoOiAke3BhdGh9LmAsIHsgY2F1c2UgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGN1cnJlbnRWaWV3ID0gdGhpcy5zdGFjay5hdCgtMSlcclxuICAgICAgICBpZiAoY3VycmVudFZpZXcpIHtcclxuICAgICAgICAgICAgY3VycmVudFZpZXcudG9nZ2xlKGZhbHNlLCB7IHJlbW92ZTogdHJ1ZSB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdmlldy50b2dnbGUodHJ1ZSlcclxuXHJcbiAgICAgICAgdGhpcy5zdGFjay5wdXNoKHtcclxuICAgICAgICAgICAgcGF0aCwgdmlld1xyXG4gICAgICAgIH0pXHJcblxyXG4gICAgICAgIHJldHVybiBcclxuICAgIH0sXHJcblxyXG4gICAgYXN5bmMgYmFjaygpIHtcclxuICAgICAgICBpZiAodGhpcy5zdGFjay5sZW5ndGggPiAxKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGN1cnIgPSB0aGlzLnN0YWNrLnBvcCgpXHJcbiAgICAgICAgICAgIGNvbnN0IHByZXYgPSB0aGlzLnN0YWNrLmF0KC0xKVxyXG5cclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG59KVxyXG4iXSwibmFtZXMiOlsiQ2xpcEVycm9yIl0sIm1hcHBpbmdzIjoiOzs7SUFBQSxNQUFNLFlBQVksR0FBRztJQUNyQixJQUFJLEdBQUcsRUFBRSxPQUFPO0lBQ2hCLElBQUksR0FBRyxFQUFFLE1BQU07SUFDZixJQUFJLEdBQUcsRUFBRSxNQUFNO0lBQ2YsSUFBSSxHQUFHLEVBQUUsUUFBUTtJQUNqQixJQUFJLEdBQUcsRUFBRSxPQUFPO0lBQ2hCLENBQUMsQ0FBQztBQUNGO0FBQ0EsaUJBQWU7QUFDZjtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQSxJQUFJLElBQUksRUFBRSxDQUFDLENBQUMsS0FBSyxNQUFNLENBQUMsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLFVBQVUsRUFBRSxDQUFDLEVBQUUsS0FBSyxZQUFZLENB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
