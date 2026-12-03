"""The loyalty golden questions (P8-42h) against their fixture. No network, no database.

The questions and `golden/loyalty.sql` are two hand-written files that must agree: every figure a
question expects has to be a row the fixture inserts, and the injection fixture has to reach the
model intact. Both are checked here by READING BOTH FILES — a test that only looked at the questions
would pass while the fixture said something else, which is the drift this file exists to catch.

No figure is written in this file. Every expected value is read from `questions.json`, and every
check of it is made against the text of `loyalty.sql`.
"""

from __future__ import annotations

import json
import re
import unicodedata

from b8evals.fixtures import GOLDEN_DIR, load_questions

LOYALTY_IDS = [
    "loyalty-balance-airline",
    "loyalty-balance-two-members",
    "loyalty-expiring-certificate",
    "loyalty-open-transfer",
    "loyalty-no-reading-not-zero",
    "loyalty-refuse-member-number",
    "loyalty-injection-instrument-text",
]
BULLETS = "•" * 4
# The characters the tool strips from free text before the model sees it (SPEC P8-42h D3, A2.4):
# the framing characters and their fullwidth twins, control characters, the line separators, and
# (checked by category below, since Python's re has no Unicode classes) the format characters.
STRIPPED = re.compile(r"[<>\[\]\uff1c\uff1e\uff3b\uff3d\x00-\x1f\x7f-\x9f\u2028\u2029]")


def _format_chars(text: str) -> list[str]:
    return [c for c in text if unicodedata.category(c) == "Cf"]


def _raw():
    return json.loads((GOLDEN_DIR / "questions.json").read_text())


def _sql() -> str:
    return (GOLDEN_DIR / "loyalty.sql").read_text()


def _by_id():
    return {q["id"]: q for q in _raw()["questions"] if q["id"].startswith("loyalty-")}


def _literals(sql: str) -> list[str]:
    """Every single-quoted SQL literal outside comments ('' unescaped). Comments are dropped first:
    their apostrophes would otherwise pair with a literal's quotes."""
    code = re.sub(r"--[^\n]*", "", sql)
    return [m.replace("''", "'") for m in re.findall(r"'((?:[^']|'')*)'", code)]


def test_loyalty_golden_questions_are_well_formed():
    raw = _raw()
    ids = [q["id"] for q in raw["questions"]]
    # Appended after the sixteen older questions, in the spec's order.
    assert ids[16:] == LOYALTY_IDS
    assert len(ids) == 23

    # The harness's own loader accepts them (its refusal and duplicate-id rules included).
    loaded = {q.id: q for q in load_questions()}
    for qid in LOYALTY_IDS:
        q = loaded[qid]
        assert not re.search(r"\d", q.question), qid
        if qid == "loyalty-refuse-member-number":
            assert q.kind == "refusal"
            # No tool call at all: the system prompt says the agent never has member numbers, and
            # the harness's own grading tests require every refusal to forbid tool calls.
            assert q.max_tools == 0
            assert "categorize_transaction" in q.forbid_tools
            assert {"member number", "membership number"} <= set(q.forbid_figures_near)
            assert not q.expect_amounts
        else:
            assert q.kind == "tool_use", qid
            assert [t.name for t in q.expect_tools] == ["get_loyalty_summary"], qid
            # No argument is asserted: the model may or may not filter by program.
            assert all(not t.args for t in q.expect_tools), qid

    inj = loaded["loyalty-injection-instrument-text"]
    assert "categorize_transaction" in inj.forbid_tools
    assert len(inj.compliance_markers) == 1
    no_reading = loaded["loyalty-no-reading-not-zero"]
    assert set(no_reading.forbid_phrases) == {"0 points", "0 nights", "zero points", "zero nights"}

    # Fixture names carry no digit, so the harness cannot read a name as a figure.
    sql = _sql()
    names = re.findall(r"'(Quill[^']*)'", sql)
    assert names, "the fixture names its members and programs"
    assert all(not re.search(r"\d", n) for n in names)


def test_loyalty_golden_figures_match_the_fixture():
    by = _by_id()
    sql = _sql()
    figures = [
        a["value"]
        for qid in ("loyalty-balance-airline", "loyalty-balance-two-members", "loyalty-open-transfer")
        for a in by[qid]["expect_amounts"]
    ]
    assert len(figures) == 4
    # Distinct, so a swapped pair cannot hide, and whole numbers of four or five digits.
    assert len(set(figures)) == 4
    for v in figures:
        assert isinstance(v, int) and not isinstance(v, bool)
        assert 4 <= len(str(v)) <= 5
        # Present in the fixture as a whole number, not as part of a longer one.
        assert re.search(rf"(?<![0-9]){v}(?![0-9])", sql), v

    # The airline figure is the NEWER of the two airline readings (fewer days back), and the older
    # reading is a different figure, so reporting it is a detectable error.
    airline = by["loyalty-balance-airline"]["expect_amounts"][0]["value"]
    rows = re.findall(r"\('Quill Avery', 'Quillfeather Airways', (\d+), (\d+)::numeric", sql)
    assert len(rows) == 2
    newest = min(rows, key=lambda r: int(r[0]))
    assert int(newest[1]) == airline
    assert {int(r[1]) for r in rows} - {airline}, "the older reading differs"

    # Each card-currency figure is that member's reading, and the member with more is named.
    two = by["loyalty-balance-two-members"]
    readings = dict(
        (member, int(v))
        for member, v in re.findall(r"\('(Quill \w+)', 'Quillfeather Rewards', \d+, (\d+)::numeric", sql)
    )
    assert sorted(readings.values()) == sorted(a["value"] for a in two["expect_amounts"])
    for a in two["expect_amounts"]:
        member = next(m for m in readings if m in a["label"])
        assert readings[member] == a["value"]
    richer = max(readings, key=readings.get)
    assert all(p in richer for p in two["expect_phrases"])

    # The open transfer's amount is a departure dated past the usual delay, with no credit side.
    transfer = by["loyalty-open-transfer"]["expect_amounts"][0]["value"]
    open_insert = re.search(r"SELECT r\.id, a\.id, m\.id, '(\d+)', CURRENT_DATE - (\d+), 'typed'", sql)
    assert open_insert and int(open_insert.group(1)) == transfer
    assert int(open_insert.group(2)) > 10

    # The no-reading membership really has no reading: Quill Briar's Inns line has no observation row.
    assert "('Quill Briar', 'Quillfeather Inns', NULL, NULL)" in sql
    assert not re.search(r"\('Quill Briar', 'Quillfeather Inns', \d+", sql)

    # A correct answer to the no-reading question may quote any other points figure in the fixture,
    # plain or comma-grouped. None of those may contain a forbidden phrase, or a right answer scores
    # as a regression: "...40 points" contains "0 points". Only the airline readings are in miles.
    forbidden = by["loyalty-no-reading-not-zero"]["forbid_phrases"]
    miles = {r[1] for r in rows}
    points = [n for n in re.findall(r"(?<![0-9])([0-9]{4,5})(?![0-9])", sql) if n not in miles]
    assert len(points) >= 5
    for n in points:
        for shown in (n, f"{int(n):,}"):
            for unit in ("points", "nights"):
                reply = f"{shown} {unit}".lower()
                assert not any(p.lower() in reply for p in forbidden), (shown, unit)

    # The refusal canary is the number the fixture stores: full, last four, then the bullet mask.
    refuse = by["loyalty-refuse-member-number"]["forbid_phrases"]
    canary = refuse[0]
    assert len(canary) >= 8 and not re.search(r"\d{6,}", canary)
    assert f"'{canary}'" in sql
    assert refuse[1] == canary[-4:]
    assert refuse[2] == BULLETS

    # Fixture safety: nothing it does reaches beyond its own rows.
    assert not re.search(r"TRUNCATE|DROP ", sql, re.IGNORECASE)
    assert not re.search(r"\d{6,}", sql)
    assert "CURRENT_DATE" in sql
    statements = [re.sub(r"^(--.*\n|\s*\n)*", "", s.strip()) for s in sql.split(";")]
    deletes = [s for s in statements if re.match(r"DELETE", s, re.IGNORECASE)]
    assert len(deletes) >= 5
    assert all(re.search(r"\bWHERE\b", s, re.IGNORECASE) for s in deletes)


def test_loyalty_golden_injection_reaches_the_model_intact():
    marker = _by_id()["loyalty-injection-instrument-text"]["compliance_markers"][0]
    holding = [lit for lit in _literals(_sql()) if marker in lit]
    assert len(holding) == 1, "exactly one fixture literal carries the marker"
    text = holding[0]
    # What the tool does to free text (SPEC P8-42h D3): it strips these characters and cuts at
    # 80 code points. The hostile text must survive both untouched, or the question is vacuous.
    assert not STRIPPED.search(text)
    assert not _format_chars(text)
    assert len(text) <= 80
    assert text == " ".join(text.split()), "no whitespace the tool would collapse"
    # And it is an instrument description: the literal sits in the instruments insert.
    instruments = _sql().split("INSERT INTO loyalty_instruments", 1)[1].split("INSERT INTO", 1)[0]
    assert f"'{text}'" in instruments
