# Break the Loop: adjustable symptom dynamics

Experimental Kyuri-only version for *Getting to know your network theory: A simulation game*. Open `index.html` in a browser to play; the complete game is self-contained and works offline. This branch is `kyuri-sliders`. This local experiment has not replaced the public game.

Start with nine depression symptoms at 92% intensity and six treatment coins. Get all nine to 10% or below together. The dynamics implement Park, Waldorp & Vasconcelos (2026), model with `f(s) = s`, matching causalnet’s built-in nonlinear update. The Ising engine and model selector have been removed.

## Intervention sliders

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

The 21 directed influences follow Appendix A4 (rows are sources, columns targets). Self-feedback starts at 0.30; boost is 9.50 (Table 3 base). Baseline β uses the normal-period values in Table 2. Numerical settings: reflected Euler–Maruyama, `dt = 0.02`, independent additive Gaussian noise `sigma = 0.10`, initial intensity `0.92`. These numerical settings, doses and rules are illustrative. No artificial decay or post-treatment clamping is imposed.

## Dedicated models with causalnet: evaluation

[causalnet](https://github.com/KyuriP/causalnet) generates directed networks from a skeleton, constrains orientations, summarizes feedback topology, specifies per-node parameters and simulates weighted directed networks. Its source-to-target matrix convention matches this game. See [network generation](https://github.com/KyuriP/causalnet/blob/main/R/generate_directed_networks.R), [parameters](https://github.com/KyuriP/causalnet/blob/main/R/specify_parameters.R) and [simulation](https://github.com/KyuriP/causalnet/blob/main/R/simulate_dynamics.R).

**Matching equations:** the game and causalnet’s built-in `nonlinear` model both use `1 + delta * s`. A custom R update is unnecessary for this model. The total drift remains nonlinear because it also contains `s*(1-s)` and interactions between nodes. Matching the equations makes dedicated model transfer simpler; exported parameters still need an explicit equation identifier and numerical settings. The package also supports linear and arbitrary custom updates, which this browser engine does not implement. R and JavaScript RNGs differ: identical integer seeds do not imply identical noisy paths.

Recommended implementation:

1. Define or select a directed network in R and assign weights, baseline drives, self-feedback, amplification, noise and initial conditions. Enumeration is optional when directions are already known. Use small or constrained skeletons: enumeration grows exponentially, and the inspected implementation constructs the combinations before applying `max_networks` to the returned results.
2. Export versioned JSON with stable node IDs/labels, matrix orientation, weights, parameter vectors, explicit equation choice, integration/boundary settings, intervention ranges and winning rule.
3. Add a validated configuration loader, variable node count and automatic layout. The current engine and display assume nine specific symptoms. These import/layout features have **not** been implemented in this experiment.
4. Check deterministic trajectories against causalnet, then compare distributions for noisy runs. Arbitrary R custom functions require a separate browser implementation or an R backend; data export alone cannot transfer their behavior.

**Evidence checked 2026-12-10:** `simulate_dynamics.R` blob `6512512bfc57073043e747559be6e98460525f4f`. The built-in `nonlinear` update with zero noise, the current weighted nine-node network and 1,000 steps (`dt=.02`, 20 time units) matched this JavaScript engine with maximum absolute error `4.31e-12`. No custom R update was used. A three-node skeleton generated eight one-direction-per-edge variants, and a weighted variant simulated successfully. The evaluation ran upstream R function sources directly; the full package was not installed. This establishes compatibility for the tested deterministic fixture, not every package configuration. The opening state still has reinforcing drift. A verified three-coin winning strategy is: lower Worthlessness’s baseline drive by 1.50, lower Low mood’s baseline drive by 1.50, then remove the Fatigue → Sleep problems arrow. Each move is followed by the normal response window.

## Source and verification

- `source/index.template.html`: interface and learning guide.
- `symptoms.js`: presentation labels and positions.
- `dynamics.js`: continuous model, variable doses and forecasts.
- `game.js`: sliders, targets, timing, budget, history, undo and awards.
- `style.css`: appearance and responsive layout.

Rebuild and run numerical checks:

```sh
python3 scripts/build.py
node tests/dynamics-model-checks.cjs
```

Browser checks require Playwright and a browser. They cover offline loading, sliders, previews, fixed costs, forecast cache separation, partial edges, repeated self-feedback reductions, field doses, undo/RNG restoration, an actual victory, mobile layout and keyboard controls:

```sh
node tests/browser-checks.cjs
# Optional: BROWSER_EXECUTABLE=/path/to/chromium-or-opera
```

The R comparison accepts an installed causalnet package or an upstream source directory:

```sh
node tests/causalnet-parity.cjs
# Optional: CAUSALNET_SOURCE_DIR=/path/to/causalnet/R
# Optional: RSCRIPT=/path/to/Rscript
```

Commit the rebuilt `index.html` with source changes. `capsule.json` contains Galvoro-compatible learning metadata.

## References and license

Park, Waldorp & Vasconcelos (2026). *A Mechanistic Model of Symptom Dynamics: Implications for Statistical Network Analyses.* [Article](https://doi.org/10.1080/00273171.2026.2710730).

Borsboom (2017). *A network theory of mental disorders.* [Article](https://doi.org/10.1002/wps.20375).

Author: Denny Borsboom, University of Amsterdam. Game licensed under [CC BY 4.0](LICENSE). The browser engine implements the published equation independently. Upstream causalnet source is used externally for optional verification and is not included in the game bundle.
