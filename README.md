# EaZZyTrainer - A ZZ-first virtual cube trainer

Inspired by [Acubemy](https://acubemy.com).

EaZZyTrainer is a static web app (React + TypeScript + Vite) that connects to a Bluetooth smart cube, gives you scrambles, times your solves, breaks each solve into steps for CFOP, ZZ or Roux, and then drills the cases you got wrong on a virtual cube. There is no backend.

## Features

- Smart cube connection through Web Bluetooth, with a live virtual cube.
- Scrambles and a timer.
- Phase segmentation of each solve for CFOP, ZZ and Roux.
- Per-step analysis and reconstruction: EOCross (or cross) rated against the shortest solution, F2L pair grading, and COLL / OLL / PLL / EPLL case identification.
- Turn the D face four times the same way (outside a solve) to tell the app the cube is solved.
- Trainer: blunders are added automatically, and drills run on the virtual cube. Cases can also be added by hand from the alg reference.
- Colour-blind-safe step colours, light and dark mode.

## Supported cubes

Anything that `cubing/bluetooth` from [cubing.js](https://github.com/cubing/cubing.js) supports. A QiYi smart cube is the only one tested by the author; others should work but are untested here.

## Browser support

Web Bluetooth works out of the box in Chrome and Edge. Firefox has no Web Bluetooth; it needs the third-party "WebBluetooth for Firefox" extension plus its native helper program installed on your machine. The author has only tested Firefox on Linux with a QiYi cube, and nothing else (other browsers, Windows, macOS, other cubes) has been verified. The app is also usable without a cube, but the main features need one.

## Running it

    npm install
    npm run dev      # dev server
    npm test         # vitest
    npm run build    # type-check and build to dist/

## Deploying to GitHub Pages

`vite.config.ts` sets `base: "./"`, so the build works under a repo subpath. `.github/workflows/pages.yml` runs tests, builds, and deploys `dist/` on every push to `main`. In the repo's Settings, Pages, set the source to "GitHub Actions" once.

## Data and privacy

Solves, settings and trainer state are stored in your browser's localStorage. Nothing is sent to any server; the page makes no analytics or network calls of its own. Clearing site data erases everything.

## Project layout

- `src/` - the app (UI components, solve segmentation, analysis, trainer) and its tests.
- `public/data/algs/` - alg sets as plain text.
- `public/data/methods/` - method definitions (CFOP, ZZ, Roux) as JSON.

## Adding algs

Put algs in a text file in `public/data/algs`, one per line as `Name: moves`. A case with several algs repeats its name. Lines starting with `#` are comments. The tests check that every alg is valid and does what its set claims, so run `npm test` after editing.

## Contributing

Issues and pull requests are welcome. Please run `npm test` and `npm run build` before sending a change, and keep new algs sourced and license-compatible (add credit to `THIRD_PARTY_NOTICES.md`).

## License

GPL-3.0-or-later; see `LICENSE`. cubing.js is dual-licensed MPL-2.0 OR GPL-3.0-or-later and is used under the GPL option.

## Credits

- [cubing.js](https://github.com/cubing/cubing.js) by Lucas Garron and contributors (MPL-2.0 OR GPL-3.0-or-later): Bluetooth connection (`cubing/bluetooth`, which provides the smart cube protocol support, including QiYi), the 3D cube (`cubing/twisty`), SVG case diagrams, scrambles, and puzzle/alg logic.
- Default COLL, OLL, PLL and EPLL algs come from [Alg-Trainer](https://github.com/tao-yu/Alg-Trainer) by Tao Yu (MIT). The full license is in `THIRD_PARTY_NOTICES.md`.
- The look and feel of the solve analysis and trainer is inspired by [Acubemy](https://acubemy.com). EaZZyTrainer is an independent project, not affiliated with or endorsed by Acubemy, and contains none of its code or assets.
- Step colours use the Okabe-Ito colour-blind-safe palette (Masataka Okabe and Kei Ito).
- On Firefox, Web Bluetooth comes from the separate [WebBluetooth for Firefox](https://addons.mozilla.org/addon/webbluetooth-for-firefox/) extension and native helper. It is not bundled or distributed here.

See `THIRD_PARTY_NOTICES.md` for details.
