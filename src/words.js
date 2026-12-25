// Everything the page says. One sentence each, and always what to do next.
(function (J) {
  'use strict';
  const ASK = { en: 'Please put everything this animation needs into one single file: write the scripts and styles straight into it, and embed fonts and pictures as data: URLs. It must play without the internet.', zh: '请把这个动画要用到的东西都放进同一个文件：脚本和样式直接写在里面，字体和图片用 data: 地址嵌进去，断网也要能播放。' };
  const START = { en: 'Please make this animation start by itself as soon as the file is opened, without a click, the mouse or scrolling, and let it repeat forever. Keep everything in one single file that plays without the internet.', zh: '请让这个动画一打开就自己开始动，不用点、不用鼠标、不用滚动，并且一直重复。所有东西都放在同一个文件里，断网也要能播放。' };
  const MEND = { en: 'The script of this animation stops with an error as soon as the file is opened, so nothing moves. Please open it in a browser, find the error and mend it. It should start by itself and repeat forever. Keep everything in one single file that plays without the internet.', zh: '这个动画的脚本一打开就报错停下了，所以不会动。请在浏览器里打开它，找到错误并修好。要让它自己开始动，并且一直重复。所有东西都放在同一个文件里，断网也要能播放。' };
  const EN = {
    title: 'Take your animation anywhere', lead: 'Drop an animated SVG or HTML file. Get a PowerPoint slide, a video or a GIF.', leadPhone: 'Turn an animated SVG or HTML file into a slide, a video or a GIF.', pick: 'Choose your animation',
    drop: 'Drop your animation here', dropNow: 'Let go', choose: 'Choose a file', paste: 'Paste code', pasteHint: 'Paste the SVG or HTML code here', open: 'Open', cancel: 'Cancel', try: 'Or try it with this goldfish', name: 'goldfish',
    safe: 'Nothing is uploaded. Your file stays on this computer.', safePhone: 'Nothing is uploaded. Your file stays on this phone.',
    where: 'Where is it going?', whereElse: 'Take it somewhere else too',
    slide: 'PowerPoint', slideSub: 'A slide that plays by itself', tall: 'TikTok, Reels', tallSub: 'Vertical video', post: 'X, LinkedIn', postSub: 'Video', chat: 'A chat', chatSub: 'GIF, small enough to send',
    reading: 'Opening…', watching: 'Working out how long it runs…',
    loops: s => `Repeats every ${s} seconds`, once: s => `Plays once, ${s} seconds`, chosen: s => `${s} seconds`, scrolls: s => `Scrolls down the whole page once, ${s} seconds`, firstOnly: t => 'First screen only' + (t && ' · ' + t),
    part: 'Which part?', top: 'First screen', whole: 'Whole page',
    unsure: 'How long should it be?', seconds: s => `${s} s`,
    look: 'Look', light: 'Light', dark: 'Dark', ground: 'Background', white: 'White', black: 'Dark', own: 'Another colour',
    another: 'Another file',
    making: { slide: 'Making your slide', tall: 'Making your vertical video', post: 'Making your video', chat: 'Making your GIF' }, left: s => s > 90 ? `about ${Math.round(s / 60)} minutes left` : s > 4 ? `about ${s < 20 ? Math.ceil(s) : Math.round(s / 10) * 10} seconds left` : 'almost done', slower: 'This browser has no video encoder, so I am using my own. It takes a little longer.', hold: 'Tidying up…',
    saved: 'Saved to your downloads', ready: 'Ready', again: 'Save again', share: 'Save or send', send: 'Send', keep: 'Save to this phone', openVideo: 'Just the video', videoSaved: 'Video saved',
    next: { slide: 'Start the slide show, and it plays by itself. You have a deck already? Copy this slide into it. Next to your own words? Take just the video: Insert, Video.', slideOnce: 'Start the slide show: it plays by itself and stops on the last picture. You have a deck already? Copy this slide into it. Next to your own words? Take just the video: Insert, Video.', tall: 'Send it to your phone and post it like any video.', post: 'Post it like any video.', chat: 'Drag it into the chat like a picture.' },
    nextPhone: { slide: 'Open it in PowerPoint, Keynote or WPS and start the slide show. You can copy the slide into your own deck.', slideOnce: 'Open it in PowerPoint, Keynote or WPS and start the slide show. You can copy the slide into your own deck.', tall: 'Save it here, then post it like any video.', post: 'Save it here, then post it like any video.', chat: 'Send it like a picture.' },
    ask: 'Copy a request for your AI', asked: 'Copied. Paste it to your AI.', request: ASK.en, requestStart: START.en, requestMend: MEND.en,
    notes: { still: 'Nothing here moves by itself. Does it start with a click, the mouse or scrolling? Copy a request for your AI, then drop the new file here.',
      'still-click': 'It seems to wait for a click, and here nobody clicks. Copy a request for your AI, then drop the new file here.', 'still-mouse': 'It seems to move only under the mouse, and here is no mouse. Copy a request for your AI, then drop the new file here.', 'still-wheel': 'It turns its pages itself, and only for a real wheel or finger. Copy a request for your AI, then drop the new file here.',
      'still-error': 'Its script stops with an error, so nothing moves. Copy a request for your AI, then drop the new file here.', 'still-styles': 'Nothing moves. What makes it move may be a style sheet on the internet, and loopjar never goes online. Copy a request for your AI, then drop the new file here.', 'still-browser': 'It moves when it is scrolled, in a way this browser does not know yet. Open this page in the newest Chrome, Edge or Safari and drop it there.',
      'still-inside': 'What moves in it is a GIF or a video, and those do not come along. PowerPoint takes them as they are: Insert, then Pictures or Video.', 'still-long': 'Nothing in it moves, not even when it is scrolled. The page itself can go by from top to bottom: choose Whole page.', picture: 'Is it meant to be a picture? PowerPoint takes it as it is: Insert, then Pictures.', fonts: 'Its font is on the internet, and loopjar never goes online. The letters may look different.', pictures: 'Some pictures in it are on the internet, and loopjar never goes online. They are missing here.', styles: 'Part of its look is on the internet, and loopjar never goes online.', videos: 'Videos inside an animation do not come along.', frames: 'Pages inside the page do not come along.', script: 'It has a script that was left out. Check that everything moves as it should.' },
    trouble: {
      'no-svg': 'I can open animated SVG and HTML files. This is something else.', broken: 'This file is damaged and cannot be drawn. Save it again where it came from.', empty: 'This file is empty.', blank: 'It opens, but there is nothing to see. It may need something from the internet.',
      library: 'It needs a script from the internet, and loopjar never goes online. Ask your AI to put everything into one file, then drop that here.', stuck: 'It never comes to rest, so I stopped it. Try a simpler version of it.', left: 'This page goes to another address by itself. Drop just the animation, not the whole page.',
      picture: 'This is a picture or video already. In PowerPoint: Insert, then Pictures or Video.', lottie: 'This is a Lottie file. I cannot open those yet. Export it as an animated SVG first.', link: 'That is a link, and loopjar never goes online. Open it, save the animation (right click, Save image as), then drop the saved file.', big: 'This file is larger than 40 MB. That is too much for a browser.', oops: 'That did not work. Try again, or try another browser.', memory: 'Your computer ran out of room for this one. Close some tabs and try again.',
    },
    install: 'Install', installPhone: 'Tap Share, then Add to Home Screen.', installMac: 'In the menu bar: File, then Add to Dock.',
    github: 'loopjar on GitHub', language: '中文',
  };
  const ZH = {
    title: '让动画走出网页', lead: '把会动的 SVG 或 HTML 拖进来，拿走一页 PPT、一段视频或一张动图。', leadPhone: '会动的 SVG 和 HTML，变成 PPT、视频或动图。', pick: '选一个动画',
    drop: '把动画拖到这里', dropNow: '松手就行', choose: '选择文件', paste: '粘贴代码', pasteHint: '把 SVG 或 HTML 代码粘贴到这里', open: '打开', cancel: '取消', try: '或者先拿这条金鱼试试', name: '金鱼',
    safe: '不上传，文件一直在你的电脑里。', safePhone: '不上传，文件一直在你的手机里。',
    where: '要拿去哪里？', whereElse: '还要拿去别的地方吗？',
    slide: '放进 PPT', slideSub: '一页幻灯片，放映时自己播', tall: '发抖音、视频号', tallSub: '竖屏视频', post: '发朋友圈、X', postSub: '普通视频', chat: '发到群里', chatSub: '动图，大小刚好能发',
    reading: '正在打开…', watching: '正在看它有多长…',
    loops: s => `每 ${s} 秒重复一次`, once: s => `播放一遍，${s} 秒`, chosen: s => `${s} 秒`, scrolls: s => `从上到下滚完整个网页，${s} 秒`, firstOnly: t => '只有第一屏' + (t && '，' + t),
    part: '要哪一段？', top: '第一屏', whole: '整个网页',
    unsure: '要多长？', seconds: s => `${s} 秒`,
    look: '样子', light: '浅色', dark: '深色', ground: '背景', white: '白色', black: '深色', own: '别的颜色',
    another: '换一个',
    making: { slide: '正在做幻灯片', tall: '正在做竖屏视频', post: '正在做视频', chat: '正在做动图' }, left: s => s > 90 ? `大约还要 ${Math.round(s / 60)} 分钟` : s > 4 ? `大约还要 ${s < 20 ? Math.ceil(s) : Math.round(s / 10) * 10} 秒` : '马上就好', slower: '这个浏览器不会做视频，换我自己来，会慢一点。', hold: '正在收尾…',
    saved: '已存到「下载」', ready: '做好了', again: '再存一次', share: '保存或发送', send: '发送', keep: '存到手机', openVideo: '只要视频', videoSaved: '视频已保存',
    next: { slide: '一放映就自己播。已经有 PPT 了？把这一页复制进去。想放在文字旁边？拿「只要视频」，在 PPT 里点「插入」再点「视频」。', slideOnce: '一放映就自己播，停在最后一幕。已经有 PPT 了？把这一页复制进去。想放在文字旁边？拿「只要视频」，在 PPT 里点「插入」再点「视频」。', tall: '传到手机，像普通视频一样发。', post: '像普通视频一样发。', chat: '像发图片一样拖进聊天窗口。' },
    nextPhone: { slide: '用 PowerPoint、WPS 或 Keynote 打开，一放映就自己播。也可以把这一页复制进你自己的 PPT。', slideOnce: '用 PowerPoint、WPS 或 Keynote 打开，一放映就自己播。也可以把这一页复制进你自己的 PPT。', tall: '点下面存好，再像普通视频一样发。', post: '点下面存好，再像普通视频一样发。', chat: '点下面，像发图片一样发。' },
    ask: '复制一句话给你的 AI', asked: '已复制，粘贴给你的 AI', request: ASK.zh, requestStart: START.zh, requestMend: MEND.zh,
    notes: { still: '它自己不会动。是要点一下、放上鼠标或者滚动才动吗？复制一句话给你的 AI，改好了再拖进来。',
      'still-click': '它好像要点一下才动，而这里没有人点。复制一句话给你的 AI，改好了再拖进来。', 'still-mouse': '它好像要放上鼠标才动，而这里没有鼠标。复制一句话给你的 AI，改好了再拖进来。', 'still-wheel': '它自己管翻页，要真的用滚轮或手指划才动。复制一句话给你的 AI，改好了再拖进来。',
      'still-error': '它的脚本出错停下了，所以不会动。复制一句话给你的 AI，改好了再拖进来。', 'still-styles': '它没有动。让它动的样式可能在网上，而这里从不联网。复制一句话给你的 AI，改好了再拖进来。', 'still-browser': '它要滚动才动，但用的写法这个浏览器还不认识。换最新的 Chrome、Edge 或 Safari 打开这里，再拖进来。',
      'still-inside': '会动的是它里面的 GIF 或视频，那些带不走。它们可以直接放进 PPT：点「插入」，再选图片或视频。', 'still-long': '它里面没有会动的东西，滚动时也没有变化。想让整个网页从上到下滚一遍，就选「整个网页」。', picture: '它本来就是一张图？在 PPT 里点「插入」，再选「图片」就行。', fonts: '它的字体在网上，而这里从不联网，字可能和原来不一样。', pictures: '它有些图片在网上，而这里从不联网，所以没有显示。', styles: '它有一部分样式在网上，而这里从不联网。', videos: '动画里的视频带不走。', frames: '网页里套的网页带不走。', script: '它带的脚本没有运行，看看动得对不对。' },
    trouble: {
      'no-svg': '这里能打开会动的 SVG 和 HTML，这个不是。', broken: '这个文件坏了，画不出来。回到原来的地方重新存一份试试。', empty: '这个文件是空的。', blank: '能打开，但什么也看不到，可能缺了网上的东西。',
      library: '它要用网上的脚本，而这里从不联网。让你的 AI 把东西都放进一个文件，再拖进来。', stuck: '它一直停不下来，我先把它关了。换个简单一点的版本试试。', left: '这个网页会自己跳到别的地址。只拖动画本身，不要拖整个网页。',
      picture: '这已经是图片或视频了。在 PPT 里点「插入」，再选图片或视频就行。', lottie: '这是 Lottie 文件，现在还打不开。先把它导出成会动的 SVG。', link: '这是一个链接，而这里从不联网。先打开它，右键「图片另存为」，再把存下来的文件拖进来。', big: '这个文件超过 40 MB，浏览器吃不消。', oops: '没做成。再试一次，或者换个浏览器。', memory: '电脑内存不够了。关掉几个标签页再试。',
    },
    install: '安装', installPhone: '点「分享」，再点「添加到主屏幕」。', installMac: '在菜单栏点「文件」，再点「添加到程序坞」。',
    github: '在 GitHub 上看 loopjar', language: 'English',
  };
  J.words = { en: EN, zh: ZH };
})(globalThis.Loopjar ||= {});
