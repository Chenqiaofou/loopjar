<h1 align="center">loopjar</h1>

<p align="center"><b>我解决了动画一放进 PPT 就不会动的问题。</b><br>把会动的 SVG 或 HTML 拖进来，拿走一页放映时自己播的幻灯片。</p>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/film-zh-dark.svg"><img src="docs/film-zh-light.svg" width="880" alt="把金鱼动画拖进罐子，PPT 里那一页就动了起来。接着：在网页上点「放进 PPT」，幻灯片存好；同一条金鱼变成手机上的竖屏视频、群里的动图；最后跟 AI 说一句：把 goldfish.svg 放进我的 PPT"></picture></p>

<p align="center"><a href="https://chenqiaofou.github.io/loopjar/"><img src="docs/open-zh.svg" height="56" alt="打开 loopjar"></a><br>免费，不用注册，不上传，不用安装。</p>

也可以交给你的 AI 编程工具。先运行一次下面这行，以后说一句 **「把这个动画放进我的 PPT」** 就行：

```bash
npx skills add Chenqiaofou/loopjar
```

<p align="center"><a href="README.md">English</a> · 中文</p>

## 你能拿到什么

<table>
<tr>
<td width="50%" align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/slide-dark.svg"><img src="docs/slide-light.svg" width="400" alt="翻到下一页，页面上的金鱼在游"></picture><br><b>一页会动的 PPT</b><br>给你一个 <code>.pptx</code>，放映时自己播、一直循环。复制进你的 PPT，或者让 AI 直接放好。</td>
<td width="50%" align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/tall-dark.svg"><img src="docs/tall-light.svg" width="400" alt="金鱼变成手机上的竖屏视频，有人点赞"></picture><br><b>发抖音、视频号的竖屏视频</b><br>背景自动铺满整个屏幕，没有黑边。两边空的地方会裁掉，画面不会小小一条。</td>
</tr>
<tr>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/safe-dark.svg"><img src="docs/safe-light.svg" width="400" alt="电脑断网了，金鱼照样在游"></picture><br><b>文件不离开你的电脑</b><br>没有服务器，断网也能用。</td>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ai-dark.svg"><img src="docs/ai-light.svg" width="400" alt="给 AI 发一句话，收到一页带金鱼的 PPT"></picture><br><b>跟 AI 说一句就行</b><br>它会把新的一页放进你 PPT 的副本里，原来的文件不动。</td>
</tr>
<tr>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/chat-dark.svg"><img src="docs/chat-light.svg" width="400" alt="金鱼动图发到群里，收到一颗爱心"></picture><br><b>发到群里的动图</b><br>不会超过 5 MB。</td>
<td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/post-dark.svg"><img src="docs/post-light.svg" width="400" alt="一条带金鱼视频的动态"></picture><br><b>发朋友圈、X 的视频</b><br>和原来形状一样，最大 1920 × 1080。</td>
</tr>
</table>

## 三种用法

- **打开[网页](https://chenqiaofou.github.io/loopjar/)。** 把文件拖进去，或者粘贴 AI 刚写的代码，再点一下要去的地方。手边没有文件？页面上有条金鱼可以先试。
- **跟 AI 说。** 「把这个动画放进我的 PPT，第 3 页后面，再来一个发抖音的。」剩下的它自己会弄。
- **装成软件。** 在网页上点「安装」（Chrome、Edge），或者添加到程序坞、主屏幕（Safari）。以后像普通软件一样打开，断网也能用。有新版会自己换上。

没有要设置的东西。它会自己看出动画多久重复一次，刚好剪在那里，首尾接得上。每一帧都是算出来的，不是录屏，电脑慢也不会掉帧。透明的动画会自动垫一个看得清的背景。

<details><summary>交给 AI 的其他办法</summary>

**Claude Code 插件**

```
/plugin marketplace add Chenqiaofou/loopjar
/plugin install loopjar@loopjar
```

**没有 Node，或者你的 AI 不支持技能？** 把这句话发给它：

> 下载 https://github.com/Chenqiaofou/loopjar ，把里面的 `skills/loopjar` 文件夹复制到这里的 `.agents/skills/loopjar`，然后照着里面的 `SKILL.md`，把我的动画做成一页幻灯片。

技能需要 Python 3.9 以上，还有 Chrome、Chromium 或 Edge，不会再装别的。

**断网用网页**：[下载](https://github.com/Chenqiaofou/loopjar/archive/refs/heads/main.zip)，解压，双击 `index.html`。

</details>

## 能打开什么

| | |
|---|---|
| **SVG** | CSS 动画、SMIL（`<animate>` 那一类）、渐变、滤镜、遮罩、内嵌的字体和图片 |
| **用 CSS 动的 HTML** | 可以 |
| **用脚本动的 HTML** | 大多可以：canvas 2D、定时器、`requestAnimationFrame`、Web Animations |
| **往下滚才动的网页** | 可以：整个网页从上到下滚一遍，停在最后。也可以点一下，只要第一屏 |
| **要点一下、放上鼠标才动的网页** | 不行，这里没有人点。网页会告诉你，并给你一句话去问 AI |
| **要用网上的脚本或字体** | 不行，这里从不联网。网页会告诉你，并给你一句话去问 AI：「把东西都放进一个文件」 |
| **WebGL、Lottie、网页里的视频** | 还不行 |

## 在哪里试过

| 打开检查过 | 自动测试检查过 | 还没试过 |
|---|---|---|
| Mac 上的 Keynote：认得这段视频，它的设置里显示「自动播放」和「循环」 | 视频和动图，在 Chrome 和 Safari 的内核里逐帧比过 | Windows 和 Mac 的 PowerPoint、WPS、谷歌幻灯片 |

这一页是按 PowerPoint 自己的做法写的：普通的 H.264 视频，封面是第一帧，「自动播放」「循环播放，直到停止」。如果在你那里不播，[告诉我](https://github.com/Chenqiaofou/loopjar/issues)是哪个版本。点**只要视频**可以单独拿 MP4，在 PPT 里点「插入」「视频」「此设备」。

网页在 Chrome、Firefox 里测过，也在一台真 Mac 上用 Safari 的内核测过；Edge 和 Chrome 是同一个内核。第一次做视频前，它会先试一下浏览器做出来的颜色对不对；颜色不对、做着做着没动静，或者浏览器根本不会做视频，就换成 loopjar 自带的编码器，慢一点，最宽 1280。

拖进来的文件关在一个盒子里运行，它的脚本碰不到页面，也连不上网。[有个测试](tests/page.test.mjs)会拖进一个什么都想偷的文件，数它发出去多少请求，必须是 0。

## 想要别的？

- 更多格式、更多设置，或者 Lottie：[svg-to-video](https://github.com/GehDoc/svg-to-video)。
- 想在 PowerPoint 里继续改形状，而不是一段视频：[svg2ooxml](https://github.com/BramAlkema/svg2ooxml)。
- 想先给 README 做一段短片：[followshot](https://github.com/Chenqiaofou/followshot)，最上面那段就是它做的。

<details><summary>给好奇的人</summary>

普通的 JavaScript，不依赖任何库，不用编译。网页和技能共用一份核心代码 [`skills/loopjar/core`](skills/loopjar/core)，写 MP4、PPT、GIF、ZIP 的代码和备用的 H.264 编码器都是自己写的。

```bash
npm test
```

需要 Node 22、Python 和 Chrome，会拿每一帧和浏览器自己显示的画面比。有动画做出来不对？[发给我](https://github.com/Chenqiaofou/loopjar/issues)，它会变成一个测试。

</details>

[MIT](LICENSE)
