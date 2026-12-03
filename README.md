# Silverstone GP

2D top-down MotoGP-style racing game at Silverstone. Open `index.html` in a browser to play.

- Design: [docs/GDD.md](docs/GDD.md) (source of truth, updated before every change)
- Changes: [CHANGELOG.md](CHANGELOG.md)
- Build: `python3 tools/build.py` joins `src/` into `index.html`
- Recordings: `saved_tracks/` holds exported sessions used as ghost opponents (see [saved_tracks/README.md](saved_tracks/README.md))
- Tests: `npm run test:unit` (unit tests for every function, about 15 s, no browser), `npm run test:browser` (Playwright, about 5 min), `npm test` (both). See GDD 13b.

Workflow: feature branch from `dev` -> update GDD -> change code and unit tests -> build -> `npm run test:unit` -> merge to `dev` with `--no-ff`. Release: `npm test` (full suite) on `dev` -> merge `dev` to `main` -> tag `vX.Y.Z`. See GDD 14.

Track centreline data: TUMFTM racetrack-database (LGPL-3.0).

Track and land heights (`src/track.txt` 5th column, `src/land.txt`, made by `tools/track_elevation.py`): Environment Agency LIDAR Composite DTM 1 m, © Environment Agency copyright and/or database right 2026, Open Government Licence v3.0 (https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The centreline was placed on the map by fitting it to OpenStreetMap data, © OpenStreetMap contributors (ODbL).
