// capture.js — grabs clean, high-res screenshots of the app's pages for the
// project book. Starts the dev server (frontend + backend) if they aren't
// already running, logs in as a throwaway learner (and a throwaway admin,
// for the admin dashboard), then visits each route and saves a PNG.
//
// Usage:
//   npm install          (first time only — installs Playwright)
//   npx playwright install chromium   (first time only — browser binary)
//   npm run shoot
//
// Output: Lang-Portal/scripts/screenshots/screenshots/*.png

const { chromium, request } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const FRONTEND_DIR = path.resolve(__dirname, '..', '..', 'frontend');
const BACKEND_DIR = path.resolve(__dirname, '..', '..', 'backend-flask');
const OUT_DIR = path.resolve(__dirname, 'screenshots');

const FRONTEND_URL = 'http://localhost:5173';
const BACKEND_HEALTH_URL = 'http://localhost:5000/api/health';

const VIEWPORT = { width: 1920, height: 1080 };
const DEVICE_SCALE_FACTOR = 2; // 2x renders at effective 3840x2160 — crisp when printed

// Throwaway accounts created just for these screenshots (safe to leave in a
// local dev DB; harmless if this script runs again, since register just
// fails quietly for the learner if the email already exists — we generate a
// fresh one each run instead).
const ADMIN_EMAIL = 'screenshot-admin@example.com';
const ADMIN_PASSWORD = 'ScreenshotAdmin123';

// Each entry: { name, path, admin (optional), waitFor (optional selector or
// function) }. `waitFor` lets a specific page assert its async content has
// rendered before the screenshot is taken, instead of a blind timeout.
const PAGES = [
  { name: 'home', path: '/', public: true, waitFor: 'text=শুদ্ধ ও প্রমিত বাংলা শিখুন' },
  { name: 'dashboard', path: '/dashboard', waitFor: 'text=ইউনিট অগ্রগতি' },
  { name: 'ai-chat', path: '/ai-chat', waitFor: 'text=/Online|Offline/' },
  { name: 'flashcards', path: '/flashcards', waitFor: '.text-4xl.font-bold.text-teal-800' },
  { name: 'pronunciation', path: '/pronunciation', waitFor: 'text=বা এই শব্দগুলো চেষ্টা করুন:' },
  { name: 'sentence-builder', path: '/sentence-builder', waitFor: 'text=বাংলায় একটি বাক্য লিখুন' },
  { name: 'settings', path: '/settings', waitFor: 'text=ডেটা ব্যবস্থাপনা' },
  { name: 'admin-dashboard', path: '/admin/dashboard', admin: true, waitFor: 'text=ব্যবহারকারী তালিকা' },
];

function waitForHttp(url, { timeoutMs = 60000, intervalMs = 500 } = {}) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    const tick = async () => {
      try {
        const res = await fetch(url);
        if (res.ok || res.status < 500) return resolve();
      } catch {
        // not up yet
      }
      if (Date.now() > deadline) {
        return reject(new Error(`Timed out waiting for ${url}`));
      }
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

async function isUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

function spawnServer(cmd, args, cwd, label) {
  const child = spawn(cmd, args, {
    cwd,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', (d) => process.stdout.write(`[${label}] ${d}`));
  child.stderr.on('data', (d) => process.stderr.write(`[${label}] ${d}`));
  return child;
}

async function ensureServersRunning() {
  const spawned = [];

  const backendUp = await isUp(BACKEND_HEALTH_URL);
  if (!backendUp) {
    console.log('Backend not running — starting `python app.py`...');
    spawned.push(spawnServer('python', ['app.py'], BACKEND_DIR, 'backend'));
    await waitForHttp(BACKEND_HEALTH_URL);
    console.log('Backend is up.');
  } else {
    console.log('Backend already running.');
  }

  const frontendUp = await isUp(FRONTEND_URL);
  if (!frontendUp) {
    console.log('Frontend not running — starting `npm run dev`...');
    spawned.push(spawnServer('npm', ['run', 'dev'], FRONTEND_DIR, 'frontend'));
    await waitForHttp(FRONTEND_URL);
    console.log('Frontend is up.');
  } else {
    console.log('Frontend already running.');
  }

  return spawned;
}

async function ensureScreenshotAdmin() {
  // Bootstrap-on-demand: if this admin account doesn't exist yet in the
  // local dev DB, create it directly via sqlite3 (same password-hash
  // mechanism the app itself uses) so admin-login works below. Skipped
  // entirely if the account is already there from a previous run.
  const { execFileSync } = require('child_process');
  const script = `
import sqlite3
from werkzeug.security import generate_password_hash
conn = sqlite3.connect('words.db')
cur = conn.cursor()
cur.execute("SELECT id FROM users WHERE email = ?", ("${ADMIN_EMAIL}",))
if not cur.fetchone():
    cur.execute(
        "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
        ("Screenshot Admin", "${ADMIN_EMAIL}", generate_password_hash("${ADMIN_PASSWORD}")),
    )
    conn.commit()
    print("created")
else:
    print("exists")
conn.close()
`;
  const result = execFileSync('python', ['-c', script], { cwd: BACKEND_DIR, encoding: 'utf-8' });
  console.log(`Screenshot admin account: ${result.trim()}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const spawnedServers = await ensureServersRunning();
  await ensureScreenshotAdmin();

  const browser = await chromium.launch();

  // Two separate contexts: `publicContext` has no auth cookies at all, so
  // public pages render exactly as a fresh visitor would see them (e.g.
  // HomePage's CTA reads "আজই শুরু করুন" instead of "স্বাগতম, <name>!").
  // `authContext` carries the logged-in session for everything else.
  const publicContext = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });
  const authContext = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  });

  // Log in as a throwaway learner via a plain API request — this sets the
  // httpOnly refresh-token cookie, exactly like a real signup would, so
  // every protected route below renders as a logged-in learner without
  // driving the signup form through the UI.
  const api = await request.newContext({ baseURL: FRONTEND_URL });
  const learnerEmail = `screenshot-learner-${Date.now()}@example.com`;
  const registerResp = await api.post('/api/auth/register', {
    data: {
      name: 'Screenshot Learner',
      email: learnerEmail,
      password: 'ScreenshotLearner123',
      goal: 'general',
    },
  });
  if (!registerResp.ok()) {
    throw new Error(`Learner registration failed: ${registerResp.status()} ${await registerResp.text()}`);
  }
  // Playwright's request contexts don't share cookies with a browser context
  // by default — copy the Set-Cookie result over explicitly.
  const learnerState = await api.storageState();
  await authContext.addCookies(learnerState.cookies);

  const publicPage = await publicContext.newPage();
  const authPage = await authContext.newPage();
  const saved = [];

  for (const entry of PAGES) {
    const page = entry.public ? publicPage : authPage;

    if (entry.admin) {
      // Switch the session to the admin account for the admin-only route.
      // This overwrites the learner's refresh-token cookie (same name/path)
      // in the API request context, which is fine since admin pages are
      // captured last — every earlier learner screenshot is already saved.
      const adminLoginResp = await api.post('/api/auth/admin-login', {
        data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
      });
      if (!adminLoginResp.ok()) {
        console.error(`Admin login failed, skipping ${entry.name}: ${adminLoginResp.status()}`);
        continue;
      }
      const adminState = await api.storageState();
      await authContext.addCookies(adminState.cookies);
    }

    const url = `${FRONTEND_URL}${entry.path}`;
    console.log(`Navigating to ${url} ...`);
    await page.goto(url, { waitUntil: 'networkidle' });

    if (entry.waitFor) {
      await page.waitForSelector(entry.waitFor, { timeout: 15000 }).catch((err) => {
        console.warn(`  (waitFor "${entry.waitFor}" did not appear in time: ${err.message})`);
      });
    }
    // Let any final async renders (fonts, chart animations, etc.) settle.
    await page.waitForTimeout(800);

    const filePath = path.join(OUT_DIR, `${entry.name}.png`);
    await page.screenshot({ path: filePath, fullPage: false });
    saved.push(filePath);
    console.log(`  saved ${filePath}`);
  }

  await publicContext.close();
  await authContext.close();
  await browser.close();
  await api.dispose();

  console.log('\nAll screenshots captured:');
  for (const p of saved) console.log(' -', p);

  for (const child of spawnedServers) {
    child.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
