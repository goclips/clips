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

    return clips;

})();
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY2xpcHMtMC4wLjEuanMiLCJzb3VyY2VzIjpbIi4uL3V0aWwvZXNjYXBlLmpzIiwiLi4vLi4vdWkta2l0L2Rpc3QvdWkta2l0Lm1qcyIsIi4uL2NsaXBzLmpzIiwiLi4vYWRkLW9ucy92aWV3cy5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyJjb25zdCBIVE1MX0VTQ0FQRVMgPSB7XHJcbiAgICAnJic6ICcmYW1wOycsXHJcbiAgICAnPCc6ICcmbHQ7JyxcclxuICAgICc+JzogJyZndDsnLFxyXG4gICAgJ1wiJzogJyZxdW90OycsXHJcbiAgICBcIidcIjogJyYjMzk7J1xyXG59O1xyXG5cclxuZXhwb3J0IGRlZmF1bHQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogRXNjYXBhIGxvcyBjYXJhY3RlcmVzIGVzcGVjaWFsZXMgZW4gSFRNTC5cclxuICAgICAqIEBwYXJhbSB7Kn0geCBWYWxvciBlc3BlY2lmaWNhZG8uIFxyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gQ2FkZW5hIGVzY2FwYWRhLlxyXG4gICAgICovXHJcbiAgICBodG1sOiAoeCkgPT4gU3RyaW5nKHgpLnJlcGxhY2UoL1smPD5cIiddL2csIChjaCkgPT4gSFRNTF9FU0NBUEVTW2NoXSksXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBFc2NhcGEgbG9zIGNhcmFjdGVyZXMgZXNwZWNpYWxlcyBlbiBsaXRlcmFsZXMgZGUgcGxhbnRpbGxhLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHN0ciBDYWRlbmEgZXNwZWNpZmljYWRhLiBcclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IENhZGVuYSBlc2NhcGFkYS5cclxuICAgICAqL1xyXG4gICAgbGl0ZXJhbDogKHN0cikgPT4gc3RyXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcXFwvZywgXCJcXFxcXFxcXFwiKVxyXG4gICAgICAgIC5yZXBsYWNlKC9gL2csIFwiXFxcXGBcIilcclxuICAgICAgICAucmVwbGFjZSgvXFwkXFx7L2csIFwiXFxcXCR7XCIpXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcci9nLCBcIlxcXFxyXCIpXHJcblxyXG59OyIsInZhciB1aSA9IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEZvcmNlcyBhIHN5bmNocm9ub3VzIHJlZmxvdyBmb3IgdGhlIHNwZWNpZmllZCBlbGVtZW50cy5cclxuICAgICAqIEBwYXJhbSB7Li4uRWxlbWVudH0gZWxlbWVudHMgRWxlbWVudHMgd2hvc2UgbGF5b3V0IHNob3VsZCBiZSBmbHVzaGVkLlxyXG4gICAgICovXHJcbiAgICByZWZsb3c6IGZ1bmN0aW9uKC4uLmVsZW1lbnRzKSB7XHJcbiAgICAgICAgZm9yIChjb25zdCBlbCBvZiBlbGVtZW50cykge1xyXG4gICAgICAgICAgICB2b2lkIChlbC5vZmZzZXRXaWR0aCArIGVsLm9mZnNldEhlaWdodCk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxufTtcblxuLyoqXHJcbiAqIE1hcGEgZGUgZWxlbWVudG9zIGVuIG9jdWx0YWNpw7NuIHkgZW4gZXNwZXJhIGRlIHJlY2liaXIgZWwgZXZlbnRvIFwidHJhbnNpdGlvbmVuZFwiIHNvYnJlIGxhIHByb3BpZWRhZCBcInZpc2liaWxpdHlcIi5cclxuICogQHR5cGUge1dlYWtNYXA8RWxlbWVudCwgZnVuY3Rpb24+fVxyXG4gKiBAY29uc3RcclxuICovXHJcbmNvbnN0IG1hcCA9IG5ldyBXZWFrTWFwKCk7XHJcblxyXG4vKipcclxuICogQ29tcHJ1ZWJhIHNpIGZpbmFsaXphciBsYSB0cmFuc2ljacOzbiB2aW5jdWxhZGEgYWwgZWxlbWVudG8gZXNwZWNpZmljYWRvIGVuIGVsIGV2ZW50byBcInRyYW5zaXRpb25lbmRcIi5cclxuICogQHBhcmFtIHtUcmFuc2l0aW9uRXZlbnR9IGV2ZW50IEV2ZW50byBkZSB0cmFuc2ljacOzbiByZWNpYmlkby5cclxuICovXHJcbmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3RyYW5zaXRpb25lbmQnLCBldmVudCA9PiB7XHJcbiAgICBjb25zdCBkb25lID0gbWFwLmdldChldmVudC50YXJnZXQpO1xyXG4gICAgaWYgKGRvbmUgJiYgZXZlbnQucHJvcGVydHlOYW1lID09PSAndmlzaWJpbGl0eScpIHtcclxuICAgICAgICBtYXAuZGVsZXRlKGV2ZW50LnRhcmdldCk7XHJcbiAgICAgICAgZG9uZSgpO1xyXG4gICAgfVxyXG59LCB0cnVlKTtcclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgbmFtZSBvZiB0aGUgdHJhbnNpdGlvbiBlZmZlY3QgYXBwbGllZCB0byBhbiBlbGVtZW50IGJ5IGV4dHJhY3RpbmcgdGhlIG5hbWUgZnJvbSB0aGUgZmlyc3QgY2xhc3Mgd2l0aCB0aGUgXHJcbiAqIFwiZngtXCIgcHJlZml4LlxyXG4gKiBAcGFyYW0ge0VsZW1lbnR9IGVsIFNwZWNpZmllZCBlbGVtZW50LiBcclxuICogQHJldHVybiB7c3RyaW5nfG51bGx9IFRoZSBuYW1lIG9mIHRoZSB0cmFuc2l0aW9uIGVmZmVjdCBvciBudWxsIGlmIG5vIGVmZmVjdCBpcyBhcHBsaWVkLlxyXG4gKi9cclxuZnVuY3Rpb24gZWZmZWN0TmFtZShlbCkge1xyXG4gICAgZm9yIChjb25zdCBuYW1lIG9mIGVsLmNsYXNzTGlzdCkge1xyXG4gICAgICAgIGlmIChuYW1lLnN0YXJ0c1dpdGgoJ2Z4LScpICYmICFuYW1lLnN0YXJ0c1dpdGgoJ2Z4LS0nKSkge1xyXG4gICAgICAgICAgICByZXR1cm4gbmFtZS5zbGljZSgzKTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcbiAgICByZXR1cm4gbnVsbDtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBUb2dnbGUgdmlzaWJpbGl0eSBvZiBhbiBlbGVtZW50IGJ5IGFkZGluZyBvciByZW1vdmluZyB0aGUgXCJoaWRkZW5cIiBhdHRyaWJ1dGUuXHJcbiAqIEBwYXJhbSB7RWxlbWVudH0gZWwgQW4gZWxlbWVudC5cclxuICogQHBhcmFtIHtib29sZWFufE9iamVjdH0gW3Nob3ddIEluZGljYXRlcyB3aGV0aGVyIHRvIHNob3cgb3IgaGlkZSB0aGUgZWxlbWVudC4gSWYgbm90IHNwZWNpZmllZCwgdGhlIHZpc2liaWxpdHkgaXNcclxuICogc3dpdGNoZWQuIEluc3RlYWQsIHRoZSBmb2xsb3dpbmcgb3B0aW9ucyBjYW4gYmUgc3BlY2lmaWVkLlxyXG4gKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIE9wdGlvbnMuXHJcbiAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuc2hvd10gSW5kaWNhdGVzIHdoZXRoZXIgdG8gc2hvdyBvciBoaWRlIHRoZSBlbGVtZW50LlxyXG4gKiBAcGFyYW0ge3N0cmluZ30gW29wdGlvbnMudHJhbnNpdGlvbl0gVHJhbnNpdGlvbiBlZmZlY3QgdG8gYXBwbHkgdG8gdGhlIGVsZW1lbnQuXHJcbiAqIEBwYXJhbSB7bnVtYmVyfSBbb3B0aW9ucy5kdXJhdGlvbl0gRHVyYXRpb24gb2YgdGhlIHRyYW5zaXRpb24gaW4gc2Vjb25kcy5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5yZXZlcnNlXSBJbmRpY2F0ZXMgd2hldGhlciB0byBhcHBseSB0aGUgcmV2ZXJzZSBtb2RpZmllciB0byB0aGUgdHJhbnNpdGlvbi5cclxuICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5yZW1vdmVdIEluZGljYXRlcyB3aGV0aGVyIHRvIHJlbW92ZSB0aGUgZWxlbWVudCBmcm9tIHRoZSBET00gd2hlbiBoaWRpbmcuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBbb3B0aW9ucy5wc2V1ZG9dIFBzZXVkby1lbGVtZW50IHVzZWQgdG8gY2hlY2sgdGhlIHRyYW5zaXRpb24sIHN1Y2ggYXMgXCI6OmJlZm9yZVwiIG9yIFwiOjphZnRlclwiLlxyXG4gKiBAcGFyYW0ge2Jvb2xlYW59IFtvcHRpb25zLmRpc3BsYXlOb25lPXRydWVdIEluZGljYXRlcyB3aGV0aGVyIHRvIHNldCBkaXNwbGF5IHRvIFwibm9uZVwiIHdoZW4gaGlkaW5nLlxyXG4gKiBAYXN5bmNcclxuICovXHJcbnVpLnRvZ2dsZSA9IGZ1bmN0aW9uIChlbCwgc2hvdywgb3B0aW9ucykge1xyXG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKHJlc29sdmUgPT4ge1xyXG4gICAgICAgIC8vIFRyYXRhbWllbnRvIGRlIHBhcsOhbWV0cm9zLlxyXG4gICAgICAgIGlmICh0eXBlb2Ygc2hvdyA9PT0gJ29iamVjdCcgJiYgc2hvdyAhPT0gbnVsbCkge1xyXG4gICAgICAgICAgICBvcHRpb25zID0gc2hvdztcclxuICAgICAgICAgICAgc2hvdyA9IG9wdGlvbnMuc2hvdztcclxuICAgICAgICB9IGVsc2Uge1xyXG4gICAgICAgICAgICBvcHRpb25zID0gb3B0aW9ucyB8fCB7fTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGRldGVybWluYSBzaSBtb3N0cmFyIHUgb2N1bHRhciBlbCBlbGVtZW50by5cclxuICAgICAgICBpZiAoc2hvdyA9PT0gbnVsbCB8fCBzaG93ID09PSB1bmRlZmluZWQpIHtcclxuICAgICAgICAgICAgc2hvdyA9IGVsLmhpZGRlbjtcclxuICAgICAgICB9IGVsc2UgaWYgKHNob3cgPT09ICFlbC5oaWRkZW4pIHtcclxuICAgICAgICAgICAgcmVzb2x2ZSgpO1xyXG4gICAgICAgICAgICByZXR1cm47XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTaSBlbCBlbGVtZW50byBlc3TDoSBlbiBlc3BlcmEgZGUgcmVjaWJpciBlbCBldmVudG8gXCJ0cmFuc2l0aW9uZW5kXCIgc2UgZWxpbWluYSBsYSBlbnRyYWRhIGNvcnJlc3BvbmRpZW50ZS5cclxuICAgICAgICBtYXAuZGVsZXRlKGVsKTtcclxuXHJcbiAgICAgICAgLy8gU2UgZXZhbMO6YSBsYSB0cmFuc2ljacOzbiBhIHJlYWxpemFyIGVzcGVjaWZpY2FkYSBlbiBvcGNpb25lcyBvIG1lZGlhbnRlIGxhIGNsYXNlIGRlIGVmZWN0byBhcGxpY2FkYS5cclxuICAgICAgICBjb25zdCBlZmZlY3QgPSBlZmZlY3ROYW1lKGVsKTtcclxuICAgICAgICBjb25zdCB0cmFuc2l0aW9uID0gb3B0aW9ucy50cmFuc2l0aW9uIHx8IGVmZmVjdDtcclxuICAgICAgICBpZiAodHJhbnNpdGlvbiAhPT0gZWZmZWN0KSB7XHJcbiAgICAgICAgICAgIGlmIChlZmZlY3QpIHtcclxuICAgICAgICAgICAgICAgIGVsLmNsYXNzTGlzdC5yZW1vdmUoYGZ4LSR7ZWZmZWN0fWApO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIGlmICghWydub25lJywgJ2N1c3RvbSddLmluY2x1ZGVzKHRyYW5zaXRpb24pKSB7XHJcbiAgICAgICAgICAgICAgICBlbC5jbGFzc0xpc3QuYWRkKGBmeC0ke3RyYW5zaXRpb259YCk7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcbiAgICAgICAgaWYgKG9wdGlvbnMuZHVyYXRpb24pIHtcclxuICAgICAgICAgICAgZWwuc3R5bGUudHJhbnNpdGlvbkR1cmF0aW9uID0gYCR7b3B0aW9ucy5kdXJhdGlvbn1zYDtcclxuICAgICAgICB9XHJcbiAgICAgICAgZWwuY2xhc3NMaXN0LnRvZ2dsZSgnZngtLXJldmVyc2UnLCAhIW9wdGlvbnMucmV2ZXJzZSk7XHJcblxyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBsYSBwcm9waWVkYWQgXCJkaXNwbGF5XCIgYWwgdmlzdWFsaXphciBlbCBlbGVtZW50by5cclxuICAgICAgICBpZiAoc2hvdyAmJiBlbC5zdHlsZS5kaXNwbGF5ID09PSAnbm9uZScpIHtcclxuICAgICAgICAgICAgZWwuc3R5bGUuZGlzcGxheSA9ICcnO1xyXG4gICAgICAgIH1cclxuICAgICAgICAvLyBTZSBmdWVyemEgZWwgcmVmbG93IGVuIGN1YWxxdWllciBjYXNvLlxyXG4gICAgICAgIGVsLm9mZnNldFdpZHRoICsgZWwub2Zmc2V0SGVpZ2h0O1xyXG5cclxuICAgICAgICAvLyBTZSBhw7FhZGUgbyBlbGltaW5hIGVsIGF0cmlidXRvIGhpZGRlbi5cclxuICAgICAgICBlbC5oaWRkZW4gPSAhc2hvdztcclxuXHJcbiAgICAgICAgLy8gU2kgc2UgZXN0w6EgdmlzdWFsaXphbmRvIGVsIGVsZW1lbnRvLCBzZSByZXN1ZWx2ZSBkaXJlY3RhbWVudGUgbGEgcHJvbWVzYS5cclxuICAgICAgICBpZiAoc2hvdykge1xyXG4gICAgICAgICAgICByZXNvbHZlKCk7XHJcbiAgICAgICAgICAgIHJldHVybjtcclxuICAgICAgICB9XHJcbiAgICAgICAgLy8gRW4gY2FzbyBkZSBvY3VsdGFjacOzbiwgc2UgZXNwZXJhIHF1ZSBmaW5hbGljZSBsYSB0cmFuc2ljacOzbi5cclxuICAgICAgICBjb25zdCBjcyA9IHdpbmRvdy5nZXRDb21wdXRlZFN0eWxlKGVsLCBvcHRpb25zLnBzZXVkbyk7XHJcbiAgICAgICAgY29uc3QgZG9uZSA9ICgpID0+IHtcclxuICAgICAgICAgICAgaWYgKG9wdGlvbnMucmVtb3ZlKSB7XHJcbiAgICAgICAgICAgICAgICBlbC5yZW1vdmUoKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICBpZiAob3B0aW9ucy5kaXNwbGF5Tm9uZSA9PT0gdW5kZWZpbmVkIHx8IG9wdGlvbnMuZGlzcGxheU5vbmUpIHtcclxuICAgICAgICAgICAgICAgIGVsLnN0eWxlLmRpc3BsYXkgPSAnbm9uZSc7XHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgcmVzb2x2ZSgpO1xyXG4gICAgICAgIH07XHJcbiAgICAgICAgLy8gU2UgY29tcHJ1ZWJhIHNpIGxhIHRyYW5zaWNpw7NuIGFwbGljYSBzb2JyZSBsYSBwcm9waWVkYWQgXCJ2aXNpYmlsaXR5XCIgeSBzaSBlbCBlbGVtZW50byBlcyB2aXNpYmxlLCBlbiBjdXlvIFxyXG4gICAgICAgIC8vIGNhc28gc2UgZXNwZXJhIGVsIGV2ZW50byBcInRyYW5zaXRpb25lbmRcIi5cclxuICAgICAgICBpZiAoL1xcYihhbGx8dmlzaWJpbGl0eSlcXGIvaS50ZXN0KGNzLmdldFByb3BlcnR5VmFsdWUoJ3RyYW5zaXRpb24tcHJvcGVydHknKSkgJiZcclxuICAgICAgICAgICAgICAgIGNzLmdldFByb3BlcnR5VmFsdWUoJ3Zpc2liaWxpdHknKSA9PT0gJ3Zpc2libGUnKSB7XHJcbiAgICAgICAgICAgIG1hcC5zZXQoZWwsIGRvbmUpO1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGRvbmUoKTtcclxuICAgICAgICB9XHJcbiAgICB9KTtcclxufTtcclxuXHJcbi8qKlxyXG4gKiBDaGVja3MgaWYgYW4gZWxlbWVudCBpcyB2aXNpYmxlIGJ5IHZlcmlmeWluZyB0aGUgaGlkZGVuIGF0dHJpYnV0ZS5cclxuICogQHBhcmFtIHtFbGVtZW50fSBlbCBTcGVjaWZpZWQgZWxlbWVudC5cclxuICogQHJldHVybnMge2Jvb2xlYW59IFRydWUgaWYgdGhlIGVsZW1lbnQgaXMgdmlzaWJsZSwgZmFsc2Ugb3RoZXJ3aXNlLlxyXG4gKi9cclxudWkuaXNWaXNpYmxlID0gZnVuY3Rpb24gKGVsKSB7XHJcbiAgICByZXR1cm4gIWVsLmhpZGRlbjtcclxufTtcclxuXHJcbnVpLnRvZ2dsZTtcblxuY29uc3QgZWFzaW5nID0ge1xyXG5cclxuICAgIGxpbmVhcjogdCA9PiB0LFxyXG5cclxuICAgIGVhc2VJbjogdCA9PiB0ICogdCAqIHQsXHJcblxyXG4gICAgZWFzZU91dDogdCA9PiAxIC0gTWF0aC5wb3coMSAtIHQsIDMpLFxyXG5cclxuICAgIGVhc2VJbk91dDogdCA9PiAoXHJcbiAgICAgICAgdCA8IDAuNVxyXG4gICAgICAgICAgICA/IDQgKiB0ICogdCAqIHRcclxuICAgICAgICAgICAgOiAxIC0gTWF0aC5wb3coLTIgKiB0ICsgMiwgMykgLyAyXHJcbiAgICApXHJcblxyXG59O1xuXG4vKipcclxuICogQWN0aXZlIHNjcm9sbCBhbmltYXRpb25zLlxyXG4gKiBAdHlwZSB7V2Vha01hcDxXaW5kb3d8RWxlbWVudCwgeyBmcmFtZTogbnVtYmVyLCBjYW5jZWw6ICgpID0+IHZvaWQgfT59XHJcbiAqL1xyXG5jb25zdCBhY3RpdmVBbmltYXRpb25zID0gbmV3IFdlYWtNYXAoKTtcclxuXHJcbi8qKlxyXG4gKiBTbW9vdGhseSBzY3JvbGxzIGFuIGVsZW1lbnQgdG8gdGhlIHNwZWNpZmllZCBwb3NpdGlvbi4gV2hlbiB0aGUgZmlyc3QgYXJndW1lbnQgaXMgb21pdHRlZCwgdGhlIHdpbmRvdyBvYmplY3QgaXMgdXNlZC5cclxuICogQHBhcmFtIHtXaW5kb3d8RWxlbWVudHxPYmplY3R9IGVsZW1lbnRcclxuICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXVxyXG4gKiBAcGFyYW0ge251bWJlcnxudWxsfSBbb3B0aW9ucy50b3BdXHJcbiAqIEBwYXJhbSB7bnVtYmVyfG51bGx9IFtvcHRpb25zLmxlZnRdXHJcbiAqIEBwYXJhbSB7bnVtYmVyfSBbb3B0aW9ucy5kdXJhdGlvbj0wLjM1XVxyXG4gKiBAcGFyYW0ge3N0cmluZ3xmdW5jdGlvbihudW1iZXIpOiBudW1iZXJ9IFtvcHRpb25zLmVhc2luZz0nZWFzZU91dCddXHJcbiAqIEBhc3luY1xyXG4gKi9cclxudWkuc2Nyb2xsVG8gPSBmdW5jdGlvbiAoZWxlbWVudCwgb3B0aW9ucykge1xyXG4gICAgaWYgKCFpc1Njcm9sbGFibGVFbGVtZW50KGVsZW1lbnQpKSB7XHJcbiAgICAgICAgb3B0aW9ucyA9IGVsZW1lbnQgfHwge307XHJcbiAgICAgICAgZWxlbWVudCA9IHdpbmRvdztcclxuICAgIH1cclxuICAgIGNvbnN0IHtcclxuICAgICAgICB0b3AgPSBudWxsLFxyXG4gICAgICAgIGxlZnQgPSBudWxsLFxyXG4gICAgICAgIGR1cmF0aW9uID0gMC4zNSxcclxuICAgICAgICBlYXNpbmc6IGVhc2luZ09wID0gJ2Vhc2VPdXQnXHJcbiAgICB9ID0gb3B0aW9ucztcclxuXHJcbiAgICBjYW5jZWxTY3JvbGwoZWxlbWVudCk7XHJcblxyXG4gICAgY29uc3QgZWFzaW5nRm4gPSB0eXBlb2YgZWFzaW5nT3AgPT09ICdmdW5jdGlvbicgPyBlYXNpbmdPcCA6IGVhc2luZ1tlYXNpbmdPcF0gfHwgZWFzaW5nLmVhc2VPdXQ7XHJcblxyXG4gICAgY29uc3Qgc3RhcnRUb3AgPSBnZXRTY3JvbGxUb3AoZWxlbWVudCk7XHJcbiAgICBjb25zdCBzdGFydExlZnQgPSBnZXRTY3JvbGxMZWZ0KGVsZW1lbnQpO1xyXG5cclxuICAgIGNvbnN0IGVuZFRvcCA9IHRvcCA/PyBzdGFydFRvcDtcclxuICAgIGNvbnN0IGVuZExlZnQgPSBsZWZ0ID8/IHN0YXJ0TGVmdDtcclxuXHJcbiAgICBjb25zdCBkZWx0YVRvcCA9IGVuZFRvcCAtIHN0YXJ0VG9wO1xyXG4gICAgY29uc3QgZGVsdGFMZWZ0ID0gZW5kTGVmdCAtIHN0YXJ0TGVmdDtcclxuXHJcbiAgICBpZiAoZGVsdGFUb3AgPT09IDAgJiYgZGVsdGFMZWZ0ID09PSAwKSB7XHJcbiAgICAgICAgcmV0dXJuIFByb21pc2UucmVzb2x2ZSh7IGNvbXBsZXRlZDogdHJ1ZSB9KTtcclxuICAgIH1cclxuXHJcbiAgICBpZiAoZHVyYXRpb24gPD0gMCkge1xyXG4gICAgICAgIHNldFNjcm9sbChlbGVtZW50LCBlbmRMZWZ0LCBlbmRUb3ApO1xyXG4gICAgICAgIHJldHVybiBQcm9taXNlLnJlc29sdmUoeyBjb21wbGV0ZWQ6IHRydWUgfSk7XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3Qgc3RhcnRUaW1lID0gcGVyZm9ybWFuY2Uubm93KCk7XHJcblxyXG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKHJlc29sdmUgPT4ge1xyXG4gICAgICAgIGNvbnN0IGFuaW1hdGlvbiA9IHtcclxuICAgICAgICAgICAgY2FuY2VsOiAoKSA9PiByZXNvbHZlKHsgY29tcGxldGVkOiBmYWxzZSB9KVxyXG4gICAgICAgIH07XHJcbiAgICAgICAgYWN0aXZlQW5pbWF0aW9ucy5zZXQoZWxlbWVudCwgYW5pbWF0aW9uKTtcclxuXHJcbiAgICAgICAgY29uc3QgdGljayA9IG5vdyA9PiB7XHJcbiAgICAgICAgICAgIGNvbnN0IHByb2dyZXNzID0gTWF0aC5taW4oKG5vdyAtIHN0YXJ0VGltZSkgLyAoZHVyYXRpb24gKiAxMDAwKSwgMSk7XHJcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gZWFzaW5nRm4ocHJvZ3Jlc3MpO1xyXG4gICAgICAgICAgICBzZXRTY3JvbGwoZWxlbWVudCwgc3RhcnRMZWZ0ICsgZGVsdGFMZWZ0ICogdmFsdWUsIHN0YXJ0VG9wICsgZGVsdGFUb3AgKiB2YWx1ZSk7XHJcbiAgICAgICAgICAgIGlmIChwcm9ncmVzcyA8IDEpIHtcclxuICAgICAgICAgICAgICAgIGFuaW1hdGlvbi5mcmFtZSA9IHJlcXVlc3RBbmltYXRpb25GcmFtZSh0aWNrKTtcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIGFjdGl2ZUFuaW1hdGlvbnMuZGVsZXRlKGVsZW1lbnQpO1xyXG4gICAgICAgICAgICAgICAgcmVzb2x2ZSh7IGNvbXBsZXRlZDogdHJ1ZSB9KTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH07XHJcbiAgICAgICAgYW5pbWF0aW9uLmZyYW1lID0gcmVxdWVzdEFuaW1hdGlvbkZyYW1lKHRpY2spO1xyXG4gICAgfSk7XHJcbn07XHJcblxyXG4vKipcclxuICogQ2FuY2VscyB0aGUgY3VycmVudCBzY3JvbGwgYW5pbWF0aW9uIGZvciBhbiBlbGVtZW50LlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqL1xyXG5mdW5jdGlvbiBjYW5jZWxTY3JvbGwoZWxlbWVudCkge1xyXG4gICAgY29uc3QgYW5pbWF0aW9uID0gYWN0aXZlQW5pbWF0aW9ucy5nZXQoZWxlbWVudCk7XHJcbiAgICBpZiAoIWFuaW1hdGlvbikge1xyXG4gICAgICAgIHJldHVybjtcclxuICAgIH1cclxuICAgIGNhbmNlbEFuaW1hdGlvbkZyYW1lKGFuaW1hdGlvbi5mcmFtZSk7XHJcbiAgICBhY3RpdmVBbmltYXRpb25zLmRlbGV0ZShlbGVtZW50KTtcclxuICAgIGFuaW1hdGlvbi5jYW5jZWwoKTtcclxufVxyXG5cclxuLyoqXHJcbiAqIFJldHVybnMgd2hldGhlciB0aGUgdmFsdWUgY2FuIGJlIHVzZWQgYXMgYSBzY3JvbGwgdGFyZ2V0LlxyXG4gKiBAcGFyYW0geyp9IHZhbHVlXHJcbiAqIEByZXR1cm5zIHtib29sZWFufVxyXG4gKi9cclxuZnVuY3Rpb24gaXNTY3JvbGxhYmxlRWxlbWVudCh2YWx1ZSkge1xyXG4gICAgcmV0dXJuIHZhbHVlID09PSB3aW5kb3cgfHwgKHZhbHVlICYmIHR5cGVvZiB2YWx1ZS5zY3JvbGxUb3AgPT09ICdudW1iZXInICYmIHR5cGVvZiB2YWx1ZS5zY3JvbGxMZWZ0ID09PSAnbnVtYmVyJyk7XHJcbn1cclxuXHJcblxyXG4vKipcclxuICogUmV0dXJucyB0aGUgY3VycmVudCB2ZXJ0aWNhbCBzY3JvbGwgcG9zaXRpb24uXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR9IGVsZW1lbnRcclxuICogQHJldHVybnMge251bWJlcn1cclxuICovXHJcbmZ1bmN0aW9uIGdldFNjcm9sbFRvcChlbGVtZW50KSB7XHJcbiAgICByZXR1cm4gZWxlbWVudCA9PT0gd2luZG93ID8gd2luZG93LnNjcm9sbFkgOiBlbGVtZW50LnNjcm9sbFRvcDtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBSZXR1cm5zIHRoZSBjdXJyZW50IGhvcml6b250YWwgc2Nyb2xsIHBvc2l0aW9uLlxyXG4gKiBAcGFyYW0ge1dpbmRvd3xFbGVtZW50fSBlbGVtZW50XHJcbiAqIEByZXR1cm5zIHtudW1iZXJ9XHJcbiAqL1xyXG5mdW5jdGlvbiBnZXRTY3JvbGxMZWZ0KGVsZW1lbnQpIHtcclxuICAgIHJldHVybiBlbGVtZW50ID09PSB3aW5kb3cgPyB3aW5kb3cuc2Nyb2xsWCA6IGVsZW1lbnQuc2Nyb2xsTGVmdDtcclxufVxyXG5cclxuXHJcbi8qKlxyXG4gKiBTZXRzIHRoZSBzY3JvbGwgcG9zaXRpb24uXHJcbiAqIEBwYXJhbSB7V2luZG93fEVsZW1lbnR9IGVsZW1lbnRcclxuICogQHBhcmFtIHtudW1iZXJ9IGxlZnRcclxuICogQHBhcmFtIHtudW1iZXJ9IHRvcFxyXG4gKi9cclxuZnVuY3Rpb24gc2V0U2Nyb2xsKGVsZW1lbnQsIGxlZnQsIHRvcCkge1xyXG4gICAgaWYgKGVsZW1lbnQgPT09IHdpbmRvdykge1xyXG4gICAgICAgIHdpbmRvdy5zY3JvbGxUbyh7IGxlZnQsIHRvcCwgYmVoYXZpb3I6ICdhdXRvJyB9KTtcclxuICAgICAgICByZXR1cm47XHJcbiAgICB9XHJcbiAgICBlbGVtZW50LnNjcm9sbExlZnQgPSBsZWZ0O1xyXG4gICAgZWxlbWVudC5zY3JvbGxUb3AgPSB0b3A7XHJcbn1cclxuXHJcbi8vIEV4cG9ydFxyXG51aS5zY3JvbGxUbztcblxuLy8gU2UgZXhwb25lIGxhIGludGVyZmF6IGdsb2JhbCBcInVpXCIgZW4gZWwgY29udGV4dG8gZGVsIG9iamV0byBcIndpbmRvd1wiIHNpIG5vIGV4aXN0ZSBwcmV2aWFtZW50ZS5cclxuaWYgKHdpbmRvdyAmJiAhd2luZG93LnVpKSB7XHJcbiAgICB3aW5kb3cudWkgPSB1aTtcclxufVxuXG5leHBvcnQgeyB1aSBhcyBkZWZhdWx0IH07XG4vLyMgc291cmNlTWFwcGluZ1VSTD1kYXRhOmFwcGxpY2F0aW9uL2pzb247Y2hhcnNldD11dGYtODtiYXNlNjQsZXlKMlpYSnphVzl1SWpvekxDSm1hV3hsSWpvaWRXa3RhMmwwTG0xcWN5SXNJbk52ZFhKalpYTWlPbHNpTGk0dlkyOXlaUzVxY3lJc0lpNHVMMkZrWkMxdmJuTXZkRzluWjJ4bExtcHpJaXdpTGk0dmRYUnBiQzlsWVhOcGJtY3Vhbk1pTENJdUxpOWhaR1F0YjI1ekwzTmpjbTlzYkMxMGJ5NXFjeUlzSWk0dUwybHVaR1Y0TG1weklsMHNJbk52ZFhKalpYTkRiMjUwWlc1MElqcGJJbVY0Y0c5eWRDQmtaV1poZFd4MElIdGNjbHh1WEhKY2JpQWdJQ0F2S2lwY2NseHVJQ0FnSUNBcUlFWnZjbU5sY3lCaElITjVibU5vY205dWIzVnpJSEpsWm14dmR5Qm1iM0lnZEdobElITndaV05wWm1sbFpDQmxiR1Z0Wlc1MGN5NWNjbHh1SUNBZ0lDQXFJRUJ3WVhKaGJTQjdMaTR1Uld4bGJXVnVkSDBnWld4bGJXVnVkSE1nUld4bGJXVnVkSE1nZDJodmMyVWdiR0Y1YjNWMElITm9iM1ZzWkNCaVpTQm1iSFZ6YUdWa0xseHlYRzRnSUNBZ0lDb3ZYSEpjYmlBZ0lDQnlaV1pzYjNjNklHWjFibU4wYVc5dUtDNHVMbVZzWlcxbGJuUnpLU0I3WEhKY2JpQWdJQ0FnSUNBZ1ptOXlJQ2hqYjI1emRDQmxiQ0J2WmlCbGJHVnRaVzUwY3lrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCMmIybGtJQ2hsYkM1dlptWnpaWFJYYVdSMGFDQXJJR1ZzTG05bVpuTmxkRWhsYVdkb2RDazdYSEpjYmlBZ0lDQWdJQ0FnZlZ4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1ZlRzaUxDSnBiWEJ2Y25RZ2RXa2dabkp2YlNBbkxpNHZZMjl5WlNjN1hISmNibHh5WEc0dktpcGNjbHh1SUNvZ1RXRndZU0JrWlNCbGJHVnRaVzUwYjNNZ1pXNGdiMk4xYkhSaFkybkRzMjRnZVNCbGJpQmxjM0JsY21FZ1pHVWdjbVZqYVdKcGNpQmxiQ0JsZG1WdWRHOGdYQ0owY21GdWMybDBhVzl1Wlc1a1hDSWdjMjlpY21VZ2JHRWdjSEp2Y0dsbFpHRmtJRndpZG1semFXSnBiR2wwZVZ3aUxseHlYRzRnS2lCQWRIbHdaU0I3VjJWaGEwMWhjRHhGYkdWdFpXNTBMQ0JtZFc1amRHbHZiajU5WEhKY2JpQXFJRUJqYjI1emRGeHlYRzRnS2k5Y2NseHVZMjl1YzNRZ2JXRndJRDBnYm1WM0lGZGxZV3ROWVhBb0tUdGNjbHh1WEhKY2JpOHFLbHh5WEc0Z0tpQkRiMjF3Y25WbFltRWdjMmtnWm1sdVlXeHBlbUZ5SUd4aElIUnlZVzV6YVdOcHc3TnVJSFpwYm1OMWJHRmtZU0JoYkNCbGJHVnRaVzUwYnlCbGMzQmxZMmxtYVdOaFpHOGdaVzRnWld3Z1pYWmxiblJ2SUZ3aWRISmhibk5wZEdsdmJtVnVaRndpTGx4eVhHNGdLaUJBY0dGeVlXMGdlMVJ5WVc1emFYUnBiMjVGZG1WdWRIMGdaWFpsYm5RZ1JYWmxiblJ2SUdSbElIUnlZVzV6YVdOcHc3TnVJSEpsWTJsaWFXUnZMbHh5WEc0Z0tpOWNjbHh1Wkc5amRXMWxiblF1WVdSa1JYWmxiblJNYVhOMFpXNWxjaWduZEhKaGJuTnBkR2x2Ym1WdVpDY3NJR1YyWlc1MElEMCtJSHRjY2x4dUlDQWdJR052Ym5OMElHUnZibVVnUFNCdFlYQXVaMlYwS0dWMlpXNTBMblJoY21kbGRDazdYSEpjYmlBZ0lDQnBaaUFvWkc5dVpTQW1KaUJsZG1WdWRDNXdjbTl3WlhKMGVVNWhiV1VnUFQwOUlDZDJhWE5wWW1sc2FYUjVKeWtnZTF4eVhHNGdJQ0FnSUNBZ0lHMWhjQzVrWld4bGRHVW9aWFpsYm5RdWRHRnlaMlYwS1R0Y2NseHVJQ0FnSUNBZ0lDQmtiMjVsS0NrN1hISmNiaUFnSUNCOVhISmNibjBzSUhSeWRXVXBPMXh5WEc1Y2NseHVYSEpjYmk4cUtseHlYRzRnS2lCU1pYUjFjbTV6SUhSb1pTQnVZVzFsSUc5bUlIUm9aU0IwY21GdWMybDBhVzl1SUdWbVptVmpkQ0JoY0hCc2FXVmtJSFJ2SUdGdUlHVnNaVzFsYm5RZ1lua2daWGgwY21GamRHbHVaeUIwYUdVZ2JtRnRaU0JtY205dElIUm9aU0JtYVhKemRDQmpiR0Z6Y3lCM2FYUm9JSFJvWlNCY2NseHVJQ29nWENKbWVDMWNJaUJ3Y21WbWFYZ3VYSEpjYmlBcUlFQndZWEpoYlNCN1JXeGxiV1Z1ZEgwZ1pXd2dVM0JsWTJsbWFXVmtJR1ZzWlcxbGJuUXVJRnh5WEc0Z0tpQkFjbVYwZFhKdUlIdHpkSEpwYm1kOGJuVnNiSDBnVkdobElHNWhiV1VnYjJZZ2RHaGxJSFJ5WVc1emFYUnBiMjRnWldabVpXTjBJRzl5SUc1MWJHd2dhV1lnYm04Z1pXWm1aV04wSUdseklHRndjR3hwWldRdVhISmNiaUFxTDF4eVhHNW1kVzVqZEdsdmJpQmxabVpsWTNST1lXMWxLR1ZzS1NCN1hISmNiaUFnSUNCbWIzSWdLR052Ym5OMElHNWhiV1VnYjJZZ1pXd3VZMnhoYzNOTWFYTjBLU0I3WEhKY2JpQWdJQ0FnSUNBZ2FXWWdLRzVoYldVdWMzUmhjblJ6VjJsMGFDZ25abmd0SnlrZ0ppWWdJVzVoYldVdWMzUmhjblJ6VjJsMGFDZ25abmd0TFNjcEtTQjdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lISmxkSFZ5YmlCdVlXMWxMbk5zYVdObEtETXBPMXh5WEc0Z0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUgxY2NseHVJQ0FnSUhKbGRIVnliaUJ1ZFd4c08xeHlYRzU5WEhKY2JseHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlGUnZaMmRzWlNCMmFYTnBZbWxzYVhSNUlHOW1JR0Z1SUdWc1pXMWxiblFnWW5rZ1lXUmthVzVuSUc5eUlISmxiVzkyYVc1bklIUm9aU0JjSW1ocFpHUmxibHdpSUdGMGRISnBZblYwWlM1Y2NseHVJQ29nUUhCaGNtRnRJSHRGYkdWdFpXNTBmU0JsYkNCQmJpQmxiR1Z0Wlc1MExseHlYRzRnS2lCQWNHRnlZVzBnZTJKdmIyeGxZVzU4VDJKcVpXTjBmU0JiYzJodmQxMGdTVzVrYVdOaGRHVnpJSGRvWlhSb1pYSWdkRzhnYzJodmR5QnZjaUJvYVdSbElIUm9aU0JsYkdWdFpXNTBMaUJKWmlCdWIzUWdjM0JsWTJsbWFXVmtMQ0IwYUdVZ2RtbHphV0pwYkdsMGVTQnBjMXh5WEc0Z0tpQnpkMmwwWTJobFpDNGdTVzV6ZEdWaFpDd2dkR2hsSUdadmJHeHZkMmx1WnlCdmNIUnBiMjV6SUdOaGJpQmlaU0J6Y0dWamFXWnBaV1F1WEhKY2JpQXFJRUJ3WVhKaGJTQjdUMkpxWldOMGZTQmJiM0IwYVc5dWMxMGdUM0IwYVc5dWN5NWNjbHh1SUNvZ1FIQmhjbUZ0SUh0aWIyOXNaV0Z1ZlNCYmIzQjBhVzl1Y3k1emFHOTNYU0JKYm1ScFkyRjBaWE1nZDJobGRHaGxjaUIwYnlCemFHOTNJRzl5SUdocFpHVWdkR2hsSUdWc1pXMWxiblF1WEhKY2JpQXFJRUJ3WVhKaGJTQjdjM1J5YVc1bmZTQmJiM0IwYVc5dWN5NTBjbUZ1YzJsMGFXOXVYU0JVY21GdWMybDBhVzl1SUdWbVptVmpkQ0IwYnlCaGNIQnNlU0IwYnlCMGFHVWdaV3hsYldWdWRDNWNjbHh1SUNvZ1FIQmhjbUZ0SUh0dWRXMWlaWEo5SUZ0dmNIUnBiMjV6TG1SMWNtRjBhVzl1WFNCRWRYSmhkR2x2YmlCdlppQjBhR1VnZEhKaGJuTnBkR2x2YmlCcGJpQnpaV052Ym1SekxseHlYRzRnS2lCQWNHRnlZVzBnZTJKdmIyeGxZVzU5SUZ0dmNIUnBiMjV6TG5KbGRtVnljMlZkSUVsdVpHbGpZWFJsY3lCM2FHVjBhR1Z5SUhSdklHRndjR3g1SUhSb1pTQnlaWFpsY25ObElHMXZaR2xtYVdWeUlIUnZJSFJvWlNCMGNtRnVjMmwwYVc5dUxseHlYRzRnS2lCQWNHRnlZVzBnZTJKdmIyeGxZVzU5SUZ0dmNIUnBiMjV6TG5KbGJXOTJaVjBnU1c1a2FXTmhkR1Z6SUhkb1pYUm9aWElnZEc4Z2NtVnRiM1psSUhSb1pTQmxiR1Z0Wlc1MElHWnliMjBnZEdobElFUlBUU0IzYUdWdUlHaHBaR2x1Wnk1Y2NseHVJQ29nUUhCaGNtRnRJSHR6ZEhKcGJtZDlJRnR2Y0hScGIyNXpMbkJ6WlhWa2IxMGdVSE5sZFdSdkxXVnNaVzFsYm5RZ2RYTmxaQ0IwYnlCamFHVmpheUIwYUdVZ2RISmhibk5wZEdsdmJpd2djM1ZqYUNCaGN5QmNJam82WW1WbWIzSmxYQ0lnYjNJZ1hDSTZPbUZtZEdWeVhDSXVYSEpjYmlBcUlFQndZWEpoYlNCN1ltOXZiR1ZoYm4wZ1cyOXdkR2x2Ym5NdVpHbHpjR3hoZVU1dmJtVTlkSEoxWlYwZ1NXNWthV05oZEdWeklIZG9aWFJvWlhJZ2RHOGdjMlYwSUdScGMzQnNZWGtnZEc4Z1hDSnViMjVsWENJZ2QyaGxiaUJvYVdScGJtY3VYSEpjYmlBcUlFQmhjM2x1WTF4eVhHNGdLaTljY2x4dWRXa3VkRzluWjJ4bElEMGdablZ1WTNScGIyNGdLR1ZzTENCemFHOTNMQ0J2Y0hScGIyNXpLU0I3WEhKY2JpQWdJQ0J5WlhSMWNtNGdibVYzSUZCeWIyMXBjMlVvY21WemIyeDJaU0E5UGlCN1hISmNiaUFnSUNBZ0lDQWdMeThnVkhKaGRHRnRhV1Z1ZEc4Z1pHVWdjR0Z5dzZGdFpYUnliM011WEhKY2JpQWdJQ0FnSUNBZ2FXWWdLSFI1Y0dWdlppQnphRzkzSUQwOVBTQW5iMkpxWldOMEp5QW1KaUJ6YUc5M0lDRTlQU0J1ZFd4c0tTQjdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lHOXdkR2x2Ym5NZ1BTQnphRzkzTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0J6YUc5M0lEMGdiM0IwYVc5dWN5NXphRzkzTzF4eVhHNGdJQ0FnSUNBZ0lIMGdaV3h6WlNCN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUc5d2RHbHZibk1nUFNCdmNIUnBiMjV6SUh4OElIdDlPMXh5WEc0Z0lDQWdJQ0FnSUgxY2NseHVYSEpjYmlBZ0lDQWdJQ0FnTHk4Z1UyVWdaR1YwWlhKdGFXNWhJSE5wSUcxdmMzUnlZWElnZFNCdlkzVnNkR0Z5SUdWc0lHVnNaVzFsYm5SdkxseHlYRzRnSUNBZ0lDQWdJR2xtSUNoemFHOTNJRDA5UFNCdWRXeHNJSHg4SUhOb2IzY2dQVDA5SUhWdVpHVm1hVzVsWkNrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCemFHOTNJRDBnWld3dWFHbGtaR1Z1TzF4eVhHNGdJQ0FnSUNBZ0lIMGdaV3h6WlNCcFppQW9jMmh2ZHlBOVBUMGdJV1ZzTG1ocFpHUmxiaWtnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0J5WlhOdmJIWmxLQ2s3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSEpsZEhWeWJqdGNjbHh1SUNBZ0lDQWdJQ0I5WEhKY2JseHlYRzRnSUNBZ0lDQWdJQzh2SUZOcElHVnNJR1ZzWlcxbGJuUnZJR1Z6ZE1PaElHVnVJR1Z6Y0dWeVlTQmtaU0J5WldOcFltbHlJR1ZzSUdWMlpXNTBieUJjSW5SeVlXNXphWFJwYjI1bGJtUmNJaUJ6WlNCbGJHbHRhVzVoSUd4aElHVnVkSEpoWkdFZ1kyOXljbVZ6Y0c5dVpHbGxiblJsTGx4eVhHNGdJQ0FnSUNBZ0lHMWhjQzVrWld4bGRHVW9aV3dwTzF4eVhHNWNjbHh1SUNBZ0lDQWdJQ0F2THlCVFpTQmxkbUZzdzdwaElHeGhJSFJ5WVc1emFXTnB3N051SUdFZ2NtVmhiR2w2WVhJZ1pYTndaV05wWm1sallXUmhJR1Z1SUc5d1kybHZibVZ6SUc4Z2JXVmthV0Z1ZEdVZ2JHRWdZMnhoYzJVZ1pHVWdaV1psWTNSdklHRndiR2xqWVdSaExseHlYRzRnSUNBZ0lDQWdJR052Ym5OMElHVm1abVZqZENBOUlHVm1abVZqZEU1aGJXVW9aV3dwTzF4eVhHNGdJQ0FnSUNBZ0lHTnZibk4wSUhSeVlXNXphWFJwYjI0Z1BTQnZjSFJwYjI1ekxuUnlZVzV6YVhScGIyNGdmSHdnWldabVpXTjBPMXh5WEc0Z0lDQWdJQ0FnSUdsbUlDaDBjbUZ1YzJsMGFXOXVJQ0U5UFNCbFptWmxZM1FwSUh0Y2NseHVJQ0FnSUNBZ0lDQWdJQ0FnYVdZZ0tHVm1abVZqZENrZ2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNBZ0lDQWdaV3d1WTJ4aGMzTk1hWE4wTG5KbGJXOTJaU2hnWm5ndEpIdGxabVpsWTNSOVlDazdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2FXWWdLQ0ZiSjI1dmJtVW5MQ0FuWTNWemRHOXRKMTB1YVc1amJIVmtaWE1vZEhKaGJuTnBkR2x2YmlrcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ0lDQWdJR1ZzTG1Oc1lYTnpUR2x6ZEM1aFpHUW9ZR1o0TFNSN2RISmhibk5wZEdsdmJuMWdLVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdmVnh5WEc0Z0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUNBZ0lDQnBaaUFvYjNCMGFXOXVjeTVrZFhKaGRHbHZiaWtnZTF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0JsYkM1emRIbHNaUzUwY21GdWMybDBhVzl1UkhWeVlYUnBiMjRnUFNCZ0pIdHZjSFJwYjI1ekxtUjFjbUYwYVc5dWZYTmdPMXh5WEc0Z0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUNBZ0lDQmxiQzVqYkdGemMweHBjM1F1ZEc5bloyeGxLQ2RtZUMwdGNtVjJaWEp6WlNjc0lDRWhiM0IwYVc5dWN5NXlaWFpsY25ObEtUdGNjbHh1WEhKY2JpQWdJQ0FnSUNBZ0x5OGdVMlVnWTI5dGNISjFaV0poSUd4aElIQnliM0JwWldSaFpDQmNJbVJwYzNCc1lYbGNJaUJoYkNCMmFYTjFZV3hwZW1GeUlHVnNJR1ZzWlcxbGJuUnZMbHh5WEc0Z0lDQWdJQ0FnSUdsbUlDaHphRzkzSUNZbUlHVnNMbk4wZVd4bExtUnBjM0JzWVhrZ1BUMDlJQ2R1YjI1bEp5a2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQmxiQzV6ZEhsc1pTNWthWE53YkdGNUlEMGdKeWM3WEhKY2JpQWdJQ0FnSUNBZ2ZWeHlYRzRnSUNBZ0lDQWdJQzh2SUZObElHWjFaWEo2WVNCbGJDQnlaV1pzYjNjZ1pXNGdZM1ZoYkhGMWFXVnlJR05oYzI4dVhISmNiaUFnSUNBZ0lDQWdaV3d1YjJabWMyVjBWMmxrZEdnZ0t5QmxiQzV2Wm1aelpYUklaV2xuYUhRN1hISmNibHh5WEc0Z0lDQWdJQ0FnSUM4dklGTmxJR0hEc1dGa1pTQnZJR1ZzYVcxcGJtRWdaV3dnWVhSeWFXSjFkRzhnYUdsa1pHVnVMbHh5WEc0Z0lDQWdJQ0FnSUdWc0xtaHBaR1JsYmlBOUlDRnphRzkzTzF4eVhHNWNjbHh1SUNBZ0lDQWdJQ0F2THlCVGFTQnpaU0JsYzNURG9TQjJhWE4xWVd4cGVtRnVaRzhnWld3Z1pXeGxiV1Z1ZEc4c0lITmxJSEpsYzNWbGJIWmxJR1JwY21WamRHRnRaVzUwWlNCc1lTQndjbTl0WlhOaExseHlYRzRnSUNBZ0lDQWdJR2xtSUNoemFHOTNLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJSEpsYzI5c2RtVW9LVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdjbVYwZFhKdU8xeHlYRzRnSUNBZ0lDQWdJSDFjY2x4dUlDQWdJQ0FnSUNBdkx5QkZiaUJqWVhOdklHUmxJRzlqZFd4MFlXTnB3N051TENCelpTQmxjM0JsY21FZ2NYVmxJR1pwYm1Gc2FXTmxJR3hoSUhSeVlXNXphV05wdzdOdUxseHlYRzRnSUNBZ0lDQWdJR052Ym5OMElHTnpJRDBnZDJsdVpHOTNMbWRsZEVOdmJYQjFkR1ZrVTNSNWJHVW9aV3dzSUc5d2RHbHZibk11Y0hObGRXUnZLVHRjY2x4dUlDQWdJQ0FnSUNCamIyNXpkQ0JrYjI1bElEMGdLQ2tnUFQ0Z2UxeHlYRzRnSUNBZ0lDQWdJQ0FnSUNCcFppQW9iM0IwYVc5dWN5NXlaVzF2ZG1VcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ0lDQWdJR1ZzTG5KbGJXOTJaU2dwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0I5WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJR2xtSUNodmNIUnBiMjV6TG1ScGMzQnNZWGxPYjI1bElEMDlQU0IxYm1SbFptbHVaV1FnZkh3Z2IzQjBhVzl1Y3k1a2FYTndiR0Y1VG05dVpTa2dlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWld3dWMzUjViR1V1WkdsemNHeGhlU0E5SUNkdWIyNWxKenRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdmVnh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQnlaWE52YkhabEtDazdYSEpjYmlBZ0lDQWdJQ0FnZlR0Y2NseHVJQ0FnSUNBZ0lDQXZMeUJUWlNCamIyMXdjblZsWW1FZ2Mya2diR0VnZEhKaGJuTnBZMm5EczI0Z1lYQnNhV05oSUhOdlluSmxJR3hoSUhCeWIzQnBaV1JoWkNCY0luWnBjMmxpYVd4cGRIbGNJaUI1SUhOcElHVnNJR1ZzWlcxbGJuUnZJR1Z6SUhacGMybGliR1VzSUdWdUlHTjFlVzhnWEhKY2JpQWdJQ0FnSUNBZ0x5OGdZMkZ6YnlCelpTQmxjM0JsY21FZ1pXd2daWFpsYm5SdklGd2lkSEpoYm5OcGRHbHZibVZ1WkZ3aUxseHlYRzRnSUNBZ0lDQWdJR2xtSUNndlhGeGlLR0ZzYkh4MmFYTnBZbWxzYVhSNUtWeGNZaTlwTG5SbGMzUW9ZM011WjJWMFVISnZjR1Z5ZEhsV1lXeDFaU2duZEhKaGJuTnBkR2x2Ymkxd2NtOXdaWEowZVNjcEtTQW1KbHh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQWdJQ0FnWTNNdVoyVjBVSEp2Y0dWeWRIbFdZV3gxWlNnbmRtbHphV0pwYkdsMGVTY3BJRDA5UFNBbmRtbHphV0pzWlNjcElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2JXRndMbk5sZENobGJDd2daRzl1WlNrN1hISmNiaUFnSUNBZ0lDQWdmU0JsYkhObElIdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ1pHOXVaU2dwTzF4eVhHNGdJQ0FnSUNBZ0lIMWNjbHh1SUNBZ0lIMHBPMXh5WEc1OU8xeHlYRzVjY2x4dUx5b3FYSEpjYmlBcUlFTm9aV05yY3lCcFppQmhiaUJsYkdWdFpXNTBJR2x6SUhacGMybGliR1VnWW5rZ2RtVnlhV1o1YVc1bklIUm9aU0JvYVdSa1pXNGdZWFIwY21saWRYUmxMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UwVnNaVzFsYm5SOUlHVnNJRk53WldOcFptbGxaQ0JsYkdWdFpXNTBMbHh5WEc0Z0tpQkFjbVYwZFhKdWN5QjdZbTl2YkdWaGJuMGdWSEoxWlNCcFppQjBhR1VnWld4bGJXVnVkQ0JwY3lCMmFYTnBZbXhsTENCbVlXeHpaU0J2ZEdobGNuZHBjMlV1WEhKY2JpQXFMMXh5WEc1MWFTNXBjMVpwYzJsaWJHVWdQU0JtZFc1amRHbHZiaUFvWld3cElIdGNjbHh1SUNBZ0lISmxkSFZ5YmlBaFpXd3VhR2xrWkdWdU8xeHlYRzU5WEhKY2JseHlYRzVsZUhCdmNuUWdaR1ZtWVhWc2RDQjFhUzUwYjJkbmJHVTdJaXdpWTI5dWMzUWdaV0Z6YVc1bklEMGdlMXh5WEc1Y2NseHVJQ0FnSUd4cGJtVmhjam9nZENBOVBpQjBMRnh5WEc1Y2NseHVJQ0FnSUdWaGMyVkpiam9nZENBOVBpQjBJQ29nZENBcUlIUXNYSEpjYmx4eVhHNGdJQ0FnWldGelpVOTFkRG9nZENBOVBpQXhJQzBnVFdGMGFDNXdiM2NvTVNBdElIUXNJRE1wTEZ4eVhHNWNjbHh1SUNBZ0lHVmhjMlZKYms5MWREb2dkQ0E5UGlBb1hISmNiaUFnSUNBZ0lDQWdkQ0E4SURBdU5WeHlYRzRnSUNBZ0lDQWdJQ0FnSUNBL0lEUWdLaUIwSUNvZ2RDQXFJSFJjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdPaUF4SUMwZ1RXRjBhQzV3YjNjb0xUSWdLaUIwSUNzZ01pd2dNeWtnTHlBeVhISmNiaUFnSUNBcFhISmNibHh5WEc1OU8xeHlYRzVjY2x4dVpYaHdiM0owSUdSbFptRjFiSFFnWldGemFXNW5PMXh5WEc0aUxDSnBiWEJ2Y25RZ2RXa2dabkp2YlNBbkxpNHZZMjl5WlNjN1hISmNibWx0Y0c5eWRDQmxZWE5wYm1jZ1puSnZiU0FuTGk0dmRYUnBiQzlsWVhOcGJtY3Vhbk1uTzF4eVhHNWNjbHh1THlvcVhISmNiaUFxSUVGamRHbDJaU0J6WTNKdmJHd2dZVzVwYldGMGFXOXVjeTVjY2x4dUlDb2dRSFI1Y0dVZ2UxZGxZV3ROWVhBOFYybHVaRzkzZkVWc1pXMWxiblFzSUhzZ1puSmhiV1U2SUc1MWJXSmxjaXdnWTJGdVkyVnNPaUFvS1NBOVBpQjJiMmxrSUgwK2ZWeHlYRzRnS2k5Y2NseHVZMjl1YzNRZ1lXTjBhWFpsUVc1cGJXRjBhVzl1Y3lBOUlHNWxkeUJYWldGclRXRndLQ2s3WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nVTIxdmIzUm9iSGtnYzJOeWIyeHNjeUJoYmlCbGJHVnRaVzUwSUhSdklIUm9aU0J6Y0dWamFXWnBaV1FnY0c5emFYUnBiMjR1SUZkb1pXNGdkR2hsSUdacGNuTjBJR0Z5WjNWdFpXNTBJR2x6SUc5dGFYUjBaV1FzSUhSb1pTQjNhVzVrYjNjZ2IySnFaV04wSUdseklIVnpaV1F1WEhKY2JpQXFJRUJ3WVhKaGJTQjdWMmx1Wkc5M2ZFVnNaVzFsYm5SOFQySnFaV04wZlNCbGJHVnRaVzUwWEhKY2JpQXFJRUJ3WVhKaGJTQjdUMkpxWldOMGZTQmJiM0IwYVc5dWMxMWNjbHh1SUNvZ1FIQmhjbUZ0SUh0dWRXMWlaWEo4Ym5Wc2JIMGdXMjl3ZEdsdmJuTXVkRzl3WFZ4eVhHNGdLaUJBY0dGeVlXMGdlMjUxYldKbGNueHVkV3hzZlNCYmIzQjBhVzl1Y3k1c1pXWjBYVnh5WEc0Z0tpQkFjR0Z5WVcwZ2UyNTFiV0psY24wZ1cyOXdkR2x2Ym5NdVpIVnlZWFJwYjI0OU1DNHpOVjFjY2x4dUlDb2dRSEJoY21GdElIdHpkSEpwYm1kOFpuVnVZM1JwYjI0b2JuVnRZbVZ5S1RvZ2JuVnRZbVZ5ZlNCYmIzQjBhVzl1Y3k1bFlYTnBibWM5SjJWaGMyVlBkWFFuWFZ4eVhHNGdLaUJBWVhONWJtTmNjbHh1SUNvdlhISmNiblZwTG5OamNtOXNiRlJ2SUQwZ1puVnVZM1JwYjI0Z0tHVnNaVzFsYm5Rc0lHOXdkR2x2Ym5NcElIdGNjbHh1SUNBZ0lHbG1JQ2doYVhOVFkzSnZiR3hoWW14bFJXeGxiV1Z1ZENobGJHVnRaVzUwS1NrZ2UxeHlYRzRnSUNBZ0lDQWdJRzl3ZEdsdmJuTWdQU0JsYkdWdFpXNTBJSHg4SUh0OU8xeHlYRzRnSUNBZ0lDQWdJR1ZzWlcxbGJuUWdQU0IzYVc1a2IzYzdYSEpjYmlBZ0lDQjlYSEpjYmlBZ0lDQmpiMjV6ZENCN1hISmNiaUFnSUNBZ0lDQWdkRzl3SUQwZ2JuVnNiQ3hjY2x4dUlDQWdJQ0FnSUNCc1pXWjBJRDBnYm5Wc2JDeGNjbHh1SUNBZ0lDQWdJQ0JrZFhKaGRHbHZiaUE5SURBdU16VXNYSEpjYmlBZ0lDQWdJQ0FnWldGemFXNW5PaUJsWVhOcGJtZFBjQ0E5SUNkbFlYTmxUM1YwSjF4eVhHNGdJQ0FnZlNBOUlHOXdkR2x2Ym5NN1hISmNibHh5WEc0Z0lDQWdZMkZ1WTJWc1UyTnliMnhzS0dWc1pXMWxiblFwTzF4eVhHNWNjbHh1SUNBZ0lHTnZibk4wSUdWaGMybHVaMFp1SUQwZ2RIbHdaVzltSUdWaGMybHVaMDl3SUQwOVBTQW5ablZ1WTNScGIyNG5JRDhnWldGemFXNW5UM0FnT2lCbFlYTnBibWRiWldGemFXNW5UM0JkSUh4OElHVmhjMmx1Wnk1bFlYTmxUM1YwTzF4eVhHNWNjbHh1SUNBZ0lHTnZibk4wSUhOMFlYSjBWRzl3SUQwZ1oyVjBVMk55YjJ4c1ZHOXdLR1ZzWlcxbGJuUXBPMXh5WEc0Z0lDQWdZMjl1YzNRZ2MzUmhjblJNWldaMElEMGdaMlYwVTJOeWIyeHNUR1ZtZENobGJHVnRaVzUwS1R0Y2NseHVYSEpjYmlBZ0lDQmpiMjV6ZENCbGJtUlViM0FnUFNCMGIzQWdQejhnYzNSaGNuUlViM0E3WEhKY2JpQWdJQ0JqYjI1emRDQmxibVJNWldaMElEMGdiR1ZtZENBL1B5QnpkR0Z5ZEV4bFpuUTdYSEpjYmx4eVhHNGdJQ0FnWTI5dWMzUWdaR1ZzZEdGVWIzQWdQU0JsYm1SVWIzQWdMU0J6ZEdGeWRGUnZjRHRjY2x4dUlDQWdJR052Ym5OMElHUmxiSFJoVEdWbWRDQTlJR1Z1WkV4bFpuUWdMU0J6ZEdGeWRFeGxablE3WEhKY2JseHlYRzRnSUNBZ2FXWWdLR1JsYkhSaFZHOXdJRDA5UFNBd0lDWW1JR1JsYkhSaFRHVm1kQ0E5UFQwZ01Da2dlMXh5WEc0Z0lDQWdJQ0FnSUhKbGRIVnliaUJRY205dGFYTmxMbkpsYzI5c2RtVW9leUJqYjIxd2JHVjBaV1E2SUhSeWRXVWdmU2s3WEhKY2JpQWdJQ0I5WEhKY2JseHlYRzRnSUNBZ2FXWWdLR1IxY21GMGFXOXVJRHc5SURBcElIdGNjbHh1SUNBZ0lDQWdJQ0J6WlhSVFkzSnZiR3dvWld4bGJXVnVkQ3dnWlc1a1RHVm1kQ3dnWlc1a1ZHOXdLVHRjY2x4dUlDQWdJQ0FnSUNCeVpYUjFjbTRnVUhKdmJXbHpaUzV5WlhOdmJIWmxLSHNnWTI5dGNHeGxkR1ZrT2lCMGNuVmxJSDBwTzF4eVhHNGdJQ0FnZlZ4eVhHNWNjbHh1SUNBZ0lHTnZibk4wSUhOMFlYSjBWR2x0WlNBOUlIQmxjbVp2Y20xaGJtTmxMbTV2ZHlncE8xeHlYRzVjY2x4dUlDQWdJSEpsZEhWeWJpQnVaWGNnVUhKdmJXbHpaU2h5WlhOdmJIWmxJRDArSUh0Y2NseHVJQ0FnSUNBZ0lDQmpiMjV6ZENCaGJtbHRZWFJwYjI0Z1BTQjdYSEpjYmlBZ0lDQWdJQ0FnSUNBZ0lHTmhibU5sYkRvZ0tDa2dQVDRnY21WemIyeDJaU2g3SUdOdmJYQnNaWFJsWkRvZ1ptRnNjMlVnZlNsY2NseHVJQ0FnSUNBZ0lDQjlPMXh5WEc0Z0lDQWdJQ0FnSUdGamRHbDJaVUZ1YVcxaGRHbHZibk11YzJWMEtHVnNaVzFsYm5Rc0lHRnVhVzFoZEdsdmJpazdYSEpjYmx4eVhHNGdJQ0FnSUNBZ0lHTnZibk4wSUhScFkyc2dQU0J1YjNjZ1BUNGdlMXh5WEc0Z0lDQWdJQ0FnSUNBZ0lDQmpiMjV6ZENCd2NtOW5jbVZ6Y3lBOUlFMWhkR2d1YldsdUtDaHViM2NnTFNCemRHRnlkRlJwYldVcElDOGdLR1IxY21GMGFXOXVJQ29nTVRBd01Da3NJREVwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0JqYjI1emRDQjJZV3gxWlNBOUlHVmhjMmx1WjBadUtIQnliMmR5WlhOektUdGNjbHh1SUNBZ0lDQWdJQ0FnSUNBZ2MyVjBVMk55YjJ4c0tHVnNaVzFsYm5Rc0lITjBZWEowVEdWbWRDQXJJR1JsYkhSaFRHVm1kQ0FxSUhaaGJIVmxMQ0J6ZEdGeWRGUnZjQ0FySUdSbGJIUmhWRzl3SUNvZ2RtRnNkV1VwTzF4eVhHNGdJQ0FnSUNBZ0lDQWdJQ0JwWmlBb2NISnZaM0psYzNNZ1BDQXhLU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJQ0FnSUNCaGJtbHRZWFJwYjI0dVpuSmhiV1VnUFNCeVpYRjFaWE4wUVc1cGJXRjBhVzl1Um5KaGJXVW9kR2xqYXlrN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUgwZ1pXeHpaU0I3WEhKY2JpQWdJQ0FnSUNBZ0lDQWdJQ0FnSUNCaFkzUnBkbVZCYm1sdFlYUnBiMjV6TG1SbGJHVjBaU2hsYkdWdFpXNTBLVHRjY2x4dUlDQWdJQ0FnSUNBZ0lDQWdJQ0FnSUhKbGMyOXNkbVVvZXlCamIyMXdiR1YwWldRNklIUnlkV1VnZlNrN1hISmNiaUFnSUNBZ0lDQWdJQ0FnSUgxY2NseHVJQ0FnSUNBZ0lDQjlPMXh5WEc0Z0lDQWdJQ0FnSUdGdWFXMWhkR2x2Ymk1bWNtRnRaU0E5SUhKbGNYVmxjM1JCYm1sdFlYUnBiMjVHY21GdFpTaDBhV05yS1R0Y2NseHVJQ0FnSUgwcE8xeHlYRzU5WEhKY2JseHlYRzR2S2lwY2NseHVJQ29nUTJGdVkyVnNjeUIwYUdVZ1kzVnljbVZ1ZENCelkzSnZiR3dnWVc1cGJXRjBhVzl1SUdadmNpQmhiaUJsYkdWdFpXNTBMbHh5WEc0Z0tpQkFjR0Z5WVcwZ2UxZHBibVJ2ZDN4RmJHVnRaVzUwZlNCbGJHVnRaVzUwWEhKY2JpQXFMMXh5WEc1bWRXNWpkR2x2YmlCallXNWpaV3hUWTNKdmJHd29aV3hsYldWdWRDa2dlMXh5WEc0Z0lDQWdZMjl1YzNRZ1lXNXBiV0YwYVc5dUlEMGdZV04wYVhabFFXNXBiV0YwYVc5dWN5NW5aWFFvWld4bGJXVnVkQ2s3WEhKY2JpQWdJQ0JwWmlBb0lXRnVhVzFoZEdsdmJpa2dlMXh5WEc0Z0lDQWdJQ0FnSUhKbGRIVnlianRjY2x4dUlDQWdJSDFjY2x4dUlDQWdJR05oYm1ObGJFRnVhVzFoZEdsdmJrWnlZVzFsS0dGdWFXMWhkR2x2Ymk1bWNtRnRaU2s3WEhKY2JpQWdJQ0JoWTNScGRtVkJibWx0WVhScGIyNXpMbVJsYkdWMFpTaGxiR1Z0Wlc1MEtUdGNjbHh1SUNBZ0lHRnVhVzFoZEdsdmJpNWpZVzVqWld3b0tUdGNjbHh1ZlZ4eVhHNWNjbHh1THlvcVhISmNiaUFxSUZKbGRIVnlibk1nZDJobGRHaGxjaUIwYUdVZ2RtRnNkV1VnWTJGdUlHSmxJSFZ6WldRZ1lYTWdZU0J6WTNKdmJHd2dkR0Z5WjJWMExseHlYRzRnS2lCQWNHRnlZVzBnZXlwOUlIWmhiSFZsWEhKY2JpQXFJRUJ5WlhSMWNtNXpJSHRpYjI5c1pXRnVmVnh5WEc0Z0tpOWNjbHh1Wm5WdVkzUnBiMjRnYVhOVFkzSnZiR3hoWW14bFJXeGxiV1Z1ZENoMllXeDFaU2tnZTF4eVhHNGdJQ0FnY21WMGRYSnVJSFpoYkhWbElEMDlQU0IzYVc1a2IzY2dmSHdnS0haaGJIVmxJQ1ltSUhSNWNHVnZaaUIyWVd4MVpTNXpZM0p2Ykd4VWIzQWdQVDA5SUNkdWRXMWlaWEluSUNZbUlIUjVjR1Z2WmlCMllXeDFaUzV6WTNKdmJHeE1aV1owSUQwOVBTQW5iblZ0WW1WeUp5azdYSEpjYm4xY2NseHVYSEpjYmx4eVhHNHZLaXBjY2x4dUlDb2dVbVYwZFhKdWN5QjBhR1VnWTNWeWNtVnVkQ0IyWlhKMGFXTmhiQ0J6WTNKdmJHd2djRzl6YVhScGIyNHVYSEpjYmlBcUlFQndZWEpoYlNCN1YybHVaRzkzZkVWc1pXMWxiblI5SUdWc1pXMWxiblJjY2x4dUlDb2dRSEpsZEhWeWJuTWdlMjUxYldKbGNuMWNjbHh1SUNvdlhISmNibVoxYm1OMGFXOXVJR2RsZEZOamNtOXNiRlJ2Y0NobGJHVnRaVzUwS1NCN1hISmNiaUFnSUNCeVpYUjFjbTRnWld4bGJXVnVkQ0E5UFQwZ2QybHVaRzkzSUQ4Z2QybHVaRzkzTG5OamNtOXNiRmtnT2lCbGJHVnRaVzUwTG5OamNtOXNiRlJ2Y0R0Y2NseHVmVnh5WEc1Y2NseHVYSEpjYmk4cUtseHlYRzRnS2lCU1pYUjFjbTV6SUhSb1pTQmpkWEp5Wlc1MElHaHZjbWw2YjI1MFlXd2djMk55YjJ4c0lIQnZjMmwwYVc5dUxseHlYRzRnS2lCQWNHRnlZVzBnZTFkcGJtUnZkM3hGYkdWdFpXNTBmU0JsYkdWdFpXNTBYSEpjYmlBcUlFQnlaWFIxY201eklIdHVkVzFpWlhKOVhISmNiaUFxTDF4eVhHNW1kVzVqZEdsdmJpQm5aWFJUWTNKdmJHeE1aV1owS0dWc1pXMWxiblFwSUh0Y2NseHVJQ0FnSUhKbGRIVnliaUJsYkdWdFpXNTBJRDA5UFNCM2FXNWtiM2NnUHlCM2FXNWtiM2N1YzJOeWIyeHNXQ0E2SUdWc1pXMWxiblF1YzJOeWIyeHNUR1ZtZER0Y2NseHVmVnh5WEc1Y2NseHVYSEpjYmk4cUtseHlYRzRnS2lCVFpYUnpJSFJvWlNCelkzSnZiR3dnY0c5emFYUnBiMjR1WEhKY2JpQXFJRUJ3WVhKaGJTQjdWMmx1Wkc5M2ZFVnNaVzFsYm5SOUlHVnNaVzFsYm5SY2NseHVJQ29nUUhCaGNtRnRJSHR1ZFcxaVpYSjlJR3hsWm5SY2NseHVJQ29nUUhCaGNtRnRJSHR1ZFcxaVpYSjlJSFJ2Y0Z4eVhHNGdLaTljY2x4dVpuVnVZM1JwYjI0Z2MyVjBVMk55YjJ4c0tHVnNaVzFsYm5Rc0lHeGxablFzSUhSdmNDa2dlMXh5WEc0Z0lDQWdhV1lnS0dWc1pXMWxiblFnUFQwOUlIZHBibVJ2ZHlrZ2UxeHlYRzRnSUNBZ0lDQWdJSGRwYm1SdmR5NXpZM0p2Ykd4VWJ5aDdJR3hsWm5Rc0lIUnZjQ3dnWW1Wb1lYWnBiM0k2SUNkaGRYUnZKeUI5S1R0Y2NseHVJQ0FnSUNBZ0lDQnlaWFIxY200N1hISmNiaUFnSUNCOVhISmNiaUFnSUNCbGJHVnRaVzUwTG5OamNtOXNiRXhsWm5RZ1BTQnNaV1owTzF4eVhHNGdJQ0FnWld4bGJXVnVkQzV6WTNKdmJHeFViM0FnUFNCMGIzQTdYSEpjYm4xY2NseHVYSEpjYmk4dklFVjRjRzl5ZEZ4eVhHNWxlSEJ2Y25RZ1pHVm1ZWFZzZENCMWFTNXpZM0p2Ykd4VWJ6dGNjbHh1SWl3aWFXMXdiM0owSUhWcElHWnliMjBnSnk0dlkyOXlaU2M3WEhKY2JseHlYRzR2THlCQlpHUXRiMjV6WEhKY2JtbHRjRzl5ZENBbkxpOWhaR1F0YjI1ekwzUnZaMmRzWlNjN1hISmNibWx0Y0c5eWRDQW5MaTloWkdRdGIyNXpMM05qY205c2JDMTBieWM3WEhKY2JseHlYRzR2THlCRmVIQnZjblJjY2x4dVpYaHdiM0owSUdSbFptRjFiSFFnZFdrN1hISmNibHh5WEc0dkx5QlRaU0JsZUhCdmJtVWdiR0VnYVc1MFpYSm1ZWG9nWjJ4dlltRnNJRndpZFdsY0lpQmxiaUJsYkNCamIyNTBaWGgwYnlCa1pXd2diMkpxWlhSdklGd2lkMmx1Wkc5M1hDSWdjMmtnYm04Z1pYaHBjM1JsSUhCeVpYWnBZVzFsYm5SbExseHlYRzVwWmlBb2QybHVaRzkzSUNZbUlDRjNhVzVrYjNjdWRXa3BJSHRjY2x4dUlDQWdJSGRwYm1SdmR5NTFhU0E5SUhWcE8xeHlYRzU5WEhKY2JpSmRMQ0p1WVcxbGN5STZXMTBzSW0xaGNIQnBibWR6SWpvaVFVRkJRU3hUUVVGbE8wRkJRMlk3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRWxCUVVrc1RVRkJUU3hGUVVGRkxGTkJRVk1zUjBGQlJ5eFJRVUZSTEVWQlFVVTdRVUZEYkVNc1VVRkJVU3hMUVVGTExFMUJRVTBzUlVGQlJTeEpRVUZKTEZGQlFWRXNSVUZCUlR0QlFVTnVReXhaUVVGWkxFMUJRVTBzUlVGQlJTeERRVUZETEZkQlFWY3NSMEZCUnl4RlFVRkZMRU5CUVVNc1dVRkJXU3hEUVVGRExFTkJRVU03UVVGRGNFUXNVVUZCVVN4RFFVRkRPMEZCUTFRc1NVRkJTU3hEUVVGRE8wRkJRMHc3UVVGRFFTeERRVUZET3p0QlExWkVPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeE5RVUZOTEVkQlFVY3NSMEZCUnl4SlFVRkpMRTlCUVU4c1JVRkJSU3hEUVVGRE8wRkJRekZDTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hSUVVGUkxFTkJRVU1zWjBKQlFXZENMRU5CUVVNc1pVRkJaU3hGUVVGRkxFdEJRVXNzU1VGQlNUdEJRVU53UkN4SlFVRkpMRTFCUVUwc1NVRkJTU3hIUVVGSExFZEJRVWNzUTBGQlF5eEhRVUZITEVOQlFVTXNTMEZCU3l4RFFVRkRMRTFCUVUwc1EwRkJReXhEUVVGRE8wRkJRM1pETEVsQlFVa3NTVUZCU1N4SlFVRkpMRWxCUVVrc1MwRkJTeXhEUVVGRExGbEJRVmtzUzBGQlN5eFpRVUZaTEVWQlFVVTdRVUZEY2tRc1VVRkJVU3hIUVVGSExFTkJRVU1zVFVGQlRTeERRVUZETEV0QlFVc3NRMEZCUXl4TlFVRk5MRU5CUVVNc1EwRkJRenRCUVVOcVF5eFJRVUZSTEVsQlFVa3NSVUZCUlN4RFFVRkRPMEZCUTJZc1NVRkJTU3hEUVVGRE8wRkJRMHdzUTBGQlF5eEZRVUZGTEVsQlFVa3NRMEZCUXl4RFFVRkRPMEZCUTFRN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJMRk5CUVZNc1ZVRkJWU3hEUVVGRExFVkJRVVVzUlVGQlJUdEJRVU40UWl4SlFVRkpMRXRCUVVzc1RVRkJUU3hKUVVGSkxFbEJRVWtzUlVGQlJTeERRVUZETEZOQlFWTXNSVUZCUlR0QlFVTnlReXhSUVVGUkxFbEJRVWtzU1VGQlNTeERRVUZETEZWQlFWVXNRMEZCUXl4TFFVRkxMRU5CUVVNc1NVRkJTU3hEUVVGRExFbEJRVWtzUTBGQlF5eFZRVUZWTEVOQlFVTXNUVUZCVFN4RFFVRkRMRVZCUVVVN1FVRkRhRVVzV1VGQldTeFBRVUZQTEVsQlFVa3NRMEZCUXl4TFFVRkxMRU5CUVVNc1EwRkJReXhEUVVGRExFTkJRVU03UVVGRGFrTXNVVUZCVVN4RFFVRkRPMEZCUTFRc1NVRkJTU3hEUVVGRE8wRkJRMHdzU1VGQlNTeFBRVUZQTEVsQlFVa3NRMEZCUXp0QlFVTm9RaXhEUVVGRE8wRkJRMFE3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxFVkJRVVVzUTBGQlF5eE5RVUZOTEVkQlFVY3NWVUZCVlN4RlFVRkZMRVZCUVVVc1NVRkJTU3hGUVVGRkxFOUJRVThzUlVGQlJUdEJRVU42UXl4SlFVRkpMRTlCUVU4c1NVRkJTU3hQUVVGUExFTkJRVU1zVDBGQlR5eEpRVUZKTzBGQlEyeERPMEZCUTBFc1VVRkJVU3hKUVVGSkxFOUJRVThzU1VGQlNTeExRVUZMTEZGQlFWRXNTVUZCU1N4SlFVRkpMRXRCUVVzc1NVRkJTU3hGUVVGRk8wRkJRM1pFTEZsQlFWa3NUMEZCVHl4SFFVRkhMRWxCUVVrc1EwRkJRenRCUVVNelFpeFpRVUZaTEVsQlFVa3NSMEZCUnl4UFFVRlBMRU5CUVVNc1NVRkJTU3hEUVVGRE8wRkJRMmhETEZGQlFWRXNRMEZCUXl4TlFVRk5PMEZCUTJZc1dVRkJXU3hQUVVGUExFZEJRVWNzVDBGQlR5eEpRVUZKTEVWQlFVVXNRMEZCUXp0QlFVTndReXhSUVVGUkxFTkJRVU03UVVGRFZEdEJRVU5CTzBGQlEwRXNVVUZCVVN4SlFVRkpMRWxCUVVrc1MwRkJTeXhKUVVGSkxFbEJRVWtzU1VGQlNTeExRVUZMTEZOQlFWTXNSVUZCUlR0QlFVTnFSQ3haUVVGWkxFbEJRVWtzUjBGQlJ5eEZRVUZGTEVOQlFVTXNUVUZCVFN4RFFVRkRPMEZCUXpkQ0xGRkJRVkVzUTBGQlF5eE5RVUZOTEVsQlFVa3NTVUZCU1N4TFFVRkxMRU5CUVVNc1JVRkJSU3hEUVVGRExFMUJRVTBzUlVGQlJUdEJRVU40UXl4WlFVRlpMRTlCUVU4c1JVRkJSU3hEUVVGRE8wRkJRM1JDTEZsQlFWa3NUMEZCVHp0QlFVTnVRaXhSUVVGUkxFTkJRVU03UVVGRFZEdEJRVU5CTzBGQlEwRXNVVUZCVVN4SFFVRkhMRU5CUVVNc1RVRkJUU3hEUVVGRExFVkJRVVVzUTBGQlF5eERRVUZETzBGQlEzWkNPMEZCUTBFN1FVRkRRU3hSUVVGUkxFMUJRVTBzVFVGQlRTeEhRVUZITEZWQlFWVXNRMEZCUXl4RlFVRkZMRU5CUVVNc1EwRkJRenRCUVVOMFF5eFJRVUZSTEUxQlFVMHNWVUZCVlN4SFFVRkhMRTlCUVU4c1EwRkJReXhWUVVGVkxFbEJRVWtzVFVGQlRTeERRVUZETzBGQlEzaEVMRkZCUVZFc1NVRkJTU3hWUVVGVkxFdEJRVXNzVFVGQlRTeEZRVUZGTzBGQlEyNURMRmxCUVZrc1NVRkJTU3hOUVVGTkxFVkJRVVU3UVVGRGVFSXNaMEpCUVdkQ0xFVkJRVVVzUTBGQlF5eFRRVUZUTEVOQlFVTXNUVUZCVFN4RFFVRkRMRU5CUVVNc1IwRkJSeXhGUVVGRkxFMUJRVTBzUTBGQlF5eERRVUZETEVOQlFVTXNRMEZCUXp0QlFVTndSQ3haUVVGWkxFTkJRVU03UVVGRFlpeFpRVUZaTEVsQlFVa3NRMEZCUXl4RFFVRkRMRTFCUVUwc1JVRkJSU3hSUVVGUkxFTkJRVU1zUTBGQlF5eFJRVUZSTEVOQlFVTXNWVUZCVlN4RFFVRkRMRVZCUVVVN1FVRkRNVVFzWjBKQlFXZENMRVZCUVVVc1EwRkJReXhUUVVGVExFTkJRVU1zUjBGQlJ5eERRVUZETEVOQlFVTXNSMEZCUnl4RlFVRkZMRlZCUVZVc1EwRkJReXhEUVVGRExFTkJRVU1zUTBGQlF6dEJRVU55UkN4WlFVRlpMRU5CUVVNN1FVRkRZaXhSUVVGUkxFTkJRVU03UVVGRFZDeFJRVUZSTEVsQlFVa3NUMEZCVHl4RFFVRkRMRkZCUVZFc1JVRkJSVHRCUVVNNVFpeFpRVUZaTEVWQlFVVXNRMEZCUXl4TFFVRkxMRU5CUVVNc2EwSkJRV3RDTEVkQlFVY3NRMEZCUXl4RlFVRkZMRTlCUVU4c1EwRkJReXhSUVVGUkxFTkJRVU1zUTBGQlF5eERRVUZETEVOQlFVTTdRVUZEYWtVc1VVRkJVU3hEUVVGRE8wRkJRMVFzVVVGQlVTeEZRVUZGTEVOQlFVTXNVMEZCVXl4RFFVRkRMRTFCUVUwc1EwRkJReXhoUVVGaExFVkJRVVVzUTBGQlF5eERRVUZETEU5QlFVOHNRMEZCUXl4UFFVRlBMRU5CUVVNc1EwRkJRenRCUVVNNVJEdEJRVU5CTzBGQlEwRXNVVUZCVVN4SlFVRkpMRWxCUVVrc1NVRkJTU3hGUVVGRkxFTkJRVU1zUzBGQlN5eERRVUZETEU5QlFVOHNTMEZCU3l4TlFVRk5MRVZCUVVVN1FVRkRha1FzV1VGQldTeEZRVUZGTEVOQlFVTXNTMEZCU3l4RFFVRkRMRTlCUVU4c1IwRkJSeXhGUVVGRkxFTkJRVU03UVVGRGJFTXNVVUZCVVN4RFFVRkRPMEZCUTFRN1FVRkRRU3hSUVVGUkxFVkJRVVVzUTBGQlF5eFhRVUZYTEVkQlFVY3NSVUZCUlN4RFFVRkRMRmxCUVZrc1EwRkJRenRCUVVONlF6dEJRVU5CTzBGQlEwRXNVVUZCVVN4RlFVRkZMRU5CUVVNc1RVRkJUU3hIUVVGSExFTkJRVU1zU1VGQlNTeERRVUZETzBGQlF6RkNPMEZCUTBFN1FVRkRRU3hSUVVGUkxFbEJRVWtzU1VGQlNTeEZRVUZGTzBGQlEyeENMRmxCUVZrc1QwRkJUeXhGUVVGRkxFTkJRVU03UVVGRGRFSXNXVUZCV1N4UFFVRlBPMEZCUTI1Q0xGRkJRVkVzUTBGQlF6dEJRVU5VTzBGQlEwRXNVVUZCVVN4TlFVRk5MRVZCUVVVc1IwRkJSeXhOUVVGTkxFTkJRVU1zWjBKQlFXZENMRU5CUVVNc1JVRkJSU3hGUVVGRkxFOUJRVThzUTBGQlF5eE5RVUZOTEVOQlFVTXNRMEZCUXp0QlFVTXZSQ3hSUVVGUkxFMUJRVTBzU1VGQlNTeEhRVUZITEUxQlFVMDdRVUZETTBJc1dVRkJXU3hKUVVGSkxFOUJRVThzUTBGQlF5eE5RVUZOTEVWQlFVVTdRVUZEYUVNc1owSkJRV2RDTEVWQlFVVXNRMEZCUXl4TlFVRk5MRVZCUVVVc1EwRkJRenRCUVVNMVFpeFpRVUZaTEVOQlFVTTdRVUZEWWl4WlFVRlpMRWxCUVVrc1QwRkJUeXhEUVVGRExGZEJRVmNzUzBGQlN5eFRRVUZUTEVsQlFVa3NUMEZCVHl4RFFVRkRMRmRCUVZjc1JVRkJSVHRCUVVNeFJTeG5Ra0ZCWjBJc1JVRkJSU3hEUVVGRExFdEJRVXNzUTBGQlF5eFBRVUZQTEVkQlFVY3NUVUZCVFN4RFFVRkRPMEZCUXpGRExGbEJRVmtzUTBGQlF6dEJRVU5pTEZsQlFWa3NUMEZCVHl4RlFVRkZMRU5CUVVNN1FVRkRkRUlzVVVGQlVTeERRVUZETEVOQlFVTTdRVUZEVmp0QlFVTkJPMEZCUTBFc1VVRkJVU3hKUVVGSkxIVkNRVUYxUWl4RFFVRkRMRWxCUVVrc1EwRkJReXhGUVVGRkxFTkJRVU1zWjBKQlFXZENMRU5CUVVNc2NVSkJRWEZDTEVOQlFVTXNRMEZCUXp0QlFVTndSaXhuUWtGQlowSXNSVUZCUlN4RFFVRkRMR2RDUVVGblFpeERRVUZETEZsQlFWa3NRMEZCUXl4TFFVRkxMRk5CUVZNc1JVRkJSVHRCUVVOcVJTeFpRVUZaTEVkQlFVY3NRMEZCUXl4SFFVRkhMRU5CUVVNc1JVRkJSU3hGUVVGRkxFbEJRVWtzUTBGQlF5eERRVUZETzBGQlF6bENMRkZCUVZFc1EwRkJReXhOUVVGTk8wRkJRMllzV1VGQldTeEpRVUZKTEVWQlFVVXNRMEZCUXp0QlFVTnVRaXhSUVVGUkxFTkJRVU03UVVGRFZDeEpRVUZKTEVOQlFVTXNRMEZCUXl4RFFVRkRPMEZCUTFBc1EwRkJReXhEUVVGRE8wRkJRMFk3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1JVRkJSU3hEUVVGRExGTkJRVk1zUjBGQlJ5eFZRVUZWTEVWQlFVVXNSVUZCUlR0QlFVTTNRaXhKUVVGSkxFOUJRVThzUTBGQlF5eEZRVUZGTEVOQlFVTXNUVUZCVFN4RFFVRkRPMEZCUTNSQ0xFVkJRVU03UVVGRFJEdEJRVU5sTEVWQlFVVXNRMEZCUXl4TlFVRk5PenRCUTNoSmVFSXNUVUZCVFN4TlFVRk5MRWRCUVVjN1FVRkRaanRCUVVOQkxFbEJRVWtzVFVGQlRTeEZRVUZGTEVOQlFVTXNTVUZCU1N4RFFVRkRPMEZCUTJ4Q08wRkJRMEVzU1VGQlNTeE5RVUZOTEVWQlFVVXNRMEZCUXl4SlFVRkpMRU5CUVVNc1IwRkJSeXhEUVVGRExFZEJRVWNzUTBGQlF6dEJRVU14UWp0QlFVTkJMRWxCUVVrc1QwRkJUeXhGUVVGRkxFTkJRVU1zU1VGQlNTeERRVUZETEVkQlFVY3NTVUZCU1N4RFFVRkRMRWRCUVVjc1EwRkJReXhEUVVGRExFZEJRVWNzUTBGQlF5eEZRVUZGTEVOQlFVTXNRMEZCUXp0QlFVTjRRenRCUVVOQkxFbEJRVWtzVTBGQlV5eEZRVUZGTEVOQlFVTTdRVUZEYUVJc1VVRkJVU3hEUVVGRExFZEJRVWNzUjBGQlJ6dEJRVU5tTEdOQlFXTXNRMEZCUXl4SFFVRkhMRU5CUVVNc1IwRkJSeXhEUVVGRExFZEJRVWNzUTBGQlF6dEJRVU16UWl4alFVRmpMRU5CUVVNc1IwRkJSeXhKUVVGSkxFTkJRVU1zUjBGQlJ5eERRVUZETEVWQlFVVXNSMEZCUnl4RFFVRkRMRWRCUVVjc1EwRkJReXhGUVVGRkxFTkJRVU1zUTBGQlF5eEhRVUZITEVOQlFVTTdRVUZETjBNc1MwRkJTenRCUVVOTU8wRkJRMEVzUTBGQlF6czdRVU5ZUkR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxFMUJRVTBzWjBKQlFXZENMRWRCUVVjc1NVRkJTU3hQUVVGUExFVkJRVVVzUTBGQlF6dEJRVU4yUXp0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFc1JVRkJSU3hEUVVGRExGRkJRVkVzUjBGQlJ5eFZRVUZWTEU5QlFVOHNSVUZCUlN4UFFVRlBMRVZCUVVVN1FVRkRNVU1zU1VGQlNTeEpRVUZKTEVOQlFVTXNiVUpCUVcxQ0xFTkJRVU1zVDBGQlR5eERRVUZETEVWQlFVVTdRVUZEZGtNc1VVRkJVU3hQUVVGUExFZEJRVWNzVDBGQlR5eEpRVUZKTEVWQlFVVXNRMEZCUXp0QlFVTm9ReXhSUVVGUkxFOUJRVThzUjBGQlJ5eE5RVUZOTEVOQlFVTTdRVUZEZWtJc1NVRkJTU3hEUVVGRE8wRkJRMHdzU1VGQlNTeE5RVUZOTzBGQlExWXNVVUZCVVN4SFFVRkhMRWRCUVVjc1NVRkJTVHRCUVVOc1FpeFJRVUZSTEVsQlFVa3NSMEZCUnl4SlFVRkpPMEZCUTI1Q0xGRkJRVkVzVVVGQlVTeEhRVUZITEVsQlFVazdRVUZEZGtJc1VVRkJVU3hOUVVGTkxFVkJRVVVzVVVGQlVTeEhRVUZITEZOQlFWTTdRVUZEY0VNc1MwRkJTeXhIUVVGSExFOUJRVThzUTBGQlF6dEJRVU5vUWp0QlFVTkJMRWxCUVVrc1dVRkJXU3hEUVVGRExFOUJRVThzUTBGQlF5eERRVUZETzBGQlF6RkNPMEZCUTBFc1NVRkJTU3hOUVVGTkxGRkJRVkVzUjBGQlJ5eFBRVUZQTEZGQlFWRXNTMEZCU3l4VlFVRlZMRWRCUVVjc1VVRkJVU3hIUVVGSExFMUJRVTBzUTBGQlF5eFJRVUZSTEVOQlFVTXNTVUZCU1N4TlFVRk5MRU5CUVVNc1QwRkJUeXhEUVVGRE8wRkJRM0JITzBGQlEwRXNTVUZCU1N4TlFVRk5MRkZCUVZFc1IwRkJSeXhaUVVGWkxFTkJRVU1zVDBGQlR5eERRVUZETEVOQlFVTTdRVUZETTBNc1NVRkJTU3hOUVVGTkxGTkJRVk1zUjBGQlJ5eGhRVUZoTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkROME03UVVGRFFTeEpRVUZKTEUxQlFVMHNUVUZCVFN4SFFVRkhMRWRCUVVjc1NVRkJTU3hSUVVGUkxFTkJRVU03UVVGRGJrTXNTVUZCU1N4TlFVRk5MRTlCUVU4c1IwRkJSeXhKUVVGSkxFbEJRVWtzVTBGQlV5eERRVUZETzBGQlEzUkRPMEZCUTBFc1NVRkJTU3hOUVVGTkxGRkJRVkVzUjBGQlJ5eE5RVUZOTEVkQlFVY3NVVUZCVVN4RFFVRkRPMEZCUTNaRExFbEJRVWtzVFVGQlRTeFRRVUZUTEVkQlFVY3NUMEZCVHl4SFFVRkhMRk5CUVZNc1EwRkJRenRCUVVNeFF6dEJRVU5CTEVsQlFVa3NTVUZCU1N4UlFVRlJMRXRCUVVzc1EwRkJReXhKUVVGSkxGTkJRVk1zUzBGQlN5eERRVUZETEVWQlFVVTdRVUZETTBNc1VVRkJVU3hQUVVGUExFOUJRVThzUTBGQlF5eFBRVUZQTEVOQlFVTXNSVUZCUlN4VFFVRlRMRVZCUVVVc1NVRkJTU3hGUVVGRkxFTkJRVU1zUTBGQlF6dEJRVU53UkN4SlFVRkpMRU5CUVVNN1FVRkRURHRCUVVOQkxFbEJRVWtzU1VGQlNTeFJRVUZSTEVsQlFVa3NRMEZCUXl4RlFVRkZPMEZCUTNaQ0xGRkJRVkVzVTBGQlV5eERRVUZETEU5QlFVOHNSVUZCUlN4UFFVRlBMRVZCUVVVc1RVRkJUU3hEUVVGRExFTkJRVU03UVVGRE5VTXNVVUZCVVN4UFFVRlBMRTlCUVU4c1EwRkJReXhQUVVGUExFTkJRVU1zUlVGQlJTeFRRVUZUTEVWQlFVVXNTVUZCU1N4RlFVRkZMRU5CUVVNc1EwRkJRenRCUVVOd1JDeEpRVUZKTEVOQlFVTTdRVUZEVER0QlFVTkJMRWxCUVVrc1RVRkJUU3hUUVVGVExFZEJRVWNzVjBGQlZ5eERRVUZETEVkQlFVY3NSVUZCUlN4RFFVRkRPMEZCUTNoRE8wRkJRMEVzU1VGQlNTeFBRVUZQTEVsQlFVa3NUMEZCVHl4RFFVRkRMRTlCUVU4c1NVRkJTVHRCUVVOc1F5eFJRVUZSTEUxQlFVMHNVMEZCVXl4SFFVRkhPMEZCUXpGQ0xGbEJRVmtzVFVGQlRTeEZRVUZGTEUxQlFVMHNUMEZCVHl4RFFVRkRMRVZCUVVVc1UwRkJVeXhGUVVGRkxFdEJRVXNzUlVGQlJTeERRVUZETzBGQlEzWkVMRk5CUVZNc1EwRkJRenRCUVVOV0xGRkJRVkVzWjBKQlFXZENMRU5CUVVNc1IwRkJSeXhEUVVGRExFOUJRVThzUlVGQlJTeFRRVUZUTEVOQlFVTXNRMEZCUXp0QlFVTnFSRHRCUVVOQkxGRkJRVkVzVFVGQlRTeEpRVUZKTEVkQlFVY3NSMEZCUnl4SlFVRkpPMEZCUXpWQ0xGbEJRVmtzVFVGQlRTeFJRVUZSTEVkQlFVY3NTVUZCU1N4RFFVRkRMRWRCUVVjc1EwRkJReXhEUVVGRExFZEJRVWNzUjBGQlJ5eFRRVUZUTEV0QlFVc3NVVUZCVVN4SFFVRkhMRWxCUVVrc1EwRkJReXhGUVVGRkxFTkJRVU1zUTBGQlF5eERRVUZETzBGQlEyaEdMRmxCUVZrc1RVRkJUU3hMUVVGTExFZEJRVWNzVVVGQlVTeERRVUZETEZGQlFWRXNRMEZCUXl4RFFVRkRPMEZCUXpkRExGbEJRVmtzVTBGQlV5eERRVUZETEU5QlFVOHNSVUZCUlN4VFFVRlRMRWRCUVVjc1UwRkJVeXhIUVVGSExFdEJRVXNzUlVGQlJTeFJRVUZSTEVkQlFVY3NVVUZCVVN4SFFVRkhMRXRCUVVzc1EwRkJReXhEUVVGRE8wRkJRek5HTEZsQlFWa3NTVUZCU1N4UlFVRlJMRWRCUVVjc1EwRkJReXhGUVVGRk8wRkJRemxDTEdkQ1FVRm5RaXhUUVVGVExFTkJRVU1zUzBGQlN5eEhRVUZITEhGQ1FVRnhRaXhEUVVGRExFbEJRVWtzUTBGQlF5eERRVUZETzBGQlF6bEVMRmxCUVZrc1EwRkJReXhOUVVGTk8wRkJRMjVDTEdkQ1FVRm5RaXhuUWtGQlowSXNRMEZCUXl4TlFVRk5MRU5CUVVNc1QwRkJUeXhEUVVGRExFTkJRVU03UVVGRGFrUXNaMEpCUVdkQ0xFOUJRVThzUTBGQlF5eEZRVUZGTEZOQlFWTXNSVUZCUlN4SlFVRkpMRVZCUVVVc1EwRkJReXhEUVVGRE8wRkJRemRETEZsQlFWa3NRMEZCUXp0QlFVTmlMRkZCUVZFc1EwRkJReXhEUVVGRE8wRkJRMVlzVVVGQlVTeFRRVUZUTEVOQlFVTXNTMEZCU3l4SFFVRkhMSEZDUVVGeFFpeERRVUZETEVsQlFVa3NRMEZCUXl4RFFVRkRPMEZCUTNSRUxFbEJRVWtzUTBGQlF5eERRVUZETEVOQlFVTTdRVUZEVUN4RlFVRkRPMEZCUTBRN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFUdEJRVU5CTEZOQlFWTXNXVUZCV1N4RFFVRkRMRTlCUVU4c1JVRkJSVHRCUVVNdlFpeEpRVUZKTEUxQlFVMHNVMEZCVXl4SFFVRkhMR2RDUVVGblFpeERRVUZETEVkQlFVY3NRMEZCUXl4UFFVRlBMRU5CUVVNc1EwRkJRenRCUVVOd1JDeEpRVUZKTEVsQlFVa3NRMEZCUXl4VFFVRlRMRVZCUVVVN1FVRkRjRUlzVVVGQlVTeFBRVUZQTzBGQlEyWXNTVUZCU1N4RFFVRkRPMEZCUTB3c1NVRkJTU3h2UWtGQmIwSXNRMEZCUXl4VFFVRlRMRU5CUVVNc1MwRkJTeXhEUVVGRExFTkJRVU03UVVGRE1VTXNTVUZCU1N4blFrRkJaMElzUTBGQlF5eE5RVUZOTEVOQlFVTXNUMEZCVHl4RFFVRkRMRU5CUVVNN1FVRkRja01zU1VGQlNTeFRRVUZUTEVOQlFVTXNUVUZCVFN4RlFVRkZMRU5CUVVNN1FVRkRka0lzUTBGQlF6dEJRVU5FTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxGTkJRVk1zYlVKQlFXMUNMRU5CUVVNc1MwRkJTeXhGUVVGRk8wRkJRM0JETEVsQlFVa3NUMEZCVHl4TFFVRkxMRXRCUVVzc1RVRkJUU3hMUVVGTExFdEJRVXNzU1VGQlNTeFBRVUZQTEV0QlFVc3NRMEZCUXl4VFFVRlRMRXRCUVVzc1VVRkJVU3hKUVVGSkxFOUJRVThzUzBGQlN5eERRVUZETEZWQlFWVXNTMEZCU3l4UlFVRlJMRU5CUVVNc1EwRkJRenRCUVVOMFNDeERRVUZETzBGQlEwUTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQk8wRkJRMEU3UVVGRFFTeFRRVUZUTEZsQlFWa3NRMEZCUXl4UFFVRlBMRVZCUVVVN1FVRkRMMElzU1VGQlNTeFBRVUZQTEU5QlFVOHNTMEZCU3l4TlFVRk5MRWRCUVVjc1RVRkJUU3hEUVVGRExFOUJRVThzUjBGQlJ5eFBRVUZQTEVOQlFVTXNVMEZCVXl4RFFVRkRPMEZCUTI1RkxFTkJRVU03UVVGRFJEdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRVHRCUVVOQkxGTkJRVk1zWVVGQllTeERRVUZETEU5QlFVOHNSVUZCUlR0QlFVTm9ReXhKUVVGSkxFOUJRVThzVDBGQlR5eExRVUZMTEUxQlFVMHNSMEZCUnl4TlFVRk5MRU5CUVVNc1QwRkJUeXhIUVVGSExFOUJRVThzUTBGQlF5eFZRVUZWTEVOQlFVTTdRVUZEY0VVc1EwRkJRenRCUVVORU8wRkJRMEU3UVVGRFFUdEJRVU5CTzBGQlEwRTdRVUZEUVR0QlFVTkJPMEZCUTBFN1FVRkRRU3hUUVVGVExGTkJRVk1zUTBGQlF5eFBRVUZQTEVWQlFVVXNTVUZCU1N4RlFVRkZMRWRCUVVjc1JVRkJSVHRCUVVOMlF5eEpRVUZKTEVsQlFVa3NUMEZCVHl4TFFVRkxMRTFCUVUwc1JVRkJSVHRCUVVNMVFpeFJRVUZSTEUxQlFVMHNRMEZCUXl4UlFVRlJMRU5CUVVNc1JVRkJSU3hKUVVGSkxFVkJRVVVzUjBGQlJ5eEZRVUZGTEZGQlFWRXNSVUZCUlN4TlFVRk5MRVZCUVVVc1EwRkJReXhEUVVGRE8wRkJRM3BFTEZGQlFWRXNUMEZCVHp0QlFVTm1MRWxCUVVrc1EwRkJRenRCUVVOTUxFbEJRVWtzVDBGQlR5eERRVUZETEZWQlFWVXNSMEZCUnl4SlFVRkpMRU5CUVVNN1FVRkRPVUlzU1VGQlNTeFBRVUZQTEVOQlFVTXNVMEZCVXl4SFFVRkhMRWRCUVVjc1EwRkJRenRCUVVNMVFpeERRVUZETzBGQlEwUTdRVUZEUVR0QlFVTmxMRVZCUVVVc1EwRkJReXhSUVVGUk96dEJReTlJTVVJN1FVRkRRU3hKUVVGSkxFMUJRVTBzU1VGQlNTeERRVUZETEUxQlFVMHNRMEZCUXl4RlFVRkZMRVZCUVVVN1FVRkRNVUlzU1VGQlNTeE5RVUZOTEVOQlFVTXNSVUZCUlN4SFFVRkhMRVZCUVVVc1EwRkJRenRCUVVOdVFqczdPenNpZlE9PVxuIiwiLy8gY2xpcHMuanNcclxuXHJcbi8vIGltcG9ydCBlanMgZnJvbSAnLi91dGlsL2Vqcy5qcydcclxuaW1wb3J0IGVzY2FwZSBmcm9tICcuL3V0aWwvZXNjYXBlLmpzJ1xyXG5cclxuaW1wb3J0IHVpIGZyb20gJ0Bnb2NsaXBzL3VpLWtpdCdcclxuXHJcbi8qKlxyXG4gKiBQcmVmaWpvIHBhcmEgZXNwZWNpZmljYXIgcmVmZXJlbmNpYXMgYSBjbGlwcyBlbiBpbmNsdXNpb25lcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtzdHJpbmd9XHJcbiAqL1xyXG5jb25zdCBfY2xpcFByZWZpeCA9ICdjbGlwOic7XHJcblxyXG4vKipcclxuICogRXhwcmVzacOzbiBwYXJhIHZlcmlmaWNhciBzaSB1bmEgY2FkZW5hIHNvbG8gY29udGllbmUgZXNwYWNpb3MuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7UmVnRXhwfVxyXG4gKi9cclxuLy8gY29uc3QgX3doaXRlc3BhY2VSZWdleHAgPSAvXlxccyokLztcclxuXHJcbi8qKlxyXG4gKiBNYXBzIHJvb3QgZWxlbWVudHMgdG8gY2xpcHMuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7V2Vha01hcDxIVE1MRWxlbWVudCwgQ2xpcD59XHJcbiAqL1xyXG5jb25zdCBfcm9vdHMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogU3RvcmVzIHByaXZhdGUgc3RhdGUgZm9yIGNsaXBzLlxyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1dlYWtNYXA8Q2xpcCwge1xyXG4gKiAgICAgcm9vdDogSFRNTEVsZW1lbnR8bnVsbCxcclxuICogICAgIGxpc3RlbmVyczogTWFwLFxyXG4gKiAgICAgbG9hZFN0YXJ0ZWQ6IGZhbHNlLFxyXG4gKiAgICAgbG9hZFRpbWU6IDAgXHJcbiAqIH0+fVxyXG4gKi9cclxuY29uc3QgX3N0YXRlcyA9IG5ldyBXZWFrTWFwKClcclxuXHJcbi8qKlxyXG4gKiBTaGFyZWQgc3R5bGUgZWxlbWVudCBjb250YWluaW5nIHRoZSBzdHlsZXMgb2YgcmVnaXN0ZXJlZCBjbGlwcy5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge0hUTUxTdHlsZUVsZW1lbnR8dW5kZWZpbmVkfVxyXG4gKi9cclxubGV0IF9zdHlsZUVsZW1lbnRcclxuXHJcblxyXG4vKipcclxuICogQmFzZSBjbGFzcyBmb3IgY2xpcHMuXHJcbiAqL1xyXG5jbGFzcyBDbGlwIHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEF2YWlsYWJsZSBpbmNsdXNpb24gcG9zaXRpb25zLlxyXG4gICAgICpcclxuICAgICAqIEBlbnVtIHtzdHJpbmd9XHJcbiAgICAgKi9cclxuICAgIHN0YXRpYyBQb3NpdGlvbiA9IE9iamVjdC5mcmVlemUoe1xyXG4gICAgICAgIHN0YXJ0OiAnc3RhcnQnLFxyXG4gICAgICAgIGVuZDogJ2VuZCcsXHJcbiAgICAgICAgYmVmb3JlOiAnYmVmb3JlJyxcclxuICAgICAgICBhZnRlcjogJ2FmdGVyJyxcclxuICAgICAgICByZXBsYWNlOiAncmVwbGFjZSdcclxuICAgIH0pXHJcbiAgICBcclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIENsaXAgaW5zdGFuY2UuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBDcmVhdGlvbiBvcHRpb25zLlxyXG4gICAgICovXHJcbiAgICBjb25zdHJ1Y3RvcihvcHRpb25zID0ge30pIHtcclxuICAgICAgICBfc3RhdGVzLnNldCh0aGlzLCB7XHJcbiAgICAgICAgICAgIHJvb3Q6IG51bGwsXHJcbiAgICAgICAgICAgIGxpc3RlbmVyczogbmV3IE1hcCgpLFxyXG4gICAgICAgICAgICBsb2FkU3RhcnRlZDogZmFsc2UsXHJcbiAgICAgICAgICAgIGxvYWRUaW1lOiAwXHJcbiAgICAgICAgfSlcclxuXHJcbiAgICAgICAgdGhpcy5jcmVhdGUob3B0aW9ucylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgcm9vdCBlbGVtZW50LlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtFbGVtZW50fG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHJvb3QoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLnJvb3RcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgdHlwZSBuYW1lLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNsaXBOYW1lKCkge1xyXG4gICAgICAgIHJldHVybiB0aGlzLmNvbnN0cnVjdG9yLm5hbWVcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsb3Nlc3QgYW5jZXN0b3IgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAdHlwZSB7Q2xpcHxudWxsfVxyXG4gICAgICogQHJlYWRvbmx5XHJcbiAgICAgKi9cclxuICAgIGdldCBwYXJlbnRDbGlwKCkge1xyXG4gICAgICAgIGZvciAobGV0IGVsZW1lbnQgPSB0aGlzLnJvb3Q/LnBhcmVudEVsZW1lbnQ7IGVsZW1lbnQ7IGVsZW1lbnQgPSBlbGVtZW50LnBhcmVudEVsZW1lbnQpIHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICByZXR1cm4gY2xpcFxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gbnVsbFxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW1tZWRpYXRlIGNoaWxkIGNsaXBzLCBleGNsdWRpbmcgdGhlaXIgZGVzY2VuZGFudHMuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXBbXX1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgY2hpbGRDbGlwcygpIHtcclxuICAgICAgICBjb25zdCBjbGlwcyA9IFtdXHJcblxyXG4gICAgICAgIGNvbnN0IGNvbGxlY3QgPSBlbGVtZW50ID0+IHtcclxuICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuXHJcbiAgICAgICAgICAgIGlmIChjbGlwKSB7XHJcbiAgICAgICAgICAgICAgICBjbGlwcy5wdXNoKGNsaXApXHJcbiAgICAgICAgICAgICAgICByZXR1cm5cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBlbGVtZW50LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCByb290ID0gdGhpcy5yb290XHJcblxyXG4gICAgICAgIGlmIChyb290KSB7XHJcbiAgICAgICAgICAgIGZvciAoY29uc3QgY2hpbGQgb2Ygcm9vdC5jaGlsZHJlbikge1xyXG4gICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIGNsaXBzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBOdW1iZXIgb2YgaW1tZWRpYXRlIGNoaWxkIGNsaXBzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtudW1iZXJ9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGNoaWxkQ291bnQoKSB7XHJcbiAgICAgICAgcmV0dXJuIHRoaXMuY2hpbGRDbGlwcy5sZW5ndGhcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFRpbWVzdGFtcCBvZiB0aGUgbGFzdCBzdWNjZXNzZnVsIGRhdGEgbG9hZCwgb3IgemVybyBpZiBub25lIGhhcyBjb21wbGV0ZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge251bWJlcn1cclxuICAgICAqIEByZWFkb25seVxyXG4gICAgICovXHJcbiAgICBnZXQgbG9hZFRpbWUoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9zdGF0ZXMuZ2V0KHRoaXMpLmxvYWRUaW1lXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgY2xpcCBpbnN0YW5jZS4gQ2FsbGVkIGJ5IHRoZSBjb25zdHJ1Y3Rvci5cclxuICAgICAqIFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IG9wdGlvbnMgQ3JlYXRpb24gb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfVxyXG4gICAgICovXHJcbiAgICBjcmVhdGUob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIEluY2x1ZGVzIHRoZSBjbGlwIHJlbGF0aXZlIHRvIHRoZSBzcGVjaWZpZWQgdGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtFbGVtZW50fSB0YXJnZXQgVGFyZ2V0IGVsZW1lbnQuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnM9e31dIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Q2xpcC5Qb3NpdGlvbn0gW29wdGlvbnMucG9zaXRpb249Q2xpcC5Qb3NpdGlvbi5lbmRdIFBvc2l0aW9uIHJlbGF0aXZlIHRvIHRoZSB0YXJnZXQgZWxlbWVudC5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW29wdGlvbnMuaGlkZGVuPWZhbHNlXSBJbml0aWFsIHZpc2liaWxpdHkgb2YgdGhlIGNsaXAuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxDbGlwPn0gUmVzb2x2ZXMgdG8gdGhpcyBjbGlwIGFmdGVyIHJlYWR5KCkgY29tcGxldGVzLlxyXG4gICAgICovXHJcbiAgICBhc3luYyBpbmNsdWRlKHRhcmdldCwgb3B0aW9ucyA9IHt9KSB7XHJcbiAgICAgICAgb3B0aW9ucyA9IHsgLi4ub3B0aW9ucyB9XHJcblxyXG4gICAgICAgIGNvbnN0IHN0YXRlID0gX3N0YXRlcy5nZXQodGhpcyk7XHJcbiAgICAgICAgY29uc3QgcHJldmlvdXMgPSBzdGF0ZS5pbmNsdWRlUHJvbWlzZSA/PyBQcm9taXNlLnJlc29sdmUoKTtcclxuXHJcbiAgICAgICAgcmV0dXJuIGF3YWl0IChzdGF0ZS5pbmNsdWRlUHJvbWlzZSA9IHByZXZpb3VzLmNhdGNoKCgpID0+IHt9KS50aGVuKCgpID0+IFxyXG4gICAgICAgICAgICBfaW5jbHVkZS5jYWxsKHRoaXMsIHRhcmdldCwgb3B0aW9ucykpKTtcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFJlbmRlcnMgdGhlIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtSZW5kZXJDb250ZXh0fSBjdHggUmVuZGVyaW5nIGNvbnRleHQuXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gW29wdGlvbnNdIEFkZGl0aW9uYWwgcmVuZGVyaW5nIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7RG9jdW1lbnRGcmFnbWVudHxFbGVtZW50fHN0cmluZ3xQcm9taXNlPERvY3VtZW50RnJhZ21lbnR8RWxlbWVudHxzdHJpbmc+fSBSZW5kZXJlZCBjb250ZW50LlxyXG4gICAgICovXHJcbiAgICBhc3luYyByZW5kZXIoY3R4LCBvcHRpb25zKSB7XHJcbiAgICAgICAgLy8gVE9ETzogQ3JlbyBxdWUgbGEgaW1wbGVtZW50YWNpw7NuIHBvciBkZWZlY3RvIGRlYmVyw61hIGludGVudGFyIHJlbmRlcml6YXIgbGEgcGxhbnRpbGxhIHBvciBkZWZlY3RvLlxyXG4gICAgICAgIHJldHVybiAvKmh0bWwqL2A8ZGl2IGRhdGEtY2xpcD1cIiR7dGhpcy5jbGlwTmFtZX1cIj48L2Rpdj5gXHJcbiAgICAgICAgLy8gcmV0dXJuIF9yZW5kZXJUZW1wbGF0ZSh0aGlzKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGdlbmVyYXRlZCBjb250ZW50IGFuZCBhZGRzIHRoZSBuZWNlc3NhcnkgZXZlbnQgbGlzdGVuZXJzLiBDYWxsZWQgb24gZXZlcnkgaW5jbHVzaW9uLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gQWRkaXRpb25hbCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbb3B0aW9ucy5mcmVzaD1mYWxzZV0gV2hldGhlciB0aGUgcm9vdCBlbGVtZW50IHdhcyBuZXdseSBjcmVhdGVkLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR8UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgcmVhZHkob3B0aW9ucykge31cclxuXHJcbiAgICAvKipcclxuICAgICAqIExvYWRzIGFkZGl0aW9uYWwgZGF0YS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7KnxQcm9taXNlPCo+fSBEYXRhIHBhc3NlZCB0byB1cGRhdGUoKS5cclxuICAgICAqL1xyXG4gICAgYXN5bmMgbG9hZChvcHRpb25zKSB7fVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogVXBkYXRlcyB0aGUgY2xpcCBjb250ZW50IGFmdGVyIGxvYWRpbmcgYWRkaXRpb25hbCBkYXRhLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIEFkZGl0aW9uYWwgb3B0aW9ucy5cclxuICAgICAqIEBwYXJhbSB7Kn0gb3B0aW9ucy5kYXRhIExvYWRlZCBkYXRhLlxyXG4gICAgICogQHJldHVybnMge3ZvaWR8UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgYXN5bmMgdXBkYXRlKG9wdGlvbnMpIHt9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBJbml0aWF0ZXMgdGhlIHJlbG9hZCBvZiB0aGUgY2xpcC5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTx2b2lkPn1cclxuICAgICAqL1xyXG4gICAgYXN5bmMgcmVsb2FkKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsZWFycyB0aGUgY2xpcCBjb250ZW50IHNvIGl0IGNhbiBiZSByZW5kZXJlZCBhZ2Fpbi5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyBBZGRpdGlvbmFsIG9wdGlvbnMuXHJcbiAgICAgKi9cclxuICAgIGNsZWFyKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIFNob3dzIG9yIGhpZGVzIHRoZSBjbGlwLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3Nob3ddIFdoZXRoZXIgdG8gc2hvdyB0aGUgY2xpcC4gSWYgb21pdHRlZCwgdG9nZ2xlcyBpdHMgdmlzaWJpbGl0eS5cclxuICAgICAqL1xyXG4gICAgdG9nZ2xlKHNob3csIG9wdGlvbnMpIHtcclxuICAgICAgICB1aS50b2dnbGUodGhpcy5yb290LCBzaG93LCBvcHRpb25zKVxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ2hlY2tzIHdoZXRoZXIgdGhlIGNsaXAgaXMgdmlzaWJsZS5cclxuICAgICAqXHJcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gV2hldGhlciB0aGUgY2xpcCBpcyB2aXNpYmxlLlxyXG4gICAgICovXHJcbiAgICBpc1Zpc2libGUoKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIHRoZSBjbGlwIGZyb20gdGhlIERPTS5cclxuICAgICAqL1xyXG4gICAgcmVtb3ZlKCkge1xyXG4gICAgICAgIC8vIC4uLlxyXG4gICAgfVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogRGVzdHJveXMgdGhlIGNsaXAgYW5kIHJlbGVhc2VzIGl0cyByZXNvdXJjZXMuXHJcbiAgICAgKi9cclxuICAgIGRlc3Ryb3koKSB7XHJcbiAgICAgICAgLy8gLi4uXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZWdpc3RlcnMgYW4gZXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb24oQ2xpcEV2ZW50KTogdm9pZH0gbGlzdGVuZXIgRXZlbnQgbGlzdGVuZXIuXHJcbiAgICAgKiBAcmV0dXJucyB7Q2xpcH0gVGhpcyBjbGlwLlxyXG4gICAgICovXHJcbiAgICBvbih0eXBlLCBsaXN0ZW5lcikge1xyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSAhPT0gJ3N0cmluZycgfHwgdHlwZS5sZW5ndGggPT09IDApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCB0eXBlOiBhIG5vbi1lbXB0eSBzdHJpbmcgaXMgcmVxdWlyZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICh0eXBlb2YgbGlzdGVuZXIgIT09ICdmdW5jdGlvbicpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBldmVudCBsaXN0ZW5lcjogYSBmdW5jdGlvbiBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgICAgICBsZXQgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAoIWxpc3RlbmVycykge1xyXG4gICAgICAgICAgICBzdGF0ZS5saXN0ZW5lcnMuc2V0KHR5cGUsIGxpc3RlbmVycyA9IG5ldyBTZXQoKSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGxpc3RlbmVycy5hZGQobGlzdGVuZXIpXHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZW1vdmVzIGFuIGV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIEV2ZW50IHR5cGUuXHJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9uKENsaXBFdmVudCk6IHZvaWR9IGxpc3RlbmVyIEV2ZW50IGxpc3RlbmVyLlxyXG4gICAgICogQHJldHVybnMge0NsaXB9IFRoaXMgY2xpcC5cclxuICAgICAqL1xyXG4gICAgb2ZmKHR5cGUsIGxpc3RlbmVyKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBsaXN0ZW5lciAhPT0gJ2Z1bmN0aW9uJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IGxpc3RlbmVyOiBhIGZ1bmN0aW9uIGlzIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBzdGF0ZSA9IF9zdGF0ZXMuZ2V0KHRoaXMpXHJcbiAgICAgICAgY29uc3QgbGlzdGVuZXJzID0gc3RhdGUubGlzdGVuZXJzLmdldCh0eXBlKVxyXG5cclxuICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgIGxpc3RlbmVycy5kZWxldGUobGlzdGVuZXIpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzLnNpemUgPT09IDApIHtcclxuICAgICAgICAgICAgICAgIHN0YXRlLmxpc3RlbmVycy5kZWxldGUodHlwZSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgcmV0dXJuIHRoaXNcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEZpcmVzIGFuIGV2ZW50IHN5bmNocm9ub3VzbHkuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd8Q2xpcEV2ZW50fHt0eXBlOiBzdHJpbmcsIGRldGFpbD86ICp9fSBldmVudCBFdmVudCB0byBmaXJlLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBEaXNwYXRjaCBvcHRpb25zLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufCdwb3N0J30gW29wdGlvbnMuc3ByZWFkPWZhbHNlXVxyXG4gICAgICogV2hldGhlciB0byBwcm9wYWdhdGUgdG8gZGVzY2VuZGFudHM6IHRydWUgZm9yIHByZW9yZGVyLCAncG9zdCcgZm9yIHBvc3RvcmRlci5cclxuICAgICAqIEByZXR1cm5zIHtDbGlwfSBUaGlzIGNsaXAuXHJcbiAgICAgKi9cclxuICAgIGZpcmUoZXZlbnQsIHsgc3ByZWFkID0gZmFsc2UgfSA9IHt9KSB7XHJcbiAgICAgICAgLy8gU2Ugbm9ybWFsaXphIGVsIGV2ZW50by5cclxuICAgICAgICBpZiAoIShldmVudCBpbnN0YW5jZW9mIENsaXBFdmVudCkpIHtcclxuICAgICAgICAgICAgaWYgKHR5cGVvZiBldmVudCA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50ID0gbmV3IENsaXBFdmVudChldmVudClcclxuICAgICAgICAgICAgfSBlbHNlIGlmICh0eXBlb2YgZXZlbnQgPT09ICdvYmplY3QnICYmIGV2ZW50ICE9PSBudWxsICYmIHR5cGVvZiBldmVudC50eXBlID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgZXZlbnQgPSBuZXcgQ2xpcEV2ZW50KGV2ZW50LnR5cGUsIGV2ZW50LmRldGFpbClcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoXHJcbiAgICAgICAgICAgICAgICAgICAgJ0ludmFsaWQgZXZlbnQ6IGV4cGVjdGVkIGEgdHlwZSBzdHJpbmcsIGEgQ2xpcEV2ZW50LCBvciBhbiBvYmplY3Qgd2l0aCBhIHN0cmluZyBcInR5cGVcIiBwcm9wZXJ0eS4nXHJcbiAgICAgICAgICAgICAgICApXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHZhbGlkYW4gbGFzIG9wY2lvbmVzIGFkaWNpb25hbGVzLlxyXG4gICAgICAgIGlmIChzcHJlYWQgIT09IGZhbHNlICYmIHNwcmVhZCAhPT0gdHJ1ZSAmJiBzcHJlYWQgIT09ICdwb3N0Jykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHNwcmVhZDogZXhwZWN0ZWQgZmFsc2UsIHRydWUsIG9yIFwicG9zdFwiLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBldmVudFN0YXRlID0gX2V2ZW50U3RhdGVzLmdldChldmVudClcclxuXHJcbiAgICAgICAgLy8gU2UgaW1waWRlIGVtaXRpciBsYSBtaXNtYSBpbnN0YW5jaWEgZGVsIGV2ZW50byBtaWVudHJhcyBzZSBlc3TDoSBwcm9jZXNhbmRvLlxyXG4gICAgICAgIGlmIChldmVudFN0YXRlLnRhcmdldCAhPT0gbnVsbCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgZXZlbnQgaXMgYWxyZWFkeSBiZWluZyBkaXNwYXRjaGVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBkaXNwYXRjaCA9IGNsaXAgPT4ge1xyXG4gICAgICAgICAgICAvLyBTZSBwcm9wYWdhIGVuIHBvc3RvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gJ3Bvc3QnKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIGNsaXAuY2hpbGRDbGlwcykge1xyXG4gICAgICAgICAgICAgICAgICAgIGRpc3BhdGNoKGNoaWxkKVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAvLyBTZSBlamVjdXRhbiBsb3MgbGlzdGVuZXJzIGRlIGVzdGUgY2xpcC5cclxuICAgICAgICAgICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldChjbGlwKVxyXG4gICAgICAgICAgICBjb25zdCBsaXN0ZW5lcnMgPSBzdGF0ZS5saXN0ZW5lcnMuZ2V0KGV2ZW50LnR5cGUpXHJcblxyXG4gICAgICAgICAgICBpZiAobGlzdGVuZXJzKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBwcmV2aW91c1RhcmdldCA9IGV2ZW50U3RhdGUuY3VycmVudFRhcmdldFxyXG4gICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gY2xpcFxyXG5cclxuICAgICAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZm9yIChjb25zdCBsaXN0ZW5lciBvZiBbLi4ubGlzdGVuZXJzXSkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbGlzdGVuZXIuY2FsbChjbGlwLCBldmVudClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfSBjYXRjaCAoZXJyKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zb2xlLmVycm9yKFxyXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGBFcnJvciBjYWxsaW5nIGV2ZW50IGxpc3RlbmVyIFwiJHtldmVudC50eXBlfVwiIGluIGNsaXAgXCIke2NsaXAuY2xpcE5hbWV9XCI6YCxcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBlcnJcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIClcclxuICAgICAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIH0gZmluYWxseSB7XHJcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRTdGF0ZS5jdXJyZW50VGFyZ2V0ID0gcHJldmlvdXNUYXJnZXRcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgLy8gU2UgcHJvcGFnYSBlbiBwcmVvcmRlbi5cclxuICAgICAgICAgICAgaWYgKHNwcmVhZCA9PT0gdHJ1ZSkge1xyXG4gICAgICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBjbGlwLmNoaWxkQ2xpcHMpIHtcclxuICAgICAgICAgICAgICAgICAgICBkaXNwYXRjaChjaGlsZClcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSB0aGlzXHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIGRpc3BhdGNoKHRoaXMpXHJcbiAgICAgICAgfSBmaW5hbGx5IHtcclxuICAgICAgICAgICAgZXZlbnRTdGF0ZS50YXJnZXQgPSBudWxsXHJcbiAgICAgICAgICAgIGV2ZW50U3RhdGUuY3VycmVudFRhcmdldCA9IG51bGxcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiB0aGlzXHJcbiAgICB9XHJcblxyXG59XHJcblxyXG5cclxuLyoqXHJcbiAqIFBlcmZvcm1zIHRoZSBjbGlwIGluY2x1c2lvbi5cclxuICpcclxuICogQHByaXZhdGVcclxuICogQHRoaXMge0NsaXB9XHJcbiAqIEBzZWUgQ2xpcCNpbmNsdWRlXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW5jbHVkZSh0YXJnZXQsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgLy8gU2UgdmFsaWRhIGVsIGRlc3Rpbm8uXHJcbiAgICBpZiAoIXRhcmdldCB8fCAodGFyZ2V0Lm5vZGVUeXBlICE9PSBOb2RlLkVMRU1FTlRfTk9ERSAmJiB0YXJnZXQubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgdGFyZ2V0OiBtdXN0IGJlIGFuIEVsZW1lbnQgb3IgQ29tbWVudC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHZhbGlkYSBsYSBwb3NpY2nDs24gZXNwZWNpZmljYWRhIHkgc2UgcmV0aXJhIGxhIG9wY2nDs24gcGFyYSBldml0YXIgYXJyYXN0cmFybGEuXHJcbiAgICBjb25zdCBwb3NpdGlvbiA9IG9wdGlvbnMucG9zaXRpb24gPz8gQ2xpcC5Qb3NpdGlvbi5lbmRcclxuICAgIGlmICghT2JqZWN0LnZhbHVlcyhDbGlwLlBvc2l0aW9uKS5pbmNsdWRlcyhwb3NpdGlvbikpIHtcclxuICAgICAgICB0aHJvdyBuZXcgUmFuZ2VFcnJvcihgSW52YWxpZCBwb3NpdGlvbjogJHtTdHJpbmcocG9zaXRpb24pfS5gKVxyXG4gICAgfVxyXG4gICAgZGVsZXRlIG9wdGlvbnMucG9zaXRpb25cclxuXHJcbiAgICAvLyBMb3MgY29tZW50YXJpb3Mgbm8gcHVlZGVuIGNvbnRlbmVyIG5vZG9zLlxyXG4gICAgaWYgKHRhcmdldC5ub2RlVHlwZSA9PT0gTm9kZS5DT01NRU5UX05PREUgJiYgKHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLnN0YXJ0IHx8IHBvc2l0aW9uID09PSBDbGlwLlBvc2l0aW9uLmVuZCkpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHBvc2l0aW9uOiBzdGFydCBhbmQgZW5kIHJlcXVpcmUgYW4gRWxlbWVudCB0YXJnZXQuJylcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBjb21wcnVlYmEgbGFzIHBvc2ljaW9uZXMgcXVlIHJlcXVpZXJlbiBxdWUgZWwgZWxlbWVudG8gZGVzdGlubyBlc3TDqSBjb250ZW5pZG8gZW4gb3RybyBlbGVtZW50by5cclxuICAgIGlmIChbQ2xpcC5Qb3NpdGlvbi5iZWZvcmUsIENsaXAuUG9zaXRpb24uYWZ0ZXIsIENsaXAuUG9zaXRpb24ucmVwbGFjZV0uaW5jbHVkZXMocG9zaXRpb24pICYmICF0YXJnZXQucGFyZW50Tm9kZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgdGFyZ2V0OiBtdXN0IGhhdmUgYSBwYXJlbnQgbm9kZSBmb3IgcG9zaXRpb24gXCIke3Bvc2l0aW9ufVwiLmApXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVjdXBlcmEgZWwgZXN0YWRvIGRlbCBjbGlwLlxyXG4gICAgY29uc3Qgc3RhdGUgPSBfc3RhdGVzLmdldCh0aGlzKVxyXG5cclxuICAgIC8vIFNlIGdlbmVyYSBsYSByYcOteiBzaSB0b2RhdsOtYSBubyBleGlzdGUuICAgIFxyXG4gICAgbGV0IHJvb3QgPSBzdGF0ZS5yb290LCBmcmVzaCA9IGZhbHNlXHJcbiAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICBjb25zdCBjdHggPSBuZXcgUmVuZGVyQ29udGV4dCh0aGlzKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGxldCByZXN1bHRcclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICByZXN1bHQgPSBhd2FpdCB0aGlzLnJlbmRlcihjdHgsIG9wdGlvbnMpXHJcbiAgICAgICAgfSBjYXRjaCAoY2F1c2UpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHJlbmRlciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSk7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0ID09IG51bGwpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgTWlzc2luZyByZW5kZXIgb3V0cHV0IGZvciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmApXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAocmVzdWx0Lm5vZGVUeXBlID09PSBOb2RlLkVMRU1FTlRfTk9ERSkge1xyXG4gICAgICAgICAgICByb290ID0gcmVzdWx0O1xyXG4gICAgICAgIH0gZWxzZSB7XHJcbiAgICAgICAgICAgIGlmICh0eXBlb2YgcmVzdWx0ID09PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICAgICAgY3R4LnByaW50KHJlc3VsdClcclxuICAgICAgICAgICAgICAgIHJlc3VsdCA9IGF3YWl0IGN0eC5yZXNvbHZlKClcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKHJlc3VsdC5ub2RlVHlwZSA9PT0gTm9kZS5ET0NVTUVOVF9GUkFHTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICBmb3IgKGNvbnN0IG5vZGUgb2YgcmVzdWx0LmNoaWxkTm9kZXMpIHtcclxuICAgICAgICAgICAgICAgICAgICBpZiAobm9kZS5ub2RlVHlwZSA9PT0gTm9kZS5FTEVNRU5UX05PREUpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHJvb3QpIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ011bHRpcGxlIHJvb3QgZWxlbWVudHMgYXJlIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICAgICAgcm9vdCA9IG5vZGVcclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgPT09IE5vZGUuVEVYVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChub2RlLmRhdGEudHJpbSgpLmxlbmd0aCA+IDApIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ1RleHQgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50IGlzIG5vdCBhbGxvd2VkLicpXHJcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKG5vZGUubm9kZVR5cGUgIT09IE5vZGUuQ09NTUVOVF9OT0RFKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuc3VwcG9ydGVkIG5vZGUgdHlwZSAoJHtub2RlLm5vZGVUeXBlfSkgb3V0c2lkZSB0aGUgcm9vdCBlbGVtZW50LmApXHJcbiAgICAgICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICAgICAgfVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIXJvb3QpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignTWlzc2luZyBjbGlwIHJvb3Q6IHJlbmRlcigpIG11c3QgcmV0dXJuIGFuIEVsZW1lbnQsICcgKyBcclxuICAgICAgICAgICAgICAgICdvciBhIERvY3VtZW50RnJhZ21lbnQvSFRNTCBzdHJpbmcgY29udGFpbmluZyBhIHNpbmdsZSByb290IGVsZW1lbnQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIGNvbXBydWViYSBxdWUgZWwgbWlzbW8gZWxlbWVudG8gbm8gZXN0w6kgYXNvY2lhZG8gYSBvdHJvIGNsaXAuXHJcbiAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQocm9vdClcclxuICAgICAgICBpZiAoY2xpcCAmJiBjbGlwICE9PSB0aGlzKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoJ0NsaXAgcm9vdCBhbHJlYWR5IGJlbG9uZ3MgdG8gYW5vdGhlciBjbGlwLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAvLyBTZSBpZGVudGlmaWNhIGVsIGVsZW1lbnRvIHJhw616IGRlbCBjbGlwLlxyXG4gICAgICAgIHJvb3Quc2V0QXR0cmlidXRlKCdkYXRhLWNsaXAnLCB0aGlzLmNsaXBOYW1lKVxyXG5cclxuICAgICAgICAvLyBTZSBpbmRpY2EgcXVlIGxhIHJhw616IGVzIGRlIHJlY2llbnRlIGNyZWFjacOzbi5cclxuICAgICAgICBmcmVzaCA9IHRydWVcclxuICAgIH1cclxuXHJcbiAgICAvLyBFbCBkZXN0aW5vIHB1ZWRlIGhhYmVyIGNhbWJpYWRvIGR1cmFudGUgZWwgcmVuZGVyaXphZG8uXHJcbiAgICBpZiAoW0NsaXAuUG9zaXRpb24uYmVmb3JlLCBDbGlwLlBvc2l0aW9uLmFmdGVyLCBDbGlwLlBvc2l0aW9uLnJlcGxhY2VdLmluY2x1ZGVzKHBvc2l0aW9uKSAmJiAhdGFyZ2V0LnBhcmVudE5vZGUpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdUaGUgdGFyZ2V0IGVsZW1lbnQgbXVzdCBoYXZlIGEgcGFyZW50IGZvciB0aGlzIGluY2x1c2lvbiBwb3NpdGlvbi4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHJlY2hhemFuIGRlc3Rpbm9zIGRlbnRybyBkZSBsYSBwcm9waWEgcmHDrXouXHJcbiAgICBpZiAocm9vdC5jb250YWlucyh0YXJnZXQpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignVGhlIHRhcmdldCBlbGVtZW50IGNhbm5vdCBiZSBjb250YWluZWQgd2l0aGluIHRoZSBjbGlwIHJvb3QuJylcclxuICAgIH1cclxuXHJcbiAgICBpZiAoZnJlc2gpIHtcclxuICAgICAgICAvLyBTZSB2aW5jdWxhIGVsIGVsZW1lbnRvIHJhw616IGNvbiBsYSBpbnN0YW5jaWEgZGVsIGNsaXAuIFxyXG4gICAgICAgIF9yb290cy5zZXQocm9vdCwgdGhpcylcclxuXHJcbiAgICAgICAgLy8gU2UgZ3VhcmRhIGVsIGVsZW1lbnRvIHJhw616IGVuIGVsIGVzdGFkbyBpbnRlcm5vIGRlIGxhIGluc3RhbmNpYS5cclxuICAgICAgICBzdGF0ZS5yb290ID0gcm9vdFxyXG5cclxuICAgICAgICAvLyBSZWZlcmVuY2lhIHBhcmEgZGVwdXJhY2nDs24uXHJcbiAgICAgICAgLy8gVE9ETzogRGFybGUgdW4gcGVuc2FkYSBhIGxhIG5vbWVuY2xhdHVyYSBkZSBsYSBwcm9waWVkYWQuXHJcbiAgICAgICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHJvb3QsICdfX2NsaXAnLCB7XHJcbiAgICAgICAgICAgIHZhbHVlOiB0aGlzLFxyXG4gICAgICAgICAgICBjb25maWd1cmFibGU6IHRydWVcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGHDsWFkZSBlbCBhdHJpYnV0byBoaWRkZW4gY3VhbmRvIHNlIGhheWEgZXNwZWNpZmljYWRvLlxyXG4gICAgaWYgKG9wdGlvbnMuaGlkZGVuKSB7XHJcbiAgICAgICAgcm9vdC5oaWRkZW4gPSB0cnVlXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgZ3VhcmRhIHNpIGxhIHJhw616IGVzdGFiYSBjb25lY3RhZGEgYW50ZXMgZGUgaW5jbHVpcmxhIGVuIGVsIGRlc3Rpbm8uXHJcbiAgICBjb25zdCB3YXNDb25uZWN0ZWQgPSByb290LmlzQ29ubmVjdGVkXHJcblxyXG4gICAgLy8gUmVjZXB0b3JlcyBkZSBldmVudG9zLlxyXG4gICAgY29uc3QgZXZlbnRUYXJnZXRzID0ge1xyXG4gICAgICAgIGRldGFjaDogW10sIGF0dGFjaDogW10gICAgICAgIFxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGluc2VydGEgbGEgcmHDrXouXHJcbiAgICBzd2l0Y2ggKHBvc2l0aW9uKSB7XHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLmFmdGVyOlxyXG4gICAgICAgICAgICB0YXJnZXQuYWZ0ZXIocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLmJlZm9yZTpcclxuICAgICAgICAgICAgdGFyZ2V0LmJlZm9yZShyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG5cclxuICAgICAgICBjYXNlIENsaXAuUG9zaXRpb24ucmVwbGFjZTpcclxuICAgICAgICAgICAgY29uc3QgY29ubmVjdGVkID0gdGFyZ2V0LmlzQ29ubmVjdGVkXHJcblxyXG4gICAgICAgICAgICBpZiAodGFyZ2V0LmNvbnRhaW5zKHJvb3QpKSB7XHJcbiAgICAgICAgICAgICAgICB0YXJnZXQuYmVmb3JlKHJvb3QpXHJcbiAgICAgICAgICAgICAgICB0YXJnZXQucmVtb3ZlKClcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIHRhcmdldC5yZXBsYWNlV2l0aChyb290KVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAoY29ubmVjdGVkKSB7XHJcbiAgICAgICAgICAgICAgICBjb25zdCBjb2xsZWN0ID0gZWxlbWVudCA9PiB7XHJcbiAgICAgICAgICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBbLi4uZWxlbWVudC5jaGlsZHJlbl0pIHtcclxuICAgICAgICAgICAgICAgICAgICAgICAgY29sbGVjdChjaGlsZClcclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICAgICAgXHJcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgY2xpcCA9IF9yb290cy5nZXQoZWxlbWVudClcclxuICAgICAgICAgICAgICAgICAgICBpZiAoY2xpcCkge1xyXG4gICAgICAgICAgICAgICAgICAgICAgICBldmVudFRhcmdldHMuZGV0YWNoLnB1c2goY2xpcClcclxuICAgICAgICAgICAgICAgICAgICB9XHJcbiAgICAgICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICAgICAgY29sbGVjdCh0YXJnZXQpO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgICAgIGJyZWFrXHJcblxyXG4gICAgICAgIGNhc2UgQ2xpcC5Qb3NpdGlvbi5zdGFydDpcclxuICAgICAgICAgICAgdGFyZ2V0LnByZXBlbmQocm9vdClcclxuICAgICAgICAgICAgYnJlYWtcclxuXHJcbiAgICAgICAgY2FzZSBDbGlwLlBvc2l0aW9uLmVuZDpcclxuICAgICAgICAgICAgdGFyZ2V0LmFwcGVuZChyb290KVxyXG4gICAgICAgICAgICBicmVha1xyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGRldGVybWluYSBzaSBlbWl0aXIgZWwgZXZlbnRvIFwiYXR0YWNoXCIgbyBcImRldGFjaFwiIHNvYnJlIGVsIGNsaXAgaW5jbHXDrWRvIHkgbG9zIGNsaXBzIGNvbnRlbmlkb3MuXHJcbiAgICBjb25zdCBpc0Nvbm5lY3RlZCA9IHJvb3QuaXNDb25uZWN0ZWRcclxuICAgIGlmIChpc0Nvbm5lY3RlZCAhPT0gd2FzQ29ubmVjdGVkKSB7XHJcbiAgICAgICAgY29uc3QgY29sbGVjdCA9IGVsZW1lbnQgPT4ge1xyXG4gICAgICAgICAgICBjb25zdCBjbGlwID0gX3Jvb3RzLmdldChlbGVtZW50KVxyXG5cclxuICAgICAgICAgICAgaWYgKGNsaXAgJiYgaXNDb25uZWN0ZWQpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50VGFyZ2V0cy5hdHRhY2gucHVzaChjbGlwKTtcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgZm9yIChjb25zdCBjaGlsZCBvZiBlbGVtZW50LmNoaWxkcmVuKSB7XHJcbiAgICAgICAgICAgICAgICBjb2xsZWN0KGNoaWxkKVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBpZiAoY2xpcCAmJiAhaXNDb25uZWN0ZWQpIHtcclxuICAgICAgICAgICAgICAgIGV2ZW50VGFyZ2V0cy5kZXRhY2gucHVzaChjbGlwKTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29sbGVjdChyb290KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGVtaXRlbiBsb3MgZXZlbnRvcyBjb3JyZXNwb25kaWVudGVzLlxyXG4gICAgZm9yIChjb25zdCBldmVudCBvZiBPYmplY3Qua2V5cyhldmVudFRhcmdldHMpKSB7XHJcbiAgICAgICAgZm9yIChjb25zdCBjbGlwIG9mIGV2ZW50VGFyZ2V0c1tldmVudF0pIHtcclxuICAgICAgICAgICAgLy8gVE9ETzogRXZhbHVhciBxdWUgcGFzYSBzaSBsYSBwcm9wYWdhY2nDs24gZGVsIGV2ZW50byBmYWxsYS5cclxuICAgICAgICAgICAgY2xpcC5maXJlKGV2ZW50KTtcclxuICAgICAgICB9ICAgIFxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGxsYW1hIGFsIHJlYWR5IGVuIGNhZGEgaW5jbHVzacOzbi5cclxuICAgIHRyeSB7XHJcbiAgICAgICAgYXdhaXQgdGhpcy5yZWFkeSh7IC4uLm9wdGlvbnMsIGZyZXNoLCByZWxvYWQ6IGZhbHNlIH0pXHJcbiAgICB9IGNhdGNoIChlcnIpIHtcclxuICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gcmVhZHkgY2xpcCBcIiR7dGhpcy5jbGlwTmFtZX1cIi5gLCB7IGNhdXNlOiBlcnIgfSlcclxuICAgIH1cclxuXHJcbiAgICAvLyBTZSBpbmljaWEgbGEgY2FyZ2EgZGUgZGF0b3MgYWRpY2lvbmFsZXMuXHJcbiAgICBpZiAoIXN0YXRlLmxvYWRTdGFydGVkKSB7XHJcbiAgICAgICAgc3RhdGUubG9hZFN0YXJ0ZWQgPSB0cnVlO1xyXG5cclxuICAgICAgICB2b2lkIChhc3luYyAoKSA9PiB7XHJcbiAgICAgICAgICAgIGxldCBkYXRhXHJcbiAgICAgICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgICAgICBkYXRhID0gYXdhaXQgdGhpcy5sb2FkKHsgLi4ub3B0aW9ucywgcmVsb2FkOiBmYWxzZSB9KVxyXG4gICAgICAgICAgICAgICAgc3RhdGUubG9hZFRpbWUgPSBEYXRlLm5vdygpICAgICAgICAgICAgXHJcbiAgICAgICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gbG9hZCBkYXRhIGZvciBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSlcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgICAgIGF3YWl0IHRoaXMudXBkYXRlKHsgLi4ub3B0aW9ucywgZGF0YSwgcmVsb2FkOiBmYWxzZSB9KVxyXG4gICAgICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgVW5hYmxlIHRvIHVwZGF0ZSBjbGlwIFwiJHt0aGlzLmNsaXBOYW1lfVwiLmAsIHsgY2F1c2UgfSlcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0pKCkuY2F0Y2goZXJyID0+IHtcclxuICAgICAgICAgICAgY29uc29sZS5lcnJvcihlcnIpO1xyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcbiAgICBcclxuICAgIC8vIFNlIGRldnVlbHZlIGxhIHByb3BpYSBpbnN0YW5jaWEuXHJcbiAgICByZXR1cm4gdGhpc1xyXG59XHJcblxyXG5cclxuLyogQ0xJUCBFVkVOVFxyXG4gKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuLyoqXHJcbiAqIEludGVybmFsIGV2ZW50IHN0YXRlcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtXZWFrTWFwPENsaXBFdmVudCwge1xyXG4gKiAgICAgdGFyZ2V0OiBDbGlwfG51bGwsXHJcbiAqICAgICBjdXJyZW50VGFyZ2V0OiBDbGlwfG51bGxcclxuICogfT59XHJcbiAqL1xyXG5jb25zdCBfZXZlbnRTdGF0ZXMgPSBuZXcgV2Vha01hcCgpXHJcblxyXG4vKipcclxuICogRXZlbnQgZGlzcGF0Y2hlZCBieSBhIGNsaXAuXHJcbiAqL1xyXG5jbGFzcyBDbGlwRXZlbnQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIGNsaXAgZXZlbnQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgRXZlbnQgdHlwZS5cclxuICAgICAqIEBwYXJhbSB7Kn0gW2RldGFpbF0gRXZlbnQgZGF0YS5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3IodHlwZSwgZGV0YWlsKSB7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlICE9PSAnc3RyaW5nJyB8fCB0eXBlLmxlbmd0aCA9PT0gMCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGV2ZW50IHR5cGU6IGEgbm9uLWVtcHR5IHN0cmluZyBpcyByZXF1aXJlZC4nKVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgX2V2ZW50U3RhdGVzLnNldCh0aGlzLCB7XHJcbiAgICAgICAgICAgIHRhcmdldDogbnVsbCxcclxuICAgICAgICAgICAgY3VycmVudFRhcmdldDogbnVsbFxyXG4gICAgICAgIH0pXHJcblxyXG4gICAgICAgIE9iamVjdC5kZWZpbmVQcm9wZXJ0aWVzKHRoaXMsIHtcclxuICAgICAgICAgICAgdHlwZToge1xyXG4gICAgICAgICAgICAgICAgdmFsdWU6IHR5cGUsXHJcbiAgICAgICAgICAgICAgICBlbnVtZXJhYmxlOiB0cnVlXHJcbiAgICAgICAgICAgIH0sXHJcbiAgICAgICAgICAgIGRldGFpbDoge1xyXG4gICAgICAgICAgICAgICAgdmFsdWU6IGRldGFpbCxcclxuICAgICAgICAgICAgICAgIGVudW1lcmFibGU6IHRydWVcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIHRoYXQgaW5pdGlhdGVkIHRoZSBjdXJyZW50IGRpc3BhdGNoLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IHRhcmdldCgpIHtcclxuICAgICAgICByZXR1cm4gX2V2ZW50U3RhdGVzLmdldCh0aGlzKS50YXJnZXRcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENsaXAgd2hvc2UgbGlzdGVuZXJzIGFyZSBjdXJyZW50bHkgYmVpbmcgY2FsbGVkLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtDbGlwfG51bGx9XHJcbiAgICAgKiBAcmVhZG9ubHlcclxuICAgICAqL1xyXG4gICAgZ2V0IGN1cnJlbnRUYXJnZXQoKSB7XHJcbiAgICAgICAgcmV0dXJuIF9ldmVudFN0YXRlcy5nZXQodGhpcykuY3VycmVudFRhcmdldFxyXG4gICAgfVxyXG5cclxufVxyXG5cclxuXHJcbi8qID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSAqL1xyXG4vKipcclxuICogQ2xpcCBFcnJvci5cclxuICovXHJcbmNsYXNzIENsaXBFcnJvciBleHRlbmRzIEVycm9yIHtcclxuXHJcbiAgICAvLyBDw7NkaWdvcyBkZSBlcnJvcjpcclxuICAgIHN0YXRpYyBhbHJlYWR5RGVmaW5lZCAgID0gJ2FscmVhZHlfZGVmaW5lZCdcclxuICAgIHN0YXRpYyByb290UmVxdWlyZWQgICAgID0gJ3Jvb3RfcmVxdWlyZWQnXHJcbiAgICBzdGF0aWMgbG9hZEZhaWxlZCAgICAgICA9ICdsb2FkX2ZhaWxlZCdcclxuICAgIHN0YXRpYyBub3REZWZpbmVkICAgICAgID0gJ25vdF9kZWZpbmVkJ1xyXG4gICAgc3RhdGljIG5vdEZvdW5kICAgICAgICAgPSAnbm90X2ZvdW5kJ1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ29uc3RydWN0b3IuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbWVzc2FnZSBEZXNjcmlwY2nDs24gZGVsIGVycm9yLlxyXG4gICAgICogQHBhcmFtIHt7IGNvZGU/OiBzdHJpbmcsIGNhdXNlPzogRXJyb3IgfCBFcnJvcltdIH19IFtvcHRpb25zXSBPcGNpb25lcyBhZGljaW9uYWxlcy5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3IobWVzc2FnZSwgeyBjb2RlID0gbnVsbCwgY2F1c2UgfSA9IHt9KSB7XHJcbiAgICAgICAgc3VwZXIoU3RyaW5nKG1lc3NhZ2UpLCBjYXVzZSAhPT0gdW5kZWZpbmVkID8geyBjYXVzZSB9IDogdW5kZWZpbmVkKVxyXG5cclxuICAgICAgICB0aGlzLm5hbWUgPSAnQ2xpcEVycm9yJ1xyXG4gICAgICAgIHRoaXMuY29kZSA9IGNvZGVcclxuXHJcbiAgICAgICAgaWYgKEVycm9yLmNhcHR1cmVTdGFja1RyYWNlKSB7XHJcbiAgICAgICAgICAgIEVycm9yLmNhcHR1cmVTdGFja1RyYWNlKHRoaXMsIENsaXBFcnJvcilcclxuICAgICAgICB9XHJcbiAgICB9XHJcbn1cclxuXHJcblxyXG4vKiBSRU5ERVIgQ09OVEVYVFxyXG4gKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuLyoqXHJcbiAqIEJ1aWxkcyBIVE1MIG91dHB1dCBhbmQgcmVzb2x2ZXMgbmVzdGVkIGNsaXAgYW5kIHRlbXBsYXRlIGluY2x1c2lvbnMuXHJcbiAqXHJcbiAqIEVhY2ggY29udGV4dCBiZWxvbmdzIHRvIGEgY2xpcCBhbmQgcmVwcmVzZW50cyBhIHNpbmdsZSByZW5kZXJpbmcgb3BlcmF0aW9uLiBJbmNsdXNpb24gbWFya2VycyBtdXN0IGFwcGVhciBleGFjdGx5IFxyXG4gKiBvbmNlIGluIHRoZSBnZW5lcmF0ZWQgSFRNTC5cclxuICovXHJcbmNsYXNzIFJlbmRlckNvbnRleHQge1xyXG5cclxuICAgIC8qKlxyXG4gICAgICogSFRNTCBvdXRwdXQgY2h1bmtzLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtzdHJpbmdbXX1cclxuICAgICAqL1xyXG4gICAgI291dCA9IFtdXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDbGlwIGFzc29jaWF0ZWQgd2l0aCB0aGlzIHJlbmRlcmluZyBvcGVyYXRpb24uXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0NsaXB9XHJcbiAgICAgKi9cclxuICAgICNjbGlwID0gbnVsbFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogUGVuZGluZyBpbmNsdXNpb25zLCBpbiByZWdpc3RyYXRpb24gb3JkZXIuXHJcbiAgICAgKlxyXG4gICAgICogQHR5cGUge0FycmF5PHtuYW1lOiBzdHJpbmcsIG9wdGlvbnM6IE9iamVjdH0+fVxyXG4gICAgICovXHJcbiAgICAjaW5jbHVkZXMgPSBbXVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogV2hldGhlciByZXNvbHV0aW9uIGhhcyBzdGFydGVkLlxyXG4gICAgICpcclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICovXHJcbiAgICAjcmVzb2x2ZVN0YXJ0ZWQgPSBmYWxzZVxyXG5cclxuICAgIC8qKlxyXG4gICAgICogQ3JlYXRlcyBhIHJlbmRlcmluZyBjb250ZXh0IGFzc29jaWF0ZWQgd2l0aCBhIGNsaXAuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtDbGlwfSBjbGlwIEFzc29jaWF0ZWQgY2xpcC5cclxuICAgICAqL1xyXG4gICAgY29uc3RydWN0b3IoY2xpcCkge1xyXG4gICAgICAgIHRoaXMuI2NsaXAgPSBjbGlwXHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBSZWdpc3RlcnMgYW4gaW5jbHVzaW9uIGFuZCByZXR1cm5zIGl0cyBIVE1MIGNvbW1lbnQgbWFya2VyLlxyXG4gICAgICpcclxuICAgICAqIE5hbWVzIGJlZ2lubmluZyB3aXRoIHRoZSBjbGlwIHByZWZpeCBpZGVudGlmeSBjbGlwcy4gT3RoZXIgbmFtZXMgaWRlbnRpZnkgdGVtcGxhdGVzLlxyXG4gICAgICpcclxuICAgICAqIFRoZSByZXR1cm5lZCBtYXJrZXIgbXVzdCBiZSBpbmNvcnBvcmF0ZWQgaW50byB0aGUgSFRNTCBvdXRwdXQuIEluY2x1c2lvbiBvcHRpb25zIGFyZSBzaGFsbG93LWNvcGllZCB3aGVuIHJlZ2lzdGVyZWQuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgQ2xpcCBvciB0ZW1wbGF0ZSBuYW1lLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zPXt9XSBJbmNsdXNpb24gb3B0aW9ucy5cclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IEhUTUwgY29tbWVudCBtYXJrZXIuXHJcbiAgICAgKi9cclxuICAgIGluY2x1ZGUobmFtZSwgb3B0aW9ucykge1xyXG4gICAgICAgIHRoaXMuI2Fzc2VydFJlc29sdmVOb3RTdGFydGVkKClcclxuXHJcbiAgICAgICAgY29uc3QgaW5kZXggPSB0aGlzLiNpbmNsdWRlcy5sZW5ndGhcclxuICAgICAgICB0aGlzLiNpbmNsdWRlcy5wdXNoKHsgbmFtZSwgb3B0aW9ucyB9KVxyXG5cclxuICAgICAgICByZXR1cm4gYDwhLS1bY2xpcC1zbG90OiR7aW5kZXh9XS0tPmBcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIEFwcGVuZHMgYSB2YWx1ZSB0byB0aGUgSFRNTCBvdXRwdXQuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIHZhbHVlIGlzIGNvbnZlcnRlZCB0byBhIHN0cmluZyBiZWZvcmUgb3B0aW9uYWxseSBiZWluZyBlc2NhcGVkLlxyXG4gICAgICpcclxuICAgICAqIEBwYXJhbSB7Kn0gdmFsdWUgVmFsdWUgdG8gYXBwZW5kLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbZXNjPWZhbHNlXSBXaGV0aGVyIHRvIGVzY2FwZSBIVE1MIHNwZWNpYWwgY2hhcmFjdGVycy5cclxuICAgICAqIEByZXR1cm5zIHt2b2lkfVxyXG4gICAgICovXHJcbiAgICBwcmludCh2YWx1ZSwgZXNjID0gZmFsc2UpIHtcclxuICAgICAgICB0aGlzLiNhc3NlcnRSZXNvbHZlTm90U3RhcnRlZCgpXHJcblxyXG4gICAgICAgIHZhbHVlID0gU3RyaW5nKHZhbHVlKVxyXG4gICAgICAgIHRoaXMuI291dC5wdXNoKGVzYyA/IHRoaXMuZXNjYXBlKHZhbHVlKSA6IHZhbHVlKVxyXG4gICAgfVxyXG4gICAgXHJcbiAgICAvKipcclxuICAgICAqIFBhcnNlcyB0aGUgYWNjdW11bGF0ZWQgSFRNTCBhbmQgcmVzb2x2ZXMgYWxsIHJlZ2lzdGVyZWQgaW5jbHVzaW9ucy5cclxuICAgICAqXHJcbiAgICAgKiBJbmNsdXNpb24gbWFya2VycyBhcmUgbG9jYXRlZCBiZWZvcmUgcmVzb2x2aW5nIGFueSBpbmNsdXNpb24uXHJcbiAgICAgKiBJbmNsdXNpb25zIGFyZSB0aGVuIHJlc29sdmVkIHNlcXVlbnRpYWxseSBpbiByZWdpc3RyYXRpb24gb3JkZXIuXHJcbiAgICAgKlxyXG4gICAgICogVGhlIHJlc3VsdGluZyBub2RlcyBiZWxvbmcgdG8gYSBkZXRhY2hlZCBEb2N1bWVudEZyYWdtZW50LlxyXG4gICAgICpcclxuICAgICAqIEByZXR1cm5zIHtQcm9taXNlPERvY3VtZW50RnJhZ21lbnQ+fSBSZW5kZXJlZCBIVE1MIGZyYWdtZW50LlxyXG4gICAgICogQHRocm93cyB7RXJyb3J9IElmIGFuIGluY2x1c2lvbiBtYXJrZXIgaXMgaW52YWxpZCwgZHVwbGljYXRlZCBvciBtaXNzaW5nLlxyXG4gICAgICovXHJcbiAgICBhc3luYyByZXNvbHZlKCkge1xyXG4gICAgICAgIGlmICh0aGlzLiNyZXNvbHZlU3RhcnRlZCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKCdSZW5kZXIgY29udGV4dCByZXNvbHV0aW9uIGhhcyBhbHJlYWR5IHN0YXJ0ZWQuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHRoaXMuI3Jlc29sdmVTdGFydGVkID0gdHJ1ZVxyXG5cclxuICAgICAgICBjb25zdCB0ZW1wbGF0ZSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3RlbXBsYXRlJylcclxuICAgICAgICB0ZW1wbGF0ZS5pbm5lckhUTUwgPSB0aGlzLiNvdXQuam9pbignJylcclxuXHJcbiAgICAgICAgY29uc3Qgc2xvdHMgPSBuZXcgTWFwKClcclxuXHJcbiAgICAgICAgY29uc3Qgd2Fsa2VyID0gZG9jdW1lbnQuY3JlYXRlVHJlZVdhbGtlcih0ZW1wbGF0ZS5jb250ZW50LCBOb2RlRmlsdGVyLlNIT1dfQ09NTUVOVClcclxuXHJcbiAgICAgICAgd2hpbGUgKHdhbGtlci5uZXh0Tm9kZSgpKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IG5vZGUgPSB3YWxrZXIuY3VycmVudE5vZGVcclxuICAgICAgICAgICAgY29uc3QgbWF0Y2ggPSAvXlxcW2NsaXAtc2xvdDooMHxbMS05XVxcZCopXFxdJC8uZXhlYyhub2RlLmRhdGEpXHJcblxyXG4gICAgICAgICAgICBpZiAoIW1hdGNoKSB7XHJcbiAgICAgICAgICAgICAgICBjb250aW51ZVxyXG4gICAgICAgICAgICB9XHJcblxyXG4gICAgICAgICAgICBjb25zdCBpbmRleCA9IE51bWJlcihtYXRjaFsxXSlcclxuXHJcbiAgICAgICAgICAgIGlmIChpbmRleCA+PSB0aGlzLiNpbmNsdWRlcy5sZW5ndGggfHwgc2xvdHMuaGFzKGluZGV4KSkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBpbmNsdWRlIHNsb3Q6ICR7bm9kZS5kYXRhfWApXHJcbiAgICAgICAgICAgIH1cclxuXHJcbiAgICAgICAgICAgIHNsb3RzLnNldChpbmRleCwgbm9kZSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChzbG90cy5zaXplICE9PSB0aGlzLiNpbmNsdWRlcy5sZW5ndGgpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW5jbHVkZXMgbWlzbWF0Y2g6ICR7c2xvdHMuc2l6ZX0gdnMgJHt0aGlzLiNpbmNsdWRlcy5sZW5ndGh9YClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy4jaW5jbHVkZXMubGVuZ3RoOyBpKyspIHtcclxuICAgICAgICAgICAgY29uc3QgeyBuYW1lLCBvcHRpb25zIH0gPSB0aGlzLiNpbmNsdWRlc1tpXVxyXG5cclxuICAgICAgICAgICAgaWYgKG5hbWUuc3RhcnRzV2l0aChfY2xpcFByZWZpeCkpIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IGNsaXAgPSBhd2FpdCBjbGlwcy5jcmVhdGUobmFtZS5zdWJzdHJpbmcoX2NsaXBQcmVmaXgubGVuZ3RoKSwgb3B0aW9ucylcclxuXHJcbiAgICAgICAgICAgICAgICBhd2FpdCBjbGlwLmluY2x1ZGUoc2xvdHMuZ2V0KGkpLCB7IC4uLm9wdGlvbnMsIHBvc2l0aW9uOiBDbGlwLlBvc2l0aW9uLnJlcGxhY2UgfSlcclxuICAgICAgICAgICAgfSBlbHNlIHtcclxuICAgICAgICAgICAgICAgIGNvbnN0IGZyYWdtZW50ID0gYXdhaXQgY2xpcHMucmVuZGVyKHRoaXMuI2NsaXAsIG5hbWUsIG9wdGlvbnMpXHJcblxyXG4gICAgICAgICAgICAgICAgc2xvdHMuZ2V0KGkpLnJlcGxhY2VXaXRoKGZyYWdtZW50KVxyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZXR1cm4gdGVtcGxhdGUuY29udGVudFxyXG4gICAgfVxyXG5cclxuICAgICNhc3NlcnRSZXNvbHZlTm90U3RhcnRlZCgpIHtcclxuICAgICAgICBpZiAodGhpcy4jcmVzb2x2ZVN0YXJ0ZWQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcignQ2Fubm90IG1vZGlmeSBhIHJlbmRlciBjb250ZXh0IGFmdGVyIHJlc29sdXRpb24gaGFzIHN0YXJ0ZWQuJylcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBDb25jYXRlbmF0ZXMgdGhlIHJlc3VsdHMgb2YgYSBzeW5jaHJvbm91cyBjYWxsYmFjayBvdmVyIGFuIGl0ZXJhYmxlLlxyXG4gICAgICpcclxuICAgICAqIFRoZSBjYWxsYmFjayByZWNlaXZlcyBlYWNoIGl0ZW0gYW5kIGl0cyB6ZXJvLWJhc2VkIGl0ZXJhdGlvbiBpbmRleCxcclxuICAgICAqIHdpdGggdGhlIGFzc29jaWF0ZWQgY2xpcCBhcyBpdHMgdGhpcyB2YWx1ZS5cclxuICAgICAqIE51bGwgYW5kIHVuZGVmaW5lZCByZXN1bHRzIGFyZSBvbWl0dGVkLiBSZXN1bHRzIGFyZSBub3QgSFRNTC1lc2NhcGVkLlxyXG4gICAgICogTnVsbCBvciB1bmRlZmluZWQgaXRlbXMgYXJlIHRyZWF0ZWQgYXMgYW4gZW1wdHkgaXRlcmFibGUuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHtJdGVyYWJsZTwqPnxudWxsfHVuZGVmaW5lZH0gaXRlbXMgSXRlbXMgdG8gaXRlcmF0ZSBvdmVyLlxyXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbigqLCBudW1iZXIpOiAqfSBjYWxsYmFjayBTeW5jaHJvbm91cyByZW5kZXJpbmcgY2FsbGJhY2suXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBDb25jYXRlbmF0ZWQgY2FsbGJhY2sgcmVzdWx0cy5cclxuICAgICAqL1xyXG4gICAgZWFjaChpdGVtcywgY2FsbGJhY2spIHtcclxuICAgICAgICBjb25zdCBvdXQgPSBbXVxyXG4gICAgICAgIFxyXG4gICAgICAgIGxldCBpbmRleCA9IDBcclxuICAgICAgICBmb3IgKGNvbnN0IGl0ZW0gb2YgaXRlbXMgPz8gW10pIHtcclxuICAgICAgICAgICAgY29uc3QgdmFsdWUgPSBjYWxsYmFjay5jYWxsKHRoaXMuI2NsaXAsIGl0ZW0sIGluZGV4KyspXHJcblxyXG4gICAgICAgICAgICBpZiAodmFsdWUgIT0gbnVsbCkge1xyXG4gICAgICAgICAgICAgICAgb3V0LnB1c2godmFsdWUpXHJcbiAgICAgICAgICAgIH1cclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHJldHVybiBvdXQuam9pbignJylcclxuICAgIH1cclxuXHJcbiAgICAvKipcclxuICAgICAqIENvbnZlcnRzIGEgdmFsdWUgdG8gYSBzdHJpbmcgYW5kIGVzY2FwZXMgSFRNTCBzcGVjaWFsIGNoYXJhY3RlcnMuXHJcbiAgICAgKlxyXG4gICAgICogQHBhcmFtIHsqfSB2YWx1ZSBWYWx1ZSB0byBlc2NhcGUuXHJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBFc2NhcGVkIHN0cmluZy5cclxuICAgICAqL1xyXG4gICAgZXNjYXBlKHZhbHVlKSB7XHJcbiAgICAgICAgcmV0dXJuIGVzY2FwZS5odG1sKHZhbHVlKVxyXG4gICAgfVxyXG5cclxufVxyXG5cclxuXHJcbi8qIENMSVBTIE9CSkVDVFxyXG4gKiA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gKi9cclxuXHJcbi8qKlxyXG4gKiBGb3JtYXRvIGRlbCBub21icmUgZGUgbG9zIGNsaXBzIChwYXRoLWxpa2UpLCB1bm8gbyB2YXJpb3Mgc2VnbWVudG9zIHNlcGFyYWRvcyBcclxuICogcG9yIFwiL1wiLCBjYWRhIHNlZ21lbnRvOiBbQS1aYS16MC05Xy1dK1xyXG4gKiBcclxuICogQHByaXZhdGVcclxuICogQHR5cGUge1JlZ0V4cH1cclxuICogQGNvbnN0YW50XHJcbiAqLyBcclxuY29uc3QgX2NsaXBOYW1lUmVnZXhwID0gL15bQS1aYS16MC05Xy1dKyg/OlxcL1tBLVphLXowLTlfLV0rKSokLztcclxuXHJcbi8qKlxyXG4gKiBMb25naXR1ZCBtw6F4aW1hIHBlcm1pdGlkYSBwYXJhIGxvcyBub21icmVzIGRlIGNsaXAuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7bnVtYmVyfVxyXG4gKiBAY29uc3RhbnRcclxuICovXHJcbmNvbnN0IF9jbGlwTmFtZU1heExlbmd0aCA9IDI1NjtcclxuXHJcbi8qKlxyXG4gKiBBanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuLlxyXG4gKiBAdHlwZSB7T2JqZWN0fVxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAY29uc3RhbnRcclxuICovXHJcbmNvbnN0IF9zZXR0aW5ncyA9IHtcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluZGljYSBzaSBhY3RpdmFyIGVsIG1vZG8gZGUgZGVwdXJhY2nDs24uXHJcbiAgICAgKiBAdHlwZSB7Ym9vbGVhbn1cclxuICAgICAqIEBkZWZhdWx0IGZhbHNlXHJcbiAgICAgKi9cclxuICAgIGRlYnVnOiBmYWxzZSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIFJ1dGEgYmFzZSBkb25kZSBzZSB1YmljYSBsYSBkZWZpbmljacOzbiBkZSBsb3MgY2xpcHMuXHJcbiAgICAgKiBAdHlwZSB7c3RyaW5nfVxyXG4gICAgICogQGRlZmF1bHQgJy9jbGlwcydcclxuICAgICAqL1xyXG4gICAgYmFzZVBhdGg6ICcvY2xpcHMnLFxyXG5cclxuICAgIC8qKlxyXG4gICAgICogSW5kaWNhIHNpIGxvcyBlc3RpbG9zIGVzdMOhbiBwcmUtZW1wYXF1ZXRhZG9zLlxyXG4gICAgICogQHR5cGUge2Jvb2xlYW59XHJcbiAgICAgKiBAZGVmYXVsdCBmYWxzZVxyXG4gICAgICovXHJcbiAgICBzdHlsZXNCdW5kbGVkOiBmYWxzZSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluZGljYSBzaSBsYXMgcGxhbnRpbGxhcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRhcy5cclxuICAgICAqIEB0eXBlIHtib29sZWFufVxyXG4gICAgICogQGRlZmF1bHQgZmFsc2VcclxuICAgICAqL1xyXG4gICAgdGVtcGxhdGVzQnVuZGxlZDogZmFsc2VcclxufVxyXG5cclxuLyoqXHJcbiAqIFRpcG9zIGRlIGNsaXBzIHJlZ2lzdHJhZG9zIHBvciBub21icmUuXHJcbiAqIFxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAdHlwZSB7TWFwPHN0cmluZywgdHlwZW9mIENsaXA+fVxyXG4gKi9cclxuY29uc3QgX2NsaXBUeXBlcyA9IG5ldyBNYXAoKVxyXG5cclxuLyoqXHJcbiAqIEltcG9ydGFjaW9uZXMgZGUgY2xpcHMgcGVuZGllbnRlcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtNYXA8c3RyaW5nLCB0eXBlb2YgUHJvbWlzZT59XHJcbiAqL1xyXG5jb25zdCBfcGVuZGluZ0ltcG9ydHMgPSBuZXcgTWFwKClcclxuXHJcbi8qKlxyXG4gKiBEZWZpbmljaW9uZXMgZGUgY2xpcHMgcGVuZGllbnRlcy5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEB0eXBlIHtNYXA8c3RyaW5nLCB0eXBlb2YgUHJvbWlzZT59XHJcbiAqL1xyXG5jb25zdCBfcGVuZGluZ0RlZmluaXRpb25zID0gbmV3IE1hcCgpXHJcblxyXG5cclxuLyoqXHJcbiAqIFRPRE86IEZhbHRhIGRvY3VtZW50YWNpw7NuLlxyXG4gKiBcclxuICogQG5hbWVzcGFjZVxyXG4gKi9cclxuY29uc3QgY2xpcHMgPSB7XHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBBY3R1YWxpemEgbG9zIGFqdXN0ZXMgZGUgY29uZmlndXJhY2nDs24gZXNwZWNpZmljYWRvcy5cclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBzZXR0aW5ncyBBanVzdGVzIGRlIGNvbmZpZ3VyYWNpw7NuLlxyXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbc2V0dGluZ3MuZGVidWddIEluZGljYSBzaSBhY3RpdmFyIGVsIG1vZG8gZGVidWcuXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gIFtzZXR0aW5ncy5iYXNlUGF0aF0gUnV0YSBiYXNlIGRvbmRlIHNlIGxvY2FsaXphIGxhIGRlZmluaWNpw7NuIGRlIGxvcyBjbGlwcy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLnN0eWxlc0J1bmRsZWRdIEluZGljYSBzaSBsb3MgZXN0aWxvcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRvcy5cclxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW3NldHRpbmdzLnRlbXBsYXRlc0J1bmRsZWRdIEluZGljYSBzaSBsYXMgcGxhbnRpbGxhcyBlc3TDoW4gcHJlLWVtcGFxdWV0YWRhcy5cclxuICAgICAqL1xyXG4gICAgc2V0dXAoc2V0dGluZ3MpIHtcclxuICAgICAgICBPYmplY3QuYXNzaWduKF9zZXR0aW5ncywgc2V0dGluZ3MpO1xyXG4gICAgfSxcclxuICAgIFxyXG4gICAgLyoqXHJcbiAgICAgKiBEZWZpbmVzIGEgbmV3IGNsaXAgdHlwZS5cclxuICAgICAqXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBVbmlxdWUgY2xpcCBuYW1lLlxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHByb3RvIENsaXAgcHJvdG90eXBlLlxyXG4gICAgICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBSZXNvbHZlcyB0byB0aGUgbmV3IGNsaXAgY29uc3RydWN0b3IuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGRlZmluZShuYW1lLCBwcm90bykge1xyXG4gICAgICAgIGlmIChhcmd1bWVudHMubGVuZ3RoID09PSAxICYmIHR5cGVvZiBuYW1lID09PSAnb2JqZWN0JyAmJiBuYW1lICE9PSBudWxsKSB7XHJcbiAgICAgICAgICAgIGNvbnN0IGVudHJpZXMgPSBuYW1lIGluc3RhbmNlb2YgTWFwID8gWy4uLm5hbWVdIDogT2JqZWN0LmVudHJpZXMobmFtZSlcclxuICAgICAgICAgICAgcmV0dXJuIFByb21pc2UuYWxsKGVudHJpZXMubWFwKChbbmFtZSwgcHJvdG9dKSA9PiBjbGlwcy5kZWZpbmUobmFtZSwgcHJvdG8pKSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHZhbGlkYSB5IG5vcm1hbGl6YSBlbCBub21icmUuXHJcbiAgICAgICAgaWYgKHR5cGVvZiBuYW1lICE9PSAnc3RyaW5nJykge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIGNsaXAgbmFtZTogc3RyaW5nIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBuYW1lID0gbmFtZS50cmltKClcclxuXHJcbiAgICAgICAgaWYgKCFuYW1lKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBlbXB0eSBzdHJpbmcuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChuYW1lLmxlbmd0aCA+IF9jbGlwTmFtZU1heExlbmd0aCkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgUmFuZ2VFcnJvcihgSW52YWxpZCBjbGlwIG5hbWU6IHRvbyBsb25nICgke25hbWUubGVuZ3RofSA+ICR7X2NsaXBOYW1lTWF4TGVuZ3RofSkuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghX2NsaXBOYW1lUmVnZXhwLnRlc3QobmFtZSkpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBjbGlwIG5hbWU6IGV4cGVjdGVkIHBhdGgtbGlrZSBzdHJpbmcgd2l0aG91dCBsZWFkaW5nIG9yIHRyYWlsaW5nIHNsYXNoLicpXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBsZXQgcGVuZGluZ1xyXG4gICAgICAgIFxyXG4gICAgICAgIHdoaWxlICgocGVuZGluZyA9IF9wZW5kaW5nRGVmaW5pdGlvbnMuZ2V0KG5hbWUpKSkge1xyXG4gICAgICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICAgICAgYXdhaXQgcGVuZGluZ1xyXG4gICAgICAgICAgICB9IGNhdGNoIHt9XHJcbiAgICAgICAgfVxyXG4gICAgICAgIFxyXG4gICAgICAgIHBlbmRpbmcgPSBQcm9taXNlLnJlc29sdmUoKVxyXG4gICAgICAgICAgICAudGhlbigoKSA9PiBfZGVmaW5lQ2xpcChuYW1lLCBwcm90bykpXHJcbiAgICAgICAgICAgIC5maW5hbGx5KCgpID0+IF9wZW5kaW5nRGVmaW5pdGlvbnMuZGVsZXRlKG5hbWUpKVxyXG5cclxuICAgICAgICBfcGVuZGluZ0RlZmluaXRpb25zLnNldChuYW1lLCBwZW5kaW5nKVxyXG5cclxuICAgICAgICByZXR1cm4gcGVuZGluZ1xyXG4gICAgfSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIENyZWEgdW5hIG51ZXZhIGluc3RhbmNpYSBkZWwgdGlwbyBkZSBjbGlwIGVzcGVjaWZpY2FkbyBwb3Igbm9tYnJlLlxyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgTm9tYnJlIGRlbCB0aXBvIGRlIGNsaXAgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtDbGlwT3B0aW9uc30gW29wdGlvbnNdIE9wY2lvbmVzIGRlIGNyZWFjacOzbiBkZWwgY2xpcC5cclxuICAgICAqIEByZXR1cm4ge0NsaXB9IEluc3RhbmNpYSBkZWwgY2xpcCBjcmVhZGEuXHJcbiAgICAgKi9cclxuICAgIGFzeW5jIGNyZWF0ZShuYW1lLCBvcHRpb25zID0ge30pIHtcclxuICAgICAgICBpZiAodHlwZW9mIG5hbWUgIT09IFwic3RyaW5nXCIgfHwgIShuYW1lID0gbmFtZS50cmltKCkpKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgY2xpcCBuYW1lOiBub24tZW1wdHkgc3RyaW5nIHJlcXVpcmVkLicpXHJcbiAgICAgICAgfVxyXG4gICAgICAgIGxldCBjbGlwID0gYXdhaXQgX2xvb2t1cENsaXAobmFtZSlcclxuICAgICAgICBpZiAoIWNsaXApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQ2xpcCBcIiR7bmFtZX1cIiBpcyBub3QgZGVmaW5lZC5gLCB7IGNvZGU6IENsaXBFcnJvci5ub3REZWZpbmVkIH0pXHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVybiBuZXcgY2xpcChvcHRpb25zKVxyXG4gICAgfSxcclxuXHJcbiAgICAvKipcclxuICAgICAqIEluY2x1eWUgdW4gY2xpcCBvIHVuYSBwbGFudGlsbGEgZW4gZWwgZWxlbWVudG8gbyBzZWxlY3RvciBlc3BlY2lmaWNhZG8uXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBOb21icmUgZGVsIGNsaXAgbyBwbGFudGlsbGEgZXNwZWNpZmljYWRvLlxyXG4gICAgICogQHBhcmFtIHtFbGVtZW50fSB0YXJnZXQgRWxlbWVudG8gZXNwZWNpZmljYWRvLiBcclxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbb3B0aW9uc10gT3BjaW9uZXMgYWRpY2lvbmFsZXMuXHJcbiAgICAgKiBAcmV0dXJucyB7UHJvbWlzZTxDbGlwPn0gSW5zdGFuY2lhIGRlbCBjbGlwLlxyXG4gICAgICogQHNlZSBDbGlwI2NyZWF0ZVxyXG4gICAgICogQHNlZSBDbGlwI2luY2x1ZGVcclxuICAgICAqL1xyXG4gICAgYXN5bmMgaW5jbHVkZShuYW1lLCB0YXJnZXQsIG9wdGlvbnMpIHtcclxuICAgICAgICByZXR1cm4gKGF3YWl0IHRoaXMuY3JlYXRlKG5hbWUsIG9wdGlvbnMpKS5pbmNsdWRlKHRhcmdldCwgb3B0aW9ucyk7IFxyXG4gICAgfVxyXG5cclxufVxyXG5cclxuLyoqXHJcbiAqIExvb2tzIHVwIGEgY2xpcCBieSBuYW1lLCBpbXBvcnRpbmcgaXRzIGRlZmluaXRpb24gaWYgaXQgaXMgbm90IHJlZ2lzdGVyZWQuXHJcbiAqXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIFRoZSBjbGlwIG5hbWUuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHR5cGVvZiBDbGlwPn0gQSBwcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIGNsaXAgY29uc3RydWN0b3IuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfbG9va3VwQ2xpcChuYW1lKSB7XHJcbiAgICBjb25zdCB0eXBlID0gX2NsaXBUeXBlcy5nZXQobmFtZSlcclxuICAgIGlmICh0eXBlKSB7XHJcbiAgICAgICAgcmV0dXJuIHR5cGVcclxuICAgIH1cclxuXHJcbiAgICBsZXQgcGVuZGluZyBcclxuICAgIFxyXG4gICAgcGVuZGluZyA9IF9wZW5kaW5nRGVmaW5pdGlvbnMuZ2V0KG5hbWUpXHJcbiAgICBpZiAocGVuZGluZykge1xyXG4gICAgICAgIHJldHVybiBwZW5kaW5nXHJcbiAgICB9XHJcblxyXG4gICAgcGVuZGluZyA9IF9wZW5kaW5nSW1wb3J0cy5nZXQobmFtZSlcclxuICAgIGlmIChwZW5kaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHBlbmRpbmdcclxuICAgIH1cclxuXHJcbiAgICBwZW5kaW5nID0gUHJvbWlzZS5yZXNvbHZlKClcclxuICAgICAgICAudGhlbigoKSA9PiBfaW1wb3J0Q2xpcChuYW1lKSlcclxuICAgICAgICAuZmluYWxseSgoKSA9PiBfcGVuZGluZ0ltcG9ydHMuZGVsZXRlKG5hbWUpKVxyXG5cclxuICAgIF9wZW5kaW5nSW1wb3J0cy5zZXQobmFtZSwgcGVuZGluZylcclxuXHJcbiAgICByZXR1cm4gcGVuZGluZ1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBfbG9hZEJ1bmRsZShwYXRoKSB7XHJcbiAgICB0cnkge1xyXG4gICAgICAgIGF3YWl0IGNsaXBzLmRlZmluZShhd2FpdCBpbXBvcnQocGF0aCkpXHJcbiAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBsb2FkIGJ1bmRsZSBcIiR7cGF0aH1cIi5gLCB7XHJcbiAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICBjYXVzZVxyXG4gICAgICAgIH0pXHJcbiAgICB9XHJcbn1cclxuXHJcbi8qKlxyXG4gKiBDYXJnYSBlbCBtYW5lamFkb3IgZGUgdW4gY2xpcCBlc3BlY2lmaWNhZG8gcG9yIG5vbWJyZS5cclxuICogXHJcbiAqIEBwcml2YXRlXHJcbiAqIEBwYXJhbSB7c3RyaW5nfSBuYW1lIE5vbWJyZSBkZWwgY2xpcC5cclxuICogQHJldHVybnMge1Byb21pc2U8dHlwZW9mIENsaXA+fSBUaXBvIGRlbCBjbGlwIGNhcmdhZG8uXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW1wb3J0Q2xpcChuYW1lKSB7XHJcbiAgICBpZiAoX3NldHRpbmdzLmJ1bmRsZXMpIHtcclxuICAgICAgICBmb3IgKGNvbnN0IGJ1bmRsZSBvZiBfc2V0dGluZ3MuYnVuZGxlcykge1xyXG4gICAgICAgICAgICBpZiAoYnVuZGxlLnBhdHRlcm4udGVzdChuYW1lKSkge1xyXG4gICAgICAgICAgICAgICAgYXdhaXQgX2xvYWRCdW5kbGUoYnVuZGxlLnBhdGgpXHJcbiAgICAgICAgICAgICAgICBjb25zdCB0eXBlID0gX2NsaXBUeXBlcy5nZXQobmFtZSlcclxuICAgICAgICAgICAgICAgIGlmICh0eXBlKSB7XHJcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHR5cGVcclxuICAgICAgICAgICAgICAgIH1cclxuICAgICAgICAgICAgICAgIC8vIFRPRE86IEV2YWx1YXIgc2kgbGFuemFyIHVuIGVycm9yIHNpIGVsIGNsaXAgbm8gc2UgZGVmaW5pw7MgZW4gZWwgYnVuZGxlLiBcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBlcnJvcnMgPSBbXVxyXG5cclxuICAgIGZvciAoY29uc3QgcGF0aCBvZiBbXHJcbiAgICAgICAgICAgIGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS5qc2AsXHJcbiAgICAgICAgICAgIGAke19zZXR0aW5ncy5iYXNlUGF0aH0vJHtuYW1lfS9pbmRleC5qc2BdKSB7XHJcbiAgICAgICAgICAgICAgICBcclxuICAgICAgICBsZXQgcHJvdG9cclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgKHsgZGVmYXVsdDogcHJvdG8gfSA9IGF3YWl0IGltcG9ydChwYXRoKSlcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICBlcnJvcnMucHVzaChuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gaW1wb3J0IGNsaXAgXCIke25hbWV9XCIgZnJvbSBcIiR7cGF0aH1cIi5gLCB7XHJcbiAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZCxcclxuICAgICAgICAgICAgICAgIGNhdXNlXHJcbiAgICAgICAgICAgIH0pKVxyXG4gICAgICAgICAgICBjb250aW51ZVxyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgLy8gU2kgbGEgZGVmaW5pY2nDs24gY2FyZ2FkYSBubyBlcyB2w6FsaWRhLCBubyBzZSBpbnRlbnRhIGxhIHNpZ3VpZW50ZSBydXRhLlxyXG4gICAgICAgIGlmIChwcm90byA9PT0gbnVsbCB8fCB0eXBlb2YgcHJvdG8gIT09ICdvYmplY3QnKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEludmFsaWQgY2xpcCBcIiR7bmFtZX1cIiBpbiBcIiR7cGF0aH1cIjogZGVmYXVsdCBleHBvcnQgbXVzdCBiZSBhbiBvYmplY3QuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWRcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIC8vIFNlIHJlZ2lzdHJhIHkgZGV2dWVsdmUgZWwgdGlwbyBjYXJnYWRvLlxyXG4gICAgICAgIHJldHVybiBjbGlwcy5kZWZpbmUobmFtZSwgcHJvdG8pXHJcbiAgICB9XHJcblxyXG4gICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQWxsIGltcG9ydCBhdHRlbXB0cyBmb3IgY2xpcCBcIiR7bmFtZX1cIiBmYWlsZWQuYCwge1xyXG4gICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgIGNhdXNlOiBlcnJvcnNcclxuICAgIH0pXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBEZWZpbmVzIGEgbmV3IGNsaXAgdHlwZS5cclxuICpcclxuICogQHBhcmFtIHtzdHJpbmd9IG5hbWUgVW5pcXVlIGNsaXAgbmFtZS5cclxuICogQHBhcmFtIHtPYmplY3R9IHByb3RvIENsaXAgcHJvdG90eXBlLlxyXG4gKiBAcmV0dXJucyB7UHJvbWlzZTx0eXBlb2YgQ2xpcD59IFJlc29sdmVzIHRvIHRoZSBuZXcgY2xpcCBjb25zdHJ1Y3Rvci5cclxuICovXHJcbmFzeW5jIGZ1bmN0aW9uIF9kZWZpbmVDbGlwKG5hbWUsIHByb3RvKSB7XHJcblxyXG4gICAgLy8gU2UgY29tcHJ1ZWJhIHF1ZSBlbCB0aXBvIG5vIGVzdMOpIHlhIGRlZmluaWRvLlxyXG4gICAgaWYgKF9jbGlwVHlwZXMuaGFzKG5hbWUpKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgQ2xpcCBcIiR7bmFtZX1cIiBpcyBhbHJlYWR5IGRlZmluZWQuYCwge1xyXG4gICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IuYWxyZWFkeURlZmluZWRcclxuICAgICAgICB9KVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIHZhbGlkYSBlbCBvYmpldG8gcHJvdG90aXBvLlxyXG4gICAgaWYgKHByb3RvID09PSBudWxsIHx8IHR5cGVvZiBwcm90byAhPT0gJ29iamVjdCcpIHtcclxuICAgICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdJbnZhbGlkIHByb3RvdHlwZTogb2JqZWN0IHJlcXVpcmVkLicpXHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgcmVzdWVsdmUgZWwgdGlwbyBiYXNlIGRlbCBjbGlwLlxyXG4gICAgbGV0IEJhc2VDbGlwID0gQ2xpcFxyXG5cclxuICAgIGlmIChwcm90by5leHRlbmRzICE9IG51bGwpIHtcclxuICAgICAgICBsZXQgZXh0ID0gcHJvdG8uZXh0ZW5kc1xyXG5cclxuICAgICAgICBpZiAodHlwZW9mIGV4dCAhPT0gJ3N0cmluZycpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBleHRlbmRzOiBzdHJpbmcgcmVxdWlyZWQuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGV4dCA9IGV4dC50cmltKClcclxuXHJcbiAgICAgICAgaWYgKCFleHQpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBleHRlbmRzOiBlbXB0eSBzdHJpbmcuYClcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmIChleHQgPT09IG5hbWUpIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcignSW52YWxpZCBleHRlbmRzOiBhIGNsaXAgY2Fubm90IGV4dGVuZCBpdHNlbGYuJylcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIEJhc2VDbGlwID0gYXdhaXQgX2xvb2t1cENsaXAoZXh0KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYEZhaWxlZCB0byBsb2FkIGJhc2UgY2xpcCBcIiR7ZXh0fVwiIGZvciBjbGlwIFwiJHtuYW1lfVwiLmAsIHtcclxuICAgICAgICAgICAgICAgIGNvZGU6IENsaXBFcnJvci5sb2FkRmFpbGVkLFxyXG4gICAgICAgICAgICAgICAgY2F1c2VcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGlmICghQmFzZUNsaXApIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgSW52YWxpZCBleHRlbmRzOiBjbGlwIFwiJHtleHR9XCIgbm90IGRlZmluZWQuYCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLm5vdERlZmluZWRcclxuICAgICAgICAgICAgfSlcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgLy8gU2UgYWRtaXRlIHVuIG9iamV0byBwbGFubyBvIHVubyBwcmV2aWFtZW50ZSB2aW5jdWxhZG8gYSBlc3RhIGNsYXNlIGJhc2UuXHJcbiAgICBjb25zdCBwYXJlbnQgPSBPYmplY3QuZ2V0UHJvdG90eXBlT2YocHJvdG8pXHJcblxyXG4gICAgaWYgKHBhcmVudCAhPT0gT2JqZWN0LnByb3RvdHlwZSAmJiBwYXJlbnQgIT09IEJhc2VDbGlwLnByb3RvdHlwZSkge1xyXG4gICAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoJ0ludmFsaWQgcHJvdG90eXBlOiBwbGFpbiBvYmplY3Qgb3Igb2JqZWN0IGxpbmtlZCB0byB0aGUgYmFzZSBjbGlwIHByb3RvdHlwZSByZXF1aXJlZC4nKVxyXG4gICAgfVxyXG5cclxuICAgIC8vIFNlIGNyZWEgbGEgY2xhc2UgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICBjb25zdCBDID0gY2xhc3MgZXh0ZW5kcyBCYXNlQ2xpcCB7fVxyXG5cclxuICAgIC8vIFNlIGVzdGFibGVjZSBlbCBwcm90b3RpcG8gYmFzZSBwYXJhIHBlcm1pdGlyIGVsIHVzbyBkZSBzdXBlci5cclxuICAgIE9iamVjdC5zZXRQcm90b3R5cGVPZihwcm90bywgQmFzZUNsaXAucHJvdG90eXBlKVxyXG5cclxuICAgIC8vIFNlIG9idGllbmVuIGxvcyBkZXNjcmlwdG9yZXMsIGV4Y2x1eWVuZG8gXCJjb25zdHJ1Y3RvclwiLCBcImV4dGVuZHNcIiB5IFwic3R5bGVzXCIuXHJcbiAgICBjb25zdCBkZXNjID0gT2JqZWN0LmdldE93blByb3BlcnR5RGVzY3JpcHRvcnMocHJvdG8pXHJcbiAgICBkZWxldGUgZGVzYy5jb25zdHJ1Y3RvclxyXG4gICAgZGVsZXRlIGRlc2MuZXh0ZW5kc1xyXG4gICAgZGVsZXRlIGRlc2Muc3R5bGVzXHJcblxyXG4gICAgLy8gU2UgaW5jb3Jwb3JhbiBsb3MgbWllbWJyb3MgYWwgcHJvdG90aXBvIGRlIGxhIGNsYXNlLlxyXG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnRpZXMoQy5wcm90b3R5cGUsIGRlc2MpXHJcblxyXG4gICAgLy8gU2UgYXNpZ25hIGEgbGEgY2xhc2UgZWwgbm9tYnJlIGRlbCB0aXBvIGRlIGNsaXAuXHJcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkoQywgJ25hbWUnLCB7XHJcbiAgICAgICAgdmFsdWU6IG5hbWUsXHJcbiAgICAgICAgY29uZmlndXJhYmxlOiB0cnVlXHJcbiAgICB9KVxyXG5cclxuICAgIC8vIFNlIGltcG9ydGFuIGxhIGVzdGlsb3MgdmluY3VsYWRvcyBhbCBjbGlwLlxyXG4gICAgYXdhaXQgX2ltcG9ydENsaXBTdHlsZXMobmFtZSwgcHJvdG8uc3R5bGVzKVxyXG5cclxuICAgIC8vIFNlIHJlZ2lzdHJhIHkgZGV2dWVsdmUgZWwgY29uc3RydWN0b3IgZGVsIG51ZXZvIGNsaXAuXHJcbiAgICBfY2xpcFR5cGVzLnNldChuYW1lLCBDKVxyXG4gICAgXHJcbiAgICAvLyBTZSBkZXZ1ZWx2ZSBlbCBjb25zdHJ1Y3RvciBkZWwgbnVldm8gY2xpcC5cclxuICAgIHJldHVybiBDXHJcbn1cclxuXHJcbi8qKlxyXG4gKiBJbXBvcnRzIHN0eWxlcyBmb3IgdGhlIHNwZWNpZmllZCBjbGlwLlxyXG4gKlxyXG4gKiBAcHJpdmF0ZVxyXG4gKiBAcGFyYW0ge3N0cmluZ30gbmFtZSBDbGlwIG5hbWUuXHJcbiAqIEBwYXJhbSB7c3RyaW5nfEZ1bmN0aW9ufEhUTUxTdHlsZUVsZW1lbnR8Q1NTU3R5bGVTaGVldH0gW3N0eWxlc11cclxuICogU3R5bGVzIG9yIGEgc3luY2hyb25vdXMgb3IgYXN5bmNocm9ub3VzIGZ1bmN0aW9uIHRoYXQgcmV0dXJucyB0aGVtLlxyXG4gKiBJZiBvbWl0dGVkIG9yIHVuZGVmaW5lZCwgYXR0ZW1wdHMgdG8gbG9hZCB0aGUgZGVmYXVsdCBzdHlsZXNoZWV0IHVubGVzcyBzdHlsZXMgYXJlIGJ1bmRsZWQuXHJcbiAqIEByZXR1cm5zIHtQcm9taXNlPHZvaWQ+fSBSZXNvbHZlcyB3aGVuIHN0eWxlIGxvYWRpbmcgYW5kIGluc2VydGlvbiBhcmUgY29tcGxldGUuXHJcbiAqL1xyXG5hc3luYyBmdW5jdGlvbiBfaW1wb3J0Q2xpcFN0eWxlcyhuYW1lLCBzdHlsZXMpIHtcclxuICAgIC8vIExvcyBlc3RpbG9zIHNlIHB1ZWRlbiBkZWZpbmlyIGNvbW8gcHJvcGllZGFkIG8gY29tbyBmdW5jacOzbi5cclxuICAgIGlmICh0eXBlb2Ygc3R5bGVzID09PSAnZnVuY3Rpb24nKSB7XHJcbiAgICAgICAgc3R5bGVzID0gYXdhaXQgc3R5bGVzKClcclxuICAgIH1cclxuICAgIC8vIFNpIHNlIGRlZmluZW4gY29tbyBIVE1MU3R5bGVFbGVtZW50LCBzZSBhw7FhZGVuIGRpcmVjdGFtZW50ZSBhbCBoZWFkLlxyXG4gICAgaWYgKHN0eWxlcyBpbnN0YW5jZW9mIEhUTUxTdHlsZUVsZW1lbnQpIHtcclxuICAgICAgICBkb2N1bWVudC5oZWFkLmFwcGVuZENoaWxkKHN0eWxlcylcclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuICAgIC8vIFNpIHNlIGRlZmluZW4gY29tbyBDU1NTdHlsZVNoZWV0LCBzZSBhw7FhZGVuIGEgbGFzIGhvamFzIGRlIGVzdGlsbyBhZG9wdGFkYXMuXHJcbiAgICBpZiAoc3R5bGVzIGluc3RhbmNlb2YgQ1NTU3R5bGVTaGVldCkge1xyXG4gICAgICAgIGlmICghZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzLmluY2x1ZGVzKHN0eWxlcykpIHtcclxuICAgICAgICAgICAgZG9jdW1lbnQuYWRvcHRlZFN0eWxlU2hlZXRzID0gWy4uLmRvY3VtZW50LmFkb3B0ZWRTdHlsZVNoZWV0cywgc3R5bGVzXVxyXG4gICAgICAgIH1cclxuICAgICAgICByZXR1cm5cclxuICAgIH1cclxuXHJcbiAgICAvLyBTaSBlbCBjbGlwIG5vIGRlZmluZSBlc3RpbG9zIGVuIGPDs2RpZ28geSBubyBlc3TDoW4gZW1wYXF1ZXRhZG9zLCBzZSBpbnRlbnRhIGNhcmdhciBsYSBob2phIGRlIGVzdGlsb3MgcG9yIGRlZmVjdG8gXHJcbiAgICAvLyB1YmljYWRhIGVuIGxhIG1pc21hIHViaWNhY2nDs24gcXVlIGVsIGNsaXAuXHJcbiAgICBpZiAoc3R5bGVzID09IG51bGwgJiYgIV9zZXR0aW5ncy5zdHlsZXNCdW5kbGVkKSB7XHJcbiAgICAgICAgLy8gVE9ETzogTcOhcyBxdWUgdW4gZmxhZyBxdWUgbm9zIGluZGlxdWUgc2kgbG9zIGVzdGlsb3MgZXN0w6FuIGVtcGFxdWV0YWRvcyBvIG5vLCBsbyBxdWUgcmVhbG1lbnRlIG5lY2VzaXRhbW9zIGVzIFxyXG4gICAgICAgIC8vIHVuYSBkZWZpbmljacOzbiBkZSBidW5kbGVzIGNvbiBsYSBlc3BlY2lmaWNhY2nDs24gZGUgbm9tYnJlcyBvIHBhdHJvbmVzIGRlIGNsaXBzIGluY2x1aWRvcyBlbiBjYWRhIGJ1bmRsZSwgZGUgXHJcbiAgICAgICAgLy8gZm9ybWEgcXVlIHBvZGFtb3MgaW50cm9kdWNpciBhcXXDrSBsYSBsw7NnaWNhIGRlIGNhcmdhIGFkZWN1YWRhLlxyXG4gICAgICAgIGNvbnN0IHBhdGggPSBgJHtfc2V0dGluZ3MuYmFzZVBhdGh9LyR7bmFtZX0vJHtDbGlwLmRlZmF1bHRTdHlsZXNOYW1lfS5jc3NgXHJcblxyXG4gICAgICAgIGxldCByZXNcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgcmVzID0gYXdhaXQgZmV0Y2gocGF0aClcclxuXHJcbiAgICAgICAgICAgIGlmIChyZXMub2spIHtcclxuICAgICAgICAgICAgICAgIHN0eWxlcyA9IGF3YWl0IHJlcy50ZXh0KClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH0gY2F0Y2ggKGVycikge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBGYWlsZWQgdG8gZmV0Y2ggc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCI6ICR7ZXJyLm1lc3NhZ2V9YCwge1xyXG4gICAgICAgICAgICAgICAgY29kZTogQ2xpcEVycm9yLmxvYWRGYWlsZWQsXHJcbiAgICAgICAgICAgICAgICBjYXVzZTogZXJyXHJcbiAgICAgICAgICAgIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBpZiAoIXJlcy5vaykge1xyXG4gICAgICAgICAgICBpZiAocmVzLnN0YXR1cyAhPT0gNDA0ICYmIHJlcy5zdGF0dXMgIT09IDQxMCkge1xyXG4gICAgICAgICAgICAgICAgdGhyb3cgbmV3IENsaXBFcnJvcihgRmFpbGVkIHRvIGxvYWQgc3R5bGVzIGZvciBjbGlwIFwiJHtuYW1lfVwiIGZyb20gXCIke3BhdGh9XCI6ICR7cmVzLnN0YXR1c1RleHR9ICgke3Jlcy5zdGF0dXN9KWAsIHtcclxuICAgICAgICAgICAgICAgICAgICBjb2RlOiBDbGlwRXJyb3IubG9hZEZhaWxlZFxyXG4gICAgICAgICAgICAgICAgfSlcclxuICAgICAgICAgICAgfVxyXG5cclxuICAgICAgICAgICAgaWYgKF9zZXR0aW5ncy5kZWJ1Zykge1xyXG4gICAgICAgICAgICAgICAgY29uc29sZS53YXJuKGBObyBzdHlsZXMgZm91bmQgZm9yIGNsaXAgXCIke25hbWV9XCIgYXQgXCIke3BhdGh9XCIuYClcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgICAgICAgICAgXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKHN0eWxlcyA9PSBudWxsKSB7XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKHR5cGVvZiBzdHlsZXMgIT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgSW52YWxpZCBzdHlsZXMgZm9yIGNsaXAgXCIke25hbWV9XCI6IHN0cmluZywgSFRNTFN0eWxlRWxlbWVudCBvciBDU1NTdHlsZVNoZWV0IHJlcXVpcmVkLmApXHJcbiAgICB9XHJcblxyXG4gICAgc3R5bGVzID0gc3R5bGVzLnRyaW0oKVxyXG5cclxuICAgIGlmICghc3R5bGVzKSB7XHJcbiAgICAgICAgcmV0dXJuXHJcbiAgICB9XHJcblxyXG4gICAgaWYgKCFfc3R5bGVFbGVtZW50KSB7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3N0eWxlJyk7XHJcbiAgICAgICAgX3N0eWxlRWxlbWVudC5pZCA9ICdjbGlwcy1zdHlsZXMnO1xyXG4gICAgICAgIF9zdHlsZUVsZW1lbnQuc2V0QXR0cmlidXRlKCdkYXRhLXNvdXJjZScsICdjbGlwcycpO1xyXG4gICAgICAgIGRvY3VtZW50LmhlYWQuYXBwZW5kQ2hpbGQoX3N0eWxlRWxlbWVudCk7XHJcbiAgICB9XHJcblxyXG4gICAgX3N0eWxlRWxlbWVudC50ZXh0Q29udGVudCArPSBgXFxuLyogJHtuYW1lfSAqL1xcbiR7c3R5bGVzfVxcbmA7XHJcbn1cclxuXHJcbi8vIEdsb2JhbCBzY29wZVxyXG5pZiAod2luZG93KSB7XHJcbiAgICB3aW5kb3cuY2xpcHMgPSBjbGlwc1xyXG59XHJcblxyXG4vLyBFeHBvcnRzXHJcbmV4cG9ydCBkZWZhdWx0IGNsaXBzIiwiaW1wb3J0IGNsaXBzIGZyb20gJy4uL2NsaXBzLmpzJ1xyXG5pbXBvcnQgdWkgZnJvbSAnQGdvY2xpcHMvdWkta2l0J1xyXG5cclxuLyoqXHJcbiAqIFRpcG8gZGUgY2xpcCBiYXNlIHBhcmEgbGEgZGVmaW5pY2nDs24gZGUgdmlzdGFzIHF1ZSBzZSBwdWVkZW4gYWJyaXIgZGVudHJvIGRlIHVuIHZpZXdwb3J0LlxyXG4gKiBAY2xhc3MgVmlld0NsaXBcclxuICovXHJcbmNsaXBzLmRlZmluZSgndmlldycsIHtcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICAvLyAuLi5cclxuICAgIH0sXHJcblxyXG4gICAgLyoqIEB0eXBlIHtzdHJpbmd9ICovXHJcbiAgICBzdHlsZXM6IC8qY3NzKi9gXHJcbiAgICAgICAgLnZpZXcge1xyXG4gICAgICAgICAgICBkaXNwbGF5OiBibG9jaztcclxuICAgICAgICAgICAgcG9zaXRpb246IGFic29sdXRlO1xyXG4gICAgICAgICAgICB0b3A6IDA7XHJcbiAgICAgICAgICAgIGxlZnQ6IDA7XHJcbiAgICAgICAgICAgIHdpZHRoOiAxMDAlO1xyXG4gICAgICAgICAgICBoZWlnaHQ6IDEwMCU7XHJcbiAgICAgICAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7ICAgICAgICAgICAgXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICAudmlld1toaWRkZW5dIHtcclxuICAgICAgICAgICAgb3BhY2l0eTogMDtcclxuICAgICAgICAgICAgZGlzcGxheTogbm9uZTtcclxuICAgICAgICB9XHJcbiAgICAgICAgdHJhbnNpdGlvbjogb3BhY2l0eSAyMDBtcyBlYXNlLCBkaXNwbGF5IDIwMG1zIGFsbG93LWRpc2NyZXRlO1xyXG4gICAgYFxyXG5cclxufSlcclxuXHJcblxyXG4vKipcclxuICogQW4gZW50cnkgaW4gYSB2aWV3cG9ydCdzIG5hdmlnYXRpb24gc3RhY2suXHJcbiAqXHJcbiAqIEB0eXBlZGVmIHtPYmplY3R9IFZpZXdTdGFja0VudHJ5XHJcbiAqIEBwcm9wZXJ0eSB7c3RyaW5nfSBwYXRoIFRoZSBwYXRoIHVzZWQgdG8gb3BlbiB0aGUgdmlldy5cclxuICogQHByb3BlcnR5IHtWaWV3fSB2aWV3IFRoZSB2aWV3IGluc3RhbmNlIHJldGFpbmVkIGZvciBiYWNrIG5hdmlnYXRpb24uXHJcbiAqIEBwcml2YXRlXHJcbiAqL1xyXG5cclxuLyoqXHJcbiAqIFRPRE86IC4uLlxyXG4gKiBAY2xhc3MgVmlld3BvcnRDbGlwXHJcbiAqL1xyXG5jbGlwcy5kZWZpbmUoJ3ZpZXdwb3J0Jywge1xyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgZXh0ZW5kczogJ3ZpZXcnLFxyXG5cclxuICAgIC8qKiBAdHlwZSB7c3RyaW5nfSAqL1xyXG4gICAgc3R5bGVzOiAvKmNzcyovYFxyXG4gICAgICAgIC52aWV3cG9ydCB7fVxyXG4gICAgYCxcclxuXHJcbiAgICAvKiogQHNlZSBDbGlwI2NyZWF0ZSAqL1xyXG4gICAgY3JlYXRlKG9wdGlvbnMpIHtcclxuICAgICAgICBzdXBlci5jcmVhdGUob3B0aW9ucylcclxuICAgICAgICBcclxuICAgICAgICAvKipcclxuICAgICAgICAgKiBNYXBlbyBkZSBydXRhcy5cclxuICAgICAgICAgKiBAdHlwZSB7Vmlld3BvcnRSb3V0ZU5vZGVbXX1cclxuICAgICAgICAgKi9cclxuICAgICAgICB0aGlzLnJvdXRlcyA9IG9wdGlvbnMucm91dGVzIHx8IFtdXHJcblxyXG4gICAgICAgIC8qKlxyXG4gICAgICAgICAqIFBpbGEgZGUgcnV0YXMgeSB2aXN0YXMgY2FyZ2FkYXMuXHJcbiAgICAgICAgICogQHR5cGUge1ZpZXdTdGFja0VudHJ5W119XHJcbiAgICAgICAgICovXHJcbiAgICAgICAgdGhpcy5zdGFjayA9IFtdXHJcbiAgICB9LFxyXG5cclxuICAgIC8qKiBAc2VlIENsaXAjcmVuZGVyICovXHJcbiAgICBhc3luYyByZW5kZXIoY3R4LCBvcHRpb25zKSB7XHJcbiAgICAgICAgcmV0dXJuIC8qaHRtbCovYFxyXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidmlld3BvcnQgdmlld1wiPjwvZGl2PlxyXG4gICAgICAgIGBcclxuICAgIH0sXHJcblxyXG4gICAgLyoqXHJcbiAgICAgKiBUT0RPOiBEb2N1bWVudGFyLi4uXHJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gcGF0aFxyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtvcHRpb25zXVxyXG4gICAgICovXHJcbiAgICBhc3luYyBvcGVuKHBhdGgsIG9wdGlvbnMgPSB7fSkge1xyXG4gICAgICAgIGNvbnNvbGUubG9nKGBPcGVuaW5nICR7cGF0aH0uLi5gLCBvcHRpb25zKVxyXG4gICAgICAgIFxyXG4gICAgICAgIGNvbnN0IHJvdXRlID0gdGhpcy5yb3V0ZXMuZmluZChyID0+IHIucGF0aCA9PT0gcGF0aClcclxuICAgICAgICBpZiAoIXJvdXRlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFJvdXRlIG5vdCBmb3VuZDogJHtwYXRofWApXHJcbiAgICAgICAgfVxyXG5cclxuXHJcbiAgICAgICAgbGV0IHZpZXdcclxuXHJcbiAgICAgICAgdHJ5IHtcclxuICAgICAgICAgICAgdmlldyA9IGF3YWl0IGNsaXBzLmNyZWF0ZShyb3V0ZS52aWV3LCB7IC4uLm9wdGlvbnMgfSlcclxuICAgICAgICB9IGNhdGNoIChjYXVzZSkge1xyXG4gICAgICAgICAgICB0aHJvdyBuZXcgQ2xpcEVycm9yKGBVbmFibGUgdG8gY3JlYXRlIHZpZXcgJHtyb3V0ZS52aWV3fS5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICB0cnkge1xyXG4gICAgICAgICAgICBhd2FpdCB2aWV3LmluY2x1ZGUodGhpcy5yb290LCB7IC4uLm9wdGlvbnMsIGhpZGRlbjogdHJ1ZSB9KVxyXG4gICAgICAgIH0gY2F0Y2ggKGNhdXNlKSB7XHJcbiAgICAgICAgICAgIHRocm93IG5ldyBDbGlwRXJyb3IoYFVuYWJsZSB0byBpbmNsdWRlIHZpZXc6ICR7cm91dGUudmlld30gb24gcGF0aDogJHtwYXRofS5gLCB7IGNhdXNlIH0pXHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zdCBjdXJyZW50VmlldyA9IHRoaXMuc3RhY2suYXQoLTEpXHJcbiAgICAgICAgaWYgKGN1cnJlbnRWaWV3KSB7XHJcbiAgICAgICAgICAgIGN1cnJlbnRWaWV3LnRvZ2dsZShmYWxzZSwgeyByZW1vdmU6IHRydWUgfSlcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIHZpZXcudG9nZ2xlKHRydWUpXHJcblxyXG4gICAgICAgIHRoaXMuc3RhY2sucHVzaCh7XHJcbiAgICAgICAgICAgIHBhdGgsIHZpZXdcclxuICAgICAgICB9KVxyXG5cclxuICAgICAgICByZXR1cm4gXHJcbiAgICB9LFxyXG5cclxuICAgIGFzeW5jIGJhY2soKSB7XHJcbiAgICAgICAgaWYgKHRoaXMuc3RhY2subGVuZ3RoID4gMSkge1xyXG4gICAgICAgICAgICBjb25zdCBjdXJyID0gdGhpcy5zdGFjay5wb3AoKVxyXG4gICAgICAgICAgICBjb25zdCBwcmV2ID0gdGhpcy5zdGFjay5hdCgtMSlcclxuXHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxufSlcclxuIl0sIm5hbWVzIjpbIkNsaXBFcnJvciJdLCJtYXBwaW5ncyI6Ijs7O0lBQUEsTUFBTSxZQUFZLEdBQUc7SUFDckIsSUFBSSxHQUFHLEVBQUUsT0FBTztJQUNoQixJQUFJLEdBQUcsRUFBRSxNQUFNO0lBQ2YsSUFBSSxHQUFHLEVBQUUsTUFBTTtJQUNmLElBQUksR0FBRyxFQUFFLFFBQVE7SUFDakIsSUFBSSxHQUFHLEVBQUUsT0FBTztJQUNoQixDQUFDLENBQUM7QUFDRjtBQUNBLGlCQUFlO0FBQ2Y7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBO0lBQ0EsSUFBSSxJQUFJLEVBQUUsQ0FBQyxDQUFDLEtBQUssTUFBTSxDQUFDLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxVQUFVLEVBQUUsQ0FBQyxFQUFFLEtBQUssWUFBWSxDQUFDLEVBQUUsQ0FBQyxDQUFDO0FBQ3hFO0lBQ0E7SUFDQTtJQUNBO0lBQ0E7SUFDQTtJQUNBLElBQUksT0FBTyxFQUFFLENBQUMsR0FBRyxLQUFLLEdBQUc7SUFDekIsU0FBUyxPQUFPLENBQUMsS0FBSyxFQUFFLE1BQU0sQ0FBQztJQUMvQixTQUFTLE9BQU8sQ0FBQyxJQUFJLEVBQUUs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
