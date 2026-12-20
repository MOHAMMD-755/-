import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;

const DATA_DIR = path.resolve(__dirname, '.data');
const AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const TRIPS_FILE = path.resolve(DATA_DIR, 'trips.json');
const IMAGES_DIR = path.resolve(DATA_DIR, 'trip-images');

interface PublicTripRecord {
  id: string;
  title: string;
  destination: string;
  hotelName: string;
  date: string;
  description: string;
  price: string;
  imageUrl: string;
  capacityMode: 'limited' | 'unlimited';
  maxPassengers: number;
  hasMeals: boolean;
  mealsNote: string;
  secondCity: string;
  secondCityNote: string;
  busCapacity: number;
  roomCapacity: number;
  takenSeats: number[];
  maleCount: number;
  femaleCount: number;
  isOpen: boolean;
}

interface StoredTripsPayload {
  trips: PublicTripRecord[];
  organizerPhone: string;
  updatedAt: number;
}

interface StoredAdminHash {
  salt: string;
  hash: string;
  updatedAt: number;
}

interface SessionRecord {
  expiresAt: number;
}

// Active server-side sessions held in memory (Bearer token -> expiry)
const sessions = new Map<string, SessionRecord>();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Lightweight in-memory rate limit for login/claim attempts per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX = 12;

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function hashPasscode(passcode: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, Buffer.from(salt, 'hex'), 64).toString('hex');
  return { salt, hash: derived };
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bHash = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function getEnvPasscode(): string {
  const raw = process.env.ADMIN_PASSCODE;
  return typeof raw === 'string' ? raw.trim() : '';
}

function readStoredHash(): StoredAdminHash | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminHash>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredHash(record: StoredAdminHash): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = path.resolve(DATA_DIR, `admin-auth.${crypto.randomBytes(6).toString('hex')}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(record), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, AUTH_FILE);
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const rec = sessions.get(token);
  if (!rec) return false;
  if (rec.expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function issueSession(): string {
  const now = Date.now();
  for (const [k, v] of sessions.entries()) {
    if (v.expiresAt <= now) sessions.delete(k);
  }
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, { expiresAt: now + SESSION_TTL_MS });
  return token;
}

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/trip-images/')) {
    return /^\/api\/trip-images\/[a-f0-9]{16,32}\.(jpg|png|webp)$/.test(trimmed) ? trimmed : '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 1000);
    }
    return '';
  } catch {
    return '';
  }
}

function sanitizeTripRecord(raw: unknown): PublicTripRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64) : '';
  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 120) : '';
  if (!id || !title) return null;

  const busCapacity = Math.max(1, Math.min(120, Math.floor(Number(r.busCapacity) || 49)));
  const roomCapacity = Math.max(1, Math.min(30, Math.floor(Number(r.roomCapacity) || 4)));
  const capacityMode: 'limited' | 'unlimited' =
    r.capacityMode === 'unlimited' ? 'unlimited' : 'limited';
  const maxPassengers = Math.max(
    1,
    Math.min(5000, Math.floor(Number(r.maxPassengers) || busCapacity))
  );
  const takenSeats = Array.isArray(r.takenSeats)
    ? Array.from(
        new Set(
          r.takenSeats
            .map((n) => Math.floor(Number(n)))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= busCapacity)
        )
      ).sort((a, b) => a - b)
    : [];

  return {
    id,
    title,
    destination: typeof r.destination === 'string' ? r.destination.trim().slice(0, 120) : '',
    hotelName: typeof r.hotelName === 'string' ? r.hotelName.trim().slice(0, 120) : '',
    date: typeof r.date === 'string' ? r.date.trim().slice(0, 32) : '',
    description: typeof r.description === 'string' ? r.description.trim().slice(0, 500) : '',
    price: typeof r.price === 'string' ? r.price.trim().slice(0, 60) : '',
    imageUrl: sanitizeImageUrl(r.imageUrl),
    capacityMode,
    maxPassengers,
    hasMeals: Boolean(r.hasMeals),
    mealsNote: typeof r.mealsNote === 'string' ? r.mealsNote.trim().slice(0, 120) : '',
    secondCity: typeof r.secondCity === 'string' ? r.secondCity.trim().slice(0, 120) : '',
    secondCityNote:
      typeof r.secondCityNote === 'string' ? r.secondCityNote.trim().slice(0, 120) : '',
    busCapacity,
    roomCapacity,
    takenSeats,
    maleCount: Math.max(0, Math.min(busCapacity, Math.floor(Number(r.maleCount) || 0))),
    femaleCount: Math.max(0, Math.min(busCapacity, Math.floor(Number(r.femaleCount) || 0))),
    isOpen: r.isOpen !== false,
  };
}

function readStoredTrips(): StoredTripsPayload {
  try {
    if (!fs.existsSync(TRIPS_FILE)) {
      return { trips: [], organizerPhone: '', updatedAt: 0 };
    }
    const raw = fs.readFileSync(TRIPS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredTripsPayload>;
    const trips = Array.isArray(parsed.trips)
      ? parsed.trips.map(sanitizeTripRecord).filter((t): t is PublicTripRecord => t !== null)
      : [];
    const organizerPhone =
      typeof parsed.organizerPhone === 'string'
        ? parsed.organizerPhone.replace(/[^\d+]/g, '').slice(0, 20)
        : '';
    return {
      trips,
      organizerPhone,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { trips: [], organizerPhone: '', updatedAt: 0 };
  }
}

function writeStoredTrips(payload: StoredTripsPayload): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = path.resolve(DATA_DIR, `trips.${crypto.randomBytes(6).toString('hex')}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, TRIPS_FILE);
}

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'يلزم دخول المنظم لتنفيذ هذا الإجراء.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Minimal security headers compatible with AI Studio preview iframe
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/admin/status', (req, res) => {
    const envPasscode = getEnvPasscode();
    const stored = readStoredHash();
    const configured = envPasscode.length > 0 || stored !== null;
    const token = extractBearerToken(req);
    res.json({
      configured,
      needsSetup: !configured,
      authenticated: isTokenValid(token),
      usesEnvSecret: envPasscode.length > 0,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    if (envPasscode.length > 0 || readStoredHash() !== null) {
      res.status(409).json({ error: 'تم إعداد كلمة المرور مسبقاً.' });
      return;
    }

    const body = req.body as { passcode?: unknown } | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.' });
      return;
    }

    const { salt, hash } = hashPasscode(passcode);
    writeStoredHash({ salt, hash, updatedAt: Date.now() });

    const token = issueSession();
    res.status(201).json({ token, configured: true, authenticated: true });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.' });
      return;
    }

    const body = req.body as { passcode?: unknown } | undefined;
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length === 0 || passcode.length > 128) {
      res.status(400).json({ error: 'أدخل كلمة المرور.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    let valid = false;

    if (envPasscode.length > 0) {
      // Configured ADMIN_PASSCODE secret always overrides any claimed local fallback hash
      valid = timingSafeStringEqual(passcode, envPasscode);
    } else {
      const stored = readStoredHash();
      if (!stored) {
        res.status(409).json({ error: 'لم يتم إعداد كلمة مرور المنظم بعد.', needsSetup: true });
        return;
      }
      const candidate = hashPasscode(passcode, stored.salt);
      valid = timingSafeHexEqual(candidate.hash, stored.hash);
    }

    if (!valid) {
      res.status(401).json({ error: 'كلمة المرور غير صحيحة.' });
      return;
    }

    const token = issueSession();
    res.json({ token, authenticated: true });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) sessions.delete(token);
    res.json({ authenticated: false });
  });

  // Public read-only catalog of open trips (contains zero passenger PII)
  app.get('/api/trips', (_req, res) => {
    const stored = readStoredTrips();
    res.json({
      trips: stored.trips.filter((t) => t.isOpen),
      organizerPhone: stored.organizerPhone,
      updatedAt: stored.updatedAt,
    });
  });

  // Admin-only full trips list (including closed trips)
  app.get('/api/admin/trips', requireAdmin, (_req, res) => {
    const stored = readStoredTrips();
    res.json(stored);
  });

  // Admin-only save trips catalog + organizer WhatsApp phone
  app.put('/api/trips', requireAdmin, (req, res) => {
    const body = req.body as { trips?: unknown; organizerPhone?: unknown } | undefined;
    if (!body || !Array.isArray(body.trips)) {
      res.status(400).json({ error: 'بيانات الرحلات غير صالحة.' });
      return;
    }

    const sanitizedTrips = body.trips
      .slice(0, 50)
      .map(sanitizeTripRecord)
      .filter((t): t is PublicTripRecord => t !== null);

    const organizerPhone =
      typeof body.organizerPhone === 'string'
        ? body.organizerPhone.replace(/[^\d+]/g, '').slice(0, 20)
        : '';

    const payload: StoredTripsPayload = {
      trips: sanitizedTrips,
      organizerPhone,
      updatedAt: Date.now(),
    };
    writeStoredTrips(payload);
    res.json(payload);
  });

  // Admin-only safe cover image upload (JPEG/PNG/WebP only, max ~1.2MB decoded)
  app.post('/api/trips/image', requireAdmin, (req, res) => {
    const body = req.body as { dataUrl?: unknown } | undefined;
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const match = dataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'صيغة الصورة غير مدعومة. اختر JPG أو PNG أو WebP.' });
      return;
    }

    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 1_200_000) {
      res.status(400).json({ error: 'حجم الصورة كبير جداً. اختر صورة أصغر.' });
      return;
    }

    fs.mkdirSync(IMAGES_DIR, { recursive: true });
    const filename = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
    const targetPath = path.resolve(IMAGES_DIR, filename);
    if (!targetPath.startsWith(IMAGES_DIR + path.sep)) {
      res.status(400).json({ error: 'مسار غير صالح.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer, { mode: 0o644 });
    res.status(201).json({ imageUrl: `/api/trip-images/${filename}` });
  });

  // Serve uploaded trip cover images safely with strict filename allowlist and boundary check
  app.get('/api/trip-images/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-f0-9]{16,32}\.(jpg|png|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const targetPath = path.resolve(IMAGES_DIR, filename);
    if (!targetPath.startsWith(IMAGES_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

void startServer();
