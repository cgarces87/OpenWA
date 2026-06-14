import { Injectable } from '@nestjs/common';

/**
 * Lightweight in-memory API-call counter with a rolling 24-hour window.
 * Uses 24 hourly buckets keyed by absolute hour so old hours auto-expire.
 * No DB writes per request (zero performance impact). Resets on restart.
 */
@Injectable()
export class MetricsService {
  private readonly counts = new Array<number>(24).fill(0);
  private readonly hours = new Array<number>(24).fill(-1);

  private currentHour(): number {
    return Math.floor(Date.now() / 3_600_000);
  }

  /** Record one API request in the current hour bucket. */
  record(): void {
    const hour = this.currentHour();
    const idx = hour % 24;
    if (this.hours[idx] !== hour) {
      this.hours[idx] = hour;
      this.counts[idx] = 0;
    }
    this.counts[idx] += 1;
  }

  /** Total requests recorded in the last 24 hours. */
  last24h(): number {
    const minHour = this.currentHour() - 23;
    let sum = 0;
    for (let i = 0; i < 24; i++) {
      if (this.hours[i] >= minHour) sum += this.counts[i];
    }
    return sum;
  }
}
