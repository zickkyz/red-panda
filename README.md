# Red panda pet

A red panda you look after in the browser (Three.js, no install).

Play it: https://zickkyz.github.io/red-panda/

To run it locally you need Node.

    node tools/serve.mjs        then open http://localhost:5173
    node tools/serve.mjs 5173 lan   also lets a phone on the same Wi-Fi open it (prints the address)

Tap or drag food, toys and the brush; stroke the panda; switch the light off for sleep. The save lives in this browser.

Checks: `node tools/play.mjs` (plays it with touch and mouse), `node tools/test-state.mjs`, `node tools/test-quality.mjs`, `node tools/fps.mjs "do=apple"`,
`node tools/shot.mjs out.png "t=4&ui=1"`. Test switches are listed at the top of `src/main.js`.
