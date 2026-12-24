/**
 * 在浏览器页面内执行：把当前界面拆成「标题栏 / 滚动内容 / 底部固定区 / 浮层」四个区域，
 * 逐节点输出坐标、样式、文字与 data-rp-* 业务标记。
 */
export const FRAME_CSS = `
  *,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}
  [popover].xj-toast,[data-rp-note]{display:none!important}
  dialog::backdrop,[popover]::backdrop{background:transparent!important}
`;

// 固定手机画框：主行动栏贴住屏幕底边并取代标签栏，内容区不再为它预留空白。
export const MOBILE_FRAME_CSS = `
  .xj-front-main{padding-block:16px!important}
  .xj-detail-sticky-bar{position:fixed!important;inset:auto 0 0 0!important;border-radius:0!important;
    border-width:1px 0 0!important;padding:10px 16px!important;flex-wrap:nowrap!important;box-shadow:none!important;background:#fff!important}
  .xj-front-shell:has(.xj-detail-sticky-bar) .xj-front-bottom-nav{display:none!important}
  .xj-chat-messages{block-size:366px!important;max-block-size:none!important}
  .xj-pill-row:has([data-interaction-id="m-home-category"]){gap:2px!important}
  [data-interaction-id="m-home-category"]{flex:1 1 0!important;min-width:0!important;padding-inline:2px!important}
`;

export async function captureRegions({ mobile, seenRasters }) {
  const seen = new Set(seenRasters);
  const root = document.querySelector('[data-capture-root]');
  if (!root) return { missingRoot: true };
  const demoShellCount = document.querySelectorAll('[data-demo-harness]').length;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  window.scrollTo(0, 0);

  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'TITLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'SOURCE', 'TRACK']);
  const INLINE = new Set(['SPAN', 'STRONG', 'EM', 'B', 'I', 'U', 'SMALL', 'CODE', 'MARK', 'ABBR', 'TIME', 'SUP', 'SUB']);
  const TAB_ATTRS = ['data-ticket-tab', 'data-audit-tab', 'data-points-tab', 'data-profile-tab', 'data-orders-tab',
    'data-points-admin-tab', 'data-msg-tab', 'data-review-tab', 'data-checkin-tab', 'data-spec-tab'];
  const rasters = {};

  const toHex = (c) => {
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i.exec(c || '');
    if (!m) return /^#[0-9a-f]{6}/i.test(c || '') ? c.slice(0, 7).toUpperCase() : null;
    const a = m[4] === undefined ? 1 : Number(m[4]);
    if (a < 0.04) return null;
    const hex = (n) => Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, '0').toUpperCase();
    return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}${a < 0.98 ? hex(a * 255) : ''}`;
  };
  const gradientColor = (bg) => bg?.includes('gradient') ? toHex(bg.match(/rgba?\([^)]+\)/)?.[0]) : null;

  const digest = (s) => {
    let a = 5381; let b = 52711;
    for (let i = 0; i < s.length; i++) { a = (a * 33) ^ s.charCodeAt(i); b = (b * 33) ^ s.charCodeAt(i); }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36);
  };

  const roundClip = (ctx, r) => {
    if (!r) return;
    ctx.beginPath(); ctx.roundRect(0, 0, ctx.canvas.width, ctx.canvas.height, r); ctx.clip();
  };
  const toPng = (el, sw, sh, crop, corner) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.min(1600, Math.round(sw)));
    canvas.height = Math.max(2, Math.min(1600, Math.round(sh)));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    roundClip(ctx, corner);
    if (crop) ctx.drawImage(el, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
    else ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  };

  // object-fit: cover → 按原图比例居中裁切，避免拉伸变形；圆角直接裁进图片，不依赖 Axure 的图片圆角。
  const imgRaster = async (el, w, h, corner = 0) => {
    if (!el.complete || !el.naturalWidth) await el.decode();
    const nw = el.naturalWidth || w; const nh = el.naturalHeight || h;
    const vector = /\.svg(\?|$)/i.test(el.currentSrc || el.src);
    const cover = !vector && getComputedStyle(el).objectFit === 'cover';
    const scale = cover ? Math.max(w / nw, h / nh) : 1;
    const crop = cover ? { w: w / scale, h: h / scale } : { w: nw, h: nh };
    crop.x = (nw - crop.w) / 2; crop.y = (nh - crop.h) / 2;
    const key = `img-${digest(`${el.currentSrc || el.src}|${w}x${h}|${cover}|${corner}`)}`;
    const scale2 = w <= 32 ? 4 : 2;
    // 矢量图没有固有像素尺寸，按源区域裁切会缩到角落里，直接铺满。
    if (!seen.has(key)) { seen.add(key); rasters[key] = toPng(el, w * scale2, h * scale2, vector ? null : crop, corner * scale2); }
    return key;
  };

  // 原生形状只能填纯色：渐变底出一张同尺寸底图，文字和按钮仍是独立元件。
  const gradientRaster = (css, w, h, corner) => {
    const m = /^linear-gradient\((?:([\d.]+)deg,\s*)?(.+)\)$/.exec(css);
    if (!m) return null;
    const stops = [...m[2].matchAll(/(rgba?\([^)]+\))(?:\s+([\d.]+)%)?/g)].map((s) => [s[1], s[2] === undefined ? null : Number(s[2]) / 100]);
    if (stops.length < 2) return null;
    const key = `grad-${digest(`${css}|${w}x${h}|${corner}`)}`;
    if (seen.has(key)) return key;
    const canvas = document.createElement('canvas');
    canvas.width = w * 2; canvas.height = h * 2;
    const ctx = canvas.getContext('2d');
    roundClip(ctx, corner * 2);
    const a = ((m[1] === undefined ? 180 : Number(m[1])) * Math.PI) / 180;
    const [cx, cy] = [w, h]; const half = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
    const g = ctx.createLinearGradient(cx - Math.sin(a) * half, cy + Math.cos(a) * half, cx + Math.sin(a) * half, cy - Math.cos(a) * half);
    stops.forEach(([c, at], i) => g.addColorStop(at ?? i / (stops.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
    seen.add(key); rasters[key] = canvas.toDataURL('image/png');
    return key;
  };

  /** 元素是否贴着一行的右端摆放：字体变宽时应当往左长，不能顶出卡片。 */
  const anchoredRight = (el) => {
    for (let n = el, hops = 0; hops < 4 && n.parentElement; hops += 1) {
      const p = n.parentElement; const ps = getComputedStyle(p);
      const kids = [...p.children].filter(visible);
      const n2 = getComputedStyle(n);
      if (kids.at(-1) !== n || Math.abs(p.getBoundingClientRect().right - parseFloat(ps.paddingRight) - (parseFloat(ps.borderRightWidth) || 0) - n.getBoundingClientRect().right) > 1.5) return false;
      if (n2.textAlign === 'right' || n2.textAlign === 'end') return true;
      if (/flex/.test(ps.display) && ps.flexDirection.startsWith('row') && (/space-between|end/.test(ps.justifyContent) && kids.length > 1 || /end/.test(ps.justifyContent))) return true;
      if (!/flex|inline|grid/.test(ps.display)) return false;
      n = p;
    }
    return false;
  };
  // 封面常由外层 overflow:hidden 的圆角容器裁切，图片自身没有圆角。
  const frameRadius = (el, w, h) => {
    const p = el.parentElement; const ps = getComputedStyle(p); const r = p.getBoundingClientRect(); const own = el.getBoundingClientRect();
    if (!/hidden|clip/.test(ps.overflowX) || Math.abs(r.width - own.width) > 3 || Math.abs(r.height - own.height) > 3) return 0;
    return radiusOf(ps, w, h) || 0;
  };
  const backdropOf = (el) => {
    for (let n = el; n; n = n.parentElement) { const c = toHex(getComputedStyle(n).backgroundColor); if (c) return c; }
    return '#FFFFFF';
  };

  // 小图标用 4 倍采样，并把继承来的颜色显式写进描边，脱离页面后不会变成黑色。
  const svgRaster = async (el, w, h) => {
    const clone = el.cloneNode(true);
    const color = getComputedStyle(el).color;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const scale = w <= 32 ? 4 : 2;
    clone.setAttribute('width', String(w * scale));
    clone.setAttribute('height', String(h * scale));
    clone.style.color = color;
    const css = getComputedStyle(el);
    if (el.getAttribute('stroke') === 'currentColor') clone.setAttribute('stroke', color);
    else if (css.stroke && css.stroke !== 'none') clone.setAttribute('stroke', css.stroke);
    clone.setAttribute('fill', css.fill === 'none' ? 'none' : css.fill);
    const xml = new XMLSerializer().serializeToString(clone);
    const key = `svg-${digest(xml)}`;
    if (!seen.has(key)) {
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      await img.decode();
      seen.add(key);
      rasters[key] = toPng(img, w * scale, h * scale);
    }
    return key;
  };

  const borders = (cs) => {
    const sides = ['Top', 'Right', 'Bottom', 'Left']
      .map((s) => [s.toLowerCase(), parseFloat(cs[`border${s}Width`]) || 0, toHex(cs[`border${s}Color`]), cs[`border${s}Style`]])
      .filter(([, w, c, st]) => w > 0 && c && st !== 'none');
    if (!sides.length) return {};
    const out = { stroke: sides[0][2], strokeWidth: Math.max(1, Math.round(sides[0][1])) };
    const even = sides.length === 4 && sides.every((s) => Math.abs(s[1] - sides[0][1]) < 0.6 && s[2] === sides[0][2]);
    return even ? out : { ...out, borderSides: sides.map((s) => s[0]) };
  };
  const radiusOf = (cs, w, h) => {
    const r = Math.max(...['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((k) => parseFloat(cs[`border${k}Radius`]) || 0));
    return r > 0 ? Math.min(Math.round(r), Math.floor(Math.min(w, h) / 2)) : undefined;
  };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) !== 0 && !el.classList.contains('sr-only');
  };
  const squash = (s) => s.replace(/\s+/g, ' ');

  const metaOf = (el) => {
    const meta = {};
    const put = (k, v) => { if (v !== null && v !== undefined && v !== '' && v !== false) meta[k] = v; };
    put('interactionId', el.getAttribute('data-interaction-id'));
    if (el.tagName === 'A') put('href', el.getAttribute('href'));
    put('action', el.getAttribute('data-rp-action'));
    put('arg', el.getAttribute('data-rp-arg'));
    put('disabled', el.disabled === true);
    put('confirmPay', el.getAttribute('data-checkout-confirm-pay') === 'true');
    put('closeButton', /^关闭/.test(el.getAttribute('aria-label') || '') && el.tagName === 'BUTTON');
    put('popoverHide', el.getAttribute('popovertargetaction') === 'hide');
    put('demo', el.getAttribute('data-spec-demo'));
    put('entry', el.getAttribute('data-profile-entry'));
    put('field', el.getAttribute('data-ann-input') || el.getAttribute('data-rule-input'));
    if (el.dataset.pagerAction) meta.pager = { id: el.closest('[data-pager]').dataset.pager, page: el.dataset.pagerAction };
    for (const attr of TAB_ATTRS) if (el.hasAttribute(attr)) { meta.tabAttr = attr; meta.tabValue = el.getAttribute(attr); break; }
    return meta;
  };
  const rpOf = (el) => {
    const d = el.dataset; const rp = {};
    if (d.rpBind) rp.bind = { variable: d.rpBind, value: d.rpValue };
    if (d.rpState) rp.state = { variable: d.rpState, value: d.rpValue };
    if (d.rpToggle) rp.toggle = d.rpToggle;
    if (d.rpSwitch) rp.switch = { column: d.rpSwitch, value: d.rpValue };
    if (d.rpOption) { const i = d.rpOption.indexOf(':'); rp.option = { variable: d.rpOption.slice(0, i), value: d.rpOption.slice(i + 1), on: el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true' }; }
    if (d.rpSlot) rp.slot = d.rpSlot;
    if (d.rpList) rp.list = d.rpList;
    if (d.rpListItem) rp.listItem = d.rpListItem;
    if (d.rpEmpty) rp.empty = d.rpEmpty;
    if (d.rpRepeater) rp.repeater = d.rpRepeater;
    if (d.rpRepeaterItem) rp.item = { key: d.rpRepeaterItem, row: JSON.parse(d.rpRow || '{}') };
    if (d.rpCol) rp.col = d.rpCol;
    return rp;
  };

  const plain = (cs) => !toHex(cs.backgroundColor) && !cs.backgroundImage.includes('gradient')
    && !['Top', 'Right', 'Bottom', 'Left'].some((s) => parseFloat(cs[`border${s}Width`]) > 0 && toHex(cs[`border${s}Color`]))
    && !(parseFloat(cs.borderTopLeftRadius) > 0);

  /**
   * 只有纯行内文字才能并成一段。子元素带底色/边框/圆角/图标，或字号字重彼此不同
   * （KPI 大数字 + 小标题、彩色胶囊等）时必须拆开，否则会丢样式。
   * 例外：自动换行的正文里夹着加粗词，拆开会打乱换行，保持整段。
   */
  const mergesAsText = (el, cs) => {
    if (!el.children.length) return true;
    const kids = [...el.children].filter(visible);
    if (/flex|grid/.test(cs.display) && kids.length > 1) {
      if (!kids.every((k) => k.dataset.rpBind && !k.children.length)) return false;
    }
    if (kids.some((k) => !INLINE.has(k.tagName) || k.dataset.rpState || k.dataset.rpSwitch || k.dataset.rpCol || !plain(getComputedStyle(k)))) return false;
    if (!kids.every((k) => mergesAsText(k, getComputedStyle(k)))) return false;
    const style = (n) => { const s = getComputedStyle(n); return `${s.fontSize}|${s.fontWeight}|${s.display === 'block'}`; };
    if (kids.some((k) => getComputedStyle(k).fontSize !== cs.fontSize || getComputedStyle(k).display === 'block')) return false;
    const hasOwnText = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    const wraps = el.getBoundingClientRect().height > (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5) * 1.6;
    if (hasOwnText && wraps) return true;
    if (new Set(kids.map(style)).size > 1) return false;
    if (hasOwnText && kids.some((k) => getComputedStyle(k).fontWeight !== cs.fontWeight)) return false;
    return true;
  };

  const segmentsOf = (el, inherited) => {
    const bind = el.dataset?.rpBind ? { variable: el.dataset.rpBind, value: el.dataset.rpValue } : inherited;
    const out = [];
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { if (n.data) out.push({ t: squash(n.data), ...(bind ? { bind } : {}) }); }
      else if (n.nodeType === 1 && visible(n)) out.push(...segmentsOf(n, bind));
    }
    return out;
  };
  const joinSegments = (list) => {
    const merged = [];
    for (const seg of list) {
      const last = merged.at(-1);
      if (last && last.bind === seg.bind) last.t = squash(last.t + seg.t);
      else merged.push({ ...seg });
    }
    for (let i = 1; i < merged.length; i++) if (merged[i - 1].t.endsWith(' ')) merged[i].t = merged[i].t.replace(/^ /, '');
    if (merged.length) { merged[0].t = merged[0].t.trimStart(); merged.at(-1).t = merged.at(-1).t.trimEnd(); }
    return merged.filter((s) => s.t);
  };

  const measure = document.createElement('canvas').getContext('2d');
  const clipText = (text, cs, w) => {
    if (cs.textOverflow !== 'ellipsis') return text;
    measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if (measure.measureText(text).width <= w + 1) return text;
    let s = text;
    while (s.length > 1 && measure.measureText(`${s}…`).width > w) s = s.slice(0, -1);
    return `${s}…`;
  };

  const textStyle = (cs) => {
    const lh = parseFloat(cs.lineHeight);
    return {
      color: toHex(cs.color) || '#0F172A',
      fontSize: Math.max(10, Math.min(48, Math.round(parseFloat(cs.fontSize) || 14))),
      fontWeight: parseInt(cs.fontWeight, 10) || 400,
      ...(Number.isFinite(lh) && lh > 0 ? { lineHeight: Math.round(lh) } : {}),
      ...(['center', 'right'].includes(cs.textAlign) ? { align: cs.textAlign } : {}),
    };
  };

  const captureTree = async (start, origin, exclude = []) => {
    const isOverlayEl = (el) => el.tagName === 'DIALOG' || el.hasAttribute('popover');

    const walk = async (el, clip) => {
      if (SKIP.has(el.tagName.toUpperCase()) || (el !== start && (isOverlayEl(el) || exclude.includes(el)))) return null;
      if (!visible(el)) return null;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const rp = rpOf(el);
      const marked = Object.keys(rp).length > 0;
      if ((rect.width < 2 || rect.height < 1) && !rp.state) return null;
      if (clip && !(rp.state && rect.width < 2) && (rect.right <= clip.left + 2 || rect.left >= clip.right - 2
        || rect.left < clip.left - 4 || rect.right > clip.right + 4)) return null;
      const tag = el.tagName.toUpperCase();
      const nextClip = ['hidden', 'auto', 'scroll', 'clip'].includes(cs.overflowX) && rect.width < vw + 4 ? rect : clip;
      const x = Math.round(rect.left - origin.x);
      const y = Math.round(rect.top - origin.y);
      const w = Math.max(1, Math.round(rect.right - origin.x) - x);
      const h = Math.max(1, Math.round(rect.bottom - origin.y) - y);
      const meta = metaOf(el);
      const base = { tag, x, y, w, h, meta, ...(marked ? { rp } : {}) };
      const fill = toHex(cs.backgroundColor) || gradientColor(cs.backgroundImage);
      // 首列单元格重复铺了与表格同色的底，会盖住表头下划线。
      if (fill && !(/^T[HD]$/.test(tag) && fill === backdropOf(el.parentElement))) base.fill = fill;
      const radius = radiusOf(cs, w, h);
      if (radius !== undefined) base.radius = radius;
      Object.assign(base, borders(cs));
      if (parseFloat(cs.opacity) < 0.98) base.opacity = Number(parseFloat(cs.opacity).toFixed(2));

      if (tag === 'LABEL') {
        const ctrl = el.querySelector('input[type="radio"], input[type="checkbox"]');
        if (ctrl && el.querySelectorAll('input').length === 1) {
          return { ...base, kind: ctrl.type, text: squash(el.innerText).trim().slice(0, 60), checked: ctrl.checked,
            ...(ctrl.type === 'radio' ? { radioGroup: ctrl.name || '', radioValue: ctrl.value } : {}), ...textStyle(cs), meta: { ...meta, ...metaOf(ctrl) } };
        }
      }
      if (tag === 'HR') return { ...base, kind: 'divider', color: base.stroke || fill || '#CBD5E1' };
      if (tag === 'IMG') return { ...base, radius: undefined, kind: 'image', raster: await imgRaster(el, w, h, radius || frameRadius(el, w, h)), alt: el.alt || '' };
      if (anchoredRight(el)) base.anchor = 'right';
      if (tag === 'SVG') return { ...base, kind: 'image', raster: await svgRaster(el, w, h), alt: el.getAttribute('aria-label') || '图标' };
      if (tag === 'INPUT' && ['hidden', 'file'].includes(el.type)) return null;
      if (tag === 'INPUT' && ['checkbox', 'radio'].includes(el.type)) {
        return { ...base, w: Math.max(w, 24), h: Math.max(h, 24), kind: el.type, text: el.getAttribute('aria-label') || ' ', checked: el.checked,
          ...(el.type === 'radio' ? { radioGroup: el.name || '' } : {}), ...textStyle(cs) };
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        return { ...base, kind: 'input', ...(tag === 'TEXTAREA' ? { multiline: true } : {}), value: String(el.value || '').slice(0, 200),
          placeholder: String(el.placeholder || '').slice(0, 80), padLeft: Math.round(parseFloat(cs.paddingLeft) || 0), ...textStyle(cs) };
      }
      if (tag === 'SELECT') {
        return { ...base, kind: 'combobox', options: [...el.options].map((o) => o.textContent.trim()).filter(Boolean),
          optionValues: [...el.options].map((o) => o.value), selectedIndex: Math.max(0, el.selectedIndex), ...textStyle(cs) };
      }

      const structural = rp.list || rp.repeater || rp.item || rp.listItem || rp.slot === 'chat_messages';
      if (!structural && mergesAsText(el, cs)) {
        const segments = joinSegments(segmentsOf(el));
        const text = clipText(segments.map((s) => s.t).join(''), cs, w);
        if (text) {
          const style = textStyle(cs);
          const clickable = tag === 'BUTTON' || tag === 'A';
          const centered = /flex/.test(cs.display) && cs.justifyContent === 'center';
          const lineBox = style.lineHeight || style.fontSize * 1.5;
          const innerH = h - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
          return {
            ...base, ...style, text,
            kind: clickable ? 'button' : innerH > lineBox * 1.6 ? 'paragraph' : 'label',
            ...(segments.some((s) => s.bind) ? { segments } : {}),
            ...(clickable || centered ? { align: style.align || 'center' } : {}),
            ...(cs.textOverflow === 'ellipsis' ? { ellipsis: true } : {}),
            padX: Math.round(parseFloat(cs.paddingLeft) || 0),
            padY: Math.round(parseFloat(cs.paddingTop) || 0),
          };
        }
      }

      const children = [];
      const floating = [];
      if (cs.backgroundImage.includes('gradient') && w * h >= 1200) {
        const raster = gradientRaster(cs.backgroundImage, w, h, radius || 0);
        if (raster) children.push({ tag: '#gradient', kind: 'image', meta: {}, x, y, w, h, raster, alt: '渐变底图' });
      }
      for (const n of el.childNodes) {
        if (n.nodeType === 1) {
          const child = await walk(n, nextClip);
          // 绝对定位的图标、角标画在普通内容上层，顺序要跟着后移。
          if (child) (getComputedStyle(n).position === 'absolute' ? floating : children).push(child);
        } else if (n.nodeType === 3 && n.data.trim()) {
          const range = document.createRange();
          range.selectNodeContents(n);
          const r = range.getBoundingClientRect();
          if (r.width < 2) continue;
          const style = textStyle(cs);
          const segments = joinSegments([{ t: squash(n.data), ...(rp.bind ? { bind: rp.bind } : {}) }]);
          children.push({
            tag: '#text', kind: r.height > (style.lineHeight || style.fontSize * 1.5) * 1.6 ? 'paragraph' : 'label',
            x: Math.round(r.left - origin.x), y: Math.round(r.top - origin.y), w: Math.ceil(r.width), h: Math.ceil(r.height),
            text: squash(n.data).trim(), ...style, align: 'left', ...(rp.bind ? { segments } : {}), meta: {},
          });
        }
      }
      children.push(...floating);
      // 选中指示条等用伪元素画出的色块。
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        const color = ps.content !== 'none' && ps.content !== 'normal' && ps.position === 'absolute' && toHex(ps.backgroundColor);
        const pw = parseFloat(ps.width); const ph = parseFloat(ps.height);
        if (color && pw > 1 && ph > 1) {
          const auto = parseFloat(ps.left);
          children.push({ tag: '#pseudo', kind: 'box', meta: {}, fill: color, children: [], w: Math.round(pw), h: Math.round(ph),
            x: x + Math.round(Number.isFinite(auto) && auto > 0 ? auto : (w - pw) / 2), y: y + Math.round(parseFloat(ps.top) || 0),
            radius: Math.min(Math.round(parseFloat(ps.borderTopLeftRadius) || 0), Math.floor(Math.min(pw, ph) / 2)) });
        }
      }
      if (!children.length && !fill && !base.stroke && !marked && !Object.keys(meta).length) return null;
      // 表格行：每格各画一条下划线会多出几倍图层，合成整行一条。
      if (tag === 'TR' && !base.stroke && children.length > 1
        && children.every((c) => /^T[HD]$/.test(c.tag) && !c.fill && c.stroke === children[0].stroke && String(c.borderSides) === 'bottom')) {
        const { stroke, strokeWidth, borderSides } = children[0];
        Object.assign(base, { stroke, strokeWidth, borderSides });
        for (const c of children) {
          delete c.stroke; delete c.strokeWidth; delete c.borderSides;
          if (c.text === undefined) continue;
          const px = c.padX || 0; const py = c.kind === 'paragraph' ? c.padY || 0 : 0;
          Object.assign(c, { x: c.x + px, w: Math.max(4, c.w - px * 2), y: c.y + py, h: Math.max(4, c.h - py * 2), padX: 0, padY: 0 });
        }
      }
      // 分组框：边框从标题半高处起笔，标题压在线上。
      const legend = tag === 'FIELDSET' && base.stroke && children.find((c) => c.tag === 'LEGEND');
      if (legend) {
        const off = Math.round(legend.h / 2);
        const { fill: f, stroke, strokeWidth, borderSides, radius: r, ...bare } = base;
        const frame = { tag: '#frame', kind: 'box', meta: {}, children: [], x, y: y + off, w, h: h - off, stroke, strokeWidth, ...(f ? { fill: f } : {}), ...(r ? { radius: r } : {}) };
        Object.assign(legend, { fill: backdropOf(el), align: 'center' });
        return { ...bare, kind: 'box', children: [frame, ...children] };
      }
      return { ...base, kind: 'box', children };
    };
    return walk(start, null);
  };

  const regionOf = async (el, exclude) => {
    const r = el.getBoundingClientRect();
    const tree = await captureTree(el, { x: r.left, y: r.top }, exclude);
    return tree ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), root: tree } : null;
  };

  const main = root.querySelector('main');
  const out = {
    demoShellCount,
    background: toHex(getComputedStyle(root).backgroundColor) || '#F8FAFC',
    viewport: { width: vw, height: vh },
    pageHeight: document.documentElement.scrollHeight,
  };
  if (mobile) {
    const sticky = root.querySelector('.xj-detail-sticky-bar');
    const nav = root.querySelector('.xj-front-bottom-nav');
    out.header = await regionOf(root.querySelector('.xj-front-header'));
    out.footer = await regionOf(sticky || nav);
    out.footerKind = sticky ? 'action-bar' : 'tab-bar';
    out.body = await regionOf(main, sticky ? [sticky] : []);
  } else {
    out.chrome = await regionOf(root, [main]);
    out.body = await regionOf(main);
  }
  const open = [...document.querySelectorAll('dialog[open], [popover]:popover-open')].filter((el) => !el.classList.contains('xj-toast')).at(-1);
  if (open) {
    out.overlay = await regionOf(open);
    out.overlay.kind = open.classList.contains('xj-dialog--drawer') ? 'drawer' : open.tagName === 'DIALOG' ? 'modal' : 'popover';
  }
  out.rasters = rasters;
  return out;
}
