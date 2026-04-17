import { describe, it, expect } from 'vitest'
import { extractError } from '../services/api.js'

describe('extractError', () => {
  it('prefers the server-supplied message', () => {
    const err = { response: { data: { message: 'Email already in use' } } }
    expect(extractError(err)).toBe('Email already in use')
  })

  it('falls back to the error string', () => {
    expect(extractError({ message: 'Network Error' })).toBe('Network Error')
  })

  it('returns the fallback when nothing is available', () => {
    expect(extractError({}, 'default')).toBe('default')
  })
})
