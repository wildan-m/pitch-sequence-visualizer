/**
 * constants.js
 * Field dimensions, pitch configurations, color palette, and timing constants
 * for the pitch sequence visualizer.
 */

const COLORS = {
    background: '#1a1a2e',
    field: '#2d5a27',
    fieldLines: 'rgba(255, 255, 255, 0.6)',
    dirt: '#8B6914',
    dirtInfield: '#c4a35a',
    mound: '#a08040',
    grass: '#2d5a27',
    strikeZone: 'rgba(255, 255, 255, 0.15)',
    strikeZoneBorder: 'rgba(255, 255, 255, 0.5)',
    plate: '#ffffff',
    ball: '#ffffff',
    ballShadow: 'rgba(0, 0, 0, 0.3)',
    batter: '#e0e0e0',
    pitcher: '#e0e0e0',
    fielder: '#c0c0c0',
    text: '#f0f0f0',
    textSecondary: '#a0a0a0',
    panelBg: 'rgba(0, 0, 0, 0.6)',
    panelBorder: 'rgba(255, 255, 255, 0.1)',

    // Per-pitch-type trail colors
    pitchTrails: {
        fastball: '#ff4444',
        sinker: '#ff6633',
        cutter: '#ff8844',
        slider: '#44aaff',
        curveball: '#8844ff',
        changeup: '#44ff88',
        splitter: '#ffaa44',
        knuckleball: '#ff44ff',
        default: '#ffffff'
    },

    // Outcome indicator colors
    outcomes: {
        ball: '#4488ff',
        strike_looking: '#ff4444',
        strike_swinging: '#ff6644',
        foul: '#ffaa44',
        hit: '#44ff44',
        hit_by_pitch: '#ff44ff'
    },

    // Hit result colors
    hitTrajectory: {
        single: '#66ff66',
        double: '#44ddff',
        triple: '#ffaa44',
        home_run: '#ff4444',
        out: '#888888'
    }
};

/**
 * Field geometry is defined relative to a normalized coordinate system.
 * The canvas renderer scales these to actual pixel sizes.
 * Origin (0, 0) is at home plate.
 * Y-axis points from home plate toward center field (positive = toward pitcher).
 */
const FIELD = {
    // Distance from home plate to pitcher's mound (feet)
    moundDistance: 60.5,
    // Distance from home plate to outfield wall (approximate, feet)
    outfieldWall: 330,
    // Base path length (feet)
    basePath: 90,
    // Infield dirt radius (feet)
    infieldRadius: 95,
    // Strike zone width in normalized coords (0-1 range for location.x)
    strikeZoneWidth: 17 / 12, // 17 inches in feet
    // Strike zone height range (approx knees to letters)
    strikeZoneBottom: 1.5,  // feet from ground
    strikeZoneTop: 3.5,     // feet from ground
};

/**
 * Pitch physics and visual behavior.
 * `break` values represent maximum lateral/vertical deviation in feet.
 */
const PITCH_CONFIG = {
    fastball: {
        label: 'Fastball',
        breakX: 0,
        breakY: 0.2,
        trailWidth: 2.5,
        speed: 1.0       // animation speed multiplier (faster pitch = higher value)
    },
    sinker: {
        label: 'Sinker',
        breakX: -0.3,
        breakY: -0.5,
        trailWidth: 2.5,
        speed: 0.95
    },
    cutter: {
        label: 'Cutter',
        breakX: 0.3,
        breakY: 0.1,
        trailWidth: 2.3,
        speed: 0.92
    },
    slider: {
        label: 'Slider',
        breakX: 0.6,
        breakY: -0.3,
        trailWidth: 2.2,
        speed: 0.85
    },
    curveball: {
        label: 'Curveball',
        breakX: 0.2,
        breakY: -0.8,
        trailWidth: 2.0,
        speed: 0.78
    },
    changeup: {
        label: 'Changeup',
        breakX: -0.2,
        breakY: -0.4,
        trailWidth: 2.0,
        speed: 0.82
    },
    splitter: {
        label: 'Splitter',
        breakX: 0,
        breakY: -0.7,
        trailWidth: 2.0,
        speed: 0.84
    },
    knuckleball: {
        label: 'Knuckleball',
        breakX: 0.4,
        breakY: -0.4,
        trailWidth: 1.8,
        speed: 0.7
    }
};

/**
 * Default fielder positions in degrees from home plate (0 = straight to center field).
 * Distance is from home plate in feet.
 */
const FIELDER_POSITIONS = {
    pitcher:    { angle: 0,    distance: 60 },
    catcher:    { angle: 180,  distance: 3 },
    first:      { angle: 45,   distance: 90 },
    second:     { angle: 15,   distance: 120 },
    shortstop:  { angle: -15,  distance: 120 },
    third:      { angle: -45,  distance: 90 },
    left:       { angle: -45,  distance: 260 },
    center:     { angle: 0,    distance: 280 },
    right:      { angle: 45,   distance: 260 }
};

/**
 * Animation and timing configuration.
 */
const TIMING = {
    // Milliseconds for pitch to travel from mound to plate
    pitchDuration: 800,
    // Pause after pitch arrives before showing outcome
    outcomeDelay: 300,
    // Duration of outcome display before next pitch
    outcomeDuration: 1200,
    // Pause between pitches
    pitchGap: 600,
    // Duration for hit ball to travel to its landing spot
    hitTravelDuration: 1500,
    // Duration of the batter swing animation
    swingDuration: 200,
    // Fade-in duration for UI elements
    fadeIn: 300,
    // How long to show final result before enabling replay
    finalResultDuration: 2000
};

/**
 * Easing functions for smooth animation.
 */
const EASING = {
    /** Linear interpolation */
    linear: t => t,

    /** Ease out cubic - decelerating */
    easeOutCubic: t => 1 - Math.pow(1 - t, 3),

    /** Ease in cubic - accelerating */
    easeInCubic: t => t * t * t,

    /** Ease in-out cubic */
    easeInOutCubic: t => t < 0.5
        ? 4 * t * t * t
        : 1 - Math.pow(-2 * t + 2, 3) / 2,

    /** Ease out quad */
    easeOutQuad: t => 1 - (1 - t) * (1 - t),

    /** Ease in quad */
    easeInQuad: t => t * t,

    /** Bounce effect */
    easeOutBounce: t => {
        const n1 = 7.5625;
        const d1 = 2.75;
        if (t < 1 / d1) return n1 * t * t;
        if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
        if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
        return n1 * (t -= 2.625 / d1) * t + 0.984375;
    }
};
