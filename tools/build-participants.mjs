#!/usr/bin/env node
// Build site/data/participants.json from the attendee CSV export (gdg.community.dev / Bevy, Google Forms, Excel...).
//
//   node tools/build-participants.mjs attendees.csv [--checked-in-only]
//
// Each participant gets a stable certificate ID derived from their email + a private salt
// (tools/.salt, created on first run, never published). The public JSON only holds
// sha256(email), the ID and the name, so emails are not exposed and IDs cannot be forged.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const csvPath = args.find(a => !a.startsWith('--'));
const checkedInOnly = args.includes('--checked-in-only');
if (!csvPath) {
  console.error('Usage: node tools/build-participants.mjs attendees.csv [--checked-in-only]');
  process.exit(1);
}

const saltPath = join(here, '.salt');
if (!existsSync(saltPath)) writeFileSync(saltPath, randomBytes(24).toString('hex'));
const salt = readFileSync(saltPath, 'utf8').trim();

function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(f => f.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(f => f.trim())) rows.push(row);
  return rows;
}

const rows = parseCsv(readFileSync(csvPath, 'utf8'));
const header = rows.shift().map(h => h.trim().toLowerCase());
const col = (...tests) => header.findIndex(h => tests.some(t => t(h)));

const iEmail = col(h => h === 'email', h => h.includes('email'), h => h.includes('e-mail'));
const iFirst = col(h => h === 'first name', h => h === 'firstname', h => h === 'prénom', h => h === 'prenom');
const iLast = col(h => h === 'last name', h => h === 'lastname', h => h === 'nom');
const iFull = col(h => h === 'name', h => h === 'full name', h => h === 'nom complet', h => h.includes('full name'));
const iChecked = col(h => h.includes('checked in'), h => h.includes('check-in'), h => h.includes('checkin'), h => h === 'attended');

if (iEmail < 0 || (iFull < 0 && iFirst < 0)) {
  console.error('Could not find email / name columns. Headers found:\n  ' + header.join(' | '));
  process.exit(1);
}
if (checkedInOnly && iChecked < 0) {
  console.error('--checked-in-only given but no check-in column found. Headers:\n  ' + header.join(' | '));
  process.exit(1);
}

const tidy = s => (s || '').trim().replace(/\s+/g, ' ');
const titleCase = s => s.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase());
// Bevy exports a check-in date instead of yes/no: any non-empty value that isn't a "no" counts.
const isYes = s => !!tidy(s) && !/^(no|false|0|non|not checked in)$/i.test(tidy(s));
const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const seen = new Map();
let skipped = 0;
for (const r of rows) {
  const email = tidy(r[iEmail]).toLowerCase();
  if (!email.includes('@')) { skipped++; continue; }
  if (checkedInOnly && !isYes(r[iChecked])) { skipped++; continue; }
  let name = iFull >= 0 && tidy(r[iFull]) ? tidy(r[iFull]) : tidy(`${tidy(r[iFirst])} ${iLast >= 0 ? tidy(r[iLast]) : ''}`);
  if (!name) { skipped++; continue; }
  if (name === name.toUpperCase() || name === name.toLowerCase()) name = titleCase(name);

  const digest = createHash('sha256').update(salt + ':' + email).digest();
  let id = '';
  for (let i = 0; i < 8; i++) id += ID_ALPHABET[digest[i] % ID_ALPHABET.length];
  seen.set(email, {
    id: `DFM26-${id.slice(0, 4)}-${id.slice(4)}`,
    h: createHash('sha256').update(email).digest('hex'),
    n: name,
  });
}

const out = join(here, '..', 'site', 'data', 'participants.json');
writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), participants: [...seen.values()] }));
console.log(`✔ ${seen.size} participants written to ${out}${skipped ? ` (${skipped} rows skipped)` : ''}`);
