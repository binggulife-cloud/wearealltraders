"""Check the Phase 1 publish directory without reading any private source assets."""
import csv
import hashlib
import io
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1] / "app"
KINDS = {".html", ".css", ".js", ".json", ".csv", ".txt"}
DEMOS = ["SYN-001", "SYN-002", "SYN-003"]
FIELDS = ["date", "o", "h", "l", "c", "v", "maShort", "maLong", "benchmark", "rs"]
FAVICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#292c22"/><path d="M8 23 23 8m-9 0h9v9" fill="none" stroke="#f6efdb" stroke-width="2.5"/></svg>'
FORBIDDEN = {
    "private source marker": r"원본\s*스캔|100차트\s*데이터화|translations_ko|entry_points_100|hub\.json|image_(?:path|url|file)|ocr_(?:text|raw)|finance\.yahoo",
    "internal path": r"(?:/Users/|/home/|/private/var/|[A-Z]:[\\/]Users[\\/])",
    "embedded image or document": r"data\s*:\s*(?:image/|application/(?:pdf|octet-stream))|/9j/[A-Za-z0-9+/]{24,}|iVBORw0KGgo[A-Za-z0-9+/]{24,}",
    "credential signature": r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\b(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{30,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_-]{30,}|xox[baprs]-[A-Za-z0-9-]{15,})|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bBearer[ \t]+[A-Za-z0-9._~-]{20,}",
    "credential field": r"""(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|password|account[_-]?number|phone[_-]?number)\s*["']?\s*[:=]\s*["'][^"'\r\n]{6,}["']""",
    "personal contact": r"[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?<!\d)01[016789][- .]\d{3,4}[- .]\d{4}(?!\d)|(?<!\d)\d{6}-[1-8]\d{6}(?!\d)",
}
SIGNATURES = (b"\xff\xd8\xff", b"\x89PNG", b"GIF8", b"RIFF", b"%PDF", b"PK\x03\x04", b"\x1f\x8b")


def decoded(value):
    for _ in range(3):
        updated = unquote(value)
        updated = re.sub(r"\\u([0-9a-fA-F]{4})", lambda match: chr(int(match[1], 16)), updated)
        if updated == value:
            break
        value = updated
    return value


def shape(obj, keys):
    if not isinstance(obj, dict) or set(obj) != set(keys.split()):
        raise ValueError("unapproved object fields")


def check_release(scanned):
    manifest = json.loads(scanned["data/manifest.json"])
    shape(manifest, "schemaVersion releaseId charts files sources")
    if (manifest["schemaVersion"], manifest["releaseId"], manifest["charts"]) != (1, "synthetic-v1", DEMOS):
        raise ValueError("unexpected fixture release")
    source, = manifest["sources"]
    shape(source, "id rightsId license provenance benchmark methodologyVersion")
    if (source["id"], source["rightsId"], source["license"]) != ("synthetic-v1", "WAT-SYNTHETIC-1", "CC0-1.0"):
        raise ValueError("fixture source or rights mismatch")
    entries = {}
    for item in manifest["files"]:
        shape(item, "path sha256 bytes rows format rightsId")
        path = item["path"]
        if path in entries:
            raise ValueError("duplicate manifest path")
        payload = scanned["data/" + path].encode()
        if item["sha256"] != hashlib.sha256(payload).hexdigest() or item["bytes"] != len(payload):
            raise ValueError("manifest contents mismatch: " + path)
        if item["rightsId"] != source["rightsId"] or item["format"] != Path(path).suffix[1:]:
            raise ValueError("file rights or format mismatch: " + path)
        entries[path] = item["rows"]
    expected = {f"charts/{id_}{suffix}" for id_ in DEMOS for suffix in (".json", "-daily.csv", "-weekly.csv")}
    if entries.keys() != expected or {p[5:] for p in scanned if p.startswith("data/charts/")} != expected:
        raise ValueError("fixture file list mismatch")
    scripts = []
    for id_ in DEMOS:
        json_path = f"charts/{id_}.json"
        chart = json.loads(scanned["data/" + json_path])
        shape(chart, "version chartId instrumentId symbol title titleEn exchange timeZone currency priceBasis sourceId releaseId volumeUnit benchmarkId series annotations")
        if (chart["version"], chart["chartId"], chart["sourceId"], chart["releaseId"], chart["benchmarkId"]) != (
            1, id_, "synthetic-v1", "synthetic-v1", "SYN-SP500"
        ):
            raise ValueError("fixture metadata mismatch")
        shape(chart["series"], "daily weekly")
        if sum(map(len, chart["series"].values())) != entries[json_path]:
            raise ValueError("JSON row count mismatch")
        for tag in chart["annotations"]:
            shape(tag, "id kind tag tagEn startDate knownAt price ruleId ruleVersion confidence author releaseId evidence")
            shape(tag["evidence"], "close range volume pivot")
            if tag["knownAt"] < tag["startDate"] or tag["releaseId"] != source["id"]:
                raise ValueError("invalid tag provenance")
        for tf, bars in chart["series"].items():
            csv_path = f"charts/{id_}-{tf}.csv"
            reader = csv.DictReader(io.StringIO(scanned["data/" + csv_path]))
            csv_rows = list(reader)
            if reader.fieldnames != FIELDS or len(csv_rows) != len(bars) or len(bars) != entries[csv_path]:
                raise ValueError("CSV schema or size mismatch")
            previous = ""
            for row, cells in zip(bars, csv_rows):
                shape(row, " ".join(FIELDS))
                if row["date"] <= previous or any(cells[k] != ("" if row[k] is None else str(row[k])) for k in FIELDS):
                    raise ValueError("CSV/JSON mismatch")
                previous = row["date"]
        scripts.append(chart)
    offline = scanned["data/catalog.js"]
    prefix = "window.WAT_DEMOS = "
    if not offline.startswith(prefix) or not offline.endswith(";\n") or json.loads(offline[len(prefix):-2]) != scripts:
        raise ValueError("offline catalog differs from public data")


def verify(root):
    errors = []
    scanned = {}
    required = {"index.html", "historicalcharts/index.html", "indicator-frame.html", "_headers",
                "data/manifest.json", "data/catalog.js", "llms.txt", "css/app.css", "js/app.js",
                "js/agent-bridge.js", "js/chart.js", "js/replay.js", "js/storage.js", "js/uploader.js",
                "js/customizer.js", "js/indicator-sandbox.js", "js/indicator-frame.js", "js/drive-sync.js",
                "js/mcp-bridge.js", "js/layout.js", "js/modules.js", "js/exporter.js"}
    if not root.is_dir() or root.is_symlink():
        return ["publish directory unavailable or symlinked"], 0
    for path in sorted(root.rglob("*")):
        relative = path.relative_to(root).as_posix()
        if path.is_symlink():
            errors.append(relative + ": symbolic link")
            continue
        if path.is_dir():
            continue
        if not path.is_file() or any(part.startswith(".") for part in Path(relative).parts):
            errors.append(relative + ": unsupported or hidden file")
            continue
        if path.suffix.lower() not in KINDS and relative not in {"_headers", "favicon.svg"}:
            errors.append(relative + ": forbidden file type")
            continue
        if path.stat().st_size > 25 * 1024 * 1024:
            errors.append(relative + ": file exceeds 25 MiB")
            continue
        data = path.read_bytes()
        if data.startswith(SIGNATURES) or b"\0" in data:
            errors.append(relative + ": binary content")
            continue
        try:
            value = data.decode("utf-8")
        except UnicodeDecodeError:
            errors.append(relative + ": not UTF-8")
            continue
        if relative == "favicon.svg" and value.strip() != FAVICON:
            errors.append(relative + ": unapproved SVG imagery")
        scanned[relative] = value
        for label, expression in FORBIDDEN.items():
            if re.search(expression, decoded(relative + "\n" + value), re.IGNORECASE):
                errors.append(relative + ": " + label)
    if required - scanned.keys():
        errors.append("required release assets missing")
    try:
        check_release(scanned)
    except (KeyError, ValueError, TypeError, AttributeError) as exc:
        errors.append("data manifest: " + str(exc))
    return errors, len(scanned)


if __name__ == "__main__":
    findings, count = verify(ROOT)
    for finding in findings:
        print(f"- {finding}")
    print("FAIL" if findings else f"PASS ({count} public files)")
    sys.exit(bool(findings))
