# Virtual Lab: Polarization in an Anisotropic (Birefringent) Crystal

An interactive 3D virtual lab (built with [A-Frame](https://aframe.io)) that simulates a He-Ne laser passing through a polarizer, a quartz crystal and an analyzer.
All readings are **simulated** from formulas plus 1% random detector noise; they are not real experimental data.

## Files
- `index.html` - page structure and the 3D scene
- `style.css` - page styling
- `script.js` - lab physics, controls and screens

## Controls
| Key | Action |
|---|---|
| P | Power on/off |
| Q / E | Polarizer angle - / + |
| Up / Down | Crystal thickness + / - |
| Left / Right | Analyzer angle - / + |
| Enter / Space | Record reading |
| C | Calculate |
| T | Coarse / fine step |
| R | Reset |

Drag the mouse to look around. The buttons on the console can also be clicked.

## Run locally
Open `index.html` in a browser (internet needed to load A-Frame).

## Deploy on GitHub Pages
1. Create a repository and upload these files (`index.html` must be in the root).
2. Go to **Settings -> Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save.
3. Your site will be live at `https://<username>.github.io/<repository>/`.
