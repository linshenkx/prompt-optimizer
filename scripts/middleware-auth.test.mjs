import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

const middlewareSource = await fs.readFile(path.join(process.cwd(), 'middleware.js'), 'utf8')
const middlewareModuleUrl = `data:text/javascript;base64,${Buffer.from(middlewareSource).toString('base64')}`
const { config, default: middleware } = await import(middlewareModuleUrl)

const authHandlerSource = await fs.readFile(path.join(process.cwd(), 'api/auth.js'), 'utf8')
const authHandlerModuleUrl = `data:text/javascript;base64,${Buffer.from(authHandlerSource).toString('base64')}`
const { default: authHandler } = await import(authHandlerModuleUrl)

async function withAccessPassword(password, callback) {
  const previousValue = process.env.ACCESS_PASSWORD

  if (password === undefined) {
    delete process.env.ACCESS_PASSWORD
  } else {
    process.env.ACCESS_PASSWORD = password
  }

  try {
    await callback()
  } finally {
    if (previousValue === undefined) {
      delete process.env.ACCESS_PASSWORD
    } else {
      process.env.ACCESS_PASSWORD = previousValue
    }
  }
}

function matchesMiddleware(pathname) {
  return new RegExp(`^${config.matcher[0]}$`).test(pathname)
}

function invokeAuthHandler({ method = 'POST', headers = {}, body = undefined, query = {}, remoteAddress = '127.0.0.1' } = {}) {
  const responseHeaders = new Map()
  let statusCode = 200
  let jsonBody = undefined
  let ended = false

  const res = {
    setHeader(name, value) {
      responseHeaders.set(name.toLowerCase(), value)
    },
    status(code) {
      statusCode = code
      return this
    },
    json(payload) {
      jsonBody = payload
      ended = true
      return this
    },
    end() {
      ended = true
      return this
    },
  }

  authHandler(
    {
      method,
      headers,
      body,
      query,
      socket: { remoteAddress },
    },
    res
  )

  return { statusCode, headers: responseHeaders, jsonBody, ended }
}

function extractAccessCookie(headers) {
  const setCookie = headers.get('set-cookie')
  const rawCookie = Array.isArray(setCookie) ? setCookie[0] : setCookie
  assert.ok(rawCookie, 'Expected Set-Cookie header')
  return rawCookie.split(';')[0]
}

test('matcher sends SPA entrypoints, dotted paths, assets, and API paths through middleware', () => {
  for (const pathname of [
    '/',
    '/index.html',
    '/workspace.v2',
    '/assets/index-abc123.js',
    '/config.js',
    '/api',
    '/api/models',
    '/api/auth',
    '/api/authx',
    '/api/authentic',
  ]) {
    assert.equal(matchesMiddleware(pathname), true, `${pathname} must pass through middleware`)
  }
})

test('middleware bypasses only exact public endpoints and protects index.html, dotted paths, and assets', async () => {
  await withAccessPassword('test-secret', async () => {
    assert.equal(await middleware(new Request('https://example.com/api/auth')), undefined)
    assert.equal(await middleware(new Request('https://example.com/favicon.ico')), undefined)

    for (const pathname of [
      '/',
      '/index.html',
      '/anything.with.dot',
      '/assets/index-abc123.js',
      '/config.js',
      '/favicon.ico.html',
      '/api',
      '/api/models',
      '/api/auth/',
      '/api/authx',
      '/api/authentic',
    ]) {
      const response = await middleware(new Request(`https://example.com${pathname}`))
      assert.equal(response?.status, 200, `${pathname} should require authentication`)
      assert.match(await response.text(), /Access Verification/)
    }
  })
})

test('auth endpoint issues HMAC-derived cookie accepted by middleware and rejects raw password cookie', async () => {
  await withAccessPassword('test-secret', async () => {
    const login = invokeAuthHandler({
      method: 'POST',
      headers: { host: 'example.com', origin: 'https://example.com' },
      body: { action: 'verify', password: 'test-secret' },
      remoteAddress: '10.0.0.1',
    })
    assert.equal(login.statusCode, 200)
    assert.equal(login.jsonBody?.success, true)
    assert.equal(login.headers.get('access-control-allow-origin'), undefined)

    const cookiePair = extractAccessCookie(login.headers)
    assert.equal(cookiePair.includes('test-secret'), false, 'Cookie must not store plaintext password')

    const authenticatedRequest = new Request('https://example.com/index.html', {
      headers: { cookie: cookiePair },
    })
    assert.equal(await middleware(authenticatedRequest), undefined)

    const rawPasswordRequest = new Request('https://example.com/index.html', {
      headers: { cookie: 'vercel_access_token=test-secret' },
    })
    const rejected = await middleware(rawPasswordRequest)
    assert.equal(rejected?.status, 200)
    assert.match(await rejected.text(), /Access Verification/)
  })

  await withAccessPassword(undefined, async () => {
    assert.equal(await middleware(new Request('https://example.com/index.html')), undefined)
  })
})

test('auth and middleware accept access passwords containing "=" or ";"', async () => {
  for (const [index, password] of ['abc=', 'a=b=c', 'p@ss;word=1'].entries()) {
    await withAccessPassword(password, async () => {
      const login = invokeAuthHandler({
        method: 'POST',
        headers: { host: 'example.com', origin: 'https://example.com' },
        body: { action: 'verify', password },
        remoteAddress: `10.0.1.${index + 1}`,
      })
      assert.equal(login.statusCode, 200)
      const cookiePair = extractAccessCookie(login.headers)

      const authenticatedRequest = new Request('https://example.com/api/models', {
        headers: { cookie: cookiePair },
      })
      assert.equal(await middleware(authenticatedRequest), undefined, `${password} should authenticate`)
    })
  }
})

test('auth endpoint rejects cross-origin requests and rate-limits repeated failed attempts', async () => {
  await withAccessPassword('rate-limit-secret', async () => {
    const crossOrigin = invokeAuthHandler({
      method: 'POST',
      headers: { host: 'example.com', origin: 'https://evil.example' },
      body: { action: 'verify', password: 'rate-limit-secret' },
      remoteAddress: '10.0.2.1',
    })
    assert.equal(crossOrigin.statusCode, 403)
    assert.equal(crossOrigin.headers.get('access-control-allow-origin'), undefined)

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const failed = invokeAuthHandler({
        method: 'POST',
        headers: { host: 'example.com', origin: 'https://example.com' },
        body: { action: 'verify', password: 'wrong-password' },
        remoteAddress: '10.0.2.99',
      })
      assert.equal(failed.statusCode, 401)
    }

    const rateLimited = invokeAuthHandler({
      method: 'POST',
      headers: { host: 'example.com', origin: 'https://example.com' },
      body: { action: 'verify', password: 'rate-limit-secret' },
      remoteAddress: '10.0.2.99',
    })
    assert.equal(rateLimited.statusCode, 429)
    assert.ok(Number(rateLimited.headers.get('retry-after')) >= 1)

    // x-vercel-forwarded-for takes precedence over spoofable x-forwarded-for
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const failed = invokeAuthHandler({
        method: 'POST',
        headers: {
          host: 'example.com',
          origin: 'https://example.com',
          'x-vercel-forwarded-for': '203.0.113.42',
          'x-forwarded-for': `198.51.100.${attempt + 1}`,
        },
        body: { action: 'verify', password: 'wrong-password' },
        remoteAddress: '10.0.2.50',
      })
      assert.equal(failed.statusCode, 401)
    }

    const vercelIpLimited = invokeAuthHandler({
      method: 'POST',
      headers: {
        host: 'example.com',
        origin: 'https://example.com',
        'x-vercel-forwarded-for': '203.0.113.42',
        'x-forwarded-for': '198.51.100.250',
      },
      body: { action: 'verify', password: 'rate-limit-secret' },
      remoteAddress: '10.0.2.50',
    })
    assert.equal(vercelIpLimited.statusCode, 429)
  })
})
