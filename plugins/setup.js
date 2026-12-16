/**
 * setup.js - Canvas setup and rendering class for scene data
 * Uses fx.js library for rendering
 */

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
