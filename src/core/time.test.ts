import { describe, expect, it } from 'vitest'
import { countsToSeconds } from './time'

describe('countsToSeconds', () => {
  it('converts four counts at 120 BPM to two seconds', () => {
    expect(countsToSeconds(4, 120)).toBe(2)
  })
})
