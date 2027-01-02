import { describe, expect, it } from 'vitest'
import {
  normalizeCustomRequestHeaders,
  validateCustomRequestHeaders,
  type CustomRequestHeaderInput,
} from '../../../src/utils/custom-request-headers'

describe('custom-request-headers', () => {
  describe('validateCustomRequestHeaders', () => {
    it('accepts valid primitive header values and skips blank rows', () => {
      const result = validateCustomRequestHeaders([
        { key: '', value: '' },
        { key: '  ', value: '   ' },
        { key: 'X-Tenant-Id', value: 42 },
        { key: 'X-Debug', value: false },
        { key: 'X-Custom-Token', value: '  secret-token  ' },
      ])

      expect(result).toEqual({ valid: true, errors: [] })
    })

    it('rejects invalid names, forbidden headers, and missing values', () => {
      const result = validateCustomRequestHeaders([
        { key: '', value: 'orphan-value' },
        { key: 'Bad Header', value: 'value' },
        { key: 'Authorization', value: 'Bearer token' },
        { key: 'Sec-Fetch-Mode', value: 'cors' },
        { key: 'Proxy-Custom', value: '1' },
        { key: 'X-Stainless-OS', value: 'Linux' },
        { key: 'X-Empty', value: '   ' },
        { key: 'X-Null', value: null },
      ])

      expect(result.valid).toBe(false)
      expect(result.errors).toEqual([
        { key: '(empty)', reason: 'invalid-name' },
        { key: 'Bad Header', reason: 'invalid-name' },
        { key: 'Authorization', reason: 'forbidden-name' },
        { key: 'Sec-Fetch-Mode', reason: 'forbidden-name' },
        { key: 'Proxy-Custom', reason: 'forbidden-name' },
        { key: 'X-Stainless-OS', reason: 'forbidden-name' },
        { key: 'X-Empty', reason: 'missing-value' },
        { key: 'X-Null', reason: 'missing-value' },
      ])
    })

    it('rejects non-primitive values including empty arrays and null-prototype objects as invalid-value', () => {
      const nullProto = Object.create(null)
      const result = validateCustomRequestHeaders({
        'X-Obj': { a: 1 },
        'X-Arr': ['a'],
        'X-Empty-Arr': [],
        'X-Null-Proto': nullProto,
      } as unknown as CustomRequestHeaderInput)

      expect(result.valid).toBe(false)
      expect(result.errors).toEqual([
        { key: 'X-Obj', reason: 'invalid-value' },
        { key: 'X-Arr', reason: 'invalid-value' },
        { key: 'X-Empty-Arr', reason: 'invalid-value' },
        { key: 'X-Null-Proto', reason: 'invalid-value' },
      ])
    })

    it('rejects header values containing CR, LF, or NUL control characters', () => {
      const result = validateCustomRequestHeaders({
        'X-CRLF': 'foo\r\nX-Injected: bar',
        'X-LF': 'line1\nline2',
        'X-CR': 'line1\rline2',
        'X-NUL': 'before\0after',
        'X-Trailing-LF': 'value\n',
      })

      expect(result.valid).toBe(false)
      expect(result.errors).toEqual([
        { key: 'X-CRLF', reason: 'invalid-value' },
        { key: 'X-LF', reason: 'invalid-value' },
        { key: 'X-CR', reason: 'invalid-value' },
        { key: 'X-NUL', reason: 'invalid-value' },
        { key: 'X-Trailing-LF', reason: 'invalid-value' },
      ])
    })
  })

  describe('normalizeCustomRequestHeaders', () => {
    it('skips non-primitive values instead of stringifying them to [object Object]', () => {
      const nullProto = Object.create(null)
      const normalized = normalizeCustomRequestHeaders({
        'X-Obj': { a: 1 },
        'X-Arr': ['one', 'two'],
        'X-Null-Proto': nullProto,
        'X-Valid': '  ok  ',
        'X-Number': 7,
        'X-Bool': true,
      } as unknown as CustomRequestHeaderInput)

      expect(normalized).toEqual({
        'X-Valid': 'ok',
        'X-Number': '7',
        'X-Bool': 'true',
      })
    })

    it('drops values containing CR, LF, or NUL control characters so Headers construction succeeds', () => {
      const normalized = normalizeCustomRequestHeaders({
        'X-CRLF': 'ok\r\nX-Injected: evil',
        'X-LF': 'a\nb',
        'X-CR': 'a\rb',
        'X-NUL': 'a\0b',
        'X-Trailing-CRLF': 'ok\r\n',
        'X-Safe': 'safe-value',
      })

      expect(normalized).toEqual({ 'X-Safe': 'safe-value' })
      expect(() => new Headers(normalized)).not.toThrow()
    })

    it('deduplicates header names case-insensitively with last-write-wins', () => {
      const fromObject = normalizeCustomRequestHeaders({
        'X-Custom': 'first',
        'x-custom': 'second',
        'X-Other': 'keep',
      })
      expect(fromObject).toEqual({
        'x-custom': 'second',
        'X-Other': 'keep',
      })
      expect(new Headers(fromObject).get('x-custom')).toBe('second')

      const fromArray = normalizeCustomRequestHeaders([
        { key: 'X-Route', value: 'v1' },
        { key: 'x-route', value: 'v2' },
        { key: 'X-ROUTE', value: 'v3' },
      ])
      expect(fromArray).toEqual({ 'X-ROUTE': 'v3' })
      expect(new Headers(fromArray).get('x-route')).toBe('v3')
    })

    it('does not let an invalid duplicate overwrite an earlier valid header', () => {
      const normalized = normalizeCustomRequestHeaders([
        { key: 'X-Custom', value: 'good' },
        { key: 'x-custom', value: 'bad\r\nvalue' },
        { key: 'X-CUSTOM', value: { nested: true } },
      ])

      expect(normalized).toEqual({ 'X-Custom': 'good' })
    })

    it('returns undefined when no valid headers remain', () => {
      expect(normalizeCustomRequestHeaders(undefined)).toBeUndefined()
      expect(normalizeCustomRequestHeaders(null)).toBeUndefined()
      expect(
        normalizeCustomRequestHeaders({
          'X-Obj': { a: 1 },
          'X-Bad': 'a\nb',
          Authorization: 'Bearer secret',
        } as unknown as CustomRequestHeaderInput)
      ).toBeUndefined()
    })
  })
})
