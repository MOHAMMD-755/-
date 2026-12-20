import crypto from 'node:crypto';
import type { Config, Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import { asc, eq, lt, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { adminAuth, adminSessions, organizerSettings, rateLimits, trips } from '../../db/schema.js';

// Backend for the organizer dashboard and visitor registration page.
// Replaces the Express server (server.ts), which does not run on Netlify.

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

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX = 12;
const IMAGE_NAME_RE = /^[a-f0-9]{16,32}\.(jpg|png|webp)$/;

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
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
  const raw = Netlify.env.get('ADMIN_PASSCODE');
  return typeof raw === 'string' ? raw.trim() : '';
}

async function readStoredHash(): Promise<{ salt: string; hash: string } | null> {
  const rows = await db.select().from(adminAuth).where(eq(adminAuth.id, 1)).limit(1);
  return rows[0] ? { salt: rows[0].salt, hash: rows[0].hash } : null;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function isTokenValid(token: string | null): Promise<boolean> {
  if (!token) return false;
  const rows = await db
    .select()
    .from(adminSessions)
    .where(eq(adminSessions.tokenHash, sha256Hex(token)))
    .limit(1);
  const rec = rows[0];
  if (!rec) return false;
  if (rec.expiresAt <= Date.now()) {
    await db.delete(adminSessions).where(eq(adminSessions.tokenHash, rec.tokenHash));
    return false;
  }
  return true;
}

async function issueSession(): Promise<string> {
  const now = Date.now();
  await db.delete(adminSessions).where(lt(adminSessions.expiresAt, now));
  const token = crypto.randomBytes(32).toString('base64url');
  await db.insert(adminSessions).values({ tokenHash: sha256Hex(token), expiresAt: now + SESSION_TTL_MS });
  return token;
}

async function checkRateLimit(ip: string): Promise<boolean> {
  const now = Date.now();
  const resetAt = now + RATE_LIMIT_WINDOW_MS;
  const rows = await db
    .insert(rateLimits)
    .values({ ip, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.ip,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN ${resetAt} ELSE ${rateLimits.resetAt} END`,
      },
    })
    .returning({ count: rateLimits.count });
  return (rows[0]?.count ?? 1) <= RATE_LIMIT_MAX;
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
  const capacityMode: 'limited' | 'unlimited' = r.capacityMode === 'unlimited' ? 'unlimited' : 'limited';
  const maxPassengers = Math.max(1, Math.min(5000, Math.floor(Number(r.maxPassengers) || busCapacity)));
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
    secondCityNote: typeof r.secondCityNote === 'string' ? r.secondCityNote.trim().slice(0, 120) : '',
    busCapacity,
    roomCapacity,
    takenSeats,
    maleCount: Math.max(0, Math.min(busCapacity, Math.floor(Number(r.maleCount) || 0))),
    femaleCount: Math.max(0, Math.min(busCapacity, Math.floor(Number(r.femaleCount) || 0))),
    isOpen: r.isOpen !== false,
  };
}

function sanitizePhone(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/[^\d+]/g, '').slice(0, 20) : '';
}

async function readStoredTrips(): Promise<StoredTripsPayload> {
  const [tripRows, settingsRows] = await Promise.all([
    db.select().from(trips).orderBy(asc(trips.position)),
    db.select().from(organizerSettings).where(eq(organizerSettings.id, 1)).limit(1),
  ]);
  const list = tripRows
    .map((row) => sanitizeTripRecord(row.data))
    .filter((t): t is PublicTripRecord => t !== null);
  return {
    trips: list,
    organizerPhone: settingsRows[0]?.organizerPhone ?? '',
    updatedAt: settingsRows[0]?.updatedAt ?? 0,
  };
}

async function readJsonBody<T>(req: Request): Promise<T | undefined> {
  try {
    return (await req.json()) as T;
  } catch {
    return undefined;
  }
}

const unauthorized = () => json({ error: 'يلزم دخول المنظم لتنفيذ هذا الإجراء.' }, 401);
const tooMany = () => json({ error: 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.' }, 429);

export default async (req: Request, context: Context): Promise<Response> => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const ip = context.ip || 'unknown';

  try {
    // ---- Organizer auth ----
    if (route === '/api/admin/status' && method === 'GET') {
      const envPasscode = getEnvPasscode();
      const configured = envPasscode.length > 0 || (await readStoredHash()) !== null;
      return json({
        configured,
        needsSetup: !configured,
        authenticated: await isTokenValid(extractBearerToken(req)),
        usesEnvSecret: envPasscode.length > 0,
      });
    }

    if (route === '/api/admin/claim' && method === 'POST') {
      if (!(await checkRateLimit(ip))) return tooMany();
      if (getEnvPasscode().length > 0 || (await readStoredHash()) !== null) {
        return json({ error: 'تم إعداد كلمة المرور مسبقاً.' }, 409);
      }
      const body = await readJsonBody<{ passcode?: unknown }>(req);
      const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
      if (passcode.length < 6 || passcode.length > 128) {
        return json({ error: 'كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.' }, 400);
      }
      const { salt, hash } = hashPasscode(passcode);
      // Atomic first-claim: only one request can create row id = 1.
      const inserted = await db
        .insert(adminAuth)
        .values({ id: 1, salt, hash, updatedAt: Date.now() })
        .onConflictDoNothing()
        .returning({ id: adminAuth.id });
      if (inserted.length === 0) {
        return json({ error: 'تم إعداد كلمة المرور مسبقاً.' }, 409);
      }
      const token = await issueSession();
      return json({ token, configured: true, authenticated: true }, 201);
    }

    if (route === '/api/admin/login' && method === 'POST') {
      if (!(await checkRateLimit(ip))) return tooMany();
      const body = await readJsonBody<{ passcode?: unknown }>(req);
      const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
      if (passcode.length === 0 || passcode.length > 128) {
        return json({ error: 'أدخل كلمة المرور.' }, 400);
      }
      const envPasscode = getEnvPasscode();
      let valid = false;
      if (envPasscode.length > 0) {
        // Configured ADMIN_PASSCODE always overrides any claimed passcode.
        valid = timingSafeStringEqual(passcode, envPasscode);
      } else {
        const stored = await readStoredHash();
        if (!stored) {
          return json({ error: 'لم يتم إعداد كلمة مرور المنظم بعد.', needsSetup: true }, 409);
        }
        valid = timingSafeHexEqual(hashPasscode(passcode, stored.salt).hash, stored.hash);
      }
      if (!valid) return json({ error: 'كلمة المرور غير صحيحة.' }, 401);
      const token = await issueSession();
      return json({ token, authenticated: true });
    }

    if (route === '/api/admin/logout' && method === 'POST') {
      const token = extractBearerToken(req);
      if (token) await db.delete(adminSessions).where(eq(adminSessions.tokenHash, sha256Hex(token)));
      return json({ authenticated: false });
    }

    // ---- Trips catalog ----
    if (route === '/api/trips' && method === 'GET') {
      const stored = await readStoredTrips();
      return json({
        trips: stored.trips.filter((t) => t.isOpen),
        organizerPhone: stored.organizerPhone,
        updatedAt: stored.updatedAt,
      });
    }

    if (route === '/api/admin/trips' && method === 'GET') {
      if (!(await isTokenValid(extractBearerToken(req)))) return unauthorized();
      return json(await readStoredTrips());
    }

    if (route === '/api/trips' && method === 'PUT') {
      if (!(await isTokenValid(extractBearerToken(req)))) return unauthorized();
      const body = await readJsonBody<{ trips?: unknown; organizerPhone?: unknown }>(req);
      if (!body || !Array.isArray(body.trips)) {
        return json({ error: 'بيانات الرحلات غير صالحة.' }, 400);
      }
      const seen = new Set<string>();
      const sanitizedTrips = body.trips
        .slice(0, 50)
        .map(sanitizeTripRecord)
        .filter((t): t is PublicTripRecord => {
          if (!t || seen.has(t.id)) return false;
          seen.add(t.id);
          return true;
        });
      const organizerPhone = sanitizePhone(body.organizerPhone);
      const updatedAt = Date.now();

      await db.transaction(async (tx) => {
        await tx.delete(trips);
        if (sanitizedTrips.length > 0) {
          await tx.insert(trips).values(
            sanitizedTrips.map((t, i) => ({ id: t.id, position: i, isOpen: t.isOpen, data: t }))
          );
        }
        await tx
          .insert(organizerSettings)
          .values({ id: 1, organizerPhone, updatedAt })
          .onConflictDoUpdate({ target: organizerSettings.id, set: { organizerPhone, updatedAt } });
      });

      return json({ trips: sanitizedTrips, organizerPhone, updatedAt });
    }

    // ---- Trip cover images (Netlify Blobs) ----
    if (route === '/api/trips/image' && method === 'POST') {
      if (!(await isTokenValid(extractBearerToken(req)))) return unauthorized();
      const body = await readJsonBody<{ dataUrl?: unknown }>(req);
      const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
      const match = dataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return json({ error: 'صيغة الصورة غير مدعومة. اختر JPG أو PNG أو WebP.' }, 400);
      }
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 1_200_000) {
        return json({ error: 'حجم الصورة كبير جداً. اختر صورة أصغر.' }, 400);
      }
      const filename = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
      const store = getStore({ name: 'trip-images', consistency: 'strong' });
      const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
      await store.set(filename, bytes, { metadata: { ext } });
      return json({ imageUrl: `/api/trip-images/${filename}` }, 201);
    }

    if (route.startsWith('/api/trip-images/') && method === 'GET') {
      const filename = route.slice('/api/trip-images/'.length);
      if (!IMAGE_NAME_RE.test(filename)) return new Response(null, { status: 404 });
      const store = getStore('trip-images');
      const data = await store.get(filename, { type: 'arrayBuffer' });
      if (!data) return new Response(null, { status: 404 });
      const ext = filename.split('.').pop();
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      return new Response(data, {
        headers: {
          'Content-Type': mime,
          'Cache-Control': 'public, max-age=86400',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    console.error('API error', route, err);
    return json({ error: 'حدث خطأ في الخادم. أعد المحاولة بعد قليل.' }, 500);
  }
};

export const config: Config = {
  path: '/api/*',
};
