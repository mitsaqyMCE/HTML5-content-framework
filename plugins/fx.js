var fx = class {
	
	static context2d = null;
	static tweenQ = [];		
	static renderQ = [];
	static loadedImages = {};	// pictures where image obj is created  url -> Image instance
	static videos = {};			// videos where video obj is created  url -> Video instance
	static draggingRects = [];
	static rotatingRects = [];

	static audioChannels = {};	// map of audio channels
	static audioContext = null;	// Web Audio API context for iOS compatibility
	static audioBuffers = {};	// cache of decoded audio buffers

	static lastRenderTime = 0;

	static clearListeners = null;	// set by regClickListener(); removes the canvas input listeners
	// tweens works on rect data of {x, y, w, h, ox, oy, ow, oh} where ox, oy, ow, oh are generated backup original values

	// Named texture atlases: {name: {image, width, height, regions: {region: {x, y, w, h}}}}.
	// Projects may assign fx.textureAtlases; otherwise a global gTextureAtlases (data.js) is used.
	static textureAtlases = null;

	/**
	 * Resolve {atlas, region} to {image, width, height, x, y, w, h} (source-image pixels).
	 * Shared by the canvas renderer (addToRenderQ) and HtmlOverlay; throws on unknown/invalid regions.
	 */
	static resolveTexture(texture)
	{
		if (!texture || typeof texture.atlas !== "string" || typeof texture.region !== "string")
			throw new Error("A texture requires atlas and region names");
		const atlases = fx.textureAtlases || (typeof gTextureAtlases !== "undefined" ? gTextureAtlases : null);
		const atlas = atlases && atlases[texture.atlas];
		const region = atlas && atlas.regions && atlas.regions[texture.region];
		if (!atlas || !region || typeof atlas.image !== "string" || !atlas.image || !Number.isFinite(atlas.width) || !Number.isFinite(atlas.height) ||
			atlas.width <= 0 || atlas.height <= 0 ||
			![region.x, region.y, region.w, region.h].every(Number.isFinite) ||
			region.x < 0 || region.y < 0 || region.w <= 0 || region.h <= 0 ||
			region.x + region.w > atlas.width || region.y + region.h > atlas.height)
			throw new Error(`Invalid texture ${texture.atlas}/${texture.region}`);
		return {image: atlas.image, width: atlas.width, height: atlas.height, ...region};
	}

	static clearAll()
	{
		if (fx.clearListeners!=null) {
			fx.clearListeners();
			fx.clearListeners = null;
		}
		fx.context2d = null;
		fx.tweenQ = [];		
		fx.renderQ = [];
		for (var ch in fx.audioChannels) 
		{
			if (fx.audioChannels[ch].currentAudio) 
				fx.audioChannels[ch].currentAudio.pause();
			if (fx.audioChannels[ch].source)
			{
				try { fx.audioChannels[ch].source.stop(); } catch(e) {}
			}
		}
		for (var vidId in fx.videos) fx.videos[vidId].pause();	
		fx.audioChannels = {};
		fx.loadedImages = {};	// pictures where image obj is created  url -> Image instance
		fx.videos = {};			// videos where video obj is created  url -> Video instance
	}//endfunction

	/**
	 * Renders images and texts on the canvas
	 */
	static step()
	{
		let context = fx.context2d;

		if (context==null) 
		{
			console.log("fx.step() fx.context2d is null!");
			return; // no canvas to draw on
		}

		fx.hasTweensDo();

		for (var i=0; i<fx.renderQ.length; i++) {
			let o = fx.renderQ[i];
			if (o.visible==false) continue;	// skip non visible objects

			try {
				if (o.redraw!=null && typeof o.redraw == "function")
				{
					o.redraw();	// call step function if defined
				}

				// HTML items are drawn by HtmlOverlay (setup.js), never on the canvas.
				// Only advance sprite frames here so the DOM background can show the current frame.
				if (o.renderMode === "html")
				{
					if (o.frames != null) {
						if (o.currentFrame == null) o.currentFrame = 0;
						if (o.playSpeed == null) o.playSpeed = 1;
						if (o.targetFrame != null) {
							if (o.currentFrame < o.targetFrame) o.currentFrame = Math.min(o.targetFrame, o.currentFrame + o.playSpeed);
							else if (o.currentFrame > o.targetFrame) o.currentFrame = Math.max(o.targetFrame, o.currentFrame - o.playSpeed);
						}
						if (o.autoplay && (o.currentFrame < o.frames - 1 || o.loop)) {
							o.currentFrame = (o.currentFrame + o.playSpeed) % (o.frames + (o.emptyFrames || 0));
						}
					}
					continue;
				}

				var doClip = o.clip!=null && o.clip.x!=null && o.clip.y!=null && o.clip.w!=null && o.clip.h!=null;
				// ----- apply clipping if any
				if (doClip)
				{
					context.save();		// save context state before clipping, continual saving context causes memory leak
					context.beginPath();
					context.rect(o.clip.x, o.clip.y, o.clip.w, o.clip.h);
					context.clip();
				}

				var hasRotation = o.rx!=null && o.ry!=null && o.rot!=null	// has rotation
				if (hasRotation)
				{
					context.translate(o.rx,o.ry);
					context.rotate(Math.PI*o.rot/180);
					context.translate(-o.rx,-o.ry);
				}

				if (o.alpha!=null && o.alpha!=1)
					context.globalAlpha = o.alpha;

				// ----- render images
				if (o.image!=null && o.x!=null && o.y!=null)
				{
					let img = fx.loadedImages[o.image];
				
					if (o.w==null)  o.w = img.width;
					if (o.h==null)  o.h = img.height;

					if (o.sx!=null && o.sy!=null && o.sw!=null && o.sh!=null)	// has source image cropping
						context.drawImage(img, o.sx, o.sy, o.sw, o.sh, o.x, o.y, o.w, o.h);	// draw image cropped src rect to dest rect
					else if (o.frames!=null)	// has more than one frame
					{ // handle drawing of sprite sheets
						if (o.currentFrame==null) o.currentFrame = 0;
						if (o.emptyFrames==null)  o.emptyFrames = 0;
						if (o.playSpeed==null) o.playSpeed = 1;
						if (o.targetFrame!=null)	// if targetFrame is set, move towards it
						{
							if (o.currentFrame<o.targetFrame)
								o.currentFrame = Math.min(o.targetFrame, o.currentFrame+o.playSpeed);
							else if (o.currentFrame>o.targetFrame)
								o.currentFrame = Math.max(o.targetFrame, o.currentFrame-o.playSpeed);
						}
						if (o.autoplay && (o.currentFrame<o.frames-1 || o.loop))
						{
							fx.tweenQ.push(() => {return true;});  // ensure frame redraw
							o.currentFrame = (o.currentFrame+o.playSpeed)%(o.frames+o.emptyFrames);
						}
						context.drawImage(img, 0, Math.min(Math.round(o.currentFrame),o.frames-1)*img.naturalHeight/o.frames, img.naturalWidth, img.naturalHeight/o.frames, o.x, o.y, o.w, o.h);
					}
					else // ordinary draw
						context.drawImage(img, o.x, o.y, o.w, o.h);

					// ----- batch draw positions if any
					if (o.posns!=null)
						for (var j=0; j<o.posns.length; j++)
						{
							var p = o.posns[j];
							if (p.w==null)  p.w = img.width;
							if (p.h==null)  p.h = img.height;
							context.drawImage(img, p.x, p.y, p.w, p.h);
						}
				}

				if (o.video!=null && o.x!=null && o.y!=null && fx.videos[o.video].readyState>=2)
				{
					let vid = fx.videos[o.video];
					if (o.autoplay && vid.paused && !vid.ended)
						vid.play();
					else if (o.targetTime!=null && o.currentTime!=null) 
					{
						if (vid.paused) vid.currentTime = o.currentTime;
						var dt = (Date.now() - fx.lastRenderTime)/1000;
						if (o.currentTime<o.targetTime)
						{
							if (vid.paused) vid.play();
							o.currentTime = Math.min(o.targetTime, vid.currentTime + dt);
						}
						else if (o.currentTime>=o.targetTime)
						{
							if (!vid.paused) 
							{
								console.log("pausing video at target time");
								vid.pause();
							}
							o.currentTime = Math.max(o.targetTime, o.currentTime - dt);
							if (vid.currentTime!=o.currentTime) 
							{
								vid.currentTime = o.currentTime;
								if (o.currentTime==o.targetTime && o.onPause!=null) o.onPause();
							}
						}
					}

					if (o.w==null)  o.w = vid.videoWidth;
					if (o.h==null)  o.h = vid.videoHeight;
					context.drawImage(vid, o.x, o.y, o.w, o.h);
				}

				// ----- render path2D line if any
				if (o.path2D && o.strokeStyle && o.lineWidth)
				{
					context.strokeStyle = o.strokeStyle;
					context.lineWidth = o.lineWidth;
					context.stroke(o.path2D);
				}

				// ---- render path2D fill if any
				if (o.path2D && o.fillStyle)
				{
					context.fillStyle = o.fillStyle;
					context.beginPath();
					context.fill(o.path2D);
				}

				// ----- render texts
				if (o.text!=null)
				{ // draw text overlay if there is
					
					if (o.image!=null && o.fontStyle==null)
					{
						o.fontStyle = {font: Math.floor(o.h*0.8)+"px Arial", textAlign: "center", textBaseline: "middle"};
					}

					if (o.fontStyle!=null)
					{	// apply font styles data to context
						for (var prop in o.fontStyle) {
							context[prop] = o.fontStyle[prop];
						}
					}

					if (o.w!=null && o.h!=null)
					{
						var yoff = 0;
						if (o.fontStyle && o.fontStyle.textBaseline=="middle")
						{	// if textBaseline is middle tweak to center
							var tm = context.measureText(o.text);
							yoff = (tm.actualBoundingBoxAscent-tm.actualBoundingBoxDescent)/2;
						}
						context.fillText(o.text,o.x+o.w/2,o.y+o.h/2+yoff);
					}
					else
					{
						context.fillText(o.text,o.x,o.y);
					}
				}

				if (o.alpha!=null && o.alpha!=1)
					context.globalAlpha = 1;	// reset alpha

				if (doClip)
					context.restore();	

				if (hasRotation)	// reset transform
					context.setTransform(1, 0, 0, 1, 0, 0);
			} catch (e)
			{
			  console.log("Error:"+e+" unable to render image : -> "+JSON.stringify(o));
			}
		  }//endfor

		  fx.lastRenderTime = Date.now();
	}//endfunction
	
	/**
	 * Registers a click listener for the canvas and handles the logic for clicking, dragging, and rotating objects.
	 */
	static regClickListener()
	{
		var clickTarg = null;
		var overItm = null;

		var prevTouchDownT = 0;
		var prevTouchUpT = 0;

		function getPos(e)
		{
			const rect = fx.context2d.canvas.getBoundingClientRect();
			let clientX, clientY;

			// TOUCH START / MOVE
			if (e.touches && e.touches.length > 0) {
				clientX = e.touches[0].clientX;
				clientY = e.touches[0].clientY;
			}
			// TOUCH END → uses changedTouches
			else if (e.changedTouches && e.changedTouches.length > 0) {
				clientX = e.changedTouches[0].clientX;
				clientY = e.changedTouches[0].clientY;
			}
			// MOUSE EVENTS
			else {
				clientX = e.clientX;
				clientY = e.clientY;
			}

			// Correct coordinate scale between CSS size and canvas drawing size
			const scaleX = fx.context2d.canvas.width / rect.width;
			const scaleY = fx.context2d.canvas.height / rect.height;

			return {
				x: (clientX - rect.left) * scaleX,
				y: (clientY - rect.top) * scaleY
			};
		}
		
		function downHandler(e)
		{
			const pos = getPos(e);
			clickTarg = null;

			var now = Date.now();
				if (now - prevTouchDownT < 1000)
					return;		// hack to prevent mousedown causing double down events on touch
			if (e.type.startsWith("touch"))
				prevTouchDownT = now;
			
			//console.log("!!downHandler type:"+e.type+" ("+Math.round(pos.x)+","+Math.round(pos.y)+"). timelapsed:"+(now-prevTouchDownT)+"ms");

			for (var i=fx.renderQ.length-1; i>-1; i--)
			{
				var r = fx.renderQ[i];
				if (r && r.renderMode !== "html" && r.visible!==false && fx.pointInRect(pos.x, pos.y, r))
				{
					if (typeof r.onDown === "function")
						r.onDown({type:e.type, target:r, x:pos.x, y:pos.y});
					
					if (typeof r.onClick === "function" && clickTarg == null)
						clickTarg = r;
				}
			}
		}//endfunction

		function upHandler(e)
		{
			const pos = getPos(e);
			const upEvent = {type:e.type, x:pos.x, y:pos.y};
			const handledUp = [];
			
			var now = Date.now();
			if (now - prevTouchUpT < 1000)
				return;		// hack to prevent mouseup causing double up events on touch
			if (e.type.startsWith("touch"))
				prevTouchUpT = now;
			
			//console.log("!!upHandler type:"+e.type+" ("+Math.round(pos.x)+","+Math.round(pos.y)+"). timelapsed:"+(now-prevTouchDownT)+"ms");

			for (var i=fx.renderQ.length-1; i>-1; i--)
			{
				var r = fx.renderQ[i];
				if (r && r.renderMode !== "html" && r.visible!==false && fx.pointInRect(pos.x, pos.y, r))
				{
					if (typeof r.onUp === "function")
					{
						r.onUp({...upEvent, target:r});
						handledUp.push(r);
					}

					if (r === clickTarg)
					{
						r.onClick({...upEvent, target:r});
						clickTarg = null;
					}
				}
			}

			// Ensure dragged items receive onUp even when released outside their bounds.
			for (var i=fx.draggingRects.length-1; i>-1; i--)
			{
				let d = fx.draggingRects[i];
				if (!d || !d.rect) continue;
				let r = d.rect;
				if (handledUp.includes(r)) continue;
				if (typeof r.onUp === "function") r.onUp({...upEvent, target:r});
			}
		}//endfunction

		function moveHandler(e)
		{
			const pos = getPos(e);

			var i=fx.renderQ.length-1;
			for (; i>-1; i--) 
			{
				var r = fx.renderQ[i];
				if (r && r.renderMode !== "html" && r.visible!=false && fx.pointInRect(pos.x,pos.y,r))
				{
					if (r.onOver!=null && typeof r.onOver == "function")
						r.onOver({type:e.type, target:r, x:pos.x, y:pos.y});	// every move should trigger onOver
					if (r!=overItm)
					{
						if (overItm!=null && overItm.onOut!=null && typeof overItm.onOut == "function")
							overItm.onOut({type:e.type, target:overItm, x:pos.x, y:pos.y});
						overItm = r;
					}
					i=-2;	// end loop on first hit
				}
			}
			// didnt hit anything
			if (i==-1 && overItm!=null)
			{
				if(overItm.onOut!=null && typeof overItm.onOut == "function")
					overItm.onOut(e);
				overItm = null;
			}

			for (var i=0; i<fx.draggingRects.length; i++)
			{
				let r = fx.draggingRects[i];
				if (r!=null)
				{	// handle dragging of rect
					r.rect.x = r.ox + pos.x - r.mdx;
					r.rect.y = r.oy + pos.y - r.mdy;
					r.rect.rx = r.orx + pos.x - r.mdx;
					r.rect.ry = r.ory + pos.y - r.mdy;
				}
			}

			for (var i=0; i<fx.rotatingRects.length; i++)
			{
				let r = fx.rotatingRects[i];
				if (r!=null)
				{	// handle rotation dragging of rect
					var px = r.rect.rx - r.mdx;
					var py = r.rect.ry - r.mdy;
					var pl = Math.sqrt(px*px+py*py);
					px /= pl;
					py /= pl;
					var qx = r.rect.rx - pos.x;
					var qy = r.rect.ry - pos.y;
					var ql = Math.sqrt(qx*qx+qy*qy);
					qx /= ql;
					qy /= ql;
					var dw = Math.acos(px*qx + py*qy);	// angle between 2 vectors
					if (px*qy-qx*py<0) dw = -dw;
					console.log("rotating: dw:"+dw);
					r.rect.rot = r.orot + dw/Math.PI*180;
				}
			}
			//console.log("moveHandler  overItm:"+overItm);
		}//endfunction

		if (fx.context2d==null) fx.context2d = cModule.fExposeEventCanvas();
		fx.context2d.canvas.addEventListener("mousedown",downHandler);
		fx.context2d.canvas.addEventListener("mouseup",upHandler);
		fx.context2d.canvas.addEventListener("mousemove",moveHandler);
		fx.context2d.canvas.addEventListener("touchstart", downHandler, {passive:false});
		fx.context2d.canvas.addEventListener("touchend", upHandler, {passive:false});
		fx.context2d.canvas.addEventListener("touchmove", moveHandler, {passive:false});

		fx.clearListeners = function() {
			console.log("fx.clearListeners()");
			fx.context2d.canvas.removeEventListener("mousedown",downHandler);
			fx.context2d.canvas.removeEventListener("mouseup",upHandler);
			fx.context2d.canvas.removeEventListener("mousemove",moveHandler);
			fx.context2d.canvas.removeEventListener("touchstart", downHandler);
			fx.context2d.canvas.removeEventListener("touchend", upHandler);
			fx.context2d.canvas.removeEventListener("touchmove", moveHandler);
		}
	}//endfunction

	/**
	 * Checks if a point is inside a rotated rectangle.
	 *
	 * @param {number} x - The x-coordinate of the point.
	 * @param {number} y - The y-coordinate of the point.
	 * @param {Object} r - The rectangle object with properties `rot`, `rx`, `ry`, `x`, `y`, `w`, and `h`.
	 * @return {boolean} Returns `true` if the point is inside the rotated rectangle, `false` otherwise.
	 */
	static pointInRect(x,y,r)
	{
		if (r.rot!=null && r.rx!=null && r.ry!=null)
		{
			var I = [];
			var B = fx.rotatePointsAroundPivot([r.x,r.y, r.x+r.w,r.y, r.x+r.w,r.y+r.h, r.x,r.y+r.h],r.rx,r.ry,r.rot);
			var n = B.length;
			for (var i=0; i<n; i+=2)
			{
				var hit = fx.lineSegmentsIntersect(-1000,-1000,x+1000,y+1000, B[i],B[i+1],B[(i+2)%n]-B[i],B[(i+3)%n]-B[i+1]);
				if (hit!=null)
					I.push(hit);
			}
			//console.log("I.length = "+I.length);
			return I.length%2==1;	// odd number of intersections means point is in rect
		}
		else if (r.x<x && r.x+r.w>x && r.y<y && r.y+r.h>y)
			return true;
		else
			return false;
	}//endfunction

	/**
	 * A function to start dragging a rectangle.
	 * 
	 * @param {rect} rect - The rectangle to be dragged.
	 * @param {number} mdx - The initial mouse position x.
	 * @param {number} mdy - The initial mouse position y.
	 */
	static startDrag(rect,mdx,mdy)
	{
		//console.log("startDrag("+fx.printObj(rect)+","+mdx+","+mdy+")");
		fx.draggingRects.push({mdx:mdx, mdy:mdy, ox:rect.x, oy:rect.y, orx:rect.rx, ory:rect.ry, rect:rect});
	}//endfunction

	/**
	 * Stop dragging a rectangle.
	 * @param {rect} rect - The rectangle to stop dragging.
	 */
	static stopDrag(rect)
	{
		for (var i=fx.draggingRects.length-1; i>-1; i--)
			if (fx.draggingRects[i].rect==rect)
				fx.draggingRects.splice(i,1);
	}//endfunction
	
	/**
	 * A function to start rotation dragging a rectangle.
	 * 
	 * @param {rect} rect - The rectangle to be dragged.
	 * @param {number} mdx - The initial mouse position x.
	 * @param {number} mdy - The initial mouse position y.
	 */
	static startRotateDrag(rect,mdx,mdy)
	{
		console.log("startRotateDrag("+fx.printObj(rect)+","+mdx+","+mdy+")");
		if (rect.rot==null) rect.rot = 0;
		fx.rotatingRects.push({mdx:mdx, mdy:mdy, orot:rect.rot, rect:rect});
	}//endfunction

	/**
	 * Stop rotation dragging a rectangle.
	 * @param {rect} rect - The rectangle to stop dragging.
	 */
	static stopRotateDrag(rect)
	{
		for (var i=fx.rotatingRects.length-1; i>-1; i--)
			if (fx.rotatingRects[i].rect==rect)
				fx.rotatingRects.splice(i,1);
	}//endfunction

	/**
	 * Adds a rectangle to the rendering queue.
	 *
	 * @param {Object} rect - The rectangle to be added to the rendering queue.
	 * @param {string} [imgPath=""] - The path to the image associated with the rectangle. Defaults to an empty string.
	 */
	static addToRenderQ(rect,imgPath="",idx=-1)
	{
		if (rect==null) return;
		// Atlas textures become a normal image + source rect (sx, sy, sw, sh) for drawImage
		if (rect.texture != null)
		{
			if (rect.frames > 1) throw new Error("Texture regions cannot be combined with sprite frames");
			const texture = fx.resolveTexture(rect.texture);
			rect.image = texture.image;
			rect.sx = texture.x;
			rect.sy = texture.y;
			rect.sw = texture.w;
			rect.sh = texture.h;
		}
		if (rect.image!=null)
		{
			let url = rect.image;
			if (!Object.hasOwn(fx.loadedImages,url))	// load and cache image
			{
				fx.loadedImages[url] = new Image();
				fx.loadedImages[url].src = imgPath+url;
				fx.loadedImages[url].onload = function() {
					//console.log("image : "+url+" loaded");
				};
			}
		}

		if (rect.video!=null)
		{
			rect.duration = 0;
			let url = rect.video;
			var vid = null;
			if (!Object.hasOwn(fx.videos,url))	// load and cache video
			{
				vid = document.createElement("video");
				vid.src = imgPath+url;
				vid.load();
				vid.onloadeddata = function() {
					console.log("video : "+url+" loaded, duration="+vid.duration);
					rect.duration = vid.duration;
					if (rect.onloadeddata!=null)
						rect.onloadeddata();
				};
				fx.videos[url] = vid;
			}
			else
			{
				vid = fx.videos[url];
				if (vid.readyState>=2)
				{
					rect.duration = vid.duration;
					if (rect.onloadeddata!=null)
						rect.onloadeddata();
				}
			}
			vid.addEventListener('pause', function() {
				if (rect.onPause!=null)
					rect.onPause();
			});
		}

		if (fx.renderQ.indexOf(rect)!=-1)
			fx.renderQ.splice(fx.renderQ.indexOf(rect),1);
		if (idx>=0 && idx<=fx.renderQ.length)
			fx.renderQ.splice(idx,0,rect);	// add at specified index
		else
			fx.renderQ.push(rect);		// add as highest render
	}//endfunction

	static remFromRenderQ(rect)
	{
		if (fx.renderQ.indexOf(rect)!=-1) fx.renderQ.splice(fx.renderQ.indexOf(rect),1);
	}//endfunction

	static isInRenderQ(rect)
	{
		return fx.renderQ.indexOf(rect)!=-1;
	}//endfunction

	static renderQIndex(rect) { return fx.renderQ.indexOf(rect); }	// return index
	static renderQCount() { return fx.renderQ.length; }				// return count

	/**
	 * Preload images without adding them to render queue
	 * This allows images to be cached in the background for later use
	 * @param {Array} rects - Array of objects containing image property to preload
	 * @param {string} [imgPath=""] - The path prefix for images
	 */
	static preloadImages(rects, imgPath="")
	{
		if (!rects) return;
		
		// Handle both single objects and arrays
		const items = Array.isArray(rects) ? rects : [rects];
		
		for (let rect of items)
		{
			if (rect && rect.image!=null)
			{
				let url = rect.image;
				if (!Object.hasOwn(fx.loadedImages, url))	// load and cache image if not already loaded
				{
					fx.loadedImages[url] = new Image();
					fx.loadedImages[url].src = imgPath + url;
					fx.loadedImages[url].onload = function() {
						console.log("Preloaded image: " + url);
					};
				}
			}
		}
	}//endfunction

	/**
	 * Executes tweens function in the tween Q, returns if tweens functions are executed
	 */ 
	static hasTweensDo()
	{
		if (fx.tweenQ.length>0)
		{
			//console.log("hasTweensDo() : "+fx.tweenQ.length+" tweens to process");
			var i=fx.tweenQ.length-1;
			while (i>-1)
			{
				var fn = fx.tweenQ[i];
				if (fn())      // if return true
				{
					if (fx.tweenQ[i]==fn)
						fx.tweenQ.splice(i,1); // remove from Q
					else
					{ // something has modified the tweenQ
						var idx = fx.tweenQ.indexOf(fn);
						if (idx>-1)
							fx.tweenQ.splice(idx,1); // remove from Q
					}
				}
				i=Math.min(fx.tweenQ.length-1,i-1);	// in case more removed from Q
			}
			
			return true;
		}
		else
			return false;
	}//endfunction


	static rotatePointsAroundPivot(A,px,py,ang)
	{
		//console.log("rotatePointsAroundPivot("+A.join(",")+","+px+","+py+","+ang+")");
		ang = -ang*Math.PI/180;	// change to radians
		var R = [];
		for (var i=0; i<A.length; i+=2)
		{
			var dx = A[i]-px;
			var dy = A[i+1]-py;

			var cosA = Math.cos(ang);
			var sinA = Math.sin(ang);

			R.push(	dx*cosA+dy*sinA + px );	// rotated x 
			R.push( dy*cosA-dx*sinA + py );	// rotated y
		}
		return R;
	}//endfunction

	static doRotateToTween(rect,targAng,callbackFn=null,ttl=10,whileRotatingCallbackFn=null)
	{
		if (rect.rot==null) rect.rot=0;

		let ax = Math.sin(rect.rot*Math.PI/180);	// unit vector at current angle
		let ay = Math.cos(rect.rot*Math.PI/180);
		let bx = Math.sin(targAng*Math.PI/180);		// unit vector at target angle
		let by = Math.cos(targAng*Math.PI/180);

		var oRot = rect.rot;
		var turnAng = Math.acos(ax*bx+ay*by)/Math.PI*180;	// in radians
		if (ax*by-ay*bx>0)	turnAng*=-1;
		var t = ttl;

		let fn = () => {
			if (t<=0) 
			{
				rect.rot = oRot+turnAng;
				while (rect.rot<-180) rect.rot+=360;
				while (rect.rot>180) rect.rot-=360;	
				if (whileRotatingCallbackFn!=null) whileRotatingCallbackFn();
				if (callbackFn!=null) callbackFn();
				return true;
			}
			t--;
			var f = 1-t/ttl*t/ttl;
			rect.rot = oRot+turnAng*f;
			while (rect.rot<-180) rect.rot+=360;
			while (rect.rot>180) rect.rot-=360;
			if (whileRotatingCallbackFn!=null) whileRotatingCallbackFn();
			return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	static doFlipInTween(rect,callbackFn=null,ttl=10)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
	
		var t = ttl;
		rect.w = 0;
		
		let fn = () => {
			if (t<=0) 
			{
				if (callbackFn!=null) callbackFn();
				return true;
			}
			t--;
			var sc = Math.sin((1-t/ttl)*Math.PI/2);
			rect.w = rect.ow*sc;
			rect.x = rect.ox+(rect.ow - rect.w)/2;
			return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	static doFlipOutTween(rect,callbackFn=null,ttl=10)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
	
		var t = ttl;
	
		let fn = () => {
			if (t<=0) 
			{
				if (callbackFn!=null) callbackFn();
				return true;
			}
			t--;
			var sc = Math.sin(t/ttl*Math.PI/2);
			rect.w = rect.ow*sc;
			rect.x = rect.ox+(rect.ow-rect.w)/2;
			return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	static doHopToTween(rect,x,y,callbackFn=null,ttl=20)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);

		var t = ttl;

		let fn = () => {
			if (t<=0) 
			{
				if (callbackFn!=null) callbackFn();
				return true;
			}
			t--;
			var f = t/ttl;
			var sc = (1.0+Math.sin(Math.PI*f));
			rect.w = rect.ow*sc;
			rect.h = rect.oh*sc;
			rect.x = x*(1-f) + rect.ox*f;
			rect.y = y*(1-f) + rect.oy*f;
			return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	static doYHopInPlaceTween(rect,callbackFn=null,ttl=20)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);

		var t = ttl;

		let fn = () => {
			if (t<=0) 
			{
				if (callbackFn!=null) callbackFn();
				return true;
			}
			t--;
			var f = 1-t/ttl;
			var scf = Math.sin(2*Math.PI*f);
			rect.w = rect.ow*(1.0+0.2*scf);
			rect.h = rect.oh*(1.0-0.2*scf);
			rect.x = rect.ox-0.5*(rect.w-rect.ow);
			rect.y = rect.oy+(rect.oh-rect.h);
			if  (rect.h>rect.oh) rect.h += 0.5*(rect.oh-rect.h);	// hop in the air
			return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	/**
	 * 
	 */
	static doSlideInTween(rect,x1,y1,x2,y2,callBack=null)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
		rect.x = x1;
		rect.y = y1;

		let fn = () => {
			rect.x = (rect.x*3+x2)/4;    
			rect.y = (rect.y*3+y2)/4;

			if ((rect.x-x2)*(rect.x-x2)+(rect.y-y2)*(rect.y-y2)<1)
			{
				rect.x = x2;
				rect.y = y2;
				rect.ox = x2;	// override original values
				rect.oy = y2;
				if (callBack!=null) callBack();
				return true;
			}
			else 
			return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	/**
	 * do the floatinng bobbing animation
	 */
	static doFloatingTween(rect,callBack=null,n=Number.MAX_SAFE_INTEGER)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
		var a = 0; // current angle

		let fn = () => {
			n--;
			a+= Math.PI/100;
			rect.x = rect.ox+Math.sin(a)*10;    
			rect.y = rect.oy+Math.sin(a*0.4)*10;

			if (n<=0)
			{
				fx.rectValuesRestore(rect);
				if (callBack!=null) callBack();
				return true;
			}
			else 
				return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	/**
	 * create tween to do a flip animation on a given rectangle
	 */
	static doHFlipTween(rect,midCallBack=null,callBack=null,n=15)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
		var a = 0; // current angle
		var da = Math.PI/n;  // increment angle
		var n_2 = n/2;
		let fn = () => {
			n--;
			a+= da;
			var f = Math.sin(a);
			rect.x = rect.ox+f*rect.ow/2;
			rect.w = rect.ow-f*rect.ow;
			
			if (Math.round(n_2) == n)
			{
			if (midCallBack!=null)
				midCallBack();
			midCallBack = null;
			}
			if (n<=0)
			{
				fx.rectValuesRestore(rect);
				if (callBack!=null) callBack();
				return true;
			}
			else 
				return false;
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	/**
	 * do scaling tween on a rect object
	 */
	static doScaleTween(rect,targSc,callBack=null,n=15)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
		if (!("sc" in rect)) rect.sc = 1;
		var fn = () => {
			if (n<=0)
			{
				//fx.rectValuesRestore(rect);
				if (callBack!=null) callBack();
				return true;
			}
			else 
			{
				rect.sc = (rect.sc*2+targSc)/3;
				rect.w = Math.round(rect.ow*rect.sc);
				rect.h = Math.round(rect.oh*rect.sc);
				rect.x = Math.round(rect.ox+(rect.ow-rect.w)/2);
				rect.y = Math.round(rect.oy+(rect.oh-rect.h)/2);
				n--;
				return false;
			}
		}//
		n++;
		fn();

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	/**
	 * do the jiggly bounce on a rect object
	 */
	static doBounceTween(rect,callBack=null,n=10)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
		var a = 0; // current angle
		var da = Math.PI/n;  // increment angle
		var nn = n;
		var fn = () => {
			if (n<=0)
			{
				fx.rectValuesRestore(rect);
				if (callBack!=null) callBack();
				return true;
			}
			else 
			{
				n--;
				a+= da;
				rect.w = rect.ow*(Math.sin(a*6)*n/nn*0.2+1);
				rect.h = rect.oh*(Math.sin(a*4)*n/nn*0.2+1);
				rect.x = rect.ox+(rect.ow-rect.w)/2;
				rect.y = rect.oy+(rect.oh-rect.h)/2;
				return false;
			}
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunction

	/**
	 * Do a drop-in bounce effect on an item.
	 * The item is initially scaled up and moved to the center of its original position.
	 * Then it is linearly tweened to its original position, and finally given a bounce effect.
	 * @param {Object} item - The item to animate.
	 * @param {function} [callBack] - Optional callback function to be called when the animation has finished.
	 * @param {number} [n] - The number of frames to complete the animation in, defaults to 20.
	 */
	static doDropInBounceTween(item,callBack=null,n=20)
	{
		if (item==null) return;
		let finalPosn = {... item};
		item.w *= 3;
		item.h *= 3;
		item.x -= (item.w - finalPosn.w)/2;
		item.y -= (item.h - finalPosn.h)/2;
		fx.doLinearTweenTo(item, finalPosn, () => {
			fx.doBounceTween(item, callBack, n/2);
		}, n/2);
	}//endfunction
	
	/**
	 * 
	 * @param {*} rect 
	 * @param {*} targRect 
	 * @param {*} callBack 
	 * @param {*} n 
	 */
	static doLinearTweenTo(rect,targRect,callBack=null,n=10)
	{
		if (rect==null) return;
		fx.rectValuesBakup(rect);
		//console.log("doLinearTweenTo");
		var oRect = Object.assign({}, rect);	// original values
		var t = n;
		var fn = () => {
			if (t<=0)
			{
				for (var prop in targRect)
					rect["o"+prop] = targRect[prop];	// override original values
				if (callBack!=null) callBack();
				return true;
			}
			else 
			{
				t--;
				for (var prop in rect)
					if (targRect.hasOwnProperty(prop))
						if (!isNaN(oRect[prop]) && !isNaN(targRect[prop]))
							rect[prop] = oRect[prop]*t/n + targRect[prop]*(1-t/n);
				return false;
			}
		};

		fx._registerTweenToQ(rect,fn);
	}//endfunnction

	/**
	 * Tweens an object from its current position to a target position along a quadratic bezier arc.
	 * @param {Object} rect - The source object with x, y, w, h.
	 * @param {Object} targRect - The target position/size with x, y, w, h.
	 * @param {function} [callBack=null] - Optional callback invoked when tween completes.
	 * @param {number} [n=20] - Number of frames for the tween.
	 * @param {number} [arcHeight=150] - Perpendicular offset from the straight-line midpoint that controls the arc height.
	 */
	static doArcTweenTo(rect, targRect, callBack=null, n=20, arcHeight=150)
	{
		fx.rectValuesBakup(rect);
		var oRect = Object.assign({}, rect);	// snapshot of start values
		var t = n;

		// center positions of start and end
		var x0 = oRect.x + oRect.w / 2;
		var y0 = oRect.y + oRect.h / 2;
		var x2 = targRect.x + targRect.w / 2;
		var y2 = targRect.y + targRect.h / 2;

		// perpendicular direction from the midpoint (rotated 90° from the travel direction)
		var dx = x2 - x0;
		var dy = y2 - y0;
		var len = Math.sqrt(dx * dx + dy * dy) || 1;
		var perpX = -dy / len;
		var perpY =  dx / len;

		// quadratic bezier control point
		var cpX = (x0 + x2) / 2 + perpX * arcHeight;
		var cpY = (y0 + y2) / 2 + perpY * arcHeight;

		var fn = () => {
			if (t <= 0)
			{
				for (var prop in targRect)
					rect["o"+prop] = targRect[prop];	// override original values
				if (callBack != null) callBack();
				return true;
			}
			else
			{
				t--;
				var p = 1 - t / n;						// progress 0 → 1
				var q = 1 - p;

				// quadratic bezier position for the center
				var bx = q*q*x0 + 2*q*p*cpX + p*p*x2;
				var by = q*q*y0 + 2*q*p*cpY + p*p*y2;

				// linear interpolation for size
				rect.w = oRect.w + (targRect.w - oRect.w) * p;
				rect.h = oRect.h + (targRect.h - oRect.h) * p;
				rect.x = bx - rect.w / 2;
				rect.y = by - rect.h / 2;
				return false;
			}
		};

		fx._registerTweenToQ(rect, fn);
	}//endfunction

	/**
	 * Tweens an object from its current position to a target position along a projectile (ballistic) trajectory.
	 * Unlike doArcTweenTo, horizontal motion is purely linear and the parabolic offset is applied
	 * only on the Y axis, simulating gravity regardless of the travel angle.
	 * @param {Object} rect - The source object with x, y, w, h.
	 * @param {Object} targRect - The target position/size with x, y, w, h.
	 * @param {function} [callBack=null] - Optional callback invoked when tween completes.
	 * @param {number} [n=20] - Number of frames for the tween.
	 * @param {number} [arcHeight=150] - Peak height above the straight-line path (positive = upward on screen).
	 */
	static doProjectileTweenTo(rect, targRect, callBack=null, n=20, arcHeight=150)
	{
		fx.rectValuesBakup(rect);
		var oRect = Object.assign({}, rect);	// snapshot of start values
		var t = n;

		// center positions of start and end
		var x0 = oRect.x + oRect.w / 2;
		var y0 = oRect.y + oRect.h / 2;
		var x2 = targRect.x + targRect.w / 2;
		var y2 = targRect.y + targRect.h / 2;

		var fn = () => {
			if (t <= 0)
			{
				for (var prop in targRect)
					rect["o"+prop] = targRect[prop];	// override original values
				if (callBack != null) callBack();
				return true;
			}
			else
			{
				t--;
				var p = 1 - t / n;					// progress 0 → 1

				// horizontal: purely linear (no gravity on x)
				var bx = x0 + (x2 - x0) * p;
				// vertical: linear drift + upward parabolic arc (4*p*(1-p) peaks at 1.0 when p=0.5)
				var by = y0 + (y2 - y0) * p - arcHeight * 4 * p * (1 - p);

				// linear interpolation for size
				rect.w = oRect.w + (targRect.w - oRect.w) * p;
				rect.h = oRect.h + (targRect.h - oRect.h) * p;
				rect.x = bx - rect.w / 2;
				rect.y = by - rect.h / 2;
				if (targRect.rot!=null && oRect.rot!=null) {
					rect.rx = rect.x + rect.w / 2;	// update rotation pivot if needed
					rect.ry = rect.y + rect.h / 2;
					rect.rot = oRect.rot + (targRect.rot - oRect.rot) * p;	// optional rotation tween
				}
				return false;
			}
		};

		fx._registerTweenToQ(rect, fn);
	}//endfunction

	/**
	 * Delays a function call by a given number of frames.
	 * @param {number} delayFrames - The number of frames to delay the function call by.
	 * @param {function} callBack - The function to be called after the delay.
	 */
	static delayedCall(delayFrames,callBack)
	{
		var t = delayFrames;

		let fn = () => {
			if (t<=0)
			{
				if (callBack!=null) callBack();
				return true;
			}
			else 
			{
				t--;
				return false;
			}
		};

		fx.tweenQ.push(fn);
	}//endfunction

	/**
	 * 
	 * @param {rect} rect obj to apply tween to 
	 * @param {function} fn the tween function
	 */
	static _registerTweenToQ(rect,fn)
	{
		if (rect.tween!=null && fx.tweenQ.includes(rect.tween))
			fx.tweenQ[fx.tweenQ.indexOf(rect.tween)] = fn;    // replace previous tween applied to this rect
		else
			fx.tweenQ.push(fn);

		rect.tween = fn;
	}//endfunction

	/**
	 * 
	 * @param {rect} btnImg 
	 * @param {function} onClickFn 
	 */
	static makeAsButton(btnImg,onClickFn)
	{
		if (btnImg==null) return;
		btnImg.onOver = () => {btnImg.currentFrame = 1};
		btnImg.onOut = () => {if (btnImg.selected) btnImg.currentFrame = 2; else btnImg.currentFrame = 0};
		btnImg.onDown = () => {btnImg.currentFrame = 2};
		btnImg.onUp = () => {btnImg.currentFrame = 1};
		btnImg.onClick = () => {onClickFn(btnImg);}
		btnImg.currentFrame = 0;	// reset to default frame
		btnImg.select = () => {btnImg.selected = true; btnImg.currentFrame = 2};
		btnImg.deselect = () => {btnImg.selected = false; btnImg.currentFrame = 0};
	}//endfunction

	static unmakeButton(btnImg,currentframe=0)
	{
		if (btnImg==null) return;
		btnImg.onOver = null;
		btnImg.onOut = null;
		btnImg.onDown = null;
		btnImg.onUp = null;
		btnImg.onClick = null;
		btnImg.currentFrame = currentframe;	// reset to default frame
	}//endfunction

	static createStarburstFx(particleImg, trailImg, n, blastRadius, x, y, ux=0, uy=0, gx=0, gy=0, slow=0.97, ttl=60)
	{
		var duration = ttl; // frames to live
		var ia = blastRadius*(1-slow);	// circular burst initial velocity

		var P = [];

		for (let i = 0; i < n; i++) {
			let ang = Math.random() * 2 * Math.PI;
			let ivl = (Math.random()*0.6+0.4)*ia;

			var particle = Object.assign({},
			{	image:particleImg.image, 
				x: x, y: y, ox:x, oy:y, w:0, h:0, ow:particleImg.w, oh:particleImg.h,
				vx: ux + Math.cos(ang) * ivl, vy: uy + Math.sin(ang) * ivl, 
				rot:360*Math.random(),	
				vs:(Math.random()-0.5)*30	// spin velocity
			});
			fx.addToRenderQ(particle);
			P.push(particle);
		}//endfor

		var T = [];

		var stepFn = () => {
		
			var sc = Math.sin(ttl/duration*Math.PI);	// scale of particles
			for (let i = P.length-1; i>-1; i--) {
				let p = P[i];
				p.ox += p.vx;		// update position
				p.oy += p.vy;
				p.w = p.ow*sc;		// update size
				p.h = p.oh*sc;
				p.x = p.ox - p.w/2;	// update draw position
				p.y = p.oy - p.h/2;
				p.rx = p.ox;		// update global coord rotation pivot
				p.ry = p.oy;
				p.vx += gx;			// accel due to gravity
				p.vy += gy;
				p.vx *= slow;		// slow down p
				p.vy *= slow;
				p.rot += p.vs;		// flat spin 
				if (ttl>0)
				{
					T.push(Object.assign({}, trailImg, {x:p.ox, y:p.oy, ox:p.ox, oy:p.oy, ow:trailImg.w, oh:trailImg.h, ttl:10, duration:10}));
					fx.addToRenderQ(T[T.length-1]);
				}
			}//endfor

			for (let i = T.length-1; i>-1; i--) {
				let t = T[i];
				var sc = Math.sin(t.ttl/t.duration*Math.PI/2);	// scale of trail
				t.w = t.ow * sc;
				t.h = t.oh * sc;
				t.x = t.ox - t.w/2;
				t.y = t.oy - t.h/2;
				t.ttl--;
				if (t.ttl < 0) {
					fx.remFromRenderQ(t);
					T.splice(i, 1);
				}
			}//endfor

			if (ttl < 0) {
				if (T.length>0) return false;	// wait for trails to finish
				for (let i = 0; i < P.length; i++) {
					fx.remFromRenderQ(P[i]);
				}
				console.log("starburst done");
				return true;
			} else {
				ttl--;
			}
			return false;
		}//end stepFn
		fx.tweenQ.push(stepFn);
	}//endfunction

	static create2DConfettiFx(n, particleSize, blastRadius, x, y, ux=0, uy=0, gx=0, gy=0.1, slow=0.97, ttl=60)
	{
		function gen1pxImgUrl(fillStyle)
		{
			const canvas = document.createElement("canvas");
			canvas.width = 1;
			canvas.height = 1;

			const ctx = canvas.getContext("2d");
			ctx.fillStyle = fillStyle;
			ctx.fillRect(0, 0, 1, 1);

			return canvas.toDataURL("image/png");
		}//endfunction

		// generate colored image squares
		var ImgUrls = [gen1pxImgUrl("red"), gen1pxImgUrl("green"), gen1pxImgUrl("blue"), gen1pxImgUrl("yellow"), gen1pxImgUrl("orange"), gen1pxImgUrl("purple")];

		var ia = blastRadius*(1-slow);	// circular burst initial velocity

		var C = [];

		for (let i = 0; i < n; i++) {
			let ang = Math.random() * 2 * Math.PI;
			let ivl = Math.random()*ia;

			var confetti = {image:ImgUrls[i%ImgUrls.length], w:particleSize, ow:particleSize, h:particleSize,
				x: x, y: y, 
				vx: ux + Math.cos(ang) * ivl, vy: uy + Math.sin(ang) * ivl, 
				rot:360*Math.random(),
				flip:360*Math.random(),			
				vs:(Math.random()-0.5)*30,	// spin velocity
				vf:Math.random()*30};		// flip velocity
			fx.addToRenderQ(confetti);
			C.push(confetti);
		}

		var stepFn = () => {
			
			for (let i = 0; i < C.length; i++) {
				let p = C[i];
				p.w = p.ow * Math.abs(Math.sin(p.flip*Math.PI/180)); // flip effect
				p.flip += p.vf;		// flip rotate
				p.x += p.vx;		// update position
				p.y += p.vy;
				p.rx = p.x+p.w/2;	// update global coord rotation pivot
				p.ry = p.y+p.h/2;
				p.vx += gx;			// accel due to gravity
				p.vy += gy;
				p.vx *= slow;		// slow down p
				p.vy *= slow;
				p.rot += p.vs;		// flat spin 
			}
			if (ttl <= 0) {
				for (let i = 0; i < C.length; i++) {
					fx.remFromRenderQ(C[i]);
				}
				console.log("confetti done");
				return true;
			} else {
				ttl--;
			}
			return false;
		}//end stepFn
		fx.tweenQ.push(stepFn);
	}//endfunction

	/**
	 * 
	 * @param {[]} R 
	 * @param {imgRect} baseImg 
	 * @param {imgRect} btnImg 
	 * @param {*} onSelFn 
	 */
	static createDropDown(R,baseImg,btnImg,onSelFn)
	{
		if (baseImg.destroyFn!=null && typeof baseImg.destroyFn == "function")
			baseImg.destroyFn();

		var chosenItm = null;
		var SelBtns = [];
		var SelItms = [];
		btnImg.onClick = openFn;
		baseImg.onClick = openFn;
		
		// ----- default to first item in array R
		if (R.length>0)
			setChosenItm(0);

		function setChosenItm(idx)
		{
			console.log("setChosenItm("+idx+")");
			if (chosenItm!=null) fx.remFromRenderQ(chosenItm);
			chosenItm = {x:baseImg.x+3, y:baseImg.y+3, w:baseImg.w-6, h:baseImg.h-6, image:R[idx].image, text:R[idx].text, color:R[idx].color};
			fx.addToRenderQ(chosenItm);
		}//endfunction

		function regBtnFns(btn)
		{
			btn.onClick = () => {
				var idx = SelBtns.indexOf(btn);
				setChosenItm(idx);
				closeFn();
				onSelFn(idx);
			}
			btn.onOver = () => {
				btn.currentFrame = 1;
			} 
			btn.onOut = () => {
				btn.currentFrame = 0;
			} 
		}//endfunction

		function openFn() 
		{
			SelItms = [];
			SelBtns = [];
			for (var i=0; i<R.length; i++)
			{
				var btn = {x:baseImg.x, y:baseImg.y+(i+1)*baseImg.h, w:baseImg.w, h:baseImg.h, frames:baseImg.frames, image:baseImg.image};
				regBtnFns(btn);
				fx.addToRenderQ(btn);
				SelBtns.push(btn);

				var itm = {x:btn.x+3, y:btn.y+3, w:btn.w-6, h:btn.h-6, image:R[i].image, text:R[i].text};
				fx.addToRenderQ(itm);
				SelItms.push(itm);
			}

			baseImg.onClick = closeFn;
			btnImg.onClick = closeFn;
		}//endfunction

		function closeFn() 
		{
			for (var i=0; i<SelBtns.length; i++)
			{
				fx.remFromRenderQ(SelItms[i]);
				fx.remFromRenderQ(SelBtns[i]);
			}

			baseImg.onClick = openFn;
			btnImg.onClick = openFn;
		}//endfunction

		baseImg.destroyFn = () => {console.log("destroy DD"); fx.remFromRenderQ(chosenItm); closeFn();};
	}//endfunction

	/**
	 * 
	 */
	static rectValuesBakup(rect)
	{
		if (!("ox" in rect)) rect.ox = rect.x;
		if (!("oy" in rect)) rect.oy = rect.y;
		if (!("ow" in rect)) rect.ow = rect.w;
		if (!("oh" in rect)) rect.oh = rect.h;
		if (!("otext" in rect)) rect.otext = rect.text;
	}//endfunction

	/**
	 * 
	 */
	static rectValuesRestore(rect)
	{
		if ("ox" in rect) rect.x = rect.ox;
		if ("oy" in rect) rect.y = rect.oy;
		if ("ow" in rect) rect.w = rect.ow;
		if ("oh" in rect) rect.h = rect.oh;
		if ("otext" in rect) rect.text = rect.otext;
	}//endfunction

	/**
	 * draws a vector arrow from (x1,y1) to (x2,y2) with width w, and returns an object containing the Path2D and bounding box.
	 * @param {*} w 
	 * @param {*} x1 
	 * @param {*} y1 
	 * @param {*} x2 
	 * @param {*} y2 
	 * @param {*} fillStyle 
	 * @param {*} strokeStyle 
	 * @returns 
	 */
	static createVectorArrow(w,x1,y1,x2,y2,fillStyle="khaki",strokeStyle="black")
	{
		// Calculate direction vector from start to end
		let dx = x2 - x1;
		let dy = y2 - y1;
		let len = Math.sqrt(dx*dx + dy*dy);
		
		// Normalize direction vector
		let ux = dx / len;
		let uy = dy / len;
		
		// Perpendicular vector (rotated 90 degrees)
		let px = -uy;
		let py = ux;
		
		// Arrow head is equilateral triangle with base w
		// Height of equilateral triangle = base * sqrt(3) / 2
		let headHeight = w * Math.sqrt(3) / 2;
		
		// Base of triangle is headHeight back from tip (x2, y2)
		let baseX = x2 - ux * headHeight;
		let baseY = y2 - uy * headHeight;
		
		// Body rectangle has width w/3
		let bodyWidth = w / 3;
		
		// Calculate all vertices of the arrow to find bounding box
		let vertices = [
			[x1 - px * bodyWidth/2, y1 - py * bodyWidth/2],          // left side of body at origin
			[baseX - px * bodyWidth/2, baseY - py * bodyWidth/2],    // left side of body at base
			[baseX - px * w/2, baseY - py * w/2],                    // left corner of triangle base
			[x2, y2],                                                 // tip of arrow
			[baseX + px * w/2, baseY + py * w/2],                    // right corner of triangle base
			[baseX + px * bodyWidth/2, baseY + py * bodyWidth/2],    // right side of body at base
			[x1 + px * bodyWidth/2, y1 + py * bodyWidth/2]           // right side of body at origin
		];
		
		// Find bounding box
		let minX = Math.min(...vertices.map(v => v[0]));
		let maxX = Math.max(...vertices.map(v => v[0]));
		let minY = Math.min(...vertices.map(v => v[1]));
		let maxY = Math.max(...vertices.map(v => v[1]));
		
		// Create Path2D - draw as one continuous path
		let path = new Path2D();
		
		// Start at left side of body at origin
		path.moveTo(vertices[0][0], vertices[0][1]);
		
		// Draw through all vertices
		for (let i = 1; i < vertices.length; i++)
		{
			path.lineTo(vertices[i][0], vertices[i][1]);
		}
		
		// Close the path
		path.closePath();
		
		let o = {
			path2D: path,
			fillStyle: fillStyle,
			strokeStyle: strokeStyle,
			lineWidth: 2,
			x: minX,
			y: minY,
			w: maxX - minX,
			h: maxY - minY
		};
		
		return o;
	}//endfunction

	/**
	 * draws a connector line from (x1,y1) to (x2,y2) with circles at both ends, and returns an object containing the Path2D and bounding box.
	 * @param {*} w - width of the connector body
	 * @param {*} circleRadius - radius of circles at both ends
	 * @param {*} x1 - x coordinate of start point
	 * @param {*} y1 - y coordinate of start point
	 * @param {*} x2 - x coordinate of end point
	 * @param {*} y2 - y coordinate of end point
	 * @param {*} fillStyle - fill color
	 * @param {*} strokeStyle - stroke color
	 * @returns object with path2D, styles, and bounding box
	 */
	static createVectorConnector(w, circleRadius, x1, y1, x2, y2, fillStyle="khaki", strokeStyle="black")
	{
		// Calculate direction vector from start to end
		let dx = x2 - x1;
		let dy = y2 - y1;
		let len = Math.sqrt(dx*dx + dy*dy);
		
		// Normalize direction vector
		let ux = dx / len;
		let uy = dy / len;
		
		// Perpendicular vector (rotated 90 degrees)
		let px = -uy;
		let py = ux;
		
		// Body rectangle has width w
		let bodyWidth = w;
		
		// Calculate vertices of the connector body (rectangle)
		let vertices = [
			[x1 - px * bodyWidth/2, y1 - py * bodyWidth/2],  // left side at start
			[x2 - px * bodyWidth/2, y2 - py * bodyWidth/2],  // left side at end
			[x2 + px * bodyWidth/2, y2 + py * bodyWidth/2],  // right side at end
			[x1 + px * bodyWidth/2, y1 + py * bodyWidth/2]   // right side at start
		];
		
		// Create Path2D
		let path = new Path2D();
		
		// Draw rectangle body
		path.moveTo(vertices[0][0], vertices[0][1]);
		for (let i = 1; i < vertices.length; i++)
		{
			path.lineTo(vertices[i][0], vertices[i][1]);
		}
		path.closePath();
		
		// Draw circle at start point (x1, y1)
		path.moveTo(x1 + circleRadius, y1);
		path.arc(x1, y1, circleRadius, 0, 2 * Math.PI);
		
		// Draw circle at end point (x2, y2)
		path.moveTo(x2 + circleRadius, y2);
		path.arc(x2, y2, circleRadius, 0, 2 * Math.PI);
		
		// Find bounding box including circles
		let minX = Math.min(x1 - circleRadius, x2 - circleRadius, ...vertices.map(v => v[0]));
		let maxX = Math.max(x1 + circleRadius, x2 + circleRadius, ...vertices.map(v => v[0]));
		let minY = Math.min(y1 - circleRadius, y2 - circleRadius, ...vertices.map(v => v[1]));
		let maxY = Math.max(y1 + circleRadius, y2 + circleRadius, ...vertices.map(v => v[1]));
		
		let o = {
			path2D: path,
			fillStyle: fillStyle,
			strokeStyle: strokeStyle,
			lineWidth: 2,
			x: minX,
			y: minY,
			w: maxX - minX,
			h: maxY - minY
		};
		
		return o;
	}//endfunction

	/**
	 * Draws a sector of a circle on the canvas.
	 *
	 * @param {number} cx - The x-coordinate of the center of the circle.
	 * @param {number} cy - The y-coordinate of the center of the circle.
	 * @param {number} r - The radius of the circle.
	 * @param {number} startAngle - The starting angle of the sector in radians.
	 * @param {number} endAngle - The ending angle of the sector in radians.
	 * @param {string} [fillStyle="khaki"] - The fill style of the sector.
	 */
	static drawSector(cx, cy, r, startAngle, endAngle,fillStyle = "khaki")
	{
		fx.context2d.beginPath();
		fx.context2d.moveTo(cx, cy);
		fx.context2d.arc(cx, cy, r, startAngle, endAngle);
		fx.context2d.closePath();
		fx.context2d.fillStyle = fillStyle;
		fx.context2d.fill();
	}//endfunction

	static drawShape(A)
	{
		//console.log("drawShape("+A.join(",")+")");
		fx.context2d.strokeStyle = "black";
		fx.context2d.beginPath();
		for (var i=0; i<A.length; i+=2) 
		{
			if (i==0)
				fx.context2d.moveTo(A[i], A[i+1]);
			else
				fx.context2d.lineTo(A[i], A[i+1]);
		}
		fx.context2d.closePath();
		fx.context2d.stroke();
	}//endfunction

	/**
	 * Arranges n rectangles centered to a target point in a grid with specified spacing.
	 *
	 * @param {number} n - The number of rectangles to arrange.
	 * @param {number} w - The width of each rectangle.
	 * @param {number} h - The height of each rectangle.
	 * @param {number} targCols - The target number of columns for arrangement.
	 * @param {number} [spacing=0] - The spacing between each rectangle.
	 * @param {number} [cx=0] - The x-coordinate of the center point.
	 * @param {number} [cy=0] - The y-coordinate of the center point.
	 * @returns {Array} An array of rectangle objects with properties x, y, w, and h.
	 */
	static hArrangeCenteredTo(n,w,h,targCols,spacing=0,cx=0,cy=0)
	{
		var cols = Math.min(n,targCols);
		var rows = Math.ceil(n/targCols);
		var offX = cx - 0.5*(cols*w + (cols-1)*spacing);
		var offY = cy - 0.5*(rows*h + (rows-1)*spacing);

		return fx.hArrange(n,w,h,cols,spacing,offX,offY);
	}//endfunction

	/**
	 * arrange n rectangles horizontally in rows and columns
	 * @param {*} n - number of rectangles
	 * @param {*} w - width of each rectangle
	 * @param {*} h - height of each rectangle
	 * @param {*} cols - number of columns
	 * @param {*} spacing - horizontal spacing between rectangles
	 * @param {*} offX - x offset of top left corner
	 * @param {*} offY - y offset of top left corner
	 * @returns [{x,y,w,h},...] - an array of rectangle objects
	 */
	static hArrange(n,w,h,cols,spacing=0,offX=0,offY=0)
	{
		var R = [];
		for (var i=0; i<n; i++)
		{
			R.push({x:(i%cols)*(w+spacing)+offX, 
					y:Math.floor(i/cols)*(h+spacing)+offY,
					w:w,
					h:h});
		}
		return R;
	}//endfunction

	/**
	 * center img to given rect
	 * @param {rect} img 
	 * @param {rect} rect 
	 */
	static centerImgToRect(img,rect)
	{
		img.x = rect.x + (rect.w-img.w)/2;
		img.y = rect.y + (rect.h-img.h)/2;
	}//endfunction

	static lineSegmentsIntersect(px1,py1,vx1,vy1, px2,py2,vx2,vy2)
	{
		//console.log("lineSegmentsIntersect("+px1+","+py1+","+vx1+","+vy1+","+px2+","+py2+","+vx2+","+vy2+")");
		//https://stackoverflow.com/questions/563198/how-do-you-detect-where-two-line-segments-intersect
		//u = (q − p) x r / (r x s) =>
		//k1 = (px1-px2)*vy2-(py1-py2)*vx2 / (vx1*vy2-vy1*vx2);

		var rxs = vx1*vy2-vy1*vx2;
		if (rxs==0) return null;	// lines are parrallel
		var k1 = ((px2-px1)*vy2-(py2-py1)*vx2)/rxs;
		if (k1<0 || k1>1) return null;	// lines are not intersecting

		var k2 = ((px1-px2)*vy1-(py1-py2)*vx1)/(vx2*vy1-vy2*vx1);
		if (k2<0 || k2>1) return null;	// lines are not intersecting

		return {x:px1+k1*vx1, y:py1+k1*vy1};
	}//endfunction
	
	/**
	 * Initialize the Web Audio API context (needed for iOS Safari).
	 * Should be called on user interaction (touch/click) to unlock audio on iOS.
	 */
	static initAudioContext()
	{
		if (!fx.audioContext)
		{
			try {
				// Create AudioContext with webkit prefix for older iOS
				const AudioContext = window.AudioContext || window.webkitAudioContext;
				fx.audioContext = new AudioContext();
				console.log("AudioContext initialized, state: " + fx.audioContext.state);
				
				// Resume context if suspended (required on iOS)
				if (fx.audioContext.state === 'suspended')
				{
					fx.audioContext.resume().then(() => {
						console.log("AudioContext resumed");
					});
				}
			}
			catch (e)
			{
				console.log("Web Audio API not supported: " + e);
				fx.audioContext = null;
			}
		}
		return fx.audioContext;
	}//endfunction

	/**
	 * Play an audio object and pause any currently playing audio in the given channel.
	 * Uses Web Audio API for better iOS Safari compatibility and multi-audio support.
	 * @param {string} audioUrl - The url of the audio object to play.
	 * @param {function} [onEnd] - Optional callback function to be called when the audio has finished playing.
	 * If the audio fails to play, the callback function will be called with the error as the argument.
	 * @param {string} [channelId] - Optional channel id, default "0".
	 */
	static playAudio(audioUrl,onEnd=null,channelId="0") {
		console.log("fx.playAudio: " + audioUrl);
		
		// Initialize audio context if needed
		if (!fx.audioContext)
		{
			fx.initAudioContext();
		}
		
		// Setup channel if it doesn't exist
		if (!fx.audioChannels[channelId]) fx.audioChannels[channelId] = {};
		let channel = fx.audioChannels[channelId];
		
		// Stop any currently playing audio in this channel
		if (channel.source) 
		{
			try {
				channel.source.stop();
			} catch(e) {
				// Source may already be stopped
			}
			channel.source = null;
		}
		
		// Fallback: stop HTML5 Audio if present
		if (channel.currentAudio) 
		{
			if (channel.currentAudioCallback)
				channel.currentAudio.removeEventListener('ended', channel.currentAudioCallback);
			channel.currentAudio.pause();
		}
		
		// Trigger previous callback
		if (channel.currentAudioCallback) channel.currentAudioCallback();
		channel.currentAudio = null;
		channel.currentAudioCallback = null;
		
		if (audioUrl != null)
		{
			// Detect iOS devices (iPhone, iPad, iPod)
			const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || 
						  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
			
			// Use HTML5 Audio for non-iOS devices
			if (!isIOS)
			{
				console.log("Non-iOS device detected, using HTML5 Audio");
				fx._playAudioHTML5(audioUrl, channel, onEnd, channelId);
			}
			// Try Web Audio API for iOS (better compatibility)
			else if (fx.audioContext)
			{
				// Resume context if suspended (iOS requirement)
				if (fx.audioContext.state === 'suspended')
				{
					fx.audioContext.resume();
				}
				
				// Check if buffer is cached
				if (fx.audioBuffers[audioUrl])
				{
					fx._playAudioBuffer(fx.audioBuffers[audioUrl], channel, audioUrl, onEnd, channelId);
				}
				else
				{
					// Load and decode audio
					fetch(audioUrl)
						.then(response => response.arrayBuffer())
						.then(arrayBuffer => fx.audioContext.decodeAudioData(arrayBuffer))
						.then(audioBuffer => {
							// Cache the decoded buffer
							fx.audioBuffers[audioUrl] = audioBuffer;
							fx._playAudioBuffer(audioBuffer, channel, audioUrl, onEnd, channelId);
						})
						.catch(error => {
							console.log("Error loading audio with Web Audio API: " + error);
							// Fallback to HTML5 Audio
							fx._playAudioHTML5(audioUrl, channel, onEnd, channelId);
						});
				}
			}
			else
			{
				// Fallback to HTML5 Audio if Web Audio API not available
				fx._playAudioHTML5(audioUrl, channel, onEnd, channelId);
			}
		}
		else
		{
			console.log("audioUrl is null, callback!");
			if(onEnd) onEnd();
		}
	}//endfunction

	static setAudioChannelVolume(channelId, volume) {
		if (!fx.audioChannels[channelId]) fx.audioChannels[channelId] = {};
		const channel = fx.audioChannels[channelId];
		channel.volume = Math.max(0, Math.min(1, volume));

		if (channel.currentAudio) channel.currentAudio.volume = channel.volume;
		if (channel.gainNode) channel.gainNode.gain.value = channel.volume;
	}//endfunction

	/**
	 * Internal function to play an audio buffer using Web Audio API
	 */
	static _playAudioBuffer(audioBuffer, channel, audioUrl, onEnd, channelId)
	{
		try {
			const source = fx.audioContext.createBufferSource();
			const gainNode = fx.audioContext.createGain();
			source.buffer = audioBuffer;
			gainNode.gain.value = channel.volume ?? 1;
			source.connect(gainNode);
			gainNode.connect(fx.audioContext.destination);
			
			// Setup callback
			channel.currentAudioCallback = () => {
				console.log("channel " + channelId + ":" + audioUrl + " audio callback (Web Audio)");
				channel.currentAudioCallback = null;
				channel.source = null;
				if(onEnd) onEnd();
			};
			
			source.onended = channel.currentAudioCallback;
			channel.source = source;
			channel.gainNode = gainNode;
			source.start(0);
			
			console.log("Playing audio with Web Audio API: " + audioUrl);
		}
		catch(error)
		{
			console.log("Error playing audio buffer: " + error);
			if(onEnd) onEnd();
		}
	}//endfunction

	/**
	 * Internal fallback function to play audio using HTML5 Audio element
	 */
	static _playAudioHTML5(audioUrl, channel, onEnd, channelId)
	{
		channel.currentAudio = new Audio(audioUrl);
		channel.currentAudio.volume = channel.volume ?? 1;
		channel.currentAudioCallback = () => {
			console.log("channel " + channelId + ":" + audioUrl + " audio callback (HTML5)");
			channel.currentAudioCallback = null;
			if(onEnd) onEnd();
		};
		channel.currentAudio.addEventListener('ended', channel.currentAudioCallback);
		channel.currentAudio.play().catch((e) => {
			console.log("error playing audio: " + e);
			channel.currentAudioCallback = null;
			if(onEnd) onEnd();
		});
	}//endfunction

	/**
	 * @param {object} o 
	 * @returns string listing obj properties
	 */
	static printObj(o)
	{
		var s = "{";
		for(var propName in o) 
		{
			if (typeof o[propName]==="function")
				s+= propName+":function, "
			else
				s+= propName+":"+o[propName]+", "
		}
		if (s.length>1) s=s.slice(0,s.length-2);
		return s+"}";
	}//endfunction

	/**
	 * @param {int} v 
	 * @param {int} n 
	 * @returns string with 0s padded at front to make length n
	 */
		static pad0(v,n)
		{
			v = v+"";
			while (v.length<n)
				v = "0"+v;
			return v;
		}//endfunction
}//endclass