var gStage = {w: 1920, h: 1080, fps:30};	// the canvas size for the game

//----------------------------------------------------------------------------------------------------
//	HTML overlay (optional, per item)
//	Items render on the canvas by default. Add renderMode: "html" to render an item as native HTML
//	above the canvas (selectable text, Tab/Enter/Space accessible buttons, tooltips, test ids).
//	The scene key becomes the DOM id and data-testid. Common html-only properties:
//		tooltip: "text"          hover/focus tooltip on buttons (Escape dismisses)
//		disabled: true           native disabled button (skipped by Tab)
//		htmlContent: {...}       declarative panel: kind, label, heading, intro[], stepsHeading, steps[],
//		                         footer, decorations[], styles (see panel styles below)
//	Examples:
//		["note", {renderMode: "html", text: "Copy me", x: 100, y: 100, fontStyle: {font: "30px Arial"}}]
//		["pbNext", {renderMode: "html", isButton: true, text: "Next", tooltip: "Go to the next page", x: 1600, y: 950, w: 240, h: 80}]
//----------------------------------------------------------------------------------------------------

// Texture regions are pixel rectangles in the source image.
// Use on any canvas or html item: {texture: {atlas: "decorations", region: "atom"}, x, y, w, h}
var gTextureAtlases = {
	decorations: {
		image: "images/decorations.png", width: 1024, height: 768,
		regions: {
			atom: {x: 18, y: 87, w: 230, h: 270},
			flask: {x: 278, y: 61, w: 215, h: 305},
			moleculeLeft: {x: 525, y: 88, w: 225, h: 250},
			moleculeRight: {x: 775, y: 88, w: 230, h: 250},
			yellowRays: {x: 43, y: 447, w: 195, h: 210},
			blueRays: {x: 301, y: 447, w: 190, h: 210},
			bubbles: {x: 527, y: 444, w: 220, h: 232},
			sparkles: {x: 773, y: 430, w: 230, h: 245}
		}
	}
};

// Decoration positions are percentages of each HTML panel.
var gPopupDecorations = [
	{texture: {atlas: "decorations", region: "atom"}, x: 1, y: 5, w: 10, h: 38},
	{texture: {atlas: "decorations", region: "flask"}, x: 91, y: 5, w: 8, h: 38}
];
var gObjectiveDecorations = [
	{texture: {atlas: "decorations", region: "atom"}, x: 1, y: 5, w: 14, h: 28},
	{texture: {atlas: "decorations", region: "flask"}, x: 87, y: 5, w: 12, h: 28}
];

// Panel styles use JavaScript CSS property names; dimensions remain in logical stage pixels.
var gPanelMarkerBackgrounds = [
	"linear-gradient(#1dd4e0, #0854d7)",
	"linear-gradient(#a6d900, #059b27)",
	"linear-gradient(#ff9800, #e43e18)",
	"linear-gradient(#c700ff, #7000d9)"
];
// Separation instructions.
var gInstructionPanelStyles = {
	content: {inset: "29% 12% 17%", font: "bold 24px Arial, sans-serif", color: "#071651"},
	step: {display: "flex", alignItems: "center", gap: "14px", margin: "3px 0"},
	marker: {
		flex: "0 0 34px", height: "34px", borderRadius: "50%", color: "white",
		fontWeight: "bold", lineHeight: "34px", textAlign: "center", userSelect: "none", pointerEvents: "none"
	},
	markerBackgrounds: gPanelMarkerBackgrounds
};
// Shared by instructionsPanelPre and instructionsPanelPost.
var gSelectionInstructionStyles = {
	content: {inset: "36% 12% 19%", font: "bold 22px Arial, sans-serif", color: "#071651"},
	step: {display: "flex", alignItems: "center", gap: "14px", margin: "2px 0"},
	marker: {
		flex: "0 0 28px", height: "28px", borderRadius: "50%", color: "white",
		fontWeight: "bold", lineHeight: "28px", textAlign: "center", userSelect: "none", pointerEvents: "none"
	},
	markerBackgrounds: gPanelMarkerBackgrounds
};
// Learning objectives panel.
var gObjectivePanelStyles = {
	content: {inset: "25% 10% 12%", textAlign: "center", gap: "12px", font: "25px Arial, sans-serif", color: "#071651"},
	heading: {color: "#10458e", fontSize: "38px", textDecoration: "underline", textUnderlineOffset: "7px"},
	stepsHeading: {marginTop: "10px", fontSize: "28px"},
	list: {alignSelf: "center", textAlign: "left"},
	step: {display: "flex", alignItems: "center", gap: "14px", marginBottom: "5px"},
	marker: {
		flex: "0 0 35px", height: "35px", borderRadius: "50%", color: "white",
		fontWeight: "bold", lineHeight: "35px", textAlign: "center", userSelect: "none", pointerEvents: "none"
	},
	markerBackgrounds: gPanelMarkerBackgrounds,
	footer: {marginTop: "6px"}
};

var gScene = new Map([
	["bg", {image: "images/bg.png", x: 0, y: 0, w: 1920, h: 1080}],	// the base background image for the game
	["pbReset", {image: "images/pbReset.webp", x: 20, y: 20, w: 100, h: 95, isButton: true, frames: 4, visible:false}],	// reset button
	["pbMute", {image: "images/pbRectBtnShort.png", text: "Mute", x: 1780, y: 22, w: 120, h: 55, isButton: true, frames: 4, fontStyle: {font: "24px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["title", {image: "images/title.png", x: 640, y: 40, w: 640, h: 230}],	// the title image for the game
	["timer", {text: "00:00", x: 960, y: 165, fontStyle: {font: "bold 120px Arial", fillStyle: "#e74c3c", textAlign: "center", textBaseline: "middle"}, visible: false}],	// countdown timer

	// === INSTRUCTIONS PANEL (spill selection screen, slides out from under the Instructions button) ===
	["instructionsPanelPre", {renderMode: "html", image: "images/popupPanel.png", x: 384, y: 222, w: 1152, h: 320, visible: false, htmlContent: {kind: "instructions", label: "Spill selection instructions", decorations: gPopupDecorations, styles: gSelectionInstructionStyles, steps: ["Click on a spill to separate the mixture.", "Recover all the substances in each mixture in the most efficient way before the time runs out."]}}],
	["instructionsPanelPost", {renderMode: "html", image: "images/popupPanel.png", x: 360, y: 222, w: 1200, h: 350, visible: false, htmlContent: {kind: "instructions", label: "Spill instructions", decorations: gPopupDecorations, styles: gSelectionInstructionStyles, steps: ["Click on each substance's label to view its properties.", "Click Hint to review how to choose the correct separation techniques.", "Drag suitable separation techniques to the steps and click Apply to check your answers.", "Keep trying until you answer correctly or the time is up."]}}],
	["instructionsPanelSeparation", {renderMode: "html", image: "images/popupPanel.png", x: 384, y: 243, w: 1152, h: 384, visible: false, htmlContent: {kind: "instructions", label: "Separation instructions", decorations: gPopupDecorations, styles: gInstructionPanelStyles, steps: ["Click on each substance's label to view its properties.", "Click Hint to review the separation techniques.", "Drag and drop the suitable separation techniques in the correct sequence to separate the mixture.", "Click Apply to check your answer."]}}],
	["pbInstructions", {renderMode: "html", image: "images/pbRectBtn.png", text: "Instructions", x: 820, y: 270, w: 280, h: 62, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 32px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],

	["pbSeparate", {image: "images/pbRectBtn.png", text: "Separate Mixture", x: 740, y: 900, w: 440, h: 95, isButton: true, frames: 4, visible:false, fontStyle: {font: "bold 36px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],

	// === separation steps Panel - Bottom 1/3 of screen (initially hidden)
	["stepsPanel", {image: "images/containerPanel.png", x: 40, y: 795, w: 1840, h: 270, visible: false}],
	["stepsPanelTitle", {renderMode: "html", text: "Separation Steps", x: 100, y: 870, fontStyle: {font: "bold 28px Arial", fillStyle: "#2c3e50", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["stepsPanelInstruction1", {renderMode: "html", text: "Drag the techniques", x: 100, y: 910, fontStyle: {font: "22px Arial", fillStyle: "#465f6c", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["stepsPanelInstruction2", {renderMode: "html", text: "into the steps below", x: 100, y: 940, fontStyle: {font: "22px Arial", fillStyle: "#465f6c", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["stepsPanelInstruction3", {renderMode: "html", text: "to create the process.", x: 100, y: 970, fontStyle: {font: "22px Arial", fillStyle: "#465f6c", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["pbApply", {image: "images/pbRectBtn.png", text: "Apply!", x: 1620, y: 880, w: 220, h: 90, isButton: true, frames: 4, visible:false, fontStyle: {font: "bold 34px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],
	
	// Header controls and cards stay inside the blue frame, with equal card spacing.
	// Keep the cards canvas-rendered: their existing drag/drop handlers own gameplay.
	["techniquesPanel", {image: "images/containerPanel.png", x: 440, y: 310, w: 1040, h: 400, visible: false}],
	["techniquesPanelTitle", {renderMode: "html", text: "Techniques Available", x: 960, y: 367, fontStyle: {font: "bold 32px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}, visible:false}],
	["btnMagneticAttraction", {image: "images/btnMagneticAttraction.png", x: 500, y: 434, w: 168, h: 220, isButton: true, visible: false}],
	["btnFiltration", {image: "images/btnFiltration.png", x: 750, y: 434, w: 168, h: 220, isButton: true, visible: false}],
	["btnEvaporation", {image: "images/btnEvaporation.png", x: 1000, y: 434, w: 168, h: 220, isButton: true, visible: false}],
	["btnDistillation", {image: "images/btnDistillation.png", x: 1250, y: 434, w: 168, h: 220, isButton: true, visible: false}],
	["pbTechniquesInstructions", {image: "images/pbRectBtn.png", text: "Instructions", x: 478, y: 339, w: 220, h: 56, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 26px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],
	["btnTechniquesHelp", {image: "images/pbRectBtn.png", text:"Hint", x: 1264, y: 339, w: 180, h: 56, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 26px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],

	// === SPILL IMAGES (50% scale, horizontally distributed) ===
	["spill1", {image: "images/mixture1.png", x: 382, y: 560, w: 302, h: 151, isButton: true, visible: false}],
	["spill2", {image: "images/mixture2.png", x: 734, y: 560, w: 301, h: 151, isButton: true, visible: false}],
	["spill3", {image: "images/mixture3.png", x: 1085, y: 560, w: 453, h: 157, isButton: true, visible: false}],
	// Designer-editable spill labels: change text here, not the artwork or template.js.
	// Scene keys stay unchanged because they connect each label to its spill.
	["spill1Label", {renderMode: "html", image: "images/spillLabel.png", text: "Spill 1", x: 438, y: 725, w: 190, h: 50, isButton: true, visible: false, fontStyle: {font: "bold 28px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],
	["spill2Label", {renderMode: "html", image: "images/spillLabel.png", text: "Spill 2", x: 790, y: 725, w: 190, h: 50, isButton: true, visible: false, fontStyle: {font: "bold 28px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],
	["spill3Label", {renderMode: "html", image: "images/spillLabel.png", text: "Spill 3", x: 1217, y: 725, w: 190, h: 50, isButton: true, visible: false, fontStyle: {font: "bold 28px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}}],
	
	// === BEAKER IMAGES (25% scale, centered, maintain aspect ratio) ===
	["spill1Beaker", {image: "images/beaker1.png", x: 873, y: 575, w: 175, h: 220, visible: false}],
	["spill2Beaker", {image: "images/beaker2.png", x: 873, y: 575, w: 175, h: 220, visible: false}],
	["spill3Beaker", {image: "images/beaker3.png", x: 873, y: 575, w: 175, h: 220, visible: false}],

	// === SPILLS SUCCESSFULLY SEPARATED IMAGES (50% scale, horizontally distributed) ===
	["spill1_success", {image: "images/spill1Done.png", x: 382, y: 550, w: 400, h: 266, visible: false}],
	["spill2_success", {image: "images/spill2Done.png", x: 734, y: 550, w: 400, h: 266, visible: false}],
	["spill3_success", {image: "images/spill3Done.png", x: 1100, y: 550, w: 400, h: 266, visible: false}],
	
	// === SUCCESS PANEL ===
	["successPanel", {image: "images/popupPanel.png", x: 410, y: 310, w: 1100, h: 410, visible: false}],
	["successAtom", {texture: {atlas: "decorations", region: "atom"}, x: 430, y: 335, w: 120, h: 135, visible: false}],
	["successFlask", {texture: {atlas: "decorations", region: "flask"}, x: 1370, y: 335, w: 100, h: 140, visible: false}],
	["successTitle", {renderMode: "html", text: "Separation Successful!", x: 960, y: 420, fontStyle: {font: "bold 48px Arial", fillStyle: "#27ae60", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["successMessage", {renderMode: "html", text: "", x: 960, y: 510, fontStyle: {font: "36px Arial", fillStyle: "#34495e", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["pbReturn", {renderMode: "html", tooltip: "Return to spill selection", image: "images/pbRectBtn.png", text: "Return", x: 620, y: 580, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "42px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["pbViewProcess", {renderMode: "html", tooltip: "View the separation process", image: "images/pbRectBtn.png", text: "View Process", x: 1000, y: 580, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "36px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
	// === FAILURE PANEL ===
	["failurePanel", {image: "images/popupPanel.png", x: 410, y: 310, w: 1100, h: 410, visible: false}],
	["failureAtom", {texture: {atlas: "decorations", region: "atom"}, x: 430, y: 335, w: 120, h: 135, visible: false}],
	["failureFlask", {texture: {atlas: "decorations", region: "flask"}, x: 1370, y: 335, w: 100, h: 140, visible: false}],
	["failureTitle", {renderMode: "html", text: "Separation Failed!", x: 960, y: 420, fontStyle: {font: "bold 48px Arial", fillStyle: "#e74c3c", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["failureMessage", {renderMode: "html", text: "", x: 960, y: 510, fontStyle: {font: "36px Arial", fillStyle: "#34495e", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["pbFailureOk", {renderMode: "html", image: "images/pbRectBtn.png", text: "OK", x: 810, y: 580, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "50px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["sequencePlaceholderImage", {x: 0, y: 0, w: 1920, h: 1080, visible: false}],
	["pbSequencePlaceholderClose", {renderMode: "html", ariaLabel: "Close image", image: "images/pbRectBtnShort.png", text: "X", x: 1800, y: 30, w: 80, h: 70, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 38px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
	// === SUBSTANCE PROPERTY PANEL (left side, covers the substance buttons; right edge sits just before the connectors) ===
	// Material hints share the blue container artwork; bounded text leaves space for the illustration.
	["substancePropertyPanel", {image: "images/containerPanel.png", x: 10, y: 550, w: 467, h: 230, visible: false}],
	["substancePropertyImage", {image: "images/substances/chalk.png", x: 32, y: 615, w: 110, h: 110, visible: false}],
	["substancePropertyTitle", {renderMode: "html", text: "", x: 158, y: 580, w: 292, h: 36, fontStyle: {font: "bold 26px Arial", fillStyle: "#102e64", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine1", {renderMode: "html", text: "", x: 158, y: 628, w: 292, h: 28, fontStyle: {font: "20px Arial", fillStyle: "#102e64", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine2", {renderMode: "html", text: "", x: 158, y: 658, w: 292, h: 28, fontStyle: {font: "20px Arial", fillStyle: "#102e64", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine3", {renderMode: "html", text: "", x: 158, y: 688, w: 292, h: 28, fontStyle: {font: "20px Arial", fillStyle: "#102e64", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine4", {renderMode: "html", text: "", x: 158, y: 718, w: 292, h: 28, fontStyle: {font: "20px Arial", fillStyle: "#102e64", textAlign: "left", textBaseline: "middle"}, visible: false}],
	
	// === START BUTTON (full screen) ===
	["pbStart", {renderMode: "html", ariaLabel: "Start activity", image: "images/Starts.png", x: 0, y: 0, w: 1920, h: 1080, isButton: true, frames: 3, focusOutlineOffset: "-8px"}],		// start button
	
	// === INTRO SCREEN ===
	["introVideo", {video: "videos/labAlert.mp4", x: 0, y: 0, w: 1920, h: 1080, autoplay: false}],
	["pbSkipIntro", {renderMode: "html", image: "images/pbRectBtn.png", text: "Skip intro", x: 1540, y: 40, w: 320, h: 75, isButton: true, frames: 4, visible: false, fontStyle: {font: "36px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
	// === LEARNING OBJECTIVES PANEL ===
	["learningObjectivesPanel", {renderMode: "html", image: "images/popupPanel.png", x: 485, y: 300, w: 950, h: 600, visible: false, htmlContent: {kind: "objectives", label: "Learning objectives", decorations: gObjectiveDecorations, styles: gObjectivePanelStyles, heading: "Part 2: Lab Spill Alert!", intro: ["An alarm has been triggered in the laboratory!", "Three spills have been identified on the lab bench."], stepsHeading: "Spill Squad Agent, your mission:", steps: ["Separate and recover all substances in these mixtures.", "Be efficient to beat the clock!", "Recover all substances before the time runs out."], footer: "Click Begin to start."}}],
	["pbBegin", {renderMode: "html", tooltip: "Begin the activity", image: "images/pbRectBtn.png", text: "Begin", x: 810, y: 960, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "50px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
	// === COMPLETE SCREEN ===
	["pbFinish", {image: "images/pbRectBtn.png", text: "Finish", x: 810, y: 900, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "50px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["completeVideo", {video: "videos/completeAnim.mp4", x: 0, y: 0, w: 1920, h: 1080, autoplay: false, visible: false}],
	["pbReplay", {image: "images/pbRectBtn.png", text: "Replay", x: 560, y: 900, w: 400, h: 95, isButton: true, frames: 4, visible:false, fontStyle: {font: "40px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],		// replay button
	["pbSummary", {image: "images/pbRectBtn.png", text: "Summary", x: 980, y: 900, w: 400, h: 95, isButton: true, frames: 4, visible:false, fontStyle: {font: "40px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],		// summary button
	["techniquesDetails", {image: "images/techniquesDetails.jpg", x: 180, y: 90, w: 1560, h: 850, visible: false}],	// summary image
	["techniquesSummary", {image: "images/techniquesSummary.png", x: 180, y: 90, w: 1560, h: 900, visible: false}],	// summary image
	["pbTechniquesSummaryClose", {image: "images/pbRectBtnShort.png", text: "X", x: 1660, y: 115, w: 60, h: 55, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 26px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["pbTechniquesDetailsClose", {image: "images/pbRectBtnShort.png", text: "X", x: 1660, y: 195, w: 60, h: 55, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 26px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
]);			

//----------------------------------------------------------------------------------------------------
// 	For extra data used by the resource which requires editing not by developer to write into gCustom
//	So that the person editing will only need to open the _data.js file to edit and not in the src
//		folder/file which contains the source code. 
//	To default have gCustom in _data.js so that each scene will be reset/overwrite by the next load.
//----------------------------------------------------------------------------------------------------
var gCustom = {
	
	// Five material buttons and their gaps fit beside the 220px-tall beaker.
	substanceButton: {renderMode: "html", image: "images/pbRectBtn.png", text: "", w: 200, h: 38, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 21px Arial", fillStyle: "#102e64", textAlign: "center", textBaseline: "middle"}},

	dropArea: {image: "images/dropCard.png", text: "Step", x: 0, y: 0, w: 168, h: 220, cornerRadius: 20, fontStyle: {font: "bold 28px Arial", fillStyle: "#256695", textAlign: "center", textBaseline: "middle"}},
	dropAreaIcon: {image: "images/dropIcon.png", w: 64, h: 74},

	timeLimit: 120,	// time limit for each spill in seconds
	bgmVolume: 0.35,

	audios: {
		selectionBgm: "audio/selection.mp3",
		descriptionBgm: "audio/description.mp3",
		timerBgm: "audio/tension.mp3",
		correct: "audio/chime.mp3",
		wrong: "audio/buzzer.mp3",
	},

	messages:{
		"success": "You've nailed it, Agent!",
		"failure": "Not quite right. We are running out of time, Agent.",
		"timeOut": "Time's up, Agent! You need to be quicker next time."
	},

	spills:{
		spill1: {
			"title": "Spill 1",
			"description": "Chalk + Salt",
			"beakerImg": "images/beaker1.png",
			"timeLimit": 120,
			"techniqueCount": 2,
			"substances": ["chalk","salt"],
			"validSequences": [
			[
				"filtration",
				"evaporation"
			],
			[
				"filtration",
				"distillation"
			]
			],
			//sequenceVideos:["videos/Spill Mix 1_Evaporation.mp4", "videos/Spill Mix 1_Distillation.mp4"],
			sequenceVideos:["images/placeholders/Spill Mix 1_Evaporation.jpg", "images/placeholders/Spill Mix 1_Distillation.jpg"],
			hintVideo:"images/placeholders/Spill1_Hint.jpg",
			"hint": "Separate the insoluble solid first before recovering the dissolved substance.",
		},
		spill2: {
			"title": "Spill 2",
			"description": "Chalk + Iron Sulfate + Steel Clips",
			"beakerImg": "images/beaker2.png",
			"timeLimit": 120,
			"techniqueCount": 3,
			"substances": ["chalk","iron_sulfate","steel_clips"],
			"validSequences": [
			[
				"magnetic_attraction",
				"filtration",
				"evaporation"
			],
			[
				"magnetic_attraction",
				"filtration",
				"distillation"
			],
			[
				"filtration",
				"magnetic_attraction",
				"evaporation"
			],
			[
				"filtration",
				"magnetic_attraction",
				"distillation"
			]
			],
			//sequenceVideos:["videos/Spill Mix 2_Magnetic attraction_Evaporation.mp4", "videos/Spill Mix 2_Magnetic attraction_Distillation.mp4", "videos/Spill Mix 2_Filtration_Evaporation.mp4", "videos/Spill Mix 2_Filtration_Distillation.mp4"],
			sequenceVideos:["images/placeholders/Spill Mix 2_Magnetic attraction_Evaporation.jpg", "images/placeholders/Spill Mix 2_Magnetic attraction_Distillation.jpg", "images/placeholders/Spill Mix 2_Filtration_Evaporation.jpg", "images/placeholders/Spill Mix 2_Filtration_Distillation.jpg"],
			hintVideo:"images/placeholders/Spill2_Hint.jpg",
			"hint": "Two substances can be separated independently before recovering the dissolved material.",
		},
		spill3: {
			"title": "Spill 3",
			"description": "Iron Sulfate + Chalk + Steel Clips + Water + Ethanol",
			"beakerImg": "images/beaker3.png",
			"timeLimit": 120,
			"techniqueCount": 3,
			"substances": ["iron_sulfate","chalk","steel_clips","water","ethanol"],
			"validSequences": [
			[
				"magnetic_attraction",
				"filtration",
				"distillation"
			]
			],
			//sequenceVideos:["videos/Spill Mix 3_Magnetic attraction_Distillation.mp4"],
			sequenceVideos:["images/placeholders/Spill Mix 3_Magnetic attraction_Distillation.jpg"],
			hintVideo:"images/placeholders/Spill3_Hint.jpg",
			"hint": "Remove magnetic materials first, then insoluble solids, then separate the liquids.",
		}
	},

	substances: {
		steel_clips: {
			name: "Steel Clips",
			image:"images/substances/steelClips.png",
			magnetic: true,
			waterSoluble: false,
			ethanolSoluble: false,
			texts:["• Magnetic ✔",
			       "• Soluble in water ✘",
			       "• Soluble in ethanol ✘"]
		},

		salt: {
			name: "Salt",
			image:"images/substances/salt.png",
			magnetic: false,
			waterSoluble: true,
			ethanolSoluble: false,
			texts:["• Magnetic ✘",
			       "• Soluble in water ✔",
			       "• Soluble in ethanol ✘"]
		},

		chalk: {
			name: "Chalk",
			image:"images/substances/chalk.png",
			magnetic: false,
			waterSoluble: false,
			ethanolSoluble: false,
			texts:["• Magnetic ✘",
			       "• Soluble in water ✘",
			       "• Soluble in ethanol ✘"]
		},

		iron_sulfate: {
			name: "Iron Sulfate",
			image:"images/substances/ironSulphate.png",
			magnetic: false,
			waterSoluble: true,
			ethanolSoluble: false,
			texts:["• Magnetic ✘",
			       "• Soluble in water ✔",
			       "• Soluble in ethanol ✘"]
		},

		water: {
			name: "Water",
			image:"images/substances/water.png",
			magnetic: false,
			ethanolSoluble: true,
			boilingPoint: 100,
			texts:["• Magnetic ✘",
			       "• Soluble in ethanol ✔",
			       "• Boiling point: 100°C"]
		},

		ethanol: {
			name: "Ethanol",
			image:"images/substances/ethanol.png",
			magnetic: false,
			waterSoluble: true,
			boilingPoint: 78,
			texts:["• Magnetic ✘",
			       "• Soluble in water ✔",
			       "• Boiling point: 78°C",
			       "• Volatile and flammable."]
		}
	}
}