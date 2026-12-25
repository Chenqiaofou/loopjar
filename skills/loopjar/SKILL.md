---
name: loopjar
description: Turn an animation (an animated SVG, or an HTML page with CSS, canvas or script animation) into a PowerPoint slide that plays by itself, a vertical video for TikTok or Reels, a normal video, or a GIF. It can put the slide straight into a deck the user already has. Use when someone says "put this animation into my PowerPoint / slides / deck", "make this SVG a video", "export this animation as MP4 or GIF", or wants to post or send an animation, also one you have just made for them.
license: MIT
compatibility: Python 3.9 or newer, standard library only. Chrome, Chromium or Edge to draw the pictures.
metadata:
  version: "0.1.6"
---

# loopjar

A script draws every picture of the animation in a browser that nobody sees, makes the file, plays it, and compares it with the animation. **Do not record the screen, and do not build the .pptx by hand.**

`SKILL` below means the folder this file is in. Write its full path instead. **On Windows write `python` instead of `python3`** (or `py -3`). Nothing needs to be installed. If there is no Python 3.9 or newer, tell the user and stop: do not install it without asking.

**Every run ends with a suggested next step.** Follow it. What the user says comes first. No questions are needed: decide, do it, and say what you did.

## 1. Make it

```bash
# a slide: rocket.pptx
python3 "SKILL/scripts/loopjar.py" rocket.svg
# into a copy of their deck: after slide 3. Without --after: at the end
python3 "SKILL/scripts/loopjar.py" rocket.svg --into talk.pptx --after 3
# exactly what is named, from: slide, tiktok, post, chat
python3 "SKILL/scripts/loopjar.py" rocket.svg --into talk.pptx --for slide,tiktok,chat
```

- `slide` is a `.pptx`, `tiktok` a vertical MP4, `post` an MP4 in the shape of the animation, `chat` a GIF under 5 MB. They repeat, and they have no sound.
- The files land next to the animation. `--out FOLDER` puts them elsewhere. The user's files are never overwritten, and their deck is never changed: they get a copy. Always start from their original deck, not from the copy. Drafts of an earlier run are replaced.
- How long, how large and which background is worked out by itself. Only if the user wants something else: `--seconds 20`, `--dark`, `--background 1A2B3C`.
- A web page that moves when it is scrolled goes by once, from top to bottom. A longer page that does not: its first screen. The first line says which it was. The other way: `--top`, `--whole`.
- It takes a few seconds to a minute. Exit code 0: made. 1: something could not be opened, and it says what to mend. 3: there is no browser, or a sandbox stops it. Then try once more outside the sandbox.

**You make the animation yourself?** One `.svg` or `.html` file, 1920x1080 for a slide (if the deck has another shape, the script says so). For TikTok a second one of 1080x1920 fills the whole screen; from a wide one it extends the background above and below. Let the end meet the beginning, and let it move by itself, without a click. Give it a `<title>`: it is read out to people who cannot see the slide.

**It is only in the chat, or in a React or Vue component?** Write it to one file first. Scripts, styles, fonts and pictures may lie next to it. loopjar never goes online, so a library such as GSAP has to be a file next to it as well.

**It should stand next to words on a slide that exists?** Use `--for post` and tell the user: Insert, Video, This device. If python-pptx is there already, `slide.shapes.add_movie` does the same.

## 2. Look

Open the picture named under each file. It shows six moments **of the finished file**, not of the source. Nothing missing, no wrong letters, nothing cut off? If something is wrong, mend the animation, not the video, and run the command again. Never say you looked when you did not.

## 3. Tell the user

Short: which file, where it is, and that it plays by itself once the slide show runs. Nobody here has seen it in PowerPoint, so ask them to run that slide once. If it was cut because it never repeats, say how long it is.
