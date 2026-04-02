# Pitch Sequence Visualizer

A baseball at-bat visualization tool that renders pitch sequences from structured JSON data. Useful for baseball analytics, coaching review, and broadcast visualization.

## Usage

Open `index.html` in any modern browser. No build step or server required.

1. Select a built-in at-bat from the dropdown, or paste custom JSON into the input panel.
2. Click **Play** to animate the pitch sequence.
3. Click **Replay** to watch it again.

## JSON Format

```json
{
  "batter": { "name": "S. Ohtani", "hand": "left" },
  "pitcher": { "name": "C. Burnes", "hand": "right" },
  "pitches": [
    {
      "type": "fastball",
      "velocity": 96,
      "location": { "x": 0.5, "y": 0.5 },
      "outcome": "strike_looking"
    },
    {
      "type": "curveball",
      "velocity": 79,
      "location": { "x": 0.4, "y": 0.8 },
      "outcome": "hit",
      "hit": {
        "type": "fly_ball",
        "direction": 15,
        "distance": 420,
        "result": "home_run"
      }
    }
  ]
}
```

**Pitch types:** `fastball`, `sinker`, `cutter`, `slider`, `curveball`, `changeup`, `splitter`, `knuckleball`

**Outcomes:** `ball`, `strike_looking`, `strike_swinging`, `foul`, `hit`, `hit_by_pitch`

**Hit types:** `ground_ball`, `line_drive`, `fly_ball`, `popup`

**Hit results:** `single`, `double`, `triple`, `home_run`, `out`, `error`, `fielders_choice`, `sacrifice`, `double_play`

**Location:** `x` and `y` are normalized 0-1 values within the strike zone area. `(0,0)` is top-left, `(1,1)` is bottom-right.

## Architecture

| File | Purpose |
|---|---|
| `js/constants.js` | Field dimensions, pitch physics, colors, timing, easing functions |
| `js/parser.js` | JSON validation, normalization, count computation |
| `js/renderer.js` | Canvas drawing — field, strike zone, players, ball trajectories |
| `js/animation.js` | State machine that sequences pitch delivery, outcomes, and hit travel |
| `js/app.js` | UI wiring, canvas sizing, playback controls |

## Browser Support

Any browser with HTML5 Canvas and ES6 support (Chrome, Firefox, Safari, Edge).
