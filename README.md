# Tool Profiles

**A shared library of true-size tool outlines for Gridfinity bins, foam inserts and shadow boards, traced by the people who own the tools.**

Find your tool and turn it into a Gridfinity bin in [Grid Ctrl](https://woodwerd.github.io/grid-ctrl/), or download its profile as an SVG or DXF. Every size is in mm.

**[Open the library](https://woodwerd.github.io/tool-profiles/)**

## Add a tool

**[How to add a tool, in pictures](https://woodwerd.github.io/tool-profiles/guide.html)**. In short:

1. Trace your tool from a photo in [Trace Ctrl](https://woodwerd.github.io/trace-ctrl/) and press **Share** there. The library page opens with your tool in it.
2. Check the name, type and length. The tool should stand upright.
3. Press **Continue on GitHub**. The form opens filled in. Tick the box and send it.

A check runs by itself and draws your profile. Once a reviewer approves it, it goes on the page with your GitHub name on it. You need a free GitHub account to share, and none to look or download.

**What belongs here:** profiles you traced from a tool in your hands, with a length you measured. **What doesn't:** files copied from other sites or toolmakers, photos, and finished bins.

- **Measured** means the length was checked with a ruler or caliper.
- **Printed, fits** means someone printed a bin and the tool dropped in.

## Review a profile

1. Open the request. The check's comment has the drawing and what it found.
2. If it is the tool it says it is, reply `approve`. The `approved` label does the same. It is published and the request closes.
3. If not, say what is wrong. When the person edits the form, the check runs again.

### Correct a name

Reply on the request with one line for each thing to change:

```text
part: 97 72 180
brand: KNIPEX
type: Pliers
```

On an open request this changes the form and checks it again, so approve it after that. On a published one it changes the library. **Correct the name** on the library page opens the right request.

Only people who can write to this repo can approve or correct. If the form changes after the check, approval is refused until you have seen the new drawing.

## Repository layout

| Path                      | What                                                               |
| ------------------------- | ------------------------------------------------------------------ |
| `site/`                   | The library page. This folder is what GitHub Pages publishes.      |
| `site/profiles/`          | One folder for each tool, and `index.json`, which lists them.      |
| `site/profile.js`         | What makes a profile good enough. The page and the check share it. |
| `site/config.js`          | The repo that takes in new profiles.                               |
| `scripts/`                | The check and the publishing, run by GitHub Actions.               |
| `.github/ISSUE_TEMPLATE/` | The share form.                                                    |
| `test/`                   | Tests, with `npm test`. Needs Node 22 and nothing installed.       |

The check keeps its drawings on the `previews` branch.

## License

© 2026 WOODWERD LLC and the people credited on each profile.

- **Profiles** (`site/profiles/`): [CC BY-SA 4.0](LICENSES/CC-BY-SA-4.0.txt). Credit the person named in the profile's file, and share your changes under the same license.
- **Code:** [GNU AGPL 3.0](LICENSE) only.
- **Fonts:** Inter and JetBrains Mono, under the Open Font License in `site/fonts/`.

Brand names and part numbers only say which tool a profile fits. This library is not affiliated with or endorsed by any toolmaker. The licenses don't cover the WOODWERD mark.
