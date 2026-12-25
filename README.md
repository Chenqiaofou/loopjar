<h1 align="center">loopjar</h1>

<p align="center"><b>I fixed animations that stop moving the moment you put them into PowerPoint.</b><br>Drop an animated SVG or HTML file in. Get a slide that plays by itself.</p>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/film-dark.svg"><img src="docs/film-light.svg" width="880" alt="A goldfish animation is dropped into a jar, and a slide in PowerPoint starts to move. Then: pick PowerPoint on the page, the slide is saved; the same goldfish as a vertical video on a phone and as a GIF in a chat; and an AI that is told: put goldfish.svg into my talk"></picture></p>

<p align="center"><a href="https://chenqiaofou.github.io/loopjar/"><img src="docs/open.svg" height="56" alt="Open loopjar"></a><br>Free. No account, no upload, nothing to install.</p>

Or let your coding agent do it. Run this once, then say **"put this animation into my PowerPoint"**:

```bash
npx skills add Chenqiaofou/loopjar
```

<p align="center">English · <a href="README.zh-CN.md">中文</a></p>

## What you get

<table>
<tr>
<td width="50%" align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/slide-dark.svg"><img src="docs/slide-light.svg" width="400" alt="The next slide comes in, and the goldfish on it swims"></picture><br><b>A slide that moves</b><br>A <code>.pptx</code> that starts by itself in the slide show and loops. Copy it into your deck, or let your agent put it there.</td>
<td width="50%" align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/tall-dark.svg"><img src="docs/tall-light.svg" width="400" alt="The goldfish as a vertical video on a phone, with hearts flying up"></picture><br><b>A vertical video for TikTok and Reels</b><br>The background grows to fill the screen: no black bars. Empty sides are cut, so that it does not look tiny.</td>
</tr>
<tr>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/safe-dark.svg"><img src="docs/safe-light.svg" width="400" alt="The internet of a laptop goes off, and the goldfish swims on"></picture><br><b>Your file stays on your computer</b><br>There is no server. It works with the internet switched off.</td>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ai-dark.svg"><img src="docs/ai-light.svg" width="400" alt="One message to an AI, and a slide with the goldfish comes back"></picture><br><b>One sentence to your AI</b><br>It gets a copy of your own deck with the new slide in it. The original is never touched.</td>
</tr>
<tr>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/chat-dark.svg"><img src="docs/chat-light.svg" width="400" alt="The goldfish as a GIF in a chat, and a heart appears"></picture><br><b>A GIF for the chat</b><br>Never larger than 5 MB.</td>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/post-dark.svg"><img src="docs/post-light.svg" width="400" alt="The goldfish as a video in a post"></picture><br><b>A video for X and LinkedIn</b><br>In the shape of your animation, up to 1920 × 1080.</td>
</tr>
</table>

## Three ways to use it

- **Open [the page](https://chenqiaofou.github.io/loopjar/).** Drop the file, or paste the code your AI just wrote, and click where it goes. No file at hand? There is a goldfish to try.
- **Tell your AI.** *"Put this animation into my talk, after slide 3. I also want it for TikTok."* It finds out the rest by itself.
- **Install it.** Click **Install** on the page (Chrome, Edge), or add it to the Dock or the Home Screen (Safari). Then it opens like any app, also without the internet. New versions come by themselves.

You set nothing. It finds out how long one round is and cuts exactly there, so the end meets the beginning. Every picture is calculated, not filmed off the screen, so a slow computer drops nothing. A see-through animation gets a background it can be seen on.

<details><summary>Other ways to give it to your agent</summary>

**Claude Code plugin**

```
/plugin marketplace add Chenqiaofou/loopjar
/plugin install loopjar@loopjar
```

**No Node, or an agent without skills?** Say this:

> Download https://github.com/Chenqiaofou/loopjar and copy its folder `skills/loopjar` to `.agents/skills/loopjar` here. Then follow the `SKILL.md` in it and put my animation into a slide.

The skill needs Python 3.9 or newer, and Chrome, Chromium or Edge. Nothing else is installed.

**The page without the internet**: [download it](https://github.com/Chenqiaofou/loopjar/archive/refs/heads/main.zip), unzip, double-click `index.html`.

</details>

## What it opens

| | |
|---|---|
| **SVG** | CSS animations, SMIL (`<animate>` and family), gradients, filters, masks, embedded fonts and pictures |
| **HTML with CSS animations** | yes |
| **HTML with scripts** | mostly: canvas 2D, timers, `requestAnimationFrame`, Web Animations |
| **Pages that move when you scroll** | yes: the whole page goes by once, from top to bottom, and stays at the end. Or one click, and it is only the first screen |
| **Pages that wait for a click or the mouse** | no, nobody clicks in here. The page says so and gives you a sentence for your AI |
| **Scripts or fonts from the internet** | no, loopjar never goes online. The page says so and gives you a sentence for your AI: "put everything into one file" |
| **WebGL, Lottie, videos inside the page** | not yet |

## Where it was tried

| Opened and looked at | Checked by the tests | Not tried yet |
|---|---|---|
| Keynote on a Mac: it finds the video, starts it by itself and loops it, according to its own settings | The video and the GIF in Chrome and in the engine of Safari, picture by picture | PowerPoint for Windows and Mac, WPS, Google Slides |

The slide is built like PowerPoint builds its own: a normal H.264 video, the first picture as its cover, "start automatically", "loop until stopped". Does it not play for you? [Tell me](https://github.com/Chenqiaofou/loopjar/issues) which version you have. **Just the video** gives you the MP4: Insert, Video, This device.

The page is tested in Chrome, in Firefox and, on a real Mac, in the engine of Safari. Edge is built like Chrome. Before the first video it tries out whether the encoder of your browser gets the colours right. If it does not, stops answering, or is not there at all, loopjar uses its own: a little slower, up to 1280 pixels wide.

Files you drop run in a closed box: their scripts reach neither the page nor the network. [A test](tests/page.test.mjs) drops a file that tries everything and counts what gets out. The count must be zero.

## Something else?

- More formats and more knobs, or Lottie: [svg-to-video](https://github.com/GehDoc/svg-to-video).
- Shapes you can still edit in PowerPoint, instead of a video: [svg2ooxml](https://github.com/BramAlkema/svg2ooxml).
- A film for your README in the first place: [followshot](https://github.com/Chenqiaofou/followshot). It made the one above.

<details><summary>For the curious</summary>

Plain JavaScript, no dependencies, no build. The page and the skill share one core, [`skills/loopjar/core`](skills/loopjar/core), with its own writers for MP4, PowerPoint, GIF and ZIP, and a spare H.264 encoder.

```bash
npm test
```

This needs Node 22, Python and Chrome. It holds every picture against what the browser itself shows. An animation comes out wrong? [Send it](https://github.com/Chenqiaofou/loopjar/issues), and it becomes a test.

</details>

[MIT](LICENSE)
