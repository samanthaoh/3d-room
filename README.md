# 3d-room

Group Members: Savannah Lee, Samantha Oh, Nitya Shankar, and Jayden Salman

## About

3d-room helps people plan and style room layouts. The app has three steps: **Your room → Furnish & style → Save & share**, with a home page and saved-spaces library. Links to the earlier `#walls` and `#style` steps open the matching new step. The original design reference is preserved in `.agents/skills/room-design-flow/SKILL.md`.

## Getting started

Requires Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Other commands:

```sh
npm run build    # Production assets in dist/
npm run preview  # Serve the production build locally
npm test         # Room-data and upload-validation tests
```

## Structure and conventions

- `src/main.jsx`: app shell, hash-based navigation, and shared room state.
- `src/screens/`: home, upload/scan entry, editor journey, and saved spaces.
- `src/components/`: reusable 2D preview and interactive 3D room.
- `src/assets/furniture.js`: independent Three.js model factories built from simple geometry.
- `src/room/furniture.js`: furniture catalog, labels, dimensions, and preview colors.
- `src/room/`: room defaults, validation, browser persistence, and Node tests.
- `src/styles.css`: responsive layout and shared visual styles.
- `public/`: reserved for static assets.

The initial stack is React and Vite, with plain CSS and JavaScript. Use two-space indentation, PascalCase component names, and descriptive camelCase names for room logic. The lockfile pins dependency resolution. Three.js renders the editor’s interactive 3D view, with OrbitControls for the camera.

## Current behavior and limits

Navigation supports browser Back/Forward and direct hash URLs. Room changes remain in memory across journey steps. Save space persists a room in localStorage; reopen it through My spaces after reloading. Starting a new space resets the active draft; unsaved drafts do not survive reloads. There are no accounts or cloud storage.

Floor plans can be JPG, PNG or PDF, up to 10 MB. PDFs are turned into an image of their first page with pdf.js (loaded only when a PDF is uploaded). Images are resized to at most 1600 pixels on their longest edge and kept as a compact copy in local saves and JSON exports. Files are not sent to a server. The plan is sized automatically (see Floor plans in 2D and 3D): from its doorways, then from the room sizes printed on it when the plan is sharp enough to read. The room's floor is a rectangle; walls found on the plan are built inside it, with doorways as gaps. Doors and windows are not modeled as objects.

Users can set dimensions, add furniture, adjust positions with sliders, rotate/remove pieces, and change wall/floor colors. The editor pairs a CSS top-down view with a Three.js room containing a floor and four 2.7 m walls. Interior-facing walls reveal the room when viewed from outside. Drag to orbit, scroll to zoom, and right-drag to pan; touch supports one-finger orbit and two-finger zoom/pan. Zoom buttons and Reset view are also available. Furniture uses seven reusable procedural models with fixed dimensions in metres: bed, couch, table, chair, dresser, bookshelf, and potted plant. They follow modern Scandinavian furniture (light oak, tapered legs, upholstered cushions) with real-world proportions, wood grain and fabric texture drawn in code, and soft shadows in 3D. The 2D plan, the catalog and the home page show matching top-down drawings (`src/components/FurnitureTopView.jsx`). Home and library retain lightweight illustrative previews. Basic fit warnings flag overlapping footprints and furniture extending beyond room boundaries; wall and room-boundary crossings are blocked. Share offers a working JSON download; public sharing and image export are not implemented. Google Fonts are optional remote styles with local font fallbacks.

## Verification

`npm test` checks dimension bounds, upload validation, save/reopen round trips, updates without duplicates, and malformed storage handling. Run `npm run build` and `git diff --check` before submitting changes.

Manual visual and interaction checks:

1. Open Home, then Create a space; try both the Floor plan and Room size tabs.
2. Attach a supported file, check invalid-file feedback, and continue with the labeled sample.
3. Move through all five steps, change dimensions, add/move/rotate/remove furniture, and apply colors. Revisit earlier steps and verify edits remain.
4. Switch between 2D and room views in Furnish. Orbit, zoom, pan, and reset the 3D camera. Confirm walls, floor colors, and furniture match your edits. Resize the window and check mobile touch controls and keyboard-accessible camera buttons.
5. Save a space, visit My spaces, reload, and reopen it. Verify dimensions, furniture, and colors match.
6. Download JSON from Share and inspect the room data. Check browser Back/Forward navigation.

Include screenshots or recordings when submitting visual changes for review.

## Furniture library verification

In Furnish, add each of the seven furniture types and inspect its geometry in 3D. Switch to 2D, move and rotate items, then save and reopen the room. Verify the furniture retains its size when changing room dimensions. Automated tests cover model bounds, floor alignment, and persistence of all catalog items. Models are generated locally with no external asset downloads.

## Saved-spaces library

My spaces displays saved projects as preview cards with room names, dimensions, furniture counts, and saved dates. Search by name or sort by most recently saved/name; Open space resumes editing. Duplicate makes an independent copy named “(copy)”, and Delete asks for confirmation on the card before removing a project. Create a space is available in the header and grid. An empty library explains how to create and save a first room, and unmatched searches offer Clear search. Projects remain browser-local.

Manual checks: save two rooms with different names; verify previews and dates, search and clear, switch sort order, and reopen each room. Check the empty state in a browser with no saved projects, then inspect the layout at mobile and desktop widths.

## Shared room data

The [version 1 room-data contract](docs/room-data.md) defines room dimensions, furniture positions and rotations, coordinate conversions, validation, and migration of existing saves. Dimensions use metres; furniture anchors use floor-plan percentages and rotations use clockwise degrees. Use the shared factories and helpers in `src/room/schema.js` and `src/room/model.js` when adding features.

## Furniture selection and placement

In Furnish, drag a catalog card onto the 2D plan or the 3D view to place the piece where you drop it (it is nudged inside the walls if needed), or select a card and use Add to room. New pieces go in the open spot nearest the center, keeping 10 cm from other furniture, and are automatically selected. If no open spot is left, the piece goes in the center and the fit warning shows the overlap. Pieces larger than the room are disabled. Pieces are numbered within each type (Chair 1, Chair 2, Couch 1). Select placed objects by clicking in 2D/3D or using the accessible room list. The selected item has a visible outline and position, rotation, and removal controls. Camera position is retained during furniture edits. Fit warnings flag overlaps without preventing placement.

Manual checks: add two copies of a piece, select each in both views and the room list, move/rotate/remove the selected instance, and verify the other remains unchanged. Orbit the camera and confirm dragging does not select an object; save and reopen to check placements persist. Check keyboard selection in the catalog, room list, and 2D view. Test a small room to verify oversized pieces cannot be added.

## Direct furniture controls

In Furnish, choose Move and drag any furniture piece in 2D or 3D to reposition it. Choose Rotate and drag a piece horizontally to turn it (two pixels per degree); hold Shift for 15° snapping. Dragging preserves the original grab offset. Release to finish. Pointer cancellation restores the original transform. Position anchors stay within 0–100%; the full rotated footprint stops at walls and room boundaries. Furniture can still overlap other furniture.

In 3D, dragging furniture pauses orbit controls. Drag empty space to orbit, or choose Camera to orbit even when starting over furniture; scrolling zooms and right-dragging pans. Camera mode does not move furniture in 2D. Sidebar sliders and rotation buttons remain available.

Manual checks: drag and rotate each furniture type in both views; release outside the canvas; test Shift snapping in both directions; verify camera controls resume after release. Switch views and save/reopen to confirm transforms match. Test using mouse and trackpad. Automated tests cover coordinate bounds, rotation normalization/snapping, and save/reopen transforms; browser gestures require manual verification.

## Floor plans in 2D and 3D

On **Your room**, upload a plan and the app finds its walls (`src/room/wallDetect.js`): long, straight black or grey lines across or down the page, with breaks kept as doorways. Coloured ink (headers, logos, carpets, tiles) is ignored; several darkness levels and gap sizes are tried and the one that draws the most long wall wins; counters and furniture touching a wall are trimmed off it; and only the main connected group of walls is kept, joined across windows and doorways. Text, thin lines (dimensions, door arcs, window marks) and filled areas are ignored, and CAD walls drawn as two thin lines are joined. It runs in the browser and is tuned for clean listing and CAD plans; diagonal and curved walls aren't found. Two clues then give a first estimate of the plan's true size, marked *estimated*: doorway gaps in inside walls (taken as 0.75 m, about 30 in; gaps in outside walls are skipped because they are usually windows) and the thickness of the thinnest inside walls (taken as 0.11 m, about 4.5 in). On a real one-bedroom listing plan the estimate was within about 7% of the printed sizes. No measuring is needed: the panel beside the plan shows **Your home** with that estimated width, length and floor area, plus the outline on the plan. If it looks off, **Size looks off? Enter the width** takes the home's width (`28' 6"`, `8.7 m`, or a bare number in the chosen unit) and sizes the rest from it; plans with no estimate ask for the width straight away. **Fix the outline or walls** holds the hand corrections. Typing feet and inches switches the app to feet. Furnish & style shows a banner only when a plan has no size at all; such a plan is squeezed into the room size. The outline starts on the outer faces of the walls found (drag its corners or use the arrow keys to adjust), and the room's width and length follow it. **Edit walls** lets you select a wall and drag its ends or delete it, draw a missing wall (snapped straight when it's nearly level), or find the walls again. Wall height has its own field. On **Furnish & style** those walls are built at their real position and thickness, in 3D and as solid walls in 2D, and furniture that runs into one is flagged (new pieces avoid them). Breaks between pieces of the same wall are openings: in outside walls, breaks at least 1.1 m wide become windows (a 0.9 m sill, glass and a frame, with wall above 2.1 m, drawn in 2D with the usual light-blue window symbol); other breaks are doorways with wall above 2.1 m; breaks wider than 3.2 m stay fully open. In 3D, walls between the camera and the room drop to a low ledge as you orbit. The plan picture stays under the walls as a faint guide, blended into the floor color. The **Plan** tab shows or hides it, sets its strength, and links back to adjust the outline. Plans that were never measured are fitted inside the room, keeping their shape. Saved rooms keep the plan's placement (`plan`), strength (`planOpacity`) and walls (`planWalls`). Browser storage limits can prevent saving multiple large plans; the save error retains the active room and JSON download remains available.

Manual checks: upload portrait and landscape images and a PDF; measure a wall in feet and in metres; drag each corner and the whole outline; continue and compare the plan in 2D and 3D; hide, fade and show it; save, reload and reopen; replace and remove the plan. Test an unreadable image, an unreadable PDF and a file over 10 MB. Select two files quickly to verify the newest selection wins.

## Room dimensions

The Room size tab on Your room offers Compact room (3 × 3 m), Bedroom (4 × 3.5 m), Living room (5 × 4 m), and Open space (7 × 5 m) presets. Presets apply immediately. Custom width, length, and wall height accept decimal metres from 1–30, or feet from 3.3–98.4 after switching Metres/Feet; feet and inches like `12' 6"` work too. **How to measure your room** shows where to measure width, length and wall height. The unit choice is remembered in the browser; rooms are always saved in metres. Apply dimensions validates all fields before updating the room. When a metre entry has a side of 10 m or more, or walls 5 m or taller, the app offers to re-read the numbers as feet. Length maps to the existing `depth` field in saved data. Resizing updates floor area, wall/floor geometry, and camera framing, while preserving furniture sizes, relative anchors, and colors.

Manual checks: apply each preset; enter decimal dimensions; clear a field and enter out-of-range values to check errors; switch between 2D/3D; inspect floor/wall proportions and camera framing; save and reopen. Unapplied custom entries leave the room at its last applied dimensions. Check furniture placement after shrinking a furnished room.

## Saving and reopening projects

Use Save space in the editor (or Save to my spaces in Share) to persist applied dimensions, furniture IDs/types/positions/rotations, finishes, name, and reference image in this browser. The editor confirms successful writes and shows the last-saved time. Repeated saves update the same project ID.

Open My spaces and select Open space to load the latest stored project into Furnish. The restored layout is independent of the saved snapshot: further edits require another save. The library refreshes on entry and when another tab changes browser storage. Reload the page and reopen a card to continue working; unsaved drafts are not restored automatically. Data is specific to this browser and site address, with no account/cloud sync.

Save errors retain the current edits and do not report success. Unreadable library data blocks writes rather than overwriting the library; unknown records are retained when saving other projects. JSON export on Share is available if browser storage is full or inaccessible.

Manual verification: create two rooms with different dimensions and furniture arrangements, save each, reload, and reopen their cards. Verify width/length/height, positions, rotations, colors, and image references. Change one room, save again, and verify its card updates without a duplicate or changes to the other room. Reopen without saving an edit to verify the prior snapshot remains intact.

## Editor actions

The Furnish & style header has a single Save space button, and Save & share has Save to my spaces. Saving shows feedback above the workspace; a failed save keeps your edits and stays on the page. Use My spaces in the main navigation to leave.

In Furnish, Add object focuses the furniture catalog. The selected-object toolbar shows the current piece and angle, with Rotate left/right (45°) and Delete object actions; these are disabled until an object is selected. The sidebar also offers a continuous rotation slider and explicit delete button. Undo delete restores the most recently deleted item and its position during the current editor visit. Desktop layouts keep the workspace visible while scrolling through controls.

Manual checks: add a piece using the shortcut, select it in the room, rotate in both directions, delete and undo, and verify both views agree. Confirm disabled controls when nothing is selected. Save & return, reopen the project, and verify the changes. Test failed saving to ensure navigation stays in the editor. Check mobile layout and keyboard focus on the Add object shortcut.

## Upload verification

The picker accepts one JPG, PNG, or PDF up to and including 10 MB, and a file can also be dropped anywhere on the Your room panel. Empty, unsupported, oversized, and unreadable files (including PDFs pdf.js can't read) show an error while keeping the last successful plan. Plans can be removed or replaced.

Run the browser regression suite after installing dependencies:

```sh
npx playwright install chromium  # Once per machine
npm run test:e2e                # Starts its own Vite server on port 4175
```

`tests/upload.spec.js` verifies real PNG/JPEG previews, same-file reselection, editor continuity with the plan on the floor, PDF conversion and removal, drag-and-drop, error recovery, and competing selections. `tests/project-flow.spec.js` also measures a wall, drags the outline, and checks the plan's placement on the floor. `npm test` checks the scale and outline math (`src/room/plan.test.js`), the exact size boundary and empty-file rejection.

Manual checks: select and drop a floor plan; confirm its preview and filename, hide/show/remove the image, then select it again. Try TXT/SVG, an empty image, a corrupt image, and a file over 10 MB; verify the error and that the previous preview remains. Cancel the picker and confirm the attachment remains. Drop two files and verify the single-file error. Use Tab to focus the picker and Enter to open it; repeat at a mobile viewport.

## Room controls verification

`npm run test:e2e` also runs `tests/room-controls.spec.js` in Chromium with real WebGL rendering. It covers orbit/pan/wheel and button zoom, reset, 3D furniture movement, Shift-snapped rotation, independent instances, deletion/undo, save/reopen, all seven furniture types, and repeated edits. Interrupted drags restore the starting transform; unrelated pointers do not control an active furniture drag. Camera mode leaves selection intact. Disposed 3D views release their WebGL contexts.

Manual checks: add two pieces, move them apart, select each in 2D/3D, rotate with dragging and the buttons, and delete/undo. Drag empty space to orbit, use Camera mode over furniture, right-drag to pan, scroll or use the zoom buttons, then Reset view. Save and reopen to verify both pieces. On a touch device, check one-finger manipulation and Camera mode pinch/pan. Furniture may overlap other pieces, but movement and rotation stop at walls and room boundaries.

## Save/reopen regression checks

`tests/saved-spaces.spec.js` verifies two independent projects through the UI: exact fractional furniture positions and rotations, room dimensions and colors, reload/reopen, updating without duplicates, and discarding unsaved edits when reopening a saved snapshot. It also simulates full browser storage, damaged saved data, and a removed project. Failed saves retain the current draft and previous stored layout; Save & return stays in the editor until saving succeeds. An unreadable library displays an explicit error instead of the first-project empty state. Run with `npm run test:e2e -- tests/saved-spaces.spec.js`.

Saving is explicit and browser-local. Use the same browser profile and site address to reopen projects; clearing site data removes local saves. Unsaved drafts do not survive reloads.

## Complete project journey

Start with **Create a space** on Home. On **Your room**, upload a plan and measure it, or enter a size on the Room size tab. Continue to **Furnish & style** to arrange furniture (Furniture tab) and choose colors (Colors tab), then continue to **Save & share**. Use **Save to my spaces**, then **View saved spaces**; after reloading, Open restores the project in Furnish & style with its plan and arrangement. JSON download exports the same project. The step links and browser Back/Forward retain the current draft during the session.

`npm run test:e2e -- tests/project-flow.spec.js` exercises this entire journey at desktop (1440 px) and mobile (390 px) widths. It verifies the current-step indicator, the plan on the floor across screens and reloads, exact furniture transforms, dimensions/colors, JSON export, and starting a clean project without changing the saved one. A separate regression checks that starting a new project during image preparation cancels the old upload's result.


## Furniture fit checks

The editor no longer shows a fit panel. The checks behind it stay in `src/room/fit.js` (rotated footprints crossing the room's edge or a plan wall, overlapping pieces, pieces taller than the ceiling; rugs never overlap) with unit tests (`npm test`), and placement still puts new pieces in an open spot clear of walls and furniture.

## Interaction regression checks

`tests/bug-regressions.spec.js` covers canvas stability while renaming/saving, WebGL context loss and restoration, and arranging/saving through 2D when WebGL is unavailable. A graphics interruption displays recovery guidance and cancels any uncommitted 3D furniture drag. The 3D controls return when the browser restores graphics; 2D remains available throughout. Renaming and saving retain the current canvas and camera.

## Team demo: Sage & Oak

On Home, choose **Open sample room · furnished living + dining**. This opens a fresh, editable draft in Furnish. The sample is a 6 × 5 m (30 m²) room with 2.7 m walls, pale sage paint, and an oak-toned floor. Eight pieces form a conversation area and a separate two-seat dining area: couch, angled reading chair, plant, bookshelf, sideboard (dresser model), dining table, and two dining chairs. All pieces fit inside the room without overlapping. Clearances are illustrative, not an accessibility or building-code assessment; doors/windows are not modeled.

The reproducible fixture is `src/assets/sample-room.json`; `src/room/sample.js` gives each opened copy new project/furniture IDs. Opening the sample never writes to the library automatically. Save it explicitly. Reopening the Home sample resets the arrangement in a new draft and leaves saved copies untouched. The default Create a space flow still starts empty.

Suggested final demo:

1. Open the sample from Home. Orbit the room and zoom in once; switch to 2D to show the two furniture groups.
2. Select Chair 2 (the reading chair), move it slightly or adjust its rotation, then show the same change in 3D.
3. Select a piece and turn it with the handle above it: 45° with the arrows, or press and drag the middle button.
4. Open the Colors tab, adjust a finish, then continue to Save & share. Save and download the JSON.
5. Open My spaces, reload, and reopen the saved sample to demonstrate persistence.

Run `npm run test:e2e -- tests/sample-room.spec.js` to verify the complete sample and capture 2D/3D screenshots under `test-results/`. Unit tests check validity, all eight pieces, fit, fresh IDs, and exact save/reopen transforms. To reset for another take, return Home and open the sample again; save with a distinct name if retaining multiple takes.

## Home page

The home page follows one idea per section: the hero, **Three steps. That's it.** (Add your plan, Furnish at real size, Style it and save), four feature tiles, a closing call to action, and a short FAQ. Every claim describes something the app does today. The whole app uses Inter.

The hero's 3D scene (`src/components/HeroRoom3D.jsx`) builds the Sage & Oak sample in plain Three.js: the room outline draws itself on the floor, the walls rise, then each piece of furniture rises out of the floor (pieces below the floor are clipped). After about five seconds the room turns slowly and visitors can drag to look around. Walls between the camera and the room drop to a low ledge so the inside stays visible, and two chips show the room's size in the chosen unit. Pause animation and Replay animation control playback; the loop only runs while the hero is on screen. Reduced-motion visitors see the finished room without motion controls, and browsers without WebGL see a still 2D preview. The scene uses its own copy of the sample and never changes the current project. Sections below the hero fade in once as they scroll into view, except with reduced motion.

Verify with `npm run test:e2e -- tests/home-demo.spec.js`.

Running the browser tests on a machine with limited graphics: each test opens 3D views, so many parallel workers can stall the browser. If tests fail while creating a browser context, run `npm run test:e2e -- --workers=2`.

### Nonrectangular rooms

On **Your room**, the **Room size** option has a Room shape picker with Rectangle, L-shaped, and U-shaped outlines. Expand **Customize corners** to enter boundary corners in metres or feet, add a corner after an existing one, or remove corners. X is measured from the left and Y from the top of the overall bounds. Apply outline validates all corners together: 3–24 distinct points, no crossing or overlapping edges, and coordinates reaching the overall width and length. Angled walls are supported; internal holes are not. Shape buttons apply immediately; size presets preserve the current outline.

Overall width and length scale the outline proportionally. Expand **Wall lengths** for actual segment measurements. Floor area uses the polygon area, including concave cutouts. Both previews, furniture fit warnings, new furniture placement, browser saves, and JSON exports use the same outline. Existing saves without an outline remain rectangular. Rooms built from a floor plan take their shape from the plan's walls instead, so measuring a plan clears any typed shape. Corner numbers appear in the 2D preview. Applying an overall resize resets unapplied corner edits.

Verification: `npm test`, `npm run build`, and `npm run test:e2e -- tests/room-outline.spec.js`. For manual review, select L-shaped and U-shaped, edit a corner, inspect wall lengths and area in both units, try a crossing boundary, then resize, furnish, save, and reopen. Check that furniture in cutouts is flagged and the saved card retains the outline. The browser test captures 2D and 3D screenshots in its test output.

### Object sizes and adding furniture

In Furnish, search the catalog, choose a piece, and set its width, depth, and height before adding. Metres and feet are supported; each dimension must be 0.01–30 m (1 cm, so a rug can be added). Fit feedback checks the configured size against the actual room outline and ceiling before adding, and warns when no open spot remains. Added objects are automatically selected; **View in room** returns to the preview and **Undo add** removes the last added object.

Select an existing object and use **Edit size** in the preview toolbar to reach its dimension controls. Apply object dimensions updates only that instance; Use default size fills the catalog measurements for the next apply. Both previews, placement, overlap/boundary/height warnings, saved projects, and JSON exports use instance sizes. Resizing retains the object's position anchors and rotation; sizes that cross walls, the floor boundary, or the ceiling are rejected. Models scale along each axis to match the entered outer dimensions.

Validation: `npm test`; `npm run test:e2e -- tests/object-dimensions.spec.js tests/room-controls.spec.js tests/furniture-fit.spec.js tests/ux-fixes.spec.js`. Manual checks: search and clear an unmatched term, add two differently sized couches, edit one in feet, inspect both views, undo an addition, restore defaults, then save/reopen. Check desktop and mobile layouts; invalid or unapplied entries must leave the placed object unchanged.

### How accurate the automatic size is

The size estimate and the printed-size reader were checked against six real apartment plans with printed room sizes (Orchard Cove 1 and 2 bedroom, Simon C. Fireman 1 bedroom, Broadview Apawamis, Garden Spot Beacon 2 bed, and a low-resolution one-bedroom listing image). The plans themselves are not in the repo.

- **Doorway estimate:** on real plans the drawn doorway gap is mostly 30–32 in, so the narrower typical gap is taken as 30.5 in (0.775 m); wall thickness is used only when a plan shows no doorways. Four of six plans land within 3.5% of their printed sizes; the misses were a plan whose only doorway found was its wider entry door (−16.5%) and a listing image with narrow 27 in doors (+11%).
- **Printed room sizes** (`src/room/readPlan.js`, `planText.js`, `printedSizes.js`): the browser reads the plan's text with Tesseract (Apache-2.0; worker, engine and English data served from `public/tesseract`, about 7 MB, loaded only after a plan is uploaded, nothing sent anywhere). Each room-size label is matched to the room around it using the walls found; each side of each room votes for a scale, since often only one side is closed in. A reading is used outright when a room fits it on both sides, blended with the doorway estimate when it rests on single sides and roughly agrees, and dropped otherwise. On the five sharp plans this gives 0–3.5% error (three exact); on small or blurry listing images the text can't be read and the doorway estimate stays.
- **Typed size:** the home's width, or its floor area from the listing or lease (the box around the outer walls is taken as about 1.2 times the listed area, which held to within about ±10% on the real plans, so about ±5% in length).

### Furniture catalog

The catalog covers the pieces apartment checklists (Redfin, Apartment Therapy, Crate & Barrel) list first, grouped as Living room, Bedroom, Kitchen & dining and Decor: couch, sectional, loveseat, armchair, coffee table, side table, TV stand with a 55 in TV, bookshelf; twin, full, queen and king beds, nightstand, dresser, wardrobe; tables for four and six, a round table, chair, counter stool, kitchen island, refrigerator; an 8 × 10 ft rug, floor lamp and plant. Sizes are common US retail sizes (Bassett, Wayfair, Raymour & Flanigan and Sleep Foundation guides), listed in `src/room/furniture.js`. Models are built in code (`src/assets/furniture.js`) with top-down drawings for 2D (`src/components/FurnitureTopView.jsx`); loveseat, twin/full/king beds and the six-seat table reuse the couch, bed and table models at their own sizes. The rug is `flat`: furniture can stand on it without overlap warnings, and it's drawn underneath in 2D.

## Focusing a room while decorating

In Furnish & style, click an empty room floor in 3D to center and zoom the camera on that room. The 2D view always shows the full layout and does not offer individual room selection. Switching back to 3D restores the previous room focus. The **Focus** picker offers the same rooms by keyboard; **All rooms** or **Reset view** returns to the full layout. The selected room has a green floor outline. Wall visibility and furniture edits remain available while focused.

Room areas are estimated from detected walls and doorway/window gaps. Open-plan areas stay connected, and plans without detected walls offer one area. Focus changes the view only; colors still apply to the entire space. It is not saved in room JSON.

Verification: `npm run test:e2e -- tests/room-focus.spec.js` checks 3D floor clicks, the room picker, the full-layout 2D view, resetting, and unchanged saved geometry. For manual review, open a multi-room plan, focus each room, hide/show walls, move furniture, and return to All rooms. Check the picker at a mobile viewport and with the keyboard.

To rename an area, focus it and edit **Room name** in the sidebar. Names appear in the Focus picker and 3D view, and **Save space** retains them when reopening or exporting JSON. Clearing a name restores its default. Names follow detected room footprints; changing wall geometry may produce new areas with default names.


## Furniture wall constraints

Furniture stops at exterior boundaries, concave corners, and detected interior walls in both 2D and 3D, even when walls are hidden. Dragging and position sliders check the motion path to prevent jumping through walls. Rotation stops before a corner hits a wall; invalid size changes retain the old dimensions. Drops overlapping a wall are rejected. Doorways allow passage when the piece fits; window openings remain barriers. Existing invalid layouts can be repaired by moving a piece to a valid position.

Verification: `node --test src/room/collision.test.js` and `npm run test:e2e -- tests/wall-collision.spec.js`. Manually drag toward outside and inside walls in both views, repeat with walls off, rotate beside a wall, and try enlarging a piece across a wall. Confirm that furniture can still move through a sufficiently wide doorway and that saving preserves the stopped position.

**Review space types** lists each detected area's dimensions and floor area. For plans with detected walls, areas under 1.5 m², or under 0.9 m wide and 4 m² in area, are initially treated as likely closet/storage spaces and excluded from room focus. Other enclosed areas under 1.7 m wide and 6 m² are treated as likely bathrooms and also excluded. These are geometric hints, not recognition of printed labels or fixtures; larger bathrooms and unusual layouts need review. Set an area's use to Room, Bathroom, or Closet / storage to correct it, then Save space to retain the choice. Standalone rooms without plan walls are not automatically classified as storage. Detection still depends on the quality and completeness of the extracted walls.


Room-use checks also read the plan locally when an older saved layout is opened. Each enclosure is read separately, and recognized words are mapped back to its interior. BATH/WC, CLOSET, LAUNDRY/UTILITY, and paired W/D markings exclude service spaces even if a previous saved choice called them rooms. A connected enclosure containing both living-room/bedroom and service labels is marked **Needs boundary review**, not offered as a confirmed room. **Review space types** shows the supporting words and offers **Check room boundaries** and **Read labels again**. Unreadable labels fall back to the size hints and manual review; OCR is not guaranteed to recognize every label. Evidence is saved in room JSON and removed when replacing the plan.

**Name rooms on plan** opens the original uploaded image for manual naming. Click inside a room, enter its name, and choose **Apply name** to place a label. Click an existing label to rename or remove it. Names work even where automatic room boundaries are incomplete; labels with Use as room focus enabled appear in the 3D room picker. Bathroom, laundry and closet names default to excluded; the user can explicitly enable room focus to confirm a mislabeled location. Naming does not change walls. **Save space** retains names and image-relative label positions in the saved project and JSON export. Replacing/removing the plan clears its labels. The normal 2D editor still shows the full layout without room isolation.


Named locations now guide room focus. Each enabled label produces a distinct picker entry and camera target, including labels in merged or undetected areas. A single label inside a confidently detected room uses that room's boundary; other labels show a small focus marker and **room boundary not confirmed**, without claiming an inferred floor area. Multiple labels in one detected area remain separate focus spots. Automatic entries covered by user labels are suppressed to avoid duplicates. Labels use image-relative positions and plan placement/scale, so saved rooms restore the same focus locations. The 2D editor remains a full-layout view.

Changing **Room size → Apply dimensions** or choosing a size preset now scales the floor-plan image and detected walls with the floor, independently in width and length. Plan offsets scale too, preserving the same crop and alignment in 2D and 3D. User-named focus points follow the plan; furniture retains its real-world dimensions. Height-only edits leave the drawing unchanged. The original image aspect is retained in `plan.imageAspect` so returning to plan setup preserves the crop after a nonuniform resize. Verification: `node --test src/room/resize.test.js` and `npm run test:e2e -- tests/plan-resize.spec.js`.

In the 3D editor, **Search rooms** filters focus rooms by room or group name. Choose **Group by → Custom groups** to organize the list and picker under saved group headings. Select room checkboxes (or **Select visible rooms**), enter an existing or new **Group name**, then choose **Group selected**. Each room belongs to one custom group; assigning another group moves it, and **Remove from group** leaves it ungrouped. Searching does not clear the current focus or hidden selections. Use **Save space** to retain memberships; grouping does not merge room geometry. Verify with `npm run test:e2e -- tests/room-groups.spec.js`.
