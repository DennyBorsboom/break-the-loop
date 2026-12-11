# Break the Loop: four ways to explore symptom networks

[Play Break the Loop online](https://dennyborsboom.github.io/break-the-loop/).

A simulation game for *Getting to know your network theory: A simulation game*. Choose the tutorial, play the Depression network, adapt it, or build a custom model compatible with causalnet. You can also download this repository and open `index.html` directly in a browser; the complete game is self-contained and works offline.

The opening menu offers four choices, using plain-language names:

| Mode | Experience |
| --- | --- |
| Tutorial | Seven guided steps explain symptoms, arrows and the four treatments, with free demonstrations on the actual model. Each demonstration starts from the same initial conditions. |
| Depression network | A simple ready-to-play game with fixed treatment strengths and six coins. No model editor, dose sliders, forecasts or numerical clock are shown. |
| Change the depression network | Opens the editor on the depression model, then provides adjustable interventions during play. |
| Build your own network | Opens the editor with one symptom and no connections. Add symptoms and arrows, then play with adjustable interventions. |

The tutorial leads into a fresh Depression network game. **Choose another game** returns to the opening menu between moves. Starting a mode resets the round and its intervention settings, so experimental changes cannot leak into the standard game. The standard network is called **Depression network** in the main interface; scientific attribution remains in the references.

The dynamics use the Park, Waldorp & Vasconcelos model with `f(s)=s`, matching causalnet’s built-in nonlinear update. The Ising engine is absent.

## Visible external fields

Each symptom has a separate outside-influence box with an arrow into the symptom. The box represents its baseline external field β, not another symptom. An up arrow means an activating field, a down arrow means a suppressing field, and zero means no baseline field. In the simple game, direction arrows and a signed strength meter keep the display compact; editable games and the model builder also show the numeric value. Hover or keyboard focus provides an accessible description. Clicking a field box selects that symptom's field treatment; the tutorial demonstrates fields without making them interactive treatment controls.

The meter is centred at zero and grows monotonically with absolute field magnitude on a compressed scale. Lowering a positive field weakens upward drive; lowering a negative field strengthens downward drive. The depression model starts with negative baseline fields, so it displays downward influences even before any treatment. A field treatment changes the box immediately without resetting the symptom's intensity. Changed boxes have a tinted background; undo restores the prior field value and display. The source boxes appear in the model editor and its live previews as well.

## Fixed treatments in the standard game

Each treatment costs one coin. Ease a symptom subtracts 25 percentage points with a 10% floor; reduce self-reinforcement halves the self coefficient; reduce ongoing pressure lowers baseline drive by 1.00; weaken a connection halves one directed edge weight. These fixed doses also power the tutorial. They are illustrative game choices, not estimates of clinical treatment effects. A verified five-coin winning path exists with the default random sequence.

## Intervention sliders in the two editable modes

Every intervention costs **one coin at every strength**. Select a card, adjust its slider, and choose a symptom or arrow. The target panel shows exact before-and-after values before purchase.

| Intervention | Range | Effect | Default |
| --- | --- | --- | --- |
| Symptom state | 0–100 percentage points, steps of 5 | Reduce current intensity once, stopping at 10%; dynamics remain free | 25 points |
| Self-feedback | 0–100%, steps of 5% | Reduce the selected current self coefficient for the round | 50% |
| Baseline drive | 0–1.50 β units, steps of 0.05 | Subtract from the selected baseline drive for the round | 0.25 |
| Directed edge | 0–100%, steps of 5% | Reduce the selected current edge weight for the round; 100% removes it | 25% |

Repeated percentage reductions act on the remaining value: 0.20 → 0.10 → 0.05 for two 50% edge reductions. The reverse arrow is separate. State interventions do not change parameters; parameter interventions do not reset intensity. Zero strength cannot be purchased. Slider settings survive switching types and restarting.

Equal coin costs and these ranges are exploratory design choices. They do not establish equal efficacy, effort or cost. Stronger doses cost no extra coin; this version explores dose effects rather than optimizing a dose-dependent cost function.

## Time, forecasts and undo

Treatments are followed by up to 20 model-time units. **Watch +10** advances time for free. Pause and Resume control playback. Time pauses between moves; units are dimensionless model time, not days. Green means intensity ≤ 10%, a game rule rather than a clinical recovery criterion. Success is checked at every numerical step, stopping at the first all-green state.

Forecasts cost one coin and estimate all-green probability **at 40 model-time units**, using 256 simulated paths per scenario, also reporting expected average intensity. A forecast is tied to its target **and exact selected magnitude**. Moving a slider cannot reuse another dose’s forecast. Returning to a purchased dose is free until an intervention or passage of time changes the model. Separate paired seeds keep forecasts from advancing the player’s random sequence. A zero estimate means no successes in this sample, not impossibility. The fixed-horizon event differs from winning earlier.

Undo costs one additional coin and restores the model, state, time, forecasts and random sequence. Earlier spending remains spent. History records each intervention and forecast magnitude. Restart resets the network and random sequence while retaining sliders.

## Model

```text
ds_i = s_i(1-s_i) [beta_i + alpha_ii*s_i
       + (1 + delta_i*s_i) sum_(j != i) alpha_ji*s_j] dt + sigma_i dW_i
```

In the depression preset, the 21 directed influences follow Appendix A4 (rows are sources, columns targets). Self-feedback starts at 0.30; boost is 9.50 (Table 3 base). Baseline β uses the normal-period values in Table 2. Numerical settings: reflected Euler–Maruyama, `dt = 0.02`, independent additive Gaussian noise `sigma = 0.10`, initial intensity `0.92`. These numerical settings, doses and rules are illustrative. No artificial decay or post-treatment clamping is imposed.

## Custom model builder

Choose **Change the depression network** or **Build your own network** on the opening menu. During those games, **Build or edit a model** reopens the editor. The editor runs offline and needs no R installation to build or play a model.

1. Start from the three-symptom loop, the depression preset or the current model.
2. Add symptoms, then select each one to edit its name, starting intensity, baseline drive, self-feedback, amplification and noise. Set noise to zero for a deterministic model.
3. Choose **Draw arrows**, then click a source and its target. New arrows start at 0.20. Edit their weights in the connections table. Alternatively, use the From/To selectors to add or update an arrow. Each direction is separate. Negative weights inhibit the target and are shown in red with dashes. Self-feedback is set in the node settings.
4. Choose **Play this model** to start a fresh round. The game adapts its diagram, counters, forecasts, history, restart and undo to the custom network. A model starting entirely in the green band starts won.
5. Choose **Save model** to keep a portable JSON file; **Load model** reads it back. Closing the editor preserves its draft for this session. Reloading the page requires loading a saved file again.

The supported browser model is explicitly identified as `causalnet-nonlinear`, using `f(s)=s`, reflected boundaries on [0,1] and integration step 0.02. Imports validate the schema, equation, unique IDs, names, node count, parameter ranges, edge endpoints and duplicate directions before replacing a draft. Removing a symptom also removes its connections. Model IDs remain stable when names change.

Supported ranges are: 1–12 symptoms; baseline drive β from −5 to 5; self-feedback from −2 to 2; amplification δ from 0 to 20; noise σ from 0 to 0.5; initial intensity from 0 to 1; directed weights from −2 to 2. Integration settings, the six-coin budget and the 10% green threshold are shared game settings. Imported models must use the supported nonlinear equation, rather than an arbitrary R custom function.

## Using the actual causalnet package

**Export causalnet R** downloads a ready-to-run R script. It calls `get_sample_parameters()` and `simulate_dynamics()` from [causalnet](https://github.com/KyuriP/causalnet), using the selected node parameters and weighted directed adjacency matrix, then plots the trajectories. It uses the package default nonlinear equation; no custom update function is needed. R must have the package installed (`install.packages("causalnet")`). The interactive browser uses an independently implemented version of the same equation, not an embedded R session. Identical R/browser seeds do not give identical noisy paths because their random generators differ.

Models created in R can also be loaded into the game:

```r
source("tools/export-causalnet.R")
write_game_model(adj_matrix, params, S0,
                 title = "My symptom theory",
                 labels = c("Sleep", "Fatigue", "Worry"),
                 file = "my-model.json")
```

This helper requires `jsonlite`. The matrix uses **rows as sources and columns as targets**; its diagonal must be zero because self-feedback is a separate parameter vector. If row/column names are supplied, they must agree in order. Named parameter vectors are reordered to the matrix's names. The JSON file can be opened through **Load model**. Networks selected from causalnet's orientation enumeration can be exported the same way after assigning weights and parameters. The editor itself uses explicit arrows rather than enumerating every possible orientation.

For larger skeletons, constrain directions before enumerating: combinations grow exponentially, and the inspected package source constructs combinations before limiting returned results with `max_networks`.

**Validation on 2026-12-10:** causalnet 0.1.0 was installed from upstream source into an isolated temporary R library, using `simulate_dynamics.R` blob `6512512bfc57073043e747559be6e98460525f4f`. An exported custom three-node model with a negative between-node weight, a negative self coefficient and zero noise matched the package over 2,000 steps with maximum absolute error `1.11e-14`. R export back to JSON preserved its names, topology, parameters and initial state to numerical precision. The depression preset also matched over 1,000 steps with error below `1e-10`. These deterministic checks do not imply identical noisy paths across random generators.

In the editable mode, a verified three-coin strategy for the depression preset is: lower Worthlessness’s baseline drive by 1.50, lower Low mood’s baseline drive by 1.50, then remove the Fatigue → Sleep problems arrow, using the normal response window after each move.

## Source and verification

- `source/index.template.html`: interface and learning guide.
- `symptoms.js`: presentation labels and positions.
- `model-config.js`: model validation, layouts and causalnet R generation.
- `builder.js`: the visual editor and portable model files.
- `field-visual.js`: the shared, signed external-field source boxes.
- `tools/export-causalnet.R`: export models defined in R back to the game.
- `dynamics.js`: continuous model, variable node counts, doses and forecasts.
- `game.js`: sliders, targets, timing, budget, history, undo and awards.
- `style.css`: appearance and responsive layout.

Rebuild and run numerical checks:

```sh
python3 scripts/build.py
node tests/dynamics-model-checks.cjs
node tests/model-builder-checks.cjs
```

Browser checks require Playwright and a browser. They cover offline loading, sliders, previews, fixed costs, forecast cache separation, partial edges, repeated self-feedback reductions, field doses, undo/RNG restoration, an actual victory, mobile layout and keyboard controls:

```sh
node tests/browser-checks.cjs
node tests/builder-browser-checks.cjs
node tests/menu-tutorial-checks.cjs
node tests/field-browser-checks.cjs
# Optional: BROWSER_EXECUTABLE=/path/to/chromium-or-opera
```

The R comparisons use an installed causalnet package; the preset comparison also accepts an upstream source directory:

```sh
node tests/causalnet-parity.cjs
CHECK_CAUSALNET=1 node tests/model-builder-checks.cjs
# Optional: CAUSALNET_SOURCE_DIR=/path/to/causalnet/R
# Optional: RSCRIPT=/path/to/Rscript
```

Commit the rebuilt `index.html` with source changes. `capsule.json` contains Galvoro-compatible learning metadata.

## References and license

Park, Waldorp & Vasconcelos (2026). *A Mechanistic Model of Symptom Dynamics: Implications for Statistical Network Analyses.* [Article](https://doi.org/10.1080/00273171.2026.2710730).

Borsboom (2017). *A network theory of mental disorders.* [Article](https://doi.org/10.1002/wps.20375).

Author: Denny Borsboom, University of Amsterdam. Game licensed under [CC BY 4.0](LICENSE). The browser engine implements the published equation independently. Upstream causalnet source is used externally for optional verification and is not included in the game bundle.
