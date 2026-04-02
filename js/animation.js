/**
 * animation.js
 * Animation engine that sequences through an at-bat, coordinating timing,
 * pitch delivery, outcome display, and hit trajectories.
 *
 * Operates as a state machine:
 *   IDLE -> PITCH_WINDUP -> PITCH_DELIVERY -> OUTCOME_SHOW ->
 *   (if hit) HIT_TRAVEL -> RESULT_SHOW -> COMPLETE
 *   (if not last pitch) -> next PITCH_WINDUP
 */

const Animation = (() => {

    // ─── State machine ──────────────────────────────────────────────

    const STATE = {
        IDLE: 'idle',
        PITCH_WINDUP: 'pitch_windup',
        PITCH_DELIVERY: 'pitch_delivery',
        BATTER_SWING: 'batter_swing',
        OUTCOME_SHOW: 'outcome_show',
        HIT_TRAVEL: 'hit_travel',
        RESULT_SHOW: 'result_show',
        COMPLETE: 'complete'
    };

    let state = STATE.IDLE;
    let atBat = null;              // Parsed at-bat data
    let counts = null;             // Pre-computed count progression
    let currentPitchIndex = 0;     // Index into atBat.pitches
    let stateStartTime = 0;       // Timestamp when current state began
    let animationFrameId = null;  // requestAnimationFrame handle
    let trail = [];                // Pitch trail positions
    let completedPitches = [];     // Pitches that have already been shown
    let onCompleteCallback = null; // Called when sequence finishes

    // ─── Public API ─────────────────────────────────────────────────

    /**
     * Start playing an at-bat sequence.
     *
     * @param {object} parsedAtBat - Validated at-bat from Parser.parse()
     * @param {Function} [onComplete] - Callback when the sequence finishes
     */
    function play(parsedAtBat, onComplete) {
        stop();

        atBat = parsedAtBat;
        counts = Parser.computeCounts(atBat.pitches);
        currentPitchIndex = 0;
        completedPitches = [];
        trail = [];
        onCompleteCallback = onComplete || null;

        transition(STATE.PITCH_WINDUP);
        tick(performance.now());
    }

    /**
     * Stop the current animation and reset to idle.
     */
    function stop() {
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
        state = STATE.IDLE;
        atBat = null;
        counts = null;
        currentPitchIndex = 0;
        completedPitches = [];
        trail = [];
    }

    /**
     * Check if an animation is currently running.
     */
    function isPlaying() {
        return state !== STATE.IDLE && state !== STATE.COMPLETE;
    }

    /**
     * Check if animation has completed.
     */
    function isComplete() {
        return state === STATE.COMPLETE;
    }

    // ─── State transitions ──────────────────────────────────────────

    function transition(newState) {
        state = newState;
        stateStartTime = performance.now();
        trail = [];
    }

    /**
     * Compute elapsed time in current state.
     */
    function elapsed(now) {
        return now - stateStartTime;
    }

    // ─── Main render loop ───────────────────────────────────────────

    function tick(now) {
        if (state === STATE.IDLE) return;

        const pitch = atBat.pitches[currentPitchIndex];
        const count = currentPitchIndex > 0 ? counts[currentPitchIndex - 1] : { balls: 0, strikes: 0 };
        const dt = elapsed(now);

        // Clear and draw static elements
        Renderer.clear();
        Renderer.drawField();
        Renderer.drawFielders();
        Renderer.drawStrikeZone();
        Renderer.drawPreviousPitchLocations(completedPitches);

        // Draw count panel with current count
        Renderer.drawCountPanel(
            count.balls,
            count.strikes,
            atBat.batter.name,
            atBat.pitcher.name
        );

        // State-specific rendering
        switch (state) {
            case STATE.PITCH_WINDUP:
                renderWindup(now, dt, pitch);
                break;
            case STATE.PITCH_DELIVERY:
                renderDelivery(now, dt, pitch);
                break;
            case STATE.BATTER_SWING:
                renderSwing(now, dt, pitch);
                break;
            case STATE.OUTCOME_SHOW:
                renderOutcome(now, dt, pitch);
                break;
            case STATE.HIT_TRAVEL:
                renderHitTravel(now, dt, pitch);
                break;
            case STATE.RESULT_SHOW:
                renderResult(now, dt, pitch);
                break;
            case STATE.COMPLETE:
                renderComplete(now);
                return; // Don't request another frame
        }

        animationFrameId = requestAnimationFrame(tick);
    }

    // ─── State renderers ────────────────────────────────────────────

    function renderWindup(now, dt, pitch) {
        Renderer.drawPitcher(atBat.pitcher.hand);
        Renderer.drawBatter(atBat.batter.hand, 'stance');

        Renderer.drawPitchInfoPanel(
            pitch,
            currentPitchIndex + 1,
            atBat.pitches.length,
            null
        );

        // Windup duration: brief pause before delivery
        const windupDuration = 500;
        if (dt >= windupDuration) {
            transition(STATE.PITCH_DELIVERY);
        }
    }

    function renderDelivery(now, dt, pitch) {
        const config = PITCH_CONFIG[pitch.type] || PITCH_CONFIG.fastball;
        const duration = TIMING.pitchDuration / config.speed;
        const progress = Math.min(dt / duration, 1);
        const easedProgress = EASING.easeInQuad(progress);

        Renderer.drawPitcher(atBat.pitcher.hand);
        Renderer.drawBatter(atBat.batter.hand, 'stance');

        // Build trail
        const target = Renderer.getPitchTarget(pitch);
        const pos = Renderer.computePitchPosition(pitch, easedProgress, target.x, target.y);
        trail.push({ x: pos.x, y: pos.y });

        // Keep trail length manageable
        if (trail.length > 30) trail.shift();

        Renderer.drawPitchBall(pitch, easedProgress, trail);

        Renderer.drawPitchInfoPanel(
            pitch,
            currentPitchIndex + 1,
            atBat.pitches.length,
            null
        );

        if (progress >= 1) {
            // Pitch arrived at the plate
            const needsSwing = pitch.outcome === 'strike_swinging' ||
                               pitch.outcome === 'foul' ||
                               pitch.outcome === 'hit';
            if (needsSwing) {
                transition(STATE.BATTER_SWING);
            } else {
                transition(STATE.OUTCOME_SHOW);
            }
        }
    }

    function renderSwing(now, dt, pitch) {
        const progress = Math.min(dt / TIMING.swingDuration, 1);

        Renderer.drawPitcher(atBat.pitcher.hand);
        Renderer.drawBatter(atBat.batter.hand, 'swing', EASING.easeOutCubic(progress));

        // Show ball at final position
        Renderer.drawPitchLocation(pitch, 1);

        Renderer.drawPitchInfoPanel(
            pitch,
            currentPitchIndex + 1,
            atBat.pitches.length,
            null
        );

        if (progress >= 1) {
            if (pitch.outcome === 'hit' && pitch.hit) {
                transition(STATE.HIT_TRAVEL);
            } else {
                transition(STATE.OUTCOME_SHOW);
            }
        }
    }

    function renderOutcome(now, dt, pitch) {
        Renderer.drawPitcher(atBat.pitcher.hand);

        const isSwingOutcome = pitch.outcome === 'strike_swinging' || pitch.outcome === 'foul';
        Renderer.drawBatter(atBat.batter.hand, isSwingOutcome ? 'swing' : 'stance', isSwingOutcome ? 1 : 0);

        Renderer.drawPitchLocation(pitch, 1);

        const outcomeText = formatOutcome(pitch);
        Renderer.drawPitchInfoPanel(
            pitch,
            currentPitchIndex + 1,
            atBat.pitches.length,
            outcomeText
        );

        const showDuration = TIMING.outcomeDuration;
        if (dt >= showDuration) {
            // Record this pitch as completed
            completedPitches.push(pitch);
            const countState = counts[currentPitchIndex];

            if (countState.isTerminal) {
                // At-bat is over
                transition(STATE.RESULT_SHOW);
            } else {
                // Move to next pitch
                currentPitchIndex++;
                transition(STATE.PITCH_WINDUP);
            }
        }
    }

    function renderHitTravel(now, dt, pitch) {
        Renderer.drawPitcher(atBat.pitcher.hand);
        Renderer.drawBatter(atBat.batter.hand, 'swing', 1);

        const progress = Math.min(dt / TIMING.hitTravelDuration, 1);
        Renderer.drawHitBall(pitch.hit, progress);

        const outcomeText = formatHitResult(pitch.hit);
        Renderer.drawPitchInfoPanel(
            pitch,
            currentPitchIndex + 1,
            atBat.pitches.length,
            outcomeText
        );

        if (progress >= 1) {
            completedPitches.push(pitch);
            transition(STATE.RESULT_SHOW);
        }
    }

    function renderResult(now, dt, pitch) {
        Renderer.drawPitcher(atBat.pitcher.hand);
        Renderer.drawBatter(atBat.batter.hand, 'stance');

        // Show the hit ball at final position if applicable
        if (pitch.outcome === 'hit' && pitch.hit) {
            Renderer.drawHitBall(pitch.hit, 1);
        }

        // Determine final result text
        const resultInfo = computeFinalResult();
        const bannerAlpha = Math.min(dt / TIMING.fadeIn, 1);
        Renderer.drawResultBanner(resultInfo.text, resultInfo.color, bannerAlpha);

        // Draw final count
        const finalCount = counts[currentPitchIndex];
        Renderer.drawCountPanel(
            finalCount.balls,
            finalCount.strikes,
            atBat.batter.name,
            atBat.pitcher.name
        );

        if (dt >= TIMING.finalResultDuration) {
            state = STATE.COMPLETE;
            if (onCompleteCallback) onCompleteCallback();
        }
    }

    function renderComplete(now) {
        // Final static frame
        Renderer.clear();
        Renderer.drawField();
        Renderer.drawFielders();
        Renderer.drawStrikeZone();
        Renderer.drawPreviousPitchLocations(completedPitches);
        Renderer.drawPitcher(atBat.pitcher.hand);
        Renderer.drawBatter(atBat.batter.hand, 'stance');

        const lastPitch = atBat.pitches[currentPitchIndex];
        if (lastPitch.outcome === 'hit' && lastPitch.hit) {
            Renderer.drawHitBall(lastPitch.hit, 1);
        }

        const finalCount = counts[currentPitchIndex];
        Renderer.drawCountPanel(
            finalCount.balls,
            finalCount.strikes,
            atBat.batter.name,
            atBat.pitcher.name
        );

        const resultInfo = computeFinalResult();
        Renderer.drawResultBanner(resultInfo.text, resultInfo.color, 1);
    }

    // ─── Helpers ────────────────────────────────────────────────────

    /**
     * Format a pitch outcome for display.
     */
    function formatOutcome(pitch) {
        const map = {
            ball: 'Ball',
            strike_looking: 'Called Strike',
            strike_swinging: 'Swinging Strike',
            foul: 'Foul Ball',
            hit: 'In Play',
            hit_by_pitch: 'Hit By Pitch'
        };
        return map[pitch.outcome] || pitch.outcome;
    }

    /**
     * Format a hit result for display.
     */
    function formatHitResult(hit) {
        const map = {
            single: 'Single',
            double: 'Double',
            triple: 'Triple',
            home_run: 'Home Run!',
            out: 'Out',
            error: 'Error',
            fielders_choice: "Fielder's Choice",
            sacrifice: 'Sacrifice',
            double_play: 'Double Play'
        };
        return map[hit.result] || hit.result;
    }

    /**
     * Compute the final at-bat result text and color.
     */
    function computeFinalResult() {
        const lastPitch = atBat.pitches[currentPitchIndex];
        const finalCount = counts[currentPitchIndex];

        if (lastPitch.outcome === 'hit' && lastPitch.hit) {
            const resultText = formatHitResult(lastPitch.hit).toUpperCase();
            const color = COLORS.hitTrajectory[lastPitch.hit.result] || COLORS.text;
            return { text: resultText, color };
        }

        if (lastPitch.outcome === 'hit_by_pitch') {
            return { text: 'HIT BY PITCH', color: COLORS.outcomes.hit_by_pitch };
        }

        if (finalCount.strikes >= 3) {
            const wasLooking = lastPitch.outcome === 'strike_looking';
            return {
                text: wasLooking ? 'CALLED STRIKE THREE' : 'STRIKEOUT',
                color: COLORS.outcomes.strike_looking
            };
        }

        if (finalCount.balls >= 4) {
            return { text: 'BASE ON BALLS', color: COLORS.outcomes.ball };
        }

        return { text: 'AT-BAT COMPLETE', color: COLORS.text };
    }

    return { play, stop, isPlaying, isComplete };
})();
