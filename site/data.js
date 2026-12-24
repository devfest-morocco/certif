// Participant list lookups (data/participants.json is built by tools/build-participants.mjs).

let list;
export function loadParticipants() {
  if (!list) {
    list = fetch('data/participants.json', { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error('Participant list unavailable'); return r.json(); })
      .then(d => d.participants);
  }
  return list;
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function findByEmail(email) {
  const h = await sha256(email.trim().toLowerCase());
  return (await loadParticipants()).find(p => p.h === h);
}

export async function findById(id) {
  const norm = id.trim().toUpperCase();
  return (await loadParticipants()).find(p => p.id === norm);
}

// IDs for people who are not in the attendee list: the first half comes from the
// email, the second half ties the ID to the name printed on the certificate.
const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = hex => [...hex.slice(0, 8).matchAll(/../g)].map(([b]) => ID_ALPHABET[parseInt(b, 16) % 32]).join('');
const nameCode = async (head, name) => code(await sha256(`DFM26|${head}|${name.trim().replace(/\s+/g, ' ')}`));

export async function guestId(email, name) {
  const head = code(await sha256(email.trim().toLowerCase()));
  return `DFM26-${head}-${await nameCode(head, name)}`;
}

export async function isGuestId(id, name) {
  const m = /^DFM26-([A-Z2-9]{4})-([A-Z2-9]{4})$/.exec(id.trim().toUpperCase());
  return !!(m && name && m[2] === await nameCode(m[1], name));
}

export function verifyUrl(id, name) {
  const q = new URLSearchParams({ id });
  if (name) q.set('n', name);
  return new URL(`verify.html?${q}`, location.href).href;
}
