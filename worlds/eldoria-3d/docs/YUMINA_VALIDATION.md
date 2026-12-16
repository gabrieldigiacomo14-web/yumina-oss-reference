# Validation in Yumina's player, and what needs a physical iPhone (16 December 2026)

This records what was checked inside Yumina's real player, what was found and fixed, and what still has to be checked by
hand on an iPhone. It covers the build with milestones A2 (asset store) and Y2 (character identity).

## 1. What was run, and where

- **Card:** the A2+Y2 build was found on the published card "Beta—Eldoria: From F-Rank to Legend — 3D"
  (`579b2da6-9c9d-429b-b50d-9450bca6d077`), not on a new draft. Only read-only tools were used on it: `get_world`,
  `grep_world`, `validate_world` and `screenshot_ui`. Nothing was written to it.
- **Player:** `screenshot_ui` runs the card in Yumina's own player, in desktop Chromium at 1280×800 or a touch emulation at
  390×844. That is the real sandbox, CSP, asset bridge and three.js r180.
- **Limits of that tool:**
  - It has no GPU. A frame takes seconds, so frame rate, memory and anything that needs minutes of play cannot be judged.
  - The phone emulation is portrait only.
  - A session closes after 6 minutes unused or 30 minutes in total, and it cannot reload a page and continue.
  - "Begin Your Legend" sends a real GM message. Two opening turns were billed: one on desktop and one on mobile.

## 2. Results in Yumina's player

| Area | Result | Notes |
|---|---|---|
| World validation | Pass | `validate_world`: 0 errors, 0 warnings. No `@asset:` reference in any entry, variable or greeting |
| Asset manifest | Pass | The card carries manifest v2 (full humanoid and crowd model ids) and `assetLoading: "on-demand"` |
| Character creation, desktop | Pass, with layout faults (fixed, section 3) | 3D model with textures, species portraits, female body with hair and eyes in place |
| Character creation, phone portrait | Pass, with layout faults (fixed, section 3) | Model renders; steps work |
| Begin (opening GM turn) | Pass | Starting gear and 50 sp arrive in the inventory |
| Model and texture loading | Pass | Player in the full model; terrain, buildings, minimap and clock present. No failed-asset notice |
| Exploration, desktop | Pass, with a spawn fault (fixed, section 3) | WASD moves; dragging turns the camera; World Map with fog of war; Inventory; Settings |
| Exploration, phone portrait | Pass | Joystick moves; a swipe turns the camera; action buttons and hotbar present |
| Combat | **Not driven** | No creature could be reached in the time a software-rendered session allows |
| Persistence across a reload | **Not driven** | The tool cannot reload and continue a session |
| Phone landscape controls | **Not driven** | The tool has no landscape phone viewport |
| Crowd model streaming in view | **Not driven** | The nearest townsperson was 54 m away (itself a fault, fixed) |
| Frame rate, memory, heat | **Cannot be measured** | No GPU in the tool |
| Music, ambience and sound effects | **Cannot be judged** | The tool gives pictures only |

Everything marked "Not driven" passes in the local harness (headless Chromium with Yumina-like shims), including landscape
phone layouts with simulated touch. The harness is not Yumina and not a phone.

## 3. Faults found in Yumina's player, and their fixes

All of these are fixed in the build after `fc933c3`. **The card does not have them until the new
`dist/eldoria-3d.json` is imported.**

| Fault seen | Cause | Fix | Test |
|---|---|---|---|
| A new game opened with the camera inside the plaza fountain; the column hid the player | A new character starts at the exact centre of the fountain's round collider. `collide()` could not push out from dead centre, so the spot counted as free | `collide()` pushes out from dead centre; the camera starts on the open side of the square (`faceFromPlaza`); the camera keeps a half-metre clearance from walls, not only a clear ray | `spawn` (4 checks) |
| The central square was empty; the nearest person was 54 m away | Every wandering townsperson started in the first plaza (the market) | Keepers stand behind the central square's stalls; the crowd starts spread over every plaza and clear of obstacles | `spawn` |
| Creator at 1280×800: the Summary panel overlapped the Callings list; the Realms list was 96 px tall | Fixed-position panels sized for taller screens | Below 900 px of height only the current step's panels show, with room to scroll | `creator-layout` (11 checks at 4 desktop sizes, phone portrait and landscape) |
| Creator on a phone: panels squeezed into slivers; "Realm" clipped in the step bar; the hint said "Scroll to zoom"; no pinch zoom | The column layout let panels shrink; the hint and zoom were mouse-only | Panels keep their height and the page scrolls; compact step bar under 430 px; two-finger pinch zooms and one finger turns; the hint says "Pinch" on touch screens; landscape phones get the model on the left and the form on the right | `creator-layout` |
| A Low-tier frame at the Aurelia spawn drew 1.05 million triangles | Instanced forests were never culled (two thirds of the frame were trees behind the camera or far away); seven named people each wore the 26,000-triangle model at any distance | Forest batches have bounds and are culled; distant chunks use simplified trees; named people wear the crowd model past 20 m and the full one within 12 m | `perf` (5 checks), `assets` (6 new checks) |

One test weakness was also found and fixed. The `party` scenario's fight was capped at 8 rounds of unseeded dice; seeded
sweeps took 3 to 8 rounds, so it could fail by chance. It now runs up to 16 rounds and stops when the fight ends.

## 4. Reporting from a device: Settings → Diagnostics

Settings now has a **Diagnostics** section. "Show performance report" lists frame rate (with the worst frame of the last
10 seconds), quality tier and render scale, screen size and orientation, GPU name, three.js revision, how many times the
graphics context was lost, draw calls and triangles, which character model loaded, asset downloads and failures, graphics
memory against the tier's budget, and position. **Copy** puts the report on the clipboard as text; if the browser refuses,
a text box appears to copy from by hand. Nothing is sent anywhere.

Paste a report with any problem found below. It replaces most guesswork.

## 5. Checklist for a physical iPhone

Nothing in this project has been verified on a physical iPhone. These are the checks only a real device can make, in the
order a play session meets them. Note the iPhone model and iOS version once.

### 5.1 Load and character creation

1. Open the card in Safari, in portrait. Note roughly how long it takes until the creator shows a textured 3D character.
   - Expected: a textured character, not a plain grey or blocky figure.
   - If blocky: open Settings → Diagnostics later and copy the "Characters" and "Failed asset" rows.
2. Drag on the model with one finger (it should turn) and pinch with two (it should zoom). The page behind must not zoom
   or scroll while doing this.
3. Scroll through each step. Every panel should be readable at full height, and Back and Next reachable.
4. Rotate to landscape. Expected: the model on the left, the form on the right, nothing under the notch or the home bar.

### 5.2 First minute of play

1. Press Begin (this is a billed GM turn). Expected: the player stands beside the fountain in Aurelia's square, fully
   visible, with merchants at the stalls and townsfolk about.
2. Copy a diagnostics report here, standing still. This is the baseline.

### 5.3 Landscape controls

1. Hold the phone in landscape with the notch on the left, then on the right. In both, the joystick, the action buttons,
   the hotbar and the minimap must be fully on screen and clear of the notch and the home bar.
2. Move with the left thumb and turn the camera with the right thumb at the same time. Neither should cancel the other.
3. Open and close More, the World Map, Inventory and Settings. Each should fit the screen and close again.
4. Rotate between portrait and landscape during play. The picture must not stretch, and the controls must re-lay out.

### 5.4 Model streaming and detail

1. Walk up to a townsperson. Within about 8 m their face and clothes become more detailed; walking away past 14 m they
   simplify again. Watch for a visible pop, a wrong hair or skin colour after the change, or a moment where they vanish.
2. Walk up to a named person (a name floats above them). The name and title must stay above their head throughout.

### 5.5 Combat

1. Leave the city by any gate and walk into open country until a creature attacks or can be attacked.
2. Check: targeting by tap, the hit-chance display, moving on your turn, ending the turn, the enemy's turn, and the result
   at the end. In landscape and in portrait, every combat button must be reachable.
3. Copy a diagnostics report during the fight.

### 5.6 Persistence

Do each of these after moving somewhere recognisable and changing something (spend coin, take damage, pick something up):

1. Reload the page.
2. Close the tab, then open the card again.
3. Switch to another app for 30 seconds and come back.
4. Lock the phone for a minute and unlock it.

Expected each time: the same position, health, inventory, coin, clock and explored map. Report anything that went back
to an earlier state, and which of the four steps caused it.

### 5.7 Memory and stability

1. Play for 15 minutes without reloading: cross the city, leave it, come back.
2. Watch for: Safari reloading the page by itself ("A problem repeatedly occurred"), a black or frozen picture, or the
   message that graphics memory ran low.
3. Copy a diagnostics report at the end. The "Engine" row counts lost graphics contexts, and "Graphics memory" shows the
   use against the budget.

### 5.8 Sound

The world carries 47 audio tracks from the original game (music by place, ambience, effects). iPhones start audio only
after a touch.

1. After the first tap, music or ambience should start. Note if it stays silent, and whether the phone's mute switch is on.
2. Start a fight: the music should change to a battle theme, and back when the fight ends.
3. Hits and spells should have sounds. Settings → Sound should turn music and effects off and on.

### 5.9 Frame rate by quality tier

In Settings, try Low, Medium and High in turn. For each, stand in the market square for 15 seconds, then copy a report.

- Low caps at 30 fps and should hold it.
- Medium caps at 60 fps.
- Note whether the phone becomes hot, and after how long.

These reports decide the next budgets (how many people in full detail, how far forests draw), so they are the most
useful thing to send back.

## 6. Still open after this pass

- Combat, persistence and landscape controls have not been seen in Yumina's player (section 2), only in the harness.
- No measurement exists from any real GPU. The triangle counts above are exact; the frame rates they produce on an iPhone
  are unknown.
- The fixes in section 3 have been tested in the harness only. They need a re-import to be seen in Yumina.
