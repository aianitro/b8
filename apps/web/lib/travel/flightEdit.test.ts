// TR1at — the Flights section's edit rules (plan/tasks/TR1at-trip-flights/SPEC.md "Editing pattern", DQ2, DQ3, DQ6, DQ7;
// TRF-E1 to TRF-E10). Pure: `flightEdit.ts` on fabricated flights (`ZQ` carrier, dates in 2087/2088); no DOM, no request.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRIP_FLIGHT_CARRIER_MESSAGE, TRIP_FLIGHT_REFUSALS, tripFlightDateProblem, type TripFlight } from '@b8/contracts/tripFlights';
import {
  EMPTY_DRAFT, addBlocked, addFlight, afterAttach, fieldSave, flightCodeLabel, flightPeriodOf, nextUndo, removalUndo, undoFlight, upperAsTyped,
  type FlightDraft, type FlightPeriod,
} from './flightEdit';

const WEB = fileURLToPath(new URL('../..', import.meta.url));
const DAYS: FlightPeriod = { precision: 'day', start: '2087-06-10', end: '2087-06-12' };
const draft = (o: Partial<FlightDraft>): FlightDraft => ({ ...EMPTY_DRAFT, date: '2087-06-10', origin: 'SFO', destination: 'CDG', ...o });
const typed = (o: Partial<TripFlight> = {}): TripFlight => ({ id: 4, kind: 'typed', date: '2087-06-10', origin: 'SFO', destination: 'CDG', carrier: 'ZQ', flightNumber: '12', ...o });
const linked = (o: Partial<TripFlight> = {}): TripFlight => ({ id: 5, kind: 'linked', date: '2087-06-11', origin: 'CDG', destination: 'FCO', carrier: 'ZQ', flightNumber: '7', ...o });

describe('flightEdit', () => {
  it('TRF-E1 add builds a normalised body; a blank airport, equal airports or half an airline and number give the fixed sentence and no request', () => {
    expect(addFlight(draft({ origin: ' sfo ', destination: 'cdg', carrier: 'zq', flightNumber: '12 a' }), DAYS, 0)).toEqual({
      kind: 'save', body: { date: '2087-06-10', origin: 'SFO', destination: 'CDG', carrier: 'ZQ', flightNumber: '12A' },
    });
    expect(addFlight(draft({}), DAYS, 0)).toEqual({ kind: 'save', body: { date: '2087-06-10', origin: 'SFO', destination: 'CDG', carrier: null, flightNumber: null } });
    expect(addFlight(draft({ origin: '' }), DAYS, 0)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.airport });
    expect(addFlight(draft({ destination: 'CD' }), DAYS, 0)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.airport });
    expect(addFlight(draft({ origin: 'cdg', destination: 'CDG' }), DAYS, 0)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.airportsDiffer });
    expect(addFlight(draft({ carrier: 'ZQ' }), DAYS, 0)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.carrierNumberPair });
    expect(addFlight(draft({ flightNumber: '12' }), DAYS, 0)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.carrierNumberPair });
    expect(addFlight(draft({ date: '' }), DAYS, 0)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.day });
    expect(addFlight(draft({ carrier: 'Z', flightNumber: '1' }), DAYS, 0)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_CARRIER_MESSAGE });
  });

  it('TRF-E2 a per-field save sends exactly the one key that changed', () => {
    const f = typed();
    expect(fieldSave(f, 'date', '2087-06-11', DAYS)).toEqual({ kind: 'save', body: { date: '2087-06-11' } });
    expect(fieldSave(f, 'origin', 'ord', DAYS)).toEqual({ kind: 'save', body: { origin: 'ORD' } });
    expect(fieldSave(f, 'destination', 'FCO', DAYS)).toEqual({ kind: 'save', body: { destination: 'FCO' } });
    expect(fieldSave(f, 'flight', ['DL', '12'], DAYS)).toEqual({ kind: 'save', body: { carrier: 'DL' } });
    expect(fieldSave(f, 'flight', ['ZQ', '99'], DAYS)).toEqual({ kind: 'save', body: { flightNumber: '99' } });
    // Unchanged: no request at all.
    expect(fieldSave(f, 'origin', 'sfo', DAYS)).toEqual({ kind: 'none' });
    // The pair set from nothing, or cleared, moves both keys together (DQ6), and half of it is refused.
    const bare = typed({ carrier: null, flightNumber: null });
    expect(fieldSave(bare, 'flight', ['ua', '412 a'], DAYS)).toEqual({ kind: 'save', body: { carrier: 'UA', flightNumber: '412A' } });
    expect(fieldSave(f, 'flight', ['', ''], DAYS)).toEqual({ kind: 'save', body: { carrier: null, flightNumber: null } });
    expect(fieldSave(bare, 'flight', ['UA', ''], DAYS)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.carrierNumberPair });
    // Merged rule: an origin equal to the stored destination is refused.
    expect(fieldSave(f, 'origin', 'cdg', DAYS)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.airportsDiffer });
  });

  it('TRF-E3 removing a typed flight leaves an Undo that re-POSTs the same five fields; an Undo after it was re-added is refused, not doubled', () => {
    const f = typed();
    const removed = removalUndo(f);
    expect(removed).toEqual({ date: '2087-06-10', origin: 'SFO', destination: 'CDG', carrier: 'ZQ', flightNumber: '12' });
    expect(undoFlight(removed!, [linked()])).toEqual({ kind: 'save', body: { date: '2087-06-10', origin: 'SFO', destination: 'CDG', carrier: 'ZQ', flightNumber: '12' } });
    expect(undoFlight(removed!, [typed({ id: 9 })])).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.duplicate });
    // A linked leg with the same fields is not a typed duplicate (the spec does not detect typed-equals-linked).
    expect(undoFlight(removed!, [linked({ date: '2087-06-10', origin: 'SFO', destination: 'CDG', carrier: 'ZQ', flightNumber: '12' })]).kind).toBe('save');
  });

  it('TRF-E4 detaching a linked flight leaves no Undo and asks for no confirmation', () => {
    expect(removalUndo(linked())).toBeNull();
    const client = readFileSync(join(WEB, 'components/TripFlightsEdit.tsx'), 'utf8');
    expect(client).not.toMatch(/\bconfirm\(|window\.confirm|<dialog|role="dialog"|role="alertdialog"/);
  });

  it('TRF-E5 the client window check is the contract predicate on the TRF-C7 table', () => {
    const cases: [FlightPeriod, string][] = [
      [DAYS, '2087-06-07'], [DAYS, '2087-06-15'], [DAYS, '2087-06-06'], [DAYS, '2087-06-16'],
      [{ precision: 'month', start: '2087-03', end: '2087-03' }, '2087-02-26'], [{ precision: 'month', start: '2087-03', end: '2087-03' }, '2087-04-03'],
      [{ precision: 'month', start: '2087-03', end: '2087-03' }, '2087-02-25'], [{ precision: 'month', start: '2087-03', end: '2087-03' }, '2087-04-04'],
      [{ precision: 'year', start: '2088', end: '2088' }, '2087-12-29'], [{ precision: 'year', start: '2088', end: '2088' }, '2089-01-03'],
      [{ precision: 'year', start: '2088', end: '2088' }, '2087-12-28'], [{ precision: 'year', start: '2088', end: '2088' }, '2089-01-04'],
      [{ precision: 'month', start: '2088-03', end: '2088-03' }, '2088-02-27'], [null, '1900-01-01'], [null, '2100-12-31'],
    ];
    for (const [period, date] of cases) {
      const expected = tripFlightDateProblem(period, date);
      const out = addFlight(draft({ date }), period, 0);
      expect(out.kind === 'refused' ? out.message : null, `${JSON.stringify(period)} ${date}`).toBe(expected);
      const edit = fieldSave(typed({ date: '2087-01-01' }), 'date', date, period);
      expect(edit.kind === 'refused' ? edit.message : null, `edit ${date}`).toBe(expected);
    }
  });

  it('TRF-E6 a newer removal replaces the older Undo: at most one live', () => {
    const a = removalUndo(typed({ id: 1, origin: 'ORD' }));
    const b = removalUndo(typed({ id: 2, origin: 'DEN' }));
    expect(nextUndo(null, a)).toBe(a);
    expect(nextUndo(a, b)).toBe(b);
    expect(nextUndo(a, b)).not.toBe(a);
  });

  it('TRF-E7 add is disabled at 40 flights with the cap sentence', () => {
    expect(addBlocked(39)).toBeNull();
    expect(addBlocked(40)).toBe(TRIP_FLIGHT_REFUSALS.full);
    expect(addFlight(draft({}), DAYS, 40)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.full });
    expect(addFlight(draft({}), DAYS, 39).kind).toBe('save');
  });

  it('TRF-E8 airports are upper-cased as typed, and what is sent is already normalised', () => {
    expect(upperAsTyped('cdg')).toBe('CDG');
    expect(upperAsTyped('c1g')).toBe('C1G');
    const out = addFlight(draft({ origin: upperAsTyped('sfo'), destination: upperAsTyped(' cdg') }), DAYS, 0);
    expect(out.kind === 'save' && [out.body.origin, out.body.destination]).toEqual(['SFO', 'CDG']);
    expect(flightCodeLabel(typed())).toBe('ZQ 12');
    expect(flightCodeLabel(typed({ carrier: null, flightNumber: null }))).toBeNull();
  });

  it('TRF-E9 a refused attach shows the server sentence and leaves the candidate list unchanged; a success drops the leg', () => {
    const legs = [{ id: 31 }, { id: 32 }];
    const refusedOut = afterAttach(legs, 31, { ok: false, message: TRIP_FLIGHT_REFUSALS.legAttached });
    expect(refusedOut.legs).toBe(legs);
    expect(refusedOut.message).toBe(TRIP_FLIGHT_REFUSALS.legAttached);
    expect(afterAttach(legs, 31, { ok: true })).toEqual({ legs: [{ id: 32 }], message: null });
  });

  it('TRF-E10 an item period edit does not touch the flights: nothing here lists, filters or clears a flight by period', () => {
    // A flight outside a new, later window keeps every field; only a NEW date is judged against the new window.
    const stranded = typed({ date: '2087-06-10' });
    const later: FlightPeriod = { precision: 'day', start: '2087-09-01', end: '2087-09-05' };
    expect(fieldSave(stranded, 'flight', ['DL', '12'], later)).toEqual({ kind: 'save', body: { carrier: 'DL' } });
    expect(fieldSave(stranded, 'date', '2087-06-11', later)).toEqual({ kind: 'refused', message: TRIP_FLIGHT_REFUSALS.window });
    expect(removalUndo(stranded)).not.toBeNull();
    expect(flightPeriodOf({ precision: 'day', start: '2087-09-01', end: '2087-09-05' })).toEqual(later);
    expect(flightPeriodOf({ precision: null, start: null, end: null })).toBeNull();
    // No helper takes the flight list AND a period, so none can drop a flight because of one.
    const src = readFileSync(join(WEB, 'lib/travel/flightEdit.ts'), 'utf8');
    const signatures = [...src.matchAll(/export function (\w+)\(([^)]*)\)/g)];
    for (const [, name, args] of signatures) expect(/current|legs|rows|flights/.test(args) && /period/.test(args), name).toBe(false);
  });
});
