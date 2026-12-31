# RT3-retirement-any-investment — nits

- N1 FIXED (A2): `giftSurfaceRegistry.ts` comment now says "the investment accounts the picker offers (RT3)".
- N2 OPEN: `lib/domain/retirementProjection.ts:60` comment "(the 401k marker)" stale after A0-1; file frozen by acceptance #6.
- N3 FIXED (A2): new RT3-U1 case pins S2 in `app/retirement/page.tsx` (mutation: reverting S2 fails it, 1 failed | 36 passed).
- H-RT3-a FIXED (TB-P7/TB-P10 assertions updated to three counts): `app/api/v1/travel/travelPage.test.ts` TB-P7 and TB-P10 expect the old five chip counts;
  broken since `9f5e8a3` (TR1q three counts).
