import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateServiceLines,
  calculateAvailableSlots,
  zonedWallTimeToUtcMs,
} from '../dist/scheduling/slot-calculator.js';

test('calculateAvailableSlots respects IST timezone, buffers, exceptions, and walk-in reserve', () => {
  const date = '2026-12-15';
  const tz = 'Asia/Kolkata';

  // Current time at 08:00 IST (all 09:00-12:00 slots are in the future)
  const nowMs = zonedWallTimeToUtcMs(date, '08:00:00', tz);

  // Break from 10:00 to 10:30 IST
  const breakStart = zonedWallTimeToUtcMs(date, '10:00:00', tz);
  const breakEnd = zonedWallTimeToUtcMs(date, '10:30:00', tz);

  // Existing booking 09:30 to 10:00 IST
  const bookedStart = zonedWallTimeToUtcMs(date, '09:30:00', tz);
  const bookedEnd = zonedWallTimeToUtcMs(date, '10:00:00', tz);

  const slots = calculateAvailableSlots({
    date,
    timezone: tz,
    rules: [
      {
        startTime: '09:00',
        endTime: '12:00',
        slotMinutes: 30,
        walkinReservedSlots: 1, // 11:30 slot reserved for walk-ins
      },
    ],
    exceptions: [{ kind: 'break', startMs: breakStart, endMs: breakEnd }],
    bookedBlocks: [{ startMs: bookedStart, endMs: bookedEnd }],
    serviceDurationMinutes: 30,
    nowMs,
  });

  // 09:00, 09:30, 10:00, 10:30, 11:00, 11:30 -> 6 slots
  assert.equal(slots.length, 6);

  const byTime = Object.fromEntries(slots.map((s) => [s.localTime, s]));
  assert.equal(byTime['09:00'].available, true);
  assert.equal(byTime['09:30'].available, false); // booked
  assert.equal(byTime['10:00'].available, false); // break
  assert.equal(byTime['10:30'].available, true);
  assert.equal(byTime['11:00'].available, true);
  assert.equal(byTime['11:30'].available, false); // reserved for walk-ins
  assert.equal(byTime['11:30'].reservedForWalkIn, true);
});

test('calculateAvailableSlots enforces buffer_before and buffer_after against bookings', () => {
  const date = '2026-12-15';
  const tz = 'Asia/Kolkata';
  const nowMs = zonedWallTimeToUtcMs(date, '08:00:00', tz);

  const bookedStart = zonedWallTimeToUtcMs(date, '10:00:00', tz);
  const bookedEnd = zonedWallTimeToUtcMs(date, '10:30:00', tz);

  const slots = calculateAvailableSlots({
    date,
    timezone: tz,
    rules: [
      {
        startTime: '09:30',
        endTime: '11:30',
        slotMinutes: 30,
        walkinReservedSlots: 0,
      },
    ],
    exceptions: [],
    bookedBlocks: [{ startMs: bookedStart, endMs: bookedEnd }],
    serviceDurationMinutes: 30,
    bufferBeforeMinutes: 5,
    bufferAfterMinutes: 5,
    nowMs,
  });

  const byTime = Object.fromEntries(slots.map((s) => [s.localTime, s]));
  // 09:30 + 30m + 5m buffer = 10:05 -> overlaps 10:00 booking
  assert.equal(byTime['09:30'].available, false);
  // 10:30 - 5m buffer = 10:25 -> overlaps 10:30 booking end
  assert.equal(byTime['10:30'].available, false);
  assert.equal(byTime['11:00'].available, true);
});

test('Salon multi-service aggregation + overlapping 15-min step & resource conflict', () => {
  const date = '2026-12-15';
  const tz = 'Asia/Kolkata';
  const nowMs = zonedWallTimeToUtcMs(date, '08:00:00', tz);

  // Combined: Haircut (30m, after 5m) + Beard Trim (15m, after 0m) = 45m
  const agg = aggregateServiceLines([
    {
      serviceId: 's1',
      name: 'Haircut',
      durationMinutes: 30,
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 5,
      priceMinor: 60000,
    },
    {
      serviceId: 's2',
      name: 'Beard Trim',
      durationMinutes: 15,
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      priceMinor: 30000,
    },
  ]);
  assert.equal(agg.totalDurationMinutes, 45);
  assert.equal(agg.totalPriceMinor, 90000);

  // Stylist has a 30m haircut at 10:00-10:30; Facial Room A is booked 11:00-11:45
  const stylistBookedStart = zonedWallTimeToUtcMs(date, '10:00:00', tz);
  const stylistBookedEnd = zonedWallTimeToUtcMs(date, '10:30:00', tz);
  const resourceBookedStart = zonedWallTimeToUtcMs(date, '11:00:00', tz);
  const resourceBookedEnd = zonedWallTimeToUtcMs(date, '11:45:00', tz);

  const slots = calculateAvailableSlots({
    date,
    timezone: tz,
    rules: [
      {
        startTime: '09:30',
        endTime: '12:30',
        slotMinutes: 15,
        walkinReservedSlots: 0,
      },
    ],
    exceptions: [],
    bookedBlocks: [{ startMs: stylistBookedStart, endMs: stylistBookedEnd }],
    resourceBookedBlocks: [
      { startMs: resourceBookedStart, endMs: resourceBookedEnd },
    ],
    serviceDurationMinutes: agg.totalDurationMinutes,
    bufferBeforeMinutes: agg.bufferBeforeMinutes,
    bufferAfterMinutes: agg.bufferAfterMinutes,
    nowMs,
  });

  const byTime = Object.fromEntries(slots.map((s) => [s.localTime, s]));
  // 09:30 + 45m = 10:15 -> overlaps 10:00-10:30 stylist booking
  assert.equal(byTime['09:30'].available, false);
  // 10:15 + 45m = 11:00 -> overlaps 10:00-10:30 stylist booking (report rule 6.3!)
  assert.equal(byTime['10:15'].available, false);
  // 10:30 + 45m = 11:15 -> overlaps 11:00-11:45 resource booking
  assert.equal(byTime['10:30'].available, false);
  // 11:45 + 45m = 12:30 -> fits inside window with no stylist or resource conflict
  assert.equal(byTime['11:45'].available, true);
});
