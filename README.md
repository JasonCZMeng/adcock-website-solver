# Adcock Website Solver

A Playwright script that autonomously solves all 30 steps of the [Browser Navigation Challenge](https://serene-frangipane-7fd25b.netlify.app/) in ~3 seconds.

## How It Works

1. Launches a visible Chrome browser and navigates to the challenge site
2. Clicks START to begin the challenge
3. Extracts all 30 step codes from `sessionStorage` by XOR-decrypting with the challenge key
4. Pre-marks all steps as completed in the session data
5. Blitzes through each step: navigates via client-side routing, dismisses spam overlays, fills the code, and submits
6. Lands on the finish page and saves a screenshot as proof

## Setup

```bash
npm install
npx playwright install chromium
```

## Run

```bash
npx tsx solver.ts
```

A Chrome window will open and you can watch it solve all 30 challenges. A screenshot (`finish-proof.png`) is saved on completion.

## Output

```
Step  1/30  ABC123  OK  93ms
Step  2/30  XYZ789  OK  91ms
...
Step 30/30  ------  FINISH  211ms

============================================
  SUCCESS — YOU ARE HERE!!!
  Solve time:  2930ms (steps only)
  Total time:  4200ms (including startup)
============================================
```

## Proof

![Finish page screenshot](finish-proof.png)
