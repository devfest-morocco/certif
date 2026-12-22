import { drawCertificate, loadFonts, EVENT } from './cert.js';
import { findByEmail, loadParticipants, verifyUrl } from './data.js';

const $ = s => document.querySelector(s);
const form = $('#claim'), result = $('#result'), errorBox = $('#error'), go = $('#go');
const canvas = $('#cert');
let current;

loadFonts();
loadParticipants().catch(() => {});

// Letters only, no accents/case, so "Salma el-amrani" matches "SALMA EL AMRANI".
const tokens = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .split(/[^a-z؀-ۿ]+/).filter(t => t.length > 1);

function showError(text) {
  errorBox.textContent = text;
  errorBox.hidden = !text;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const typed = $('#name').value.trim().replace(/\s+/g, ' ');
  const email = $('#email').value.trim();
  showError('');
  if (typed.length < 3) return showError('Please enter your full name.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return showError('Please enter a valid email address.');

  go.disabled = true;
  go.textContent = 'Looking you up…';
  try {
    const p = await findByEmail(email);
    if (!p) {
      return showError("We couldn't find this email in the DevFest Morocco 2026 attendee list. Use the email you registered with on gdg.community.dev, or contact the organizers.");
    }
    // The typed spelling is kept when it plausibly refers to the registered person;
    // otherwise the registered name is used, so a certificate can't be issued to someone else.
    const registered = tokens(p.n);
    const matches = tokens(typed).some(t => registered.includes(t));
    let name = matches ? typed : p.n;
    if (name === name.toLowerCase() || name === name.toUpperCase()) {
      name = name.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase());
    }
    const note = $('#note');
    note.hidden = matches;
    note.textContent = matches ? '' : `The name you typed doesn't match your registration, so we used the registered name "${p.n}". If it's wrong, contact the organizers.`;

    current = { name, id: p.id, verifyUrl: verifyUrl(p.id) };
    current.qr = await drawCertificate(canvas, current, 2);

    $('#hello').textContent = `Congratulations, ${name.split(' ')[0]}!`;
    $('#verifyLink').href = current.verifyUrl;
    $('#linkedin').href = 'https://www.linkedin.com/profile/add?' + new URLSearchParams({
      startTask: 'CERTIFICATION_NAME',
      name: `${EVENT.name}: Certificate of Participation`,
      organizationName: 'GDG Marrakech',
      issueYear: '2026',
      issueMonth: '12',
      certUrl: current.verifyUrl,
      certId: current.id,
    });

    form.hidden = true;
    result.hidden = false;
    canvas.style.animation = 'none';
    canvas.offsetHeight;
    canvas.style.animation = '';
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    confetti();
  } catch (err) {
    console.error(err);
    showError('Something went wrong while loading the attendee list. Please refresh and try again.');
  } finally {
    go.disabled = false;
    go.textContent = 'Generate my certificate';
  }
});

const fileName = ext => `DevFest-Morocco-2026-Certificate-${current.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.${ext}`;

function download(href, name) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

$('#png').addEventListener('click', () => {
  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    download(url, fileName('png'));
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
});

$('#pdf').addEventListener('click', () => {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
  pdf.setProperties({ title: `${EVENT.name} · Certificate · ${current.name}`, subject: current.id, author: 'DevFest Morocco' });
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pw, ph);
  const { x, y, w, h, W, H } = current.qr;
  pdf.link(x / W * pw, y / H * ph, w / W * pw, h / H * ph, { url: current.verifyUrl });
  pdf.save(fileName('pdf'));
});

$('#again').addEventListener('click', () => {
  result.hidden = true;
  form.hidden = false;
  form.reset();
  $('#name').focus();
});

// Confetti in the four brand colours
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#confetti'), ctx = c.getContext('2d');
  c.width = innerWidth * devicePixelRatio;
  c.height = innerHeight * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);
  const colors = ['#4285F4', '#EA4335', '#F9AB00', '#34A853'];
  const bits = Array.from({ length: 160 }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35,
    vx: (Math.random() - .5) * 16, vy: -Math.random() * 16 - 4,
    w: 14 + Math.random() * 10, h: 6 + Math.random() * 3,
    r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
    color: colors[Math.floor(Math.random() * 4)],
  }));
  const start = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += .35; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, b.h / 2);
      ctx.fill();
      ctx.restore();
    }
    if (t - start < 3500) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(start);
}
