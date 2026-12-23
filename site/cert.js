// DevFest Morocco 2026 — certificate renderer.
// Draws the certificate on a canvas in a 1754×1240 design space (A4 landscape),
// scaled up for print. Used by the preview, PNG and PDF exports.

export const EVENT = {
  name: 'DevFest Morocco 2026',
  date: 'December 19, 2026',
  venue: 'Mohammed VI Polytechnic University (UM6P), Ben Guerir',
};

const W = 1754, H = 1240;
const C = {
  navy: '#021854', ink: '#052256', text: '#2A3550', muted: '#6B7591', line: '#E3E7F0',
  blue: '#4285F4', red: '#EA4335', yellow: '#F9AB00', green: '#34A853',
};
const F = 'Montserrat, sans-serif';

const images = {};
function loadImage(src) {
  if (!images[src]) {
    images[src] = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }
  return images[src];
}

let fontsReady;
export function loadFonts() {
  if (!fontsReady) {
    const face = new FontFace('Montserrat', 'url(vendor/Montserrat.ttf)', { weight: '100 900' });
    document.fonts.add(face);
    fontsReady = face.load().then(() => Promise.all(
      [500, 600, 700, 800].map(w => document.fonts.load(`${w} 40px Montserrat`))
    ));
  }
  return fontsReady;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// A pill from centre point a to centre point b with radius r: the shape of the DevFest brackets.
function capsule(ctx, a, b, r, fill) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  ctx.beginPath();
  ctx.arc(a[0], a[1], r, ang + Math.PI / 2, ang - Math.PI / 2);
  ctx.arc(b[0], b[1], r, ang - Math.PI / 2, ang + Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = r * 0.07;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
}

function chevronRight(ctx, tip, len, r) {
  const dx = Math.cos(Math.PI / 5) * len, dy = Math.sin(Math.PI / 5) * len;
  capsule(ctx, [tip[0] - dx, tip[1] + dy], tip, r, C.yellow);
  capsule(ctx, [tip[0] - dx, tip[1] - dy], tip, r, C.green);
}

function spaced(ctx, text, x, y, spacing) {
  for (const ch of text) {
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + spacing;
  }
}

function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function drawQr(ctx, text, x, y, size) {
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 2, cell = size / (n + quiet * 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = C.navy;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect(x + (c + quiet) * cell, y + (r + quiet) * cell, cell + 0.4, cell + 0.4);
      }
    }
  }
}

/** Draws the certificate. Returns the QR rectangle in design units (for the PDF link). */
export async function drawCertificate(canvas, { name, id, verifyUrl }, scale = 2) {
  await loadFonts();
  const [partners, logo] = await Promise.all([
    loadImage('assets/partners.png'),
    loadImage('assets/logo-dark.svg'),
  ]);

  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textBaseline = 'alphabetic';

  // Navy frame with a faint dot grid
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 20; y < H; y += 28) for (let x = 20; x < W; x += 28) ctx.fillRect(x, y, 2, 2);

  // Partner logos strip
  const pw = 1300, ph = pw * partners.height / partners.width;
  ctx.drawImage(partners, (W - pw) / 2, (170 - ph) / 2 + 4, pw, ph);

  // White card
  const card = { x: 56, y: 170, w: W - 112, h: H - 226 };
  ctx.save();
  roundRect(ctx, card.x, card.y, card.w, card.h, 36);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.clip();

  // Brand bracket bleeding off the card edge
  chevronRight(ctx, [1650, 560], 420, 118);
  ctx.restore();

  const x0 = 150, textW = 1010;

  // Event logo
  const lw = 420;
  ctx.drawImage(logo, x0, 240, lw, lw * logo.height / logo.width);

  // Heading
  ctx.fillStyle = C.navy;
  ctx.font = `700 22px ${F}`;
  spaced(ctx, 'CERTIFICATE OF PARTICIPATION', x0, 440, 6);
  [C.blue, C.red, C.yellow, C.green].forEach((c, i) => {
    ctx.fillStyle = c;
    roundRect(ctx, x0 + i * 44, 462, 36, 8, 4);
    ctx.fill();
  });

  ctx.fillStyle = C.muted;
  ctx.font = `500 26px ${F}`;
  ctx.fillText('This certificate is proudly presented to', x0, 540);

  // Name: shrink to fit, then wrap onto two lines for very long names
  let size = 96, lines;
  for (;;) {
    ctx.font = `800 ${size}px ${F}`;
    if (ctx.measureText(name).width <= textW) { lines = [name]; break; }
    if (size <= 56) { lines = wrap(ctx, name, textW).slice(0, 2); break; }
    size -= 4;
  }
  ctx.fillStyle = C.navy;
  let y = 640;
  lines.forEach((l, i) => ctx.fillText(l, x0, y + i * size * 1.05));
  y += (lines.length - 1) * size * 1.05;

  ctx.fillStyle = C.line;
  ctx.fillRect(x0, y + 34, textW, 2);

  // Body
  ctx.fillStyle = C.text;
  ctx.font = `500 24px ${F}`;
  const body = `for taking part in ${EVENT.name}, held on Saturday, ${EVENT.date} at ${EVENT.venue}: a day of talks, hands-on workshops and networking on AI, Gemini, Android, Cloud and the Web.`;
  y += 100;
  for (const l of wrap(ctx, body, textW)) { ctx.fillText(l, x0, y); y += 38; }

  // Tagline in brand colours
  y += 26;
  ctx.font = `700 24px ${F}`;
  let tx = x0;
  for (const [t, c] of [['One Community. ', C.blue], ['One Festival. ', C.red], ['A World of Innovation.', C.green]]) {
    ctx.fillStyle = c;
    ctx.fillText(t, tx, y);
    tx += ctx.measureText(t).width;
  }

  // Footer: organizers (left), verification (right)
  let fy = 1018;
  for (const [label, names] of [
    ['ORGANIZED BY', 'GDG Marrakech  ·  GDG Casablanca  ·  GDG Agadir'],
    ['CO-ORGANIZED BY', 'UM6P Student Organizations, Leadership & Engagement  ·  NEXORI'],
  ]) {
    ctx.fillStyle = C.muted;
    ctx.font = `600 15px ${F}`;
    spaced(ctx, label, x0, fy, 2.5);
    ctx.fillStyle = C.navy;
    ctx.font = `700 21px ${F}`;
    ctx.fillText(names, x0, fy + 34);
    fy += 76;
  }

  const qs = 150, qx = card.x + card.w - qs - 50, qy = card.y + card.h - qs - 40;
  drawQr(ctx, verifyUrl, qx, qy, qs);
  ctx.textAlign = 'right';
  const rx = qx - 22;
  ctx.fillStyle = C.muted;
  ctx.font = `600 15px ${F}`;
  ctx.fillText('CERTIFICATE ID', rx, qy + 44);
  ctx.fillStyle = C.navy;
  ctx.font = `800 24px ${F}`;
  ctx.fillText(id, rx, qy + 76);
  ctx.fillStyle = C.muted;
  ctx.font = `500 16px ${F}`;
  ctx.fillText('Scan to verify authenticity', rx, qy + 104);
  ctx.fillText(`Issued ${EVENT.date}`, rx, qy + 128);
  ctx.textAlign = 'left';

  return { x: qx, y: qy, w: qs, h: qs, W, H };
}
