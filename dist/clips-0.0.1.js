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

    return clips;

})();
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuanMiLCJzb3VyY2VzIjpbIi4uL3V0aWwvZXNjYXBlLmpzIiwiLi4vbm9kZV9tb2R1bGVzLy5wbnBtL0Bnb2NsaXBzK3VpLWtpdEBmaWxlKy4uK3VpLWtpdC9ub2RlX21vZHVsZXMvQGdvY2xpcHMvdWkta2l0L2Rpc3QvdWkta2l0Lm1qcyIsIi4uL2NsaXBzLmpzIiwiLi4vYWRkLW9ucy92aWV3cy5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyJjb25zdCBIVE1MX0VTQ0FQRVMgPSB7XHJcbiAgICAnJic6ICcmYW1wOycsXHJcbiAgICAnPCc6ICcmbHQ7JyxcclxuICAgICc+JzogJyZndDsnLFxyXG4gICAgJ1wiJzogJyZxdW90OycsXHJcbiAgICBcIidcIjogJyYjMzk7J1xyXG59O1xyXG5cclxuZXhwb3J0IGRlZmF1bHQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogRXNjYXBhIGxvcyBjYXJhY3RlcmVzIGVzcGVjaWFsZXMgZW4gSFRNTC5cclxuICAgICAqIEBwYXJhbSB7Kn0geCBWYWxvciBlc3BlY2lmaWNhZG8uIFxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ2FkZW5hIGVzY2FwYWRhLlxyXG4gICAgICovXHJcbiAgICBodG1sOiAoeCkgPT4gU3RyaW5nKHgpLnJlcGxhY2UoL1smPD5cIiddL2csIChjaCkgPT4gSFRNTF9FU0NBUEVTW2NoXSksXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBFc2NhcGEgbG9zIGNhcmFjdGVyZXMgZXNwZWNpYWxlcyBlbiBsaXRlcmFsZXMgZGUgcGxhbnRpbGxhLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHN0ciBDYWRlbmEgZXNwZWNpZmljYWRhLiBcclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENhZGVuYSBlc2NhcGFkYS5cclxuICAgICAqL1xyXG4gICAgbGl0ZXJhbDogKHN0cikgPT4gc3RyXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcXFwvZywgXCJcXFxcXFxcXFwiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9gL2csIFwiXFxcXGBcIilcclxuICAgICAgICAucmVwbGFjZSgvXFwkXFx7L2csIFwiXFxcXCR7XCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcci9nLCBcIlxcXFxyXCIpXHJcblxyXG59OyIsInZhciB1aSA9IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEZvcmNlcyBhIHN5bmNocm9ub3VzIHJlZmxvdyBmb3IgdGhlIHNwZWNpZmllZCBlbGVtZW50cy5cclxuICAgICAqIEBwYXJhbSB7Li4uRWxlbWVudH0gZWxlbWVudHMgRWxlbWVudHMgd2hvc2UgbGF5b3V0IHNob3VsZCBiZSBmbHVzaGVkLlxyXG4gICAgICovXHJcbiAgICByZWZsb3c6IGZ1bmN0aW9uKC4uLmVsZW1lbnRzKSB7XHJcbiAgICAgICAgZm9yIChjb25zdCBlbCBvZiBlbGVtZW50cykge1xyXG4gICAgICAgICAgICB2b2lkIChlbC5vZmZzZXRXaWR0aCArIGVsLm9mZnNldEhlaWdodCk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxufTtcblxuLyoqXHJcbiAqIE1hcGEgZGUgZWxlbWVudG9zIGVuIG9jdWx0YWNpw7NuIHkgZW4gZXNwZXJhIGRlIHJlY2liaXIgZWwgZXZlbnRvIFwidHJhbnNpdGlvbmVuZFwiIHNvYnJlIGxhIHByb3BpZWRhZCBcInZpc2liaWxpdHlcIi5cclxuICogQHR5cGUge1dlYWtNYXA8RWxlbWVudCwgZnVuY3Rpb24+fVxyXG4gKiBAY29uc3RcclxuICovXHJcbmNvbnN0IG1hcCA9IG5ldyBXZWFrTWFwKCk7XHJcblxyXG4vKipcclxuICogQ29tcHJ1ZWJhIHNpIGZpbmFsaXphciBsYSB0cmFuc2ljacOzbiB2aW5jdWxhZGEgYWwgZWxlbWVudG8gZXNwZWNpZmljYWRvIGVuIGVsIGV2ZW50byBcInRyYW5zaXRpb25lbmRcIi5cclxuICogQHBhcmFtIHtUcmFuc2l0aW9uRXZlbnR9IGV2ZW50IEV2ZW50byBkZSB0cmFuc2ljacOzbiByZWNpYmlkby5cclxuICovXHJcbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3RyYW5zaXRpb25lbmQnLCBldmVudCA9PiB7XHJcbiAgICBjb25zdCBkb25lID0gbWFwLmdldChldmVudC50YXJnZXQpO1xyXG4gICAgaWYgKGRvbmUgJiYgZXZlbnQucHJvcGVydHlOYW1lID09PSAndmlzaWJpbGl0eScpIHtcclxuICAgICAgICBtYXAuZGVsZXRlKGV2ZW50LnRhcmdldCk7XHJcbiAgICAgICAgZG9uZSgpO1xyXG4gICAgfVxyXG59LCB0cnVlKTtcclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgbmFtZSBvZiB0aGUgdHJhbnNpdGlvbiBlZmZlY3QgYXBwbGllZCB0byBhbiBlbGVtZW50IGJ5IGV4dHJhY3RpbmcgdGhlIG5hbWUgZnJvbSB0aGUgZmlyc3QgY2xhc3Mgd2l0aCB0aGUgXHJcbiAqIFwiZngtXCIgcHJlZml4LlxyXG4gKiBAcGFyYW0ge0VsZW1lbnR9IGVsIFNwZWNpZmllZCBlbGVtZW50LiBcclxuICogQHJldHVybiB7c3RyaW5nfG51bGx9IFRoZSBuYW1lIG9mIHRoZSB0cmFuc2l0aW9uIGVmZmVjdCBvciBudWxsIGlmIG5vIGVmZmVjdCBpcyBhcHBsaWVkLlxyXG4gKi9cclxuZnVuY3Rpb24gZWZmZWN0TmFtZShlbCkge1xyXG4gICAgZm9yIChjb25zdCBuYW1lIG9mIGVsLmNsYXNzTGlzdCkge1xyXG4gICAgICAgIGlmIChuYW1lLnN0YXJ0c1dpdGgoJ2Z4LScpICYmICFuYW1lLnN0YXJ0c1dpdGgoJ2Z4LS0nKSkge1xyXG4gICAgICAgICAgICByZXR1cm4gbmFtZS5zbGljZSgzKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcbiAgICByZXR1cm4gbnVsbDtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBUb2dnbGUgdmlzaWJpbGl0eSBvZiBhbiBlbGVtZW50IGJ5IGFkZGluZyBvciByZW1vdmluZyB0aGUgXCJpcy1oaWRkZW5cIiBjbGFzcy5cclxuICogQHBhcmFtIHtFbGVtZW50fSBlbCBBbiBlbGVtZW50LlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW58T2JqZWN0fSBbc2hvd10gSW5kaWNhdGVzIHdoZXRoZXIgdG8gc2hvdyBvciBoaWRlIHRoZSBlbGVtZW50LiBJZiBub3Qgc3BlY2lmaWVkLCB0aGUgdmlzaWJpbGl0eSBpc1xyXG4gKiBzd2l0Y2hlZC4gSW5zdGVhZCwgdGhlIGZvbGxvd2luZyBvcHRpb25zIGNhbiBiZSBzcGVjaWZpZWQuXHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gT3B0aW9ucy5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5zaG93XSBJbmRpY2F0ZXMgd2hldGhlciB0byBzaG93IG9yIGhpZGUgdGhlIGVsZW1lbnQuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBbb3B0aW9ucy50cmFuc2l0aW9uXSBUcmFuc2l0aW9uIGVmZmVjdCB0byBhcHBseSB0byB0aGUgZWxlbWVudC5cclxuICogQHBhcmFtIHtudW1iZXJ9IFtvcHRpb25zLmR1cmF0aW9uXSBEdXJhdGlvbiBvZiB0aGUgdHJhbnNpdGlvbiBpbiBzZWNvbmRzLlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLnJldmVyc2VdIEluZGljYXRlcyB3aGV0aGVyIHRvIGFwcGx5IHRoZSByZXZlcnNlIG1vZGlmaWVyIHRvIHRoZSB0cmFuc2l0aW9uLlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLnJlbW92ZV0gSW5kaWNhdGVzIHdoZXRoZXIgdG8gcmVtb3ZlIHRoZSBlbGVtZW50IGZyb20gdGhlIERPTSB3aGVuIGhpZGluZy5cclxuICogQHBhcmFtIHtzdHJpbmd9IFtvcHRpb25zLnBzZXVkb10gUHNldWRvLWVsZW1lbnQgdXNlZCB0byBjaGVjayB0aGUgdHJhbnNpdGlvbiwgc3VjaCBhcyBcIjo6YmVmb3JlXCIgb3IgXCI6OmFmdGVyXCIuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuZGlzcGxheU5vbmU9dHJ1ZV0gSW5kaWNhdGVzIHdoZXRoZXIgdG8gc2V0IGRpc3BsYXkgdG8gXCJub25lXCIgd2hlbiBoaWRpbmcuXHJcbiAqIEBhc3luY1xyXG4gKi9cclxudWkudG9nZ2xlID0gZnVuY3Rpb24gKGVsLCBzaG93LCBvcHRpb25zKSB7XHJcbiAgICByZXR1cm4gbmV3IFByb21pc2UocmVzb2x2ZSA9PiB7XHJcbiAgICAgICAgLy8gVHJhdGFtaWVudG8gZGUgcGFyw6FtZXRyb3MuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBzaG93ID09PSAnb2JqZWN0JyAmJiBzaG93ICE9PSBudWxsKSB7XHJcbiAgICAgICAgICAgIG9wdGlvbnMgPSBzaG93O1xyXG4gICAgICAgICAgICBzaG93ID0gb3B0aW9ucy5zaG93O1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIG9wdGlvbnMgPSBvcHRpb25zIHx8IHt9O1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgY29tcHJ1ZWJhIHNpIGVsIGVsZW1lbnRvIGVzdMOhIG9jdWx0byBvIG5vLlxyXG4gICAgICAgIGNvbnN0IGlzSGlkZGVuID0gZWwuY2xhc3NMaXN0LmNvbnRhaW5zKCdpcy1oaWRkZW4nKTtcclxuICAgICAgICBpZiAoc2hvdyA9PT0gbnVsbCB8fCBzaG93ID09PSB1bmRlZmluZWQpIHtcclxuICAgICAgICAgICAgc2hvdyA9IGlzSGlkZGVuO1xyXG4gICAgICAgIH0gZWxzZSBpZiAoc2hvdyA9PT0gIWlzSGlkZGVuKSB7XHJcbiAgICAgICAgICAgIHJlc29sdmUoKTtcclxuICAgICAgICAgICAgcmV0dXJuO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2kgZWwgZWxlbWVudG8gZXN0w6EgZW4gZXNwZXJhIGRlIHJlY2liaXIgZWwgZXZlbnRvIFwidHJhbnNpdGlvbmVuZFwiIHNlIGVsaW1pbmEgbGEgZW50cmFkYSBjb3JyZXNwb25kaWVudGUuXHJcbiAgICAgICAgbWFwLmRlbGV0ZShlbCk7XHJcblxyXG4gICAgICAgIC8vIFNlIGV2YWzDumEgbGEgdHJhbnNpY2nDs24gYSByZWFsaXphciBlc3BlY2lmaWNhZGEgZW4gb3BjaW9uZXMgbyBtZWRpYW50ZSBsYSBjbGFzZSBkZSBlZmVjdG8gYXBsaWNhZGEuXHJcbiAgICAgICAgY29uc3QgZWZmZWN0ID0gZWZmZWN0TmFtZShlbCk7XHJcbiAgICAgICAgY29uc3QgdHJhbnNpdGlvbiA9IG9wdGlvbnMudHJhbnNpdGlvbiB8fCBlZmZlY3Q7XHJcbiAgICAgICAgaWYgKHRyYW5zaXRpb24gIT09IGVmZmVjdCkge1xyXG4gICAgICAgICAgICBpZiAoZWZmZWN0KSB7XHJcbiAgICAgICAgICAgICAgICBlbC5jbGFzc0xpc3QucmVtb3ZlKGBmeC0ke2VmZmVjdH1gKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBpZiAoIVsnbm9uZScsICdjdXN0b20nXS5pbmNsdWRlcyh0cmFuc2l0aW9uKSkge1xyXG4gICAgICAgICAgICAgICAgZWwuY2xhc3NMaXN0LmFkZChgZngtJHt0cmFuc2l0aW9ufWApO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGlmIChvcHRpb25zLmR1cmF0aW9uKSB7XHJcbiAgICAgICAgICAgIGVsLnN0eWxlLnRyYW5zaXRpb25EdXJhdGlvbiA9IGAke29wdGlvbnMuZHVyYXRpb259c2A7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIGVsLmNsYXNzTGlzdC50b2dnbGUoJ2Z4LS1yZXZlcnNlJywgISFvcHRpb25zLnJldmVyc2UpO1xyXG5cclxuICAgICAgICAvLyBTZSBjb21wcnVlYmEgbGEgcHJvcGllZGFkIFwiZGlzcGxheVwiIGFsIHZpc3VhbGl6YXIgZWwgZWxlbWVudG8uXHJcbiAgICAgICAgaWYgKHNob3cgJiYgZWwuc3R5bGUuZGlzcGxheSA9PT0gJ25vbmUnKSB7XHJcbiAgICAgICAgICAgIGVsLnN0eWxlLmRpc3BsYXkgPSAnJztcclxuICAgICAgICB9XHJcbiAgICAgICAgLy8gU2UgZnVlcnphIGVsIHJlZmxvdyBlbiBjdWFscXVpZXIgY2Fzby5cclxuICAgICAgICBlbC5vZmZzZXRXaWR0aCArIGVsLm9mZnNldEhlaWdodDtcclxuXHJcbiAgICAgICAgLy8gU2UgYcOxYWRlIG8gZWxpbWluYSBsYSBjbGFzZSBcImlzLWhpZGRlblwiLlxyXG4gICAgICAgIGVsLmNsYXNzTGlzdC50b2dnbGUoJ2lzLWhpZGRlbicsICFzaG93KTtcclxuXHJcbiAgICAgICAgLy8gU2kgc2UgZXN0w6EgdmlzdWFsaXphbmRvIGVsIGVsZW1lbnRvLCBzZSByZXN1ZWx2ZSBkaXJlY3RhbWVudGUgbGEgcHJvbWVzYS5cclxuICAgICAgICBpZiAoc2hvdykge1xyXG4gICAgICAgICAgICByZXNvbHZlKCk7XHJcbiAgICAgICAgICAgIHJldHVybjtcclxuICAgICAgICB9XHJcbiAgICAgICAgLy8gRW4gY2FzbyBkZSBvY3VsdGFjacOzbiwgc2UgZXNwZXJhIHF1ZSBmaW5hbGljZSBsYSB0cmFuc2ljacOzbi5cclxuICAgICAgICBjb25zdCBjcyA9IHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKGVsLCBvcHRpb25zLnBzZXVkbyk7XHJcbiAgICAgICAgY29uc3QgZG9uZSA9ICgpID0+IHtcclxuICAgICAgICAgICAgaWYgKG9wdGlvbnMucmVtb3ZlKSB7XHJcbiAgICAgICAgICAgICAgICBlbC5yZW1vdmUoKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBpZiAob3B0aW9ucy5kaXNwbGF5Tm9uZSA9PT0gdW5kZWZpbmVkIHx8IG9wdGlvbnMuZGlzcGxheU5vbmUpIHtcclxuICAgICAgICAgICAgICAgIGVsLnN0eWxlLmRpc3BsYXkgPSAnbm9uZSc7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgcmVzb2x2ZSgpO1xyXG4gICAgICAgIH07XHJcbiAgICAgICAgLy8gU2UgY29tcHJ1ZWJhIHNpIGxhIHRyYW5zaWNpw7NuIGFwbGljYSBzb2JyZSBsYSBwcm9waWVkYWQgXCJ2aXNpYmlsaXR5XCIgeSBzaSBlbCBlbGVtZW50byBlcyB2aXNpYmxlLCBlbiBjdXlvIFxyXG4gICAgICAgIC8vIGNhc28gc2UgZXNwZXJhIGVsIGV2ZW50byBcInRyYW5zaXRpb25lbmRcIi5cclxuICAgICAgICBpZiAoL1xcYihhbGx8dmlzaWJpbGl0eSlcXGIvaS50ZXN0KGNzLmdldFByb3BlcnR5VmFsdWUoJ3RyYW5zaXRpb24tcHJvcGVydHknKSkgJiZcclxuICAgICAgICAgICAgICAgIGNzLmdldFByb3BlcnR5VmFsdWUoJ3Zpc2liaWxpdHknKSA9PT0gJ3Zpc2libGUnKSB7XHJcbiAgICAgICAgICAgIG1hcC5zZXQoZWwsIGRvbmUpO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGRvbmUoKTtcclxuICAgICAgICB9XHJcbiAgICB9KTtcclxufTtcclxuXHJcbi8qKlxyXG4gKiBDaGVja3MgaWYgYW4gZWxlbWVudCBpcyB2aXNpYmxlIGJ5IHZlcmlmeWluZyB0aGUgYWJzZW5jZSBvZiB0aGUgXCJpcy1oaWRkZW5cIiBjbGFzcy5cclxuICogQHBhcmFtIHtFbGVtZW50fSBlbCBTcGVjaWZpZWQgZWxlbWVudC5cclxuICogQHJldHVybnMge2Jvb2xlYW59IFRydWUgaWYgdGhlIGVsZW1lbnQgaXMgdmlzaWJsZSwgZmFsc2Ugb3RoZXJ3aXNlLlxyXG4gKi9cclxudWkuaXNWaXNpYmxlID0gZnVuY3Rpb24gKGVsKSB7XHJcbiAgICByZXR1cm4gIWVsLmNsYXNzTGlzdC5jb250YWlucygnaXMtaGlkZGVuJyk7XHJcbn07XHJcblxyXG51aS50b2dnbGU7XG5cbmNvbnN0IGVhc2luZyA9IHtcclxuXHJcbiAgICBsaW5lYXI6IHQgPT4gdCxcclxuXHJcbiAgICBlYXNlSW46IHQgPT4gdCAqIHQgKiB0LFxyXG5cclxuICAgIGVhc2VPdXQ6IHQgPT4gMSAtIE1hdGgucG93KDEgLSB0LCAzKSxcclxuXHJcbiAgICBlYXNlSW5PdXQ6IHQgPT4gKFxyXG4gICAgICAgIHQgPCAwLjVcclxuICAgICAgICAgICAgPyA0ICogdCAqIHQgKiB0XHJcbiAgICAgICAgICAgIDogMSAtIE1hdGgucG93KC0yICogdCArIDIsIDMpIC8gMlxyXG4gICAgKVxyXG5cclxufTtcblxuLyoqXHJcbiAqIEFjdGl2ZSBzY3JvbGwgYW5pbWF0aW9ucy5cclxuICogQHR5cGUge1dlYWtNYXA8V2luZG93fEVsZW1lbnQsIHsgZnJhbWU6IG51bWJlciwgY2FuY2VsOiAoKSA9PiB2b2lkIH0+fVxyXG4gKi9cclxuY29uc3QgYWN0aXZlQW5pbWF0aW9ucyA9IG5ldyBXZWFrTWFwKCk7XHJcblxyXG4vKipcclxuICogU21vb3RobHkgc2Nyb2xscyBhbiBlbGVtZW50IHRvIHRoZSBzcGVjaWZpZWQgcG9zaXRpb24uIFdoZW4gdGhlIGZpcnN0IGFyZ3VtZW50IGlzIG9taXR0ZWQsIHRoZSB3aW5kb3cgb2JqZWN0IGlzIHVzZWQuXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR8T2JqZWN0fSBlbGVtZW50XHJcbiAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc11cclxuICogQHBhcmFtIHtudW1iZXJ8bnVsbH0gW29wdGlvbnMudG9wXVxyXG4gKiBAcGFyYW0ge251bWJlcnxudWxsfSBbb3B0aW9ucy5sZWZ0XVxyXG4gKiBAcGFyYW0ge251bWJlcn0gW29wdGlvbnMuZHVyYXRpb249MC4zNV1cclxuICogQHBhcmFtIHtzdHJpbmd8ZnVuY3Rpb24obnVtYmVyKTogbnVtYmVyfSBbb3B0aW9ucy5lYXNpbmc9J2Vhc2VPdXQnXVxyXG4gKiBAYXN5bmNcclxuICovXHJcbnVpLnNjcm9sbFRvID0gZnVuY3Rpb24gKGVsZW1lbnQsIG9wdGlvbnMpIHtcclxuICAgIGlmICghaXNTY3JvbGxhYmxlRWxlbWVudChlbGVtZW50KSkge1xyXG4gICAgICAgIG9wdGlvbnMgPSBlbGVtZW50IHx8IHt9O1xyXG4gICAgICAgIGVsZW1lbnQgPSB3aW5kb3c7XHJcbiAgICB9XHJcbiAgICBjb25zdCB7XHJcbiAgICAgICAgdG9wID0gbnVsbCxcclxuICAgICAgICBsZWZ0ID0gbnVsbCxcclxuICAgICAgICBkdXJhdGlvbiA9IDAuMzUsXHJcbiAgICAgICAgZWFzaW5nOiBlYXNpbmdPcCA9ICdlYXNlT3V0J1xyXG4gICAgfSA9IG9wdGlvbnM7XHJcblxyXG4gICAgY2FuY2VsU2Nyb2xsKGVsZW1lbnQpO1xyXG5cclxuICAgIGNvbnN0IGVhc2luZ0ZuID0gdHlwZW9mIGVhc2luZ09wID09PSAnZnVuY3Rpb24nID8gZWFzaW5nT3AgOiBlYXNpbmdbZWFzaW5nT3BdIHx8IGVhc2luZy5lYXNlT3V0O1xyXG5cclxuICAgIGNvbnN0IHN0YXJ0VG9wID0gZ2V0U2Nyb2xsVG9wKGVsZW1lbnQpO1xyXG4gICAgY29uc3Qgc3RhcnRMZWZ0ID0gZ2V0U2Nyb2xsTGVmdChlbGVtZW50KTtcclxuXHJcbiAgICBjb25zdCBlbmRUb3AgPSB0b3AgPz8gc3RhcnRUb3A7XHJcbiAgICBjb25zdCBlbmRMZWZ0ID0gbGVmdCA/PyBzdGFydExlZnQ7XHJcblxyXG4gICAgY29uc3QgZGVsdGFUb3AgPSBlbmRUb3AgLSBzdGFydFRvcDtcclxuICAgIGNvbnN0IGRlbHRhTGVmdCA9IGVuZExlZnQgLSBzdGFydExlZnQ7XHJcblxyXG4gICAgaWYgKGRlbHRhVG9wID09PSAwICYmIGRlbHRhTGVmdCA9PT0gMCkge1xyXG4gICAgICAgIHJldHVybiBQcm9taXNlLnJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICB9XHJcblxyXG4gICAgaWYgKGR1cmF0aW9uIDw9IDApIHtcclxuICAgICAgICBzZXRTY3JvbGwoZWxlbWVudCwgZW5kTGVmdCwgZW5kVG9wKTtcclxuICAgICAgICByZXR1cm4gUHJvbWlzZS5yZXNvbHZlKHsgY29tcGxldGVkOiB0cnVlIH0pO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHN0YXJ0VGltZSA9IHBlcmZvcm1hbmNlLm5vdygpO1xyXG5cclxuICAgIHJldHVybiBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHtcclxuICAgICAgICBjb25zdCBhbmltYXRpb24gPSB7XHJcbiAgICAgICAgICAgIGNhbmNlbDogKCkgPT4gcmVzb2x2ZSh7IGNvbXBsZXRlZDogZmFsc2UgfSlcclxuICAgICAgICB9O1xyXG4gICAgICAgIGFjdGl2ZUFuaW1hdGlvbnMuc2V0KGVsZW1lbnQsIGFuaW1hdGlvbik7XHJcblxyXG4gICAgICAgIGNvbnN0IHRpY2sgPSBub3cgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBwcm9ncmVzcyA9IE1hdGgubWluKChub3cgLSBzdGFydFRpbWUpIC8gKGR1cmF0aW9uICogMTAwMCksIDEpO1xyXG4gICAgICAgICAgICBjb25zdCB2YWx1ZSA9IGVhc2luZ0ZuKHByb2dyZXNzKTtcclxuICAgICAgICAgICAgc2V0U2Nyb2xsKGVsZW1lbnQsIHN0YXJ0TGVmdCArIGRlbHRhTGVmdCAqIHZhbHVlLCBzdGFydFRvcCArIGRlbHRhVG9wICogdmFsdWUpO1xyXG4gICAgICAgICAgICBpZiAocHJvZ3Jlc3MgPCAxKSB7XHJcbiAgICAgICAgICAgICAgICBhbmltYXRpb24uZnJhbWUgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGljayk7XHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICBhY3RpdmVBbmltYXRpb25zLmRlbGV0ZShlbGVtZW50KTtcclxuICAgICAgICAgICAgICAgIHJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9O1xyXG4gICAgICAgIGFuaW1hdGlvbi5mcmFtZSA9IHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTtcclxuICAgIH0pO1xyXG59O1xyXG5cclxuLyoqXHJcbiAqIENhbmNlbHMgdGhlIGN1cnJlbnQgc2Nyb2xsIGFuaW1hdGlvbiBmb3IgYW4gZWxlbWVudC5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKi9cclxuZnVuY3Rpb24gY2FuY2VsU2Nyb2xsKGVsZW1lbnQpIHtcclxuICAgIGNvbnN0IGFuaW1hdGlvbiA9IGFjdGl2ZUFuaW1hdGlvbnMuZ2V0KGVsZW1lbnQpO1xyXG4gICAgaWYgKCFhbmltYXRpb24pIHtcclxuICAgICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBjYW5jZWxBbmltYXRpb25GcmFtZShhbmltYXRpb24uZnJhbWUpO1xyXG4gICAgYWN0aXZlQW5pbWF0aW9ucy5kZWxldGUoZWxlbWVudCk7XHJcbiAgICBhbmltYXRpb24uY2FuY2VsKCk7XHJcbn1cclxuXHJcbi8qKlxyXG4gKiBSZXR1cm5zIHdoZXRoZXIgdGhlIHZhbHVlIGNhbiBiZSB1c2VkIGFzIGEgc2Nyb2xsIHRhcmdldC5cclxuICogQHBhcmFtIHsqfSB2YWx1ZVxyXG4gKiBAcmV0dXJucyB7Ym9vbGVhbn1cclxuICovXHJcbmZ1bmN0aW9uIGlzU2Nyb2xsYWJsZUVsZW1lbnQodmFsdWUpIHtcclxuICAgIHJldHVybiB2YWx1ZSA9PT0gd2luZG93IHx8ICh2YWx1ZSAmJiB0eXBlb2YgdmFsdWUuc2Nyb2xsVG9wID09PSAnbnVtYmVyJyAmJiB0eXBlb2YgdmFsdWUuc2Nyb2xsTGVmdCA9PT0gJ251bWJlcicpO1xyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgdGhlIGN1cnJlbnQgdmVydGljYWwgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEByZXR1cm5zIHtudW1iZXJ9XHJcbiAqL1xyXG5mdW5jdGlvbiBnZXRTY3JvbGxUb3AoZWxlbWVudCkge1xyXG4gICAgcmV0dXJuIGVsZW1lbnQgPT09IHdpbmRvdyA/IHdpbmRvdy5zY3JvbGxZIDogZWxlbWVudC5zY3JvbGxUb3A7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgY3VycmVudCBob3Jpem9udGFsIHNjcm9sbCBwb3NpdGlvbi5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudH0gZWxlbWVudFxyXG4gKiBAcmV0dXJucyB7bnVtYmVyfVxyXG4gKi9cclxuZnVuY3Rpb24gZ2V0U2Nyb2xsTGVmdChlbGVtZW50KSB7XHJcbiAgICByZXR1cm4gZWxlbWVudCA9PT0gd2luZG93ID8gd2luZG93LnNjcm9sbFggOiBlbGVtZW50LnNjcm9sbExlZnQ7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogU2V0cyB0aGUgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEBwYXJhbSB7bnVtYmVyfSBsZWZ0XHJcbiAqIEBwYXJhbSB7bnVtYmVyfSB0b3BcclxuICovXHJcbmZ1bmN0aW9uIHNldFNjcm9sbChlbGVtZW50LCBsZWZ0LCB0b3ApIHtcclxuICAgIGlmIChlbGVtZW50ID09PSB3aW5kb3cpIHtcclxuICAgICAgICB3aW5kb3cuc2Nyb2xsVG8oeyBsZWZ0LCB0b3AsIGJlaGF2aW9yOiAnYXV0bycgfSk7XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG4gICAgZWxlbWVudC5zY3JvbGxMZWZ0ID0gbGVmdDtcclxuICAgIGVsZW1lbnQuc2Nyb2xsVG9wID0gdG9wO1xyXG59XHJcblxyXG4vLyBFeHBvcnRcclxudWkuc2Nyb2xsVG87XG5cbi8vIFNlIGV4cG9uZSBsYSBpbnRlcmZheiBnbG9iYWwgXCJ1aVwiIGVuIGVsIGNvbnRleHRvIGRlbCBvYmpldG8gXCJ3aW5kb3dcIiBzaSBubyBleGlzdGUgcHJldmlhbWVudGUuXHJcbmlmICh3aW5kb3cgJiYgIXdpbmRvdy51aSkge1xyXG4gICAgd2luZG93LnVpID0gdWk7XHJcbn1cblxuZXhwb3J0IHsgdWkgYXMgZGVmYXVsdCB9O1xuLy8jIHNvdXJjZU1hcHBpbmdVUkw9ZGF0YTphcHBsaWNhdGlvbi9qc29uO2NoYXJzZXQ9dXRmLTg7YmFzZTY0LGV5SjJaWEp6YVc5dUlqb3pMQ0ptYVd4bElqb2lkV2t0YTJsMExtMXFjeUlzSW5OdmRYSmpaWE1pT2xzaUxpNHZZMjl5WlM1cWN5SXNJaTR1TDJGa1pDMXZibk12ZEc5bloyeGxMbXB6SWl3aUxpNHZkWFJwYkM5bFlYTnBibWN1YW5NaUxDSXVMaTloWkdRdGIyNXpMM05qY205c2JDMTBieTVxY3lJc0lpNHVMMmx1WkdWNExtcHpJbDBzSW5OdmRYSmpaWE5EYjI1MFpXNTBJanBiSW1WNGNHOXlkQ0JrWldaaGRXeDBJSHRjY2x4dVhISmNiaUFnSUNBdktpcGNjbHh1SUNBZ0lDQXFJRVp2Y21ObGN5QmhJSE41Ym1Ob2NtOXViM1Z6SUhKbFpteHZkeUJtYjNJZ2RHaGxJSE53WldOcFptbGxaQ0JsYkdWdFpXNTBjeTVjY2x4dUlDQWdJQ0FxSUVCd1lYSmhiU0I3TGk0dVJXeGxiV1Z1ZEgwZ1pXeGxiV1Z1ZEhNZ1JXeGxiV1Z1ZEhNZ2QyaHZjMlVnYkdGNWIzVjBJSE5vYjNWc1pDQmlaU0JtYkhWemFHVmtMbHh5WEc0Z0lDQWdJQ292WEhKY2JpQWdJQ0J5Wldac2IzYzZJR1oxYm1OMGFXOXVLQzR1TG1Wc1pXMWxiblJ6S1NCN1hISmNiaUFnSUNBZ0lDQWdabTl5SUNoamIyNXpkQ0JsYkNCdlppQmxiR1Z0Wlc1MGN5a2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQjJiMmxrSUNobGJDNXZabVp6WlhSWGFXUjBhQ0FySUdWc0xtOW1abk5sZEVobGFXZG9kQ2s3WEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzRnSUNBZ2ZWeHlYRzVjY2x4dWZUc2lMQ0pwYlhCdmNuUWdkV2tnWm5KdmJTQW5MaTR2WTI5eVpTYzdYSEpjYmx4eVhHNHZLaXBjY2x4dUlDb2dUV0Z3WVNCa1pTQmxiR1Z0Wlc1MGIzTWdaVzRnYjJOMWJIUmhZMm5EczI0Z2VTQmxiaUJsYzNCbGNtRWdaR1VnY21WamFXSnBjaUJsYkNCbGRtVnVkRzhnWENKMGNtRnVjMmwwYVc5dVpXNWtYQ0lnYzI5aWNtVWdiR0VnY0hKdmNHbGxaR0ZrSUZ3aWRtbHphV0pwYkdsMGVWd2lMbHh5WEc0Z0tpQkFkSGx3WlNCN1YyVmhhMDFoY0R4RmJHVnRaVzUwTENCbWRXNWpkR2x2Ymo1OVhISmNiaUFxSUVCamIyNXpkRnh5WEc0Z0tpOWNjbHh1WTI5dWMzUWdiV0Z3SUQwZ2JtVjNJRmRsWVd0TllYQW9LVHRjY2x4dVhISmNiaThxS2x4eVhHNGdLaUJEYjIxd2NuVmxZbUVnYzJrZ1ptbHVZV3hwZW1GeUlHeGhJSFJ5WVc1emFXTnB3N051SUhacGJtTjFiR0ZrWVNCaGJDQmxiR1Z0Wlc1MGJ5QmxjM0JsWTJsbWFXTmhaRzhnWlc0Z1pXd2daWFpsYm5SdklGd2lkSEpoYm5OcGRHbHZibVZ1WkZ3aUxseHlYRzRnS2lCQWNHRnlZVzBnZTFSeVlXNXphWFJwYjI1RmRtVnVkSDBnWlhabGJuUWdSWFpsYm5SdklHUmxJSFJ5WVc1emFXTnB3N051SUhKbFkybGlhV1J2TGx4eVhHNGdLaTljY2x4dVpHOWpkVzFsYm5RdVlXUmtSWFpsYm5STWFYTjBaVzVsY2lnbmRISmhibk5wZEdsdmJtVnVaQ2NzSUdWMlpXNTBJRDArSUh0Y2NseHVJQ0FnSUdOdmJuTjBJR1J2Ym1VZ1BTQnRZWEF1WjJWMEtHVjJaVzUwTG5SaGNtZGxkQ2s3WEhKY2JpQWdJQ0JwWmlBb1pHOXVaU0FtSmlCbGRtVnVkQzV3Y205d1pYSjBlVTVoYldVZ1BUMDlJQ2QyYVhOcFltbHNhWFI1SnlrZ2UxeHlYRzRnSUNBZ0lDQWdJRzFoY0M1a1pXeGxkR1VvWlhabGJuUXVkR0Z5WjJWMEtUdGNjbHh1SUNBZ0lDQWdJQ0JrYjI1bEtDazdYSEpjYmlBZ0lDQjlYSEpjYm4wc0lIUnlkV1VwTzF4eVhHNWNjbHh1WEhKY2JpOHFLbHh5WEc0Z0tpQlNaWFIxY201eklIUm9aU0J1WVcxbElHOW1JSFJvWlNCMGNtRnVjMmwwYVc5dUlHVm1abVZqZENCaGNIQnNhV1ZrSUhSdklHRnVJR1ZzWlcxbGJuUWdZbmtnWlhoMGNtRmpkR2x1WnlCMGFHVWdibUZ0WlNCbWNtOXRJSFJvWlNCbWFYSnpkQ0JqYkdGemN5QjNhWFJvSUhSb1pTQmNjbHh1SUNvZ1hDSm1lQzFjSWlCd2NtVm1hWGd1WEhKY2JpQXFJRUJ3WVhKaGJTQjdSV3hsYldWdWRIMGdaV3dnVTNCbFkybG1hV1ZrSUdWc1pXMWxiblF1SUZ4eVhHNGdLaUJBY21WMGRYSnVJSHR6ZEhKcGJtZDhiblZzYkgwZ1ZHaGxJRzVoYldVZ2IyWWdkR2hsSUhSeVlXNXphWFJwYjI0Z1pXWm1aV04wSUc5eUlHNTFiR3dnYVdZZ2JtOGdaV1ptWldOMElHbHpJR0Z3Y0d4cFpXUXVYSEpjYmlBcUwxeHlYRzVtZFc1amRHbHZiaUJsWm1abFkzUk9ZVzFsS0dWc0tTQjdYSEpjYmlBZ0lDQm1iM0lnS0dOdmJuTjBJRzVoYldVZ2IyWWdaV3d1WTJ4aGMzTk1hWE4wS1NCN1hISmNiaUFnSUNBZ0lDQWdhV1lnS0c1aGJXVXVjM1JoY25SelYybDBhQ2duWm5ndEp5a2dKaVlnSVc1aGJXVXVjM1JoY25SelYybDBhQ2duWm5ndExTY3BLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSEpsZEhWeWJpQnVZVzFsTG5Oc2FXTmxLRE1wTzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lIMWNjbHh1SUNBZ0lISmxkSFZ5YmlCdWRXeHNPMXh5WEc1OVhISmNibHh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRlJ2WjJkc1pTQjJhWE5wWW1sc2FYUjVJRzltSUdGdUlHVnNaVzFsYm5RZ1lua2dZV1JrYVc1bklHOXlJSEpsYlc5MmFXNW5JSFJvWlNCY0ltbHpMV2hwWkdSbGJsd2lJR05zWVhOekxseHlYRzRnS2lCQWNHRnlZVzBnZTBWc1pXMWxiblI5SUdWc0lFRnVJR1ZzWlcxbGJuUXVYSEpjYmlBcUlFQndZWEpoYlNCN1ltOXZiR1ZoYm54UFltcGxZM1I5SUZ0emFHOTNYU0JKYm1ScFkyRjBaWE1nZDJobGRHaGxjaUIwYnlCemFHOTNJRzl5SUdocFpHVWdkR2hsSUdWc1pXMWxiblF1SUVsbUlHNXZkQ0J6Y0dWamFXWnBaV1FzSUhSb1pTQjJhWE5wWW1sc2FYUjVJR2x6WEhKY2JpQXFJSE4zYVhSamFHVmtMaUJKYm5OMFpXRmtMQ0IwYUdVZ1ptOXNiRzkzYVc1bklHOXdkR2x2Ym5NZ1kyRnVJR0psSUhOd1pXTnBabWxsWkM1Y2NseHVJQ29nUUhCaGNtRnRJSHRQWW1wbFkzUjlJRnR2Y0hScGIyNXpYU0JQY0hScGIyNXpMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UySnZiMnhsWVc1OUlGdHZjSFJwYjI1ekxuTm9iM2RkSUVsdVpHbGpZWFJsY3lCM2FHVjBhR1Z5SUhSdklITm9iM2NnYjNJZ2FHbGtaU0IwYUdVZ1pXeGxiV1Z1ZEM1Y2NseHVJQ29nUUhCaGNtRnRJSHR6ZEhKcGJtZDlJRnR2Y0hScGIyNXpMblJ5WVc1emFYUnBiMjVkSUZSeVlXNXphWFJwYjI0Z1pXWm1aV04wSUhSdklHRndjR3g1SUhSdklIUm9aU0JsYkdWdFpXNTBMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UyNTFiV0psY24wZ1cyOXdkR2x2Ym5NdVpIVnlZWFJwYjI1ZElFUjFjbUYwYVc5dUlHOW1JSFJvWlNCMGNtRnVjMmwwYVc5dUlHbHVJSE5sWTI5dVpITXVYSEpjYmlBcUlFQndZWEpoYlNCN1ltOXZiR1ZoYm4wZ1cyOXdkR2x2Ym5NdWNtVjJaWEp6WlYwZ1NXNWthV05oZEdWeklIZG9aWFJvWlhJZ2RHOGdZWEJ3YkhrZ2RHaGxJSEpsZG1WeWMyVWdiVzlrYVdacFpYSWdkRzhnZEdobElIUnlZVzV6YVhScGIyNHVYSEpjYmlBcUlFQndZWEpoYlNCN1ltOXZiR1ZoYm4wZ1cyOXdkR2x2Ym5NdWNtVnRiM1psWFNCSmJtUnBZMkYwWlhNZ2QyaGxkR2hsY2lCMGJ5QnlaVzF2ZG1VZ2RHaGxJR1ZzWlcxbGJuUWdabkp2YlNCMGFHVWdSRTlOSUhkb1pXNGdhR2xrYVc1bkxseHlYRzRnS2lCQWNHRnlZVzBnZTNOMGNtbHVaMzBnVzI5d2RHbHZibk11Y0hObGRXUnZYU0JRYzJWMVpHOHRaV3hsYldWdWRDQjFjMlZrSUhSdklHTm9aV05ySUhSb1pTQjBjbUZ1YzJsMGFXOXVMQ0J6ZFdOb0lHRnpJRndpT2pwaVpXWnZjbVZjSWlCdmNpQmNJam82WVdaMFpYSmNJaTVjY2x4dUlDb2dRSEJoY21GdElIdGliMjlzWldGdWZTQmJiM0IwYVc5dWN5NWthWE53YkdGNVRtOXVaVDEwY25WbFhTQkpibVJwWTJGMFpYTWdkMmhsZEdobGNpQjBieUJ6WlhRZ1pHbHpjR3hoZVNCMGJ5QmNJbTV2Ym1WY0lpQjNhR1Z1SUdocFpHbHVaeTVjY2x4dUlDb2dRR0Z6ZVc1alhISmNiaUFxTDF4eVhHNTFhUzUwYjJkbmJHVWdQU0JtZFc1amRHbHZiaUFvWld3c0lITm9iM2NzSUc5d2RHbHZibk1wSUh0Y2NseHVJQ0FnSUhKbGRIVnliaUJ1WlhjZ1VISnZiV2x6WlNoeVpYTnZiSFpsSUQwK0lIdGNjbHh1SUNBZ0lDQWdJQ0F2THlCVWNtRjBZVzFwWlc1MGJ5QmtaU0J3WVhMRG9XMWxkSEp2Y3k1Y2NseHVJQ0FnSUNBZ0lDQnBaaUFvZEhsd1pXOW1JSE5vYjNjZ1BUMDlJQ2R2WW1wbFkzUW5JQ1ltSUhOb2IzY2dJVDA5SUc1MWJHd3BJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdiM0IwYVc5dWN5QTlJSE5vYjNjN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhOb2IzY2dQU0J2Y0hScGIyNXpMbk5vYjNjN1hISmNiaUFnSUNBZ0lDQWdmU0JsYkhObElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2IzQjBhVzl1Y3lBOUlHOXdkR2x2Ym5NZ2ZId2dlMzA3WEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzVjY2x4dUlDQWdJQ0FnSUNBdkx5QlRaU0JqYjIxd2NuVmxZbUVnYzJrZ1pXd2daV3hsYldWdWRHOGdaWE4wdzZFZ2IyTjFiSFJ2SUc4Z2JtOHVYSEpjYmlBZ0lDQWdJQ0FnWTI5dWMzUWdhWE5JYVdSa1pXNGdQU0JsYkM1amJHRnpjMHhwYzNRdVkyOXVkR0ZwYm5Nb0oybHpMV2hwWkdSbGJpY3BPMXh5WEc0Z0lDQWdJQ0FnSUdsbUlDaHphRzkzSUQwOVBTQnVkV3hzSUh4OElITm9iM2NnUFQwOUlIVnVaR1ZtYVc1bFpDa2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnphRzkzSUQwZ2FYTklhV1JrWlc0N1hISmNiaUFnSUNBZ0lDQWdmU0JsYkhObElHbG1JQ2h6YUc5M0lEMDlQU0FoYVhOSWFXUmtaVzRwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnY21WemIyeDJaU2dwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0J5WlhSMWNtNDdYSEpjYmlBZ0lDQWdJQ0FnZlZ4eVhHNWNjbHh1SUNBZ0lDQWdJQ0F2THlCVGFTQmxiQ0JsYkdWdFpXNTBieUJsYzNURG9TQmxiaUJsYzNCbGNtRWdaR1VnY21WamFXSnBjaUJsYkNCbGRtVnVkRzhnWENKMGNtRnVjMmwwYVc5dVpXNWtYQ0lnYzJVZ1pXeHBiV2x1WVNCc1lTQmxiblJ5WVdSaElHTnZjbkpsYzNCdmJtUnBaVzUwWlM1Y2NseHVJQ0FnSUNBZ0lDQnRZWEF1WkdWc1pYUmxLR1ZzS1R0Y2NseHVYSEpjYmlBZ0lDQWdJQ0FnTHk4Z1UyVWdaWFpoYk1PNllTQnNZU0IwY21GdWMybGphY096YmlCaElISmxZV3hwZW1GeUlHVnpjR1ZqYVdacFkyRmtZU0JsYmlCdmNHTnBiMjVsY3lCdklHMWxaR2xoYm5SbElHeGhJR05zWVhObElHUmxJR1ZtWldOMGJ5QmhjR3hwWTJGa1lTNWNjbHh1SUNBZ0lDQWdJQ0JqYjI1emRDQmxabVpsWTNRZ1BTQmxabVpsWTNST1lXMWxLR1ZzS1R0Y2NseHVJQ0FnSUNBZ0lDQmpiMjV6ZENCMGNtRnVjMmwwYVc5dUlEMGdiM0IwYVc5dWN5NTBjbUZ1YzJsMGFXOXVJSHg4SUdWbVptVmpkRHRjY2x4dUlDQWdJQ0FnSUNCcFppQW9kSEpoYm5OcGRHbHZiaUFoUFQwZ1pXWm1aV04wS1NCN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUdsbUlDaGxabVpsWTNRcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ0lDQWdJR1ZzTG1Oc1lYTnpUR2x6ZEM1eVpXMXZkbVVvWUdaNExTUjdaV1ptWldOMGZXQXBPMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQjlYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lHbG1JQ2doV3lkdWIyNWxKeXdnSjJOMWMzUnZiU2RkTG1sdVkyeDFaR1Z6S0hSeVlXNXphWFJwYjI0cEtTQjdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lDQWdJQ0JsYkM1amJHRnpjMHhwYzNRdVlXUmtLR0JtZUMwa2UzUnlZVzV6YVhScGIyNTlZQ2s3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJQ0FnSUNCOVhISmNiaUFnSUNBZ0lDQWdhV1lnS0c5d2RHbHZibk11WkhWeVlYUnBiMjRwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnWld3dWMzUjViR1V1ZEhKaGJuTnBkR2x2YmtSMWNtRjBhVzl1SUQwZ1lDUjdiM0IwYVc5dWN5NWtkWEpoZEdsdmJuMXpZRHRjY2x4dUlDQWdJQ0FnSUNCOVhISmNiaUFnSUNBZ0lDQWdaV3d1WTJ4aGMzTk1hWE4wTG5SdloyZHNaU2duWm5ndExYSmxkbVZ5YzJVbkxDQWhJVzl3ZEdsdmJuTXVjbVYyWlhKelpTazdYSEpjYmx4eVhHNGdJQ0FnSUNBZ0lDOHZJRk5sSUdOdmJYQnlkV1ZpWVNCc1lTQndjbTl3YVdWa1lXUWdYQ0prYVhOd2JHRjVYQ0lnWVd3Z2RtbHpkV0ZzYVhwaGNpQmxiQ0JsYkdWdFpXNTBieTVjY2x4dUlDQWdJQ0FnSUNCcFppQW9jMmh2ZHlBbUppQmxiQzV6ZEhsc1pTNWthWE53YkdGNUlEMDlQU0FuYm05dVpTY3BJSHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdaV3d1YzNSNWJHVXVaR2x6Y0d4aGVTQTlJQ2NuTzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lDQWdJQ0F2THlCVFpTQm1kV1Z5ZW1FZ1pXd2djbVZtYkc5M0lHVnVJR04xWVd4eGRXbGxjaUJqWVhOdkxseHlYRzRnSUNBZ0lDQWdJR1ZzTG05bVpuTmxkRmRwWkhSb0lDc2daV3d1YjJabWMyVjBTR1ZwWjJoME8xeHlYRzVjY2x4dUlDQWdJQ0FnSUNBdkx5QlRaU0JodzdGaFpHVWdieUJsYkdsdGFXNWhJR3hoSUdOc1lYTmxJRndpYVhNdGFHbGtaR1Z1WENJdVhISmNiaUFnSUNBZ0lDQWdaV3d1WTJ4aGMzTk1hWE4wTG5SdloyZHNaU2duYVhNdGFHbGtaR1Z1Snl3Z0lYTm9iM2NwTzF4eVhHNWNjbHh1SUNBZ0lDQWdJQ0F2THlCVGFTQnpaU0JsYzNURG9TQjJhWE4xWVd4cGVtRnVaRzhnWld3Z1pXeGxiV1Z1ZEc4c0lITmxJSEpsYzNWbGJIWmxJR1JwY21WamRHRnRaVzUwWlNCc1lTQndjbTl0WlhOaExseHlYRzRnSUNBZ0lDQWdJR2xtSUNoemFHOTNLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSEpsYzI5c2RtVW9LVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdjbVYwZFhKdU8xeHlYRzRnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJQ0FnSUNBdkx5QkZiaUJqWVhOdklHUmxJRzlqZFd4MFlXTnB3N051TENCelpTQmxjM0JsY21FZ2NYVmxJR1pwYm1Gc2FXTmxJR3hoSUhSeVlXNXphV05wdzdOdUxseHlYRzRnSUNBZ0lDQWdJR052Ym5OMElHTnpJRDBnZDJsdVpHOTNMbWRsZEVOdmJYQjFkR1ZrVTNSNWJHVW9aV3dzSUc5d2RHbHZibk11Y0hObGRXUnZLVHRjY2x4dUlDQWdJQ0FnSUNCamIyNXpkQ0JrYjI1bElEMGdLQ2tnUFQ0Z2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCcFppQW9iM0IwYVc5dWN5NXlaVzF2ZG1VcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ0lDQWdJR1ZzTG5KbGJXOTJaU2dwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0I5WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJR2xtSUNodmNIUnBiMjV6TG1ScGMzQnNZWGxPYjI1bElEMDlQU0IxYm1SbFptbHVaV1FnZkh3Z2IzQjBhVzl1Y3k1a2FYTndiR0Y1VG05dVpTa2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWld3dWMzUjViR1V1WkdsemNHeGhlU0E5SUNkdWIyNWxKenRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdmVnh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnlaWE52YkhabEtDazdYSEpjYmlBZ0lDQWdJQ0FnZlR0Y2NseHVJQ0FnSUNBZ0lDQXZMeUJUWlNCamIyMXdjblZsWW1FZ2Mya2diR0VnZEhKaGJuTnBZMm5EczI0Z1lYQnNhV05oSUhOdlluSmxJR3hoSUhCeWIzQnBaV1JoWkNCY0luWnBjMmxpYVd4cGRIbGNJaUI1SUhOcElHVnNJR1ZzWlcxbGJuUnZJR1Z6SUhacGMybGliR1VzSUdWdUlHTjFlVzhnWEhKY2JpQWdJQ0FnSUNBZ0x5OGdZMkZ6YnlCelpTQmxjM0JsY21FZ1pXd2daWFpsYm5SdklGd2lkSEpoYm5OcGRHbHZibVZ1WkZ3aUxseHlYRzRnSUNBZ0lDQWdJR2xtSUNndlhGeGlLR0ZzYkh4MmFYTnBZbWxzYVhSNUtWeGNZaTlwTG5SbGMzUW9ZM011WjJWMFVISnZjR1Z5ZEhsV1lXeDFaU2duZEhKaGJuTnBkR2x2Ymkxd2NtOXdaWEowZVNjcEtTQW1KbHh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWTNNdVoyVjBVSEp2Y0dWeWRIbFdZV3gxWlNnbmRtbHphV0pwYkdsMGVTY3BJRDA5UFNBbmRtbHphV0pzWlNjcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2JXRndMbk5sZENobGJDd2daRzl1WlNrN1hISmNiaUFnSUNBZ0lDQWdmU0JsYkhObElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ1pHOXVaU2dwTzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lIMHBPMXh5WEc1OU8xeHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlFTm9aV05yY3lCcFppQmhiaUJsYkdWdFpXNTBJR2x6SUhacGMybGliR1VnWW5rZ2RtVnlhV1o1YVc1bklIUm9aU0JoWW5ObGJtTmxJRzltSUhSb1pTQmNJbWx6TFdocFpHUmxibHdpSUdOc1lYTnpMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UwVnNaVzFsYm5SOUlHVnNJRk53WldOcFptbGxaQ0JsYkdWdFpXNTBMbHh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdZbTl2YkdWaGJuMGdWSEoxWlNCcFppQjBhR1VnWld4bGJXVnVkQ0JwY3lCMmFYTnBZbXhsTENCbVlXeHpaU0J2ZEdobGNuZHBjMlV1WEhKY2JpQXFMMXh5WEc1MWFTNXBjMVpwYzJsaWJHVWdQU0JtZFc1amRHbHZiaUFvWld3cElIdGNjbHh1SUNBZ0lISmxkSFZ5YmlBaFpXd3VZMnhoYzNOTWFYTjBMbU52Ym5SaGFXNXpLQ2RwY3kxb2FXUmtaVzRuS1R0Y2NseHVmVnh5WEc1Y2NseHVaWGh3YjNKMElHUmxabUYxYkhRZ2RXa3VkRzluWjJ4bE95SXNJbU52Ym5OMElHVmhjMmx1WnlBOUlIdGNjbHh1WEhKY2JpQWdJQ0JzYVc1bFlYSTZJSFFnUFQ0Z2RDeGNjbHh1WEhKY2JpQWdJQ0JsWVhObFNXNDZJSFFnUFQ0Z2RDQXFJSFFnS2lCMExGeHlYRzVjY2x4dUlDQWdJR1ZoYzJWUGRYUTZJSFFnUFQ0Z01TQXRJRTFoZEdndWNHOTNLREVnTFNCMExDQXpLU3hjY2x4dVhISmNiaUFnSUNCbFlYTmxTVzVQZFhRNklIUWdQVDRnS0Z4eVhHNGdJQ0FnSUNBZ0lIUWdQQ0F3TGpWY2NseHVJQ0FnSUNBZ0lDQWdJQ0FnUHlBMElDb2dkQ0FxSUhRZ0tpQjBYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lEb2dNU0F0SUUxaGRHZ3VjRzkzS0MweUlDb2dkQ0FySURJc0lETXBJQzhnTWx4eVhHNGdJQ0FnS1Z4eVhHNWNjbHh1ZlR0Y2NseHVYSEpjYm1WNGNHOXlkQ0JrWldaaGRXeDBJR1ZoYzJsdVp6dGNjbHh1SWl3aWFXMXdiM0owSUhWcElHWnliMjBnSnk0dUwyTnZjbVVuTzF4eVhHNXBiWEJ2Y25RZ1pXRnphVzVuSUdaeWIyMGdKeTR1TDNWMGFXd3ZaV0Z6YVc1bkxtcHpKenRjY2x4dVhISmNiaThxS2x4eVhHNGdLaUJCWTNScGRtVWdjMk55YjJ4c0lHRnVhVzFoZEdsdmJuTXVYSEpjYmlBcUlFQjBlWEJsSUh0WFpXRnJUV0Z3UEZkcGJtUnZkM3hGYkdWdFpXNTBMQ0I3SUdaeVlXMWxPaUJ1ZFcxaVpYSXNJR05oYm1ObGJEb2dLQ2tnUFQ0Z2RtOXBaQ0I5UG4xY2NseHVJQ292WEhKY2JtTnZibk4wSUdGamRHbDJaVUZ1YVcxaGRHbHZibk1nUFNCdVpYY2dWMlZoYTAxaGNDZ3BPMXh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRk50YjI5MGFHeDVJSE5qY205c2JITWdZVzRnWld4bGJXVnVkQ0IwYnlCMGFHVWdjM0JsWTJsbWFXVmtJSEJ2YzJsMGFXOXVMaUJYYUdWdUlIUm9aU0JtYVhKemRDQmhjbWQxYldWdWRDQnBjeUJ2YldsMGRHVmtMQ0IwYUdVZ2QybHVaRzkzSUc5aWFtVmpkQ0JwY3lCMWMyVmtMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZkU5aWFtVmpkSDBnWld4bGJXVnVkRnh5WEc0Z0tpQkFjR0Z5WVcwZ2UwOWlhbVZqZEgwZ1cyOXdkR2x2Ym5OZFhISmNiaUFxSUVCd1lYSmhiU0I3Ym5WdFltVnlmRzUxYkd4OUlGdHZjSFJwYjI1ekxuUnZjRjFjY2x4dUlDb2dRSEJoY21GdElIdHVkVzFpWlhKOGJuVnNiSDBnVzI5d2RHbHZibk11YkdWbWRGMWNjbHh1SUNvZ1FIQmhjbUZ0SUh0dWRXMWlaWEo5SUZ0dmNIUnBiMjV6TG1SMWNtRjBhVzl1UFRBdU16VmRYSEpjYmlBcUlFQndZWEpoYlNCN2MzUnlhVzVuZkdaMWJtTjBhVzl1S0c1MWJXSmxjaWs2SUc1MWJXSmxjbjBnVzI5d2RHbHZibk11WldGemFXNW5QU2RsWVhObFQzVjBKMTFjY2x4dUlDb2dRR0Z6ZVc1alhISmNiaUFxTDF4eVhHNTFhUzV6WTNKdmJHeFVieUE5SUdaMWJtTjBhVzl1SUNobGJHVnRaVzUwTENCdmNIUnBiMjV6S1NCN1hISmNiaUFnSUNCcFppQW9JV2x6VTJOeWIyeHNZV0pzWlVWc1pXMWxiblFvWld4bGJXVnVkQ2twSUh0Y2NseHVJQ0FnSUNBZ0lDQnZjSFJwYjI1eklEMGdaV3hsYldWdWRDQjhmQ0I3ZlR0Y2NseHVJQ0FnSUNBZ0lDQmxiR1Z0Wlc1MElEMGdkMmx1Wkc5M08xeHlYRzRnSUNBZ2ZWeHlYRzRnSUNBZ1kyOXVjM1FnZTF4eVhHNGdJQ0FnSUNBZ0lIUnZjQ0E5SUc1MWJHd3NYSEpjYmlBZ0lDQWdJQ0FnYkdWbWRDQTlJRzUxYkd3c1hISmNiaUFnSUNBZ0lDQWdaSFZ5WVhScGIyNGdQU0F3TGpNMUxGeHlYRzRnSUNBZ0lDQWdJR1ZoYzJsdVp6b2daV0Z6YVc1blQzQWdQU0FuWldGelpVOTFkQ2RjY2x4dUlDQWdJSDBnUFNCdmNIUnBiMjV6TzF4eVhHNWNjbHh1SUNBZ0lHTmhibU5sYkZOamNtOXNiQ2hsYkdWdFpXNTBLVHRjY2x4dVhISmNiaUFnSUNCamIyNXpkQ0JsWVhOcGJtZEdiaUE5SUhSNWNHVnZaaUJsWVhOcGJtZFBjQ0E5UFQwZ0oyWjFibU4wYVc5dUp5QS9JR1ZoYzJsdVowOXdJRG9nWldGemFXNW5XMlZoYzJsdVowOXdYU0I4ZkNCbFlYTnBibWN1WldGelpVOTFkRHRjY2x4dVhISmNiaUFnSUNCamIyNXpkQ0J6ZEdGeWRGUnZjQ0E5SUdkbGRGTmpjbTlzYkZSdmNDaGxiR1Z0Wlc1MEtUdGNjbHh1SUNBZ0lHTnZibk4wSUhOMFlYSjBUR1ZtZENBOUlHZGxkRk5qY205c2JFeGxablFvWld4bGJXVnVkQ2s3WEhKY2JseHlYRzRnSUNBZ1kyOXVjM1FnWlc1a1ZHOXdJRDBnZEc5d0lEOC9JSE4wWVhKMFZHOXdPMXh5WEc0Z0lDQWdZMjl1YzNRZ1pXNWtUR1ZtZENBOUlHeGxablFnUHo4Z2MzUmhjblJNWldaME8xeHlYRzVjY2x4dUlDQWdJR052Ym5OMElHUmxiSFJoVkc5d0lEMGdaVzVrVkc5d0lDMGdjM1JoY25SVWIzQTdYSEpjYmlBZ0lDQmpiMjV6ZENCa1pXeDBZVXhsWm5RZ1BTQmxibVJNWldaMElDMGdjM1JoY25STVpXWjBPMXh5WEc1Y2NseHVJQ0FnSUdsbUlDaGtaV3gwWVZSdmNDQTlQVDBnTUNBbUppQmtaV3gwWVV4bFpuUWdQVDA5SURBcElIdGNjbHh1SUNBZ0lDQWdJQ0J5WlhSMWNtNGdVSEp2YldselpTNXlaWE52YkhabEtIc2dZMjl0Y0d4bGRHVmtPaUIwY25WbElIMHBPMXh5WEc0Z0lDQWdmVnh5WEc1Y2NseHVJQ0FnSUdsbUlDaGtkWEpoZEdsdmJpQThQU0F3S1NCN1hISmNiaUFnSUNBZ0lDQWdjMlYwVTJOeWIyeHNLR1ZzWlcxbGJuUXNJR1Z1WkV4bFpuUXNJR1Z1WkZSdmNDazdYSEpjYmlBZ0lDQWdJQ0FnY21WMGRYSnVJRkJ5YjIxcGMyVXVjbVZ6YjJ4MlpTaDdJR052YlhCc1pYUmxaRG9nZEhKMVpTQjlLVHRjY2x4dUlDQWdJSDFjY2x4dVhISmNiaUFnSUNCamIyNXpkQ0J6ZEdGeWRGUnBiV1VnUFNCd1pYSm1iM0p0WVc1alpTNXViM2NvS1R0Y2NseHVYSEpjYmlBZ0lDQnlaWFIxY200Z2JtVjNJRkJ5YjIxcGMyVW9jbVZ6YjJ4MlpTQTlQaUI3WEhKY2JpQWdJQ0FnSUNBZ1kyOXVjM1FnWVc1cGJXRjBhVzl1SUQwZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCallXNWpaV3c2SUNncElEMCtJSEpsYzI5c2RtVW9leUJqYjIxd2JHVjBaV1E2SUdaaGJITmxJSDBwWEhKY2JpQWdJQ0FnSUNBZ2ZUdGNjbHh1SUNBZ0lDQWdJQ0JoWTNScGRtVkJibWx0WVhScGIyNXpMbk5sZENobGJHVnRaVzUwTENCaGJtbHRZWFJwYjI0cE8xeHlYRzVjY2x4dUlDQWdJQ0FnSUNCamIyNXpkQ0IwYVdOcklEMGdibTkzSUQwK0lIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ1kyOXVjM1FnY0hKdlozSmxjM01nUFNCTllYUm9MbTFwYmlnb2JtOTNJQzBnYzNSaGNuUlVhVzFsS1NBdklDaGtkWEpoZEdsdmJpQXFJREV3TURBcExDQXhLVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdZMjl1YzNRZ2RtRnNkV1VnUFNCbFlYTnBibWRHYmlod2NtOW5jbVZ6Y3lrN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUhObGRGTmpjbTlzYkNobGJHVnRaVzUwTENCemRHRnlkRXhsWm5RZ0t5QmtaV3gwWVV4bFpuUWdLaUIyWVd4MVpTd2djM1JoY25SVWIzQWdLeUJrWld4MFlWUnZjQ0FxSUhaaGJIVmxLVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdhV1lnS0hCeWIyZHlaWE56SUR3Z01Ta2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWVc1cGJXRjBhVzl1TG1aeVlXMWxJRDBnY21WeGRXVnpkRUZ1YVcxaGRHbHZia1p5WVcxbEtIUnBZMnNwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0I5SUdWc2MyVWdlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWVdOMGFYWmxRVzVwYldGMGFXOXVjeTVrWld4bGRHVW9aV3hsYldWdWRDazdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lDQWdJQ0J5WlhOdmJIWmxLSHNnWTI5dGNHeGxkR1ZrT2lCMGNuVmxJSDBwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0I5WEhKY2JpQWdJQ0FnSUNBZ2ZUdGNjbHh1SUNBZ0lDQWdJQ0JoYm1sdFlYUnBiMjR1Wm5KaGJXVWdQU0J5WlhGMVpYTjBRVzVwYldGMGFXOXVSbkpoYldVb2RHbGpheWs3WEhKY2JpQWdJQ0I5S1R0Y2NseHVmVnh5WEc1Y2NseHVMeW9xWEhKY2JpQXFJRU5oYm1ObGJITWdkR2hsSUdOMWNuSmxiblFnYzJOeWIyeHNJR0Z1YVcxaGRHbHZiaUJtYjNJZ1lXNGdaV3hsYldWdWRDNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0WGFXNWtiM2Q4Uld4bGJXVnVkSDBnWld4bGJXVnVkRnh5WEc0Z0tpOWNjbHh1Wm5WdVkzUnBiMjRnWTJGdVkyVnNVMk55YjJ4c0tHVnNaVzFsYm5RcElIdGNjbHh1SUNBZ0lHTnZibk4wSUdGdWFXMWhkR2x2YmlBOUlHRmpkR2wyWlVGdWFXMWhkR2x2Ym5NdVoyVjBLR1ZzWlcxbGJuUXBPMXh5WEc0Z0lDQWdhV1lnS0NGaGJtbHRZWFJwYjI0cElIdGNjbHh1SUNBZ0lDQWdJQ0J5WlhSMWNtNDdYSEpjYmlBZ0lDQjlYSEpjYmlBZ0lDQmpZVzVqWld4QmJtbHRZWFJwYjI1R2NtRnRaU2hoYm1sdFlYUnBiMjR1Wm5KaGJXVXBPMXh5WEc0Z0lDQWdZV04wYVhabFFXNXBiV0YwYVc5dWN5NWtaV3hsZEdVb1pXeGxiV1Z1ZENrN1hISmNiaUFnSUNCaGJtbHRZWFJwYjI0dVkyRnVZMlZzS0NrN1hISmNibjFjY2x4dVhISmNiaThxS2x4eVhHNGdLaUJTWlhSMWNtNXpJSGRvWlhSb1pYSWdkR2hsSUhaaGJIVmxJR05oYmlCaVpTQjFjMlZrSUdGeklHRWdjMk55YjJ4c0lIUmhjbWRsZEM1Y2NseHVJQ29nUUhCaGNtRnRJSHNxZlNCMllXeDFaVnh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdZbTl2YkdWaGJuMWNjbHh1SUNvdlhISmNibVoxYm1OMGFXOXVJR2x6VTJOeWIyeHNZV0pzWlVWc1pXMWxiblFvZG1Gc2RXVXBJSHRjY2x4dUlDQWdJSEpsZEhWeWJpQjJZV3gxWlNBOVBUMGdkMmx1Wkc5M0lIeDhJQ2gyWVd4MVpTQW1KaUIwZVhCbGIyWWdkbUZzZFdVdWMyTnliMnhzVkc5d0lEMDlQU0FuYm5WdFltVnlKeUFtSmlCMGVYQmxiMllnZG1Gc2RXVXVjMk55YjJ4c1RHVm1kQ0E5UFQwZ0oyNTFiV0psY2ljcE8xeHlYRzU5WEhKY2JseHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlGSmxkSFZ5Ym5NZ2RHaGxJR04xY25KbGJuUWdkbVZ5ZEdsallXd2djMk55YjJ4c0lIQnZjMmwwYVc5dUxseHlYRzRnS2lCQWNHRnlZVzBnZTFkcGJtUnZkM3hGYkdWdFpXNTBmU0JsYkdWdFpXNTBYSEpjYmlBcUlFQnlaWFIxY201eklIdHVkVzFpWlhKOVhISmNiaUFxTDF4eVhHNW1kVzVqZEdsdmJpQm5aWFJUWTNKdmJHeFViM0FvWld4bGJXVnVkQ2tnZTF4eVhHNGdJQ0FnY21WMGRYSnVJR1ZzWlcxbGJuUWdQVDA5SUhkcGJtUnZkeUEvSUhkcGJtUnZkeTV6WTNKdmJHeFpJRG9nWld4bGJXVnVkQzV6WTNKdmJHeFViM0E3WEhKY2JuMWNjbHh1WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVW1WMGRYSnVjeUIwYUdVZ1kzVnljbVZ1ZENCb2IzSnBlbTl1ZEdGc0lITmpjbTlzYkNCd2IzTnBkR2x2Ymk1Y2NseHVJQ29nUUhCaGNtRnRJSHRYYVc1a2IzZDhSV3hsYldWdWRIMGdaV3hsYldWdWRGeHlYRzRnS2lCQWNtVjBkWEp1Y3lCN2JuVnRZbVZ5ZlZ4eVhHNGdLaTljY2x4dVpuVnVZM1JwYjI0Z1oyVjBVMk55YjJ4c1RHVm1kQ2hsYkdWdFpXNTBLU0I3WEhKY2JpQWdJQ0J5WlhSMWNtNGdaV3hsYldWdWRDQTlQVDBnZDJsdVpHOTNJRDhnZDJsdVpHOTNMbk5qY205c2JGZ2dPaUJsYkdWdFpXNTBMbk5qY205c2JFeGxablE3WEhKY2JuMWNjbHh1WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVTJWMGN5QjBhR1VnYzJOeWIyeHNJSEJ2YzJsMGFXOXVMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZlNCbGJHVnRaVzUwWEhKY2JpQXFJRUJ3WVhKaGJTQjdiblZ0WW1WeWZTQnNaV1owWEhKY2JpQXFJRUJ3WVhKaGJTQjdiblZ0WW1WeWZTQjBiM0JjY2x4dUlDb3ZYSEpjYm1aMWJtTjBhVzl1SUhObGRGTmpjbTlzYkNobGJHVnRaVzUwTENCc1pXWjBMQ0IwYjNBcElIdGNjbHh1SUNBZ0lHbG1JQ2hsYkdWdFpXNTBJRDA5UFNCM2FXNWtiM2NwSUh0Y2NseHVJQ0FnSUNBZ0lDQjNhVzVrYjNjdWMyTnliMnhzVkc4b2V5QnNaV1owTENCMGIzQXNJR0psYUdGMmFXOXlPaUFuWVhWMGJ5Y2dmU2s3WEhKY2JpQWdJQ0FnSUNBZ2NtVjBkWEp1TzF4eVhHNGdJQ0FnZlZ4eVhHNGdJQ0FnWld4bGJXVnVkQzV6WTNKdmJHeE1aV1owSUQwZ2JHVm1kRHRjY2x4dUlDQWdJR1ZzWlcxbGJuUXVjMk55YjJ4c1ZHOXdJRDBnZEc5d08xeHlYRzU5WEhKY2JseHlYRzR2THlCRmVIQnZjblJjY2x4dVpYaHdiM0owSUdSbFptRjFiSFFnZFdrdWMyTnliMnhzVkc4N1hISmNiaUlzSW1sdGNHOXlkQ0IxYVNCbWNtOXRJQ2N1TDJOdmNtVW5PMXh5WEc1Y2NseHVMeThnUVdSa0xXOXVjMXh5WEc1cGJYQnZjblFnSnk0dllXUmtMVzl1Y3k5MGIyZG5iR1VuTzF4eVhHNXBiWEJ2Y25RZ0p5NHZZV1JrTFc5dWN5OXpZM0p2Ykd3dGRHOG5PMXh5WEc1Y2NseHVMeThnUlhod2IzSjBYSEpjYm1WNGNHOXlkQ0JrWldaaGRXeDBJSFZwTzF4eVhHNWNjbHh1THk4Z1UyVWdaWGh3YjI1bElHeGhJR2x1ZEdWeVptRjZJR2RzYjJKaGJDQmNJblZwWENJZ1pXNGdaV3dnWTI5dWRHVjRkRzhnWkdWc0lHOWlhbVYwYnlCY0luZHBibVJ2ZDF3aUlITnBJRzV2SUdWNGFYTjBaU0J3Y21WMmFXRnRaVzUwWlM1Y2NseHVhV1lnS0hkcGJtUnZkeUFtSmlBaGQybHVaRzkzTG5WcEtTQjdYSEpjYmlBZ0lDQjNhVzVrYjNjdWRXa2dQU0IxYVR0Y2NseHVmVnh5WEc0aVhTd2libUZ0WlhNaU9sdGRMQ0p0WVhCd2FXNW5jeUk2SWtGQlFVRXNVMEZCWlR0QlFVTm1PMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeEpRVUZKTEUxQlFVMHNSVUZCUlN4VFFVRlRMRWRCUVVjc1VVRkJVU3hGUVVGRk8wRkJRMnhETEZGQlFWRXNTMEZCU3l4TlFVRk5MRVZCUVVVc1NVRkJTU3hSUVVGUkxFVkJRVVU3UVVGRGJrTXNXVUZCV1N4TlFVRk5MRVZCUVVVc1EwRkJReXhYUVVGWExFZEJRVWNzUlVGQlJTeERRVUZETEZsQlFWa3NRMEZCUXl4RFFVRkRPMEZCUTNCRUxGRkJRVkVzUTBGQlF6dEJRVU5VTEVsQlFVa3NRMEZCUXp0QlFVTk1PMEZCUTBFc1EwRkJRenM3UVVOV1JEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1RVRkJUU3hIUVVGSExFZEJRVWNzU1VGQlNTeFBRVUZQTEVWQlFVVXNRMEZCUXp0QlFVTXhRanRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRXNVVUZCVVN4RFFVRkRMR2RDUVVGblFpeERRVUZETEdWQlFXVXNSVUZCUlN4TFFVRkxMRWxCUVVrN1FVRkRjRVFzU1VGQlNTeE5RVUZOTEVsQlFVa3NSMEZCUnl4SFFVRkhMRU5CUVVNc1IwRkJSeXhEUVVGRExFdEJRVXNzUTBGQlF5eE5RVUZOTEVOQlFVTXNRMEZCUXp0QlFVTjJReXhKUVVGSkxFbEJRVWtzU1VGQlNTeEpRVUZKTEV0QlFVc3NRMEZCUXl4WlFVRlpMRXRCUVVzc1dVRkJXU3hGUVVGRk8wRkJRM0pFTEZGQlFWRXNSMEZCUnl4RFFVRkRMRTFCUVUwc1EwRkJReXhMUVVGTExFTkJRVU1zVFVGQlRTeERRVUZETEVOQlFVTTdRVUZEYWtNc1VVRkJVU3hKUVVGSkxFVkJRVVVzUTBGQlF6dEJRVU5tTEVsQlFVa3NRMEZCUXp0QlFVTk1MRU5CUVVNc1JVRkJSU3hKUVVGSkxFTkJRVU1zUTBGQlF6dEJRVU5VTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeFRRVUZUTEZWQlFWVXNRMEZCUXl4RlFVRkZMRVZCUVVVN1FVRkRlRUlzU1VGQlNTeExRVUZMTEUxQlFVMHNTVUZCU1N4SlFVRkpMRVZCUVVVc1EwRkJReXhUUVVGVExFVkJRVVU3UVVGRGNrTXNVVUZCVVN4SlFVRkpMRWxCUVVrc1EwRkJReXhWUVVGVkxFTkJRVU1zUzBGQlN5eERRVUZETEVsQlFVa3NRMEZCUXl4SlFVRkpMRU5CUVVNc1ZVRkJWU3hEUVVGRExFMUJRVTBzUTBGQlF5eEZRVUZGTzBGQlEyaEZMRmxCUVZrc1QwRkJUeXhKUVVGSkxFTkJRVU1zUzBGQlN5eERRVUZETEVOQlFVTXNRMEZCUXl4RFFVRkRPMEZCUTJwRExGRkJRVkVzUTBGQlF6dEJRVU5VTEVsQlFVa3NRMEZCUXp0QlFVTk1MRWxCUVVrc1QwRkJUeXhKUVVGSkxFTkJRVU03UVVGRGFFSXNRMEZCUXp0QlFVTkVPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVN4RlFVRkZMRU5CUVVNc1RVRkJUU3hIUVVGSExGVkJRVlVzUlVGQlJTeEZRVUZGTEVsQlFVa3NSVUZCUlN4UFFVRlBMRVZCUVVVN1FVRkRla01zU1VGQlNTeFBRVUZQTEVsQlFVa3NUMEZCVHl4RFFVRkRMRTlCUVU4c1NVRkJTVHRCUVVOc1F6dEJRVU5CTEZGQlFWRXNTVUZCU1N4UFFVRlBMRWxCUVVrc1MwRkJTeXhSUVVGUkxFbEJRVWtzU1VGQlNTeExRVUZMTEVsQlFVa3NSVUZCUlR0QlFVTjJSQ3haUVVGWkxFOUJRVThzUjBGQlJ5eEpRVUZKTEVOQlFVTTdRVUZETTBJc1dVRkJXU3hKUVVGSkxFZEJRVWNzVDBGQlR5eERRVUZETEVsQlFVa3NRMEZCUXp0QlFVTm9ReXhSUVVGUkxFTkJRVU1zVFVGQlRUdEJRVU5tTEZsQlFWa3NUMEZCVHl4SFFVRkhMRTlCUVU4c1NVRkJTU3hGUVVGRkxFTkJRVU03UVVGRGNFTXNVVUZCVVN4RFFVRkRPMEZCUTFRN1FVRkRRVHRCUVVOQkxGRkJRVkVzVFVGQlRTeFJRVUZSTEVkQlFVY3NSVUZCUlN4RFFVRkRMRk5CUVZNc1EwRkJReXhSUVVGUkxFTkJRVU1zVjBGQlZ5eERRVUZETEVOQlFVTTdRVUZETlVRc1VVRkJVU3hKUVVGSkxFbEJRVWtzUzBGQlN5eEpRVUZKTEVsQlFVa3NTVUZCU1N4TFFVRkxMRk5CUVZNc1JVRkJSVHRCUVVOcVJDeFpRVUZaTEVsQlFVa3NSMEZCUnl4UlFVRlJMRU5CUVVNN1FVRkROVUlzVVVGQlVTeERRVUZETEUxQlFVMHNTVUZCU1N4SlFVRkpMRXRCUVVzc1EwRkJReXhSUVVGUkxFVkJRVVU3UVVGRGRrTXNXVUZCV1N4UFFVRlBMRVZCUVVVc1EwRkJRenRCUVVOMFFpeFpRVUZaTEU5QlFVODdRVUZEYmtJc1VVRkJVU3hEUVVGRE8wRkJRMVE3UVVGRFFUdEJRVU5CTEZGQlFWRXNSMEZCUnl4RFFVRkRMRTFCUVUwc1EwRkJReXhGUVVGRkxFTkJRVU1zUTBGQlF6dEJRVU4yUWp0QlFVTkJPMEZCUTBFc1VVRkJVU3hOUVVGTkxFMUJRVTBzUjBGQlJ5eFZRVUZWTEVOQlFVTXNSVUZCUlN4RFFVRkRMRU5CUVVNN1FVRkRkRU1zVVVGQlVTeE5RVUZOTEZWQlFWVXNSMEZCUnl4UFFVRlBMRU5CUVVNc1ZVRkJWU3hKUVVGSkxFMUJRVTBzUTBGQlF6dEJRVU40UkN4UlFVRlJMRWxCUVVrc1ZVRkJWU3hMUVVGTExFMUJRVTBzUlVGQlJUdEJRVU51UXl4WlFVRlpMRWxCUVVrc1RVRkJUU3hGUVVGRk8wRkJRM2hDTEdkQ1FVRm5RaXhGUVVGRkxFTkJRVU1zVTBGQlV5eERRVUZETEUxQlFVMHNRMEZCUXl4RFFVRkRMRWRCUVVjc1JVRkJSU3hOUVVGTkxFTkJRVU1zUTBGQlF5eERRVUZETEVOQlFVTTdRVUZEY0VRc1dVRkJXU3hEUVVGRE8wRkJRMklzV1VGQldTeEpRVUZKTEVOQlFVTXNRMEZCUXl4TlFVRk5MRVZCUVVVc1VVRkJVU3hEUVVGRExFTkJRVU1zVVVGQlVTeERRVUZETEZWQlFWVXNRMEZCUXl4RlFVRkZPMEZCUXpGRUxHZENRVUZuUWl4RlFVRkZMRU5CUVVNc1UwRkJVeXhEUVVGRExFZEJRVWNzUTBGQlF5eERRVUZETEVkQlFVY3NSVUZCUlN4VlFVRlZMRU5CUVVNc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRGNrUXNXVUZCV1N4RFFVRkRPMEZCUTJJc1VVRkJVU3hEUVVGRE8wRkJRMVFzVVVGQlVTeEpRVUZKTEU5QlFVOHNRMEZCUXl4UlFVRlJMRVZCUVVVN1FVRkRPVUlzV1VGQldTeEZRVUZGTEVOQlFVTXNTMEZCU3l4RFFVRkRMR3RDUVVGclFpeEhRVUZITEVOQlFVTXNSVUZCUlN4UFFVRlBMRU5CUVVNc1VVRkJVU3hEUVVGRExFTkJRVU1zUTBGQlF5eERRVUZETzBGQlEycEZMRkZCUVZFc1EwRkJRenRCUVVOVUxGRkJRVkVzUlVGQlJTeERRVUZETEZOQlFWTXNRMEZCUXl4TlFVRk5MRU5CUVVNc1lVRkJZU3hGUVVGRkxFTkJRVU1zUTBGQlF5eFBRVUZQTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkRPVVE3UVVGRFFUdEJRVU5CTEZGQlFWRXNTVUZCU1N4SlFVRkpMRWxCUVVrc1JVRkJSU3hEUVVGRExFdEJRVXNzUTBGQlF5eFBRVUZQTEV0QlFVc3NUVUZCVFN4RlFVRkZPMEZCUTJwRUxGbEJRVmtzUlVGQlJTeERRVUZETEV0QlFVc3NRMEZCUXl4UFFVRlBMRWRCUVVjc1JVRkJSU3hEUVVGRE8wRkJRMnhETEZGQlFWRXNRMEZCUXp0QlFVTlVPMEZCUTBFc1VVRkJVU3hGUVVGRkxFTkJRVU1zVjBGQlZ5eEhRVUZITEVWQlFVVXNRMEZCUXl4WlFVRlpMRU5CUVVNN1FVRkRla003UVVGRFFUdEJRVU5CTEZGQlFWRXNSVUZCUlN4RFFVRkRMRk5CUVZNc1EwRkJReXhOUVVGTkxFTkJRVU1zVjBGQlZ5eEZRVUZGTEVOQlFVTXNTVUZCU1N4RFFVRkRMRU5CUVVNN1FVRkRhRVE3UVVGRFFUdEJRVU5CTEZGQlFWRXNTVUZCU1N4SlFVRkpMRVZCUVVVN1FVRkRiRUlzV1VGQldTeFBRVUZQTEVWQlFVVXNRMEZCUXp0QlFVTjBRaXhaUVVGWkxFOUJRVTg3UVVGRGJrSXNVVUZCVVN4RFFVRkRPMEZCUTFRN1FVRkRRU3hSUVVGUkxFMUJRVTBzUlVGQlJTeEhRVUZITEUxQlFVMHNRMEZCUXl4blFrRkJaMElzUTBGQlF5eEZRVUZGTEVWQlFVVXNUMEZCVHl4RFFVRkRMRTFCUVUwc1EwRkJReXhEUVVGRE8wRkJReTlFTEZGQlFWRXNUVUZCVFN4SlFVRkpMRWRCUVVjc1RVRkJUVHRCUVVNelFpeFpRVUZaTEVsQlFVa3NUMEZCVHl4RFFVRkRMRTFCUVUwc1JVRkJSVHRCUVVOb1F5eG5Ra0ZCWjBJc1JVRkJSU3hEUVVGRExFMUJRVTBzUlVGQlJTeERRVUZETzBGQlF6VkNMRmxCUVZrc1EwRkJRenRCUVVOaUxGbEJRVmtzU1VGQlNTeFBRVUZQTEVOQlFVTXNWMEZCVnl4TFFVRkxMRk5CUVZNc1NVRkJTU3hQUVVGUExFTkJRVU1zVjBGQlZ5eEZRVUZGTzBGQlF6RkZMR2RDUVVGblFpeEZRVUZGTEVOQlFVTXNTMEZCU3l4RFFVRkRMRTlCUVU4c1IwRkJSeXhOUVVGTkxFTkJRVU03UVVGRE1VTXNXVUZCV1N4RFFVRkRPMEZCUTJJc1dVRkJXU3hQUVVGUExFVkJRVVVzUTBGQlF6dEJRVU4wUWl4UlFVRlJMRU5CUVVNc1EwRkJRenRCUVVOV08wRkJRMEU3UVVGRFFTeFJRVUZSTEVsQlFVa3NkVUpCUVhWQ0xFTkJRVU1zU1VGQlNTeERRVUZETEVWQlFVVXNRMEZCUXl4blFrRkJaMElzUTBGQlF5eHhRa0ZCY1VJc1EwRkJReXhEUVVGRE8wRkJRM0JHTEdkQ1FVRm5RaXhGUVVGRkxFTkJRVU1zWjBKQlFXZENMRU5CUVVNc1dVRkJXU3hEUVVGRExFdEJRVXNzVTBGQlV5eEZRVUZGTzBGQlEycEZMRmxCUVZrc1IwRkJSeXhEUVVGRExFZEJRVWNzUTBGQlF5eEZRVUZGTEVWQlFVVXNTVUZCU1N4RFFVRkRMRU5CUVVNN1FVRkRPVUlzVVVGQlVTeERRVUZETEUxQlFVMDdRVUZEWml4WlFVRlpMRWxCUVVrc1JVRkJSU3hEUVVGRE8wRkJRMjVDTEZGQlFWRXNRMEZCUXp0QlFVTlVMRWxCUVVrc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRFVDeERRVUZETEVOQlFVTTdRVUZEUmp0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeEZRVUZGTEVOQlFVTXNVMEZCVXl4SFFVRkhMRlZCUVZVc1JVRkJSU3hGUVVGRk8wRkJRemRDTEVsQlFVa3NUMEZCVHl4RFFVRkRMRVZCUVVVc1EwRkJReXhUUVVGVExFTkJRVU1zVVVGQlVTeERRVUZETEZkQlFWY3NRMEZCUXl4RFFVRkRPMEZCUXk5RExFVkJRVU03UVVGRFJEdEJRVU5sTEVWQlFVVXNRMEZCUXl4TlFVRk5PenRCUTNwSmVFSXNUVUZCVFN4TlFVRk5MRWRCUVVjN1FVRkRaanRCUVVOQkxFbEJRVWtzVFVGQlRTeEZRVUZGTEVOQlFVTXNTVUZCU1N4RFFVRkRPMEZCUTJ4Q08wRkJRMEVzU1VGQlNTeE5RVUZOTEVWQlFVVXNRMEZCUXl4SlFVRkpMRU5CUVVNc1IwRkJSeXhEUVVGRExFZEJRVWNzUTBGQlF6dEJRVU14UWp0QlFVTkJMRWxCUVVrc1QwRkJUeXhGUVVGRkxFTkJRVU1zU1VGQlNTeERRVUZETEVkQlFVY3NTVUZCU1N4RFFVRkRMRWRCUVVjc1EwRkJReXhEUVVGRExFZEJRVWNzUTBGQlF5eEZRVUZGTEVOQlFVTXNRMEZCUXp0QlFVTjRRenRCUVVOQkxFbEJRVWtzVTBGQlV5eEZRVUZGTEVOQlFVTTdRVUZEYUVJc1VVRkJVU3hEUVVGRExFZEJRVWNzUjBGQlJ6dEJRVU5tTEdOQlFXTXNRMEZCUXl4SFFVRkhMRU5CUVVNc1IwRkJSeXhEUVVGRExFZEJRVWNzUTBGQlF6dEJRVU16UWl4alFVRmpMRU5CUVVNc1IwRkJSeXhKUVVGSkxFTkJRVU1zUjBGQlJ5eERRVUZETEVWQlFVVXNSMEZCUnl4RFFVRkRMRWRCUVVjc1EwRkJReXhGUVVGRkxFTkJRVU1zUTBGQlF5eEhRVUZITEVOQlFVTTdRVUZETjBNc1MwRkJTenRCUVVOTU8wRkJRMEVzUTBGQlF6czdRVU5ZUkR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxFMUJRVTBzWjBKQlFXZENMRWRCUVVjc1NVRkJTU3hQUVVGUExFVkJRVVVzUTBGQlF6dEJRVU4yUXp0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1JVRkJSU3hEUVVGRExGRkJRVkVzUjBGQlJ5eFZRVUZWTEU5QlFVOHNSVUZCUlN4UFFVRlBMRVZCUVVVN1FVRkRNVU1zU1VGQlNTeEpRVUZKTEVOQlFVTXNiVUpCUVcxQ0xFTkJRVU1zVDBGQlR5eERRVUZETEVWQlFVVTdRVUZEZGtNc1VVRkJVU3hQUVVGUExFZEJRVWNzVDBGQlR5eEpRVUZKTEVWQlFVVXNRMEZCUXp0QlFVTm9ReXhSUVVGUkxFOUJRVThzUjBGQlJ5eE5RVUZOTEVOQlFVTTdRVUZEZWtJc1NVRkJTU3hEUVVGRE8wRkJRMHdzU1VGQlNTeE5RVUZOTzBGQlExWXNVVUZCVVN4SFFVRkhMRWRCUVVjc1NVRkJTVHRCUVVOc1FpeFJRVUZSTEVsQlFVa3NSMEZCUnl4SlFVRkpPMEZCUTI1Q0xGRkJRVkVzVVVGQlVTeEhRVUZITEVsQlFVazdRVUZEZGtJc1VVRkJVU3hOUVVGTkxFVkJRVVVzVVVGQlVTeEhRVUZITEZOQlFWTTdRVUZEY0VNc1MwRkJTeXhIUVVGSExFOUJRVThzUTBGQlF6dEJRVU5vUWp0QlFVTkJMRWxCUVVrc1dVRkJXU3hEUVVGRExFOUJRVThzUTBGQlF5eERRVUZETzBGQlF6RkNPMEZCUTBFc1NVRkJTU3hOUVVGTkxGRkJRVkVzUjBGQlJ5eFBRVUZQTEZGQlFWRXNTMEZCU3l4VlFVRlZMRWRCUVVjc1VVRkJVU3hIUVVGSExFMUJRVTBzUTBGQlF5eFJRVUZSTEVOQlFVTXNTVUZCU1N4TlFVRk5MRU5CUVVNc1QwRkJUeXhEUVVGRE8wRkJRM0JITzBGQlEwRXNTVUZCU1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhaUVVGWkxFTkJRVU1zVDBGQlR5eERRVUZETEVOQlFVTTdRVUZETTBNc1NVRkJTU3hOUVVGTkxGTkJRVk1zUjBGQlJ5eGhRVUZoTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkROME03UVVGRFFTeEpRVUZKTEUxQlFVMHNUVUZCVFN4SFFVRkhMRWRCUVVjc1NVRkJTU3hSUVVGUkxFTkJRVU03UVVGRGJrTXNTVUZCU1N4TlFVRk5MRTlCUVU4c1IwRkJSeXhKUVVGSkxFbEJRVWtzVTBGQlV5eERRVUZETzBGQlEzUkRPMEZCUTBFc1NVRkJTU3hOUVVGTkxGRkJRVkVzUjBGQlJ5eE5RVUZOTEVkQlFVY3NVVUZCVVN4RFFVRkRPMEZCUTNaRExFbEJRVWtzVFVGQlRTeFRRVUZUTEVkQlFVY3NUMEZCVHl4SFFVRkhMRk5CUVZNc1EwRkJRenRCUVVNeFF6dEJRVU5CTEVsQlFVa3NTVUZCU1N4UlFVRlJMRXRCUVVzc1EwRkJReXhKUVVGSkxGTkJRVk1zUzBGQlN5eERRVUZETEVWQlFVVTdRVUZETTBNc1VVRkJVU3hQUVVGUExFOUJRVThzUTBGQlF5eFBRVUZQTEVOQlFVTXNSVUZCUlN4VFFVRlRMRVZCUVVVc1NVRkJTU3hGUVVGRkxFTkJRVU1zUTBGQlF6dEJRVU53UkN4SlFVRkpMRU5CUVVNN1FVRkRURHRCUVVOQkxFbEJRVWtzU1VGQlNTeFJRVUZSTEVsQlFVa3NRMEZCUXl4RlFVRkZPMEZCUTNaQ0xGRkJRVkVzVTBGQlV5eERRVUZETEU5QlFVOHNSVUZCUlN4UFFVRlBMRVZCUVVVc1RVRkJUU3hEUVVGRExFTkJRVU03UVVGRE5VTXNVVUZCVVN4UFFVRlBMRTlCUVU4c1EwRkJReXhQUVVGUExFTkJRVU1zUlVGQlJTeFRRVUZUTEVWQlFVVXNTVUZCU1N4RlFVRkZMRU5CUVVNc1EwRkJRenRCUVVOd1JDeEpRVUZKTEVOQlFVTTdRVUZEVER0QlFVTkJMRWxCUVVrc1RVRkJUU3hUUVVGVExFZEJRVWNzVjBGQlZ5eERRVUZETEVkQlFVY3NSVUZCUlN4RFFVRkRPMEZCUTNoRE8wRkJRMEVzU1VGQlNTeFBRVUZQTEVsQlFVa3NUMEZCVHl4RFFVRkRMRTlCUVU4c1NVRkJTVHRCUVVOc1F5eFJRVUZSTEUxQlFVMHNVMEZCVXl4SFFVRkhPMEZCUXpGQ0xGbEJRVmtzVFVGQlRTeEZRVUZGTEUxQlFVMHNUMEZCVHl4RFFVRkRMRVZCUVVVc1UwRkJVeXhGUVVGRkxFdEJRVXNzUlVGQlJTeERRVUZETzBGQlEzWkVMRk5CUVZNc1EwRkJRenRCUVVOV0xGRkJRVkVzWjBKQlFXZENMRU5CUVVNc1IwRkJSeXhEUVVGRExFOUJRVThzUlVGQlJTeFRRVUZUTEVOQlFVTXNRMEZCUXp0QlFVTnFSRHRCUVVOQkxGRkJRVkVzVFVGQlRTeEpRVUZKTEVkQlFVY3NSMEZCUnl4SlFVRkpPMEZCUXpWQ0xGbEJRVmtzVFVGQlRTeFJRVUZSTEVkQlFVY3NTVUZCU1N4RFFVRkRMRWRCUVVjc1EwRkJReXhEUVVGRExFZEJRVWNzUjBGQlJ5eFRRVUZUTEV0QlFVc3NVVUZCVVN4SFFVRkhMRWxCUVVrc1EwRkJReXhGUVVGRkxFTkJRVU1zUTBGQlF5eERRVUZETzBGQlEyaEdMRmxCUVZrc1RVRkJUU3hMUVVGTExFZEJRVWNzVVVGQlVTeERRVUZETEZGQlFWRXNRMEZCUXl4RFFVRkRPMEZCUXpkRExGbEJRVmtzVTBGQlV5eERRVUZETEU5QlFVOHNSVUZCUlN4VFFVRlRMRWRCUVVjc1UwRkJVeXhIUVVGSExFdEJRVXNzUlVGQlJTeFJRVUZSTEVkQlFVY3NVVUZCVVN4SFFVRkhMRXRCUVVzc1EwRkJReXhEUVVGRE8wRkJRek5HTEZsQlFWa3NTVUZCU1N4UlFVRlJMRWRCUVVjc1EwRkJReXhGUVVGRk8wRkJRemxDTEdkQ1FVRm5RaXhUUVVGVExFTkJRVU1zUzBGQlN5eEhRVUZITEhGQ1FVRnhRaXhEUVVGRExFbEJRVWtzUTBGQlF5eERRVUZETzBGQlF6bEVMRmxCUVZrc1EwRkJReXhOUVVGTk8wRkJRMjVDTEdkQ1FVRm5RaXhuUWtGQlowSXNRMEZCUXl4TlFVRk5MRU5CUVVNc1QwRkJUeXhEUVVGRExFTkJRVU03UVVGRGFrUXNaMEpCUVdkQ0xFOUJRVThzUTBGQlF5eEZRVUZGTEZOQlFWTXNSVUZCUlN4SlFVRkpMRVZCUVVVc1EwRkJReXhEUVVGRE8wRkJRemRETEZsQlFWa3NRMEZCUXp0QlFVTmlMRkZCUVZFc1EwRkJReXhEUVVGRE8wRkJRMVlzVVVGQlVTeFRRVUZUTEVOQlFVTXNTMEZCU3l4SFFVRkhMSEZDUVVGeFFpeERRVUZETEVsQlFVa3NRMEZCUXl4RFFVRkRPMEZCUTNSRUxFbEJRVWtzUTBGQlF5eERRVUZETEVOQlFVTTdRVUZEVUN4RlFVRkRPMEZCUTBRN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTEZOQlFWTXNXVUZCV1N4RFFVRkRMRTlCUVU4c1JVRkJSVHRCUVVNdlFpeEpRVUZKTEUxQlFVMHNVMEZCVXl4SFFVRkhMR2RDUVVGblFpeERRVUZETEVkQlFVY3NRMEZCUXl4UFFVRlBMRU5CUVVNc1EwRkJRenRCUVVOd1JDeEpRVUZKTEVsQlFVa3NRMEZCUXl4VFFVRlRMRVZCUVVVN1FVRkRjRUlzVVVGQlVTeFBRVUZQTzBGQlEyWXNTVUZCU1N4RFFVRkRPMEZCUTB3c1NVRkJTU3h2UWtGQmIwSXNRMEZCUXl4VFFVRlRMRU5CUVVNc1MwRkJTeXhEUVVGRExFTkJRVU03UVVGRE1VTXNTVUZCU1N4blFrRkJaMElzUTBGQlF5eE5RVUZOTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkRja01zU1VGQlNTeFRRVUZUTEVOQlFVTXNUVUZCVFN4RlFVRkZMRU5CUVVNN1FVRkRka0lzUTBGQlF6dEJRVU5FTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxGTkJRVk1zYlVKQlFXMUNMRU5CUVVNc1MwRkJTeXhGUVVGRk8wRkJRM0JETEVsQlFVa3NUMEZCVHl4TFFVRkxMRXRCUVVzc1RVRkJUU3hMUVVGTExFdEJRVXNzU1VGQlNTeFBRVUZQTEV0QlFVc3NRMEZCUXl4VFFVRlRMRXRCUVVzc1VVRkJVU3hKUVVGSkxFOUJRVThzUzBGQlN5eERRVUZETEZWQlFWVXNTMEZCU3l4UlFVRlJMRU5CUVVNc1EwRkJRenRCUVVOMFNDeERRVUZETzBGQlEwUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeFRRVUZUTEZsQlFWa3NRMEZCUXl4UFFVRlBMRVZCUVVVN1FVRkRMMElzU1VGQlNTeFBRVUZQTEU5QlFVOHNTMEZCU3l4TlFVRk5MRWRCUVVjc1RVRkJUU3hEUVVGRExFOUJRVThzUjBGQlJ5eFBRVUZQTEVOQlFVTXNVMEZCVXl4RFFVRkRPMEZCUTI1RkxFTkJRVU03UVVGRFJEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxGTkJRVk1zWVVGQllTeERRVUZETEU5QlFVOHNSVUZCUlR0QlFVTm9ReXhKUVVGSkxFOUJRVThzVDBGQlR5eExRVUZMTEUxQlFVMHNSMEZCUnl4TlFVRk5MRU5CUVVNc1QwRkJUeXhIUVVGSExFOUJRVThzUTBGQlF5eFZRVUZWTEVOQlFVTTdRVUZEY0VVc1EwRkJRenRCUVVORU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hUUVVGVExGTkJRVk1zUTBGQlF5eFBRVUZQTEVWQlFVVXNTVUZCU1N4RlFVRkZMRWRCUVVjc1JVRkJSVHRCUVVOMlF5eEpRVUZKTEVsQlFVa3NUMEZCVHl4TFFVRkxMRTFCUVUwc1JVRkJSVHRCUVVNMVFpeFJRVUZSTEUxQlFVMHNRMEZCUXl4UlFVRlJMRU5CUVVNc1JVRkJSU3hKUVVGSkxFVkJRVVVzUjBGQlJ5eEZRVUZGTEZGQlFWRXNSVUZCUlN4TlFVRk5MRVZCUVVVc1EwRkJReXhEUVVGRE8wRkJRM3BFTEZGQlFWRXNUMEZCVHp0QlFVTm1MRWxCUVVrc1EwRkJRenRCUVVOTUxFbEJRVWtzVDBGQlR5eERRVUZETEZWQlFWVXNSMEZCUnl4SlFVRkpMRU5CUVVNN1FVRkRPVUlzU1VGQlNTeFBRVUZQTEVOQlFVTXNVMEZCVXl4SFFVRkhMRWRCUVVjc1EwRkJRenRCUVVNMVFpeERRVUZETzBGQlEwUTdRVUZEUVR0QlFVTmxMRVZCUVVVc1EwRkJReXhSUVVGUk96dEJReTlJTVVJN1FVRkRRU3hKUVVGSkxFMUJRVTBzU1VGQlNTeERRVUZETEUxQlFVMHNRMEZCUXl4RlFVRkZMRVZCUVVVN1FVRkRNVUlzU1VGQlNTeE5RVUZOTEVOQlFVTXNSVUZCUlN4SFFVRkhMRVZCUVVVc1EwRkJRenRCUVVOdVFqczdPenNpZlE9PVxuIiwiLy8gY2xpcHMuanNcclxuXHJcbi8vIGltcG9ydCBlanMgZnJvbSAnLi91dGlsL2Vqcy5qcydcclxuaW1wb3J0IGVzY2FwZSBmcm9tICcuL3V0aWwvZXNjYXBlLmpzJ1xyXG5cclxuaW1wb3J0IHVpIGZyb20gJ0Bnb2NsaXBzL3VpLWtpdCdcclxuXHJcbi8qKlxyXG4gKiBQcmVmaWpvIHBhcmEgZXNwZWNpZmljYXIgcmVmZXJlbmNpYXMgYSBjbGlwcyBlbiBpbmNsdXNpb25lcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtzdHJpbmd9XHJcbiAqL1xyXG5jb25zdCBfY2xpcFByZWZpeCA9ICdjbGlwOic7XHJcblxyXG4vKipcclxuICogRXhwcmVzacOzbiBwYXJhIHZlcmlmaWNhciBzaSB1bmEgY2FkZW5hIHNvbG8gY29udGllbmUgZXNwYWNpb3MuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7UmVnRXhwfVxyXG4gKi9cclxuLy8gY29uc3QgX3doaXRlc3BhY2VSZWdleHAgPSAvXlxccyokLztcclxuXHJcbi8qKlxyXG4gKiBNYXBzIHJvb3QgZWxlbWVudHMgdG8gY2xpcHMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxIVE1MRWxlbWVudCwgQ2xpcD59XHJcbiAqL1xyXG5jb25zdCBfcm9vdHMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogU3RvcmVzIHByaXZhdGUgc3RhdGUgZm9yIGNsaXBzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8Q2xpcCwge1xyXG4gKiAgICAgcm9vdDogSFRNTEVsZW1lbnR8bnVsbCxcclxuICogICAgIGxpc3RlbmVyczogTWFwLFxyXG4gKiAgICAgbG9hZFN0YXJ0ZWQ6IGZhbHNlLFxyXG4gKiAgICAgbG9hZFRpbWU6IDAgXHJcbiAqIH0+fVxyXG4gKi9cclxuY29uc3QgX3N0YXRlcyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBTaGFyZWQgc3R5bGUgZWxlbWVudCBjb250YWluaW5nIHRoZSBzdHlsZXMgb2YgcmVnaXN0ZXJlZCBjbGlwcy5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge0hUTUxTdHlsZUVsZW1lbnR8dW5kZWZpbmVkfVxyXG4gKi9cclxubGV0IF9zdHlsZUVsZW1lbnRcclxuXHJcblxyXG4vKipcclxuICogQmFzZSBjbGFzcyBmb3IgY2xpcHMuXHJcbiAqL1xyXG5jbGFzcyBDbGlwIHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEF2YWlsYWJsZSBpbmNsdXNpb24gcG9zaXRpb25zLlxyXG4gICAgICpcclxuICAgICAqIEBlbnVtIHtzdHJpbmd9XHJcbiAgICAgKi9cclxuICAgIHN0YXRpYyBQb3NpdGlvbiA9IE9iamVjdC5mcmVlemUoe1xyXG4gICAgICAgIHN0YXJ0OiAnc3RhcnQnLFxyXG4gICAgICAgIGVuZDogJ2VuZCcsXHJcbiAgICAgICAgYmVmb3JlOiAnYmVmb3JlJyxcclxuICAgICAgICBhZnRlcjogJ2FmdGVyJyxcclxuICAgICAgICByZXBsYWNlOiAncmVwbGFjZSdcclxuICAgIH0pXHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIENsaXAgaW5zdGFuY2UuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBDcmVhdGlvbiBvcHRpb25zLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihvcHRpb25zID0ge30pIHtcclxuICAgICAgICBfc3RhdGVzLnNldCh0aGlzLCB7XHJcbiAgICAgICAgICAgIHJvb3Q6IG51bGwsXHJcbiAgICAgICAgICAgIGxpc3RlbmVyczogbmV3IE1hcCgpLFxyXG4gICAgICAgICAgICBsb2FkU3RhcnRlZDogZmFsc2UsXHJcbiAgICAgICAgICAgIGxvYWRUaW1lOiAwXHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgdGhpcy5jcmVhdGUob3B0aW9ucylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgcm9vdCBlbGVtZW50LlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtFbGVtZW50fG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHJvb3QoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLnJvb3RcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgdHlwZSBuYW1lLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNsaXBOYW1lKCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLmNvbnN0cnVjdG9yLm5hbWVcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsb3Nlc3QgYW5jZXN0b3IgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBwYXJlbnRDbGlwKCkge1xyXG4gICAgICAgIGZvciAobGV0IGVsZW1lbnQgPSB0aGlzLnJvb3Q/LnBhcmVudEVsZW1lbnQ7IGVsZW1lbnQ7IGVsZW1lbnQgPSBlbGVtZW50LnBhcmVudEVsZW1lbnQpIHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICByZXR1cm4gY2xpcFxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gbnVsbFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW1tZWRpYXRlIGNoaWxkIGNsaXBzLCBleGNsdWRpbmcgdGhlaXIgZGVzY2VuZGFudHMuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXBbXX1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2hpbGRDbGlwcygpIHtcclxuICAgICAgICBjb25zdCBjbGlwcyA9IFtdXHJcblxyXG4gICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICBjbGlwcy5wdXNoKGNsaXApXHJcbiAgICAgICAgICAgICAgICByZXR1cm5cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBlbGVtZW50LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCByb290ID0gdGhpcy5yb290XHJcblxyXG4gICAgICAgIGlmIChyb290KSB7XHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2Ygcm9vdC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIGNsaXBzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBOdW1iZXIgb2YgaW1tZWRpYXRlIGNoaWxkIGNsaXBzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtudW1iZXJ9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNoaWxkQ291bnQoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuY2hpbGRDbGlwcy5sZW5ndGhcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFRpbWVzdGFtcCBvZiB0aGUgbGFzdCBzdWNjZXNzZnVsIGRhdGEgbG9hZCwgb3IgemVybyBpZiBub25lIGhhcyBjb21wbGV0ZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge251bWJlcn1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgbG9hZFRpbWUoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLmxvYWRUaW1lXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgY2xpcCBpbnN0YW5jZS4gQ2FsbGVkIGJ5IHRoZSBjb25zdHJ1Y3Rvci5cclxuICAgICAqIFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQ3JlYXRpb24gb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfVxyXG4gICAgICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluY2x1ZGVzIHRoZSBjbGlwIHJlbGF0aXZlIHRvIHRoZSBzcGVjaWZpZWQgdGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtFbGVtZW50fSB0YXJnZXQgVGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Q2xpcC5Qb3NpdGlvbn0gW29wdGlvbnMucG9zaXRpb249Q2xpcC5Qb3NpdGlvbi5lbmRdIFBvc2l0aW9uIHJlbGF0aXZlIHRvIHRoZSB0YXJnZXQgZWxlbWVudC5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPENsaXA+fSBSZXNvbHZlcyB0byB0aGlzIGNsaXAgYWZ0ZXIgcmVhZHkoKSBjb21wbGV0ZXMuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGluY2x1ZGUodGFyZ2V0LCBvcHRpb25zID0ge30pIHtcclxuICAgICAgICBvcHRpb25zID0geyAuLi5vcHRpb25zIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKTtcclxuICAgICAgICBjb25zdCBwcmV2aW91cyA9IHN0YXRlLmluY2x1ZGVQcm9taXNlID8/IFByb21pc2UucmVzb2x2ZSgpO1xyXG5cclxuICAgICAgICByZXR1cm4gYXdhaXQgKHN0YXRlLmluY2x1ZGVQcm9taXNlID0gcHJldmlvdXMuY2F0Y2goKCkgPT4ge30pLnRoZW4oKCkgPT4gXHJcbiAgICAgICAgICAgIF9pbmNsdWRlLmNhbGwodGhpcywgdGFyZ2V0LCBvcHRpb25zKSkpO1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVuZGVycyB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge1JlbmRlckNvbnRleHR9IGN0eCBSZW5kZXJpbmcgY29udGV4dC5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gQWRkaXRpb25hbCByZW5kZXJpbmcgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtEb2N1bWVudEZyYWdtZW50fEVsZW1lbnR8c3RyaW5nfFByb21pc2U8RG9jdW1lbnRGcmFnbWVudHxFbGVtZW50fHN0cmluZz59IFJlbmRlcmVkIGNvbnRlbnQuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIHJlbmRlcihjdHgsIG9wdGlvbnMpIHtcclxuICAgICAgICAvLyBUT0RPOiBDcmVvIHF1ZSBsYSBpbXBsZW1lbnRhY2nDs24gcG9yIGRlZmVjdG8gZGViZXLDrWEgaW50ZW50YXIgcmVuZGVyaXphciBsYSBwbGFudGlsbGEgcG9yIGRlZmVjdG8uXHJcbiAgICAgICAgcmV0dXJuIC8qaHRtbCovYDxkaXYgZGF0YS1jbGlwPVwiJHt0aGlzLmNsaXBOYW1lfVwiPjwvZGl2PmBcclxuICAgICAgICAvLyByZXR1cm4gX3JlbmRlclRlbXBsYXRlKHRoaXMpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgZ2VuZXJhdGVkIGNvbnRlbnQgYW5kIGFkZHMgdGhlIG5lY2Vzc2FyeSBldmVudCBsaXN0ZW5lcnMuIENhbGxlZCBvbiBldmVyeSBpbmNsdXNpb24uXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXSBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLmZyZXNoPWZhbHNlXSBXaGV0aGVyIHRoZSByb290IGVsZW1lbnQgd2FzIG5ld2x5IGNyZWF0ZWQuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZHxQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICByZWFkeShvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogTG9hZHMgYWRkaXRpb25hbCBkYXRhLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHsqfFByb21pc2U8Kj59IERhdGEgcGFzc2VkIHRvIHVwZGF0ZSgpLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBsb2FkKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBVcGRhdGVzIHRoZSBjbGlwIGNvbnRlbnQgYWZ0ZXIgbG9hZGluZyBhZGRpdGlvbmFsIGRhdGEuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHsqfSBvcHRpb25zLmRhdGEgTG9hZGVkIGRhdGEuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZHxQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICBhc3luYyB1cGRhdGUob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluaXRpYXRlcyB0aGUgcmVsb2FkIG9mIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPHZvaWQ+fVxyXG4gICAgICovXHJcbiAgICBhc3luYyByZWxvYWQob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xlYXJzIHRoZSBjbGlwIGNvbnRlbnQgc28gaXQgY2FuIGJlIHJlbmRlcmVkIGFnYWluLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqL1xyXG4gICAgY2xlYXIob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogU2hvd3Mgb3IgaGlkZXMgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2hvd10gV2hldGhlciB0byBzaG93IHRoZSBjbGlwLiBJZiBvbWl0dGVkLCB0b2dnbGVzIGl0cyB2aXNpYmlsaXR5LlxyXG4gICAgICovXHJcbiAgICB0b2dnbGUoc2hvdywgb3B0aW9ucykge1xyXG4gICAgICAgIHVpLnRvZ2dsZSh0aGlzLnJvb3QsIHNob3csIG9wdGlvbnMpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDaGVja3Mgd2hldGhlciB0aGUgY2xpcCBpcyB2aXNpYmxlLlxyXG4gICAgICpcclxuICAgICAqIEByZXR1cm5zIHtib29sZWFufSBXaGV0aGVyIHRoZSBjbGlwIGlzIHZpc2libGUuXHJcbiAgICAgKi9cclxuICAgIGlzVmlzaWJsZSgpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbW92ZXMgdGhlIGNsaXAgZnJvbSB0aGUgRE9NLlxyXG4gICAgICovXHJcbiAgICByZW1vdmUoKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBEZXN0cm95cyB0aGUgY2xpcCBhbmQgcmVsZWFzZXMgaXRzIHJlc291cmNlcy5cclxuICAgICAqL1xyXG4gICAgZGVzdHJveSgpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlZ2lzdGVycyBhbiBldmVudCBsaXN0ZW5lci5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSBFdmVudCB0eXBlLlxyXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbihDbGlwRXZlbnQpOiB2b2lkfSBsaXN0ZW5lciBFdmVudCBsaXN0ZW5lci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIG9uKHR5cGUsIGxpc3RlbmVyKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBsaXN0ZW5lciAhPT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IGxpc3RlbmVyOiBhIGZ1bmN0aW9uIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcblxyXG4gICAgICAgIGxldCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KHR5cGUpXHJcblxyXG4gICAgICAgIGlmICghbGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgIHN0YXRlLmxpc3RlbmVycy5zZXQodHlwZSwgbGlzdGVuZXJzID0gbmV3IFNldCgpKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbGlzdGVuZXJzLmFkZChsaXN0ZW5lcilcclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbW92ZXMgYW4gZXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oQ2xpcEV2ZW50KTogdm9pZH0gbGlzdGVuZXIgRXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBvZmYodHlwZSwgbGlzdGVuZXIpIHtcclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgIT09ICdzdHJpbmcnIHx8IHR5cGUubGVuZ3RoID09PSAwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgdHlwZTogYSBub24tZW1wdHkgc3RyaW5nIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAodHlwZW9mIGxpc3RlbmVyICE9PSAnZnVuY3Rpb24nKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgbGlzdGVuZXI6IGEgZnVuY3Rpb24gaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcylcclxuICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KHR5cGUpXHJcblxyXG4gICAgICAgIGlmIChsaXN0ZW5lcnMpIHtcclxuICAgICAgICAgICAgbGlzdGVuZXJzLmRlbGV0ZShsaXN0ZW5lcilcclxuXHJcbiAgICAgICAgICAgIGlmIChsaXN0ZW5lcnMuc2l6ZSA9PT0gMCkge1xyXG4gICAgICAgICAgICAgICAgc3RhdGUubGlzdGVuZXJzLmRlbGV0ZSh0eXBlKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gdGhpc1xyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRmlyZXMgYW4gZXZlbnQgc3luY2hyb25vdXNseS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ3xDbGlwRXZlbnR8e3R5cGU6IHN0cmluZywgZGV0YWlsPzogKn19IGV2ZW50IEV2ZW50IHRvIGZpcmUuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIERpc3BhdGNoIG9wdGlvbnMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW58J3Bvc3QnfSBbb3B0aW9ucy5zcHJlYWQ9ZmFsc2VdXHJcbiAgICAgKiBXaGV0aGVyIHRvIHByb3BhZ2F0ZSB0byBkZXNjZW5kYW50czogdHJ1ZSBmb3IgcHJlb3JkZXIsICdwb3N0JyBmb3IgcG9zdG9yZGVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgZmlyZShldmVudCwgeyBzcHJlYWQgPSBmYWxzZSB9ID0ge30pIHtcclxuICAgICAgICAvLyBTZSBub3JtYWxpemEgZWwgZXZlbnRvLlxyXG4gICAgICAgIGlmICghKGV2ZW50IGluc3RhbmNlb2YgQ2xpcEV2ZW50KSkge1xyXG4gICAgICAgICAgICBpZiAodHlwZW9mIGV2ZW50ID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgZXZlbnQgPSBuZXcgQ2xpcEV2ZW50KGV2ZW50KVxyXG4gICAgICAgICAgICB9IGVsc2UgaWYgKHR5cGVvZiBldmVudCA9PT0gJ29iamVjdCcgJiYgZXZlbnQgIT09IG51bGwgJiYgdHlwZW9mIGV2ZW50LnR5cGUgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudCA9IG5ldyBDbGlwRXZlbnQoZXZlbnQudHlwZSwgZXZlbnQuZGV0YWlsKVxyXG4gICAgICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihcclxuICAgICAgICAgICAgICAgICAgICAnSW52YWxpZCBldmVudDogZXhwZWN0ZWQgYSB0eXBlIHN0cmluZywgYSBDbGlwRXZlbnQsIG9yIGFuIG9iamVjdCB3aXRoIGEgc3RyaW5nIFwidHlwZVwiIHByb3BlcnR5LidcclxuICAgICAgICAgICAgICAgIClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgdmFsaWRhbiBsYXMgb3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgICAgaWYgKHNwcmVhZCAhPT0gZmFsc2UgJiYgc3ByZWFkICE9PSB0cnVlICYmIHNwcmVhZCAhPT0gJ3Bvc3QnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgZXZlbnQgc3ByZWFkOiBleHBlY3RlZCBmYWxzZSwgdHJ1ZSwgb3IgXCJwb3N0XCIuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGV2ZW50U3RhdGUgPSBfZXZlbnRTdGF0ZXMuZ2V0KGV2ZW50KVxyXG5cclxuICAgICAgICAvLyBTZSBpbXBpZGUgZW1pdGlyIGxhIG1pc21hIGluc3RhbmNpYSBkZWwgZXZlbnRvIG1pZW50cmFzIHNlIGVzdMOhIHByb2Nlc2FuZG8uXHJcbiAgICAgICAgaWYgKGV2ZW50U3RhdGUudGFyZ2V0ICE9PSBudWxsKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RoZSBldmVudCBpcyBhbHJlYWR5IGJlaW5nIGRpc3BhdGNoZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGRpc3BhdGNoID0gY2xpcCA9PiB7XHJcbiAgICAgICAgICAgIC8vIFNlIHByb3BhZ2EgZW4gcG9zdG9yZGVuLlxyXG4gICAgICAgICAgICBpZiAoc3ByZWFkID09PSAncG9zdCcpIHtcclxuICAgICAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgY2xpcC5jaGlsZENsaXBzKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZGlzcGF0Y2goY2hpbGQpXHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIC8vIFNlIGVqZWN1dGFuIGxvcyBsaXN0ZW5lcnMgZGUgZXN0ZSBjbGlwLlxyXG4gICAgICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KGNsaXApXHJcbiAgICAgICAgICAgIGNvbnN0IGxpc3RlbmVycyA9IHN0YXRlLmxpc3RlbmVycy5nZXQoZXZlbnQudHlwZSlcclxuXHJcbiAgICAgICAgICAgIGlmIChsaXN0ZW5lcnMpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IHByZXZpb3VzVGFyZ2V0ID0gZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0XHJcbiAgICAgICAgICAgICAgICBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXQgPSBjbGlwXHJcblxyXG4gICAgICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGxpc3RlbmVyIG9mIFsuLi5saXN0ZW5lcnNdKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBsaXN0ZW5lci5jYWxsKGNsaXAsIGV2ZW50KVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9IGNhdGNoIChlcnIpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoXHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYEVycm9yIGNhbGxpbmcgZXZlbnQgbGlzdGVuZXIgXCIke2V2ZW50LnR5cGV9XCIgaW4gY2xpcCBcIiR7Y2xpcC5jbGlwTmFtZX1cIjpgLFxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGVyclxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgKVxyXG4gICAgICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfSBmaW5hbGx5IHtcclxuICAgICAgICAgICAgICAgICAgICBldmVudFN0YXRlLmN1cnJlbnRUYXJnZXQgPSBwcmV2aW91c1RhcmdldFxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBTZSBwcm9wYWdhIGVuIHByZW9yZGVuLlxyXG4gICAgICAgICAgICBpZiAoc3ByZWFkID09PSB0cnVlKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGNsaXAuY2hpbGRDbGlwcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGRpc3BhdGNoKGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBldmVudFN0YXRlLnRhcmdldCA9IHRoaXNcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgZGlzcGF0Y2godGhpcylcclxuICAgICAgICB9IGZpbmFsbHkge1xyXG4gICAgICAgICAgICBldmVudFN0YXRlLnRhcmdldCA9IG51bGxcclxuICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gbnVsbFxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUGVyZm9ybXMgdGhlIGNsaXAgaW5jbHVzaW9uLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdGhpcyB7Q2xpcH1cclxuICogQHNlZSBDbGlwI2luY2x1ZGVcclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbmNsdWRlKHRhcmdldCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAvLyBTZSB2YWxpZGEgZWwgZGVzdGluby5cclxuICAgIGlmICghdGFyZ2V0IHx8ICh0YXJnZXQubm9kZVR5cGUgIT09IE5vZGUuRUxFTUVOVF9OT0RFICYmIHRhcmdldC5ub2RlVHlwZSAhPT0gTm9kZS5DT01NRU5UX05PREUpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCB0YXJnZXQ6IG11c3QgYmUgYW4gRWxlbWVudCBvciBDb21tZW50LicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgdmFsaWRhIGxhIHBvc2ljacOzbiBlc3BlY2lmaWNhZGEgeSBzZSByZXRpcmEgbGEgb3BjacOzbiBwYXJhIGV2aXRhciBhcnJhc3RyYXJsYS5cclxuICAgIGNvbnN0IHBvc2l0aW9uID0gb3B0aW9ucy5wb3NpdGlvbiA/PyBDbGlwLlBvc2l0aW9uLmVuZFxyXG4gICAgaWYgKCFPYmplY3QudmFsdWVzKENsaXAuUG9zaXRpb24pLmluY2x1ZGVzKHBvc2l0aW9uKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBSYW5nZUVycm9yKGBJbnZhbGlkIHBvc2l0aW9uOiAke1N0cmluZyhwb3NpdGlvbil9LmApXHJcbiAgICB9XHJcbiAgICBkZWxldGUgb3B0aW9ucy5wb3NpdGlvblxyXG5cclxuICAgIC8vIExvcyBjb21lbnRhcmlvcyBubyBwdWVkZW4gY29udGVuZXIgbm9kb3MuXHJcbiAgICBpZiAodGFyZ2V0Lm5vZGVUeXBlID09PSBOb2RlLkNPTU1FTlRfTk9ERSAmJiAocG9zaXRpb24gPT09IENsaXAuUG9zaXRpb24uc3RhcnQgfHwgcG9zaXRpb24gPT09IENsaXAuUG9zaXRpb24uZW5kKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcG9zaXRpb246IHN0YXJ0IGFuZCBlbmQgcmVxdWlyZSBhbiBFbGVtZW50IHRhcmdldC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGNvbXBydWViYSBsYXMgcG9zaWNpb25lcyBxdWUgcmVxdWllcmVuIHF1ZSBlbCBlbGVtZW50byBkZXN0aW5vIGVzdMOpIGNvbnRlbmlkbyBlbiBvdHJvIGVsZW1lbnRvLlxyXG4gICAgaWYgKFtDbGlwLlBvc2l0aW9uLmJlZm9yZSwgQ2xpcC5Qb3NpdGlvbi5hZnRlciwgQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlXS5pbmNsdWRlcyhwb3NpdGlvbikgJiYgIXRhcmdldC5wYXJlbnROb2RlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCB0YXJnZXQ6IG11c3QgaGF2ZSBhIHBhcmVudCBub2RlIGZvciBwb3NpdGlvbiBcIiR7cG9zaXRpb259XCIuYClcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSByZWN1cGVyYSBlbCBlc3RhZG8gZGVsIGNsaXAuXHJcbiAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcblxyXG4gICAgLy8gU2UgZ2VuZXJhIGxhIHJhw616IHNpIHRvZGF2w61hIG5vIGV4aXN0ZS4gICAgXHJcbiAgICBsZXQgcm9vdCA9IHN0YXRlLnJvb3QsIGZyZXNoID0gZmFsc2VcclxuICAgIGlmICghcm9vdCkge1xyXG4gICAgICAgIGNvbnN0IGN0eCA9IG5ldyBSZW5kZXJDb250ZXh0KHRoaXMpXHJcbiAgICAgICAgXHJcbiAgICAgICAgbGV0IHJlc3VsdFxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIHJlc3VsdCA9IGF3YWl0IHRoaXMucmVuZGVyKGN0eCwgb3B0aW9ucylcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gcmVuZGVyIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZSB9KTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChyZXN1bHQgPT0gbnVsbCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBNaXNzaW5nIHJlbmRlciBvdXRwdXQgZm9yIGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChyZXN1bHQubm9kZVR5cGUgPT09IE5vZGUuRUxFTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgIHJvb3QgPSByZXN1bHQ7XHJcbiAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgaWYgKHR5cGVvZiByZXN1bHQgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICBjdHgucHJpbnQocmVzdWx0KVxyXG4gICAgICAgICAgICAgICAgcmVzdWx0ID0gYXdhaXQgY3R4LnJlc29sdmUoKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAocmVzdWx0Lm5vZGVUeXBlID09PSBOb2RlLkRPQ1VNRU5UX0ZSQUdNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgIGZvciAoY29uc3Qgbm9kZSBvZiByZXN1bHQuY2hpbGROb2Rlcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGlmIChub2RlLm5vZGVUeXBlID09PSBOb2RlLkVMRU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAocm9vdCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignTXVsdGlwbGUgcm9vdCBlbGVtZW50cyBhcmUgbm90IGFsbG93ZWQuJylcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgICAgICByb290ID0gbm9kZVxyXG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAobm9kZS5ub2RlVHlwZSA9PT0gTm9kZS5URVhUX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKG5vZGUuZGF0YS50cmltKCkubGVuZ3RoID4gMCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGV4dCBvdXRzaWRlIHRoZSByb290IGVsZW1lbnQgaXMgbm90IGFsbG93ZWQuJylcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAobm9kZS5ub2RlVHlwZSAhPT0gTm9kZS5DT01NRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5zdXBwb3J0ZWQgbm9kZSB0eXBlICgke25vZGUubm9kZVR5cGV9KSBvdXRzaWRlIHRoZSByb290IGVsZW1lbnQuYClcclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghcm9vdCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdNaXNzaW5nIGNsaXAgcm9vdDogcmVuZGVyKCkgbXVzdCByZXR1cm4gYW4gRWxlbWVudCwgJyArIFxyXG4gICAgICAgICAgICAgICAgJ29yIGEgRG9jdW1lbnRGcmFnbWVudC9IVE1MIHN0cmluZyBjb250YWluaW5nIGEgc2luZ2xlIHJvb3QgZWxlbWVudC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgY29tcHJ1ZWJhIHF1ZSBlbCBtaXNtbyBlbGVtZW50byBubyBlc3TDqSBhc29jaWFkbyBhIG90cm8gY2xpcC5cclxuICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChyb290KVxyXG4gICAgICAgIGlmIChjbGlwICYmIGNsaXAgIT09IHRoaXMpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignQ2xpcCByb290IGFscmVhZHkgYmVsb25ncyB0byBhbm90aGVyIGNsaXAuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGlkZW50aWZpY2EgZWwgZWxlbWVudG8gcmHDrXogZGVsIGNsaXAuXHJcbiAgICAgICAgcm9vdC5zZXRBdHRyaWJ1dGUoJ2RhdGEtY2xpcCcsIHRoaXMuY2xpcE5hbWUpXHJcblxyXG4gICAgICAgIC8vIFNlIGluZGljYSBxdWUgbGEgcmHDrXogZXMgZGUgcmVjaWVudGUgY3JlYWNpw7NuLlxyXG4gICAgICAgIGZyZXNoID0gdHJ1ZVxyXG4gICAgfVxyXG5cclxuICAgIC8vIEVsIGRlc3Rpbm8gcHVlZGUgaGFiZXIgY2FtYmlhZG8gZHVyYW50ZSBlbCByZW5kZXJpemFkby5cclxuICAgIGlmIChbQ2xpcC5Qb3NpdGlvbi5iZWZvcmUsIENsaXAuUG9zaXRpb24uYWZ0ZXIsIENsaXAuUG9zaXRpb24ucmVwbGFjZV0uaW5jbHVkZXMocG9zaXRpb24pICYmICF0YXJnZXQucGFyZW50Tm9kZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RoZSB0YXJnZXQgZWxlbWVudCBtdXN0IGhhdmUgYSBwYXJlbnQgZm9yIHRoaXMgaW5jbHVzaW9uIHBvc2l0aW9uLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVjaGF6YW4gZGVzdGlub3MgZGVudHJvIGRlIGxhIHByb3BpYSByYcOtei5cclxuICAgIGlmIChyb290LmNvbnRhaW5zKHRhcmdldCkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgdGFyZ2V0IGVsZW1lbnQgY2Fubm90IGJlIGNvbnRhaW5lZCB3aXRoaW4gdGhlIGNsaXAgcm9vdC4nKVxyXG4gICAgfVxyXG5cclxuICAgIGlmIChmcmVzaCkge1xyXG4gICAgICAgIC8vIFNlIHZpbmN1bGEgZWwgZWxlbWVudG8gcmHDrXogY29uIGxhIGluc3RhbmNpYSBkZWwgY2xpcC4gXHJcbiAgICAgICAgX3Jvb3RzLnNldChyb290LCB0aGlzKVxyXG5cclxuICAgICAgICAvLyBTZSBndWFyZGEgZWwgZWxlbWVudG8gcmHDrXogZW4gZWwgZXN0YWRvIGludGVybm8gZGUgbGEgaW5zdGFuY2lhLlxyXG4gICAgICAgIHN0YXRlLnJvb3QgPSByb290XHJcblxyXG4gICAgICAgIC8vIFJlZmVyZW5jaWEgcGFyYSBkZXB1cmFjacOzbi5cclxuICAgICAgICAvLyBUT0RPOiBEYXJsZSB1biBwZW5zYWRhIGEgbGEgbm9tZW5jbGF0dXJhIGRlIGxhIHByb3BpZWRhZC5cclxuICAgICAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkocm9vdCwgJ19fY2xpcCcsIHtcclxuICAgICAgICAgICAgdmFsdWU6IHRoaXMsXHJcbiAgICAgICAgICAgIGNvbmZpZ3VyYWJsZTogdHJ1ZVxyXG4gICAgICAgIH0pXHJcbiAgICB9IFxyXG5cclxuICAgIC8vIFNlIGd1YXJkYSBzaSBsYSByYcOteiBlc3RhYmEgY29uZWN0YWRhIGFudGVzIGRlIGluY2x1aXJsYSBlbiBlbCBkZXN0aW5vLlxyXG4gICAgY29uc3Qgd2FzQ29ubmVjdGVkID0gcm9vdC5pc0Nvbm5lY3RlZFxyXG5cclxuICAgIC8vIFJlY2VwdG9yZXMgZGUgZXZlbnRvcy5cclxuICAgIGNvbnN0IGV2ZW50VGFyZ2V0cyA9IHtcclxuICAgICAgICBkZXRhY2g6IFtdLCBhdHRhY2g6IFtdICAgICAgICBcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBpbnNlcnRhIGxhIHJhw616LlxyXG4gICAgc3dpdGNoIChwb3NpdGlvbikge1xyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5hZnRlcjpcclxuICAgICAgICAgICAgdGFyZ2V0LmFmdGVyKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5iZWZvcmU6XHJcbiAgICAgICAgICAgIHRhcmdldC5iZWZvcmUocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLnJlcGxhY2U6XHJcbiAgICAgICAgICAgIGNvbnN0IGNvbm5lY3RlZCA9IHRhcmdldC5pc0Nvbm5lY3RlZFxyXG5cclxuICAgICAgICAgICAgaWYgKHRhcmdldC5jb250YWlucyhyb290KSkge1xyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LmJlZm9yZShyb290KVxyXG4gICAgICAgICAgICAgICAgdGFyZ2V0LnJlbW92ZSgpXHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICB0YXJnZXQucmVwbGFjZVdpdGgocm9vdClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKGNvbm5lY3RlZCkge1xyXG4gICAgICAgICAgICAgICAgY29uc3QgY29sbGVjdCA9IGVsZW1lbnQgPT4ge1xyXG4gICAgICAgICAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgWy4uLmVsZW1lbnQuY2hpbGRyZW5dKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbGxlY3QoY2hpbGQpXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIFxyXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBfcm9vdHMuZ2V0KGVsZW1lbnQpXHJcbiAgICAgICAgICAgICAgICAgICAgaWYgKGNsaXApIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgZXZlbnRUYXJnZXRzLmRldGFjaC5wdXNoKGNsaXApXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgICAgIGNvbGxlY3QodGFyZ2V0KTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24uc3RhcnQ6XHJcbiAgICAgICAgICAgIHRhcmdldC5wcmVwZW5kKHJvb3QpXHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5lbmQ6XHJcbiAgICAgICAgICAgIHRhcmdldC5hcHBlbmQocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBkZXRlcm1pbmEgc2kgZW1pdGlyIGVsIGV2ZW50byBcImF0dGFjaFwiIG8gXCJkZXRhY2hcIiBzb2JyZSBlbCBjbGlwIGluY2x1w61kbyB5IGxvcyBjbGlwcyBjb250ZW5pZG9zLlxyXG4gICAgY29uc3QgaXNDb25uZWN0ZWQgPSByb290LmlzQ29ubmVjdGVkXHJcbiAgICBpZiAoaXNDb25uZWN0ZWQgIT09IHdhc0Nvbm5lY3RlZCkge1xyXG4gICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwICYmIGlzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuYXR0YWNoLnB1c2goY2xpcCk7XHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2YgZWxlbWVudC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXAgJiYgIWlzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuZGV0YWNoLnB1c2goY2xpcCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbGxlY3Qocm9vdClcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBlbWl0ZW4gbG9zIGV2ZW50b3MgY29ycmVzcG9uZGllbnRlcy5cclxuICAgIGZvciAoY29uc3QgZXZlbnQgb2YgT2JqZWN0LmtleXMoZXZlbnRUYXJnZXRzKSkge1xyXG4gICAgICAgIGZvciAoY29uc3QgY2xpcCBvZiBldmVudFRhcmdldHNbZXZlbnRdKSB7XHJcbiAgICAgICAgICAgIC8vIFRPRE86IEV2YWx1YXIgcXVlIHBhc2Egc2kgbGEgcHJvcGFnYWNpw7NuIGRlbCBldmVudG8gZmFsbGEuXHJcbiAgICAgICAgICAgIGNsaXAuZmlyZShldmVudCk7XHJcbiAgICAgICAgfSAgICBcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBsbGFtYSBhbCByZWFkeSBlbiBjYWRhIGluY2x1c2nDs24uXHJcbiAgICB0cnkge1xyXG4gICAgICAgIGF3YWl0IHRoaXMucmVhZHkoeyAuLi5vcHRpb25zLCBmcmVzaCwgcmVsb2FkOiBmYWxzZSB9KVxyXG4gICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHJlYWR5IGNsaXAgXCIke3RoaXMuY2xpcE5hbWV9XCIuYCwgeyBjYXVzZTogZXJyIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgaW5pY2lhIGxhIGNhcmdhIGRlIGRhdG9zIGFkaWNpb25hbGVzLlxyXG4gICAgaWYgKCFzdGF0ZS5sb2FkU3RhcnRlZCkge1xyXG4gICAgICAgIHN0YXRlLmxvYWRTdGFydGVkID0gdHJ1ZTtcclxuXHJcbiAgICAgICAgdm9pZCAoYXN5bmMgKCkgPT4ge1xyXG4gICAgICAgICAgICBsZXQgZGF0YVxyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgZGF0YSA9IGF3YWl0IHRoaXMubG9hZCh7IC4uLm9wdGlvbnMsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgICAgICAgICAgICAgIHN0YXRlLmxvYWRUaW1lID0gRGF0ZS5ub3coKSAgICAgICAgICAgIFxyXG4gICAgICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIGxvYWQgZGF0YSBmb3IgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICBhd2FpdCB0aGlzLnVwZGF0ZSh7IC4uLm9wdGlvbnMsIGRhdGEsIHJlbG9hZDogZmFsc2UgfSlcclxuICAgICAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byB1cGRhdGUgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9KSgpLmNhdGNoKGVyciA9PiB7XHJcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoZXJyKTtcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG4gICAgXHJcbiAgICAvLyBTZSBkZXZ1ZWx2ZSBsYSBwcm9waWEgaW5zdGFuY2lhLlxyXG4gICAgcmV0dXJuIHRoaXNcclxufVxyXG5cclxuXHJcbi8qIENMSVAgRVZFTlRcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBJbnRlcm5hbCBldmVudCBzdGF0ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxDbGlwRXZlbnQsIHtcclxuICogICAgIHRhcmdldDogQ2xpcHxudWxsLFxyXG4gKiAgICAgY3VycmVudFRhcmdldDogQ2xpcHxudWxsXHJcbiAqIH0+fVxyXG4gKi9cclxuY29uc3QgX2V2ZW50U3RhdGVzID0gbmV3IFdlYWtNYXAoKVxyXG5cclxuLyoqXHJcbiAqIEV2ZW50IGRpc3BhdGNoZWQgYnkgYSBjbGlwLlxyXG4gKi9cclxuY2xhc3MgQ2xpcEV2ZW50IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSBjbGlwIGV2ZW50LlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0geyp9IFtkZXRhaWxdIEV2ZW50IGRhdGEuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKHR5cGUsIGRldGFpbCkge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIF9ldmVudFN0YXRlcy5zZXQodGhpcywge1xyXG4gICAgICAgICAgICB0YXJnZXQ6IG51bGwsXHJcbiAgICAgICAgICAgIGN1cnJlbnRUYXJnZXQ6IG51bGxcclxuICAgICAgICB9KVxyXG5cclxuICAgICAgICBPYmplY3QuZGVmaW5lUHJvcGVydGllcyh0aGlzLCB7XHJcbiAgICAgICAgICAgIHR5cGU6IHtcclxuICAgICAgICAgICAgICAgIHZhbHVlOiB0eXBlLFxyXG4gICAgICAgICAgICAgICAgZW51bWVyYWJsZTogdHJ1ZVxyXG4gICAgICAgICAgICB9LFxyXG4gICAgICAgICAgICBkZXRhaWw6IHtcclxuICAgICAgICAgICAgICAgIHZhbHVlOiBkZXRhaWwsXHJcbiAgICAgICAgICAgICAgICBlbnVtZXJhYmxlOiB0cnVlXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCB0aGF0IGluaXRpYXRlZCB0aGUgY3VycmVudCBkaXNwYXRjaC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCB0YXJnZXQoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9ldmVudFN0YXRlcy5nZXQodGhpcykudGFyZ2V0XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHdob3NlIGxpc3RlbmVycyBhcmUgY3VycmVudGx5IGJlaW5nIGNhbGxlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBjdXJyZW50VGFyZ2V0KCkge1xyXG4gICAgICAgIHJldHVybiBfZXZlbnRTdGF0ZXMuZ2V0KHRoaXMpLmN1cnJlbnRUYXJnZXRcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuLyoqXHJcbiAqIENsaXAgRXJyb3IuXHJcbiAqL1xyXG5jbGFzcyBDbGlwRXJyb3IgZXh0ZW5kcyBFcnJvciB7XHJcblxyXG4gICAgLy8gQ8OzZGlnb3MgZGUgZXJyb3I6XHJcbiAgICBzdGF0aWMgYWxyZWFkeURlZmluZWQgICA9ICdhbHJlYWR5X2RlZmluZWQnXHJcbiAgICBzdGF0aWMgcm9vdFJlcXVpcmVkICAgICA9ICdyb290X3JlcXVpcmVkJ1xyXG4gICAgc3RhdGljIGxvYWRGYWlsZWQgICAgICAgPSAnbG9hZF9mYWlsZWQnXHJcbiAgICBzdGF0aWMgbm90RGVmaW5lZCAgICAgICA9ICdub3RfZGVmaW5lZCdcclxuICAgIHN0YXRpYyBub3RGb3VuZCAgICAgICAgID0gJ25vdF9mb3VuZCdcclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbnN0cnVjdG9yLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG1lc3NhZ2UgRGVzY3JpcGNpw7NuIGRlbCBlcnJvci5cclxuICAgICAqIEBwYXJhbSB7eyBjb2RlPzogc3RyaW5nLCBjYXVzZT86IEVycm9yIHwgRXJyb3JbXSB9fSBbb3B0aW9uc10gT3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKG1lc3NhZ2UsIHsgY29kZSA9IG51bGwsIGNhdXNlIH0gPSB7fSkge1xyXG4gICAgICAgIHN1cGVyKFN0cmluZyhtZXNzYWdlKSwgY2F1c2UgIT09IHVuZGVmaW5lZCA/IHsgY2F1c2UgfSA6IHVuZGVmaW5lZClcclxuXHJcbiAgICAgICAgdGhpcy5uYW1lID0gJ0NsaXBFcnJvcidcclxuICAgICAgICB0aGlzLmNvZGUgPSBjb2RlXHJcblxyXG4gICAgICAgIGlmIChFcnJvci5jYXB0dXJlU3RhY2tUcmFjZSkge1xyXG4gICAgICAgICAgICBFcnJvci5jYXB0dXJlU3RhY2tUcmFjZSh0aGlzLCBDbGlwRXJyb3IpXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG59XHJcblxyXG5cclxuLyogUkVOREVSIENPTlRFWFRcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcbi8qKlxyXG4gKiBCdWlsZHMgSFRNTCBvdXRwdXQgYW5kIHJlc29sdmVzIG5lc3RlZCBjbGlwIGFuZCB0ZW1wbGF0ZSBpbmNsdXNpb25zLlxyXG4gKlxyXG4gKiBFYWNoIGNvbnRleHQgYmVsb25ncyB0byBhIGNsaXAgYW5kIHJlcHJlc2VudHMgYSBzaW5nbGUgcmVuZGVyaW5nIG9wZXJhdGlvbi4gSW5jbHVzaW9uIG1hcmtlcnMgbXVzdCBhcHBlYXIgZXhhY3RseSBcclxuICogb25jZSBpbiB0aGUgZ2VuZXJhdGVkIEhUTUwuXHJcbiAqL1xyXG5jbGFzcyBSZW5kZXJDb250ZXh0IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEhUTUwgb3V0cHV0IGNodW5rcy5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7c3RyaW5nW119XHJcbiAgICAgKi9cclxuICAgICNvdXQgPSBbXVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2xpcCBhc3NvY2lhdGVkIHdpdGggdGhpcyByZW5kZXJpbmcgb3BlcmF0aW9uLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfVxyXG4gICAgICovXHJcbiAgICAjY2xpcCA9IG51bGxcclxuXHJcbiAgICAvKipcclxuICAgICAqIFBlbmRpbmcgaW5jbHVzaW9ucywgaW4gcmVnaXN0cmF0aW9uIG9yZGVyLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtBcnJheTx7bmFtZTogc3RyaW5nLCBvcHRpb25zOiBPYmplY3R9Pn1cclxuICAgICAqL1xyXG4gICAgI2luY2x1ZGVzID0gW11cclxuXHJcbiAgICAvKipcclxuICAgICAqIFdoZXRoZXIgcmVzb2x1dGlvbiBoYXMgc3RhcnRlZC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqL1xyXG4gICAgI3Jlc29sdmVTdGFydGVkID0gZmFsc2VcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWF0ZXMgYSByZW5kZXJpbmcgY29udGV4dCBhc3NvY2lhdGVkIHdpdGggYSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Q2xpcH0gY2xpcCBBc3NvY2lhdGVkIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIGNvbnN0cnVjdG9yKGNsaXApIHtcclxuICAgICAgICB0aGlzLiNjbGlwID0gY2xpcFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUmVnaXN0ZXJzIGFuIGluY2x1c2lvbiBhbmQgcmV0dXJucyBpdHMgSFRNTCBjb21tZW50IG1hcmtlci5cclxuICAgICAqXHJcbiAgICAgKiBOYW1lcyBiZWdpbm5pbmcgd2l0aCB0aGUgY2xpcCBwcmVmaXggaWRlbnRpZnkgY2xpcHMuIE90aGVyIG5hbWVzIGlkZW50aWZ5IHRlbXBsYXRlcy5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgcmV0dXJuZWQgbWFya2VyIG11c3QgYmUgaW5jb3Jwb3JhdGVkIGludG8gdGhlIEhUTUwgb3V0cHV0LiBJbmNsdXNpb24gb3B0aW9ucyBhcmUgc2hhbGxvdy1jb3BpZWQgd2hlbiByZWdpc3RlcmVkLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIENsaXAgb3IgdGVtcGxhdGUgbmFtZS5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9ucz17fV0gSW5jbHVzaW9uIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBIVE1MIGNvbW1lbnQgbWFya2VyLlxyXG4gICAgICovXHJcbiAgICBpbmNsdWRlKG5hbWUsIG9wdGlvbnMpIHtcclxuICAgICAgICB0aGlzLiNhc3NlcnRSZXNvbHZlTm90U3RhcnRlZCgpXHJcblxyXG4gICAgICAgIGNvbnN0IGluZGV4ID0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoXHJcbiAgICAgICAgdGhpcy4jaW5jbHVkZXMucHVzaCh7IG5hbWUsIG9wdGlvbnMgfSlcclxuXHJcbiAgICAgICAgcmV0dXJuIGA8IS0tW2NsaXAtc2xvdDoke2luZGV4fV0tLT5gXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBcHBlbmRzIGEgdmFsdWUgdG8gdGhlIEhUTUwgb3V0cHV0LlxyXG4gICAgICpcclxuICAgICAqIFRoZSB2YWx1ZSBpcyBjb252ZXJ0ZWQgdG8gYSBzdHJpbmcgYmVmb3JlIG9wdGlvbmFsbHkgYmVpbmcgZXNjYXBlZC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0geyp9IHZhbHVlIFZhbHVlIHRvIGFwcGVuZC5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW2VzYz1mYWxzZV0gV2hldGhlciB0byBlc2NhcGUgSFRNTCBzcGVjaWFsIGNoYXJhY3RlcnMuXHJcbiAgICAgKiBAcmV0dXJucyB7dm9pZH1cclxuICAgICAqL1xyXG4gICAgcHJpbnQodmFsdWUsIGVzYyA9IGZhbHNlKSB7XHJcbiAgICAgICAgdGhpcy4jYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKVxyXG5cclxuICAgICAgICB2YWx1ZSA9IFN0cmluZyh2YWx1ZSlcclxuICAgICAgICB0aGlzLiNvdXQucHVzaChlc2MgPyB0aGlzLmVzY2FwZSh2YWx1ZSkgOiB2YWx1ZSlcclxuICAgIH1cclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBQYXJzZXMgdGhlIGFjY3VtdWxhdGVkIEhUTUwgYW5kIHJlc29sdmVzIGFsbCByZWdpc3RlcmVkIGluY2x1c2lvbnMuXHJcbiAgICAgKlxyXG4gICAgICogSW5jbHVzaW9uIG1hcmtlcnMgYXJlIGxvY2F0ZWQgYmVmb3JlIHJlc29sdmluZyBhbnkgaW5jbHVzaW9uLlxyXG4gICAgICogSW5jbHVzaW9ucyBhcmUgdGhlbiByZXNvbHZlZCBzZXF1ZW50aWFsbHkgaW4gcmVnaXN0cmF0aW9uIG9yZGVyLlxyXG4gICAgICpcclxuICAgICAqIFRoZSByZXN1bHRpbmcgbm9kZXMgYmVsb25nIHRvIGEgZGV0YWNoZWQgRG9jdW1lbnRGcmFnbWVudC5cclxuICAgICAqXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxEb2N1bWVudEZyYWdtZW50Pn0gUmVuZGVyZWQgSFRNTCBmcmFnbWVudC5cclxuICAgICAqIEB0aHJvd3Mge0Vycm9yfSBJZiBhbiBpbmNsdXNpb24gbWFya2VyIGlzIGludmFsaWQsIGR1cGxpY2F0ZWQgb3IgbWlzc2luZy5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVzb2x2ZSgpIHtcclxuICAgICAgICBpZiAodGhpcy4jcmVzb2x2ZVN0YXJ0ZWQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignUmVuZGVyIGNvbnRleHQgcmVzb2x1dGlvbiBoYXMgYWxyZWFkeSBzdGFydGVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0aGlzLiNyZXNvbHZlU3RhcnRlZCA9IHRydWVcclxuXHJcbiAgICAgICAgY29uc3QgdGVtcGxhdGUgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCd0ZW1wbGF0ZScpXHJcbiAgICAgICAgdGVtcGxhdGUuaW5uZXJIVE1MID0gdGhpcy4jb3V0LmpvaW4oJycpXHJcblxyXG4gICAgICAgIGNvbnN0IHNsb3RzID0gbmV3IE1hcCgpXHJcblxyXG4gICAgICAgIGNvbnN0IHdhbGtlciA9IGRvY3VtZW50LmNyZWF0ZVRyZWVXYWxrZXIodGVtcGxhdGUuY29udGVudCwgTm9kZUZpbHRlci5TSE9XX0NPTU1FTlQpXHJcblxyXG4gICAgICAgIHdoaWxlICh3YWxrZXIubmV4dE5vZGUoKSkge1xyXG4gICAgICAgICAgICBjb25zdCBub2RlID0gd2Fsa2VyLmN1cnJlbnROb2RlXHJcbiAgICAgICAgICAgIGNvbnN0IG1hdGNoID0gL15cXFtjbGlwLXNsb3Q6KDB8WzEtOV1cXGQqKVxcXSQvLmV4ZWMobm9kZS5kYXRhKVxyXG5cclxuICAgICAgICAgICAgaWYgKCFtYXRjaCkge1xyXG4gICAgICAgICAgICAgICAgY29udGludWVcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgY29uc3QgaW5kZXggPSBOdW1iZXIobWF0Y2hbMV0pXHJcblxyXG4gICAgICAgICAgICBpZiAoaW5kZXggPj0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoIHx8IHNsb3RzLmhhcyhpbmRleCkpIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgaW5jbHVkZSBzbG90OiAke25vZGUuZGF0YX1gKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBzbG90cy5zZXQoaW5kZXgsIG5vZGUpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoc2xvdHMuc2l6ZSAhPT0gdGhpcy4jaW5jbHVkZXMubGVuZ3RoKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEluY2x1ZGVzIG1pc21hdGNoOiAke3Nsb3RzLnNpemV9IHZzICR7dGhpcy4jaW5jbHVkZXMubGVuZ3RofWApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuI2luY2x1ZGVzLmxlbmd0aDsgaSsrKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHsgbmFtZSwgb3B0aW9ucyB9ID0gdGhpcy4jaW5jbHVkZXNbaV1cclxuXHJcbiAgICAgICAgICAgIGlmIChuYW1lLnN0YXJ0c1dpdGgoX2NsaXBQcmVmaXgpKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBjbGlwID0gYXdhaXQgY2xpcHMuY3JlYXRlKG5hbWUuc3Vic3RyaW5nKF9jbGlwUHJlZml4Lmxlbmd0aCksIG9wdGlvbnMpXHJcblxyXG4gICAgICAgICAgICAgICAgYXdhaXQgY2xpcC5pbmNsdWRlKHNsb3RzLmdldChpKSwgeyAuLi5vcHRpb25zLCBwb3NpdGlvbjogQ2xpcC5Qb3NpdGlvbi5yZXBsYWNlIH0pXHJcbiAgICAgICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBmcmFnbWVudCA9IGF3YWl0IGNsaXBzLnJlbmRlcih0aGlzLiNjbGlwLCBuYW1lLCBvcHRpb25zKVxyXG5cclxuICAgICAgICAgICAgICAgIHNsb3RzLmdldChpKS5yZXBsYWNlV2l0aChmcmFnbWVudClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRlbXBsYXRlLmNvbnRlbnRcclxuICAgIH1cclxuXHJcbiAgICAjYXNzZXJ0UmVzb2x2ZU5vdFN0YXJ0ZWQoKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuI3Jlc29sdmVTdGFydGVkKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ0Nhbm5vdCBtb2RpZnkgYSByZW5kZXIgY29udGV4dCBhZnRlciByZXNvbHV0aW9uIGhhcyBzdGFydGVkLicpXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29uY2F0ZW5hdGVzIHRoZSByZXN1bHRzIG9mIGEgc3luY2hyb25vdXMgY2FsbGJhY2sgb3ZlciBhbiBpdGVyYWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBUaGUgY2FsbGJhY2sgcmVjZWl2ZXMgZWFjaCBpdGVtIGFuZCBpdHMgemVyby1iYXNlZCBpdGVyYXRpb24gaW5kZXgsXHJcbiAgICAgKiB3aXRoIHRoZSBhc3NvY2lhdGVkIGNsaXAgYXMgaXRzIHRoaXMgdmFsdWUuXHJcbiAgICAgKiBOdWxsIGFuZCB1bmRlZmluZWQgcmVzdWx0cyBhcmUgb21pdHRlZC4gUmVzdWx0cyBhcmUgbm90IEhUTUwtZXNjYXBlZC5cclxuICAgICAqIE51bGwgb3IgdW5kZWZpbmVkIGl0ZW1zIGFyZSB0cmVhdGVkIGFzIGFuIGVtcHR5IGl0ZXJhYmxlLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7SXRlcmFibGU8Kj58bnVsbHx1bmRlZmluZWR9IGl0ZW1zIEl0ZW1zIHRvIGl0ZXJhdGUgb3Zlci5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oKiwgbnVtYmVyKTogKn0gY2FsbGJhY2sgU3luY2hyb25vdXMgcmVuZGVyaW5nIGNhbGxiYWNrLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ29uY2F0ZW5hdGVkIGNhbGxiYWNrIHJlc3VsdHMuXHJcbiAgICAgKi9cclxuICAgIGVhY2goaXRlbXMsIGNhbGxiYWNrKSB7XHJcbiAgICAgICAgY29uc3Qgb3V0ID0gW11cclxuICAgICAgICBcclxuICAgICAgICBsZXQgaW5kZXggPSAwXHJcbiAgICAgICAgZm9yIChjb25zdCBpdGVtIG9mIGl0ZW1zID8/IFtdKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gY2FsbGJhY2suY2FsbCh0aGlzLiNjbGlwLCBpdGVtLCBpbmRleCsrKVxyXG5cclxuICAgICAgICAgICAgaWYgKHZhbHVlICE9IG51bGwpIHtcclxuICAgICAgICAgICAgICAgIG91dC5wdXNoKHZhbHVlKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gb3V0LmpvaW4oJycpXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb252ZXJ0cyBhIHZhbHVlIHRvIGEgc3RyaW5nIGFuZCBlc2NhcGVzIEhUTUwgc3BlY2lhbCBjaGFyYWN0ZXJzLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Kn0gdmFsdWUgVmFsdWUgdG8gZXNjYXBlLlxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gRXNjYXBlZCBzdHJpbmcuXHJcbiAgICAgKi9cclxuICAgIGVzY2FwZSh2YWx1ZSkge1xyXG4gICAgICAgIHJldHVybiBlc2NhcGUuaHRtbCh2YWx1ZSlcclxuICAgIH1cclxuXHJcbn1cclxuXHJcblxyXG4vKiBDTElQUyBPQkpFQ1RcclxuICogPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09ICovXHJcblxyXG4vKipcclxuICogRm9ybWF0byBkZWwgbm9tYnJlIGRlIGxvcyBjbGlwcyAocGF0aC1saWtlKSwgdW5vIG8gdmFyaW9zIHNlZ21lbnRvcyBzZXBhcmFkb3MgXHJcbiAqIHBvciBcIi9cIiwgY2FkYSBzZWdtZW50bzogW0EtWmEtejAtOV8tXStcclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtSZWdFeHB9XHJcbiAqIEBjb25zdGFudFxyXG4gKi8gXHJcbmNvbnN0IF9jbGlwTmFtZVJlZ2V4cCA9IC9eW0EtWmEtejAtOV8tXSsoPzpcXC9bQS1aYS16MC05Xy1dKykqJC87XHJcblxyXG4vKipcclxuICogTG9uZ2l0dWQgbcOheGltYSBwZXJtaXRpZGEgcGFyYSBsb3Mgbm9tYnJlcyBkZSBjbGlwLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge251bWJlcn1cclxuICogQGNvbnN0YW50XHJcbiAqL1xyXG5jb25zdCBfY2xpcE5hbWVNYXhMZW5ndGggPSAyNTY7XHJcblxyXG4vKipcclxuICogQWp1c3RlcyBkZSBjb25maWd1cmFjacOzbi5cclxuICogQHR5cGUge09iamVjdH1cclxuICogQHByaXZhdGVcclxuICogQGNvbnN0YW50XHJcbiAqL1xyXG5jb25zdCBfc2V0dGluZ3MgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgYWN0aXZhciBlbCBtb2RvIGRlIGRlcHVyYWNpw7NuLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICBkZWJ1ZzogZmFsc2UsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSdXRhIGJhc2UgZG9uZGUgc2UgdWJpY2EgbGEgZGVmaW5pY2nDs24gZGUgbG9zIGNsaXBzLlxyXG4gICAgICogQHR5cGUge3N0cmluZ31cclxuICAgICAqIEBkZWZhdWx0ICcvY2xpcHMnXHJcbiAgICAgKi9cclxuICAgIGJhc2VQYXRoOiAnL2NsaXBzJyxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluZGljYSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRvcy5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgc3R5bGVzQnVuZGxlZDogZmFsc2UsXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmRpY2Egc2kgbGFzIHBsYW50aWxsYXMgZXN0w6FuIHByZS1lbXBhcXVldGFkYXMuXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIHRlbXBsYXRlc0J1bmRsZWQ6IGZhbHNlXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBUaXBvcyBkZSBjbGlwcyByZWdpc3RyYWRvcyBwb3Igbm9tYnJlLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge01hcDxzdHJpbmcsIHR5cGVvZiBDbGlwPn1cclxuICovXHJcbmNvbnN0IF9jbGlwVHlwZXMgPSBuZXcgTWFwKClcclxuXHJcbi8qKlxyXG4gKiBJbXBvcnRhY2lvbmVzIGRlIGNsaXBzIHBlbmRpZW50ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIFByb21pc2U+fVxyXG4gKi9cclxuY29uc3QgX3BlbmRpbmdJbXBvcnRzID0gbmV3IE1hcCgpXHJcblxyXG4vKipcclxuICogRGVmaW5pY2lvbmVzIGRlIGNsaXBzIHBlbmRpZW50ZXMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIFByb21pc2U+fVxyXG4gKi9cclxuY29uc3QgX3BlbmRpbmdEZWZpbml0aW9ucyA9IG5ldyBNYXAoKVxyXG5cclxuXHJcbi8qKlxyXG4gKiBUT0RPOiBGYWx0YSBkb2N1bWVudGFjacOzbi5cclxuICogXHJcbiAqIEBuYW1lc3BhY2VcclxuICovXHJcbmNvbnN0IGNsaXBzID0ge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQWN0dWFsaXphIGxvcyBhanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuIGVzcGVjaWZpY2Fkb3MuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gc2V0dGluZ3MgQWp1c3RlcyBkZSBjb25maWd1cmFjacOzbi5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLmRlYnVnXSBJbmRpY2Egc2kgYWN0aXZhciBlbCBtb2RvIGRlYnVnLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9ICBbc2V0dGluZ3MuYmFzZVBhdGhdIFJ1dGEgYmFzZSBkb25kZSBzZSBsb2NhbGl6YSBsYSBkZWZpbmljacOzbiBkZSBsb3MgY2xpcHMuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy5zdHlsZXNCdW5kbGVkXSBJbmRpY2Egc2kgbG9zIGVzdGlsb3MgZXN0w6FuIHByZS1lbXBhcXVldGFkb3MuXHJcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtzZXR0aW5ncy50ZW1wbGF0ZXNCdW5kbGVkXSBJbmRpY2Egc2kgbGFzIHBsYW50aWxsYXMgZXN0w6FuIHByZS1lbXBhcXVldGFkYXMuXHJcbiAgICAgKi9cclxuICAgIHNldHVwKHNldHRpbmdzKSB7XHJcbiAgICAgICAgT2JqZWN0LmFzc2lnbihfc2V0dGluZ3MsIHNldHRpbmdzKTtcclxuICAgIH0sXHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogRGVmaW5lcyBhIG5ldyBjbGlwIHR5cGUuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVW5pcXVlIGNsaXAgbmFtZS5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBwcm90byBDbGlwIHByb3RvdHlwZS5cclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gUmVzb2x2ZXMgdG8gdGhlIG5ldyBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBkZWZpbmUobmFtZSwgcHJvdG8pIHtcclxuICAgICAgICAvLyBTZSB2YWxpZGEgeSBub3JtYWxpemEgZWwgbm9tYnJlLlxyXG4gICAgICAgIGlmICh0eXBlb2YgbmFtZSAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IHN0cmluZyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbmFtZSA9IG5hbWUudHJpbSgpXHJcblxyXG4gICAgICAgIGlmICghbmFtZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogZW1wdHkgc3RyaW5nLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAobmFtZS5sZW5ndGggPiBfY2xpcE5hbWVNYXhMZW5ndGgpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFJhbmdlRXJyb3IoYEludmFsaWQgY2xpcCBuYW1lOiB0b28gbG9uZyAoJHtuYW1lLmxlbmd0aH0gPiAke19jbGlwTmFtZU1heExlbmd0aH0pLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIV9jbGlwTmFtZVJlZ2V4cC50ZXN0KG5hbWUpKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBleHBlY3RlZCBwYXRoLWxpa2Ugc3RyaW5nIHdpdGhvdXQgbGVhZGluZyBvciB0cmFpbGluZyBzbGFzaC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgbGV0IHBlbmRpbmdcclxuICAgICAgICBcclxuICAgICAgICB3aGlsZSAoKHBlbmRpbmcgPSBfcGVuZGluZ0RlZmluaXRpb25zLmdldChuYW1lKSkpIHtcclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGF3YWl0IHBlbmRpbmdcclxuICAgICAgICAgICAgfSBjYXRjaCB7fVxyXG4gICAgICAgIH1cclxuICAgICAgICBcclxuICAgICAgICBwZW5kaW5nID0gUHJvbWlzZS5yZXNvbHZlKClcclxuICAgICAgICAgICAgLnRoZW4oKCkgPT4gX2RlZmluZUNsaXAobmFtZSwgcHJvdG8pKVxyXG4gICAgICAgICAgICAuZmluYWxseSgoKSA9PiBfcGVuZGluZ0RlZmluaXRpb25zLmRlbGV0ZShuYW1lKSlcclxuXHJcbiAgICAgICAgX3BlbmRpbmdEZWZpbml0aW9ucy5zZXQobmFtZSwgcGVuZGluZylcclxuXHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDcmVhIHVuYSBudWV2YSBpbnN0YW5jaWEgZGVsIHRpcG8gZGUgY2xpcCBlc3BlY2lmaWNhZG8gcG9yIG5vbWJyZS5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgdGlwbyBkZSBjbGlwIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7Q2xpcE9wdGlvbnN9IFtvcHRpb25zXSBPcGNpb25lcyBkZSBjcmVhY2nDs24gZGVsIGNsaXAuXHJcbiAgICAgKiBAcmV0dXJuIHtDbGlwfSBJbnN0YW5jaWEgZGVsIGNsaXAgY3JlYWRhLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBjcmVhdGUobmFtZSwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiBuYW1lICE9PSBcInN0cmluZ1wiIHx8ICEobmFtZSA9IG5hbWUudHJpbSgpKSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogbm9uLWVtcHR5IHN0cmluZyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuICAgICAgICBsZXQgY2xpcCA9IGF3YWl0IF9sb29rdXBDbGlwKG5hbWUpXHJcbiAgICAgICAgaWYgKCFjbGlwKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYENsaXAgXCIke25hbWV9XCIgaXMgbm90IGRlZmluZWQuYCwgeyBjb2RlOiBDbGlwRXJyb3Iubm90RGVmaW5lZCB9KVxyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm4gbmV3IGNsaXAob3B0aW9ucylcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbmNsdXllIHVuIGNsaXAgbyB1bmEgcGxhbnRpbGxhIGVuIGVsIGVsZW1lbnRvIG8gc2VsZWN0b3IgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCBjbGlwIG8gcGxhbnRpbGxhIGVzcGVjaWZpY2Fkby5cclxuICAgICAqIEBwYXJhbSB7RWxlbWVudH0gdGFyZ2V0IEVsZW1lbnRvIGVzcGVjaWZpY2Fkby4gXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIE9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8Q2xpcD59IEluc3RhbmNpYSBkZWwgY2xpcC5cclxuICAgICAqIEBzZWUgQ2xpcCNjcmVhdGVcclxuICAgICAqIEBzZWUgQ2xpcCNpbmNsdWRlXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGluY2x1ZGUobmFtZSwgdGFyZ2V0LCBvcHRpb25zKSB7XHJcbiAgICAgICAgcmV0dXJuIChhd2FpdCB0aGlzLmNyZWF0ZShuYW1lLCBvcHRpb25zKSkuaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMpOyBcclxuICAgIH1cclxuXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBMb29rcyB1cCBhIGNsaXAgYnkgbmFtZSwgaW1wb3J0aW5nIGl0cyBkZWZpbml0aW9uIGlmIGl0IGlzIG5vdCByZWdpc3RlcmVkLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBUaGUgY2xpcCBuYW1lLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IEEgcHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2xvb2t1cENsaXAobmFtZSkge1xyXG4gICAgY29uc3QgdHlwZSA9IF9jbGlwVHlwZXMuZ2V0KG5hbWUpXHJcbiAgICBpZiAodHlwZSkge1xyXG4gICAgICAgIHJldHVybiB0eXBlXHJcbiAgICB9XHJcblxyXG4gICAgbGV0IHBlbmRpbmcgXHJcbiAgICBcclxuICAgIHBlbmRpbmcgPSBfcGVuZGluZ0RlZmluaXRpb25zLmdldChuYW1lKVxyXG4gICAgaWYgKHBlbmRpbmcpIHtcclxuICAgICAgICByZXR1cm4gcGVuZGluZ1xyXG4gICAgfVxyXG5cclxuICAgIHBlbmRpbmcgPSBfcGVuZGluZ0ltcG9ydHMuZ2V0KG5hbWUpXHJcbiAgICBpZiAocGVuZGluZykge1xyXG4gICAgICAgIHJldHVybiBwZW5kaW5nXHJcbiAgICB9XHJcblxyXG4gICAgcGVuZGluZyA9IFByb21pc2UucmVzb2x2ZSgpXHJcbiAgICAgICAgLnRoZW4oKCkgPT4gX2ltcG9ydENsaXAobmFtZSkpXHJcbiAgICAgICAgLmZpbmFsbHkoKCkgPT4gX3BlbmRpbmdJbXBvcnRzLmRlbGV0ZShuYW1lKSlcclxuXHJcbiAgICBfcGVuZGluZ0ltcG9ydHMuc2V0KG5hbWUsIHBlbmRpbmcpXHJcblxyXG4gICAgcmV0dXJuIHBlbmRpbmdcclxufVxyXG5cclxuLyoqXHJcbiAqIENhcmdhIGVsIG1hbmVqYWRvciBkZSB1biBjbGlwIGVzcGVjaWZpY2FkbyBwb3Igbm9tYnJlLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCBjbGlwLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFRpcG8gZGVsIGNsaXAgY2FyZ2Fkby5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbXBvcnRDbGlwKG5hbWUpIHtcclxuICAgIC8vIFRPRE86IEludHJvZHVjaXIgYXF1w60gcG9zaWJsZXMgbWFwZW9zIHBhcmEgYnVuZGxlcy5cclxuICAgIC8qXHJcbiAgICAgICAgX3NldHRpbmdzLmJ1bmRsZXM/LmZvckVhY2goYnVuZGxlID0+IHtcclxuICAgICAgICAgICAgaWYgKGJ1bmRsZS5wYXR0ZXJuLnRlc3QobmFtZSkpIHtcclxuICAgICAgICAgICAgICAgIGxvYWRCdW5kbGUoYnVuZGxlLnBhdGgpO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSk7XHJcbiAgICAqL1xyXG5cclxuICAgIGNvbnN0IGVycm9ycyA9IFtdXHJcblxyXG4gICAgZm9yIChjb25zdCBwYXRoIG9mIFtcclxuICAgICAgICAgICAgYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9LmpzYCxcclxuICAgICAgICAgICAgYCR7X3NldHRpbmdzLmJhc2VQYXRofS8ke25hbWV9L2luZGV4LmpzYF0pIHtcclxuICAgICAgICAgICAgICAgIFxyXG4gICAgICAgIGxldCBwcm90b1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAoeyBkZWZhdWx0OiBwcm90byB9ID0gYXdhaXQgaW1wb3J0KHBhdGgpKVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIGVycm9ycy5wdXNoKG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBpbXBvcnQgY2xpcCBcIiR7bmFtZX1cIiBmcm9tIFwiJHtwYXRofVwiLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2VcclxuICAgICAgICAgICAgfSkpXHJcbiAgICAgICAgICAgIGNvbnRpbnVlXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTaSBsYSBkZWZpbmljacOzbiBjYXJnYWRhIG5vIGVzIHbDoWxpZGEsIG5vIHNlIGludGVudGEgbGEgc2lndWllbnRlIHJ1dGEuXHJcbiAgICAgICAgaWYgKHByb3RvID09PSBudWxsIHx8IHR5cGVvZiBwcm90byAhPT0gJ29iamVjdCcpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBjbGlwIFwiJHtuYW1lfVwiIGluIFwiJHtwYXRofVwiOiBkZWZhdWx0IGV4cG9ydCBtdXN0IGJlIGFuIG9iamVjdC5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZFxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2UgcmVnaXN0cmEgeSBkZXZ1ZWx2ZSBlbCB0aXBvIGNhcmdhZG8uXHJcbiAgICAgICAgcmV0dXJuIGNsaXBzLmRlZmluZShuYW1lLCBwcm90bylcclxuICAgIH1cclxuXHJcbiAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBBbGwgaW1wb3J0IGF0dGVtcHRzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZhaWxlZC5gLCB7XHJcbiAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgY2F1c2U6IGVycm9yc1xyXG4gICAgfSlcclxufVxyXG5cclxuLyoqXHJcbiAqIERlZmluZXMgYSBuZXcgY2xpcCB0eXBlLlxyXG4gKlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBVbmlxdWUgY2xpcCBuYW1lLlxyXG4gKiBAcGFyYW0ge09iamVjdH0gcHJvdG8gQ2xpcCBwcm90b3R5cGUuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gUmVzb2x2ZXMgdG8gdGhlIG5ldyBjbGlwIGNvbnN0cnVjdG9yLlxyXG4gKi9cclxuYXN5bmMgZnVuY3Rpb24gX2RlZmluZUNsaXAobmFtZSwgcHJvdG8pIHtcclxuXHJcbiAgICAvLyBTZSBjb21wcnVlYmEgcXVlIGVsIHRpcG8gbm8gZXN0w6kgeWEgZGVmaW5pZG8uXHJcbiAgICBpZiAoX2NsaXBUeXBlcy5oYXMobmFtZSkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBDbGlwIFwiJHtuYW1lfVwiIGlzIGFscmVhZHkgZGVmaW5lZC5gLCB7XHJcbiAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5hbHJlYWR5RGVmaW5lZFxyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgdmFsaWRhIGVsIG9iamV0byBwcm90b3RpcG8uXHJcbiAgICBpZiAocHJvdG8gPT09IG51bGwgfHwgdHlwZW9mIHByb3RvICE9PSAnb2JqZWN0Jykge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcHJvdG90eXBlOiBvYmplY3QgcmVxdWlyZWQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSByZXN1ZWx2ZSBlbCB0aXBvIGJhc2UgZGVsIGNsaXAuXHJcbiAgICBsZXQgQmFzZUNsaXAgPSBDbGlwXHJcblxyXG4gICAgaWYgKHByb3RvLmV4dGVuZHMgIT0gbnVsbCkge1xyXG4gICAgICAgIGxldCBleHQgPSBwcm90by5leHRlbmRzXHJcblxyXG4gICAgICAgIGlmICh0eXBlb2YgZXh0ICE9PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBJbnZhbGlkIGV4dGVuZHM6IHN0cmluZyByZXF1aXJlZC5gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZXh0ID0gZXh0LnRyaW0oKVxyXG5cclxuICAgICAgICBpZiAoIWV4dCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBJbnZhbGlkIGV4dGVuZHM6IGVtcHR5IHN0cmluZy5gKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKGV4dCA9PT0gbmFtZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV4dGVuZHM6IGEgY2xpcCBjYW5ub3QgZXh0ZW5kIGl0c2VsZi4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgQmFzZUNsaXAgPSBhd2FpdCBfbG9va3VwQ2xpcChleHQpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGxvYWQgYmFzZSBjbGlwIFwiJHtleHR9XCIgZm9yIGNsaXAgXCIke25hbWV9XCIuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZVxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKCFCYXNlQ2xpcCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBJbnZhbGlkIGV4dGVuZHM6IGNsaXAgXCIke2V4dH1cIiBub3QgZGVmaW5lZC5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3Iubm90RGVmaW5lZFxyXG4gICAgICAgICAgICB9KVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBhZG1pdGUgdW4gb2JqZXRvIHBsYW5vIG8gdW5vIHByZXZpYW1lbnRlIHZpbmN1bGFkbyBhIGVzdGEgY2xhc2UgYmFzZS5cclxuICAgIGNvbnN0IHBhcmVudCA9IE9iamVjdC5nZXRQcm90b3R5cGVPZihwcm90bylcclxuXHJcbiAgICBpZiAocGFyZW50ICE9PSBPYmplY3QucHJvdG90eXBlICYmIHBhcmVudCAhPT0gQmFzZUNsaXAucHJvdG90eXBlKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBwcm90b3R5cGU6IHBsYWluIG9iamVjdCBvciBvYmplY3QgbGlua2VkIHRvIHRoZSBiYXNlIGNsaXAgcHJvdG90eXBlIHJlcXVpcmVkLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgY3JlYSBsYSBjbGFzZSBkZWwgbnVldm8gY2xpcC5cclxuICAgIGNvbnN0IEMgPSBjbGFzcyBleHRlbmRzIEJhc2VDbGlwIHt9XHJcblxyXG4gICAgLy8gU2UgZXN0YWJsZWNlIGVsIHByb3RvdGlwbyBiYXNlIHBhcmEgcGVybWl0aXIgZWwgdXNvIGRlIHN1cGVyLlxyXG4gICAgT2JqZWN0LnNldFByb3RvdHlwZU9mKHByb3RvLCBCYXNlQ2xpcC5wcm90b3R5cGUpXHJcblxyXG4gICAgLy8gU2Ugb2J0aWVuZW4gbG9zIGRlc2NyaXB0b3JlcywgZXhjbHV5ZW5kbyBcImNvbnN0cnVjdG9yXCIsIFwiZXh0ZW5kc1wiIHkgXCJzdHlsZXNcIi5cclxuICAgIGNvbnN0IGRlc2MgPSBPYmplY3QuZ2V0T3duUHJvcGVydHlEZXNjcmlwdG9ycyhwcm90bylcclxuICAgIGRlbGV0ZSBkZXNjLmNvbnN0cnVjdG9yXHJcbiAgICBkZWxldGUgZGVzYy5leHRlbmRzXHJcbiAgICBkZWxldGUgZGVzYy5zdHlsZXNcclxuXHJcbiAgICAvLyBTZSBpbmNvcnBvcmFuIGxvcyBtaWVtYnJvcyBhbCBwcm90b3RpcG8gZGUgbGEgY2xhc2UuXHJcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydGllcyhDLnByb3RvdHlwZSwgZGVzYylcclxuXHJcbiAgICAvLyBTZSBhc2lnbmEgYSBsYSBjbGFzZSBlbCBub21icmUgZGVsIHRpcG8gZGUgY2xpcC5cclxuICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0eShDLCAnbmFtZScsIHtcclxuICAgICAgICB2YWx1ZTogbmFtZSxcclxuICAgICAgICBjb25maWd1cmFibGU6IHRydWVcclxuICAgIH0pXHJcblxyXG4gICAgLy8gU2UgaW1wb3J0YW4gbGEgZXN0aWxvcyB2aW5jdWxhZG9zIGFsIGNsaXAuXHJcbiAgICBhd2FpdCBfaW1wb3J0Q2xpcFN0eWxlcyhuYW1lLCBwcm90by5zdHlsZXMpXHJcblxyXG4gICAgLy8gU2UgcmVnaXN0cmEgeSBkZXZ1ZWx2ZSBlbCBjb25zdHJ1Y3RvciBkZWwgbnVldm8gY2xpcC5cclxuICAgIF9jbGlwVHlwZXMuc2V0KG5hbWUsIEMpXHJcbiAgICBcclxuICAgIC8vIFNlIGRldnVlbHZlIGVsIGNvbnN0cnVjdG9yIGRlbCBudWV2byBjbGlwLlxyXG4gICAgcmV0dXJuIENcclxufVxyXG5cclxuLyoqXHJcbiAqIEltcG9ydHMgc3R5bGVzIGZvciB0aGUgc3BlY2lmaWVkIGNsaXAuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIENsaXAgbmFtZS5cclxuICogQHBhcmFtIHtzdHJpbmd8RnVuY3Rpb258SFRNTFN0eWxlRWxlbWVudHxDU1NTdHlsZVNoZWV0fSBbc3R5bGVzXVxyXG4gKiBTdHlsZXMgb3IgYSBzeW5jaHJvbm91cyBvciBhc3luY2hyb25vdXMgZnVuY3Rpb24gdGhhdCByZXR1cm5zIHRoZW0uXHJcbiAqIElmIG9taXR0ZWQgb3IgdW5kZWZpbmVkLCBhdHRlbXB0cyB0byBsb2FkIHRoZSBkZWZhdWx0IHN0eWxlc2hlZXQgdW5sZXNzIHN0eWxlcyBhcmUgYnVuZGxlZC5cclxuICogQHJldHVybnMge1Byb21pc2U8dm9pZD59IFJlc29sdmVzIHdoZW4gc3R5bGUgbG9hZGluZyBhbmQgaW5zZXJ0aW9uIGFyZSBjb21wbGV0ZS5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9pbXBvcnRDbGlwU3R5bGVzKG5hbWUsIHN0eWxlcykge1xyXG4gICAgLy8gTG9zIGVzdGlsb3Mgc2UgcHVlZGVuIGRlZmluaXIgY29tbyBwcm9waWVkYWQgbyBjb21vIGZ1bmNpw7NuLlxyXG4gICAgaWYgKHR5cGVvZiBzdHlsZXMgPT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICBzdHlsZXMgPSBhd2FpdCBzdHlsZXMoKVxyXG4gICAgfVxyXG4gICAgLy8gU2kgc2UgZGVmaW5lbiBjb21vIEhUTUxTdHlsZUVsZW1lbnQsIHNlIGHDsWFkZW4gZGlyZWN0YW1lbnRlIGFsIGhlYWQuXHJcbiAgICBpZiAoc3R5bGVzIGluc3RhbmNlb2YgSFRNTFN0eWxlRWxlbWVudCkge1xyXG4gICAgICAgIGRvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoc3R5bGVzKVxyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG4gICAgLy8gU2kgc2UgZGVmaW5lbiBjb21vIENTU1N0eWxlU2hlZXQsIHNlIGHDsWFkZW4gYSBsYXMgaG9qYXMgZGUgZXN0aWxvIGFkb3B0YWRhcy5cclxuICAgIGlmIChzdHlsZXMgaW5zdGFuY2VvZiBDU1NTdHlsZVNoZWV0KSB7XHJcbiAgICAgICAgaWYgKCFkb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMuaW5jbHVkZXMoc3R5bGVzKSkge1xyXG4gICAgICAgICAgICBkb2N1bWVudC5hZG9wdGVkU3R5bGVTaGVldHMgPSBbLi4uZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzLCBzdHlsZXNdXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVyblxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNpIGVsIGNsaXAgbm8gZGVmaW5lIGVzdGlsb3MgZW4gY8OzZGlnbyB5IG5vIGVzdMOhbiBlbXBhcXVldGFkb3MsIHNlIGludGVudGEgY2FyZ2FyIGxhIGhvamEgZGUgZXN0aWxvcyBwb3IgZGVmZWN0byBcclxuICAgIC8vIHViaWNhZGEgZW4gbGEgbWlzbWEgdWJpY2FjacOzbiBxdWUgZWwgY2xpcC5cclxuICAgIGlmIChzdHlsZXMgPT0gbnVsbCAmJiAhX3NldHRpbmdzLnN0eWxlc0J1bmRsZWQpIHtcclxuICAgICAgICAvLyBUT0RPOiBNw6FzIHF1ZSB1biBmbGFnIHF1ZSBub3MgaW5kaXF1ZSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gZW1wYXF1ZXRhZG9zIG8gbm8sIGxvIHF1ZSByZWFsbWVudGUgbmVjZXNpdGFtb3MgZXMgXHJcbiAgICAgICAgLy8gdW5hIGRlZmluaWNpw7NuIGRlIGJ1bmRsZXMgY29uIGxhIGVzcGVjaWZpY2FjacOzbiBkZSBub21icmVzIG8gcGF0cm9uZXMgZGUgY2xpcHMgaW5jbHVpZG9zIGVuIGNhZGEgYnVuZGxlLCBkZSBcclxuICAgICAgICAvLyBmb3JtYSBxdWUgcG9kYW1vcyBpbnRyb2R1Y2lyIGFxdcOtIGxhIGzDs2dpY2EgZGUgY2FyZ2EgYWRlY3VhZGEuXHJcbiAgICAgICAgY29uc3QgcGF0aCA9IGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS8ke0NsaXAuZGVmYXVsdFN0eWxlc05hbWV9LmNzc2BcclxuXHJcbiAgICAgICAgbGV0IHJlc1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICByZXMgPSBhd2FpdCBmZXRjaChwYXRoKVxyXG5cclxuICAgICAgICAgICAgaWYgKHJlcy5vaykge1xyXG4gICAgICAgICAgICAgICAgc3R5bGVzID0gYXdhaXQgcmVzLnRleHQoKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBmZXRjaCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIjogJHtlcnIubWVzc2FnZX1gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlOiBlcnJcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghcmVzLm9rKSB7XHJcbiAgICAgICAgICAgIGlmIChyZXMuc3RhdHVzICE9PSA0MDQgJiYgcmVzLnN0YXR1cyAhPT0gNDEwKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gbG9hZCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIjogJHtyZXMuc3RhdHVzVGV4dH0gKCR7cmVzLnN0YXR1c30pYCwge1xyXG4gICAgICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkXHJcbiAgICAgICAgICAgICAgICB9KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAoX3NldHRpbmdzLmRlYnVnKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zb2xlLndhcm4oYE5vIHN0eWxlcyBmb3VuZCBmb3IgY2xpcCBcIiR7bmFtZX1cIiBhdCBcIiR7cGF0aH1cIi5gKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgICAgICAgICBcclxuICAgIH1cclxuXHJcbiAgICBpZiAoc3R5bGVzID09IG51bGwpIHtcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICBpZiAodHlwZW9mIHN0eWxlcyAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBJbnZhbGlkIHN0eWxlcyBmb3IgY2xpcCBcIiR7bmFtZX1cIjogc3RyaW5nLCBIVE1MU3R5bGVFbGVtZW50IG9yIENTU1N0eWxlU2hlZXQgcmVxdWlyZWQuYClcclxuICAgIH1cclxuXHJcbiAgICBzdHlsZXMgPSBzdHlsZXMudHJpbSgpXHJcblxyXG4gICAgaWYgKCFzdHlsZXMpIHtcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICBpZiAoIV9zdHlsZUVsZW1lbnQpIHtcclxuICAgICAgICBfc3R5bGVFbGVtZW50ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnc3R5bGUnKTtcclxuICAgICAgICBfc3R5bGVFbGVtZW50LmlkID0gJ2NsaXBzLXN0eWxlcyc7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudC5zZXRBdHRyaWJ1dGUoJ2RhdGEtc291cmNlJywgJ2NsaXBzJyk7XHJcbiAgICAgICAgZG9jdW1lbnQuaGVhZC5hcHBlbmRDaGlsZChfc3R5bGVFbGVtZW50KTtcclxuICAgIH1cclxuXHJcbiAgICBfc3R5bGVFbGVtZW50LnRleHRDb250ZW50ICs9IGBcXG4vKiAke25hbWV9ICovXFxuJHtzdHlsZXN9XFxuYDtcclxufVxyXG5cclxuLy8gR2xvYmFsIHNjb3BlXHJcbmlmICh3aW5kb3cpIHtcclxuICAgIHdpbmRvdy5jbGlwcyA9IGNsaXBzXHJcbn1cclxuXHJcbi8vIEV4cG9ydHNcclxuZXhwb3J0IGRlZmF1bHQgY2xpcHMiLCJpbXBvcnQgY2xpcHMgZnJvbSAnLi4vY2xpcHMuanMnXHJcbmltcG9ydCB1aSBmcm9tICdAZ29jbGlwcy91aS1raXQnXHJcblxyXG4vKipcclxuICogVGlwbyBkZSBjbGlwIGJhc2UgcGFyYSBsYSBkZWZpbmljacOzbiBkZSB2aXN0YXMgcXVlIHNlIHB1ZWRlbiBhYnJpciBkZW50cm8gZGUgdW4gdmlld3BvcnQuXHJcbiAqIEBjbGFzcyBWaWV3Q2xpcFxyXG4gKi9cclxuY2xpcHMuZGVmaW5lKCd2aWV3Jywge1xyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjY3JlYXRlICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfSxcclxuXHJcbiAgICAvKiogQHR5cGUge3N0cmluZ30gKi9cclxuICAgIHN0eWxlczogLypjc3MqL2BcclxuICAgICAgICAudmlldyB7XHJcbiAgICAgICAgICAgIGRpc3BsYXk6IGJsb2NrO1xyXG4gICAgICAgICAgICBwb3NpdGlvbjogYWJzb2x1dGU7XHJcbiAgICAgICAgICAgIHRvcDogMDtcclxuICAgICAgICAgICAgbGVmdDogMDtcclxuICAgICAgICAgICAgd2lkdGg6IDEwMCU7XHJcbiAgICAgICAgICAgIGhlaWdodDogMTAwJTtcclxuICAgICAgICAgICAgYm94LXNpemluZzogYm9yZGVyLWJveDsgICAgICAgICAgICBcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC52aWV3W2hpZGRlbl0ge1xyXG4gICAgICAgICAgICBvcGFjaXR5OiAwO1xyXG4gICAgICAgICAgICBkaXNwbGF5OiBub25lO1xyXG4gICAgICAgIH1cclxuICAgICAgICB0cmFuc2l0aW9uOiBvcGFjaXR5IDIwMG1zIGVhc2UsIGRpc3BsYXkgMjAwbXMgYWxsb3ctZGlzY3JldGU7XHJcbiAgICBgXHJcblxyXG59KVxyXG5cclxuXHJcbi8qKlxyXG4gKiBBbiBlbnRyeSBpbiBhIHZpZXdwb3J0J3MgbmF2aWdhdGlvbiBzdGFjay5cclxuICpcclxuICogQHR5cGVkZWYge09iamVjdH0gVmlld1N0YWNrRW50cnlcclxuICogQHByb3BlcnR5IHtzdHJpbmd9IHBhdGggVGhlIHBhdGggdXNlZCB0byBvcGVuIHRoZSB2aWV3LlxyXG4gKiBAcHJvcGVydHkge1ZpZXd9IHZpZXcgVGhlIHZpZXcgaW5zdGFuY2UgcmV0YWluZWQgZm9yIGJhY2sgbmF2aWdhdGlvbi5cclxuICogQHByaXZhdGVcclxuICovXHJcblxyXG4vKipcclxuICogVE9ETzogLi4uXHJcbiAqIEBjbGFzcyBWaWV3cG9ydENsaXBcclxuICovXHJcbmNsaXBzLmRlZmluZSgndmlld3BvcnQnLCB7XHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBleHRlbmRzOiAndmlldycsXHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBzdHlsZXM6IC8qY3NzKi9gXHJcbiAgICAgICAgLnZpZXdwb3J0IHt9XHJcbiAgICBgLFxyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjY3JlYXRlICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge1xyXG4gICAgICAgIHN1cGVyLmNyZWF0ZShvcHRpb25zKVxyXG4gICAgICAgIFxyXG4gICAgICAgIC8qKlxyXG4gICAgICAgICAqIE1hcGVvIGRlIHJ1dGFzLlxyXG4gICAgICAgICAqIEB0eXBlIHtWaWV3cG9ydFJvdXRlTm9kZVtdfVxyXG4gICAgICAgICAqL1xyXG4gICAgICAgIHRoaXMucm91dGVzID0gb3B0aW9ucy5yb3V0ZXMgfHwgW11cclxuXHJcbiAgICAgICAgLyoqXHJcbiAgICAgICAgICogUGlsYSBkZSBydXRhcyB5IHZpc3RhcyBjYXJnYWRhcy5cclxuICAgICAgICAgKiBAdHlwZSB7Vmlld1N0YWNrRW50cnlbXX1cclxuICAgICAgICAgKi9cclxuICAgICAgICB0aGlzLnN0YWNrID0gW11cclxuICAgIH0sXHJcblxyXG4gICAgLyoqIEBzZWUgQ2xpcCNyZW5kZXIgKi9cclxuICAgIGFzeW5jIHJlbmRlcihjdHgsIG9wdGlvbnMpIHtcclxuICAgICAgICByZXR1cm4gLypodG1sKi9gXHJcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ2aWV3cG9ydCB2aWV3XCI+PC9kaXY+XHJcbiAgICAgICAgYFxyXG4gICAgfSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIFRPRE86IERvY3VtZW50YXIuLi5cclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBwYXRoXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIG9wZW4ocGF0aCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgY29uc29sZS5sb2coYE9wZW5pbmcgJHtwYXRofS4uLmAsIG9wdGlvbnMpXHJcbiAgICAgICAgXHJcbiAgICAgICAgY29uc3Qgcm91dGUgPSB0aGlzLnJvdXRlcy5maW5kKHIgPT4gci5wYXRoID09PSBwYXRoKVxyXG4gICAgICAgIGlmICghcm91dGUpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgUm91dGUgbm90IGZvdW5kOiAke3BhdGh9YClcclxuICAgICAgICB9XHJcblxyXG5cclxuICAgICAgICBsZXQgdmlld1xyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICB2aWV3ID0gYXdhaXQgY2xpcHMuY3JlYXRlKHJvdXRlLnZpZXcsIHsgLi4ub3B0aW9ucyB9KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBjcmVhdGUgdmlldyAke3JvdXRlLnZpZXd9LmAsIHsgY2F1c2UgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIGF3YWl0IHZpZXcuaW5jbHVkZSh0aGlzLnJvb3QsIHsgLi4ub3B0aW9ucywgaGlkZGVuOiB0cnVlIH0pXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIGluY2x1ZGUgdmlldzogJHtyb3V0ZS52aWV3fSBvbiBwYXRoOiAke3BhdGh9LmAsIHsgY2F1c2UgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGN1cnJlbnRWaWV3ID0gdGhpcy5zdGFjay5hdCgtMSlcclxuXHJcbiAgICAgICAgY3VycmVudFZpZXcudG9nZ2xlKGZhbHNlLCB7IHJlbW92ZTogdHJ1ZSB9KVxyXG5cclxuICAgICAgICB2aWV3LnRvb2dsZSh0cnVlKVxyXG5cclxuICAgICAgICB0aGlzLnN0YWNrLnB1c2goe1xyXG4gICAgICAgICAgICBwYXRoLCB2aWV3XHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgcmV0dXJuIFxyXG4gICAgfSxcclxuXHJcbiAgICBhc3luYyBiYWNrKCkge1xyXG4gICAgICAgIGlmICh0aGlzLnN0YWNrLmxlbmd0aCA+IDEpIHtcclxuICAgICAgICAgICAgY29uc3QgY3VyciA9IHRoaXMuc3RhY2sucG9wKClcclxuICAgICAgICAgICAgY29uc3QgcHJldiA9IHRoaXMuc3RhY2suYXQoLTEpXHJcblxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbn0pXHJcbiJdLCJuYW1lcyI6WyJDbGlwRXJyb3IiXSwibWFwcGluZ3MiOiI7OztJQUFBLE1BQU0sWUFBWSxHQUFHO0lBQ3JCLElBQUksR0FBRyxFQUFFLE9BQU87SUFDaEIsSUFBSSxHQUFHLEVBQUUsTUFBTTtJQUNmLElBQUksR0FBRyxFQUFFLE1BQU07SUFDZixJQUFJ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LENBQUMsQ0FBQyxDQUFDLENBQUMsSUFBSSxDQUFDO0lBQzNFLFlBQVksUUFBUSxDQUFDLElBQUksQ0FBQyxJQUFJLEVBQUUsTUFBTSxFQUFFLE9BQU8sQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUNuRCxJQUFJLENBQUM7QUFDTDtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxHQUFHLEVBQUUsT0FBTyxFQUFFO0lBQy9CO0lBQ0EsUUFBUSxlQUFlLENBQUMsZ0JBQWdCLEVBQUUsSUFBSSxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUM7SUFDakU7SUFDQSxJQUFJLENBQUM7QUFDTDtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0EsSUFBSSxLQUFLLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztBQUNyQjtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBLElBQUksTUFBTSxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztBQUMxQjtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxPQUFPLEVBQUUsQ0FBQyxDQUFDO0FBQzVCO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0EsSUFBSSxNQUFNLE1BQU0sQ0FBQyxPQUFPLEVBQUU7SUFDMUI7SUFDQSxJQUFJLENBQUM7QUFDTDtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQSxJQUFJLEtBQUssQ0FBQyxPQUFPLEVBQUU7SUFDbkI7SUFDQSxJQUFJLENBQUM7QUFDTDtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQSxJQUFJLE1BQU0sQ0FBQyxJQUFJLEVBQUUsT0FBTyxFQUFFO0lBQzFCLFFBQVEsRUFBRSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLElBQUksRUFBRSxPQUFPLEVBQUM7SUFDM0MsSUFBSSxDQUFDO0FBQ0w7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJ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
