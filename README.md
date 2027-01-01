<p align="center"><img src="src-tauri/icons/128x128.png" alt="Lunamere's logo: a crescent moon with cat ears" width="96"></p>

<h1 align="center">Lunamere</h1>

<p align="center">One home for all of my apps: install them, open them, and meet Lunaris on every card.</p>

<p align="center">
  <a href="https://github.com/theyoshix/Lunamere/releases/latest"><b>Download for Windows</b></a>
</p>

<p align="center"><img src="docs/board.webp" alt="Lunamere's board: four illustrated cards for Inkwell, Tenelux, Hestia and Nocturne, with Lunaris the catgirl on each, and a fifth peeking in from the next page" width="960"></p>

Every app I make gets a card, and every card is a little scene. Lights twinkle, ink turns into
dragons, and the whole room changes color to match the app you're pointing at.

<p align="center"><img src="docs/vis-anima-open.webp" alt="The Vis Anima card opened into two: Lunaris by a pond with her rig drawn over her, and pixel Lunaris on panes of glass under the water" width="960"></p>

## The apps

<table>
  <tr>
    <td width="340" align="center"><img src="docs/inkwell.webp" alt="Lunaris in plaid pajamas, writing in a big book on her bed" width="320"></td>
    <td>
      <h3>Inkwell</h3>
      <p>A writing app for novelists: chapters, a codex for your characters and places, a canvas to lay the story out, and Lunaris to help when you ask.</p>
      <p><a href="https://github.com/theyoshix/Inkwell">Source</a> · <a href="https://github.com/theyoshix/Inkwell/releases">Releases</a></p>
    </td>
  </tr>
  <tr>
    <td align="center"><img src="public/tiles/tenelux/figure.webp" alt="Lunaris cross-legged on an office chair in a black hoodie" width="250"></td>
    <td>
      <h3>Tenelux</h3>
      <p>A cyberpunk code editor with language support, Git, a terminal and an AI copilot built in.</p>
      <p><a href="https://github.com/theyoshix/tenelux-releases/releases">Releases</a></p>
    </td>
  </tr>
  <tr>
    <td align="center"><img src="public/tiles/hestia/figure.webp" alt="Lunaris by a stone fireplace, reading a message on her phone" width="320"></td>
    <td>
      <h3>Hestia</h3>
      <p>Private group chat, voice and video, end-to-end encrypted and self-hosted. Not even the person running the server can read what you say.</p>
      <p><a href="https://github.com/theyoshix/hestia-releases/releases">Releases</a></p>
    </td>
  </tr>
  <tr>
    <td align="center"><img src="public/tiles/nocturne/figure.webp" alt="Lunaris at her desk with earphones in, building a model robot" width="300"></td>
    <td>
      <h3>Nocturne</h3>
      <p>A holographic music player: gapless, nearly every format, panes you arrange yourself, and every color yours to change.</p>
      <p><a href="https://github.com/theyoshix/Nocturne">Source</a> · <a href="https://github.com/theyoshix/Nocturne/releases">Releases</a></p>
    </td>
  </tr>
  <tr>
    <td align="center"><img src="docs/vis-anima.webp" alt="Lunaris in plaid pajamas on a mossy stone, her rig drawn over her in glowing lines, reaching for a small blue wisp" width="220"></td>
    <td>
      <h3>Vis Anima</h3>
      <p>Rig a 2D character once, from a layered PSD, and bring it to life in any app. It blinks, breathes and talks, and an AI can drive its expressions and gestures.</p>
      <p><a href="https://github.com/theyoshix/vis-anima">Source</a> · <a href="https://github.com/theyoshix/vis-anima/releases">Releases</a></p>
    </td>
  </tr>
  <tr>
    <td align="center"><img src="docs/vis-anima-animation-studio.webp" alt="Three panes of glass underwater, each with a pixel Lunaris: the frame, the painting made from it, and the finished dots" width="320"></td>
    <td>
      <h3>Vis Anima Animation Studio</h3>
      <p>New outfits and frames for pixel sprites: paint them, turn the paintings into clean dots, and animate them.</p>
      <p><a href="https://github.com/theyoshix/vis-anima-animation-studio">Source</a> · <a href="https://github.com/theyoshix/vis-anima-animation-studio/releases">Releases</a></p>
    </td>
  </tr>
</table>

## What Lunamere does

- **Installs your apps.** Click a card, and it gets that app from its own GitHub releases and checks the signature before running anything.
- **Opens your apps,** or switches to one that's already running.
- **Uninstalls cleanly.** You see what data an app keeps on your PC, and you choose whether it goes too.
- **Stays out of the way.** Most apps update themselves. Lunamere updates itself and the two Vis Anima apps, and only when you click.
- **Calms down if you ask.** Reduced motion is in the settings, or it can follow Windows.

Lunaris has been known to change when you're not looking. Try turning a card over.

## Install

Download `Lunamere_…_x64-setup.exe` from the [latest release](https://github.com/theyoshix/Lunamere/releases/latest)
and run it. It installs for you only, so it doesn't ask for administrator rights.

It isn't code-signed, so Windows SmartScreen may warn you the first time: choose **More info**, then **Run anyway**.

## Build

Lunamere is made with [Tauri 2](https://tauri.app/), Rust, React and TypeScript. You need Node 22, Rust and Tauri's
[Windows requirements](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run dev           # in a browser: installs and launches are simulated
npm run tauri dev     # the real app
npm run tauri build   # make the installer
```

Each card is described in [`src/features/tiles/apps.ts`](src/features/tiles/apps.ts), and its art is in
[`public/tiles/`](public/tiles).

## License

[MIT](LICENSE) for the code. Lunaris isn't included in that: she's the mascot of all my apps, and her name, her
character and every picture of her are © 2026 theyoshix, all rights reserved.
