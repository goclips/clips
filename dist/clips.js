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

    return clips;

})();
