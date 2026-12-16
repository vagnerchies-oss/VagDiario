import { describe, expect, it } from 'vitest';
import {
  calculateResizedDimensions,
  estimateDataUrlBytes,
} from '../imageCompression';

describe('imageCompression', () => {
  it('keeps dimensions unchanged when within maxDimension', () => {
    expect(calculateResizedDimensions(800, 600, 1280)).toEqual({
      width: 800,
      height: 600,
    });
  });

  it('scales down preserving aspect ratio when larger than maxDimension', () => {
    expect(calculateResizedDimensions(4000, 3000, 1280)).toEqual({
      width: 1280,
      height: 960,
    });
    expect(calculateResizedDimensions(1500, 3000, 1280)).toEqual({
      width: 640,
      height: 1280,
    });
  });

  it('estimates decoded byte size from data URL', () => {
    const sample = 'data:image/jpeg;base64,' + 'A'.repeat(400);
    expect(estimateDataUrlBytes(sample)).toBe(300);
  });
});
