# EaZZyTrainer - A ZZ-first virtual cube trainer

A static web app (React + TypeScript, deployable to GitHub Pages) that connects to Bluetooth smart cubes, scrambles, times and breaks down CFOP / ZZ / Roux solves, and trains the cases you get wrong.

    npm install
    npm run dev      # develop
    npm test         # tests
    npm run build    # static build in dist/

Alg sets live as plain text in `public/data/algs` (credits in `NOTICE.txt`); solves and settings are kept in localStorage.
