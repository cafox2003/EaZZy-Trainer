# Third-party notices

EaZZyTrainer is licensed under GPL-3.0-or-later (see `LICENSE`). It includes or depends on the following third-party work.

## Alg-Trainer algorithm sets (MIT)

The algorithms in `public/data/algs/coll.txt`, `oll.txt`, `pll.txt` and `epll.txt` are taken from Alg-Trainer by Tao Yu (https://github.com/tao-yu/Alg-Trainer), and then filtered and checked by this project's tests. Alg-Trainer's license, reproduced in full:

```
MIT License

Copyright (c) 2017-2021 Tao Yu

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## cubing.js (MPL-2.0 OR GPL-3.0-or-later)

https://github.com/cubing/cubing.js, by Lucas Garron and contributors. Used for Bluetooth cube connection (`cubing/bluetooth`), the 3D cube view (`cubing/twisty`), SVG case diagrams, scrambles, and puzzle/algorithm logic. cubing.js is dual-licensed; this project uses it under the GPL-3.0-or-later option. Its source and license are available from the repository above and in the `cubing` npm package.

## Other runtime dependencies

Bundled into the build through npm (license as declared in each package's `package.json`): react, react-dom, scheduler (MIT); three (MIT); random-uint-below (Unlicense); @cubing/lazy-promise, @optique/core, @optique/run, fflate, type-fest and related packages (MIT or MIT/CC0). Build and test tooling (vite, vitest, TypeScript, etc.) is not distributed in the output. Run `npm ls --all` to see the full tree.

## Colour palette

Step colours use the Okabe-Ito colour-blind-safe palette (Masataka Okabe and Kei Ito, "Color Universal Design"). It is a published set of colour values, not code.

## Optional, not bundled: WebBluetooth for Firefox

On Firefox, Web Bluetooth needs the third-party "WebBluetooth for Firefox" extension and its native helper (https://addons.mozilla.org/addon/webbluetooth-for-firefox/, project repository listed there, apparently https://github.com/rfvx/web-bluetooth-firefox). It is not part of this project and nothing from it is included here.
