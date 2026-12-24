// 校聚活动海报 / 证件素材的矢量源。全部本地绘制，无外链、无第三方素材。
// 运行 node scripts/posters/render.mjs 输出到 app/public/assets。
const W = 1280;
const H = 720;
const FONT = "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif";

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const r1 = (v) => Math.round(v * 10) / 10;

const COMMON_DEFS = `
  <filter id="blur6"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="blur18"><feGaussianBlur stdDeviation="18"/></filter>
  <filter id="blur50"><feGaussianBlur stdDeviation="50"/></filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4"/>
    <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 -0.18"/>
  </filter>`;

// 统一版式：左上活动系列标、左下大标题 + 英文副标 + 信息条。
function titleBlock({ tag, title, en, info, accent, ink = '#FFFFFF', shade }) {
  return `
  <rect width="${W}" height="${H}" fill="url(#shade)"/>
  <g font-family="${FONT}">
    <rect x="64" y="56" width="${tag.length * 26 + 52}" height="46" rx="23" fill="${accent}"/>
    <text x="90" y="88" font-size="25" font-weight="700" fill="${shade}">${tag}</text>
    <text x="60" y="${title.length > 1 ? 470 : 560}" font-size="108" font-weight="800" fill="${ink}" letter-spacing="2">${title[0]}</text>
    ${title[1] ? `<text x="60" y="588" font-size="108" font-weight="800" fill="${ink}" letter-spacing="2">${title[1]}</text>` : ''}
    <rect x="66" y="622" width="56" height="6" rx="3" fill="${accent}"/>
    <text x="142" y="634" font-size="26" font-weight="600" fill="${ink}" fill-opacity="0.92" letter-spacing="1.5">${en}</text>
    <text x="1216" y="664" font-size="24" font-weight="600" fill="${ink}" fill-opacity="0.86" text-anchor="end">${info}</text>
  </g>`;
}

const shadeDefs = (color, a = 0.86) => `
  <linearGradient id="shade" x1="0" y1="720" x2="620" y2="120" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="${color}" stop-opacity="${a}"/>
    <stop offset="0.55" stop-color="${color}" stop-opacity="${a * 0.42}"/>
    <stop offset="1" stop-color="${color}" stop-opacity="0"/>
  </linearGradient>`;

function crowd(seed, baseY, count, size, fill, arms = 0, colors = []) {
  const rand = rng(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * (W / count) + (rand() - 0.5) * size * 0.6;
    const y = baseY + (rand() - 0.5) * size * 0.7;
    const s = size * (0.85 + rand() * 0.3);
    out += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(s * 0.42)}" fill="${fill}"/>`
      + `<path d="M${r1(x - s)} ${H + 20} C${r1(x - s)} ${r1(y + s * 0.6)} ${r1(x - s * 0.4)} ${r1(y + s * 0.46)} ${r1(x)} ${r1(y + s * 0.46)} S${r1(x + s)} ${r1(y + s * 0.6)} ${r1(x + s)} ${H + 20}Z" fill="${fill}"/>`;
    if (rand() < arms) {
      const dir = rand() < 0.5 ? -1 : 1;
      const hx = x + dir * s * (0.7 + rand() * 0.5);
      const hy = y - s * (1.2 + rand() * 0.7);
      const tilt = dir * (6 + rand() * 16);
      const c = colors[Math.floor(rand() * colors.length)];
      out += `<path d="M${r1(x + dir * s * 0.62)} ${r1(y + s * 0.9)} L${r1(hx)} ${r1(hy)}" stroke="${fill}" stroke-width="${r1(s * 0.24)}" stroke-linecap="round"/>`
        + `<g transform="rotate(${r1(tilt)} ${r1(hx)} ${r1(hy)})"><rect x="${r1(hx - 14)}" y="${r1(hy - s * 1.15)}" width="28" height="${r1(s * 1.2)}" rx="14" fill="${c}" opacity="0.45" filter="url(#blur6)"/>`
        + `<rect x="${r1(hx - 5)}" y="${r1(hy - s * 1.05)}" width="10" height="${r1(s)}" rx="5" fill="${c}"/><rect x="${r1(hx - 2)}" y="${r1(hy - s)}" width="4" height="${r1(s * 0.9)}" rx="2" fill="#fff" opacity="0.85"/></g>`;
    }
  }
  return out;
}

function singer() {
  const beams = [
    [260, -30, '#60A5FA'], [470, 16, '#C084FC'], [700, -8, '#FDBA74'], [930, 10, '#60A5FA'], [1140, -22, '#F472B6'],
  ];
  const rand = rng(11);
  return `
  <defs>${COMMON_DEFS}${shadeDefs('#0B1040', 0.9)}
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0F1450"/><stop offset="0.55" stop-color="#3B2A9B"/><stop offset="1" stop-color="#1B1458"/></linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FDE68A"/><stop offset="0.35" stop-color="#FB923C" stop-opacity="0.75"/><stop offset="1" stop-color="#7C3AED" stop-opacity="0"/></radialGradient>
    ${beams.map(([, , c], i) => `<linearGradient id="beam${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0.85"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`).join('')}
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="830" cy="330" r="430" fill="url(#glow)" opacity="0.85"/>
  <circle cx="830" cy="310" r="206" fill="#FFF7ED" opacity="0.95"/>
  <circle cx="830" cy="310" r="206" fill="none" stroke="#FDBA74" stroke-width="10"/>
  <circle cx="830" cy="310" r="238" fill="none" stroke="#FDE68A" stroke-width="3" opacity="0.7"/>
  <g style="mix-blend-mode:screen">${beams.map(([x, deg], i) => `<polygon points="${x - 16},30 ${x + 16},30 ${x + 150},640 ${x - 150},640" fill="url(#beam${i})" transform="rotate(${deg} ${x} 30)" filter="url(#blur6)"/>`).join('')}</g>
  <g stroke="#0A0D33" stroke-width="7"><path d="M0 24H1280M0 58H1280"/>${range(33, (i) => `<path d="M${i * 40} 58L${i * 40 + 20} 24L${i * 40 + 40} 58" stroke-width="4"/>`)}</g>
  ${beams.map(([x, , c]) => `<rect x="${x - 24}" y="50" width="48" height="36" rx="8" fill="#0A0D33"/><circle cx="${x}" cy="88" r="13" fill="${c}"/><circle cx="${x}" cy="88" r="6" fill="#fff"/>`).join('')}
  <g stroke="#7C3AED" fill="none" opacity="0.5">${range(24, (i) => { const h = 26 + rand() * 120; const x = 610 + i * 19; return `<path d="M${x} ${310 - h / 2}V${310 + h / 2}" stroke-width="7" stroke-linecap="round" stroke="${i % 3 ? '#A78BFA' : '#FB923C'}"/>`; })}</g>
  <g fill="#17113F" stroke="#17113F" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="828" cy="226" r="33" stroke="none"/>
    <path d="M796 226c-6-44 22-54 40-50 24 4 34 24 27 54-10-18-22-26-40-26-14 0-22 8-27 22z" stroke="none"/>
    <path d="M790 288c8-20 22-26 38-26s32 6 40 26l12 120h-96z" stroke="none"/>
    <path d="M868 290L902 338L866 262" stroke-width="24" fill="none"/>
    <path d="M792 292L752 350L730 298" stroke-width="24" fill="none"/>
    <path d="M806 400L790 520M850 400L872 520" stroke-width="34" fill="none"/>
    <path d="M868 246L894 226" stroke-width="13" fill="none"/><circle cx="862" cy="250" r="12" stroke="none"/>
  </g>
  <path d="M560 520H1100L1180 600H480Z" fill="#120E3A"/><path d="M560 520H1100" stroke="#FDBA74" stroke-width="5"/>
  ${range(14, (i) => `<circle cx="${585 + i * 38}" cy="534" r="5" fill="#FDE68A"/>`)}
  <ellipse cx="830" cy="560" rx="380" ry="60" fill="#FB923C" opacity="0.28" filter="url(#blur18)"/>
  ${crowd(5, 640, 19, 44, '#1A1350', 0.6, ['#38BDF8', '#FB923C', '#F472B6', '#FDE047'])}
  ${crowd(9, 696, 14, 58, '#0B0830', 0.42, ['#38BDF8', '#FB923C', '#FDE047'])}
  ${range(60, () => `<circle cx="${r1(rand() * W)}" cy="${r1(90 + rand() * 460)}" r="${r1(1 + rand() * 3)}" fill="#fff" opacity="${r1(0.2 + rand() * 0.6)}"/>`)}
  ${titleBlock({ tag: '校园演出', title: ['十佳', '歌手之夜'], en: 'CAMPUS TOP 10 SINGERS', info: '东区学生活动中心大礼堂', accent: '#FDE047', shade: '#1E1B4B' })}`;
}

const GINKGO = 'M0 0C-3-9-4-14-3-20C-16-19-25-27-27-38C-18-46-8-49-2-47L0-36L3-47C9-49 19-45 27-37C24-26 15-19 3-20C2-14 2-8 3 0Z';
function ginkgoTree(x, base, scale, seed) {
  const rand = rng(seed);
  const cols = ['#F59E0B', '#FBBF24', '#FCD34D', '#D97706', '#FDE68A'];
  return `<g transform="translate(${x} ${base}) scale(${scale})">
    <path d="M-16 0C-10-90-14-170-8-260L-70-350M-8-250L58-350M-6-200L-60-260M-2-180L52-240M-8-260L-4-390" stroke="#7C4A1E" stroke-width="22" stroke-linecap="round" fill="none"/>
    ${range(150, () => { const a = rand() * Math.PI * 2; const d = Math.sqrt(rand()); const cx = Math.cos(a) * d * 150; const cy = -370 + Math.sin(a) * d * 150; const k = 0.8 + rand() * 0.9; return `<path d="${GINKGO}" fill="${cols[Math.floor(rand() * cols.length)]}" transform="translate(${r1(cx)} ${r1(cy)}) rotate(${r1(rand() * 360)}) scale(${r1(k)})"/>`; })}
  </g>`;
}

function photo() {
  const rand = rng(21);
  return `
  <defs>${COMMON_DEFS}${shadeDefs('#5B2A08', 0.88)}
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE3F5"/><stop offset="0.5" stop-color="#FEF3C7"/><stop offset="1" stop-color="#FBBF24"/></linearGradient>
    <linearGradient id="path" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FDE9B8"/><stop offset="1" stop-color="#D8A24A"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="760" cy="230" r="150" fill="#FFFBEB" filter="url(#blur50)"/>
  <circle cx="760" cy="230" r="62" fill="#FFFDF5"/>
  <g fill="#E7B98A"><path d="M560 390V300h80v-36l54-44 54 44v36h180v90z"/><path d="M560 300h80M748 300h180" stroke="#C98B55" stroke-width="8"/></g>
  <g fill="#FFF3DC">${range(8, (i) => `<rect x="${572 + i * 44 + (i > 1 ? 24 : 0)}" y="326" width="20" height="34" rx="3"/>`)}<circle cx="694" cy="272" r="17"/></g>
  <path d="M694 272v-10M694 272l7 5" stroke="#9A5B2A" stroke-width="3" stroke-linecap="round"/>
  <path d="M0 396Q640 360 1280 396V720H0Z" fill="#E5A02B"/>
  <path d="M690 388H790L1130 720H330Z" fill="url(#path)"/>
  <path d="M738 410L700 720M744 410L790 720" stroke="#C98B3A" stroke-width="3" opacity="0.4"/>
  ${ginkgoTree(560, 408, 0.42, 3)}${ginkgoTree(900, 408, 0.42, 4)}
  ${ginkgoTree(420, 470, 0.72, 5)}${ginkgoTree(1040, 470, 0.72, 6)}
  ${ginkgoTree(1236, 640, 1.2, 8)}
  <g fill="#4A2E1B" stroke="#4A2E1B" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="742" cy="432" r="15" stroke="none"/><path d="M724 452q18-12 36 0l8 64h-52z" fill="#C2410C" stroke="#C2410C" stroke-width="4"/>
    <path d="M734 516l-6 56M752 516l8 56" stroke-width="12" fill="none"/><path d="M760 456l22 22" stroke="#C2410C" stroke-width="10" fill="none"/>
    <circle cx="806" cy="440" r="13" stroke="none"/><path d="M790 458q16-10 32 0l5 56h-42z" fill="#1D4ED8" stroke="#1D4ED8" stroke-width="4"/>
    <path d="M798 514l-4 54M814 514l6 54" stroke-width="11" fill="none"/>
  </g>
  ${range(130, () => { const y = 430 + Math.pow(rand(), 0.7) * 280; const k = 0.18 + ((y - 430) / 280) * 0.55; return `<path d="${GINKGO}" fill="${['#F59E0B', '#FBBF24', '#B45309', '#FDE68A'][Math.floor(rand() * 4)]}" transform="translate(${r1(rand() * W)} ${r1(y)}) rotate(${r1(rand() * 360)}) scale(${r1(k)} ${r1(k * 0.6)})"/>`; })}
  ${range(22, () => `<path d="${GINKGO}" fill="${rand() < 0.5 ? '#F59E0B' : '#FBBF24'}" transform="translate(${r1(rand() * W)} ${r1(rand() * 430)}) rotate(${r1(rand() * 360)}) scale(${r1(0.4 + rand() * 0.6)})"/>`)}
  <g transform="translate(1000 520) rotate(-7)">
    <rect x="-100" y="-74" width="236" height="152" rx="22" fill="#1F2937"/><rect x="-100" y="-46" width="236" height="78" fill="#8B5E34"/>
    <rect x="-62" y="-98" width="82" height="30" rx="8" fill="#374151"/><rect x="76" y="-90" width="36" height="18" rx="6" fill="#EF4444"/>
    <circle cx="18" cy="-4" r="66" fill="#0F172A"/><circle cx="18" cy="-4" r="50" fill="#334155"/><circle cx="18" cy="-4" r="36" fill="#0B1220"/><circle cx="18" cy="-4" r="24" fill="#1D4ED8"/><circle cx="6" cy="-18" r="9" fill="#fff" opacity="0.85"/>
    <rect x="96" y="-60" width="26" height="18" rx="4" fill="#BAE6FD"/>
  </g>
  ${titleBlock({ tag: '外拍沙龙', title: ['银杏', '光影漫步'], en: 'AUTUMN FILM PHOTO WALK', info: '银杏大道集合', accent: '#FDE68A', shade: '#7C2D12' })}`;
}

function aiTalk() {
  const rand = rng(31);
  const nodes = [];
  [4, 6, 6, 3].forEach((n, c) => { for (let i = 0; i < n; i++) nodes.push([c, 700 + c * 130, 262 + (i - (n - 1) / 2) * 52]); });
  const edges = nodes.flatMap(([c, x, y]) => nodes.filter(([d]) => d === c + 1).map(([, x2, y2]) => [x, y, x2, y2]));
  return `
  <defs>${COMMON_DEFS}${shadeDefs('#04204A', 0.9)}
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B3B8C"/><stop offset="1" stop-color="#082052"/></linearGradient>
    <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E0F2FE"/><stop offset="1" stop-color="#BFDBFE"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <g fill="#0E4AA8" opacity="0.6">${range(13, (i) => `<rect x="${i * 104}" y="0" width="52" height="560"/>`)}</g>
  <rect x="590" y="56" width="630" height="410" rx="20" fill="#7DD3FC" opacity="0.55" filter="url(#blur50)"/>
  <rect x="600" y="70" width="610" height="386" rx="16" fill="#04204A"/><rect x="612" y="82" width="586" height="362" rx="9" fill="url(#screen)"/>
  ${edges.map(([a, b, c, d]) => `<path d="M${a} ${b}L${c} ${d}" stroke="#2563EB" stroke-width="2" opacity="${r1(0.18 + rand() * 0.5)}"/>`).join('')}
  ${nodes.map(([c, x, y], i) => `<circle cx="${x}" cy="${y}" r="17" fill="${i % 5 === 0 ? '#F97316' : c === 3 ? '#0EA5E9' : '#2563EB'}"/><circle cx="${x}" cy="${y}" r="7" fill="#fff"/>`).join('')}
  <g fill="#1E3A8A" font-family="${FONT}" font-weight="700" font-size="20"><text x="640" y="122">AI × 校园</text></g>
  <g fill="#93C5FD"><rect x="1116" y="108" width="54" height="9" rx="4"/><rect x="1090" y="126" width="80" height="9" rx="4"/></g>
  <path d="M0 566H1280V720H0Z" fill="#061A3F"/><path d="M420 520H1280V580H380Z" fill="#0A2A63"/><path d="M420 520H1280" stroke="#38BDF8" stroke-width="4"/>
  <ellipse cx="560" cy="530" rx="150" ry="22" fill="#FDE68A" opacity="0.35" filter="url(#blur18)"/>
  <g stroke-linecap="round" stroke-linejoin="round">
    <circle cx="544" cy="330" r="27" fill="#F5C9A6"/><path d="M516 330c-2-34 20-42 34-40 20 2 28 18 24 38-10-10-20-14-32-14-10 0-20 6-26 16z" fill="#1F2937"/>
    <path d="M508 392c4-22 20-30 36-30s34 8 38 30l8 128h-88z" fill="#F97316"/><path d="M534 362l10 26 11-26" fill="#fff"/>
    <path d="M580 394L626 372L664 330" stroke="#F97316" stroke-width="22" fill="none"/><circle cx="668" cy="325" r="11" fill="#F5C9A6"/>
    <path d="M470 440H560L548 540H482Z" fill="#0F4FB3"/><rect x="458" y="428" width="112" height="16" rx="6" fill="#38BDF8"/><circle cx="515" cy="486" r="15" fill="#fff" opacity="0.9"/>
  </g>
  ${crowd(41, 612, 17, 42, '#0A2A63')}${crowd(43, 668, 13, 56, '#041534')}
  ${titleBlock({ tag: '学术讲座', title: ['大模型', '前沿分享'], en: 'AI ON CAMPUS TALK', info: '图书馆报告厅', accent: '#7DD3FC', shade: '#082F6B' })}`;
}

function runner(x, y, s, color, stripe, flip = 1) {
  const L = (pts, w, c) => `<polyline points="${pts}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})">
    ${L('4,0 -34,30 -78,16', 19, '#16213F')}${L('-14,-86 -46,-62 -34,-30', 14, '#E8B48F')}
    <path d="M-20-94C-4-108 18-104 24-92L14 0H-14Z" fill="${color}" stroke="${color}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M-17-54L20-60" stroke="${stripe}" stroke-width="8"/>
    ${L('6,0 42,26 30,76', 20, '#1F2D55')}${L('16,-88 40,-58 70,-74', 14, '#F5C9A6')}
    <path d="M20 78H54" stroke="${stripe}" stroke-width="13" stroke-linecap="round"/><path d="M-86 22L-78-2" stroke="${stripe}" stroke-width="13" stroke-linecap="round"/>
    <circle cx="16" cy="-128" r="20" fill="#F5C9A6"/><path d="M-5-128c-3-24 14-30 26-27 14 3 18 14 14 22-12-6-28-6-34 8z" fill="#111827"/><path d="M-4-138L36-132" stroke="${stripe}" stroke-width="6"/>
  </g>`;
}

function marathon() {
  const rand = rng(51);
  return `
  <defs>${COMMON_DEFS}${shadeDefs('#0A2447', 0.9)}
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12306B"/><stop offset="0.38" stop-color="#5B5FB0"/><stop offset="0.6" stop-color="#FB923C"/><stop offset="0.62" stop-color="#2B4C8C"/><stop offset="1" stop-color="#0B1F45"/></linearGradient>
    <linearGradient id="track" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E2603A"/><stop offset="1" stop-color="#9F2F1C"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${range(50, () => `<circle cx="${r1(rand() * W)}" cy="${r1(rand() * 220)}" r="${r1(1 + rand() * 1.8)}" fill="#fff" opacity="${r1(0.3 + rand() * 0.6)}"/>`)}
  <path d="M1096 76A46 46 0 1 1 1046 142 40 40 0 0 0 1096 76Z" fill="#FEF3C7"/>
  <g fill="#182C5C"><path d="M430 440V330h90v-40h60v40h70v-90l40-44 40 44v90h110v-60h90v60h70v-36h100v36h180v110z"/></g>
  <g fill="#FDE68A">${range(44, () => `<rect x="${Math.round(440 + rand() * 820)}" y="${Math.round(346 + rand() * 76)}" width="9" height="13" rx="1" opacity="${r1(0.4 + rand() * 0.6)}"/>`)}<circle cx="690" cy="262" r="15"/></g>
  <path d="M0 436H1280V520H0Z" fill="#1D3B78"/><g stroke="#FDBA74" stroke-width="3" opacity="0.5" stroke-linecap="round">${range(30, () => { const x = 200 + rand() * 1050; const y = 448 + rand() * 60; return `<path d="M${r1(x)} ${r1(y)}h${r1(20 + rand() * 60)}"/>`; })}</g>
  <path d="M0 640C340 520 860 486 1280 500V720H0Z" fill="url(#track)"/>
  <g fill="none" stroke="#fff" opacity="0.75"><path d="M0 672C360 548 880 512 1280 528" stroke-width="4"/><path d="M80 720C480 584 920 552 1280 566" stroke-width="5"/><path d="M420 720C700 634 1000 610 1280 622" stroke-width="6"/></g>
  <g fill="none" stroke-linecap="round" filter="url(#blur6)" opacity="0.85"><path d="M0 610C320 480 800 430 1010 430" stroke="#22D3EE" stroke-width="12"/><path d="M0 650C360 520 720 480 850 484" stroke="#FACC15" stroke-width="12"/></g>
  ${runner(1130, 468, 0.72, '#14B8A6', '#FDE047')}
  ${runner(990, 490, 0.95, '#2563EB', '#22D3EE')}
  ${runner(810, 524, 1.2, '#F97316', '#FDE047')}
  ${range(18, () => `<circle cx="${r1(500 + rand() * 760)}" cy="${r1(300 + rand() * 260)}" r="${r1(3 + rand() * 6)}" fill="${rand() < 0.5 ? '#22D3EE' : '#FDE047'}" opacity="0.55"/>`)}
  ${titleBlock({ tag: '校园运动', title: ['环校', '荧光夜跑'], en: 'CAMPUS GLOW RUN 3KM', info: '中心体育场北门起跑', accent: '#FDE047', shade: '#12306B' })}`;
}

function hackathon() {
  const rand = rng(61);
  const code = ['#7DD3FC', '#FDBA74', '#86EFAC', '#C4B5FD', '#E2E8F0'];
  return `
  <defs>${COMMON_DEFS}${shadeDefs('#0B3B3A', 0.88)}
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0F766E"/><stop offset="1" stop-color="#134E4A"/></linearGradient>
    <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1C48B"/><stop offset="1" stop-color="#C98B4C"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect x="560" y="0" width="720" height="430" fill="#115E59"/>
  <g transform="translate(1010 62)"><rect width="210" height="150" rx="10" fill="#0B2B3A" stroke="#F8FAFC" stroke-width="9"/>${range(26, () => `<circle cx="${r1(16 + rand() * 178)}" cy="${r1(16 + rand() * 84)}" r="2.4" fill="#fff"/>`)}<path d="M8 142V108h28v-24h26v36h34V76h30v48h34V96h32v46z" fill="#134E6F"/><path d="M105 0V150M0 75H210" stroke="#F8FAFC" stroke-width="6"/></g>
  <g transform="translate(590 74)">${[['#FDE68A', 0, 0, -4], ['#FCA5A5', 92, 8, 3], ['#BFDBFE', 184, -4, -2], ['#BBF7D0', 20, 92, 4], ['#FED7AA', 118, 98, -3]].map(([c, x, y, d]) => `<g transform="translate(${x} ${y}) rotate(${d})"><rect width="76" height="76" rx="5" fill="${c}"/><path d="M12 24H62M12 40H54M12 56H40" stroke="#334155" stroke-width="5" stroke-linecap="round" opacity="0.6"/></g>`).join('')}</g>
  <path d="M0 500H1280V720H0Z" fill="url(#desk)"/><path d="M0 500H1280" stroke="#FBE2BD" stroke-width="7"/>
  <ellipse cx="850" cy="610" rx="370" ry="34" fill="#7A4A1D" opacity="0.45" filter="url(#blur18)"/>
  <rect x="606" y="214" width="488" height="318" rx="20" fill="#1E293B"/><rect x="622" y="230" width="456" height="286" rx="8" fill="#0F172A"/>
  <rect x="622" y="230" width="456" height="32" fill="#1E293B"/><circle cx="642" cy="246" r="6" fill="#F87171"/><circle cx="662" cy="246" r="6" fill="#FBBF24"/><circle cx="682" cy="246" r="6" fill="#34D399"/>
  ${range(10, (l) => { let x = 650 + [0, 1, 2, 2, 3, 2, 1, 1, 2, 0][l] * 24; const y = 284 + l * 22; let o = `<rect x="632" y="${y}" width="8" height="8" rx="2" fill="#475569"/>`; for (let k = 0; k < 2 + Math.floor(rand() * 3); k++) { const w = 26 + rand() * 78; o += `<rect x="${r1(x)}" y="${y}" width="${r1(w)}" height="9" rx="4.5" fill="${code[Math.floor(rand() * 5)]}"/>`; x += w + 10; } return o; })}
  <path d="M556 532H1144L1190 588Q1192 598 1178 598H522Q508 598 510 588Z" fill="#CBD5E1"/><path d="M590 544H1110L1132 570H568Z" fill="#475569"/><path d="M780 578H920L926 592H774Z" fill="#94A3B8"/>
  <g stroke="#0F172A" stroke-width="2.4" opacity="0.7"><path d="M584 552H1117M576 561H1125"/>${range(23, (i) => `<path d="M${612 + i * 22} 544L${600 + i * 23} 570"/>`)}</g>
  <g transform="translate(1206 520)"><path d="M-34-56H34V30Q34 56 8 56H-8Q-34 56-34 30Z" fill="#F97316"/><path d="M34-34q36 0 30 34t-34 30" stroke="#F97316" stroke-width="13" fill="none"/><ellipse cx="0" cy="-56" rx="34" ry="10" fill="#7C2D12"/><path d="M-10-82q-12-16 0-30t0-30M12-82q-12-16 0-30t0-30" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.7"/></g>
  ${titleBlock({ tag: '极客竞赛', title: ['冬日创意', '极客松 24H'], en: 'CAMPUS HACKATHON 2026', info: '工程创新中心 3F 创客空间', accent: '#99F6E4', shade: '#134E4A' })}`;
}

function catDiary() {
  const rand = rng(83);
  const cat = (x, y, s, coat, patch, eye, flip = 1, tilt = 0) => `<g transform="translate(${x} ${y}) scale(${s * flip} ${s}) rotate(${tilt})">
    <path d="M58 168Q128 168 132 100Q134 70 114 66" fill="none" stroke="${coat}" stroke-width="22" stroke-linecap="round"/>
    <path d="M-66 178Q-78 70-34 34H34Q78 70 66 178Z" fill="${coat}"/><path d="M-26 178Q-34 104 0 84Q34 104 26 178Z" fill="#FFF7ED"/>
    <path d="M-62-22L-58-92L-18-60ZM62-22L58-92L18-60Z" fill="${coat}"/><path d="M-50-40L-49-74L-26-55ZM50-40L49-74L26-55Z" fill="#FDA4AF"/>
    <ellipse cx="0" cy="-8" rx="74" ry="62" fill="${coat}"/><path d="M4-68Q56-66 70-22Q74 10 40 4Q8-8 4-68Z" fill="${patch}"/>
    <ellipse cx="0" cy="22" rx="34" ry="24" fill="#FFF7ED"/>
    <circle cx="-30" cy="-6" r="13" fill="${eye}"/><circle cx="30" cy="-6" r="13" fill="${eye}"/><ellipse cx="-30" cy="-6" rx="5" ry="11" fill="#1F2937"/><ellipse cx="30" cy="-6" rx="5" ry="11" fill="#1F2937"/><circle cx="-26" cy="-11" r="3" fill="#fff"/><circle cx="34" cy="-11" r="3" fill="#fff"/>
    <path d="M-7 12H7L0 20Z" fill="#FB7185"/><path d="M0 20Q-2 32-13 30M0 20Q2 32 13 30" stroke="#7C2D12" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M-38 18L-84 10M-38 26L-82 30M38 18L84 10M38 26L82 30" stroke="#fff" stroke-width="2.500" stroke-linecap="round" opacity="0.9"/>
    <ellipse cx="-32" cy="176" rx="26" ry="14" fill="#FFF7ED"/><ellipse cx="32" cy="176" rx="26" ry="14" fill="#FFF7ED"/>
    <path d="M-44 50Q0 74 44 50" stroke="#2563EB" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="0" cy="66" r="10" fill="#FBBF24"/></g>`;
  return `
  <defs>${COMMON_DEFS}${shadeDefs('#7C2D12', 0.86)}
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FDE7C8"/><stop offset="1" stop-color="#FBC9A0"/></linearGradient>
    <linearGradient id="lawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A3C76B"/><stop offset="1" stop-color="#6B9A45"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="1090" cy="130" r="150" fill="#FFF7E0" opacity="0.8" filter="url(#blur18)"/>
  <g fill="#D98F63" opacity="0.65"><rect x="560" y="190" width="300" height="260"/><rect x="880" y="140" width="420" height="310"/></g>
  <g fill="#FFE9C7" opacity="0.85">${range(5, (i) => range(4, (j) => `<rect x="${586 + i * 54}" y="${214 + j * 54}" width="30" height="34" rx="3"/>`))}${range(7, (i) => range(5, (j) => `<rect x="${904 + i * 54}" y="${166 + j * 54}" width="30" height="34" rx="3"/>`))}</g>
  <g>${range(9, (i) => `<circle cx="${560 + i * 92}" cy="${430 + (i % 2) * 14}" r="${r1(48 + rand() * 26)}" fill="${i % 2 ? '#7BA653' : '#8DB862'}"/>`)}</g>
  <path d="M0 462Q640 432 1280 462V720H0Z" fill="url(#lawn)"/>
  <g stroke="#547E33" stroke-width="3" opacity="0.55">${range(90, () => { const x = rand() * 1280; const y = 480 + rand() * 230; return `<path d="M${r1(x)} ${r1(y)}l-4-12M${r1(x)} ${r1(y)}l5-11"/>`; })}</g>
  <path d="M560 78Q900 170 1280 66" stroke="#9A3412" stroke-width="4" fill="none"/>${range(11, (i) => { const t = (i + 0.5) / 11; const x = 560 + 720 * t; const y = (1 - t) ** 2 * 78 + 2 * t * (1 - t) * 170 + t * t * 66; return `<path d="M${r1(x - 20)} ${r1(y)}H${r1(x + 20)}L${r1(x)} ${r1(y + 40)}Z" fill="${['#2563EB', '#F97316', '#FACC15', '#22C55E'][i % 4]}"/>`; })}
  <ellipse cx="900" cy="640" rx="380" ry="30" fill="#38531F" opacity="0.45" filter="url(#blur18)"/>
  <g><path d="M770 510H1110L1086 662H794Z" fill="#D6A56B"/><path d="M770 510H1110L1104 540H776Z" fill="#B9834A"/><g transform="translate(940 604)"><rect x="-96" y="-32" width="192" height="64" rx="10" fill="#FFF7ED"/><text y="12" text-anchor="middle" font-family="${FONT}" font-size="26" font-weight="800" fill="#9A3412">领养代替购买</text></g></g>
  ${cat(690, 446, 1.16, '#F59E0B', '#FDBA74', '#86EFAC')}${cat(1168, 414, 0.92, '#64748B', '#94A3B8', '#FDE68A', -1)}
  <g transform="translate(940 0)"><svg x="-90" y="340" width="180" height="172" viewBox="-90 -96 180 172">${cat(0, 0, 0.96, '#FFFFFF', '#FB923C', '#7DD3FC')}</svg></g>
  ${titleBlock({ tag: '志愿招募', title: ['流浪猫', '领养日'], en: 'ADOPT, DON\'T SHOP', info: '南苑宿舍区中心广场', accent: '#FED7AA', shade: '#7C2D12' })}`;
}

const svg = (body, w = W, h = H) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

// 证件素材：组织登记证书与学生证卡面（演示资料，无真实个人信息）。
function orgCert() {
  const rand = rng(71);
  const wave = range(26, (i) => `<path d="M40 ${60 + i * 22}Q250 ${40 + i * 22} 480 ${60 + i * 22}T920 ${60 + i * 22}" />`);
  return svg(`
  <defs>${COMMON_DEFS}<linearGradient id="desk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D9C3A5"/><stop offset="1" stop-color="#B8966B"/></linearGradient>
  <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFEFA"/><stop offset="1" stop-color="#F8F1E2"/></linearGradient></defs>
  <rect width="960" height="600" fill="url(#desk)"/><g stroke="#A98357" opacity="0.35">${range(30, () => { const y = rand() * 600; return `<path d="M0 ${r1(y)}Q480 ${r1(y + rand() * 16)} 960 ${r1(y)}" fill="none"/>`; })}</g>
  <rect x="46" y="42" width="880" height="530" rx="6" fill="#3F2A12" opacity="0.5" filter="url(#blur18)"/>
  <g transform="rotate(-0.8 480 300)">
  <rect x="40" y="32" width="880" height="530" rx="5" fill="url(#paper)"/>
  <g stroke="#D9B45B" stroke-width="0.8" fill="none" opacity="0.28">${wave}</g>
  <rect x="60" y="52" width="840" height="490" fill="none" stroke="#B8862F" stroke-width="5"/><rect x="72" y="64" width="816" height="466" fill="none" stroke="#D9B45B" stroke-width="1.6"/>
  ${[[72, 64, 0], [888, 64, 90], [888, 530, 180], [72, 530, 270]].map(([x, y, d]) => `<g transform="translate(${x} ${y}) rotate(${d})" fill="none" stroke="#B8862F" stroke-width="3"><path d="M10 46V10H46M20 36V20H36"/></g>`).join('')}
  <g transform="translate(480 108)"><circle r="25" fill="#B91C1C"/><path d="M0-16L4.700-5.100 16-5 7 2.900 10.200 14 0 7.600-10.200 14-7 2.900-16-5-4.700-5.100Z" fill="#FDE68A"/></g>
  <g font-family="'Songti SC','SimSun',serif" fill="#3B2A14">
    <text x="480" y="188" text-anchor="middle" font-size="42" font-weight="700" letter-spacing="8" fill="#8A1C1C">学生社团登记证书</text>
    <text x="480" y="216" text-anchor="middle" font-size="14" letter-spacing="3" fill="#8B6B32">STUDENT ORGANIZATION REGISTRATION CERTIFICATE</text>
    <g font-size="22">
      <text x="130" y="268" fill="#8B6B32">社团名称</text><text x="250" y="268" font-weight="700">星尘校园音乐社</text>
      <text x="130" y="308" fill="#8B6B32">社团类别</text><text x="250" y="308">文化艺术类</text>
      <text x="130" y="348" fill="#8B6B32">指导单位</text><text x="250" y="348">校团委社团联合会</text>
      <text x="520" y="268" fill="#8B6B32">登记编号</text><text x="640" y="268">ORG-2026-089</text>
      <text x="520" y="308" fill="#8B6B32">有效期限</text><text x="640" y="308">2026.09 至 2027.08</text>
      <text x="520" y="348" fill="#8B6B32">年审结果</text><text x="640" y="348">合格</text>
    </g>
    <path d="M130 372H830" stroke="#D9B45B"/>
    <text x="130" y="410" font-size="20">经审核，该社团符合学生社团登记条件，准予登记并依规开展校园活动。</text>
    <text x="826" y="474" font-size="20" text-anchor="end">学生社团管理部</text><text x="826" y="504" font-size="20" text-anchor="end">二〇二六年九月一日</text>
  </g>
  <g transform="translate(738 462) rotate(-10)" fill="none" stroke="#DC2626" opacity="0.78"><circle r="62" stroke-width="5"/><path d="M0-19L5.600-6 19-6 8.300 3.400 12 16.500 0 9-12 16.500-8.300 3.400-19-6-5.600-6Z" fill="#DC2626" stroke="none"/><path id="arc" d="M-45 14A47 47 0 1 1 45 14" stroke="none"/><text font-family="'Songti SC','SimSun',serif" font-size="16" font-weight="700" fill="#DC2626" stroke="none" letter-spacing="2"><textPath href="#arc" startOffset="50%" text-anchor="middle">学生社团登记专用章</textPath></text><text y="42" text-anchor="middle" font-family="${FONT}" font-size="12" fill="#DC2626" stroke="none">演示样本</text></g>
  <g transform="translate(130 432)" fill="#3B2A14">${range(9, (i) => range(9, (j) => { const corner = (i < 3 && j < 3) || (i > 5 && j < 3) || (i < 3 && j > 5); return corner || rand() < 0.5 ? `<rect x="${i * 8}" y="${j * 8}" width="8" height="8"/>` : ''; }))}</g>
  </g>`, 960, 600);
}

function studentCard() {
  const rand = rng(81);
  return svg(`
  <defs>${COMMON_DEFS}<linearGradient id="desk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E2E8F0"/><stop offset="1" stop-color="#B9C6D8"/></linearGradient>
  <linearGradient id="card" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E8F1FF"/></linearGradient>
  <linearGradient id="hd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1D4ED8"/><stop offset="1" stop-color="#3B82F6"/></linearGradient>
  <linearGradient id="pic" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7DB7F0"/><stop offset="1" stop-color="#4F8FD8"/></linearGradient>
  <clipPath id="cc"><rect x="70" y="50" width="820" height="500" rx="34"/></clipPath><clipPath id="pc"><rect x="118" y="206" width="188" height="244" rx="8"/></clipPath></defs>
  <rect width="960" height="600" fill="url(#desk)"/><rect x="76" y="66" width="820" height="500" rx="34" fill="#334155" opacity="0.5" filter="url(#blur18)"/>
  <g clip-path="url(#cc)"><rect x="70" y="50" width="820" height="500" fill="url(#card)"/>
    <g fill="#BFDBFE" opacity="0.5"><path d="M470 550V420h90v-60h70v-90l50-46 50 46v90h70v60h90v130z"/></g>
    <rect x="70" y="50" width="820" height="116" fill="url(#hd)"/><path d="M640 50Q720 130 890 120V50Z" fill="#fff" opacity="0.12"/></g>
  <circle cx="150" cy="108" r="36" fill="#fff"/><path d="M150 80L178 94 150 108 122 94ZM134 104V120Q150 132 166 120V104L150 112Z" fill="#1D4ED8"/><path d="M178 94V116" stroke="#F97316" stroke-width="4" stroke-linecap="round"/>
  <g font-family="${FONT}"><text x="206" y="106" font-size="34" font-weight="800" fill="#fff" letter-spacing="4">校园一卡通 · 学生证</text><text x="206" y="138" font-size="17" fill="#DBEAFE" letter-spacing="2">CAMPUS STUDENT ID CARD</text>
  <g font-size="25" fill="#0F172A"><text x="346" y="246" fill="#64748B">姓　名</text><text x="450" y="246" font-weight="700">林小满</text><text x="346" y="296" fill="#64748B">学　院</text><text x="450" y="296">数字媒体学院</text><text x="346" y="346" fill="#64748B">学　号</text><text x="450" y="346" font-family="Menlo,monospace">2026 **** 0419</text><text x="346" y="396" fill="#64748B">类　别</text><text x="450" y="396">全日制本科生</text><text x="346" y="446" fill="#64748B">有效期</text><text x="450" y="446">2030 年 6 月</text></g>
  <text x="118" y="510" font-size="18" fill="#64748B">本卡仅限本人使用 · 演示样本</text></g>
  <g clip-path="url(#pc)"><rect x="118" y="206" width="188" height="244" fill="url(#pic)"/><path d="M130 460C134 388 172 372 212 372S290 388 294 460Z" fill="#fff"/><path d="M190 372L212 400 234 372V340H190Z" fill="#F0BE97"/><path d="M164 300C150 240 178 222 212 222S274 240 260 300V346Q212 380 164 346Z" fill="#2B211C"/><ellipse cx="212" cy="304" rx="39" ry="47" fill="#F9D3B4"/><path d="M172 298C176 262 196 256 226 262 246 264 252 282 252 300 236 292 224 282 218 272 206 288 190 294 172 298Z" fill="#2B211C"/><g fill="#2B211C"><circle cx="198" cy="308" r="4"/><circle cx="227" cy="308" r="4"/></g><path d="M203 328Q212 335 222 328" stroke="#B45309" stroke-width="3" fill="none" stroke-linecap="round"/></g>
  <g transform="translate(726 220)"><rect width="104" height="78" rx="12" fill="#E7C46B" stroke="#B8862F" stroke-width="2"/><path d="M0 26H36V52H0M104 26H68V52H104M36 0V78M68 0V78" fill="none" stroke="#B8862F" stroke-width="2.500"/></g>
  <g transform="translate(700 468)" fill="#0F172A">${range(44, (i) => (rand() < 0.62 ? `<rect x="${i * 3.4}" width="${rand() < 0.4 ? 3.4 : 1.8}" height="42"/>` : ''))}</g>`, 960, 600);
}

export const RASTER_ASSETS = [
  ['covers/cover-singer.jpg', svg(singer()), W, H],
  ['covers/cover-photo.jpg', svg(photo()), W, H],
  ['covers/cover-ai-talk.jpg', svg(aiTalk()), W, H],
  ['covers/cover-marathon.jpg', svg(marathon()), W, H],
  ['covers/cover-hackathon.jpg', svg(hackathon()), W, H],
  ['covers/cover-cat.jpg', svg(catDiary()), W, H],
  ['proof-org-cert.jpg', orgCert(), 960, 600],
  ['proof-student-card.jpg', studentCard(), 960, 600],
];
