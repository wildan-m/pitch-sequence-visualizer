/**
 * parser.js
 * Validates and normalizes at-bat JSON input into a consistent internal format
 * consumed by the renderer and animation engine.
 */

const Parser = (() => {

    const VALID_PITCH_TYPES = new Set(Object.keys(PITCH_CONFIG));

    const VALID_OUTCOMES = new Set([
        'ball', 'strike_looking', 'strike_swinging', 'foul', 'hit', 'hit_by_pitch'
    ]);

    const VALID_HIT_TYPES = new Set([
        'ground_ball', 'line_drive', 'fly_ball', 'popup'
    ]);

    const VALID_HIT_RESULTS = new Set([
        'single', 'double', 'triple', 'home_run', 'out', 'error', 'fielders_choice',
        'sacrifice', 'double_play'
    ]);

    /**
     * Parse and validate at-bat JSON. Returns the normalized object or throws
     * a descriptive error for invalid input.
     *
     * @param {string|object} input - Raw JSON string or pre-parsed object
     * @returns {object} Validated at-bat data
     */
    function parse(input) {
        let data;

        if (typeof input === 'string') {
            try {
                data = JSON.parse(input);
            } catch (e) {
                throw new Error(`Invalid JSON: ${e.message}`);
            }
        } else if (typeof input === 'object' && input !== null) {
            data = input;
        } else {
            throw new Error('Input must be a JSON string or object.');
        }

        return validateAtBat(data);
    }

    /**
     * Validate the top-level at-bat structure.
     */
    function validateAtBat(data) {
        if (!data.batter || typeof data.batter !== 'object') {
            throw new Error('Missing or invalid "batter" object.');
        }
        if (!data.pitcher || typeof data.pitcher !== 'object') {
            throw new Error('Missing or invalid "pitcher" object.');
        }
        if (!Array.isArray(data.pitches) || data.pitches.length === 0) {
            throw new Error('"pitches" must be a non-empty array.');
        }
        if (data.pitches.length > 30) {
            throw new Error('At-bat exceeds maximum of 30 pitches.');
        }

        const batter = validatePlayer(data.batter, 'batter');
        const pitcher = validatePlayer(data.pitcher, 'pitcher');
        const pitches = data.pitches.map((p, i) => validatePitch(p, i));

        return { batter, pitcher, pitches };
    }

    /**
     * Validate a player (batter or pitcher).
     */
    function validatePlayer(player, role) {
        const name = player.name || `Unknown ${role}`;
        let hand = (player.hand || 'right').toLowerCase();
        if (hand !== 'left' && hand !== 'right') {
            hand = 'right';
        }
        return { name, hand };
    }

    /**
     * Validate a single pitch entry.
     */
    function validatePitch(pitch, index) {
        const prefix = `Pitch ${index + 1}`;

        // Pitch type
        let type = (pitch.type || 'fastball').toLowerCase().replace(/\s+/g, '');
        if (!VALID_PITCH_TYPES.has(type)) {
            // Attempt fuzzy matching for common aliases
            type = resolvePitchType(type);
        }

        // Velocity
        let velocity = Number(pitch.velocity);
        if (isNaN(velocity) || velocity < 40 || velocity > 110) {
            velocity = PITCH_CONFIG[type] ? Math.round(90 * PITCH_CONFIG[type].speed) : 90;
        }

        // Location (normalized 0-1 for both axes)
        let location = { x: 0.5, y: 0.5 };
        if (pitch.location && typeof pitch.location === 'object') {
            location.x = clamp(Number(pitch.location.x) || 0.5, 0, 1);
            location.y = clamp(Number(pitch.location.y) || 0.5, 0, 1);
        }

        // Outcome
        let outcome = (pitch.outcome || 'ball').toLowerCase().replace(/\s+/g, '_');
        if (!VALID_OUTCOMES.has(outcome)) {
            console.warn(`${prefix}: unknown outcome "${pitch.outcome}", defaulting to "ball".`);
            outcome = 'ball';
        }

        const result = { type, velocity, location, outcome };

        // Hit details (only when outcome is "hit")
        if (outcome === 'hit' && pitch.hit) {
            result.hit = validateHit(pitch.hit, prefix);
        } else if (outcome === 'hit' && !pitch.hit) {
            // Provide a reasonable default hit
            result.hit = {
                type: 'line_drive',
                direction: 0,
                distance: 200,
                result: 'single'
            };
        }

        return result;
    }

    /**
     * Validate hit details.
     */
    function validateHit(hit, prefix) {
        let type = (hit.type || 'line_drive').toLowerCase().replace(/\s+/g, '_');
        if (!VALID_HIT_TYPES.has(type)) {
            type = 'line_drive';
        }

        // Direction in degrees: -45 (left field line) to 45 (right field line), 0 = center
        let direction = Number(hit.direction);
        if (isNaN(direction)) direction = 0;
        direction = clamp(direction, -45, 45);

        // Distance in feet
        let distance = Number(hit.distance);
        if (isNaN(distance) || distance < 0) distance = 200;
        distance = clamp(distance, 10, 500);

        let result = (hit.result || 'single').toLowerCase().replace(/\s+/g, '_');
        if (!VALID_HIT_RESULTS.has(result)) {
            result = 'single';
        }

        return { type, direction, distance, result };
    }

    /**
     * Attempt to match common pitch type aliases.
     */
    function resolvePitchType(raw) {
        const aliases = {
            'four-seam': 'fastball', 'fourseam': 'fastball', '4seam': 'fastball',
            'two-seam': 'sinker', 'twoseam': 'sinker', '2seam': 'sinker',
            'curve': 'curveball', '12-6': 'curveball',
            'change': 'changeup', 'offspeed': 'changeup',
            'split': 'splitter', 'splitfinger': 'splitter',
            'knuckle': 'knuckleball',
            'cut': 'cutter', 'cutfastball': 'cutter',
            'slide': 'slider'
        };
        return aliases[raw] || 'fastball';
    }

    /**
     * Clamp a number between min and max.
     */
    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    /**
     * Compute the running count (balls, strikes) at each pitch index,
     * and whether the at-bat ends after that pitch.
     *
     * @param {object[]} pitches - Validated pitch array
     * @returns {object[]} Array of { balls, strikes, isTerminal }
     */
    function computeCounts(pitches) {
        let balls = 0;
        let strikes = 0;
        const counts = [];

        for (let i = 0; i < pitches.length; i++) {
            const p = pitches[i];
            let isTerminal = false;

            switch (p.outcome) {
                case 'ball':
                    balls++;
                    if (balls >= 4) isTerminal = true;
                    break;
                case 'hit_by_pitch':
                    isTerminal = true;
                    break;
                case 'strike_looking':
                case 'strike_swinging':
                    strikes++;
                    if (strikes >= 3) isTerminal = true;
                    break;
                case 'foul':
                    if (strikes < 2) strikes++;
                    break;
                case 'hit':
                    isTerminal = true;
                    break;
            }

            counts.push({ balls, strikes, isTerminal });
        }

        return counts;
    }

    return { parse, computeCounts };
})();
