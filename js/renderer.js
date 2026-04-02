/**
 * renderer.js
 * Canvas rendering engine for the baseball field, strike zone, players,
 * pitch trajectories, and hit ball paths.
 *
 * The renderer operates in a coordinate system where home plate is at the
 * bottom center of the canvas. All positions are computed relative to the
 * canvas dimensions so the visualization scales to any size.
 */

const Renderer = (() => {

    /** @type {CanvasRenderingContext2D} */
    let ctx;
    /** @type {number} Canvas width */
    let W;
    /** @type {number} Canvas height */
    let H;

    // Derived layout values (computed on resize)
    let plateX, plateY;        // Home plate center in pixels
    let moundX, moundY;        // Pitcher's mound center in pixels
    let scale;                 // Pixels per foot
    let szLeft, szRight;       // Strike zone horizontal bounds (px)
    let szTop, szBottom;       // Strike zone vertical bounds (px) — in canvas coords (top < bottom)

    /**
     * Initialize or re-initialize the renderer for a canvas element.
     *
     * @param {HTMLCanvasElement} canvas
     */
    function init(canvas) {
        ctx = canvas.getContext('2d');
        resize(canvas);
    }

    /**
     * Recompute layout dimensions when the canvas size changes.
     *
     * @param {HTMLCanvasElement} canvas
     */
    function resize(canvas) {
        W = canvas.width;
        H = canvas.height;

        // Home plate sits near the bottom center
        plateX = W / 2;
        plateY = H * 0.85;

        // Scale: we want the pitcher's mound to be visible with some margin.
        // Map 70 feet (mound + some buffer) to about 50% of canvas height.
        scale = (H * 0.50) / 70;

        moundX = plateX;
        moundY = plateY - FIELD.moundDistance * scale;

        // Strike zone in canvas coordinates.
        // Width: 17 inches = 1.417 feet, rendered wider for visibility.
        const szHalfW = (FIELD.strikeZoneWidth / 2) * scale * 3; // exaggerated for visibility
        szLeft = plateX - szHalfW;
        szRight = plateX + szHalfW;

        // Height: mapped proportionally, exaggerated for readability.
        const szH = (FIELD.strikeZoneTop - FIELD.strikeZoneBottom) * scale * 3;
        const szCenterY = plateY - 12 * scale; // slightly above plate
        szTop = szCenterY - szH / 2;
        szBottom = szCenterY + szH / 2;
    }

    // ─── Drawing primitives ─────────────────────────────────────────

    /**
     * Clear the entire canvas.
     */
    function clear() {
        ctx.fillStyle = COLORS.background;
        ctx.fillRect(0, 0, W, H);
    }

    /**
     * Draw the baseball field background (top-down perspective).
     */
    function drawField() {
        // Outfield grass (large triangle / wedge)
        ctx.save();
        ctx.beginPath();
        const wallDist = FIELD.outfieldWall * scale * 0.55;
        // Fan from home plate
        ctx.moveTo(plateX, plateY);
        const leftAngle = Math.PI / 2 + Math.PI / 4;  // 135 degrees
        const rightAngle = Math.PI / 2 - Math.PI / 4;  // 45 degrees
        // Draw arc for outfield wall
        const arcCX = plateX;
        const arcCY = plateY;
        ctx.arc(arcCX, arcCY, wallDist, -leftAngle, -rightAngle);
        ctx.closePath();
        ctx.fillStyle = COLORS.field;
        ctx.fill();

        // Infield dirt circle
        const infieldR = FIELD.infieldRadius * scale * 0.55;
        ctx.beginPath();
        ctx.arc(plateX, plateY - 45 * scale, infieldR, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.dirtInfield;
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Base paths
        ctx.strokeStyle = COLORS.fieldLines;
        ctx.lineWidth = 1.5;
        const baseLen = FIELD.basePath * scale * 0.55;

        // First base line
        const fb = polarToCanvas(plateX, plateY, -Math.PI / 4, wallDist);
        ctx.beginPath();
        ctx.moveTo(plateX, plateY);
        ctx.lineTo(fb.x, fb.y);
        ctx.stroke();

        // Third base line
        const tb = polarToCanvas(plateX, plateY, -3 * Math.PI / 4, wallDist);
        ctx.beginPath();
        ctx.moveTo(plateX, plateY);
        ctx.lineTo(tb.x, tb.y);
        ctx.stroke();

        // Base diamonds
        const bases = [
            polarToCanvas(plateX, plateY, -Math.PI / 4, baseLen),       // 1st
            { x: plateX, y: plateY - baseLen * Math.sqrt(2) },          // 2nd
            polarToCanvas(plateX, plateY, -3 * Math.PI / 4, baseLen),   // 3rd
        ];
        ctx.fillStyle = '#ffffff';
        bases.forEach(b => {
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-4, -4, 8, 8);
            ctx.restore();
        });

        // Home plate
        drawHomePlate(plateX, plateY);

        // Pitcher's mound
        ctx.beginPath();
        ctx.arc(moundX, moundY, 4, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.mound;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Outfield wall arc
        ctx.beginPath();
        ctx.arc(arcCX, arcCY, wallDist, -leftAngle, -rightAngle);
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.restore();
    }

    /**
     * Draw home plate pentagon.
     */
    function drawHomePlate(cx, cy) {
        const s = 6;
        ctx.beginPath();
        ctx.moveTo(cx, cy + s);
        ctx.lineTo(cx - s, cy + s * 0.4);
        ctx.lineTo(cx - s * 0.7, cy - s * 0.5);
        ctx.lineTo(cx + s * 0.7, cy - s * 0.5);
        ctx.lineTo(cx + s, cy + s * 0.4);
        ctx.closePath();
        ctx.fillStyle = COLORS.plate;
        ctx.fill();
    }

    /**
     * Draw the strike zone overlay.
     */
    function drawStrikeZone() {
        ctx.fillStyle = COLORS.strikeZone;
        ctx.fillRect(szLeft, szTop, szRight - szLeft, szBottom - szTop);

        ctx.strokeStyle = COLORS.strikeZoneBorder;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(szLeft, szTop, szRight - szLeft, szBottom - szTop);
        ctx.setLineDash([]);

        // Interior grid (3x3 zones)
        const thirdW = (szRight - szLeft) / 3;
        const thirdH = (szBottom - szTop) / 3;
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 0.5;
        for (let i = 1; i < 3; i++) {
            // Vertical
            ctx.beginPath();
            ctx.moveTo(szLeft + thirdW * i, szTop);
            ctx.lineTo(szLeft + thirdW * i, szBottom);
            ctx.stroke();
            // Horizontal
            ctx.beginPath();
            ctx.moveTo(szLeft, szTop + thirdH * i);
            ctx.lineTo(szRight, szTop + thirdH * i);
            ctx.stroke();
        }
    }

    /**
     * Draw a simple batter figure.
     *
     * @param {string} hand - "left" or "right"
     * @param {string} state - "stance", "swing", "watch"
     * @param {number} swingProgress - 0-1 for swing animation
     */
    function drawBatter(hand, state = 'stance', swingProgress = 0) {
        const mirror = hand === 'left' ? -1 : 1;
        const bx = plateX + mirror * 22;
        const by = plateY - 5;

        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(mirror, 1);

        ctx.strokeStyle = COLORS.batter;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Head
        ctx.beginPath();
        ctx.arc(0, -32, 5, 0, Math.PI * 2);
        ctx.stroke();

        // Helmet brim
        ctx.beginPath();
        ctx.moveTo(-6, -33);
        ctx.lineTo(-10, -33);
        ctx.stroke();

        // Body
        ctx.beginPath();
        ctx.moveTo(0, -27);
        ctx.lineTo(0, -10);
        ctx.stroke();

        // Legs
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(-6, 4);
        ctx.moveTo(0, -10);
        ctx.lineTo(6, 4);
        ctx.stroke();

        // Arms + bat
        if (state === 'swing') {
            const angle = -Math.PI * 0.3 + swingProgress * Math.PI * 0.8;
            // Back arm drives forward
            ctx.beginPath();
            ctx.moveTo(0, -22);
            const handX = Math.cos(angle) * 12;
            const handY = -22 + Math.sin(angle) * 12;
            ctx.lineTo(handX, handY);
            ctx.stroke();

            // Bat extends from hands
            const batAngle = angle - Math.PI * 0.15;
            ctx.beginPath();
            ctx.moveTo(handX, handY);
            ctx.lineTo(handX + Math.cos(batAngle) * 20, handY + Math.sin(batAngle) * 20);
            ctx.lineWidth = 3;
            ctx.stroke();
        } else {
            // Resting stance: bat over shoulder
            ctx.beginPath();
            ctx.moveTo(0, -22);
            ctx.lineTo(-5, -20);
            ctx.stroke();
            // Bat angled up
            ctx.beginPath();
            ctx.moveTo(-5, -20);
            ctx.lineTo(-2, -42);
            ctx.lineWidth = 3;
            ctx.stroke();
        }

        ctx.restore();
    }

    /**
     * Draw a simple pitcher figure on the mound.
     *
     * @param {string} hand - "left" or "right"
     */
    function drawPitcher(hand) {
        const mirror = hand === 'left' ? -1 : 1;

        ctx.save();
        ctx.translate(moundX, moundY);

        ctx.strokeStyle = COLORS.pitcher;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';

        // Head
        ctx.beginPath();
        ctx.arc(0, -18, 3.5, 0, Math.PI * 2);
        ctx.stroke();

        // Cap
        ctx.beginPath();
        ctx.moveTo(-4, -19);
        ctx.lineTo(4, -19);
        ctx.stroke();

        // Body
        ctx.beginPath();
        ctx.moveTo(0, -14.5);
        ctx.lineTo(0, -4);
        ctx.stroke();

        // Legs
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(-4, 5);
        ctx.moveTo(0, -4);
        ctx.lineTo(4, 5);
        ctx.stroke();

        // Arms at sides
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(mirror * 6, -7);
        ctx.moveTo(0, -12);
        ctx.lineTo(mirror * -6, -7);
        ctx.stroke();

        ctx.restore();
    }

    /**
     * Draw fielder positions as small circles with labels.
     */
    function drawFielders() {
        const positions = [
            { label: 'LF', angle: -45, dist: 260 },
            { label: 'CF', angle: 0, dist: 280 },
            { label: 'RF', angle: 45, dist: 260 },
            { label: 'SS', angle: -15, dist: 120 },
            { label: '2B', angle: 15, dist: 120 },
            { label: '1B', angle: 40, dist: 95 },
            { label: '3B', angle: -40, dist: 95 },
        ];

        positions.forEach(pos => {
            const rad = (-90 + pos.angle) * Math.PI / 180;
            const d = pos.dist * scale * 0.55;
            const fx = plateX + Math.cos(rad) * d;
            const fy = plateY + Math.sin(rad) * d;

            // Dot
            ctx.beginPath();
            ctx.arc(fx, fy, 4, 0, Math.PI * 2);
            ctx.fillStyle = COLORS.fielder;
            ctx.fill();

            // Label
            ctx.fillStyle = COLORS.textSecondary;
            ctx.font = '9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(pos.label, fx, fy - 8);
        });
    }

    // ─── Pitch rendering ────────────────────────────────────────────

    /**
     * Draw a pitch ball at a given progress along its trajectory.
     *
     * @param {object} pitch - Validated pitch data
     * @param {number} progress - 0 (at mound) to 1 (at plate)
     * @param {object[]} trail - Array of previous positions for trail effect
     */
    function drawPitchBall(pitch, progress, trail) {
        const config = PITCH_CONFIG[pitch.type] || PITCH_CONFIG.fastball;
        const color = COLORS.pitchTrails[pitch.type] || COLORS.pitchTrails.default;

        // Target position in strike zone coordinates
        const targetX = szLeft + pitch.location.x * (szRight - szLeft);
        const targetY = szTop + pitch.location.y * (szBottom - szTop);

        // Current position with break applied
        const pos = computePitchPosition(pitch, progress, targetX, targetY);

        // Draw trail
        if (trail && trail.length > 1) {
            ctx.beginPath();
            ctx.moveTo(trail[0].x, trail[0].y);
            for (let i = 1; i < trail.length; i++) {
                ctx.lineTo(trail[i].x, trail[i].y);
            }
            ctx.lineTo(pos.x, pos.y);
            ctx.strokeStyle = color;
            ctx.globalAlpha = 0.4;
            ctx.lineWidth = config.trailWidth;
            ctx.stroke();
            ctx.globalAlpha = 1;
        }

        // Ball shadow
        ctx.beginPath();
        ctx.arc(pos.x + 2, pos.y + 2, 5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.ballShadow;
        ctx.fill();

        // Ball
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.ball;
        ctx.fill();

        // Glow effect matching pitch color
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;

        return pos;
    }

    /**
     * Compute the (x, y) position of a pitch at a given progress.
     * Applies horizontal/vertical break as a bezier-like curve.
     */
    function computePitchPosition(pitch, progress, targetX, targetY) {
        const config = PITCH_CONFIG[pitch.type] || PITCH_CONFIG.fastball;

        // Start at mound
        const startX = moundX;
        const startY = moundY;

        // Linear interpolation toward target
        const linearX = startX + (targetX - startX) * progress;
        const linearY = startY + (targetY - startY) * progress;

        // Break is applied as a sine curve that peaks at the midpoint
        const breakFactor = Math.sin(progress * Math.PI);
        const breakXPx = config.breakX * scale * 8 * breakFactor;
        const breakYPx = config.breakY * scale * 4 * breakFactor;

        return {
            x: linearX + breakXPx,
            y: linearY + breakYPx
        };
    }

    /**
     * Draw the pitch location marker in the strike zone (after pitch arrives).
     *
     * @param {object} pitch - Validated pitch data
     * @param {number} alpha - Opacity (0-1)
     */
    function drawPitchLocation(pitch, alpha = 1) {
        const color = COLORS.outcomes[pitch.outcome] || COLORS.outcomes.ball;
        const cx = szLeft + pitch.location.x * (szRight - szLeft);
        const cy = szTop + pitch.location.y * (szBottom - szTop);

        ctx.save();
        ctx.globalAlpha = alpha;

        // Outer ring
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Inner dot
        ctx.beginPath();
        ctx.arc(cx, cy, 3, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        ctx.restore();
    }

    /**
     * Draw previously completed pitch locations as faded markers.
     *
     * @param {object[]} pitches - Array of completed pitches
     */
    function drawPreviousPitchLocations(pitches) {
        pitches.forEach((pitch, i) => {
            drawPitchLocation(pitch, 0.25);
        });
    }

    // ─── Hit ball rendering ─────────────────────────────────────────

    /**
     * Draw the ball traveling into the field after a hit.
     *
     * @param {object} hit - Validated hit data
     * @param {number} progress - 0 (contact) to 1 (landing)
     * @returns {{x: number, y: number}} Current ball position
     */
    function drawHitBall(hit, progress) {
        const color = COLORS.hitTrajectory[hit.result] || COLORS.hitTrajectory.out;

        // Convert direction (degrees) and distance (feet) to canvas coords
        const rad = (-90 + hit.direction) * Math.PI / 180;
        const dist = hit.distance * scale * 0.55;
        const landX = plateX + Math.cos(rad) * dist;
        const landY = plateY + Math.sin(rad) * dist;

        // Current position (eased)
        const t = EASING.easeOutQuad(progress);
        const cx = plateX + (landX - plateX) * t;
        const cy = plateY + (landY - plateY) * t;

        // Height arc for fly balls and line drives
        let heightOffset = 0;
        if (hit.type === 'fly_ball' || hit.type === 'popup') {
            heightOffset = Math.sin(progress * Math.PI) * 30;
        } else if (hit.type === 'line_drive') {
            heightOffset = Math.sin(progress * Math.PI) * 12;
        }

        // Trail
        ctx.beginPath();
        ctx.moveTo(plateX, plateY);
        // Quadratic curve through the arc peak
        const midX = (plateX + landX) / 2;
        const midY = (plateY + landY) / 2 - heightOffset * 2;
        ctx.quadraticCurveTo(midX, midY, cx, cy - heightOffset);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // Ball
        ctx.beginPath();
        ctx.arc(cx, cy - heightOffset, 4, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.ball;
        ctx.fill();

        // Glow
        ctx.beginPath();
        ctx.arc(cx, cy - heightOffset, 7, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.3;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Landing marker when complete
        if (progress >= 0.95) {
            ctx.beginPath();
            ctx.arc(landX, landY, 6, 0, Math.PI * 2);
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.stroke();

            // Distance label
            ctx.fillStyle = color;
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${hit.distance} ft`, landX, landY - 12);
        }

        return { x: cx, y: cy - heightOffset };
    }

    // ─── UI overlays ────────────────────────────────────────────────

    /**
     * Draw the count display panel.
     *
     * @param {number} balls
     * @param {number} strikes
     * @param {string} batterName
     * @param {string} pitcherName
     */
    function drawCountPanel(balls, strikes, batterName, pitcherName) {
        const px = 12;
        const py = 12;
        const pw = 180;
        const ph = 80;

        // Panel background
        ctx.fillStyle = COLORS.panelBg;
        ctx.strokeStyle = COLORS.panelBorder;
        ctx.lineWidth = 1;
        roundRect(px, py, pw, ph, 6);
        ctx.fill();
        ctx.stroke();

        // Player names
        ctx.fillStyle = COLORS.textSecondary;
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`AB: ${batterName}`, px + 10, py + 18);
        ctx.fillText(`P:  ${pitcherName}`, px + 10, py + 32);

        // Count
        ctx.font = 'bold 22px monospace';
        ctx.fillStyle = COLORS.text;
        ctx.fillText(`${balls} - ${strikes}`, px + 10, py + 62);

        // Count label
        ctx.font = '10px monospace';
        ctx.fillStyle = COLORS.textSecondary;
        ctx.fillText('B     S', px + 10, py + 74);
    }

    /**
     * Draw the pitch info panel (current pitch details).
     *
     * @param {object} pitch - Current pitch
     * @param {number} pitchNumber - 1-indexed
     * @param {number} totalPitches
     * @param {string|null} outcomeText - Display text for the outcome
     */
    function drawPitchInfoPanel(pitch, pitchNumber, totalPitches, outcomeText) {
        const pw = 170;
        const ph = outcomeText ? 75 : 55;
        const px = W - pw - 12;
        const py = 12;

        ctx.fillStyle = COLORS.panelBg;
        ctx.strokeStyle = COLORS.panelBorder;
        ctx.lineWidth = 1;
        roundRect(px, py, pw, ph, 6);
        ctx.fill();
        ctx.stroke();

        const config = PITCH_CONFIG[pitch.type] || PITCH_CONFIG.fastball;
        const color = COLORS.pitchTrails[pitch.type] || COLORS.pitchTrails.default;

        // Pitch number
        ctx.fillStyle = COLORS.textSecondary;
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`Pitch ${pitchNumber}/${totalPitches}`, px + pw - 10, py + 18);

        // Pitch type and velocity
        ctx.fillStyle = color;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${config.label}`, px + 10, py + 38);

        ctx.fillStyle = COLORS.text;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${pitch.velocity} mph`, px + pw - 10, py + 38);

        // Outcome
        if (outcomeText) {
            const outcomeColor = COLORS.outcomes[pitch.outcome] || COLORS.text;
            ctx.fillStyle = outcomeColor;
            ctx.font = 'bold 13px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(outcomeText, px + pw / 2, py + 62);
        }
    }

    /**
     * Draw the final result banner.
     *
     * @param {string} text - Result text (e.g., "STRIKEOUT", "HOME RUN")
     * @param {string} color - Banner color
     * @param {number} alpha - Opacity
     */
    function drawResultBanner(text, color, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = alpha;

        const bw = Math.min(W * 0.7, 320);
        const bh = 50;
        const bx = (W - bw) / 2;
        const by = H * 0.4 - bh / 2;

        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        roundRect(bx, by, bw, bh, 8);
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        roundRect(bx, by, bw, bh, 8);
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.font = 'bold 24px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, W / 2, H * 0.4);

        ctx.restore();
    }

    // ─── Utility ────────────────────────────────────────────────────

    /**
     * Draw a rounded rectangle path (does not fill or stroke).
     */
    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.closePath();
    }

    /**
     * Convert polar coordinates to canvas (x, y).
     */
    function polarToCanvas(originX, originY, angle, distance) {
        return {
            x: originX + Math.cos(angle) * distance,
            y: originY + Math.sin(angle) * distance
        };
    }

    /**
     * Get the canvas position for a pitch target (used by animation engine).
     */
    function getPitchTarget(pitch) {
        return {
            x: szLeft + pitch.location.x * (szRight - szLeft),
            y: szTop + pitch.location.y * (szBottom - szTop)
        };
    }

    /**
     * Get the mound position (start of pitch).
     */
    function getMoundPosition() {
        return { x: moundX, y: moundY };
    }

    // ─── Public API ─────────────────────────────────────────────────

    return {
        init,
        resize,
        clear,
        drawField,
        drawStrikeZone,
        drawBatter,
        drawPitcher,
        drawFielders,
        drawPitchBall,
        drawPitchLocation,
        drawPreviousPitchLocations,
        drawHitBall,
        drawCountPanel,
        drawPitchInfoPanel,
        drawResultBanner,
        computePitchPosition,
        getPitchTarget,
        getMoundPosition
    };
})();
