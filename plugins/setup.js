/**
 * setup.js - Canvas setup and rendering class for scene data
 * Uses fx.js library for rendering
 *
 * Contents (framework layer: no project-specific names or data in this file)
 *   1. HtmlOverlay - optional native-HTML mirror for render-queue items that set
 *                    `renderMode: "html"` (selectable text, accessible buttons,
 *                    tooltips, declarative panels).
 *   2. Setup       - canvas sizing, scene loading, render loop and lifecycle.
 *
 * Data flow per frame: Setup render loop -> fx.step() draws canvas items (fx.js
 * skips html items) -> enterFrameHandler -> HtmlOverlay.sync(fx.renderQ) mirrors
 * html items into the DOM. The overlay never owns game logic: buttons forward
 * DOM events to the same onOver/onOut/onDown/onUp/onClick handlers that
 * fx.makeAsButton installs for canvas buttons.
 */

/* ==========================================================================
 * 1. HtmlOverlay
 * ==========================================================================
 * Scene item schema understood by the overlay (all optional unless noted):
 *   renderMode: "html"   (required) opt in; otherwise the item stays on canvas
 *   x, y, w, h           logical stage coordinates (same as canvas items)
 *   text, fontStyle      label/text and canvas-style {font, fillStyle, textAlign, textBaseline}
 *   visible, alpha, clip, rot/rx/ry, image/frames/currentFrame, texture
 *   fillStyle, strokeStyle, lineWidth, cornerRadius
 *   isButton             render as <button>; uses the item's fx button handlers
 *   tooltip              tooltip text (hover + keyboard focus, Escape dismisses)
 *   disabled / enabled:false   native disabled state (removed from Tab order)
 *   ariaLabel, ariaHidden, className, id (defaults to the scene key)
 *   pointerEvents: false decorative item that never intercepts input
 *   overlayCovered       true hides the element while a canvas modal covers it
 *                        (HTML is always above the canvas)
 *   htmlContent          declarative panel: {kind, label, heading, intro[],
 *                        stepsHeading, steps[], footer, decorations[], styles}
 *   focusOutlineOffset   CSS outline offset for a button's keyboard focus ring
 *
 * Styling: generic structural CSS is injected once by the overlay. Projects add
 * their own theme with HtmlOverlay.addStyles(id, css); no index.html changes needed.
 */
class HtmlOverlay {
    /** Generic, project-agnostic CSS required for alignment and accessibility. */
    static BASE_CSS = `
        .html-overlay { position: absolute; left: 0; top: 0; transform-origin: top left; overflow: hidden; pointer-events: none; line-height: normal; }
        .html-overlay-item { position: absolute; box-sizing: border-box; margin: 0; pointer-events: auto; }
        .html-overlay [hidden] { display: none !important; }
        .html-overlay.input-suspended, .html-overlay.input-suspended * { pointer-events: none !important; }
        .html-overlay-panel { pointer-events: none !important; }
        .html-overlay-decoration { position: absolute; overflow: hidden; pointer-events: none; }
        .html-overlay-decoration img { position: absolute; max-width: none; pointer-events: none; }
        .html-overlay-panel-content { position: absolute; inset: 20% 12% 9%; display: flex; flex-direction: column; justify-content: center; }
        .html-overlay-panel h2, .html-overlay-panel h3, .html-overlay-panel p, .html-overlay-panel li span { pointer-events: auto; user-select: text; cursor: text; }
        .html-overlay-panel h2, .html-overlay-panel h3, .html-overlay-panel p { width: fit-content; align-self: center; margin: 0; }
        .html-overlay-panel ol { margin: 0; padding: 0; list-style: none; }
        .html-overlay button { appearance: none; padding: 0; border: 0; cursor: pointer; }
        .html-overlay button:disabled { cursor: default; }
        .html-overlay button > span:not(.html-overlay-tooltip) { user-select: text; }
        .html-overlay button:focus-visible { outline: 4px solid #ffdc40; outline-offset: 3px; }
        .html-overlay-tooltip { position: absolute; left: 50%; bottom: calc(100% + 10px); transform: translateX(-50%); padding: 8px 12px; border-radius: 4px; background: #222; color: white; font: 24px Arial, sans-serif; white-space: nowrap; pointer-events: none; z-index: 1; }
        .html-overlay-tooltip.below { top: calc(100% + 10px); bottom: auto; }
    `;

    /** Tooltips of items closer than this to the stage top open below the button. */
    static TOOLTIP_FLIP_Y = 120;

    /**
     * Inject (or replace) a <style> block once per id. Safe to call before an
     * overlay exists, e.g. from project code to register its theme.
     * @param {string} id       unique style element id
     * @param {string} css      CSS text
     * @param {boolean} prepend insert first in <head> so later styles can override it
     */
    static addStyles(id, css, prepend = false) {
        let style = document.getElementById(id);
        if (!style) {
            style = document.createElement('style');
            style.id = id;
            if (prepend) document.head.prepend(style);
            else document.head.appendChild(style);
        }
        if (style.textContent !== css) style.textContent = css;
        return style;
    }//endfunction

    /**
     * @param {HTMLCanvasElement} canvas  canvas the overlay is aligned with
     * @param {number} width              logical stage width (e.g. 1920)
     * @param {number} height             logical stage height (e.g. 1080)
     * @param {string} mediaPath          prefix for panel decoration images
     */
    constructor(canvas, width, height, mediaPath = '') {
        this.canvas = canvas;
        this.width = width;
        this.height = height;
        this.mediaPath = mediaPath;
        this.entries = new Map(); // scene item -> {element, label, tooltip, styles cache, hover/focus state}
        this.nextId = 0;

        HtmlOverlay.addStyles('html-overlay-base', HtmlOverlay.BASE_CSS, true);

        // The container is sized in stage pixels and scaled to the canvas's CSS size,
        // so every child can use the same logical coordinates as the canvas items.
        this.container = document.createElement('div');
        this.container.className = 'html-overlay';
        this.container.style.width = width + 'px';
        this.container.style.height = height + 'px';
        canvas.after(this.container);

        this.resize = this.resize.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        window.addEventListener('keydown', this.onKeyDown);
        document.addEventListener('fullscreenchange', this.resize);
        this.observer = new ResizeObserver(this.resize);
        this.observer.observe(canvas);
        this.resize();
    }//endconstructor

    /* ---------- Coordinate synchronization ---------- */

    /** Align and scale the container over the canvas content box. Call after layout changes. */
    resize() {
        const canvasRect = this.canvas.getBoundingClientRect();
        const origin = this.getContainingBlockOrigin();
        this.container.style.left = canvasRect.left + this.canvas.clientLeft - origin.left + 'px';
        this.container.style.top = canvasRect.top + this.canvas.clientTop - origin.top + 'px';
        this.container.style.transform = `scale(${this.canvas.clientWidth / this.width}, ${this.canvas.clientHeight / this.height})`;
    }//endfunction

    /** Viewport position of the box the absolutely positioned container is placed in. */
    getContainingBlockOrigin() {
        const parent = this.container.offsetParent;
        if (!parent || (parent === document.body && getComputedStyle(parent).position === 'static')) {
            return {left: -window.scrollX, top: -window.scrollY};
        }
        const rect = parent.getBoundingClientRect();
        return {
            left: rect.left + parent.clientLeft - parent.scrollLeft,
            top: rect.top + parent.clientTop - parent.scrollTop
        };
    }//endfunction

    /** Convert a DOM pointer event to stage coordinates (falls back to the item centre for keyboard clicks). */
    toStagePoint(event, item) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: event.clientX ? (event.clientX - rect.left - this.canvas.clientLeft) * this.width / this.canvas.clientWidth : item.x + item.w / 2,
            y: event.clientY ? (event.clientY - rect.top - this.canvas.clientTop) * this.height / this.canvas.clientHeight : item.y + item.h / 2
        };
    }//endfunction

    /* ---------- State helpers ---------- */

    /** Same visibility rules as the canvas renderer, plus `overlayCovered`. */
    isVisible(item) {
        if (item.visible === false || item.overlayCovered || (item.alpha != null && item.alpha <= 0)) return false;
        if (item.clip && item.w != null && item.h != null) {
            const c = item.clip;
            if (c.x + c.w <= item.x || c.y + c.h <= item.y ||
                c.x >= item.x + item.w || c.y >= item.y + item.h) return false;
        }
        return true;
    }//endfunction

    isDisabled(item) {
        return !!item.disabled || item.enabled === false || typeof item.onClick !== 'function';
    }//endfunction

    /* ---------- Element factories ---------- */

    /** Create the DOM element for a scene item: <button>, <section> panel or <span> text. */
    create(item) {
        const element = document.createElement(item.isButton ? 'button' : (item.htmlContent ? 'section' : 'span'));
        const entry = {element, styles: {}, hovered: false, focused: false, dismissed: false};
        element.className = 'html-overlay-item';
        if (item.className) element.classList.add(item.className);
        element.id = item.id || item.name || `html-overlay-${++this.nextId}`;
        element.dataset.testid = element.id;
        if (item.ariaHidden) element.setAttribute('aria-hidden', 'true');

        if (item.htmlContent) this.buildPanel(element, item.htmlContent);
        else if (item.isButton) this.bindButton(item, entry);

        this.container.appendChild(element);
        return entry;
    }//endfunction

    /** Build a declarative panel. All text goes through textContent (no innerHTML). */
    buildPanel(element, content) {
        element.classList.add('html-overlay-panel', `html-overlay-panel-${content.kind}`);
        element.setAttribute('aria-label', content.label);
        (content.decorations || []).forEach(decoration => element.appendChild(this.createDecoration(decoration)));

        const styles = content.styles || {};
        const body = document.createElement('div');
        body.className = 'html-overlay-panel-content';
        Object.assign(body.style, styles.content);
        const addText = (tag, text, className, style) => {
            const node = document.createElement(tag);
            node.textContent = text;
            if (className) node.className = className;
            Object.assign(node.style, style);
            body.appendChild(node);
        };
        if (content.heading) addText('h2', content.heading, null, styles.heading);
        (content.intro || []).forEach(text => addText('p', text, null, styles.intro));
        if (content.stepsHeading) addText('h3', content.stepsHeading, null, styles.stepsHeading);
        if (content.steps) {
            const list = document.createElement('ol');
            Object.assign(list.style, styles.list);
            content.steps.forEach((text, index) => {
                const step = document.createElement('li');
                Object.assign(step.style, styles.step);
                if (styles.marker) {
                    const marker = document.createElement('b');
                    marker.setAttribute('aria-hidden', 'true');
                    marker.textContent = String(index + 1);
                    Object.assign(marker.style, styles.marker);
                    if (styles.markerBackgrounds && styles.markerBackgrounds.length) {
                        marker.style.background = styles.markerBackgrounds[index] || styles.markerBackgrounds[0];
                    }
                    step.appendChild(marker);
                }
                const label = document.createElement('span'); // span keeps the numbered marker unselectable
                label.textContent = text;
                step.appendChild(label);
                list.appendChild(step);
            });
            body.appendChild(list);
        }
        if (content.footer) addText('p', content.footer, 'html-overlay-panel-footer', styles.footer);
        element.appendChild(body);
    }//endfunction

    /**
     * Decorative atlas image inside a panel. Position/size are percentages of the
     * panel; the <img> is offset so only the atlas region shows through the frame.
     */
    createDecoration(decoration) {
        const texture = fx.resolveTexture(decoration.texture);
        const frame = document.createElement('span');
        frame.className = 'html-overlay-decoration';
        frame.setAttribute('aria-hidden', 'true');
        frame.style.left = decoration.x + '%';
        frame.style.top = decoration.y + '%';
        frame.style.width = decoration.w + '%';
        frame.style.height = decoration.h + '%';
        const image = document.createElement('img');
        image.src = this.mediaPath + texture.image;
        image.alt = '';
        image.draggable = false;
        image.style.width = texture.width / texture.w * 100 + '%';
        image.style.height = texture.height / texture.h * 100 + '%';
        image.style.left = -texture.x / texture.w * 100 + '%';
        image.style.top = -texture.y / texture.h * 100 + '%';
        frame.appendChild(image);
        return frame;
    }//endfunction

    /* ---------- Event bridging (buttons) ---------- */

    /**
     * Forward native button events to the item's existing fx handlers so canvas
     * and HTML buttons share one code path. Native <button> semantics provide
     * Tab/Shift+Tab, Enter and Space; no custom key handling is needed.
     */
    bindButton(item, entry) {
        const element = entry.element;
        element.type = 'button';
        entry.label = document.createElement('span');
        element.appendChild(entry.label);

        const invoke = (handler, event) => {
            if (!this.isVisible(item) || item.disabled || item.enabled === false || !fx.isInRenderQ(item)) return;
            if (typeof item[handler] !== 'function') return;
            const point = this.toStagePoint(event, item);
            item[handler]({type: event.type, target: item, x: point.x, y: point.y});
        };

        element.addEventListener('pointerenter', event => {
            entry.hovered = true;
            entry.dismissed = false;
            this.refreshTooltip(entry);
            invoke('onOver', event);
        });
        element.addEventListener('pointerleave', event => {
            entry.hovered = false;
            if (!entry.focused) entry.dismissed = false;
            this.refreshTooltip(entry);
            invoke('onOut', event);
        });
        element.addEventListener('focus', () => {
            entry.focused = true;
            entry.dismissed = false;
            this.refreshTooltip(entry);
        });
        element.addEventListener('blur', () => {
            entry.focused = false;
            if (!entry.hovered) entry.dismissed = false;
            this.refreshTooltip(entry);
        });
        element.addEventListener('pointerdown', event => {
            entry.pointerStart = {x: event.clientX, y: event.clientY};
            invoke('onDown', event);
        });
        element.addEventListener('pointerup', event => invoke('onUp', event));
        element.addEventListener('click', event => {
            // Ignore the click that ends a drag-to-select of the label text.
            // Keyboard activation has detail === 0 and is never ignored.
            const start = entry.pointerStart;
            entry.pointerStart = null;
            const selection = window.getSelection();
            if (event.detail !== 0 && start &&
                Math.hypot(event.clientX - start.x, event.clientY - start.y) > 3 &&
                selection && !selection.isCollapsed && selection.containsNode(entry.label, true)) return;
            invoke('onClick', event);
        });
    }//endfunction

    /* ---------- Tooltips ---------- */

    refreshTooltip(entry) {
        if (entry.tooltip) entry.tooltip.hidden = entry.dismissed || !(entry.hovered || entry.focused);
    }//endfunction

    /** Create, update or remove the tooltip linked through aria-describedby. */
    updateTooltip(item, entry, active) {
        const el = entry.element;
        if (item.tooltip && !entry.tooltip) {
            entry.tooltip = document.createElement('span');
            entry.tooltip.className = 'html-overlay-tooltip';
            entry.tooltip.id = el.id + '-tooltip';
            entry.tooltip.setAttribute('role', 'tooltip');
            this.refreshTooltip(entry);
            el.appendChild(entry.tooltip);
            el.setAttribute('aria-describedby', entry.tooltip.id);
        } else if (!item.tooltip && entry.tooltip) {
            entry.tooltip.remove();
            entry.tooltip = null;
            el.removeAttribute('aria-describedby');
        }
        if (!entry.tooltip) return;
        if (entry.tooltip.textContent !== item.tooltip) entry.tooltip.textContent = item.tooltip;
        entry.tooltip.classList.toggle('below', (item.y || 0) < HtmlOverlay.TOOLTIP_FLIP_Y);
        if (!active) entry.tooltip.hidden = true;
    }//endfunction

    /** Escape dismisses every open tooltip until the pointer/focus leaves and returns. */
    onKeyDown(event) {
        if (event.key !== 'Escape') return;
        for (const entry of this.entries.values()) {
            entry.dismissed = true;
            if (entry.tooltip) entry.tooltip.hidden = true;
        }
    }//endfunction

    /* ---------- Per-frame state + style updates (dirty-checked) ---------- */

    /** Write a style property only when it changed, avoiding redundant DOM writes. */
    setStyle(entry, property, value) {
        if (entry.styles[property] !== value) {
            entry.element.style[property] = value;
            entry.styles[property] = value;
        }
    }//endfunction

    update(item, entry, index) {
        const el = entry.element;
        const visible = this.isVisible(item);
        if (el.hidden !== !visible) el.hidden = !visible;
        if (item.isButton) this.updateButton(item, entry, visible);
        else if (!item.htmlContent) {
            const text = String(item.text == null ? '' : item.text);
            if (el.textContent !== text) el.textContent = text;
        }
        this.updateStyles(item, entry, index);
    }//endfunction

    updateButton(item, entry, visible) {
        const el = entry.element;
        const disabled = this.isDisabled(item);
        if (el.disabled !== disabled) el.disabled = disabled;
        // A hidden/disabled button never receives pointerleave, so end its hover state here.
        if ((!visible || disabled) && entry.hovered) {
            entry.hovered = false;
            if (typeof item.onOut === 'function') item.onOut({type: 'pointerleave', target: item});
        }
        const label = String(item.text == null ? '' : item.text);
        if (entry.label.textContent !== label) entry.label.textContent = label;
        const accessibleName = item.ariaLabel || label || item.name || el.id;
        if (el.getAttribute('aria-label') !== accessibleName) el.setAttribute('aria-label', accessibleName);
        this.updateTooltip(item, entry, visible && !disabled);
    }//endfunction

    /** Map canvas item properties (geometry, typography, sprite/texture, transforms) to CSS. */
    updateStyles(item, entry, index) {
        const style = item.fontStyle || {};
        const set = (property, value) => this.setStyle(entry, property, value);
        set('zIndex', String(index));
        set('left', (item.x || 0) + 'px');
        set('top', (item.y || 0) + 'px');
        set('width', item.w != null ? item.w + 'px' : 'max-content');
        set('height', item.h != null ? item.h + 'px' : 'auto');
        set('opacity', String(item.alpha == null ? 1 : item.alpha));
        set('font', style.font || (item.isButton ? Math.floor(item.h * 0.8) + 'px Arial' : '10px sans-serif'));
        set('color', style.fillStyle || '#000');
        set('textAlign', style.textAlign || 'left');
        set('whiteSpace', item.w == null ? 'pre' : 'pre-wrap');
        set('overflowWrap', item.w == null ? 'normal' : 'break-word');
        set('backgroundColor', item.fillStyle || 'transparent');
        set('border', item.strokeStyle && item.lineWidth ? `${item.lineWidth}px solid ${item.strokeStyle}` : '0');
        set('borderRadius', item.cornerRadius ? item.cornerRadius + 'px' : '0');
        set('outlineOffset', item.focusOutlineOffset || '');

        // Sized text and buttons align their content with flexbox (canvas textAlign/textBaseline).
        const useFlex = !item.htmlContent && (item.isButton || item.h != null);
        set('display', useFlex ? 'flex' : 'block');
        if (useFlex) {
            const align = style.textAlign || (item.isButton ? 'center' : 'left');
            const baseline = style.textBaseline || (item.isButton ? 'middle' : 'top');
            set('justifyContent', align === 'center' ? 'center' : (align === 'right' || align === 'end' ? 'flex-end' : 'flex-start'));
            set('alignItems', baseline === 'middle' ? 'center' : (baseline === 'bottom' || baseline === 'ideographic' || baseline === 'alphabetic' ? 'flex-end' : 'flex-start'));
        }

        // Background image: vertical sprite sheets (frames) or a texture-atlas region.
        const image = item.image && fx.loadedImages[item.image];
        set('backgroundImage', image ? `url(${JSON.stringify(image.src)})` : 'none');
        const frames = item.frames || 1;
        const frame = Math.min(Math.max(Math.round(item.currentFrame || 0), 0), frames - 1);
        if (item.texture) {
            const texture = fx.resolveTexture(item.texture);
            set('backgroundSize', `${texture.width / texture.w * 100}% ${texture.height / texture.h * 100}%`);
            set('backgroundPosition', `${texture.width === texture.w ? 0 : texture.x / (texture.width - texture.w) * 100}% ${texture.height === texture.h ? 0 : texture.y / (texture.height - texture.h) * 100}%`);
        } else {
            set('backgroundSize', `100% ${frames * 100}%`);
            set('backgroundPosition', `0 ${frames > 1 ? frame * 100 / (frames - 1) : 0}%`);
        }
        set('backgroundRepeat', 'no-repeat');
        set('pointerEvents', item.pointerEvents === false ? 'none' : 'auto');

        // Unsized text is anchored like canvas fillText (textAlign/textBaseline at x, y).
        let transform = '';
        if (!item.isButton && item.w == null) {
            const align = style.textAlign;
            const x = align === 'center' ? '-50%' : (align === 'right' || align === 'end' ? '-100%' : '0');
            const baseline = style.textBaseline;
            const y = baseline === 'middle' ? '-50%' : (baseline === 'bottom' || baseline === 'alphabetic' || !baseline ? '-100%' : '0');
            transform = `translate(${x}, ${y})`;
        }
        if (item.rot != null && item.rx != null && item.ry != null) {
            set('transformOrigin', `${item.rx - (item.x || 0)}px ${item.ry - (item.y || 0)}px`);
            transform += ` rotate(${item.rot}deg)`;
        } else {
            set('transformOrigin', 'center');
        }
        set('transform', transform || 'none');
        if (item.clip && item.w != null && item.h != null) {
            const c = item.clip;
            set('clipPath', `inset(${Math.max(0, c.y - item.y)}px ${Math.max(0, item.x + item.w - c.x - c.w)}px ${Math.max(0, item.y + item.h - c.y - c.h)}px ${Math.max(0, c.x - item.x)}px)`);
        } else {
            set('clipPath', 'none');
        }
    }//endfunction

    /* ---------- Lifecycle ---------- */

    /**
     * Mirror the html items of the render queue: create new elements, keep DOM
     * order equal to queue order (preserving focus), update state, and dispose
     * of elements whose items left the queue (page changes, restarts).
     */
    sync(queue) {
        const active = new Set();
        let previous = null;
        queue.forEach((item, index) => {
            if (!item || item.renderMode !== 'html') return;
            active.add(item);
            let entry = this.entries.get(item);
            if (!entry) {
                entry = this.create(item);
                this.entries.set(item, entry);
            }
            const next = previous ? previous.nextElementSibling : this.container.firstElementChild;
            if (next !== entry.element) {
                const focused = entry.element.contains(document.activeElement) ? document.activeElement : null;
                this.container.insertBefore(entry.element, next);
                if (focused) focused.focus({preventScroll: true});
            }
            previous = entry.element;
            this.update(item, entry, index);
        });
        for (const [item, entry] of this.entries) {
            if (!active.has(item)) {
                entry.element.remove();
                this.entries.delete(item);
            }
        }
    }//endfunction

    /** Remove all DOM, observers and listeners owned by the overlay. */
    destroy() {
        this.observer.disconnect();
        window.removeEventListener('keydown', this.onKeyDown);
        document.removeEventListener('fullscreenchange', this.resize);
        this.container.remove();
        this.entries.clear();
    }//endfunction
}

/* ==========================================================================
 * 2. Setup
 * ========================================================================== */
class Setup {
    constructor(stageData, sceneData, mediaPath = '', clickHandler = null, enterFrameHandler = null) {
        // Store scene data
        this.stageData = stageData;
        this.sceneData = sceneData;
        this.mediaPath = mediaPath;
        this.clickHandler = clickHandler;
        this.enterFrameHandler = enterFrameHandler;
        
        // Base dimensions from stage data
        this.BASE_WIDTH = stageData.w;
        this.BASE_HEIGHT = stageData.h;
        this.ASPECT_RATIO = this.BASE_WIDTH / this.BASE_HEIGHT;
        
        // FPS settings
        this.TARGET_FPS = stageData.fps;
        this.FRAME_DURATION = 1000 / this.TARGET_FPS;
        
        // Canvas properties
        this.canvas = null;
        this.ctx = null;
        this.animationFrameId = null;
        this.lastFrameTime = 0;
        
        // Bind methods that will be used as callbacks
        this.resizeCanvas = this.resizeCanvas.bind(this);
    }//endconstructor
    
    /**
     * Initialize the canvas and set up rendering
     */
    init(canvasId = 'canvas') {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) {
            console.error(`Canvas element with id '${canvasId}' not found.`);
            return;
        }
        
        this.ctx = this.canvas.getContext('2d');
        
        // Set fx.js context
        fx.context2d = this.ctx;
        
        // Set up canvas dimensions
        this.resizeCanvas();

        // DOM mirror for scene items with renderMode "html" (created after sizing so it aligns immediately)
        this.htmlOverlay = new HtmlOverlay(this.canvas, this.BASE_WIDTH, this.BASE_HEIGHT, this.mediaPath);
        
        // Load and render scene
        this.loadScene();
        
        // Set up resize listener
        window.addEventListener('resize', this.resizeCanvas);
        
        // Start render loop
        this.startRenderLoop();
    }//endfunction
    
    /**
     * Resize canvas to fit window while maintaining aspect ratio
     */
    resizeCanvas() {
        if (!this.canvas) return;
        
        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;
        
        // Calculate dimensions to fit window while maintaining aspect ratio
        let canvasWidth = windowWidth;
        let canvasHeight = canvasWidth / this.ASPECT_RATIO;
        
        // If height is too large, scale based on height instead
        if (canvasHeight > windowHeight) {
            canvasHeight = windowHeight;
            canvasWidth = canvasHeight * this.ASPECT_RATIO;
        }
        
        // Set canvas display size (CSS)
        this.canvas.style.width = canvasWidth + 'px';
        this.canvas.style.height = canvasHeight + 'px';
        
        // Set canvas actual size (for drawing)
        this.canvas.width = this.BASE_WIDTH;
        this.canvas.height = this.BASE_HEIGHT;

        // Re-align the overlay: the canvas may move (centering) without changing size
        if (this.htmlOverlay) this.htmlOverlay.resize();
    }//endfunction
    
    /**
     * Load scene items and add them to the render queue
     */
    loadScene() {
        if (!this.sceneData) {
            console.error('Scene data is not defined.');
            return;
        }

        // Add items to render queue in order
        for (let [key, item] of this.sceneData) {
            // Add click handlers for buttons
            item.name = key; // Store the key as name for reference in click handler
            if (item.isButton) {
                fx.makeAsButton(item, this.clickHandler);
                this.addButtonHoverTween(item);
            }
            
            // Add to render queue
            fx.addToRenderQ(item, this.mediaPath);
            console.log(`Added to render queue: ${item.name}`);
        };
        
        // Register click listeners
        fx.regClickListener();
        
        console.log(`Loaded ${this.sceneData.size} items from scene`);
    }//endfunction

    addButtonHoverTween(item) {
        const scale = 1.05;
        const tweenFrames = 5;
        const frameOverHandler = item.onOver;
        const frameOutHandler = item.onOut;

        item.onOver = (event) => {
            if (item.alpha!=null && item.alpha!=1) return;
            frameOverHandler(event);
            // Honour reduced-motion for HTML buttons (canvas buttons keep their original tween)
            if (item.renderMode === 'html' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            if (item.buttonHoverActive || item.isDragging) return;

            item.buttonHoverActive = true;
            item.buttonHoverBaseRect = {x: item.x, y: item.y, w: item.w, h: item.h};
            const base = item.buttonHoverBaseRect;
            const expandedWidth = base.w * scale;
            const expandedHeight = base.h * scale;

            fx.doLinearTweenTo(item, {
                x: base.x - (expandedWidth - base.w) / 2,
                y: base.y - (expandedHeight - base.h) / 2,
                w: expandedWidth,
                h: expandedHeight
            }, null, tweenFrames);
        };

        item.onOut = (event) => {
            frameOutHandler(event);
            if (!item.buttonHoverActive || !item.buttonHoverBaseRect) return;

            item.buttonHoverActive = false;
            const base = item.buttonHoverBaseRect;
            fx.doLinearTweenTo(item, base, () => {
                if (!item.buttonHoverActive) delete item.buttonHoverBaseRect;
            }, tweenFrames);
        };
    }//endfunction
    
    /**
     * Start the animation/render loop
     */
    startRenderLoop() {
        const render = (currentTime) => {
            // Continue the loop
            this.animationFrameId = requestAnimationFrame(render);
            
            // Calculate time elapsed since last frame
            const elapsed = currentTime - this.lastFrameTime;
            
            // Only render if enough time has passed according to TARGET_FPS
            if (elapsed < this.FRAME_DURATION) {
                return; // Skip this frame
            }
            
            // Update lastFrameTime, accounting for any extra time beyond the frame duration
            this.lastFrameTime = currentTime - (elapsed % this.FRAME_DURATION);
            
            // Clear canvas
            this.ctx.clearRect(0, 0, this.BASE_WIDTH, this.BASE_HEIGHT);
            
            // Render all items in the queue using fx.js
            fx.step();

            // Call enterFrameHandler if defined
            if (this.enterFrameHandler) this.enterFrameHandler();

            // Mirror html items after game logic so the DOM reflects this frame's state
            this.htmlOverlay.sync(fx.renderQ);
        };
        
        // Initialize lastFrameTime before starting the loop
        this.lastFrameTime = performance.now();
        render(this.lastFrameTime);
    }//endfunction
    
    /**
     * Stop the render loop
     */
    stopRenderLoop() {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
    }//endfunction
    
    /**
     * Clean up resources
     */
    destroy() {
        this.stopRenderLoop();
        window.removeEventListener('resize', this.resizeCanvas);
        // Remove canvas input listeners and the overlay so a restart leaves nothing stale behind
        if (fx.clearListeners) {
            fx.clearListeners();
            fx.clearListeners = null;
        }
        if (this.htmlOverlay) this.htmlOverlay.destroy();
        this.htmlOverlay = null;
        this.canvas = null;
        this.ctx = null;
    }//endfunction
    
    /**
     * Set the media path prefix
     */
    setMediaPath(path) {
        this.mediaPath = path;
    }//endfunction
}
