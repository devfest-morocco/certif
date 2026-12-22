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

export function verifyUrl(id) {
  return new URL(`verify.html?id=${encodeURIComponent(id)}`, location.href).href;
}
