# PL5-travel-territories — open nits

- N1 (owner-visible): SH, TC, WF keep an outline but the main town's island drops under MIN_STEP 0.3, so the pin sits
  off the drawn outline; in focus view a St Helena visit fills Ascension and draws no pin. Pinned by a test
  (territoryMap.test.ts) that fails if one stops being off. Options: always pin these three, or move the points.
- N2 (pre-existing, A0a): pin-only countries MC MV NR SM TV VA are invisible in focus view, and (PL4) when only a city
  supports them. PL5's B1 fix covers territories only.
- N3 (unverified, outbound): geocoder accepts a territory result only when `address.country_code` equals the territory
  code; Nominatim may answer the sovereign (fr for GF GP MQ RE YT, no for SJ, us for PR GU VI), so typed towns there
  would be cached as no_match forever. Check owner-side with one curl per territory before relying on typed towns.
- N4: in CityPlacePicker the parent select holding territories is labelled "Country"; relabel needs PL5-U10's city
  hashes re-pinned.
- Nuuk is not in the bundled city extract (A2c).
