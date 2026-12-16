import { createHmac, timingSafeEqual } from 'node:crypto';

console.info(`[prompt-optimizer/runtime] Node.js ${process.version}`);

const ACCESS_TOKEN_DOMAIN = 'prompt-optimizer:vercel-access-token:v1';
const PASSWORD_CHECK_DOMAIN = 'prompt-optimizer:vercel-password-check:v1';
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 10;
const RATE_LIMIT_MAX_ENTRIES = 1000;

const failedAttemptsByClient = new Map();

function deriveAccessToken(password) {
  return createHmac('sha256', password).update(ACCESS_TOKEN_DOMAIN).digest('hex');
}

function verifyPasswordConstantTime(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') {
    return false;
  }
  const providedDigest = createHmac('sha256', expected)
    .update(`${PASSWORD_CHECK_DOMAIN}:${provided}`)
    .digest();
  const expectedDigest = createHmac('sha256', expected)
    .update(`${PASSWORD_CHECK_DOMAIN}:${expected}`)
    .digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}

function getClientKey(req) {
  const vercelForwarded = req.headers?.['x-vercel-forwarded-for'];
  if (typeof vercelForwarded === 'string' && vercelForwarded.trim()) {
    return vercelForwarded.split(',')[0].trim();
  }
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function pruneExpiredRateLimits(now) {
  for (const [key, entry] of failedAttemptsByClient.entries()) {
    if (now >= entry.resetAt) {
      failedAttemptsByClient.delete(key);
    }
  }
}

function getRateLimitState(clientKey, now = Date.now()) {
  const entry = failedAttemptsByClient.get(clientKey);
  if (!entry) {
    return { limited: false, retryAfterSeconds: 0 };
  }
  if (now >= entry.resetAt) {
    failedAttemptsByClient.delete(clientKey);
    return { limited: false, retryAfterSeconds: 0 };
  }
  if (entry.count >= RATE_LIMIT_MAX_FAILURES) {
    return {
      limited: true,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { limited: false, retryAfterSeconds: 0 };
}

function recordFailedAttempt(clientKey, now = Date.now()) {
  if (failedAttemptsByClient.size >= RATE_LIMIT_MAX_ENTRIES) {
    pruneExpiredRateLimits(now);
    if (failedAttemptsByClient.size >= RATE_LIMIT_MAX_ENTRIES) {
      const oldestKey = failedAttemptsByClient.keys().next().value;
      if (oldestKey !== undefined) {
        failedAttemptsByClient.delete(oldestKey);
      }
    }
  }
  const existing = failedAttemptsByClient.get(clientKey);
  if (!existing || now >= existing.resetAt) {
    failedAttemptsByClient.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return;
  }
  existing.count += 1;
}

function clearFailedAttempts(clientKey) {
  failedAttemptsByClient.delete(clientKey);
}

function isSameOriginRequest(req) {
  const fetchSite = req.headers?.['sec-fetch-site'];
  if (typeof fetchSite === 'string' && fetchSite.toLowerCase() === 'cross-site') {
    return false;
  }
  const origin = req.headers?.origin;
  if (!origin) {
    return true;
  }
  const rawHost = req.headers?.['x-forwarded-host'] || req.headers?.host;
  if (typeof rawHost !== 'string' || !rawHost.trim()) {
    return false;
  }
  const expectedHost = rawHost.split(',')[0].trim().toLowerCase();
  try {
    return new URL(origin).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function isSecureCookieEnvironment() {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');

  if (!isSameOriginRequest(req)) {
    return res.status(403).json({
      success: false,
      message: 'Cross-origin requests are not allowed',
    });
  }

  if (req.method === 'OPTIONS') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const accessPassword = process.env.ACCESS_PASSWORD;

  // 如果没有设置密码，直接返回成功
  if (!accessPassword) {
    return res.status(200).json({
      success: true,
      message: 'No password protection configured',
    });
  }

  if (req.method === 'POST') {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { password, action } = body;

    if (action === 'verify') {
      const clientKey = getClientKey(req);
      const rateLimit = getRateLimitState(clientKey);
      if (rateLimit.limited) {
        res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
        return res.status(429).json({
          success: false,
          message: 'Too many failed attempts, please try again later',
        });
      }

      if (verifyPasswordConstantTime(password, accessPassword)) {
        clearFailedAttempts(clientKey);
        const token = deriveAccessToken(accessPassword);
        const maxAge = 60 * 60 * 24 * 7; // 7天
        const secureAttr = isSecureCookieEnvironment() ? '; Secure' : '';
        res.setHeader('Set-Cookie', [
          `vercel_access_token=${token}; HttpOnly; Path=/; Max-Age=${maxAge}; SameSite=Strict${secureAttr}`,
        ]);

        return res.status(200).json({
          success: true,
          message: 'Authentication successful',
        });
      } else {
        recordFailedAttempt(clientKey);
        return res.status(401).json({
          success: false,
          message: 'Invalid password',
        });
      }
    }
  }

  if (req.method === 'GET') {
    const action = req.query?.action;

    if (action === 'logout') {
      const secureAttr = isSecureCookieEnvironment() ? '; Secure' : '';
      res.setHeader('Set-Cookie', [
        `vercel_access_token=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict${secureAttr}`,
      ]);

      return res.status(200).json({
        success: true,
        message: 'Logged out successfully',
      });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
