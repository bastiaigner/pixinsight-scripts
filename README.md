# pixinsight-scripts

PixInsight scripts, distributed through a PixInsight update repository.

| Script | Menu |
|---|---|
| NB Palette Mixer | Script > Utilities > NB Palette Mixer |

## Install

1. In PixInsight: **Resources > Updates > Manage Repositories**, click **Add**, enter:
   ```
   https://bastiaigner.github.io/pixinsight-scripts/
   ```
2. **Resources > Updates > Check for Updates**, install, restart PixInsight.

The repository is not code-signed yet, so PixInsight asks for confirmation before downloading.
Requires PixInsight 1.9.4 or later.

## Development

Each script lives in `src/scripts/<Name>/<Name>.js` (the path it gets inside the PixInsight install).
Push to `main` and GitHub Actions rebuilds the zips and `updates.xri` (`build.sh`) and deploys them to GitHub Pages.
Run `./build.sh` locally to inspect `dist/`.
