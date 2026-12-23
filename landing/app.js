let mouseClientX = -200;
let mouseClientY = -200;
let cursorVisible = false;

window.addEventListener('mousemove', (e) => {
  mouseClientX = e.clientX;
  mouseClientY = e.clientY;
  cursorVisible = true;
});

document.addEventListener('mouseleave', () => {
  cursorVisible = false;
});

// Color palette shared with hero accent line & profiles
const CYCLE_RGB = [
  [13, 153, 255],   // Blue
  [162, 89, 255],   // Purple
  [242, 78, 30],    // Red-Orange
  [245, 158, 11],   // Amber
  [10, 207, 131],   // Green
  [26, 188, 254],   // Sky
];

const heroAccentLine = document.getElementById('heroAccentLine');

// Pool of 8 accounts; 6 active slots dynamically join & leave
const ACCOUNT_POOL = [
  { label: 'maya@northstar.co', initial: 'M', color: '#0d99ff' },
  { label: 'leo@kinetix.io', initial: 'L', color: '#a259ff' },
  { label: 'zoe@paperplane.design', initial: 'Z', color: '#f24e1e' },
  { label: 'sam@orbit.app', initial: 'S', color: '#0acf83' },
  { label: 'elena@atelier.studio', initial: 'E', color: '#1abcfe' },
  { label: 'noah@canvas.dev', initial: 'N', color: '#f59e0b' },
  { label: 'aria@lumen.design', initial: 'A', color: '#ec4899' },
  { label: 'theo@foundry.co', initial: 'T', color: '#14b8a6' },
];

// Wide scattered anchor slots across 1340 x 450 stage
const HERO_SLOTS = [
  { hx: 0.08, hy: 0.14, sx: 0.7, sy: 0.9, phase: 0.2 },
  { hx: 0.15, hy: 0.49, sx: 0.6, sy: 0.8, phase: 1.4 },
  { hx: 0.08, hy: 0.82, sx: 0.8, sy: 0.7, phase: 2.5 },
  { hx: 0.91, hy: 0.15, sx: 0.65, sy: 0.85, phase: 0.9 },
  { hx: 0.84, hy: 0.50, sx: 0.75, sy: 0.65, phase: 3.1 },
  { hx: 0.91, hy: 0.82, sx: 0.7, sy: 0.95, phase: 4.3 },
];

const stageEl = document.getElementById('conceptStage');
const hubEl = document.getElementById('conceptHub');
const pathsLayer = document.getElementById('conceptPathsLayer');
const nodesLayer = document.getElementById('conceptNodesLayer');

// Stroke-free solid colored Figma cursors
function buildCursorSvg(color) {
  return `<svg class="node-figma-cursor" width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d="M4.2 2.8L20.4 10.6L12.7 13.4L9.7 21.0L4.2 2.8Z" fill="${color}"/>
  </svg>`;
}

function applyAccountToSlot(slotObj, acc) {
  slotObj.acc = acc;
  slotObj.el.style.setProperty('--node-color', acc.color);
  slotObj.el.innerHTML = `
    ${buildCursorSvg(acc.color)}
    <span class="node-avatar" style="background:${acc.color};">${acc.initial}</span>
    <span class="node-title">${acc.label}</span>
  `;
  slotObj.pathEl.setAttribute('stroke', acc.color);
  slotObj.dotEl.setAttribute('fill', acc.color);
}

const nodeObjects = HERO_SLOTS.map((slot, idx) => {
  const acc = ACCOUNT_POOL[idx];
  const node = document.createElement('div');
  node.className = 'concept-node';
  nodesLayer?.appendChild(node);

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('stroke-opacity', '0.55');
  path.setAttribute('stroke-width', '1.7');
  path.setAttribute('stroke-dasharray', '5 5');
  path.setAttribute('class', 'flow-dash');
  pathsLayer?.appendChild(path);

  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('r', '4');
  pathsLayer?.appendChild(dot);

  const obj = { slot, idx, acc, el: node, pathEl: path, dotEl: dot, ox: 0, oy: 0, packetT: (idx * 0.17) % 1 };
  applyAccountToSlot(obj, acc);
  return obj;
});

// Dynamic Join & Leave cycle
let poolCursor = 6;
let slotSwapIdx = 0;
setInterval(() => {
  const target = nodeObjects[slotSwapIdx % nodeObjects.length];
  slotSwapIdx = (slotSwapIdx + 2) % nodeObjects.length;
  const nextAcc = ACCOUNT_POOL[poolCursor % ACCOUNT_POOL.length];
  poolCursor++;

  target.el.classList.add('leaving');
  target.pathEl.setAttribute('stroke-opacity', '0');
  target.dotEl.setAttribute('opacity', '0');

  setTimeout(() => {
    applyAccountToSlot(target, nextAcc);
    target.el.classList.remove('leaving');
    target.pathEl.setAttribute('stroke-opacity', '0.55');
    target.dotEl.setAttribute('opacity', '1');
  }, 460);
}, 3200);

function evalCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

// Dot Matrix Canvas: Radial Pulse affecting ONLY the dots from center logo
const dotCanvas = document.getElementById('dotMatrixCanvas');
const dotCtx = dotCanvas ? dotCanvas.getContext('2d') : null;
let lastPulseStart = -5000;
const PULSE_INTERVAL_MS = 4200;
const PULSE_DURATION_MS = 2200;

function resizeDotCanvas() {
  if (!dotCanvas || !dotCtx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  dotCanvas.width = Math.floor(window.innerWidth * dpr);
  dotCanvas.height = Math.floor(window.innerHeight * dpr);
  dotCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeDotCanvas);
resizeDotCanvas();

function drawDotMatrix(nowMs, accentRgb) {
  if (!dotCtx || !dotCanvas) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  dotCtx.clearRect(0, 0, vw, vh);

  if (nowMs - lastPulseStart > PULSE_INTERVAL_MS) {
    lastPulseStart = nowMs;
  }
  const pulseElapsed = nowMs - lastPulseStart;
  const pulseActive = pulseElapsed >= 0 && pulseElapsed < PULSE_DURATION_MS;
  const pulseProgress = pulseActive ? pulseElapsed / PULSE_DURATION_MS : 0;
  const maxRadius = Math.hypot(vw, vh) * 0.65;
  const waveRadius = pulseProgress * maxRadius;
  const bandWidth = 95;

  let originX = vw / 2;
  let originY = vh * 0.45;
  if (hubEl) {
    const hr = hubEl.getBoundingClientRect();
    originX = hr.left + hr.width / 2;
    originY = hr.top + hr.height / 2;
  }

  const spacing = 22;
  for (let y = 11; y < vh; y += spacing) {
    for (let x = 11; x < vw; x += spacing) {
      let intensity = 0;
      if (pulseActive) {
        const dist = Math.hypot(x - originX, y - originY);
        const diff = Math.abs(dist - waveRadius);
        if (diff < bandWidth) {
          intensity = (1 - diff / bandWidth) * (1 - pulseProgress * 0.65);
        }
      }

      if (intensity > 0.02) {
        const r = 1.15 + intensity * 1.45;
        const mix = Math.min(1, intensity * 1.15);
        const cr = Math.round(255 * (1 - mix) + accentRgb[0] * mix);
        const cg = Math.round(255 * (1 - mix) + accentRgb[1] * mix);
        const cb = Math.round(255 * (1 - mix) + accentRgb[2] * mix);
        dotCtx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.065 + intensity * 0.55).toFixed(3)})`;
        dotCtx.beginPath();
        dotCtx.arc(x, y, r, 0, Math.PI * 2);
        dotCtx.fill();
      } else {
        dotCtx.fillStyle = 'rgba(255, 255, 255, 0.065)';
        dotCtx.beginPath();
        dotCtx.arc(x, y, 1.1, 0, Math.PI * 2);
        dotCtx.fill();
      }
    }
  }
}

function animateLandingFrame(nowMs) {
  const t = nowMs * 0.001;

  // Slow color loop for hero accent sub-headline & dot pulse tint
  const loopPos = (t * 0.22) % CYCLE_RGB.length;
  const i0 = Math.floor(loopPos);
  const i1 = (i0 + 1) % CYCLE_RGB.length;
  const frac = loopPos - i0;
  const c0 = CYCLE_RGB[i0];
  const c1 = CYCLE_RGB[i1];
  const accentRgb = [
    Math.round(c0[0] + (c1[0] - c0[0]) * frac),
    Math.round(c0[1] + (c1[1] - c0[1]) * frac),
    Math.round(c0[2] + (c1[2] - c0[2]) * frac),
  ];

  if (heroAccentLine) {
    heroAccentLine.style.color = `rgb(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]})`;
  }

  drawDotMatrix(nowMs, accentRgb);

  if (stageEl) {
    const rect = stageEl.getBoundingClientRect();
    const w = rect.width || 1340;
    const h = rect.height || 450;
    const mx = mouseClientX - rect.left;
    const my = mouseClientY - rect.top;
    const hubSvg = { x: 670, y: 225 };

    for (const item of nodeObjects) {
      const { slot } = item;
      const baseX = slot.hx * w;
      const baseY = slot.hy * h;

      const floatX = Math.sin(t * slot.sx + slot.phase) * 16;
      const floatY = Math.cos(t * slot.sy + slot.phase * 1.3) * 13;

      const curX = baseX + floatX;
      const curY = baseY + floatY;

      let targetMagX = 0;
      let targetMagY = 0;
      const dx = mx - curX;
      const dy = my - curY;
      const dist = Math.hypot(dx, dy);
      const THRESHOLD = 155;
      if (cursorVisible && dist < THRESHOLD && dist > 1) {
        const strength = Math.pow(1 - dist / THRESHOLD, 1.35);
        targetMagX = dx * strength * 0.44;
        targetMagY = dy * strength * 0.44;
        item.el.classList.add('magnetic');
      } else {
        item.el.classList.remove('magnetic');
      }

      item.ox += (targetMagX - item.ox) * 0.12;
      item.oy += (targetMagY - item.oy) * 0.12;

      const finalX = curX + item.ox;
      const finalY = curY + item.oy;

      const nw = item.el.offsetWidth || 155;
      const nh = item.el.offsetHeight || 36;
      item.el.style.transform = `translate3d(${finalX - nw / 2}px, ${finalY - nh / 2}px, 0)`;

      // Lines start from the CENTER of the capsule (not from the cursor)
      const svgX = (finalX / w) * 1340;
      const svgY = (finalY / h) * 450;

      const p0 = { x: svgX, y: svgY };
      const midX = (svgX + hubSvg.x) / 2;
      const p1 = { x: midX, y: svgY };
      const p2 = { x: midX, y: hubSvg.y };
      const p3 = hubSvg;

      item.pathEl.setAttribute('d', `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x} ${p3.y}`);

      item.packetT = (item.packetT + 0.0045) % 1;
      const pt = evalCubicBezier(p0, p1, p2, p3, item.packetT);
      item.dotEl.setAttribute('cx', pt.x.toFixed(1));
      item.dotEl.setAttribute('cy', pt.y.toFixed(1));
    }
  }

  requestAnimationFrame(animateLandingFrame);
}

requestAnimationFrame(animateLandingFrame);

// Hero conceptual live event ticker
const CONCEPT_EVENTS = [
  { text: 'New comment in Kinetix Design System', color: '#0d99ff' },
  { text: 'maya@northstar.co gained access to External file', color: '#a259ff' },
  { text: 'Local .fig backup synced · 42.8 MB', color: '#0acf83' },
  { text: 'Note added to Orbit UI Tokens', color: '#f24e1e' },
];

let tickerIdx = 0;
const tickerTextEl = document.getElementById('tickerText');
const tickerDotEl = document.getElementById('tickerDot');
const tickerBoxEl = document.getElementById('conceptTicker');

if (tickerTextEl && tickerDotEl && tickerBoxEl) {
  setInterval(() => {
    tickerIdx = (tickerIdx + 1) % CONCEPT_EVENTS.length;
    const ev = CONCEPT_EVENTS[tickerIdx];
    tickerBoxEl.style.opacity = '0.35';
    tickerBoxEl.style.transform = 'translateX(-50%) translateY(3px)';
    setTimeout(() => {
      tickerTextEl.textContent = ev.text;
      tickerDotEl.style.background = ev.color;
      tickerBoxEl.style.opacity = '1';
      tickerBoxEl.style.transform = 'translateX(-50%) translateY(0)';
    }, 180);
  }, 2600);
}

// Feature Illustration Animations
const accPills = document.querySelectorAll('#animAccList .min-acc-pill');
let accIdx = 0;
setInterval(() => {
  if (!accPills.length) return;
  accIdx = (accIdx + 1) % accPills.length;
  accPills.forEach((p, i) => p.classList.toggle('active', i === accIdx));
}, 2400);

const ownerStatus = document.getElementById('animOwnerStatus');
const probeViewer = document.getElementById('probeViewer');
const probeOwner = document.getElementById('probeOwner');
let ownerStep = 0;
setInterval(() => {
  if (!ownerStatus || !probeViewer || !probeOwner) return;
  ownerStep = (ownerStep + 1) % 3;
  if (ownerStep === 0) {
    ownerStatus.textContent = 'Checking access...';
    probeViewer.classList.remove('dimmed');
    probeOwner.classList.remove('matched');
  } else if (ownerStep === 1) {
    ownerStatus.textContent = 'Scoring roles...';
    probeViewer.classList.add('dimmed');
    probeOwner.classList.remove('matched');
  } else {
    ownerStatus.textContent = 'Access granted';
    probeViewer.classList.add('dimmed');
    probeOwner.classList.add('matched');
  }
}, 2000);

const SEARCH_SETS = [
  {
    query: 'design system',
    rows: [
      { title: 'Kinetix Design System', color: '#a259ff', initial: 'L', email: 'leo@kinetix.io' },
      { title: 'Orbit UI Tokens', color: '#0acf83', initial: 'S', email: 'sam@orbit.app' },
    ],
  },
  {
    query: 'sign-off v2',
    rows: [
      { title: 'Northstar Mobile App', color: '#0d99ff', initial: 'M', email: 'maya@northstar.co · Note' },
      { title: 'Atelier Brand Kit', color: '#1abcfe', initial: 'E', email: 'elena@atelier.studio' },
    ],
  },
];

const typedEl = document.getElementById('animSearchTyped');
const resultsEl = document.getElementById('animSearchResults');
let sIdx = 0;
setInterval(() => {
  if (!typedEl || !resultsEl) return;
  sIdx = (sIdx + 1) % SEARCH_SETS.length;
  const set = SEARCH_SETS[sIdx];
  resultsEl.style.opacity = '0.35';
  resultsEl.style.transform = 'translateY(4px)';
  setTimeout(() => {
    typedEl.textContent = set.query;
    resultsEl.innerHTML = set.rows
      .map(
        (r) => `
        <div class="ui-s-row">
          <div class="ui-s-left">
            <span class="ui-type-pill">FILE</span>
            <strong>${r.title}</strong>
            <span class="ui-s-owner"><span class="ui-av-xs" style="background:${r.color};">${r.initial}</span>${r.email}</span>
          </div>
        </div>
      `
      )
      .join('');
    resultsEl.style.opacity = '1';
    resultsEl.style.transform = 'translateY(0)';
  }, 200);
}, 3000);

const TRIAGE_ITEMS = [
  { author: 'Elena Vance', initial: 'E', color: '#1abcfe', badge: 'urgent', label: 'Urgent', msg: 'Increase contrast on primary CTA in dark mode', meta: 'on Kinetix · 2m ago' },
  { author: 'Lucas Meyer', initial: 'L', color: '#a259ff', badge: 'action', label: 'Action', msg: 'Add horizontal scroll behavior on mobile cards', meta: 'on Northstar · 18m ago' },
  { author: 'Claire Kim', initial: 'C', color: '#0acf83', badge: 'feedback', label: 'Feedback', msg: 'Approved! Ready for engineering handoff', meta: 'on Orbit v3 · 1h ago' },
];
let cIdx = 0;
const cCard = document.getElementById('animCommentCard');
const cBadge = document.getElementById('animCommentBadge');
const cMsg = document.getElementById('animCommentMsg');
const cOutside = document.getElementById('animCommentOutside');

setInterval(() => {
  if (!cCard || !cBadge || !cMsg || !cOutside) return;
  cIdx = (cIdx + 1) % TRIAGE_ITEMS.length;
  const item = TRIAGE_ITEMS[cIdx];
  cCard.style.opacity = '0.35';
  cOutside.style.opacity = '0.35';
  setTimeout(() => {
    cBadge.className = `ui-triage-pill ${item.badge}`;
    cBadge.textContent = item.label;
    cMsg.textContent = item.msg;
    cOutside.innerHTML = `<span class="ui-av-xs" style="background:${item.color};">${item.initial}</span><strong>${item.author}</strong><span>${item.meta}</span>`;
    cCard.style.opacity = '1';
    cOutside.style.opacity = '1';
  }, 220);
}, 3100);

const progressBar = document.getElementById('animProgressBar');
const lagBadge = document.getElementById('animLagBadge');
let syncPhase = 0;
setInterval(() => {
  if (!progressBar || !lagBadge) return;
  syncPhase = (syncPhase + 1) % 3;
  if (syncPhase === 0) {
    progressBar.style.width = '38%';
    lagBadge.textContent = 'Behind 2h';
    lagBadge.classList.remove('synced');
  } else if (syncPhase === 1) {
    progressBar.style.width = '82%';
    lagBadge.textContent = 'Syncing...';
    lagBadge.classList.remove('synced');
  } else {
    progressBar.style.width = '100%';
    lagBadge.textContent = 'Synced ✓';
    lagBadge.classList.add('synced');
  }
}, 2200);

const folderChips = document.querySelectorAll('#animFoldersStage .ui-folder-chip');
let fldIdx = 0;
setInterval(() => {
  if (!folderChips.length) return;
  fldIdx = (fldIdx + 1) % folderChips.length;
  folderChips.forEach((chip, i) => chip.classList.toggle('active', i === fldIdx));
}, 2300);

// Feedback Modal
const feedbackModal = document.getElementById('landingFeedbackModal');
const openFeedback = () => feedbackModal.classList.remove('hidden');
const closeFeedback = () => feedbackModal.classList.add('hidden');

document.getElementById('openLandingFeedbackBtn')?.addEventListener('click', openFeedback);
document.getElementById('footerFeedbackBtn')?.addEventListener('click', openFeedback);
document.getElementById('closeFeedbackModalBtn')?.addEventListener('click', closeFeedback);
feedbackModal?.addEventListener('click', (e) => {
  if (e.target === feedbackModal) closeFeedback();
});

document.getElementById('landingFeedbackForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const cat = document.getElementById('landingFeedbackCat').value;
  const title = document.getElementById('landingFeedbackTitle').value.trim();
  const body = document.getElementById('landingFeedbackBody').value.trim();
  const url = `https://github.com/arashpush/figregator/issues/new?title=${encodeURIComponent(`[${cat.toUpperCase()}] ${title}`)}&body=${encodeURIComponent(body)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  closeFeedback();
});
