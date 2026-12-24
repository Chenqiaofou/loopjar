// One PowerPoint slide whose animation starts by itself and goes round and round.
(function (J) {
  'use strict';
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', PACK = 'http://schemas.openxmlformats.org/package/2006/';
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const rels = list => HEAD + `<Relationships xmlns="${PACK}relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type.includes(':') ? type : OFFICE + type}" Target="${target}"/>`).join('')}</Relationships>`;
  const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const W = 12192000, H = 6858000;

  const fill = c => `<a:solidFill><a:schemeClr val="${c}"/></a:solidFill>`;
  const line = w => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${fill('phClr')}<a:prstDash val="solid"/></a:ln>`;
  const THEME = HEAD + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="loopjar"><a:themeElements><a:clrScheme name="loopjar"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>'
    + Object.entries({ dk2: '1D1D1F', lt2: 'F5F5F7', accent1: '007AFF', accent2: 'FF9500', accent3: '34C759', accent4: 'AF52DE', accent5: 'FF3B30', accent6: '5AC8FA', hlink: '007AFF', folHlink: 'AF52DE' }).map(([n, c]) => `<a:${n}><a:srgbClr val="${c}"/></a:${n}>`).join('')
    + '</a:clrScheme><a:fontScheme name="loopjar"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="loopjar">'
    + `<a:fillStyleLst>${fill('phClr').repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line(6350)}${line(12700)}${line(19050)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill('phClr').repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const level = (n, size) => `<a:lvl${n}pPr algn="l"><a:defRPr sz="${size}">${fill('tx1')}<a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${n}pPr>`;
  const levels = size => Array.from({ length: 9 }, (_, i) => level(i + 1, size)).join('');
  const MASTER = HEAD + `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr>${fill('bg1')}<a:effectLst/></p:bgPr></p:bg><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${level(1, 4400)}</p:titleStyle><p:bodyStyle>${levels(1800)}</p:bodyStyle><p:otherStyle>${levels(1800)}</p:otherStyle></p:txStyles></p:sldMaster>`;
  const LAYOUT = HEAD + `<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

  // The sky above the animation and the floor below it: the background, and one plain block on the layout, where nobody grabs it by accident.
  const rgb = c => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
  const layout = g => LAYOUT.replace('</p:spTree>', g.from === g.to ? '</p:spTree>' : `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Ground"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${g.across ? W / 2 : 0}" y="${g.across ? 0 : H / 2}"/><a:ext cx="${g.across ? W / 2 : W}" cy="${g.across ? H : H / 2}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${rgb(g.to)}<a:ln><a:noFill/></a:ln></p:spPr></p:sp></p:spTree>`);

  // starts with the slide, no click; the same nodes PowerPoint writes for "Start: Automatically" and "Loop until Stopped"
  const cond = (delay, more = '') => `<p:stCondLst><p:cond delay="${delay}"/>${more}</p:stCondLst>`;
  const timing = (id, ms, loops) => `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst><p:par><p:cTn id="3" fill="hold">${cond('indefinite', '<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>')}<p:childTnLst><p:par><p:cTn id="4" fill="hold">${cond(0)}<p:childTnLst><p:par><p:cTn id="5" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="afterEffect">${cond(0)}<p:childTnLst><p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="6" dur="${ms}" fill="hold"/><p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl></p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq><p:video><p:cMediaNode vol="80000"><p:cTn id="7" ${loops ? 'repeatCount="indefinite" ' : ''}fill="hold" display="0">${cond('indefinite')}</p:cTn><p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl></p:cMediaNode></p:video></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;

  // title: what people hear who cannot see it. video: mp4 bytes; cover: png bytes of the first picture; width, height: its shape; share: how much of the slide it may fill; ground: the colours next to the animation
  J.pptx = function ({ video, cover, width, height, seconds, loops = true, share = 1, ground = { from: 'FFFFFF', to: 'FFFFFF' }, name = 'Animation', title }) {
    const k = Math.min(W / width, H / height) * share, cx = Math.round(width * k), cy = Math.round(height * k), x = Math.round((W - cx) / 2), y = Math.round((H - cy) / 2), id = 4;
    const slide = HEAD + `<p:sld ${NS}><p:cSld><p:bg><p:bgPr>${rgb(ground.from)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${TREE}<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${esc(name)}" descr="${esc(title || name)}"><a:hlinkClick r:id="" action="ppaction://media"/></p:cNvPr><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr><a:videoFile r:link="rId2"/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="rId1"/></p:ext></p:extLst></p:nvPr></p:nvPicPr><p:blipFill><a:blip r:embed="rId4"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${timing(id, Math.round(seconds * 1000), loops)}</p:sld>`;
    const part = (path, type) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`;
    const now = new Date().toISOString().replace(/\.\d+Z/, 'Z');
    return J.zip([
      ['[Content_Types].xml', HEAD + `<Types xmlns="${PACK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="mp4" ContentType="video/mp4"/>${part('ppt/presentation.xml', 'presentationml.presentation.main')}${part('ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster')}${part('ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout')}${part('ppt/slides/slide1.xml', 'presentationml.slide')}${part('ppt/theme/theme1.xml', 'theme')}${part('ppt/presProps.xml', 'presentationml.presProps')}${part('ppt/viewProps.xml', 'presentationml.viewProps')}${part('ppt/tableStyles.xml', 'presentationml.tableStyles')}${part('docProps/app.xml', 'extended-properties')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
      ['_rels/.rels', rels([['officeDocument', 'ppt/presentation.xml'], [PACK + 'relationships/metadata/core-properties', 'docProps/core.xml'], ['extended-properties', 'docProps/app.xml']])],
      ['docProps/app.xml', HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>loopjar</Application><Slides>1</Slides></Properties>'],
      ['docProps/core.xml', HEAD + `<cp:coreProperties xmlns:cp="${PACK}metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(name)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`],
      ['ppt/presentation.xml', HEAD + `<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="${H}" cy="9144000"/><p:defaultTextStyle>${levels(1800)}</p:defaultTextStyle></p:presentation>`],
      ['ppt/_rels/presentation.xml.rels', rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ['slide', 'slides/slide1.xml'], ['presProps', 'presProps.xml'], ['viewProps', 'viewProps.xml'], ['theme', 'theme/theme1.xml'], ['tableStyles', 'tableStyles.xml']])],
      ['ppt/presProps.xml', HEAD + `<p:presentationPr ${NS}/>`],
      ['ppt/viewProps.xml', HEAD + `<p:viewPr ${NS}/>`],
      ['ppt/tableStyles.xml', HEAD + '<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>'],
      ['ppt/theme/theme1.xml', THEME],
      ['ppt/slideMasters/slideMaster1.xml', MASTER],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', layout(ground)],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['slideMaster', '../slideMasters/slideMaster1.xml']])],
      ['ppt/slides/slide1.xml', slide],
      ['ppt/slides/_rels/slide1.xml.rels', rels([['http://schemas.microsoft.com/office/2007/relationships/media', '../media/media1.mp4'], ['video', '../media/media1.mp4'], ['slideLayout', '../slideLayouts/slideLayout1.xml'], ['image', '../media/image1.png']])],
      ['ppt/media/image1.png', cover],
      ['ppt/media/media1.mp4', video],
    ]);
  };
})(globalThis.Loopjar ||= {});
