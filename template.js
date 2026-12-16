
// Global variables for drag-and-drop
var dropAreas = [];
var arrows = [];
// Home (selection-screen) rect for each spill beaker, restored each time it's reselected so the
// steps-panel tween below always starts from the same place regardless of prior playthroughs.
var beakerHomeRects = {};
var selectedSpill = null;
var techniqueOriginalPositions = {};

// Timer variables
var timerStartTime = 0;
var timerDuration = 0;
var timerActive = false;
var timerPauseStartTime = 0;  // When timer was paused
var timerTotalPausedDuration = 0;  // Total time spent paused

// Track completed spills
var completedSpills = new Set();
var spillSelectionHomeRects = {};

// Audio variables
var currentBgm = null; // Track currently playing BGM
var bgmMuted = false;

// Substance button and beaker display variables
var substanceButtons = [];
var substanceConnectors = []; // Connectors from buttons to beaker
var beakerDisplayImage = null;
var selectedSubstanceButton = null; // Track currently selected substance button
var spillSelectionActive = false;
var spillTransitionActive = false;
var selectionRevealActive = false;
var incorrectAttempts = 0;
var failureIsTimeout = false;
var failureHintVideo = null;
var processVideo = null;
var activeSequencePlaceholderCloseAction = null;
var successfulSequenceIndex = -1;
var stepReminderLastActivityTime = 0;
var stepReminderVisual = null;

const STEP_REMINDER_INTERVAL = 10000;

// Instructions panel (spill selection screen) - each panel image gets its own clip rect
// sized to the image, tweening the clip height slides it into/out of view
var instructionsSelectionItems = ["instructionsPanelPre"];
var instructionsPostSelectionItems = ["instructionsPanelPost"];
var instructionsSeparationItems = ["instructionsPanelSeparation"];
var instructionsPanelItems = [...instructionsSelectionItems, ...instructionsPostSelectionItems, ...instructionsSeparationItems];
var instructionsClips = {};
var instructionsPanelExpanded = false;
var instructionsContentMode = "selection";
var instructionsPanelTransitioning = false;

// Learning objectives panel - same clip-tween reveal approach as the instructions panel
var learningObjectivesClip = null;

/**
 * The panel image currently in use (depends on whether a spill has been selected)
 */
function activeInstructionsPanelName() {
    if (instructionsContentMode === "separation") return instructionsSeparationItems[0];
    if (instructionsContentMode === "selected") return instructionsPostSelectionItems[0];
    return instructionsSelectionItems[0];
}//endfunction

function updateInstructionsPanelContent(fadeIn=false, syncClip=true) {
    const modeToItems = {
        selection: instructionsSelectionItems,
        selected: instructionsPostSelectionItems,
        separation: instructionsSeparationItems
    };
    const activeItems = modeToItems[instructionsContentMode] || instructionsSelectionItems;
    const inactiveItems = instructionsPanelItems.filter(name => !activeItems.includes(name));

    inactiveItems.forEach(name => {
        const item = gScene.get(name);
        if (item) {
            item.visible = false;
            item.alpha = 0;
        }
        if (instructionsClips[name]) instructionsClips[name].h = 0;
    });
    activeItems.forEach(name => {
        const item = gScene.get(name);
        if (!item) return;
        item.visible = true;
        item.alpha = fadeIn ? 0 : 1;
        if (fadeIn) fx.doLinearTweenTo(item, {alpha: 1}, null, 12);
        // the panel being swapped in must adopt the current expanded/retracted state
        if (syncClip && instructionsClips[name]) instructionsClips[name].h = instructionsPanelExpanded ? item.h : 0;
    });
}//endfunction

function setInstructionsContentMode(mode, fadeIn=false) {
    instructionsContentMode = mode;
    updateInstructionsPanelContent(fadeIn);
}//endfunction

function bringGuidanceToFront() {
    instructionsPanelItems.concat(["pbInstructions", "techniquesDetails", "pbTechniquesDetailsClose", "techniquesSummary", "pbTechniquesSummaryClose"]).forEach(name => {
        const item = gScene.get(name);
        if (item && item.visible) fx.addToRenderQ(item);
    });
}//endfunction

function isSeparationInstructionBlockingCardInput() {
    return instructionsContentMode === "separation" && (instructionsPanelExpanded || instructionsPanelTransitioning);
}//endfunction

function resetInstructionsAnimationState() {
    instructionsPanelTransitioning = false;
    Object.values(instructionsClips).forEach(clip => cancelTween(clip));
}//endfunction

function cacheSpillSelectionHomeRects() {
    ["spill1", "spill2", "spill3"].forEach(name => {
        const spill = gScene.get(name);
        if (!spill) return;
        spillSelectionHomeRects[name] = {x: spill.x, y: spill.y, w: spill.w, h: spill.h};
    });
}//endfunction

function restoreSpillSelectionGraphic(spillName) {
    const spill = gScene.get(spillName);
    const homeRect = spillSelectionHomeRects[spillName];
    if (!spill || !homeRect) return;

    cancelTween(spill);
    Object.assign(spill, homeRect);
    spill.alpha = 0;
    spill.visible = false;
    spill.currentFrame = 0;
    spill.isOver = false;
    delete spill.rot;
    delete spill.rx;
    delete spill.ry;
    delete spill.hoverCenterX;
    delete spill.hoverCenterY;
}//endfunction

function revealSpillsStaggered(spillNames, delayStepFrames=6, fadeFrames=12) {
    selectionRevealActive = spillNames.length > 0;

    spillNames.forEach((name, index) => {
        const spill = gScene.get(name);
        if (!spill) return;
        spill.visible = false;
        spill.alpha = 0;

        fx.delayedCall(index * delayStepFrames, () => {
            spill.visible = true;
            fx.doLinearTweenTo(spill, {alpha: 1}, null, fadeFrames);
        });
    });

    if (spillNames.length > 0) {
        const totalFrames = (spillNames.length - 1) * delayStepFrames + fadeFrames;
        fx.delayedCall(totalFrames, () => {
            selectionRevealActive = false;
        });
    }
}//endfunction

/**
 * Conveniently create a rounded rectangle Path2D
 */
function createRoundedRectPath(x, y, w, h, radius = 10) {
    const path = new Path2D();
    path.moveTo(x + radius, y);
    path.lineTo(x + w - radius, y);
    path.quadraticCurveTo(x + w, y, x + w, y + radius);
    path.lineTo(x + w, y + h - radius);
    path.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    path.lineTo(x + radius, y + h);
    path.quadraticCurveTo(x, y + h, x, y + h - radius);
    path.lineTo(x, y + radius);
    path.quadraticCurveTo(x, y, x + radius, y);
    path.closePath();
    return path;
}//endfunction

/**
 * Show or hide the Learning Objectives Panel, sliding it open/closed via its clip
 * @param {boolean} show - True to show, false to hide
 * @param {boolean} [immediate] - True to skip the animation
 */
function showLearningObjectivesPanel(show, immediate=false) {
    const panel = gScene.get("learningObjectivesPanel");
    const pbBegin = gScene.get("pbBegin");
    if (!panel || !learningObjectivesClip) return;
    
    if (show) {
        panel.visible = true;
        if (pbBegin) pbBegin.visible = true;
    }
    
    if (immediate) {
        learningObjectivesClip.h = show ? panel.h : 0;
        if (!show) {
            panel.visible = false;
            if (pbBegin) pbBegin.visible = false;
        }
        return;
    }
    
    fx.doLinearTweenTo(learningObjectivesClip, {h: show ? panel.h : 0}, () => {
        if (!show) {
            panel.visible = false;
            if (pbBegin) pbBegin.visible = false;
        }
    }, 12);
}//endfunction

/**
 * Attach a clip rectangle matching the learning objectives panel image so it can be
 * revealed/hidden by tweening the clip height.
 */
function initLearningObjectivesPanel() {
    const panel = gScene.get("learningObjectivesPanel");
    if (!panel) return;
    learningObjectivesClip = {x: panel.x, y: panel.y, w: panel.w, h: 0};
    panel.clip = learningObjectivesClip;
}//endfunction

function cancelTween(item) {
    if (!item || !item.tween) return;
    const tweenIndex = fx.tweenQ.indexOf(item.tween);
    if (tweenIndex >= 0) fx.tweenQ.splice(tweenIndex, 1);
    item.tween = null;
}//endfunction

/**
 * Attach a clip rectangle matching each instructions panel image so it can be
 * revealed/hidden by tweening the clip height.
 */
function initInstructionsPanel() {
    instructionsPanelItems.forEach(name => {
        const o = gScene.get(name);
        if (!o) return;
        instructionsClips[name] = {x: o.x, y: o.y, w: o.w, h: 0};
        o.clip = instructionsClips[name];
    });
    updateInstructionsPanelContent();
}//endfunction

/**
 * Show or hide the mode-specific Instructions button.
 * @param {boolean} show - True to show, false to hide (also retracts the panel)
 */
function showHideInstructionsButton(show) {
    const button = gScene.get("pbInstructions");
    if (button) button.visible = show;
    if (!show && instructionsPanelExpanded) toggleInstructionsPanel(false);
}//endfunction

/**
 * Slide the instructions panel down from / up into the middle of the Instructions button
 * @param {boolean} expand - True to extend the panel, false to retract it
 * @param {boolean} [immediate] - True to skip the animation
 */
function toggleInstructionsPanel(expand) {
    const panelName = activeInstructionsPanelName();
    const panel = gScene.get(panelName);
    const clip = instructionsClips[panelName];
    if (!panel || !clip) return;
    
    instructionsPanelExpanded = expand;
    
    // keep the unused panel's clip retracted so it never peeks out
    instructionsPanelItems.forEach(name => {
        if (name !== panelName && instructionsClips[name]) instructionsClips[name].h = 0;
    });
    
    updateInstructionsPanelContent(expand, false);
    if (expand) {
        showSceneItems(["pbInstructions"]);
        bringGuidanceToFront();
    } else if (instructionsContentMode === "separation") {
        hideSceneItems(["pbInstructions"]);
    }
    instructionsPanelTransitioning = true;
    fx.doLinearTweenTo(clip, {h: expand ? panel.h : 0}, () => {
        instructionsPanelTransitioning = false;
        if (!expand) {
            hideSceneItems(instructionsPanelItems);
            if (instructionsContentMode === "separation") {
                
            } else {
                const pbInstructions = gScene.get("pbInstructions");
                if (!pbInstructions) return;

                // Keep the toggle visible in selected-spill CTA page; only hide it outside
                // selection/detail flows where instructions are not meant to be shown.
                if (instructionsContentMode === "selected") {
                    pbInstructions.visible = true;
                    fx.addToRenderQ(pbInstructions);
                } else if (!spillSelectionActive) {
                    pbInstructions.visible = false;
                }
            }
        }
    }, 12);
}//endfunction

/**
 * Play looping background music
 * @param {string} audioPath - Path to the audio file
 */function playBgm(audioPath) {
    currentBgm = audioPath;
    fx.setAudioChannelVolume("bgmChannel", bgmMuted ? 0 : gCustom.bgmVolume);
    fx.playAudio(audioPath, () => {
        if (currentBgm!=null && currentBgm === audioPath) 
            playBgm(audioPath); // Loop the BGM
    }, "bgmChannel");
}//endfunction

/**
 * Play a sound effect
 * @param {string} audioPath - Path to the audio file
 */
function playSfx(audioPath) {
    fx.playAudio(audioPath, null, "sfxChannel");
}//endfunction

/**
 * Show or hide the substance property panel with substance information
 * @param {boolean} show - True to show, false to hide
 * @param {string} substanceId - ID of the substance to display (required if show=true)
 */
function showSubstancePropertyPanel(show, substanceId=null) {
    const panel = gScene.get("substancePropertyPanel");
    const image = gScene.get("substancePropertyImage");
    const title = gScene.get("substancePropertyTitle");
    const lines = [1, 2, 3, 4].map(index => gScene.get(`substancePropertyLine${index}`));
    
    if (show && substanceId) {
        const substance = gCustom.substances[substanceId];
        if (substance) {
            if (image) {
                image.image = substance.image;
                image.visible = Boolean(substance.image);
            }

            // Set the title to the substance name
            if (title) {
                title.text = substance.name;
                title.visible = true;
            }
            
            lines.forEach((line, index) => {
                if (!line) return;
                line.text = substance.texts[index] || "";
                line.visible = Boolean(substance.texts[index]);
            });
            
            // Show the panel
            if (panel) {
                panel.visible = true;
                panel.onClick = () => {
                    if (selectedSubstanceButton) selectedSubstanceButton.deselect();
                    selectedSubstanceButton = null;
                    substanceConnectors.forEach(conn => conn.fillStyle = "#666666");
                    showSubstancePropertyPanel(false);
                };
                fx.addToRenderQ(panel);
            }
            if (image && image.visible) fx.addToRenderQ(image);
            if (title) fx.addToRenderQ(title);
            lines.forEach(line => {
                if (line && line.visible) fx.addToRenderQ(line);
            });
        }
    } else {
        // Hide all elements
        if (panel) panel.visible = false;
        if (image) image.visible = false;
        if (title) title.visible = false;
        lines.forEach(line => {
            if (line) line.visible = false;
        });
    }
}//endfunction

/**
 * Show or hide the techniques summary with drop-in/out animation
 * @param {boolean} show - True to show (drop in from above), false to hide (move up out of screen)
 */
function showHideTechniquesSummary(show, context = null) {
    const techniquesSummary = gScene.get("techniquesSummary");
    const closeButton = gScene.get("pbTechniquesSummaryClose");
    if (!techniquesSummary) return;
    
    if (show) {
        techniquesSummaryContext = context;
        fx.addToRenderQ(techniquesSummary);
        // Drop in from above
        techniquesSummary.visible = true;
        techniquesSummary.y = -900; // Start above screen
        fx.doLinearTweenTo(techniquesSummary, {y: 90}, () => {
            if (closeButton) {
                closeButton.visible = true;
                fx.addToRenderQ(closeButton);
            }
        }, 15); // Drop to visible position
    } else {
        if (closeButton) closeButton.visible = false;
        // Move up out of screen
        fx.doLinearTweenTo(techniquesSummary, {y: -900}, () => {
            techniquesSummary.visible = false;
        }, 15);
    }
}//endfunction

function showHideTechniquesDetails(show) {
    const techniquesDetails = gScene.get("techniquesDetails");
    const closeButton = gScene.get("pbTechniquesDetailsClose");
    if (!techniquesDetails) return;

    const detailsFinalY = gStage.h - techniquesDetails.h - 10;
    const detailsHiddenY = gStage.h;

    if (show) {
        techniquesSummaryContext = "activity";
        fx.addToRenderQ(techniquesDetails);
        techniquesDetails.visible = true;
        techniquesDetails.y = detailsHiddenY;
        fx.doLinearTweenTo(techniquesDetails, {y: detailsFinalY}, () => {
            fx.addToRenderQ(techniquesDetails);
            if (closeButton) {
                closeButton.visible = true;
                fx.addToRenderQ(closeButton);
            }
        }, 15);
    } else {
        if (closeButton) closeButton.visible = false;
        fx.doLinearTweenTo(techniquesDetails, {y: detailsHiddenY}, () => {
            techniquesDetails.visible = false;
        }, 15);
    }
}//endfunction

/**
 * Create substance buttons for the selected spill
 * @param {Array} substances - Array of substance IDs
 * @param {number} beakerX - X position of the beaker image
 * @param {number} beakerY - Y position of the beaker image
 * @param {function} [onComplete] - Called after all buttons and connectors are revealed
 */
function createSubstanceButtons(substances, beakerX, beakerY, onComplete=null) {
    console.log(`Creating substance buttons for: ${substances.join(', ')}`);
    // Clear existing substance buttons and connectors
    substanceButtons.forEach(btn => fx.remFromRenderQ(btn));
    substanceButtons = [];
    substanceConnectors.forEach(conn => fx.remFromRenderQ(conn));
    substanceConnectors = [];
    
    const btnTemplate = gCustom.substanceButton;
    const spacing = 6;
    const offsetX = beakerX - btnTemplate.w - 80; // Position to the left of beaker
    const beakerHeight = 220; // Height of beaker image
    const totalButtons = substances.length;
    // Centre the button column vertically against the beaker
    const columnHeight = totalButtons * btnTemplate.h + (totalButtons - 1) * spacing;
    const startY = beakerY + (beakerHeight - columnHeight) / 2;
    
    substances.forEach((substanceId, index) => {
        const substance = gCustom.substances[substanceId];
        if (!substance) return;
        
        const yPos = startY + (index * (btnTemplate.h + spacing));
        
        const btn = {
            ...btnTemplate, // Spread the template properties
            name: `substanceBtn_${substanceId}`,
            x: offsetX,
            y: yPos,
            text: substance.name,
            substanceId: substanceId,
            visible: true,
            alpha: 0,    
        };
        fx.makeAsButton(btn,() => {
            console.log(`Substance button clicked: ${btn.substanceId}`);
            
                if (selectedSubstanceButton)
                selectedSubstanceButton.deselect(); // Normal frame
                
            // Reset all connectors back to their default color before applying the new selection
            substanceConnectors.forEach(conn => conn.fillStyle = "#666666");
            
            // If clicking the same button, deselect it
            if (selectedSubstanceButton === btn) {
                showSubstancePropertyPanel(false);
                selectedSubstanceButton = null;
            } else {
                // Select this button
                btn.select(); // Selected frame
                selectedSubstanceButton = btn;
                substanceConnectors[index].fillStyle = "#90ee90"; // Highlight connector in light green
                showSubstancePropertyPanel(true, btn.substanceId);
            }
        });
        fx.addToRenderQ(btn);
        substanceButtons.push(btn);
        
        // Create connector from button to beaker
        const buttonCenterX = offsetX + btnTemplate.w + 10; // 10px to the right of button
        const buttonCenterY = yPos + btnTemplate.h / 2;
        const beakerCenterX = beakerX - 10; // 10px to the left of beaker
        const beakerBaseCenterY = beakerY + beakerHeight / 2;
        
        // Distribute connector endpoints vertically (1/4 of button height range)
        const distributionHeight = beakerHeight/2*totalButtons/5; // Distribute within half the beaker height
        const distributionStart = beakerBaseCenterY - distributionHeight / 2;
        let beakerEndY;
        if (totalButtons === 1) {
            beakerEndY = beakerBaseCenterY;
        } else {
            beakerEndY = distributionStart + (index / (totalButtons - 1)) * distributionHeight;
        }
        
        const connector = fx.createVectorConnector(
            3,  // line width
            6,  // circle radius
            buttonCenterX, buttonCenterY,  // from button
            beakerCenterX, beakerEndY,  // to beaker (distributed vertically)
            "#666666",  // fill color (light gray)
            "#000000"   // stroke color (darker gray)
        );
        connector.alpha = 0;
        connector.visible = true;
        
        fx.addToRenderQ(connector); 
        substanceConnectors.push(connector);
    });
    
    const fadeInSubstancePair = index => {
        if (index >= substanceButtons.length) {
            if (onComplete) onComplete();
            return;
        }
        fx.doLinearTweenTo(substanceButtons[index], {alpha: 1}, () => {
            fx.doLinearTweenTo(substanceConnectors[index], {alpha: 1}, () => {
                fadeInSubstancePair(index + 1);
            }, 5);
        }, 5);
    };
    fadeInSubstancePair(0);
}//endfunction

/**
 * Clear substance buttons from the render queue
 */
function clearSubstanceButtons() {
    substanceButtons.forEach(btn => fx.remFromRenderQ(btn));
    substanceButtons = [];
    substanceConnectors.forEach(conn => fx.remFromRenderQ(conn));
    substanceConnectors = [];
    selectedSubstanceButton = null;
    showSubstancePropertyPanel(false);
}//endfunction

function hideSubstanceLabels() {
    substanceButtons.forEach(btn => {
        btn.visible = false;
    });
    substanceConnectors.forEach(conn => {
        conn.visible = false;
    });
    showSubstancePropertyPanel(false);
}//endfunction

function showHideSeparationInstructionsToggle(show) {
    const button = gScene.get("pbInstructions");
    if (button) button.visible = show;
}//endfunction

function restoreSeparationUI() {
    showSceneItems(["techniquesPanel", "techniquesPanelTitle", "btnDistillation", "btnEvaporation", "btnFiltration", "btnMagneticAttraction", "pbApply", "btnTechniquesHelp", "pbTechniquesInstructions"]);
    substanceButtons.forEach(btn => {btn.visible = true;});
    substanceConnectors.forEach(conn => {conn.visible = true;});
}//endfunction

function setFailureAction(watchVideo) {
    const button = gScene.get("pbFailureOk");
    if (!button) return;

    button.text = watchVideo ? "Show Hint" : "OK";
    button.x = watchVideo ? 740 : 810;
    button.w = watchVideo ? 440 : 300;
}//endfunction

function isImageMediaPath(mediaPath) {
    return /\.(png|jpe?g|webp|gif)$/i.test(mediaPath || "");
}//endfunction

function showSequencePlaceholderImage(imagePath, closeAction) {
    const image = gScene.get("sequencePlaceholderImage");
    const closeButton = gScene.get("pbSequencePlaceholderClose");
    if (!image || !closeButton) {
        if (closeAction) closeAction();
        return;
    }

    image.image = imagePath;
    image.visible = true;
    image.alpha = 1;
    image.onClick = () => {};
    closeButton.visible = true;
    activeSequencePlaceholderCloseAction = closeAction || null;

    fx.addToRenderQ(image);
    fx.addToRenderQ(closeButton);
}//endfunction

function closeSequencePlaceholderImage() {
    const image = gScene.get("sequencePlaceholderImage");
    const closeButton = gScene.get("pbSequencePlaceholderClose");
    const closeAction = activeSequencePlaceholderCloseAction;

    if (image) image.visible = false;
    if (closeButton) closeButton.visible = false;
    activeSequencePlaceholderCloseAction = null;

    if (closeAction) closeAction();
}//endfunction

function playFailureHintVideo() {
    const spillData = gCustom.spills[selectedSpill];
    const mediaPath = spillData && spillData.hintVideo;
    if (!mediaPath) {
        restoreSeparationUI();
        return;
    }

    if (isImageMediaPath(mediaPath)) {
        showSequencePlaceholderImage(mediaPath, () => {
            failureHintVideo = null;
            restoreSeparationUI();
        });
        return;
    }

    failureHintVideo = {video: mediaPath, x: 0, y: 0, w: 1920, h: 1080, autoplay: true};
    const hint = failureHintVideo;
    fx.addToRenderQ(hint);

    const videoElement = fx.videos[mediaPath];
    if (!videoElement) {
        console.error("Unable to load hint video:", mediaPath);
        fx.remFromRenderQ(hint);
        failureHintVideo = null;
        restoreSeparationUI();
        return;
    }

    const finishHint = () => {
        if (failureHintVideo !== hint) return;
        hint.autoplay = false;
        videoElement.removeEventListener('ended', finishHint);
        videoElement.pause();
        fx.remFromRenderQ(hint);
        failureHintVideo = null;
        restoreSeparationUI();
    };
    hint.onClick = finishHint;
    videoElement.addEventListener('ended', finishHint, { once: true });
    videoElement.currentTime = 0;
    videoElement.play().catch(error => console.error("Unable to play hint video:", error));
}//endfunction

function playSuccessfulProcessVideo() {
    const spillData = gCustom.spills[selectedSpill];
    const mediaPath = spillData && spillData.sequenceVideos && spillData.sequenceVideos[successfulSequenceIndex];
    if (!mediaPath) {
        //showSceneItems(["successPanel", "successTitle", "successMessage", "pbReturn", "pbViewProcess"]);
        return;
    }

    const successPanel = gScene.get("successPanel");
    // HTML overlays render above the canvas process image/video, so hide the
    // visible result overlays now and restore them when the process view closes.
    const successOverlays = ["successTitle", "successMessage", "pbReturn", "pbViewProcess"]
        .map(name => gScene.get(name)).filter(item => item && item.renderMode === "html" && item.visible);
    successOverlays.forEach(item => item.visible = false);
    const restoreSuccessOverlays = () => {
        if (successPanel && successPanel.visible) successOverlays.forEach(item => item.visible = true);
    };

    if (isImageMediaPath(mediaPath)) {
        showSequencePlaceholderImage(mediaPath, restoreSuccessOverlays);
        return;
    }

    //hideSceneItems(["successPanel", "successTitle", "successMessage", "pbReturn", "pbViewProcess"]);
    processVideo = {video: mediaPath, x: 0, y: 0, w: 1920, h: 1080, autoplay: true};
    const process = processVideo;
    fx.addToRenderQ(process);

    const videoElement = fx.videos[mediaPath];
    if (!videoElement) {
        console.error("Unable to load process video:", mediaPath);
        fx.remFromRenderQ(process);
        processVideo = null;
        restoreSuccessOverlays();
        //showSceneItems(["successPanel", "successTitle", "successMessage", "pbReturn", "pbViewProcess"]);
        return;
    }

    const finishProcess = () => {
        if (processVideo !== process) return;
        process.autoplay = false;
        videoElement.removeEventListener('ended', finishProcess);
        videoElement.pause();
        fx.remFromRenderQ(process);
        processVideo = null;
        restoreSuccessOverlays();
        //showSceneItems(["successPanel", "successTitle", "successMessage", "pbReturn", "pbViewProcess"]);
    };
    process.onClick = finishProcess;
    videoElement.addEventListener('ended', finishProcess, { once: true });
    videoElement.currentTime = 0;
    videoElement.play().catch(error => console.error("Unable to play process video:", error));
}//endfunction

/**
 * Tween the spill beaker (with its substance buttons and connectors) from its selection-screen
 * position into a slot in the separation steps panel, where a placeholder beaker image used to sit.
 * Connector lines are pre-baked Path2D shapes, so they're translated frame-by-frame instead of
 * being tweened via x/y like ordinary rects.
 * @param {number} targetX
 * @param {number} targetY
 * @param {number} targetW
 * @param {number} targetH
 */
function moveBeakerAssemblyToStepsPanel(targetX, targetY, targetW, targetH) {
    if (!beakerDisplayImage) return;
    
    const dx = targetX - beakerDisplayImage.x;
    const dy = targetY - beakerDisplayImage.y;
    
    fx.doLinearTweenTo(beakerDisplayImage, {x: targetX, y: targetY, w: targetW, h: targetH}, null, 20);
    
    substanceButtons.forEach(btn => {
        fx.doLinearTweenTo(btn, {x: btn.x + dx, y: btn.y + dy}, null, 20);
    });
    
    const originalPaths = substanceConnectors.map(conn => conn.path2D);
    const n = 20;
    let t = 0;
    fx.tweenQ.push(() => {
        t++;
        const p = Math.min(t / n, 1);
        const translation = new DOMMatrix().translate(dx * p, dy * p);
        substanceConnectors.forEach((conn, index) => {
            const translated = new Path2D();
            translated.addPath(originalPaths[index], translation);
            conn.path2D = translated;
        });
        return p >= 1;
    });
}//endfunction

/**
 * Return the first empty drop area from left to right.
 */
function getFirstEmptyDropArea() {
    for (let i = 0; i < dropAreas.length; i++) {
        if (!dropAreas[i].occupant && dropAreas[i].visible !== false) return dropAreas[i];
    }
    return null;
}//endfunction

/**
 * Stop and clean up the current reminder shake visual.
 */
function stopStepReminderShake() {
    if (!stepReminderVisual) return;

    cancelTween(stepReminderVisual);
    fx.remFromRenderQ(stepReminderVisual);
    if (stepReminderVisual.reminderOwner) stepReminderVisual.reminderOwner.alpha = 1;
    stepReminderVisual = null;
}//endfunction

/**
 * Reset reminder timer and clear any active reminder visual.
 */
function resetStepReminder() {
    stepReminderLastActivityTime = Date.now();
    stopStepReminderShake();
}//endfunction

/**
 * Keep existing call sites: activity that can change first-empty step should reset reminder timing.
 */
function updateDropAreaShakeTarget() {
    const firstEmpty = getFirstEmptyDropArea();
    if (!firstEmpty) {
        stepReminderLastActivityTime = Date.now();
        stopStepReminderShake();
        return;
    }
    resetStepReminder();
}//endfunction

/**
 * Trigger a one-shot shake animation on the first empty step.
 */
function shakeFirstEmptyStep() {
    const dropArea = getFirstEmptyDropArea();
    if (!dropArea || stepReminderVisual) return;

    stepReminderLastActivityTime = Date.now();

    const visual = {...dropArea, reminderOwner: dropArea, pointerEvents: false};
    const origin = {x: dropArea.x, y: dropArea.y, w: dropArea.w, h: dropArea.h};
    const centerX = origin.x + origin.w / 2;
    const centerY = origin.y + origin.h / 2;
    visual.strokeStyle = "#f39c12";
    visual.lineWidth = 7;
    visual.rx = centerX;
    visual.ry = centerY;
    visual.rot = 0;
    visual.path2D = createRoundedRectPath(visual.x, visual.y, visual.w, visual.h, visual.cornerRadius || 15);
    stepReminderVisual = visual;
    dropArea.alpha = 0;
    fx.addToRenderQ(visual);

    const totalFrames = 24;
    let frame = 0;
    const shakeTween = () => {
        frame++;
        const progress = Math.min(1, frame / totalFrames);
        const envelope = Math.sin(Math.PI * progress);
        const oscillation = Math.sin(progress * Math.PI * 6);
        const scale = 1 + envelope * 0.035;

        visual.w = origin.w * scale;
        visual.h = origin.h * scale;
        visual.x = centerX - visual.w / 2 + oscillation * envelope * 16;
        visual.y = centerY - visual.h / 2;
        visual.rot = oscillation * envelope * 3;
        visual.lineWidth = 4 + envelope * 5;
        visual.path2D = createRoundedRectPath(visual.x, visual.y, visual.w, visual.h, visual.cornerRadius || 15);
        if (progress < 1) return false;

        dropArea.alpha = 1;
        fx.remFromRenderQ(visual);
        stepReminderVisual = null;
        return true;
    };
    fx._registerTweenToQ(visual, shakeTween);
}//endfunction

/**
 * Remove a drop card together with its HTML label/icon overlays and end any
 * drag pass-through state, so no stale DOM is left after a reset.
 */
function removeDropArea(area) {
    fx.remFromRenderQ(area);
    if (area.overlayLabel) fx.remFromRenderQ(area.overlayLabel);
    if (area.overlayIcon) fx.remFromRenderQ(area.overlayIcon);
    setTechniqueDragging(false);
}//endfunction

function setTechniqueDragging(dragging) {
    document.body.classList.toggle('dragging-technique', dragging);
    setupInstance.htmlOverlay.container.classList.toggle('input-suspended', dragging);
}//endfunction

/**
 * Create drop areas and arrows for the separation steps
 */
function createDropAreas(spillId) {
    // Clear existing drop areas and arrows
    dropAreas.forEach(removeDropArea);
    arrows.forEach(arrow => fx.remFromRenderQ(arrow));
    dropAreas = [];
    arrows = [];
    
    // Find the spill data
    const spillData = gCustom.spills[spillId];
    if (!spillData) return;
    
    const techniqueCount = spillData.techniqueCount;
    const stepsPanel = gScene.get("stepsPanel");
    const dropTemplate = gCustom.dropArea;
    
    var dropAreaIdx = fx.renderQIndex(gScene.get("techniquesPanel")) || 0;
    
    // Calculate dimensions
    const dropWidth = dropTemplate.w;
    const dropHeight = dropTemplate.h;
    const arrowWidth = 40;
    const spacing = 30;
    
    stopStepReminderShake();

    var G = []; // the group to align horrizontally

    // Reserve the first slot for the spill beaker, which tweens in from the selection screen
    const beakerSlot = {w: dropWidth, h: dropHeight};
    G.push(beakerSlot);

    // Create drop areas
    for (let i = 0; i < techniqueCount; i++)
    {
        const dropArea = {...dropTemplate};
        G.push(dropArea);
        dropAreas.push(dropArea);
    }
    
    // Calculate total group width
    const totalGroupWidth = (dropWidth * G.length) + (arrowWidth * (G.length - 1)) + (spacing * (G.length - 1));
    
    // Leave room for the instructions and substance labels on the left, and Apply on the right.
    const beakerMinX = stepsPanel.x + 300 + gCustom.substanceButton.w + 80;
    const groupRight = gScene.get("pbApply").x - 20;
    const groupOffsetX = beakerMinX + (groupRight - beakerMinX - totalGroupWidth) / 2;
    const groupOffsetY = stepsPanel.y + (stepsPanel.h - dropHeight) / 2;
    
    var currentX = 0;
    
    // arrange the drop areas and create the arrows
    for (let i = 0; i < G.length; i++) {
       var itm = G[i];
        itm.x = groupOffsetX + currentX;
        itm.y = groupOffsetY;
        if (itm === beakerSlot) {
            moveBeakerAssemblyToStepsPanel(itm.x, itm.y, itm.w, itm.h);
        } else {
            if (itm.text) itm.text += ` ${i}`;
            itm.overlayLabel = {
                name: `dropAreaLabel${i}`, className: 'drop-area-label', renderMode: 'html',
                text: itm.text, x: itm.x + itm.w / 2, y: itm.y + itm.h * 0.72,
                fontStyle: itm.fontStyle
            };
            if (gCustom.dropAreaIcon) {
                itm.overlayIcon = {
                    ...gCustom.dropAreaIcon, name: `dropAreaIcon${i}`, className: 'drop-area-icon',
                    renderMode: 'html', ariaHidden: true, pointerEvents: false
                };
            }
            delete itm.text;
            itm.path2D = createRoundedRectPath(itm.x, itm.y, itm.w, itm.h, itm.cornerRadius || 15);
            itm.occupant = null;
            fx.addToRenderQ(itm, "", dropAreaIdx);
            if (itm.overlayIcon) fx.addToRenderQ(itm.overlayIcon);
            fx.addToRenderQ(itm.overlayLabel);
        }
        
        currentX += dropWidth;
        
        // Create arrow between drop areas
        if (i < G.length - 1) {
            const arrowStartX = groupOffsetX + currentX + 10;
            const arrowEndX = groupOffsetX + currentX + arrowWidth + spacing - 10;
            const arrowY = groupOffsetY + dropHeight / 2;
            const arrow = fx.createVectorArrow(30, arrowStartX, arrowY, arrowEndX, arrowY, "#3498db", "#2c3e50");
            arrow.visible = true;
            fx.addToRenderQ(arrow);
            arrows.push(arrow);
            
            currentX += arrowWidth + spacing;
        }
    }

    resetStepReminder();
}//endfunction

/**
 * Give scene items the same random hover tilt used by the technique buttons
 * @param {string[]} itemNames - Names of the scene items
 */
function addHoverTilt(itemNames) {
    itemNames.forEach(name => {
        const itm = gScene.get(name);
        if (!itm) return;
        const isSpillItem = (name === "spill1" || name === "spill2" || name === "spill3");
        itm.onOver = () => {
            if (isSpillItem && (!spillSelectionActive || spillTransitionActive)) return;
            if (!isSpillItem && isSeparationInstructionBlockingCardInput()) return;
            if (itm.isDragging) {
                updateDropAreaShakeTarget();
                return;
            }
            if (itm.isOver) return;
            console.log(`over item: ${name} x,y,w,h: ${Math.round(itm.x)},${Math.round(itm.y)},${Math.round(itm.w)},${Math.round(itm.h)} cx,cy: ${Math.round(itm.x + itm.w / 2)},${Math.round(itm.y + itm.h / 2)}`);
            itm.isOver = true;
            if (!itm.oow) itm.oow = itm.w;
            if (!itm.ooh) itm.ooh = itm.h;
            if (itm.hoverCenterX == null) itm.hoverCenterX = itm.x + itm.w / 2;
            if (itm.hoverCenterY == null) itm.hoverCenterY = itm.y + itm.h / 2;
            itm.rx = itm.hoverCenterX;
            itm.ry = itm.hoverCenterY;
            itm.rot = 0;
            fx.addToRenderQ(itm);   // bring to front
            fx.doLinearTweenTo(itm, {rot: (Math.round(Math.random()) * 2 - 1) * 5, w: itm.oow * 1.1, h: itm.ooh * 1.1, x: itm.hoverCenterX - itm.oow * 1.1 / 2, y: itm.hoverCenterY - itm.ooh * 1.1 / 2}, null, 5);
        };
        itm.onOut = () => {
            if (isSpillItem && spillTransitionActive) return;
            itm.isOver = false;
            if (itm.isDragging || itm.rot == null) return;
            console.log(`out item: ${name} x,y,w,h: ${Math.round(itm.x)},${Math.round(itm.y)},${Math.round(itm.w)},${Math.round(itm.h)} cx,cy: ${Math.round(itm.x + itm.w / 2)},${Math.round(itm.y + itm.h / 2)}`);
            fx.doLinearTweenTo(itm, {rot: 0, w: itm.oow, h: itm.ooh, x: itm.hoverCenterX - itm.oow / 2, y: itm.hoverCenterY - itm.ooh / 2}, () => {
                if (!itm.isOver) {
                    delete itm.hoverCenterX;
                    delete itm.hoverCenterY;
                }
            }, 5);
        };
    });
}//endfunction

/**
 * Setup drag and drop for technique buttons
 */
function setupDragAndDrop() {
    const techniqueButtons = ["btnDistillation", "btnEvaporation", "btnFiltration", "btnMagneticAttraction"];
    
    addHoverTilt(techniqueButtons);
    // Store original positions
    techniqueButtons.forEach(btnName => {
        const btn = gScene.get(btnName);
        if (btn) {
            techniqueOriginalPositions[btnName] = {x: btn.x, y: btn.y};
            // Add drag handlers
            
            btn.onDown = (e) => {
                if (isSeparationInstructionBlockingCardInput()) return;
                setTechniqueDragging(true);
                window.addEventListener(e.type === 'touchstart' ? 'touchend' : 'mouseup', () => {
                    setTechniqueDragging(false);
                }, {once: true});
                fx.addToRenderQ(btn); // Bring to front
                if (!btn.oow) btn.oow = btn.w;
                if (!btn.ooh) btn.ooh = btn.h;
                btn.oox = btn.x;
                btn.ooy = btn.y;
                delete btn.rot; // force clear off any rotation
                delete btn.rx;
                delete btn.ry;
                delete btn.hoverCenterX;
                delete btn.hoverCenterY;
                fx.doLinearTweenTo(btn, {w: btn.oow * 1.1, h: btn.ooh * 1.1, x: btn.oox - (btn.oow * (1.1 - 1)) / 2, y: btn.ooy - (btn.ooh * (1.1 - 1)) / 2}, () => {
                      fx.addToRenderQ(btn); // Bring to front
                    fx.startDrag(btn, e.x, e.y);
                },4);
                btn.isDragging = true;
                updateDropAreaShakeTarget();
            };
            
            btn.onUp = (e) => {
                if (!btn.isDragging) return;
                setTechniqueDragging(false);
                fx.stopDrag(btn);
                // Check if dropped on a drop area
                let droppedOnArea = null;
                for (let area of dropAreas) {
                    if (fx.pointInRect(btn.x + btn.w/2, btn.y + btn.h/2, area)) {
                        droppedOnArea = area;
                        break;
                    }
                }
                
                if (droppedOnArea) {
                    // If area is occupied, return occupant to original position
                    if (droppedOnArea.occupant) {
                        const occupant = droppedOnArea.occupant;
                        const origPos = techniqueOriginalPositions[occupant.name];
                        fx.doLinearTweenTo(occupant, {x: origPos.x, y: origPos.y, w:occupant.oow, h:occupant.ooh}, null, 10);
                        
                        // Remove occupant from any previous drop area
                        dropAreas.forEach(area => {
                            if (area.occupant === occupant) area.occupant = null;
                        });
                    }
                    
                    // Remove btn from any previous drop area
                    dropAreas.forEach(area => {
                        if (area.occupant === btn) area.occupant = null;
                    });
                    
                    // Position button in the drop area
                    const targetX = droppedOnArea.x + (droppedOnArea.w - btn.oow) / 2;
                    const targetY = droppedOnArea.y + (droppedOnArea.h - btn.ooh) / 2;
                    fx.doLinearTweenTo(btn, {x: targetX, y: targetY, w:btn.oow, h:btn.ooh}, () => {btn.isDragging = false;}, 10);
                    
                    // Mark area as occupied
                    droppedOnArea.occupant = btn;
                    
                    // Check if all drop areas are filled
                    checkAllDropAreasFilled();
                    updateDropAreaShakeTarget();
                } else {
                    // If dragged out of a step and released elsewhere, clear previous occupancy.
                    dropAreas.forEach(area => {
                        if (area.occupant === btn) area.occupant = null;
                    });

                    // Return to original position if not dropped on area
                    const origPos = techniqueOriginalPositions[btnName];
                    fx.doLinearTweenTo(btn, {x: origPos.x, y: origPos.y, w:btn.oow, h:btn.ooh}, () => {btn.isDragging = false;}, 10);
                    
                    // Check if all drop areas are filled
                    checkAllDropAreasFilled();
                    updateDropAreaShakeTarget();
                }
            };
        }
    });
}//endfunction

/**
 * Check if all drop areas are filled and enable/disable pbApply
 */
function checkAllDropAreasFilled() {
    const allFilled = dropAreas.every(area => area.occupant !== null);
    const pbApply = gScene.get("pbApply");
    if (pbApply) {
        // Frame 0 = enabled, frame 1 = disabled
        pbApply.frame = allFilled ? 0 : 1;
    }
}//endfunction

/**
 * Get the current technique sequence from drop areas
 */
function getCurrentSequence() {
    const sequence = [];
    dropAreas.forEach(area => {
        if (area.occupant) {
            const btnName = area.occupant.name;
            // Convert button name to technique name
            const techniqueMap = {
                "btnDistillation": "distillation",
                "btnEvaporation": "evaporation",
                "btnFiltration": "filtration",
                "btnMagneticAttraction": "magnetic_attraction"
            };
            sequence.push(techniqueMap[btnName]);
        }
    });
    return sequence;
}//endfunction

/**
 * Validate the current sequence against valid sequences
 * @returns {number} The index of matching valid sequence, or -1 if no match
 */
function validateSequence() {
    const spillData = gCustom.spills[selectedSpill];
    if (!spillData) return -1;
    
    const currentSequence = getCurrentSequence();
    
    // Find the index of the matching valid sequence
    for (let i = 0; i < spillData.validSequences.length; i++) {
        const validSeq = spillData.validSequences[i];
        if (validSeq.length === currentSequence.length) {
            if (validSeq.every((tech, index) => tech === currentSequence[index])) {
                return i; // Return the index of the matching sequence
            }
        }
    }
    
    return -1; // No match found
}//endfunction

/**
 * Reset technique buttons to original positions
 */
function resetTechniquesToOriginal() {
    const techniqueButtons = ["btnDistillation", "btnEvaporation", "btnFiltration", "btnMagneticAttraction"];
    techniqueButtons.forEach(btnName => {
        const btn = gScene.get(btnName);
        if (btn && techniqueOriginalPositions[btnName]) {
            fx.doLinearTweenTo(btn, {x: techniqueOriginalPositions[btnName].x, y: techniqueOriginalPositions[btnName].y}, null, 10);
        }
    });
    
    // Clear occupants from drop areas
    dropAreas.forEach(area => {
        area.occupant = null;
    });

    updateDropAreaShakeTarget();
    
    // Disable pbApply
    const pbApply = gScene.get("pbApply");
    if (pbApply) pbApply.frame = 1;
}//endfunction

/**
 * Start the separation steps interaction
 */
function startSeparationSteps() {
    // Stop selection BGM and play timer BGM
    if (gCustom.audios) {
        playBgm(gCustom.audios.timerBgm);
    }
    
    // Hide the title with upward tween animation
    const title = gScene.get("title");
    if (title) {
        fx.doLinearTweenTo(title, {y: -270}, null, 15); // Tween upward out of view
    }
    
    setInstructionsContentMode("separation", true);
    showHideApplyTechniquesUI(true);
    showHideInstructionsButton(true);
    toggleInstructionsPanel(true, false);
    
    // Start the countdown timer
    if (selectedSpill) {
        const spillData = gCustom.spills[selectedSpill];
        if (spillData) {
            timerDuration = spillData.timeLimit;
            timerStartTime = Date.now();
            timerActive = true;
            timerPauseStartTime = 0;  // Reset pause tracking
            timerTotalPausedDuration = 0;  // Reset total paused time
            const timer = gScene.get("timer");
            if (timer) timer.visible = true;
        }
    }
    
    // Create drop areas and setup drag-and-drop
    if (selectedSpill) {
        createDropAreas(selectedSpill);
        setupDragAndDrop();
        const pbApply = gScene.get("pbApply");
        if (pbApply) {
            pbApply.visible = true;
            pbApply.frame = 1; // Start disabled
        }
        resetStepReminder();
    }
}//endfunction

/**
 * Clean up drop areas and drag functionality
 */
function cleanupDropAreas() {
    // Stop timer
    timerActive = false;
    stepReminderLastActivityTime = 0;
    stopStepReminderShake();
    timerStartTime = 0;
    timerDuration = 0;
    timerPauseStartTime = 0;
    timerTotalPausedDuration = 0;
    const timer = gScene.get("timer");
    if (timer) timer.visible = false;
    
    // Remove drop areas and arrows
    dropAreas.forEach(removeDropArea);
    arrows.forEach(arrow => fx.remFromRenderQ(arrow));
    dropAreas = [];
    arrows = [];
    setTechniqueDragging(false);
    
    // Reset technique buttons
    const techniqueButtons = ["btnDistillation", "btnEvaporation", "btnFiltration", "btnMagneticAttraction"];
    techniqueButtons.forEach(btnName => {
        const btn = gScene.get(btnName);
        if (btn) {
            btn.onDown = null;
            btn.onOver = null;
            btn.onUp = null;
            btn.isDragging = false;
            fx.stopDrag(btn);
            
            // Reset to original position
            if (techniqueOriginalPositions[btnName]) {
                btn.x = techniqueOriginalPositions[btnName].x;
                btn.y = techniqueOriginalPositions[btnName].y;
            }
        }
    });
}//endfunction

/**
 * Show or hide the technique application UI elements
 * @param {boolean} show
 */
function showHideApplyTechniquesUI(show) 
{
    const items = ["stepsPanel", "stepsPanelTitle", "stepsPanelInstruction1", "stepsPanelInstruction2", "stepsPanelInstruction3", "techniquesPanel", "techniquesPanelTitle", "pbApply",
                   "btnDistillation", "btnEvaporation", "btnFiltration", "btnMagneticAttraction", "btnTechniquesHelp", "pbTechniquesInstructions"];
    if (show) showSceneItems(items);
    else hideSceneItems(items);
    
    // Keep instructions available during separation with the dedicated panel image.
    if (show) showHideInstructionsButton(true);
    
    // Also hide techniquesSummary when hiding the UI
    if (!show) {
        showHideTechniquesSummary(false);
    }
}//endfunction

/**
 * convenience function to show or hide multiple scene items
 * @param {string[]} items - Array of item names in the scene
 * @param {boolean} show - Whether to show or hide the items
 */
function showSceneItems(items) {
    for (var i=0; i<items.length; i++) {
        var item = gScene.get(items[i]);
        if (item) item.visible = true;
    }
}//endfunction

function hideSceneItems(items) {
    for (var i=0; i<items.length; i++) {
        var item = gScene.get(items[i]);
        if (item) item.visible = false;
    }
}//endfunction

/**
 * End the intro video (natural end, video click or the HTML "Skip intro" button)
 * and show the learning objectives. Guarded so it runs once per intro.
 */
function finishIntroVideo() {
    const intro = gScene.get("introVideo");
    if (!intro || !fx.isInRenderQ(intro)) return;

    intro.autoplay = false;
    const video = fx.videos[intro.video];
    if (video) {
        video.removeEventListener('ended', finishIntroVideo);
        video.pause();
    }
    fx.remFromRenderQ(intro);
    const skipIntro = gScene.get("pbSkipIntro");
    if (skipIntro) skipIntro.visible = false;
    showLearningObjectivesPanel(true);
}//endfunction

/**
 * End the completion video (natural end or skip click) and reveal Replay/Summary.
 * Guarded by `autoplay` so the ended event and a skip never run it twice.
 */
function finishCompleteVideo() {
    const complete = gScene.get("completeVideo");
    if (!complete || !complete.visible || !complete.autoplay) return;

    complete.autoplay = false;
    const video = fx.videos[complete.video];
    if (video) {
        video.removeEventListener('ended', finishCompleteVideo);
        video.pause();
        // Show the final frame when the server supports seeking; otherwise keep the current frame.
        const seekable = video.seekable;
        if (!video.ended && seekable.length && seekable.end(seekable.length - 1) >= video.duration - 0.1) {
            video.currentTime = video.duration - 0.05;
        }
    }
    const pbReplay = gScene.get("pbReplay");
    if (pbReplay) pbReplay.visible = true;
    const pbSummary = gScene.get("pbSummary");
    if (pbSummary) pbSummary.visible = true;
}//endfunction

/**
 * Handle button clicks
 */
function clickHandler(item) {
    console.log(`Button clicked: ${item.name}`);
    switch (item.name) {
        case "pbStart":
            console.log("Start button clicked");
            fx.remFromRenderQ(item); // Remove the start button from the render queue
            
            const introVideo = gScene.get("introVideo");
            if (introVideo && introVideo.video) {
                const skipIntro = gScene.get("pbSkipIntro");
                if (skipIntro) skipIntro.visible = true;
                // Make introVideo clickable so user can skip it
                introVideo.onClick = () => {
                    clickHandler({name: "introVideo", video: introVideo.video});
                };
                
                // Get the video element
                introVideo.autoplay = true; // Set autoplay to true
                const videoElement = fx.videos[introVideo.video];
                if (videoElement) {
                    videoElement.addEventListener('ended', finishIntroVideo, { once: true });
                    videoElement.play().catch(error => console.error("Unable to play intro video:", error));
                }
            }
            break;

        case "pbSkipIntro":
            const intro = gScene.get("introVideo");
            if (intro) clickHandler({name: "introVideo", video: intro.video});
            break;

        case "introVideo":
            console.log("Intro video clicked - skipping to end");
            finishIntroVideo();
            break;
        
        case "pbBegin":
            console.log("Begin button clicked");
            // Hide Learning Objectives Panel
            showLearningObjectivesPanel(false);
            
            // Hide reset button during spill selection
            const pbReset = gScene.get("pbReset");
            if (pbReset) pbReset.visible = false;
            
            // Show the instructions button for the spill selection screen
            setInstructionsContentMode("selection", true);
            showHideInstructionsButton(true);
            toggleInstructionsPanel(true);
            
            // Only allow spill selection once the learning objectives have been dismissed
            revealSpillsStaggered(["spill1", "spill2", "spill3"]);
            
            // Start playing selection BGM
            if (gCustom.audios) {
                playBgm(gCustom.audios.selectionBgm);
            }
            spillSelectionActive = true;
            break;

        case "pbTechniquesInstructions":
        case "pbInstructions":
            if (item.name === "pbTechniquesInstructions" && instructionsPanelExpanded)
                hideSceneItems(["pbTechniquesInstructions"]);
            toggleInstructionsPanel(!instructionsPanelExpanded);
            break;

        case "spill1Label":
        case "spill2Label":
        case "spill3Label": {
            const spill = gScene.get(item.name.replace("Label", ""));
            if (spill) {
                if (spill.oow == null) spill.oow = spill.w;
                if (spill.ooh == null) spill.ooh = spill.h;
                clickHandler(spill);
            }
            break;
        }

        case "spill1":
        case "spill2":
        case "spill3":
            if (spillTransitionActive || selectionRevealActive || !spillSelectionActive) return;
            console.log(`Spill ${item.name} clicked`);
            spillTransitionActive = true;
            spillSelectionActive = false;
            selectedSpill = item.name;
            // drop the hover tilt so the slide to centre isn't rendered around a stale pivot
            delete item.rot;
            delete item.rx;
            delete item.ry;
            setInstructionsContentMode("selected", true);
            incorrectAttempts = 0;
            failureIsTimeout = false;
            
            // Hide the other spill buttons
            const spills = ["spill1", "spill2", "spill3","spill1_success","spill2_success","spill3_success"];
            spills.forEach(spillName => {
                if (spillName !== item.name) {
                    const spill = gScene.get(spillName);
                    if (spill) spill.visible = false;
                }
            });
            
            // Tween the clicked spill button to center horizontally
            //const centerX = (gStage.w - item.oow) / 2;
            // Tween the clicked spill button to the center of the stage assuming oow,ooh are defined
            fx.doLinearTweenTo(item, {x: (gStage.w - item.oow) / 2, y: item.y+item.h/2 - item.ooh/2, w: item.oow, h: item.ooh}, () => {
                // Change background music to description BGM
                if (gCustom.audios) 
                    playBgm(gCustom.audios.descriptionBgm);
                
                // Find the spill data
                const spillData = gCustom.spills[item.name];
                if (spillData) {
                    // Hide the spill graphic
                    item.visible = false;
                    
                    // Show and fade in the corresponding beaker image
                    const beakerName = item.name + "Beaker";
                    beakerDisplayImage = gScene.get(beakerName);
                    if (beakerDisplayImage) {
                        // Restore its selection-screen rect in case a previous playthrough tweened it into the steps panel
                        if (!beakerHomeRects[beakerName]) {
                            beakerHomeRects[beakerName] = {x: beakerDisplayImage.x, y: beakerDisplayImage.y, w: beakerDisplayImage.w, h: beakerDisplayImage.h};
                        }
                        Object.assign(beakerDisplayImage, beakerHomeRects[beakerName]);
                        
                        beakerDisplayImage.visible = true;
                        beakerDisplayImage.alpha = 0;
                        
                        // Fade in the beaker image
                        fx.doLinearTweenTo(beakerDisplayImage, {alpha: 1}, () => {
                            console.log(`Beaker image ${beakerName} displayed`);
                            // After beaker appears, create substance buttons
                            if (spillData.substances) {
                                createSubstanceButtons(spillData.substances, beakerDisplayImage.x, beakerDisplayImage.y, () => {
                                    if (selectedSpill !== item.name) return;
                                    const pbSeparate = gScene.get("pbSeparate");
                                    if (pbSeparate) {
                                        pbSeparate.visible = true;
                                        pbSeparate.alpha = 0;
                                        fx.doLinearTweenTo(pbSeparate, {alpha: 1}, () => {
                                            spillTransitionActive = false;
                                        }, 20);
                                    }
                                });
                            } else {
                                spillTransitionActive = false;
                            }
                        }, 20);
                    } else {
                        spillTransitionActive = false;
                    }
                    
                    // Show reset button after selecting a spill
                    const pbReset = gScene.get("pbReset");
                    if (pbReset) pbReset.visible = true;
                } else {
                    spillTransitionActive = false;
                }
            }, 15);
            break;
        
        case "pbSeparate":
            console.log("pbSeparate button clicked");
            spillSelectionActive = false;
            
            const pbSeparate = gScene.get("pbSeparate");
            if (pbSeparate) pbSeparate.visible = false;
            
            showSubstancePropertyPanel(false); // Hide substance property panel

            // unhighlight any previously highlighted substance buttons
            substanceButtons.forEach(btn => {
                btn.deselect();
            });

            // Start the separation steps interaction
            startSeparationSteps();
          
            break;
        
        case "pbApply":
            console.log("pbApply button clicked");
            toggleInstructionsPanel(false);
            // Validate the sequence and get matching index
            const matchingIndex = validateSequence();
            if (matchingIndex >= 0) {
                console.log(`Correct sequence! Match index: ${matchingIndex}`);
                
                // Play correct sound effect
                if (gCustom.audios) {
                    playSfx(gCustom.audios.correct);
                }
                
                // Stop timer and BGM
                timerActive = false;
                playBgm(null);
                const timer = gScene.get("timer");
                if (timer) timer.visible = false;
                
                showHideApplyTechniquesUI(false);
                hideSubstanceLabels();
                
                // Clean up stepsPanel contents (drop areas, arrows)
                dropAreas.forEach(removeDropArea);
                arrows.forEach(arrow => fx.remFromRenderQ(arrow));
                dropAreas = [];
                arrows = [];
                stepReminderLastActivityTime = 0;
                stopStepReminderShake();
                
                successfulSequenceIndex = matchingIndex;
                showHideSeparationInstructionsToggle(false);
                showSceneItems(["successPanel", "successTitle", "successMessage", "pbReturn", "pbViewProcess"]);
                const successMessage = gScene.get("successMessage");
                if (successMessage) {
                    successMessage.text = gCustom.messages.success;
                }
            } else {
                console.log("Incorrect sequence!");
                incorrectAttempts++;
                failureIsTimeout = false;
                
                // Play wrong sound effect
                if (gCustom.audios) {
                    playSfx(gCustom.audios.wrong);
                }
                
                resetTechniquesToOriginal(); // Reset techniques to original positions
                hideSceneItems(["techniquesPanel", "techniquesPanelTitle", "btnDistillation", "btnEvaporation", "btnFiltration", "btnMagneticAttraction", "pbApply", "btnTechniquesHelp", "pbTechniquesInstructions"]);
                // Show failure panel with message
                hideSubstanceLabels();
                showHideSeparationInstructionsToggle(false);
                showSceneItems(["failurePanel", "failureTitle", "failureMessage", "pbFailureOk"]);
                setFailureAction(incorrectAttempts >= 2);
                const failureMessage = gScene.get("failureMessage");
                if (failureMessage) {
                    failureMessage.text = gCustom.messages.failure;
                }
            }
            break;
    
        case "completeVideo":
            console.log("Complete video clicked - skipping to end");
            finishCompleteVideo();
            break;

        case "pbReturn":
            console.log("pbReturn button clicked");
            
            // Mark current spill as completed
            if (selectedSpill) {
                completedSpills.add(selectedSpill);
            }
            
            // Hide success panel
            hideSceneItems(["successPanel", "successTitle", "successMessage", "pbReturn", "pbViewProcess"]);
            clickHandler({name: "pbReset"}); // Reset to spill selection state
            break;

        case "pbViewProcess":
            console.log("pbViewProcess button clicked");
            playSuccessfulProcessVideo();
            break;

        case "pbFinish":
            console.log("Finish button clicked");
            spillSelectionActive = false;
            
             // Stop any playing BGM
            playBgm(null);
            
            // Hide all spills
            hideSceneItems(["spill1", "spill2", "spill3", "spill1_success", "spill2_success", "spill3_success"]);
            
            showHideInstructionsButton(false);
            
            // Hide Finish button
            const pbFinish = gScene.get("pbFinish");
            if (pbFinish) pbFinish.visible = false;
            
            // Play complete video
            const completeVideo = gScene.get("completeVideo");
            if (completeVideo && completeVideo.video) {
                // Make completeVideo clickable so user can skip it
                completeVideo.onClick = () => {
                    clickHandler({name: "completeVideo", video: completeVideo.video});
                }
                
                completeVideo.visible = true;
                completeVideo.autoplay = true;
                const videoElement = fx.videos[completeVideo.video];
                if (videoElement) {
                    videoElement.currentTime = 0;
                    videoElement.addEventListener('ended', finishCompleteVideo, { once: true });
                    videoElement.play().catch(error => console.error("Unable to play complete video:", error));
                }
            }
            break;

        case "pbReplay":
            console.log("Replay button clicked");
            
            const completeVideoReplay = gScene.get("completeVideo");
            if (completeVideoReplay && completeVideoReplay.video) {
                completeVideoReplay.autoplay = false;
                completeVideoReplay.visible = false;
                const replayVideoElement = fx.videos[completeVideoReplay.video];
                if (replayVideoElement) {
                    replayVideoElement.pause();
                    replayVideoElement.currentTime = 0;
                }
            }

            // Hide replay and summary buttons
            const pbReplay = gScene.get("pbReplay");
            if (pbReplay) pbReplay.visible = false;
            const pbSummary = gScene.get("pbSummary");
            if (pbSummary) pbSummary.visible = false;
            
            // Reset completed spills
            completedSpills.clear();
            clickHandler({name: "pbReset"}); // Reset to spill selection state
           
            break;

        case "pbSummary":
            console.log("Summary button clicked");
            
            // Hide summary button
            const pbSummaryBtn = gScene.get("pbSummary");
            if (pbSummaryBtn) pbSummaryBtn.visible = false;
            
            // Show techniques summary image with animation
            showHideTechniquesSummary(true, "complete");
            break;

        case "btnTechniquesHelp":
            console.log("Techniques help button clicked");
            
            // Hide techniques help button
            hideSceneItems(["btnTechniquesHelp"]);
            
            // Show techniques details image with animation
            showHideTechniquesDetails(true);
            break;

        case "pbTechniquesDetailsClose":
            console.log("Techniques details clicked");
            showHideTechniquesDetails(false);

            const btnTechniquesHelpShow = gScene.get("btnTechniquesHelp");
            if (btnTechniquesHelpShow && timerActive) btnTechniquesHelpShow.visible = true;
            techniquesSummaryContext = null;
            break;

        case "pbTechniquesSummaryClose":
            console.log("Techniques summary clicked");
            showHideTechniquesSummary(false);
            showSceneItems(["pbSummary"]);
            techniquesSummaryContext = null;
            break;

        case "pbSequencePlaceholderClose":
            console.log("Sequence placeholder close clicked");
            closeSequencePlaceholderImage();
            break;

        case "pbFailureOk":
            console.log("pbFailureOk button clicked");
            // Hide failure panel
            hideSceneItems(["failurePanel", "failureTitle", "failureMessage", "pbFailureOk"]);
            if (!failureIsTimeout && incorrectAttempts >= 2) {
                playFailureHintVideo();
                break;
            }
            
            // Calculate elapsed time accounting for paused duration
            let elapsedFailure = (Date.now() - timerStartTime - timerTotalPausedDuration) / 1000; // seconds
            if (timerPauseStartTime > 0) {
                elapsedFailure = (Date.now() - timerStartTime - timerTotalPausedDuration - (Date.now() - timerPauseStartTime)) / 1000;
            }
            const remaining = Math.max(0, timerDuration - elapsedFailure);
            if (remaining <= 0) 
                clickHandler({name: "pbReset"}); // Reset to spill selection state
            else restoreSeparationUI();
            break;

        case "pbMute":
            bgmMuted = !bgmMuted;
            fx.setAudioChannelVolume("bgmChannel", bgmMuted ? 0 : gCustom.bgmVolume);
            const pbMute = gScene.get("pbMute");
            if (pbMute) pbMute.text = bgmMuted ? "Unmute" : "Mute";
            break;

        case "pbReset":

            spillSelectionActive = true;
            spillTransitionActive = false;
            selectionRevealActive = false;
            clearSubstanceButtons();
            // Clean up and return to spill selection
            cleanupDropAreas();
            const completedSpillId = selectedSpill; // Store before clearing
            selectedSpill = null;
            
            // Clean up substance buttons and hide beaker display image
            showSubstancePropertyPanel(false);
            if (beakerDisplayImage) {
                beakerDisplayImage.visible = false;
                beakerDisplayImage = null;
            }
            
            showHideApplyTechniquesUI(false);
            
            // Hide reset button, finish button, summary button, and techniques summary during spill selection
            // Hide any result panel when returning to spill selection.
            hideSceneItems(["pbReset","pbFinish","pbSummary",
                            "successPanel", "successTitle", "successMessage", "pbReturn", "pbViewProcess",
                            "failurePanel", "failureTitle", "failureMessage", "pbFailureOk"]);
            
            // Hide techniques summary if visible
            const techniquesSummaryReset = gScene.get("techniquesSummary");
            if (techniquesSummaryReset && techniquesSummaryReset.visible) {
                showHideTechniquesSummary(false);
            }
            
            // Play selection BGM
            if (gCustom.audios) {
                playBgm(gCustom.audios.selectionBgm);
            }
            
            // Show title with downward tween animation
            const titleOk = gScene.get("title");
            if (titleOk) {
                titleOk.y = -270; // Start from above
                fx.doLinearTweenTo(titleOk, {y: 40},  null, 15); // Tween downward into view
            }
            
            // Show the instructions button again during spill selection
            resetInstructionsAnimationState();
            setInstructionsContentMode("selection", true);
            showHideInstructionsButton(true);
            toggleInstructionsPanel(true);
            
            // Show spill buttons or success images based on completion status
            const activeSpillsToReveal = [];
            ["spill1", "spill2", "spill3"].forEach(spillName => {
                const spill = gScene.get(spillName);
                const successImg = gScene.get(spillName + "_success");
                
                if (completedSpills.has(spillName)) {
                    // Show success image, hide original spill button
                    if (spill) spill.visible = false;
                    if (successImg) successImg.visible = true;
                } else {
                    // Show original spill button, hide success image
                    if (spill) {
                        restoreSpillSelectionGraphic(spillName);
                        activeSpillsToReveal.push(spillName);
                    }
                    if (successImg) successImg.visible = false;
                }
            });

            revealSpillsStaggered(activeSpillsToReveal);

            // Check if all 3 spills are completed
            if (completedSpills.size === 3) {
                console.log("All spills completed! Showing Finish button...");
                
            // Show Finish button
                const pbFinish = gScene.get("pbFinish");
                if (pbFinish) pbFinish.visible = true;
            }

            break;

        default:
            console.log(`No action defined for ${item.name}`);
    }
}//endfunction

/* --------------------------------------------------------------------------
 * HTML overlay state sync (project layer, called every frame)
 * --------------------------------------------------------------------------
 * HTML overlays always sit above the canvas, so items that a canvas element
 * covers (or that mirror a canvas element) are derived here from canvas
 * state. These functions only write scene-item properties; HtmlOverlay.sync()
 * applies them to the DOM with dirty-checking afterwards.
 */

// Items hidden while the canvas "techniques details" modal is open.
const OVERLAY_ITEMS_COVERED_BY_DETAILS = ["pbInstructions", "substancePropertyTitle", "substancePropertyLine1", "substancePropertyLine2", "substancePropertyLine3", "substancePropertyLine4", "stepsPanelTitle", "stepsPanelInstruction1", "stepsPanelInstruction2", "stepsPanelInstruction3", "techniquesPanelTitle"];

/** Spill name buttons follow their canvas beaker's visibility/alpha; completed spills are disabled. */
function syncSpillLabels() {
    ["spill1", "spill2", "spill3"].forEach(name => {
        const spill = gScene.get(name);
        const completed = gScene.get(name + "_success");
        const label = gScene.get(name + "Label");
        if (!spill || !completed || !label) return;
        const isCompleted = completedSpills.has(name);
        label.visible = spillSelectionActive && (isCompleted ? completed.visible : spill.visible);
        label.disabled = isCompleted || selectionRevealActive;
        label.alpha = isCompleted ? 1 : (spill.alpha == null ? 1 : spill.alpha);
    });
}//endfunction

/** Atom/flask decorations are shown only together with their result panel. */
function syncResultPanelDecorations() {
    ["success", "failure"].forEach(name => {
        const panel = gScene.get(name + "Panel");
        ["Atom", "Flask"].forEach(suffix => {
            const decoration = gScene.get(name + suffix);
            if (decoration) decoration.visible = Boolean(panel && panel.visible);
        });
    });
}//endfunction

/** Hide HTML overlays that the canvas techniques-details modal would cover. */
function syncDetailsCoveredOverlays(covered) {
    instructionsPanelItems.concat(OVERLAY_ITEMS_COVERED_BY_DETAILS).forEach(name => {
        const item = gScene.get(name);
        if (item) item.overlayCovered = covered;
    });
    substanceButtons.forEach(button => button.overlayCovered = covered);
}//endfunction

/** Drop-card label/icon follow their card (including the reminder shake) and hide when occupied. */
function syncDropAreaOverlays(covered) {
    dropAreas.forEach(area => {
        const label = area.overlayLabel;
        if (!label) return;
        const visual = stepReminderVisual && stepReminderVisual.reminderOwner === area ? stepReminderVisual : area;
        label.x = visual.x + visual.w / 2;
        label.y = visual.y + visual.h * 0.72;
        label.rot = visual.rot;
        label.rx = visual.rx;
        label.ry = visual.ry;
        label.visible = area.visible !== false && !area.occupant && !document.body.classList.contains('dragging-technique');
        label.overlayCovered = covered;
        const icon = area.overlayIcon;
        if (icon) {
            icon.w = gCustom.dropAreaIcon.w * visual.w / area.w;
            icon.h = gCustom.dropAreaIcon.h * visual.h / area.h;
            icon.x = visual.x + (visual.w - icon.w) / 2;
            icon.y = visual.y + visual.h * 0.20;
            icon.rot = visual.rot;
            icon.rx = visual.rx;
            icon.ry = visual.ry;
            icon.visible = label.visible;
            icon.overlayCovered = covered;
        }
    });
}//endfunction

function syncHtmlOverlayState() {
    const details = gScene.get("techniquesDetails");
    const covered = Boolean(details && details.visible);
    syncSpillLabels();
    syncResultPanelDecorations();
    syncDetailsCoveredOverlays(covered);
    syncDropAreaOverlays(covered);
}//endfunction

/**
 * Enter frame handler - called on every frame render
 */
function enterFrameHandler() {
    syncHtmlOverlayState();

    // Update countdown timer
    if (timerActive) {
        if (instructionsPanelExpanded) bringGuidanceToFront();

        // Pause while guidance is covering the activity.
        const techniquesSummary = gScene.get("techniquesSummary");
        const isSummaryVisible = techniquesSummary && techniquesSummary.visible;
        const failurePanel = gScene.get("failurePanel");
        const isInstructionsVisible = instructionsContentMode === "separation" && instructionsPanelExpanded;
        const techniquesDetails = gScene.get("techniquesDetails");
        const isDetailsVisible = techniquesDetails && techniquesDetails.visible;
        const isGuidanceVisible = isSummaryVisible || isDetailsVisible || isInstructionsVisible || (failurePanel && failurePanel.visible) || failureHintVideo !== null;
        
        // Handle pause/resume logic
        if (isGuidanceVisible && timerPauseStartTime === 0) {
            timerPauseStartTime = Date.now();
            console.log("Timer paused - guidance showing");
        } else if (!isGuidanceVisible && timerPauseStartTime > 0) {
            timerTotalPausedDuration += (Date.now() - timerPauseStartTime);
            timerPauseStartTime = 0;
            console.log("Timer resumed - guidance hidden");
        }
        
        // Calculate elapsed time, accounting for paused duration
        let elapsed = (Date.now() - timerStartTime - timerTotalPausedDuration) / 1000; // seconds
        
        // If currently paused, subtract the current pause duration as well
        if (timerPauseStartTime > 0) {
            elapsed = (Date.now() - timerStartTime - timerTotalPausedDuration - (Date.now() - timerPauseStartTime)) / 1000;
        }
        
        const remaining = Math.max(0, timerDuration - elapsed);
        const remainingDisplaySeconds = Math.max(0, Math.ceil(remaining - 1e-9));

        const minutes = Math.floor(remainingDisplaySeconds / 60);
        const seconds = remainingDisplaySeconds % 60;
        const timeString = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        
        const timer = gScene.get("timer");
        if (timer) {
            timer.text = timeString;
        }

        if (timerPauseStartTime === 0 && getFirstEmptyDropArea() && !stepReminderVisual && (Date.now() - stepReminderLastActivityTime) >= STEP_REMINDER_INTERVAL) {
            shakeFirstEmptyStep();
        }
        
        // Stop timer when it reaches 0
        if (remaining <= 0) {
            timerActive = false;
            console.log("Time's up!");
            
            // Show failure panel
            showHideApplyTechniquesUI(false);
            
            // Clean up stepsPanel contents (drop areas, arrows)
            dropAreas.forEach(removeDropArea);
            arrows.forEach(arrow => fx.remFromRenderQ(arrow));
            dropAreas = [];
            arrows = [];
            stepReminderLastActivityTime = 0;
            stopStepReminderShake();
            
            // Show failure panel with timeout message
            failureIsTimeout = true;
            hideSubstanceLabels();
            showHideSeparationInstructionsToggle(false);
            showSceneItems(["failurePanel", "failureTitle", "failureMessage", "pbFailureOk"]);
            setFailureAction(false);
            const failureMessage = gScene.get("failureMessage");
            if (failureMessage) {
                failureMessage.text = gCustom.messages.timeOut;
            }
        }
    }
}//endfunction

function addVectorRectToElements(map)
{
    // gScene is a Map, so we need to use forEach instead of for...in
    map.forEach((obj, key) => {
        if (obj && obj.x != null && obj.y != null && obj.w != null && obj.h != null
            && obj.image == null && obj.video == null && obj.text == null)
        {
            // Create rounded rectangle path2D with 15px radius
            obj.path2D = createRoundedRectPath(obj.x, obj.y, obj.w, obj.h, obj.cornerRadius || 15);
            console.log(`Added path2D to ${key}`);
        }
    });
}

/**
 * Initialize the application
 */
function initApp() {
    // Make sure data.js is loaded (gStage, gScene, gCustom should be defined)
    if (typeof gStage === 'undefined' || typeof gScene === 'undefined') {
        console.error('Data not loaded. Make sure data.js is included before template.js');
        return;
    }

    // Create Setup instance with data from data.js and pass the click handler
    setupInstance = new Setup(gStage, gScene, '', clickHandler, enterFrameHandler);
    
    // Initialize the setup (will create canvas, load scene, and start rendering)
    setupInstance.init('canvas');

    // Add rounded corners to rectangle objects
    addVectorRectToElements(gScene);
    
    cacheSpillSelectionHomeRects();
    addHoverTilt(["spill1", "spill2", "spill3"]);
    initInstructionsPanel();
    initLearningObjectivesPanel();
    setInstructionsContentMode("selection");
}//endfunction

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}