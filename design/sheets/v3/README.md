# 오르카 누나 · Study A rig

[Front · default](front.png) · [Front with glasses](front-glasses.png) · [Expressions](expressions.png) · [Seven states](states.png) · [Parts manifest](../../parts-v3/parts.json) · [Recomposed idle](../../parts-v3/recomposed.png)

[![Idle, working, needs-you, waiting, done, limit and night](states.png)](states.png)

The 96 transparent PNGs use one **720 × 1,160 px** canvas. The default idle uses 49 layers and a soft closed smile. Switching glasses on adds one layer. Study [A](A.png) fits at (+120, −160) with no scale change. The crown, chin and sole are at y = 80, 240 and 1,120, giving 6.5 heads. The ponytail sits above the crown. At 440 pt canvas height, the 160 px head occupies about 61 pt.

This is a raster rig. I separated the study into masks, filled hidden areas and fitted new facial details and gestures to the drawing. OpenAI image_gen (`gpt-image`) supplied a glasses-free portrait and gesture references. The PNGs are the artwork sources. The matching checks below compare the layered reconstruction to the exported v3 fronts.

## Drawing a state

1. Select `poses[name]`. Omit the base IDs named by its `replace` keys and the IDs in `hide`. For a child of a replaced layer, resolve its parent as `replace[parent] ?? parent`. Keep the skirt planted during upper-body motion.
2. Merge `defaults`, the pose's `switches` and any live face or glasses overrides in that order. Set `pose` to the state name. Draw a layer if its `toggle` is null or the selected value of that toggle equals its `state`. The `visible` field describes default idle only.
3. Draw in ascending `z` at (0, 0) using source-over. Each group in `transforms` supplies a final canvas matrix for its `ids` in Canvas 2D order `[a,b,c,d,e,f]`. Reset to identity for unlisted layers. Each matrix already includes the pose of the parent. Use the parent chain only for additional motion.
4. Use absolute pixel pivots, measured right and down from the top left. Transform each pivot with the part's pose matrix before applying secondary motion in canvas space. Keep iris highlights with the iris, the badge with the lanyard and the tablet with the carrying hand. The ponytail, bangs, side locks, rear and front hood, and both jacket hems can swing separately.

### Pose recipes

R and L are Nuna's own right and left. R appears on the viewer's left. An arm swap includes upper arm, lower arm and hand. Each swap uses the state suffix from the manifest. Angles below describe the saved transforms in degrees clockwise. The head tilt is relative to the torso.

| State | Arm and prop selection | Torso / head | Expression | Eyes / mouth |
| --- | --- | ---: | --- | --- |
| `idle` | Base arms, tablet low in R | 0° / 0° | smile | open / closed |
| `working` | Both arms, R thumb and raised tablet swap. Gaze follows the screen. | −2° / −12° | read | open / closed |
| `needs-you` | Swap L for a shoulder-height wave. R keeps the low tablet. | +1° / +6° | smile | open / closed |
| `waiting` | Both arms, R thumb and upright tablet swap for a two-hand hold against the chest. | +3° / +8° | neutral | open / closed |
| `done` | Swap L for a small raised fist. R keeps the low tablet. | −7° / −6° | happy | happy / closed |
| `limit` | The sheet shows the release pose. The app swaps in the open night hand, hides the grip thumb and drops the tablet to the ground. | −7° / −15° | pout | open / closed |
| `night` | Swap both arms for loose hands. Hide `thumb_R` and `tablet`. | +5° / +17° | night | blink / closed |

### Face switches

[![Eight expressions without and with glasses, followed by mouth shapes](expressions.png)](expressions.png)

- `glasses` starts at `off`. Set it to `on` to draw the frame in front of the side locks and behind the bangs. Carry this preference across poses.
- `eye_R` and `eye_L` each take `open`, `happy` or `blink`. The open eye combines white, iris and pupil, two highlights, lashes and lid. Happy uses an upward arc. Blink uses the relaxed closed lid, also used at night.
- `mouth` selects one of `closed`, `A`, `I`, `U`, `E`, `O`, `pout` and `worry`. Every pose and expression defaults to `closed`. The app briefly overrides the mouth for surprised and happy taps (O and A), the wave (E), the cheer (A) and speech syllables. A speech override changes only this switch. Return to `closed` when the reaction and speech finish. The expression sheet illustrates additional mouth variants for reference.
- `expressions` holds the eight sheet faces plus `read` and `night`. Each has switches and local transforms. For a head preview, apply them directly to the idle layers. A full pose already contains its listed expression. To change it, replace the face switches and use `poseMatrix × inverse(currentExpressionMatrix) × newExpressionMatrix` per layer. Missing matrices are identity.

## Layer order and pivots

Each ID maps to `../../parts-v3/<id>.png`.

<details>
<summary>All 96 layers from back to front</summary>

| z | ID | Pivot (x, y) | Parent | Toggle = state |
| ---: | --- | ---: | --- | --- |
| 0 | `ponytail` | 360, 75 | `hair_back` | — |
| 2 | `skirt_inner` | 411, 778 | `skirt` | — |
| 3 | `leg_L` | 377, 826 | `skirt` | — |
| 4 | `leg_R` | 334, 821 | `skirt` | — |
| 6 | `shoe_L` | 369, 1052 | `leg_L` | — |
| 7 | `shoe_R` | 333, 1065 | `leg_R` | — |
| 10 | `skirt` | 366, 447 | `hoodie` | — |
| 15 | `hood_back` | 358, 265 | `hoodie` | — |
| 16 | `neck` | 360, 262 | `hoodie` | — |
| 25 | `arm_upper_R` | 263, 326 | `hoodie` | — |
| 26 | `arm_upper_L` | 451, 322 | `hoodie` | — |
| 27 | `arm_upper_R_working` | 265, 322 | `hoodie` | `pose = working` |
| 28 | `arm_upper_L_working` | 451, 322 | `hoodie` | `pose = working` |
| 29 | `arm_upper_L_needs-you` | 457, 324 | `hoodie` | `pose = needs-you` |
| 30 | `arm_upper_R_waiting` | 262, 320 | `hoodie` | `pose = waiting` |
| 31 | `arm_upper_L_waiting` | 466, 320 | `hoodie` | `pose = waiting` |
| 32 | `arm_upper_L_done` | 457, 325 | `hoodie` | `pose = done` |
| 34 | `arm_upper_R_limit` | 263, 326 | `hoodie` | `pose = limit` |
| 35 | `arm_upper_L_limit` | 451, 322 | `hoodie` | `pose = limit` |
| 36 | `arm_upper_R_night` | 263, 326 | `hoodie` | `pose = night` |
| 37 | `arm_upper_L_night` | 451, 322 | `hoodie` | `pose = night` |
| 40 | `hoodie` | 366, 446 | — | — |
| 42 | `hem_R` | 293, 500 | `hoodie` | — |
| 43 | `hem_L` | 436, 499 | `hoodie` | — |
| 44 | `hood` | 359, 265 | `hoodie` | — |
| 45 | `lanyard` | 361, 263 | `hoodie` | — |
| 46 | `card` | 370, 383 | `lanyard` | — |
| 47 | `thumb_R` | 238, 631 | `hand_R` | — |
| 48 | `thumb_R_limit` | 238, 631 | `hand_R_limit` | `pose = limit` |
| 49 | `tablet` | 256, 640 | `hand_R` | — |
| 52 | `arm_lower_R` | 257, 430 | `arm_upper_R` | — |
| 53 | `arm_lower_L` | 457, 428 | `arm_upper_L` | — |
| 56 | `arm_lower_R_working` | 254, 436 | `arm_upper_R_working` | `pose = working` |
| 57 | `arm_lower_L_working` | 457, 428 | `arm_upper_L_working` | `pose = working` |
| 58 | `arm_lower_R_waiting` | 235, 434 | `arm_upper_R_waiting` | `pose = waiting` |
| 59 | `arm_lower_L_waiting` | 484, 434 | `arm_upper_L_waiting` | `pose = waiting` |
| 60 | `arm_lower_L_needs-you` | 473, 433 | `arm_upper_L_needs-you` | `pose = needs-you` |
| 63 | `arm_lower_L_done` | 473, 433 | `arm_upper_L_done` | `pose = done` |
| 66 | `arm_lower_R_limit` | 257, 430 | `arm_upper_R_limit` | `pose = limit` |
| 67 | `arm_lower_L_limit` | 457, 428 | `arm_upper_L_limit` | `pose = limit` |
| 68 | `arm_lower_R_night` | 257, 430 | `arm_upper_R_night` | `pose = night` |
| 69 | `arm_lower_L_night` | 457, 428 | `arm_upper_L_night` | `pose = night` |
| 86 | `thumb_R_working` | 153, 384 | `hand_R_working` | `pose = working` |
| 87 | `thumb_R_waiting` | 307, 426 | `hand_R_waiting` | `pose = waiting` |
| 93 | `tablet_working` | 152, 396 | `hand_R` | `pose = working` |
| 94 | `tablet_waiting` | 325, 421 | `hand_R` | `pose = waiting` |
| 109 | `hand_R` | 230, 600 | `arm_lower_R` | — |
| 110 | `hand_L` | 477, 603 | `arm_lower_L` | — |
| 111 | `hand_R_working` | 178, 422 | `arm_lower_R_working` | `pose = working` |
| 112 | `hand_L_working` | 477, 603 | `arm_lower_L_working` | `pose = working` |
| 113 | `hand_L_needs-you` | 537, 354 | `arm_lower_L_needs-you` | `pose = needs-you` |
| 116 | `hand_L_done` | 545, 331 | `arm_lower_L_done` | `pose = done` |
| 117 | `hand_R_waiting` | 299, 438 | `arm_lower_R_waiting` | `pose = waiting` |
| 118 | `hand_L_waiting` | 435, 438 | `arm_lower_L_waiting` | `pose = waiting` |
| 119 | `hand_R_limit` | 230, 600 | `arm_lower_R_limit` | `pose = limit` |
| 120 | `hand_L_limit` | 477, 603 | `arm_lower_L_limit` | `pose = limit` |
| 121 | `hand_R_night` | 230, 600 | `arm_lower_R_night` | `pose = night` |
| 122 | `hand_L_night` | 477, 603 | `arm_lower_L_night` | `pose = night` |
| 130 | `hair_back` | 360, 190 | `face` | — |
| 132 | `ear_R` | 306, 191 | `face` | — |
| 133 | `ear_L` | 405, 187 | `face` | — |
| 135 | `face` | 361, 232 | `neck` | — |
| 136 | `cheeks` | 361, 196 | `face` | — |
| 140 | `white_R` | 333, 184 | `face` | `eye_R = open` |
| 141 | `iris_R` | 333, 184 | `face` | `eye_R = open` |
| 142 | `light1_R` | 329, 181 | `iris_R` | `eye_R = open` |
| 143 | `light2_R` | 333, 181 | `iris_R` | `eye_R = open` |
| 144 | `lower_lash_R` | 333, 192 | `face` | `eye_R = open` |
| 145 | `upper_lash_R` | 333, 179 | `face` | `eye_R = open` |
| 146 | `lid_R` | 333, 173 | `face` | `eye_R = open` |
| 147 | `closed_happy_R` | 333, 187 | `face` | `eye_R = happy` |
| 148 | `blink_R` | 333, 186 | `face` | `eye_R = blink` |
| 149 | `brow_R` | 333, 161 | `face` | — |
| 152 | `white_L` | 382, 178 | `face` | `eye_L = open` |
| 153 | `iris_L` | 382, 178 | `face` | `eye_L = open` |
| 154 | `light1_L` | 379, 175 | `iris_L` | `eye_L = open` |
| 155 | `light2_L` | 383, 175 | `iris_L` | `eye_L = open` |
| 156 | `lower_lash_L` | 382, 186 | `face` | `eye_L = open` |
| 157 | `upper_lash_L` | 382, 173 | `face` | `eye_L = open` |
| 158 | `lid_L` | 382, 167 | `face` | `eye_L = open` |
| 159 | `closed_happy_L` | 382, 181 | `face` | `eye_L = happy` |
| 160 | `blink_L` | 382, 180 | `face` | `eye_L = blink` |
| 161 | `brow_L` | 382, 155 | `face` | — |
| 165 | `mouth_closed` | 361, 216 | `face` | `mouth = closed` |
| 166 | `mouth_A` | 361, 216 | `face` | `mouth = A` |
| 167 | `mouth_I` | 361, 216 | `face` | `mouth = I` |
| 168 | `mouth_U` | 361, 216 | `face` | `mouth = U` |
| 169 | `mouth_E` | 361, 216 | `face` | `mouth = E` |
| 170 | `mouth_O` | 361, 216 | `face` | `mouth = O` |
| 171 | `mouth_worry` | 361, 216 | `face` | `mouth = worry` |
| 172 | `mouth_pout` | 361, 216 | `face` | `mouth = pout` |
| 175 | `side_hair_R` | 305, 184 | `face` | — |
| 176 | `side_hair_L` | 411, 178 | `face` | — |
| 180 | `glasses` | 358, 185 | `face` | `glasses = on` |
| 182 | `bangs` | 355, 108 | `face` | — |
| 183 | `fin` | 401, 157 | `bangs` | — |

</details>

## Verification and integration

From the repository root, run the [checker](../../parts-v3/check.cjs) with Node and `pngjs` 7 on the module search path. An isolated installation works with these commands.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" pngjs@7
NODE_PATH="$deps/node_modules" node design/parts-v3/check.cjs
```

Add `--write` to refresh only `recomposed.png`. The checker validates parent links, variants, pivots, PNG dimensions and alpha, then stacks the decoded layers using integer-weighted source-over with rounding after each layer. Both idle comparisons gave **0 changed pixels out of 835,200, 0 alpha changes and maximum RGBA channel delta 0**. The saved recomposition also matches the glasses-off stack.

<details>
<summary>Additional drawing prompts for the rig</summary>

### Portrait

> Production character asset, transparent background. This is our original character. Draw her in EXACT same identity, proportions, color tones, brushwork, and pose as input, from high ponytail to bottom edge of hoodie and very top of black skirt only. One very high resolution UPPER BODY FRONT portrait, vertically framed, centered. Do not show her arms below the elbow. Change only the following: 1) REMOVE all eyeglasses so we see her big bright brown eyes clearly. Keep smile and EXACT same young adult soft face, side hair wisps, white patches of hair, two tiny blue hair clips, long black high ponytail to viewer right. 2) Take off her lanyard and badge so we see plain white t-shirt under unzipped blue hoodie. 3) No tablet. No text, outline glow, shadow, or framing.

### Gesture reference

> An animator's cleaned up drawing of gesture variations of our original character in input, same body and wardrobe, drawn exactly in the input style. Rectangular canvas, transparent background. 2 x 2 evenly divided grid. FOUR well separated medium shots, each showing ONLY the torso, shoulders, hands and forearms, from below chin down to hips. No faces. Match the source colors and proportions. She is wearing that same unzipped blue hoodie with folded down hood, baggy long blue sleeves gathered up at elbows with ribbed cuffs, forearms bare, white T-shirt neatly tucked into black skirt, same blue ID lanyard.
>
> Top LEFT view: her anatomical right hand (on viewer left) holds a plain dark tablet at chest height, lifted to one side well OUTSIDE her chest and shoulder silhouette, screen tilted toward her face. Elbow bent close to her side. Fingers wrap around bottom outer corner of tablet. Her other arm hangs straight down.
>
> Top RIGHT view: LEFT hand raised in a friendly open-palmed wave at shoulder level, on viewer RIGHT. Palm facing viewer, all five fingers slightly spread, thumb closest to right edge of canvas. Elbow away from torso, forearm pointing up. Her opposite arm relaxed down. No tablet.
>
> Bottom LEFT view: straight on, clutching the same tablet upright against center of chest with two hands holding it on opposite sides, elbows low and to either side. Four fingers on each hand curling gently around tablet edges and thumbs behind the tablet.
>
> Bottom RIGHT view: a confident small fist pumped in the air on viewer right, fist at shoulder height, elbow below it, clearly separated from torso and angled away, opposite arm down, no tablet.
>
> Each pose must show the complete raised hands, elbows and shoulders without cropping, with ample air between all four drawings and all canvas edges. Pay careful attention to correct anatomy and arm proportions and each hand with four fingers plus one thumb. No text, no labels, no lettering or logos. Clean transparent background.

</details>
