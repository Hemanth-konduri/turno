import type { AvailableSlotDto } from '@turno/shared';

export interface AvailabilityRuleInput {
  startTime: string; // 'HH:mm' or 'HH:mm:ss'
  endTime: string;
  slotMinutes: number;
  walkinReservedSlots: number;
}

export interface TimeInterval {
  startMs: number;
  endMs: number;
}

export interface ExceptionInterval extends TimeInterval {
  kind: 'leave' | 'holiday' | 'break' | 'blocked' | 'extra_hours';
}

export interface CalculateSlotsInput {
  date: string; // YYYY-MM-DD in branch timezone
  timezone: string;
  rules: AvailabilityRuleInput[];
  exceptions: ExceptionInterval[];
  bookedBlocks: TimeInterval[];
  resourceBookedBlocks?: TimeInterval[];
  serviceDurationMinutes: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  nowMs?: number;
  includeWalkinReserved?: boolean;
}

export interface ServiceTimingLine {
  serviceId: string;
  name: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  priceMinor: number;
}

export function aggregateServiceLines(lines: ServiceTimingLine[]): {
  totalDurationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  totalPriceMinor: number;
} {
  if (lines.length === 0) {
    return {
      totalDurationMinutes: 0,
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      totalPriceMinor: 0,
    };
  }
  return {
    totalDurationMinutes: lines.reduce((sum, l) => sum + l.durationMinutes, 0),
    bufferBeforeMinutes: lines[0].bufferBeforeMinutes,
    bufferAfterMinutes: lines[lines.length - 1].bufferAfterMinutes,
    totalPriceMinor: lines.reduce((sum, l) => sum + l.priceMinor, 0),
  };
}

/**
 * Converts a wall-clock date + time in an IANA timezone to UTC milliseconds.
 * Iterative two-pass offset resolution handles DST transitions accurately.
 */
export function zonedWallTimeToUtcMs(
  dateStr: string,
  timeStr: string,
  timeZone: string,
): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm, ss = 0] = timeStr.split(':').map(Number);
  const naiveUtc = Date.UTC(y, m - 1, d, hh, mm, ss);

  const getOffsetMs = (utcMs: number): number => {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = fmt.formatToParts(new Date(utcMs));
    const map: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') {
        map[p.type] = Number(p.value);
      }
    }
    const hour = map.hour === 24 ? 0 : map.hour;
    const zonedAsUtc = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      hour,
      map.minute,
      map.second,
    );
    return zonedAsUtc - utcMs;
  };

  const offset1 = getOffsetMs(naiveUtc);
  const approxUtc = naiveUtc - offset1;
  const offset2 = getOffsetMs(approxUtc);
  return naiveUtc - offset2;
}

export function formatLocalHHmm(utcMs: number, timeZone: string): string {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  return fmt.format(new Date(utcMs));
}

function overlaps(a: TimeInterval, b: TimeInterval): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

export function calculateAvailableSlots(
  input: CalculateSlotsInput,
): AvailableSlotDto[] {
  const nowMs = input.nowMs ?? Date.now();
  const bufferBeforeMs = (input.bufferBeforeMinutes ?? 0) * 60_000;
  const bufferAfterMs = (input.bufferAfterMinutes ?? 0) * 60_000;
  const serviceMs = input.serviceDurationMinutes * 60_000;

  const blockingExceptions = input.exceptions.filter(
    (e) => e.kind !== 'extra_hours',
  );
  const extraWindows = input.exceptions.filter((e) => e.kind === 'extra_hours');

  const rawSlots: Array<{
    startMs: number;
    endMs: number;
    ruleReservedCount: number;
    windowIndex: number;
  }> = [];

  input.rules.forEach((rule, idx) => {
    const windowStart = zonedWallTimeToUtcMs(
      input.date,
      rule.startTime,
      input.timezone,
    );
    const windowEnd = zonedWallTimeToUtcMs(
      input.date,
      rule.endTime,
      input.timezone,
    );
    const stepMs = rule.slotMinutes * 60_000;

    for (let cursor = windowStart; cursor + serviceMs <= windowEnd; cursor += stepMs) {
      rawSlots.push({
        startMs: cursor,
        endMs: cursor + serviceMs,
        ruleReservedCount: rule.walkinReservedSlots,
        windowIndex: idx,
      });
    }
  });

  // Include extra_hours exceptions using default 30m step if rules existed or 30m fallback
  const defaultStepMs = (input.rules[0]?.slotMinutes ?? 30) * 60_000;
  extraWindows.forEach((ew, idx) => {
    for (
      let cursor = ew.startMs;
      cursor + serviceMs <= ew.endMs;
      cursor += defaultStepMs
    ) {
      rawSlots.push({
        startMs: cursor,
        endMs: cursor + serviceMs,
        ruleReservedCount: 0,
        windowIndex: 1000 + idx,
      });
    }
  });

  // Sort and deduplicate by startMs
  rawSlots.sort((a, b) => a.startMs - b.startMs);
  const seenStart = new Set<number>();
  const deduped = rawSlots.filter((s) => {
    if (seenStart.has(s.startMs)) return false;
    seenStart.add(s.startMs);
    return true;
  });

  // Identify walk-in reserved slots from the end of each rule window
  const reservedStarts = new Set<number>();
  const byWindow = new Map<number, typeof deduped>();
  for (const s of deduped) {
    const arr = byWindow.get(s.windowIndex) ?? [];
    arr.push(s);
    byWindow.set(s.windowIndex, arr);
  }
  for (const arr of byWindow.values()) {
    const reserveCount = arr[0]?.ruleReservedCount ?? 0;
    if (reserveCount > 0) {
      const tail = arr.slice(-reserveCount);
      for (const t of tail) {
        reservedStarts.add(t.startMs);
      }
    }
  }

  return deduped.map((slot) => {
    const blockInterval: TimeInterval = {
      startMs: slot.startMs - bufferBeforeMs,
      endMs: slot.endMs + bufferAfterMs,
    };
    const isPast = slot.startMs <= nowMs;
    const hitsException = blockingExceptions.some((ex) =>
      overlaps(blockInterval, ex),
    );
    const hitsBooking =
      input.bookedBlocks.some((bk) => overlaps(blockInterval, bk)) ||
      (input.resourceBookedBlocks ?? []).some((rb) =>
        overlaps(blockInterval, rb),
      );
    const isReservedWalkin = reservedStarts.has(slot.startMs);
    const available =
      !isPast &&
      !hitsException &&
      !hitsBooking &&
      (input.includeWalkinReserved ? true : !isReservedWalkin);

    return {
      startsAt: new Date(slot.startMs).toISOString(),
      endsAt: new Date(slot.endMs).toISOString(),
      localTime: formatLocalHHmm(slot.startMs, input.timezone),
      available,
      reservedForWalkIn: isReservedWalkin,
    };
  });
}
