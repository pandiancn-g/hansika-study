"""Export the December chapter tracker workbook to website/data.js.

Usage (from anywhere):
    python website/build_data.py [path-to-xlsx]

Reads the workbook only (never writes to it) and regenerates data.js next to
this script. Chapter ids are a short hash of subject + chapter name, so ticks
saved on the phone survive a rebuild as long as the chapter name is unchanged.
Key points for each chapter come from key_points.py and topics from topics.py;
chapters missing from the workbook are added from EXTRA_CHAPTERS below.
"""

import datetime as dt
import hashlib
import json
import re
import sys
from pathlib import Path

import openpyxl

from key_points import KEY_POINTS
from topics import TOPICS

HERE = Path(__file__).resolve().parent
DEFAULT_XLSX = HERE.parent / "Hansika-Chapter-Tracker-December-v10.xlsx"
OUT = HERE / "data.js"

CHAPTER_HEADER_ROW = 15

SUBJECTS = [
    # name, short label, CBSE board subject?, theory marks the chapters add up to
    ("Mathematics", "Maths", True, 80),
    ("Science", "Science", True, 80),
    ("Social Science", "Social Sci", True, 80),
    ("English", "English", True, 80),
    ("French", "French", True, 80),
    ("AI", "AI", True, 50),
    ("Arabic", "Arabic", False, None),
    ("MSCS", "MSCS", False, None),
    ("MST", "MST", False, None),
]
EXPECTED_COUNTS = {
    "Mathematics": 14, "Science": 13, "Social Science": 22, "English": 32,
    "French": 18, "AI": 12, "Arabic": 4, "MSCS": 3, "MST": 3,
}
PLAN_SUBJECT_ALIASES = {"Maths": "Mathematics"}

FALLBACK_BOARDS = [
    ("Mathematics", "2027-02-17"), ("Science", "2027-02-22"), ("AI", "2027-02-24"),
    ("English", "2027-02-26"), ("French", "2027-03-06"), ("Social Science", "2027-03-08"),
]

SEP = " \u2013 "  # " – " as used in the Daily plan text

# Chapters not in the workbook. Each goes just before `before` (same subject) in
# the chapter list, and before it in the day's list when both fall on one day.
EXTRA_CHAPTERS = [
    {
        "subject": "French", "name": "Leçon 1 La rentrée", "before": "Leçon 2 Après le bac",
        "marks": "not in the board paper", "mid": 0, "studyOn": "4 Dec", "due": "2026-12-04",
        "ask": [
            "What is 'la rentrée'? (going back to school in September after the summer holidays)",
            "What is the last class of the lycée called? (la terminale)",
            "Show me the textbook exercises for this lesson done in your notebook.",
        ],
    },
    {
        "subject": "French", "name": "Leçon 9 C'est la fête", "before": "Leçon 10 Vive la République",
        "marks": "not in the board paper", "mid": 0, "studyOn": "26 Dec", "due": "2026-12-26",
        "ask": [
            "Say 'Christmas' and 'New Year's Day' in French. (Noël; le jour de l'An)",
            "What do French people eat on la Chandeleur? (crêpes – on 2 February)",
            "Show me the textbook exercises for this lesson done in your notebook.",
        ],
    },
]

# Optional chapters stay on the Chapters screen (tickable, ids unchanged) but are
# left out of the daily plan and board progress. All chapters of non-board
# subjects are optional; these board-subject chapters are not in the CBSE
# 2026-27 Class X board paper (French 018 curriculum: Entre Jeunes lessons 2-8, 10).
SCHOOL_SUBJECT_NOTE = "school subject – not in the board exam"
NOT_IN_BOARD = {
    ("French", "Leçon 1 La rentrée"): "school test only – not in the board syllabus",
    ("French", "Leçon 9 C'est la fête"): "school test only – not in the board syllabus",
}


# Hansika had school exams until Wed 9 Dec, so the chapters still open from
# 3-9 Dec were re-planned from Thu 10 Dec. Each moved chapter lists its new
# plan dates in order; it is removed from its old days and its due date
# becomes the last new date. Exam days show their note instead of chapters.
EXAM_DAYS = {
    "2026-12-08": "School exam today – no app study. All the best! 🍀",
    "2026-12-09": "School exam today – no app study. The plan starts again on Thu 10 Dec.",
}
#
# After the pre-board (Science 25.5/80, Maths 32.5/80) Science and Maths run
# every day from 13 Dec, Science first, with big chapters over two days.
RESCHEDULE = {
    ("Mathematics", "Ch 3 Pair of Linear Equations"): ["2026-12-10"],
    ("French", "Leçon 2 Après le bac"): ["2026-12-10"],
    ("Mathematics", "Ch 4 Quadratic Equations"): ["2026-12-11", "2026-12-12"],
    ("French", "Grammar: Verbs, all tenses"): ["2026-12-11"],
    ("English", "Poem: Dust of Snow"): ["2026-12-11"],
    ("French", "Leçon 3 Chercher du travail"): ["2026-12-12"],
    ("AI", "Part A Unit 2: Self-Management Skills-II"): ["2026-12-12"],
    ("AI", "Part A Unit 3: ICT Skills-II"): ["2026-12-12"],
    ("Social Science", "History: Nationalism in India"): ["2026-12-13"],
    ("French", "Grammar: Pronouns (COD, COI, y, en, toniques)"): ["2026-12-13"],
    ("French", "Writing: Informal letter"): ["2026-12-26"],
    ("English", "Footprints: A Question of Trust"): ["2026-12-19"],
    ("English", "Footprints: Bholi"): ["2026-12-30"],
    ("Science", "Ch 1 Chemical Reactions and Equations"): ["2026-12-13"],
    ("Science", "Ch 2 Acids, Bases and Salts"): ["2026-12-14"],
    ("Science", "Ch 5 Life Processes"): ["2026-12-15", "2026-12-16"],
    ("Science", "Ch 6 Control and Coordination"): ["2026-12-17"],
    ("Science", "Ch 3 Metals and Non-metals"): ["2026-12-18"],
    ("Science", "Ch 4 Carbon and its Compounds"): ["2026-12-20", "2026-12-21"],
    ("Science", "Ch 7 How do Organisms Reproduce"): ["2026-12-22"],
    ("Science", "Ch 8 Heredity (Mendel and sex determination only)"): ["2026-12-23"],
    ("Science", "Ch 9 Light: Reflection and Refraction"): ["2026-12-24", "2026-12-25"],
    ("Science", "Ch 10 The Human Eye and the Colourful World"): ["2026-12-26"],
    ("Science", "Ch 11 Electricity"): ["2026-12-27", "2026-12-28"],
    ("Science", "Ch 12 Magnetic Effects of Electric Current"): ["2026-12-29"],
    ("Science", "Ch 13 Our Environment"): ["2026-12-29"],
    ("Mathematics", "Ch 5 Arithmetic Progressions"): ["2026-12-14", "2026-12-15"],
    ("Mathematics", "Ch 6 Triangles"): ["2026-12-16", "2026-12-17"],
    ("Mathematics", "Ch 7 Coordinate Geometry"): ["2026-12-18"],
    ("Mathematics", "Ch 8 Introduction to Trigonometry"): ["2026-12-19", "2026-12-20"],
    ("Mathematics", "Ch 9 Some Applications of Trigonometry"): ["2026-12-21"],
    ("Mathematics", "Ch 10 Circles"): ["2026-12-22"],
    ("Mathematics", "Ch 11 Areas Related to Circles"): ["2026-12-23"],
    ("Mathematics", "Ch 12 Surface Areas and Volumes"): ["2026-12-24", "2026-12-25"],
    ("Mathematics", "Ch 13 Statistics"): ["2026-12-27", "2026-12-28"],
    ("Mathematics", "Ch 14 Probability"): ["2026-12-29"],
}
PRACTICE_FROM = "2026-12-13"
FIRST_SUBJECTS = ["Science", "Mathematics"]

# Official CBSE papers in papers/<folder>/<n>-paper.pdf (and <n>-answers.pdf when CBSE
# published a marking scheme). Maths every Saturday and Science every Sunday from 2 Jan;
# the other subjects on Wednesdays and in the gaps between board exams. None = any free day.
BOARD_PAPER_SOURCES = {
    1: "Sample paper 2026-27",
    2: "Board paper 2026",
    3: "Board paper 2026 (second exam)",
    4: "Board paper 2025",
    5: "Board paper 2024",
    6: "Board paper 2023",
}
BOARD_PAPERS = [
    # subject, folder, out of, has sample paper, dates for papers 1..n
    ("Mathematics", "maths", 80, True,
     ["2027-01-02", "2027-01-09", "2027-01-16", "2027-01-23", "2027-01-30", "2027-02-06"]),
    ("Science", "science", 80, True,
     ["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31", "2027-02-07"]),
    ("English", "english", 80, True, ["2027-01-06", "2027-02-03", "2027-02-25", None, None, None]),
    ("Social Science", "social-science", 80, True,
     ["2027-01-13", "2027-02-10", "2027-02-28", "2027-03-02", "2027-03-07", None]),
    ("French", "french", 80, True,
     ["2027-01-20", "2027-02-27", "2027-03-01", "2027-03-03", "2027-03-04", None]),
    ("AI", "ai", 50, False, ["2027-01-27", "2027-02-23", None, None, None]),
]
TEST_MOVES = {"t2": "2026-12-13"}


def iso(value):
    if isinstance(value, dt.datetime):
        value = value.date()
    if not isinstance(value, dt.date):
        raise ValueError(f"expected a date, got {value!r}")
    return value.isoformat()


def chapter_id(subject, name):
    return "c" + hashlib.sha1(f"{subject}|{name}".encode("utf-8")).hexdigest()[:8]


def split_answers(text):
    """Split one question into [text, is_answer] segments.

    A top-level bracket group counts as an answer when it ends the question or
    is followed by a new sentence (capital letter), e.g. "(−b/a) And the
    product? (c/a)". Groups followed by lowercase text or a comma, such as
    "√2 (or √3) is irrational" or "Jallianwala Bagh (1919),", stay as text.
    """
    groups, depth, start = [], 0, None
    for i, ch in enumerate(text):
        if ch == "(":
            if depth == 0:
                start = i
            depth += 1
        elif ch == ")" and depth:
            depth -= 1
            if depth == 0:
                groups.append((start, i + 1))
    segments, pos = [], 0
    for s, e in groups:
        after = text[e:].lstrip()
        if after and not after[0].isupper():
            continue
        if s > pos:
            segments.append([text[pos:s].strip(), 0])
        segments.append([text[s + 1:e - 1].strip(), 1])
        pos = e
    if pos < len(text):
        rest = text[pos:].strip()
        if rest:
            segments.append([rest, 0])
    return segments


def parse_ask(cell):
    questions = []
    for line in str(cell or "").splitlines():
        line = line.strip()
        if not line:
            continue
        line = re.sub(r"^[•\-]\s*", "", line)
        questions.append(split_answers(line))
    return questions


def read_chapters(ws):
    header = [c.value for c in ws[CHAPTER_HEADER_ROW]]
    assert header[0] == "Subject" and header[1] == "Chapter", header
    known = {s[0] for s in SUBJECTS}
    chapters, headings = [], {}
    current_heading = None
    for row in ws.iter_rows(min_row=CHAPTER_HEADER_ROW + 1, values_only=True):
        a, b, c, d, e, f, g, h = (list(row) + [None] * 8)[:8]
        if a is None and b is None:
            continue
        if b is None:
            m = re.search(r"\((\d+) items\)\s*$", str(a))
            if m:
                current_heading = str(a)
                headings[current_heading] = int(m.group(1))
            continue
        subject = str(a).strip()
        if subject not in known:
            raise ValueError(f"unknown subject {subject!r} under {current_heading!r}")
        name = str(b).strip()
        chapters.append({
            "id": chapter_id(subject, name),
            "subject": subject,
            "name": name,
            "marks": str(c or "").strip(),
            "ask": parse_ask(d),
            "studyOn": str(e or "").strip(),
            "due": iso(g),
            "mid": float(h or 0),
        })
    counts = {}
    for ch in chapters:
        counts[ch["subject"]] = counts.get(ch["subject"], 0) + 1
    assert counts == EXPECTED_COUNTS, counts
    assert sorted(headings.values()) == sorted(EXPECTED_COUNTS.values()), headings
    ids = [ch["id"] for ch in chapters]
    assert len(set(ids)) == len(ids), "duplicate chapter ids"
    for ch in chapters:
        assert len(ch["ask"]) == 3, (ch["name"], ch["ask"])
    return chapters


def add_extra_chapters(chapters):
    for extra in EXTRA_CHAPTERS:
        keys = [(ch["subject"], ch["name"]) for ch in chapters]
        assert (extra["subject"], extra["name"]) not in keys, f"already in workbook: {extra['name']}"
        pos = keys.index((extra["subject"], extra["before"]))
        ask = [split_answers(q) for q in extra["ask"]]
        assert len(ask) == 3, extra["name"]
        chapters.insert(pos, {
            "id": chapter_id(extra["subject"], extra["name"]),
            "subject": extra["subject"],
            "name": extra["name"],
            "marks": extra["marks"],
            "ask": ask,
            "studyOn": extra["studyOn"],
            "due": extra["due"],
            "mid": float(extra["mid"]),
        })
    ids = [ch["id"] for ch in chapters]
    assert len(set(ids)) == len(ids), "duplicate chapter ids"


def add_key_points(chapters):
    unused = {(s, n) for s, by_name in KEY_POINTS.items() for n in by_name}
    for ch in chapters:
        key = (ch["subject"], ch["name"])
        points = KEY_POINTS.get(ch["subject"], {}).get(ch["name"])
        assert points and 4 <= len(points) <= 7, f"need 4-7 key points: {key}"
        assert all(isinstance(p, str) and p.strip() for p in points), key
        ch["points"] = points
        unused.discard(key)
    assert not unused, f"key points for unknown chapters: {sorted(unused)}"


def add_topics(chapters):
    unused = {(s, n) for s, by_name in TOPICS.items() for n in by_name}
    for ch in chapters:
        key = (ch["subject"], ch["name"])
        topics = TOPICS.get(ch["subject"], {}).get(ch["name"])
        assert topics and 3 <= len(topics) <= 8, f"need 3-8 topics: {key}"
        assert all(isinstance(t, str) and t.strip() for t in topics), key
        assert len(set(topics)) == len(topics), f"duplicate topic: {key}"
        ch["topics"] = topics
        unused.discard(key)
    assert not unused, f"topics for unknown chapters: {sorted(unused)}"


def mark_optional(chapters):
    board = {name for name, _short, is_board, _out in SUBJECTS if is_board}
    found = set()
    for ch in chapters:
        key = (ch["subject"], ch["name"])
        if ch["subject"] not in board:
            ch["optional"] = SCHOOL_SUBJECT_NOTE
        elif key in NOT_IN_BOARD:
            ch["optional"] = NOT_IN_BOARD[key]
            found.add(key)
    assert found == set(NOT_IN_BOARD), f"NOT_IN_BOARD chapters not found: {set(NOT_IN_BOARD) - found}"


def read_tests(ws):
    tests = []
    for row in ws.iter_rows(min_row=5, values_only=True):
        a, b, c, d, e, f, g = (list(row) + [None] * 7)[:7]
        if not b:
            continue
        tests.append({
            "id": f"t{len(tests) + 1}",
            "date": iso(g),
            "subject": str(b).strip(),
            "chapters": str(c or "").strip(),
            "outOf": int(e),
        })
    assert len(tests) == 9, len(tests)
    return tests


def read_plan(ws, chapters, tests):
    by_name = {(ch["subject"], ch["name"]): ch for ch in chapters}
    tests_by_date = {}
    for t in tests:
        tests_by_date.setdefault(t["date"], []).append(t["id"])
    note = str(ws["A2"].value or "").strip()
    days = []
    for row in ws.iter_rows(min_row=5, values_only=True):
        a, _hours, c, d = (list(row) + [None] * 4)[:4]
        if not d:
            continue
        date = iso(d)
        chapter_ids, test_ids = [], []
        for line in str(c or "").splitlines():
            line = line.strip()
            if not line:
                continue
            if line.startswith("PAPER"):
                found = tests_by_date.get(date)
                assert found, f"{date}: paper line without a test: {line}"
                test_ids.extend(t for t in found if t not in test_ids)
                continue
            subj, _, name = line.partition(SEP)
            subj = PLAN_SUBJECT_ALIASES.get(subj.strip(), subj.strip())
            ch = by_name.get((subj, name.strip()))
            assert ch, f"{date}: plan line does not match a chapter: {line}"
            if ch["id"] not in chapter_ids and not ch.get("optional"):
                chapter_ids.append(ch["id"])
        for ch in chapters:
            if ch["due"] == date and ch["id"] not in chapter_ids and not ch.get("optional"):
                chapter_ids.append(ch["id"])
        for extra in EXTRA_CHAPTERS:
            eid = chapter_id(extra["subject"], extra["name"])
            bid = chapter_id(extra["subject"], extra["before"])
            if eid in chapter_ids and bid in chapter_ids:
                chapter_ids.remove(eid)
                chapter_ids.insert(chapter_ids.index(bid), eid)
        days.append({
            "date": date,
            "label": str(a).strip(),
            "chapters": chapter_ids,
            "tests": test_ids,
        })
    dates = [x["date"] for x in days]
    assert dates == sorted(dates) and len(dates) == 29, dates
    return days, note


def study_on_label(dates):
    days = [dt.date.fromisoformat(d) for d in dates]
    month = days[-1].strftime("%b")
    if len(days) > 1 and (days[-1] - days[0]).days == len(days) - 1:
        return f"{days[0].day}\u2013{days[-1].day} {month}"
    return ", ".join(f"{d.day} {d.strftime('%b')}" for d in days)


def apply_reschedule(chapters, plan, tests):
    by_name = {(ch["subject"], ch["name"]): ch for ch in chapters}
    by_date = {day["date"]: day for day in plan}
    order = {name: i for i, (name, *_rest) in enumerate(SUBJECTS)}
    touched = set()
    for key, dates in RESCHEDULE.items():
        ch = by_name.get(key)
        assert ch and not ch.get("optional"), f"reschedule: unknown board chapter {key}"
        assert dates == sorted(dates) and all(d in by_date for d in dates), (key, dates)
        assert not set(dates) & set(EXAM_DAYS), (key, dates)
        for day in plan:
            if ch["id"] in day["chapters"]:
                day["chapters"].remove(ch["id"])
                touched.add(day["date"])
        for d in dates:
            by_date[d]["chapters"].append(ch["id"])
            touched.add(d)
        ch["due"] = dates[-1]
        ch["studyOn"] = study_on_label(dates)
    for tid, date in TEST_MOVES.items():
        test = next(t for t in tests if t["id"] == tid)
        for day in plan:
            if tid in day["tests"]:
                day["tests"].remove(tid)
        by_date[date]["tests"].append(tid)
        test["date"] = date
    for date, note in EXAM_DAYS.items():
        day = by_date[date]
        day["chapters"], day["tests"], day["note"] = [], [], note
    subject_of = {ch["id"]: ch["subject"] for ch in chapters}
    moved = {by_name[key]["id"] for key in RESCHEDULE}

    def rank(cid):
        subject = subject_of[cid]
        first = FIRST_SUBJECTS.index(subject) if subject in FIRST_SUBJECTS else len(FIRST_SUBJECTS)
        # Moved chapters are older material, so they come first within their subject.
        return (first, order[subject], cid not in moved)

    for date in touched:
        by_date[date]["chapters"].sort(key=rank)


def add_practice(chapters, plan):
    by_id = {ch["id"]: ch for ch in chapters}
    for day in plan:
        if day["date"] < PRACTICE_FROM:
            continue
        parts = []
        for subject in FIRST_SUBJECTS:
            names = [by_id[cid]["name"] for cid in day["chapters"] if by_id[cid]["subject"] == subject]
            if names:
                label = "Maths" if subject == "Mathematics" else subject
                parts.append(f"10 on {label} {' and '.join(names)}")
        if parts:
            day["practice"] = ("Past board questions: " + "; ".join(parts) +
                               ". Tick \u2713 only after these.")


def board_papers():
    papers = []
    for subject, folder, out_of, has_sample, dates in BOARD_PAPERS:
        for n, date in enumerate(dates, start=1):
            source = BOARD_PAPER_SOURCES[n if has_sample else n + 1]
            paper = f"papers/{folder}/{n}-paper.pdf"
            answers = f"papers/{folder}/{n}-answers.pdf"
            assert (HERE / paper).exists(), paper
            papers.append({
                "id": f"bp-{folder}-{n}",
                "subject": subject,
                "n": n,
                "date": date,
                "chapters": f"Paper {n}: official CBSE {source}",
                "outOf": out_of,
                "paper": paper,
                "answers": answers if (HERE / answers).exists() else None,
            })
    return papers


def read_boards(wb):
    boards = []
    try:
        ws = wb["Dashboard"]
        for row in ws.iter_rows(min_row=26, max_row=31, min_col=7, max_col=8, values_only=True):
            subject, formula = row
            m = re.match(r"=DATE\((\d+),(\d+),(\d+)\)", str(formula or ""))
            if subject and m:
                y, mo, d = map(int, m.groups())
                boards.append({"subject": subject, "date": dt.date(y, mo, d).isoformat()})
    except KeyError:
        pass
    if len(boards) != 6:
        boards = [{"subject": s, "date": d} for s, d in FALLBACK_BOARDS]
    return sorted(boards, key=lambda b: b["date"])


def main():
    xlsx = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_XLSX
    wb = openpyxl.load_workbook(xlsx, read_only=False, data_only=False)
    chapters = read_chapters(wb["Chapters"])
    add_extra_chapters(chapters)
    add_key_points(chapters)
    add_topics(chapters)
    mark_optional(chapters)
    tests = read_tests(wb["Test marks"])
    plan, plan_note = read_plan(wb["Daily plan"], chapters, tests)
    apply_reschedule(chapters, plan, tests)
    add_practice(chapters, plan)
    boards = read_boards(wb)

    data = {
        "student": "Hansika",
        "generated": dt.date.today().isoformat(),
        "planNote": plan_note,
        "subjects": [
            {"name": n, "short": s, "board": b, "outOf": o} for n, s, b, o in SUBJECTS
        ],
        "chapters": chapters,
        "plan": plan,
        "tests": tests,
        "boardPapers": board_papers(),
        "boards": boards,
    }
    body = json.dumps(data, ensure_ascii=False, indent=1)
    OUT.write_text(
        "// Generated by build_data.py from the chapter tracker workbook. Do not edit by hand.\n"
        f"window.STUDY_DATA = {body};\n",
        encoding="utf-8",
    )
    empty_days = [d["date"] for d in plan if not d["chapters"]]
    optional = sum(1 for c in chapters if c.get("optional"))
    print(f"Wrote {OUT}")
    print(f"  {len(chapters)} chapters ({len(chapters) - optional} board, {optional} optional), "
          f"{len(plan)} plan days, {len(tests)} tests, {len(boards)} board exams")
    print(f"  plan days with no board chapter: {empty_days or 'none'}")


if __name__ == "__main__":
    main()
