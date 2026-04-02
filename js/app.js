/**
 * app.js
 * Application entry point. Wires up the UI controls, manages canvas sizing,
 * loads built-in at-bat data, and delegates to the animation engine.
 */

(function () {
    'use strict';

    // ─── DOM references ─────────────────────────────────────────────

    const canvas = document.getElementById('field-canvas');
    const jsonInput = document.getElementById('json-input');
    const playBtn = document.getElementById('play-btn');
    const replayBtn = document.getElementById('replay-btn');
    const sampleSelect = document.getElementById('sample-select');
    const errorDisplay = document.getElementById('error-display');

    // ─── Built-in at-bat datasets ───────────────────────────────────

    const BUILT_IN = {};

    /**
     * Load built-in JSON files and populate the dropdown.
     */
    async function loadBuiltInData() {
        const files = [
            { key: 'strikeout', path: 'data/sample-strikeout.json', label: 'Strikeout — Cole vs. Soto' },
            { key: 'homerun',   path: 'data/sample-homerun.json',   label: 'Home Run — Ohtani vs. Burnes' },
            { key: 'walk',      path: 'data/sample-walk.json',      label: 'Walk — Judge vs. Glasnow' }
        ];

        for (const file of files) {
            try {
                const resp = await fetch(file.path);
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const data = await resp.json();
                BUILT_IN[file.key] = data;

                const option = document.createElement('option');
                option.value = file.key;
                option.textContent = file.label;
                sampleSelect.appendChild(option);
            } catch (e) {
                console.warn(`Failed to load ${file.path}:`, e);
            }
        }

        // Select the first built-in by default
        if (Object.keys(BUILT_IN).length > 0) {
            const firstKey = Object.keys(BUILT_IN)[0];
            sampleSelect.value = firstKey;
            jsonInput.value = JSON.stringify(BUILT_IN[firstKey], null, 2);
        }
    }

    // ─── Canvas sizing ──────────────────────────────────────────────

    function resizeCanvas() {
        const container = canvas.parentElement;
        const rect = container.getBoundingClientRect();

        // Use device pixel ratio for sharp rendering on high-DPI screens
        const dpr = window.devicePixelRatio || 1;
        const width = rect.width;
        const height = rect.height;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';

        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        // Re-init renderer with new dimensions (using CSS pixel dimensions)
        canvas.width = width;
        canvas.height = height;
        Renderer.init(canvas);

        // Draw a static idle frame if not currently animating
        if (!Animation.isPlaying()) {
            drawIdleFrame();
        }
    }

    /**
     * Draw the static field when no animation is running.
     */
    function drawIdleFrame() {
        Renderer.clear();
        Renderer.drawField();
        Renderer.drawFielders();
        Renderer.drawStrikeZone();
        Renderer.drawBatter('right', 'stance');
        Renderer.drawPitcher('right');
    }

    // ─── Playback controls ──────────────────────────────────────────

    function playAtBat() {
        clearError();

        const jsonStr = jsonInput.value.trim();
        if (!jsonStr) {
            showError('Paste an at-bat JSON into the input area.');
            return;
        }

        let atBat;
        try {
            atBat = Parser.parse(jsonStr);
        } catch (e) {
            showError(e.message);
            return;
        }

        // Disable play, enable replay on completion
        playBtn.disabled = true;
        replayBtn.disabled = true;

        Animation.play(atBat, () => {
            playBtn.disabled = false;
            replayBtn.disabled = false;
        });
    }

    function replayAtBat() {
        playAtBat();
    }

    // ─── Sample selector ────────────────────────────────────────────

    function onSampleChange() {
        const key = sampleSelect.value;
        if (key && BUILT_IN[key]) {
            jsonInput.value = JSON.stringify(BUILT_IN[key], null, 2);
            clearError();
        }
    }

    // ─── Error display ──────────────────────────────────────────────

    function showError(msg) {
        errorDisplay.textContent = msg;
        errorDisplay.classList.add('visible');
    }

    function clearError() {
        errorDisplay.textContent = '';
        errorDisplay.classList.remove('visible');
    }

    // ─── Event binding ──────────────────────────────────────────────

    playBtn.addEventListener('click', playAtBat);
    replayBtn.addEventListener('click', replayAtBat);
    sampleSelect.addEventListener('change', onSampleChange);

    // Resize handling with debounce
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resizeCanvas, 100);
    });

    // ─── Initialization ─────────────────────────────────────────────

    resizeCanvas();
    loadBuiltInData();

})();
