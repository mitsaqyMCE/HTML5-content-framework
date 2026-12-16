var gStage = {w: 1920, h: 1080, fps:30};	// the canvas size for the game

var gScene = new Map([
	["bg", {image: "images/bg.png", x: 0, y: 0, w: 1920, h: 1080}],	// the base background image for the game
	["pbReset", {image: "images/pbReset.webp", x: 20, y: 20, w: 100, h: 95, isButton: true, frames: 4, visible:false}],	// reset button
	["pbMute", {image: "images/pbRectBtnShort.png", text: "Mute", x: 1780, y: 22, w: 120, h: 55, isButton: true, frames: 4, fontStyle: {font: "24px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["title", {image: "images/title.png", x: 640, y: 40, w: 640, h: 230}],	// the title image for the game
	["timer", {text: "00:00", x: 960, y: 165, fontStyle: {font: "bold 120px Arial", fillStyle: "#e74c3c", textAlign: "center", textBaseline: "middle"}, visible: false}],	// countdown timer

	// === INSTRUCTIONS PANEL (spill selection screen, slides out from under the Instructions button) ===
	["instructionsPanelPre", {image: "images/instrs1.png", x: 384, y: 222, w: 1152, h: 385, visible: false}],
	["instructionsPanelPost", {image: "images/instrs2.png", x: 340, y: 250, w: 1200, h: 300, visible: false}],
	["instructionsPanelSeparation", {image: "images/instrs3.png", x: 384, y: 243, w: 1152, h: 384, visible: false}],
	["pbInstructions", {image: "images/pbRectBtn.png", text: "Instructions", x: 820, y: 270, w: 280, h: 62, isButton: true, frames: 4, visible: false, fontStyle: {font: "38px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],

	["pbSeparate", {image: "images/pbRectBtn.png", text: "Separate Mixture", x: 740, y: 900, w: 440, h: 95, isButton: true, frames: 4, visible:false, fontStyle: {font: "40px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],

	// === separation steps Panel - Bottom 1/3 of screen (initially hidden)
	["stepsPanel", {x: 208, y: 795, w: 1504, h: 270, fillStyle: "#fff", strokeStyle: "#34495e", lineWidth: 4, visible: false}],
	// title/instructions sit in the gap between the techniques panel and the steps panel
	["stepsPanelTitle", {text: "Separation Steps", x: 960, y: 650, fontStyle: {font: "bold 28px Arial", fillStyle: "#2c3e50", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["stepsPanelInstruction1", {text: "Drag the techniques", x: 960, y: 695, fontStyle: {font: "22px Arial", fillStyle: "#7f8c8d", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["stepsPanelInstruction2", {text: "into the steps below", x: 960, y: 725, fontStyle: {font: "22px Arial", fillStyle: "#7f8c8d", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["stepsPanelInstruction3", {text: "to create the process.", x: 960, y: 755, fontStyle: {font: "22px Arial", fillStyle: "#7f8c8d", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["pbApply", {image: "images/pbRectBtn.png", text: "Apply!", x: 1440, y: 880, w: 250, h: 90, isButton: true, frames: 4, visible:false, fontStyle: {font: "37px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
	// === TECHNIQUE BUTTONS (40% scale, initially hidden) ===
	["techniquesPanel", {x: 499, y: 295, w: 922, h: 315, fillStyle: "#fff", strokeStyle: "#34495e", lineWidth: 4, visible: false}],
	["techniquesPanelTitle", {text: "Techniques Available", x: 960, y: 325, fontStyle: {font: "bold 28px Arial", fillStyle: "#2c3e50", textAlign: "center", textBaseline: "middle"}, visible:false}],
	["btnMagneticAttraction", {image: "images/btnMagneticAttraction.png", x: 519, y: 356, w: 183, h: 240, isButton: true, visible: false}],
	["btnFiltration", {image: "images/btnFiltration.png", x: 752, y: 356, w: 183, h: 240, isButton: true, visible: false}],
	["btnEvaporation", {image: "images/btnEvaporation.png", x: 985, y: 356, w: 183, h: 240, isButton: true, visible: false}],
	["btnDistillation", {image: "images/btnDistillation.png", x: 1218, y: 356, w: 183, h: 240, isButton: true, visible: false}],
	["pbTechniquesInstructions", {image: "images/pbRectBtn.png", text: "Instructions", x: 519, y: 310, w: 180, h: 40, isButton: true, frames: 4, visible: false, fontStyle: {font: "26px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["btnTechniquesHelp", {image: "images/pbRectBtn.png", text:"Hint", x: 1281, y: 310, w: 120, h: 40, isButton: true, frames: 4, visible: false, fontStyle: {font: "26px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],

	// === SPILL IMAGES (50% scale, horizontally distributed) ===
	["spill1", {image: "images/spill1.png", x: 382, y: 550, w: 302, h: 224, isButton: true, visible: false}],
	["spill2", {image: "images/spill2.png", x: 734, y: 550, w: 301, h: 224, isButton: true, visible: false}],
	["spill3", {image: "images/spill3.png", x: 1085, y: 550, w: 453, h: 224, isButton: true, visible: false}],
	
	// === BEAKER IMAGES (25% scale, centered, maintain aspect ratio) ===
	["spill1Beaker", {image: "images/beaker1.png", x: 873, y: 550, w: 175, h: 220, visible: false}],
	["spill2Beaker", {image: "images/beaker2.png", x: 873, y: 550, w: 175, h: 220, visible: false}],
	["spill3Beaker", {image: "images/beaker3.png", x: 873, y: 550, w: 175, h: 220, visible: false}],

	// === SPILLS SUCCESSFULLY SEPARATED IMAGES (50% scale, horizontally distributed) ===
	["spill1_success", {image: "images/spill1Done.png", x: 382, y: 550, w: 400, h: 266, visible: false}],
	["spill2_success", {image: "images/spill2Done.png", x: 734, y: 550, w: 400, h: 266, visible: false}],
	["spill3_success", {image: "images/spill3Done.png", x: 1100, y: 550, w: 400, h: 266, visible: false}],
	
	// === SUCCESS PANEL ===
	["successPanel", {image: "images/donePanel.png", x: 410, y: 310, w: 1100, h: 410, visible: false}],
	["successTitle", {text: "Separation Successful!", x: 960, y: 420, fontStyle: {font: "bold 48px Arial", fillStyle: "#27ae60", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["successMessage", {text: "", x: 960, y: 510, fontStyle: {font: "36px Arial", fillStyle: "#34495e", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["pbReturn", {image: "images/pbRectBtn.png", text: "Return", x: 620, y: 580, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "42px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["pbViewProcess", {image: "images/pbRectBtn.png", text: "View Process", x: 1000, y: 580, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "36px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
	// === FAILURE PANEL ===
	["failurePanel", {image: "images/donePanel.png", x: 410, y: 310, w: 1100, h: 410, visible: false}],
	["failureTitle", {text: "Separation Failed!", x: 960, y: 420, fontStyle: {font: "bold 48px Arial", fillStyle: "#e74c3c", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["failureMessage", {text: "", x: 960, y: 510, fontStyle: {font: "36px Arial", fillStyle: "#34495e", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["pbFailureOk", {image: "images/pbRectBtn.png", text: "OK", x: 810, y: 580, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "50px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	["sequencePlaceholderImage", {x: 0, y: 0, w: 1920, h: 1080, visible: false}],
	["pbSequencePlaceholderClose", {image: "images/pbRectBtnShort.png", text: "X", x: 1800, y: 30, w: 80, h: 70, isButton: true, frames: 4, visible: false, fontStyle: {font: "bold 38px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
	// === SUBSTANCE PROPERTY PANEL (left side, covers the substance buttons; right edge sits just before the connectors) ===
	["substancePropertyPanel", {x: 10, y: 585, w: 467, h: 185, fillStyle: "#fff", strokeStyle: "#34495e", lineWidth: 4, visible: false}],
	["substancePropertyImage", {image: "images/substances/chalk.png", x: 20, y: 603, w: 150, h: 150, visible: false}],
	["substancePropertyTitle", {text: "", x: 320, y: 608, fontStyle: {font: "bold 28px Arial", fillStyle: "#2c3e50", textAlign: "center", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine1", {text: "", x: 182, y: 645, fontStyle: {font: "22px Arial", fillStyle: "#34495e", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine2", {text: "", x: 182, y: 678, fontStyle: {font: "22px Arial", fillStyle: "#34495e", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine3", {text: "", x: 182, y: 711, fontStyle: {font: "22px Arial", fillStyle: "#34495e", textAlign: "left", textBaseline: "middle"}, visible: false}],
	["substancePropertyLine4", {text: "", x: 182, y: 744, fontStyle: {font: "22px Arial", fillStyle: "#34495e", textAlign: "left", textBaseline: "middle"}, visible: false}],
	
	// === START BUTTON (full screen) ===
	["pbStart", {image: "images/Starts.png", x: 0, y: 0, w: 1920, h: 1080, isButton: true, frames: 3}],		// start button
	
	// === INTRO SCREEN ===
	["introVideo", {video: "videos/labAlert.mp4", x: 0, y: 0, w: 1920, h: 1080, autoplay: false}],
	
	// === LEARNING OBJECTIVES PANEL ===
	// image is 897x566px (aspect ratio ~1.585:1); title/text are baked into the graphic
	["learningObjectivesPanel", {image: "images/loPanel.png", x: 485, y: 300, w: 950, h: 600, visible: false}],
	["pbBegin", {image: "images/pbRectBtn.png", text: "Begin", x: 810, y: 960, w: 300, h: 95, isButton: true, frames: 4, visible: false, fontStyle: {font: "50px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}}],
	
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
	
	substanceButton: {image: "images/pbRectBtn.png", text: "", w: 200, h: 40, isButton: true, frames: 4, visible: false, fontStyle: {font: "25px Arial", fillStyle: "#fff", textAlign: "center", textBaseline: "middle"}},

	dropArea: {text:"Step", x:0, y:0, w: 183, h: 240, fillStyle: "#fff", strokeStyle: "#34495e", lineWidth: 4, cornerRadius: 20, fontStyle:{font: "bold 28px Arial", fillStyle: "#2c3e50", textAlign: "center", textBaseline: "middle"}},	// the area where the techniques can be dropped into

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