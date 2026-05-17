#!/usr/bin/env node
/*
 * release.js — bump version, sync app.json + package.json + ChangelogModal,
 * commit, and tag.
 *
 * Usage:
 *   node scripts/release.js patch          # 1.0.0 → 1.0.1
 *   node scripts/release.js minor          # 1.0.1 → 1.1.0
 *   node scripts/release.js major          # 1.1.0 → 2.0.0
 *   node scripts/release.js set 1.2.3      # explicit
 *
 * After this runs you still need to:
 *   - Edit CHANGELOG.md to fill in what shipped
 *   - Edit src/components/ChangelogModal.tsx ENTRIES to update the in-app
 *     "What's New" cards (the CHANGELOG_VERSION constant is auto-bumped)
 *   - eas update --channel preview (or production) for OTA
 *   - eas build --profile preview (or production) for a fresh binary
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const APP_JSON = path.join(ROOT, 'app.json');
const PKG_JSON = path.join(ROOT, 'package.json');
const CHANGELOG_MODAL = path.join(ROOT, 'src/components/ChangelogModal.tsx');

function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function writeJson(p, o) { fs.writeFileSync(p, JSON.stringify(o, null, 2) + '\n'); }

function bump(v, kind) {
  const [maj, min, pat] = v.split('.').map(Number);
  if (kind === 'patch') return `${maj}.${min}.${pat + 1}`;
  if (kind === 'minor') return `${maj}.${min + 1}.0`;
  if (kind === 'major') return `${maj + 1}.0.0`;
  throw new Error(`unknown bump: ${kind}`);
}

function main() {
  const mode = process.argv[2];
  if (!['patch', 'minor', 'major', 'set'].includes(mode)) {
    console.error('Usage: release.js <patch|minor|major|set [version]>');
    process.exit(1);
  }

  const app = readJson(APP_JSON);
  const pkg = readJson(PKG_JSON);
  const current = app.expo.version;

  const next = mode === 'set' ? process.argv[3] : bump(current, mode);
  if (!/^\d+\.\d+\.\d+$/.test(next)) {
    console.error(`Invalid version: ${next}`);
    process.exit(1);
  }

  // 1) app.json — bump version + Android versionCode
  app.expo.version = next;
  if (app.expo.android) {
    app.expo.android.versionCode = (app.expo.android.versionCode || 0) + 1;
  }
  writeJson(APP_JSON, app);

  // 2) package.json
  pkg.version = next;
  writeJson(PKG_JSON, pkg);

  // 3) ChangelogModal — bump CHANGELOG_VERSION so the in-app card re-opens
  let src = fs.readFileSync(CHANGELOG_MODAL, 'utf8');
  const verMajorMinor = next.split('.').slice(0, 2).join('.');
  src = src.replace(/const CHANGELOG_VERSION = '[^']+';/, `const CHANGELOG_VERSION = '${verMajorMinor}';`);
  fs.writeFileSync(CHANGELOG_MODAL, src);

  console.log(`\n  ${current} → ${next}`);
  console.log(`  app.json, package.json, ChangelogModal.tsx all updated.`);
  console.log(`  Android versionCode: ${app.expo.android.versionCode}`);
  console.log(`\nNext:`);
  console.log(`  1. Edit CHANGELOG.md — fill in what shipped`);
  console.log(`  2. Edit src/components/ChangelogModal.tsx ENTRIES — refresh the in-app cards`);
  console.log(`  3. git commit -am "release: v${next}" && git tag v${next}`);
  console.log(`  4. eas update --channel production --message "v${next}"  # for OTA`);
  console.log(`  5. eas build --profile production --platform android      # for a new binary\n`);
}

main();
