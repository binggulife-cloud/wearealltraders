(() => {
  window.WATModules ??= {};
  const W = window.WATModules;
  const columns = ["date", "o", "h", "l", "c", "v", "maShort", "maLong", "benchmark", "rs"];
  const limit = 15 * 1024 * 1024;
  const packLimit = 64 * 1024 * 1024;
  const packMax = 500;

  const NULL_TOKENS = new Set(["", "null", "nan", "n/a", "na", "none", "-", "--", "—"]);
  const HEADER_ALIASES = {
    date: "date", time: "date", timestamp: "date", datetime: "date",
    "일자": "date", "날짜": "date", "거래일": "date", "기준일": "date", "일시": "date",
    o: "o", open: "o", "시가": "o",
    h: "h", high: "h", "고가": "h",
    l: "l", low: "l", "저가": "l",
    c: "c", close: "c", "종가": "c", "현재가": "c",
    "adj close": "adjClose", adj_close: "adjClose", adjclose: "adjClose",
    "adjusted close": "adjClose", "수정종가": "adjClose",
    v: "v", volume: "v", vol: "v", "거래량": "v",
    benchmark: "benchmark"
  };
  const KR_HEADERS = new Set(["일자", "날짜", "거래일", "기준일", "시가", "고가", "저가", "종가", "거래량"]);

  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const stamp = Date.parse(value + "T00:00:00Z");
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
  }

  function parseDate(raw) {
    if (raw == null) return null;
    if (typeof raw === "number" && Number.isFinite(raw)) {
      const ms = Math.abs(raw) >= 1e11 ? raw : raw * 1000;
      const iso = new Date(ms).toISOString().slice(0, 10);
      return validDate(iso) ? iso : null;
    }
    const text = String(raw).trim().replace(/^["']|["']$/g, "").trim();
    if (!text || NULL_TOKENS.has(text.toLowerCase())) return null;

    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return validDate(text) ? text : null;
    }

    // ISO datetime (e.g. TradingView 2024-01-02T00:00:00Z or 2024-01-02 09:30:00-05:00)
    const isoLead = text.match(/^(\d{4}-\d{2}-\d{2})[T\s]/);
    if (isoLead) {
      return validDate(isoLead[1]) ? isoLead[1] : null;
    }

    // Compact YYYYMMDD (8 digits, common in KRX / Kiwoom / Stooq)
    const compact = text.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (compact) {
      const iso = `${compact[1]}-${compact[2]}-${compact[3]}`;
      return validDate(iso) ? iso : null;
    }

    // UNIX timestamp in seconds (9-10 digits) or milliseconds (12-13 digits)
    if (/^\d{9,13}(?:\.\d+)?$/.test(text)) {
      const num = Number(text);
      if (Number.isFinite(num)) {
        const ms = num >= 1e11 ? num : num * 1000;
        const iso = new Date(ms).toISOString().slice(0, 10);
        return validDate(iso) ? iso : null;
      }
    }

    // Dotted / slashed / single-digit dates (e.g. KRX/Naver/Kiwoom 2024.01.02, 2024/1/2, 2024.01.02.)
    const sep = text.replace(/\.$/, "").match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T\s].*)?$/);
    if (sep) {
      const iso = `${sep[1]}-${sep[2].padStart(2, "0")}-${sep[3].padStart(2, "0")}`;
      return validDate(iso) ? iso : null;
    }

    return null;
  }

  function parseNumber(value) {
    if (value == null) return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
    if (typeof value !== "string") return NaN;
    const trimmed = value.trim();
    if (NULL_TOKENS.has(trimmed.toLowerCase())) return null;
    // Strip thousands commas, spaces, and optional currency prefixes (KRW/USD)
    const cleaned = trimmed.replace(/[,\s₩$]/g, "");
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) return NaN;
    return Number(cleaned);
  }

  function numeric(value) {
    return parseNumber(value);
  }

  function detectDelimiter(text) {
    const firstLine = (text.split(/\r?\n/, 1)[0] || "");
    const commas = (firstLine.match(/,/g) || []).length;
    const tabs = (firstLine.match(/\t/g) || []).length;
    const semis = (firstLine.match(/;/g) || []).length;
    if (commas >= 3) return ",";
    if (tabs >= 3 && tabs > commas) return "\t";
    if (semis >= 3 && semis > commas) return ";";
    return ",";
  }

  function parseCsvTable(text) {
    const clean = String(text || "").replace(/^\uFEFF/, "");
    const delim = detectDelimiter(clean);
    const rows = [];
    let row = [];
    let value = "";
    let quoted = false;
    let closed = false;
    for (let i = 0; i <= clean.length; i++) {
      const ch = clean[i] ?? "\n";
      if (quoted) {
        if (ch === '"' && clean[i + 1] === '"') {
          value += '"';
          i++;
        } else if (ch === '"') {
          quoted = false;
          closed = true;
        } else {
          value += ch;
        }
      } else if (ch === delim || ch === "\r" || ch === "\n") {
        row.push(value.trim());
        value = "";
        closed = false;
        if (ch !== delim) {
          if (row.some(Boolean)) rows.push(row);
          row = [];
          if (ch === "\r" && clean[i + 1] === "\n") i++;
        }
      } else if (ch === '"' && !value && !closed) {
        quoted = true;
      } else {
        if (closed && !/\s/.test(ch) || ch === '"') throw Error("Invalid CSV quotes");
        if (!closed) value += ch;
      }
    }
    if (quoted) throw Error("Unclosed CSV field");
    return rows;
  }

  function detectCsvFormat(rawHeader) {
    const lower = rawHeader.map(h => h.trim().toLowerCase().replace(/\s+/g, " "));
    if (lower.some(h => KR_HEADERS.has(h))) return "krx";
    if (lower.includes("adj close") || lower.includes("adj_close") || lower.includes("adjclose") || lower.includes("adjusted close")) {
      return "yahoo";
    }
    if (lower.includes("time") || lower.includes("timestamp")) return "tradingview";
    if (lower.includes("date") && lower.includes("open") && lower.includes("close")) return "stooq";
    return "standard";
  }

  function formatLabel(fmt) {
    return {
      tradingview: "TradingView CSV",
      yahoo: "Yahoo Finance CSV",
      stooq: "Stooq CSV",
      krx: "KRX / Korean CSV",
      standard: "OHLCV CSV"
    }[fmt] || "OHLCV CSV";
  }

  function csvRows(text) {
    const table = parseCsvTable(text);
    const rawHeader = table.shift() || [];
    if (!rawHeader.length) throw Error("Empty CSV file");
    const fmt = detectCsvFormat(rawHeader);

    const colIndex = {};
    rawHeader.forEach((raw, idx) => {
      const norm = raw.trim().toLowerCase().replace(/\s+/g, " ");
      const mapped = HEADER_ALIASES[norm];
      if (mapped && colIndex[mapped] === undefined) colIndex[mapped] = idx;
    });

    if (!["date", "h", "l", "c"].every(key => colIndex[key] !== undefined)) {
      throw Error("CSV header must include date/time and OHLC columns (TradingView, Yahoo Finance, Stooq, KRX, or date,o,h,l,c,v)");
    }

    const out = [];
    const seenDates = new Map();
    let skipped = 0;

    for (let i = 0; i < table.length; i++) {
      const cells = table[i];
      const cell = (key) => {
        const idx = colIndex[key];
        return idx !== undefined && idx < cells.length ? cells[idx] : null;
      };
      const date = parseDate(cell("date"));
      if (!date) { skipped++; continue; }

      const o = parseNumber(cell("o"));
      const h = parseNumber(cell("h"));
      const l = parseNumber(cell("l"));
      const c = parseNumber(cell("c"));
      const vRaw = parseNumber(cell("v"));
      const benchmark = parseNumber(cell("benchmark"));

      // Safely skip null/NaN or non-positive OHLC rows (e.g. Yahoo Finance null rows or KRX halted days)
      if (![h, l, c].every(x => x !== null && Number.isFinite(x) && x > 0 && x <= 1e12)) {
        skipped++;
        continue;
      }

      const openVal = (o !== null && Number.isFinite(o) && o > 0 && o <= 1e12) ? o : null;
      const hi = Math.max(h, c, openVal ?? h);
      const lo = Math.min(l, c, openVal ?? l);
      const vol = (vRaw !== null && Number.isFinite(vRaw) && vRaw >= 0 && vRaw <= 1e15) ? vRaw : null;
      const bench = (benchmark !== null && Number.isFinite(benchmark) && benchmark > 0 && benchmark <= 1e12) ? benchmark : null;

      const bar = { date, o: openVal, h: hi, l: lo, c, v: vol, benchmark: bench };
      if (seenDates.has(date)) {
        out[seenDates.get(date)] = bar;
      } else {
        seenDates.set(date, out.length);
        out.push(bar);
      }
    }

    if (!out.length) throw Error("No valid OHLCV rows found in CSV");
    out._csvMeta = { format: fmt, label: formatLabel(fmt), skipped };
    return out;
  }

  function inferInterval(bars) {
    if (!Array.isArray(bars) || bars.length < 2) return "daily";
    const sorted = bars.slice().sort((a, b) => a.date.localeCompare(b.date));
    const gaps = [];
    for (let i = 1; i < sorted.length && gaps.length < 60; i++) {
      const a = Date.parse(sorted[i - 1].date + "T00:00:00Z");
      const b = Date.parse(sorted[i].date + "T00:00:00Z");
      const days = Math.round((b - a) / 86400000);
      if (days > 0) gaps.push(days);
    }
    if (!gaps.length) return "daily";
    gaps.sort((x, y) => x - y);
    const median = gaps[Math.floor(gaps.length / 2)];
    return median >= 5 ? "weekly" : "daily";
  }

  function normalizeBars(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 100000) throw Error("Expected 1–100,000 bars");
    const dates = new Set();
    return rows.map((row, i) => {
      const date = row ? parseDate(row.date ?? row.time) : null;
      if (!row || !date || dates.has(date)) throw Error("Invalid or duplicate date #" + (i + 1));
      dates.add(date);
      const o = numeric(row.o ?? row.open);
      const h = numeric(row.h ?? row.high);
      const l = numeric(row.l ?? row.low);
      const c = numeric(row.c ?? row.close);
      const v = numeric(row.v ?? row.volume);
      const benchmark = numeric(row.benchmark);
      if (![h, l, c].every(x => x !== null && Number.isFinite(x) && x > 0 && x <= 1e12) ||
          (o !== null && (!Number.isFinite(o) || o < l || o > h)) ||
          (v !== null && (!Number.isFinite(v) || v < 0 || v > 1e15)) ||
          (benchmark !== null && (!Number.isFinite(benchmark) || benchmark <= 0 || benchmark > 1e12)) ||
          c < l || c > h) throw Error("Invalid OHLCV: " + date);
      return { date, o, h, l, c, v, benchmark };
    }).sort((a, b) => a.date.localeCompare(b.date));
  }

  function weekKey(date) {
    const value = new Date(date + "T00:00:00Z");
    value.setUTCDate(value.getUTCDate() - (value.getUTCDay() + 6) % 7);
    return value.toISOString().slice(0, 10);
  }

  function indicators(rows, periods) {
    const first = rows.find(row => row.benchmark !== null);
    const base = first && first.c / first.benchmark;
    let short = 0;
    let long = 0;
    return rows.map((row, i) => {
      short += row.c - (rows[i - periods[0]]?.c ?? 0);
      long += row.c - (rows[i - periods[1]]?.c ?? 0);
      return {
        ...row,
        maShort: i + 1 >= periods[0] ? short / periods[0] : null,
        maLong: i + 1 >= periods[1] ? long / periods[1] : null,
        rs: base && row.benchmark ? row.c / row.benchmark / base * 100 : null
      };
    });
  }

  function aggregate(daily) {
    const groups = new Map();
    for (const row of daily) {
      const key = weekKey(row.date);
      const week = groups.get(key);
      if (!week) {
        groups.set(key, { ...row });
      } else {
        week.date = row.date;
        if (week.o === null && row.o !== null) week.o = row.o;
        week.h = Math.max(week.h, row.h);
        week.l = Math.min(week.l, row.l);
        week.c = row.c;
        week.benchmark = row.benchmark;
        week.v = (week.v === null && row.v === null) ? null : (week.v ?? 0) + (row.v ?? 0);
      }
    }
    return [...groups.values()];
  }

  function normalizeChart(input, { id, title, interval = "daily", priceBasis = "splitAdjusted", currency: optCurrency, exchange: optExchange } = {}) {
    if (!input || typeof input !== "object") throw Error("Invalid chart JSON");
    if (input.version !== undefined && input.version !== 1) throw Error("Unsupported chart version");
    const csvMeta = Array.isArray(input) ? input._csvMeta : null;
    let raw = input.interval ?? interval;
    if (raw === "auto") {
      const sample = Array.isArray(input) ? input : (input.bars || null);
      raw = sample ? inferInterval(sample) : "daily";
    }
    const tf = { d: "daily", "1d": "daily", w: "weekly", "1w": "weekly" }[raw] || raw;
    if (!["daily", "weekly"].includes(tf)) throw Error("Invalid interval");
    const basis = input.priceBasis ?? priceBasis;
    if (!["raw", "splitAdjusted"].includes(basis)) throw Error("Invalid price basis");
    const source = Array.isArray(input) ? { [tf]: input } : input.series ?? { [tf]: input.bars };
    if (!source || Object.keys(source).some(key => !["daily", "weekly"].includes(key))) throw Error("Invalid series");
    const daily = Object.hasOwn(source, "daily") ? normalizeBars(source.daily) : null;
    const weekly = daily ? aggregate(daily) :
      Object.hasOwn(source, "weekly") ? normalizeBars(source.weekly) : null;
    if (!weekly || !daily && new Set(weekly.map(row => weekKey(row.date))).size !== weekly.length) {
      throw Error("Expected at most one weekly bar per week");
    }
    const series = { weekly: indicators(weekly, [10, 40]) };
    if (daily) series.daily = indicators(daily, [50, 200]);
    const chartId = id ?? "LOCAL-" + crypto.randomUUID();
    const defaultCurrency = csvMeta && csvMeta.format === "krx" ? "KRW" : "USD";
    const defaultExchange = csvMeta && csvMeta.format === "krx" ? "KRX" : "LOCAL";
    const currency = String(input.currency ?? optCurrency ?? defaultCurrency);
    if (!/^[A-Z]{3}$/.test(currency)) throw Error("Use a three-letter currency code");
    const fallback = title ?? input.title ?? input.symbol ?? "Local chart";
    const tz = String(input.timeZone ?? (defaultCurrency === "KRW" ? "Asia/Seoul" : "UTC")).slice(0, 64);
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return {
      version: 1, chartId, instrumentId: chartId, symbol: String(input.symbol ?? chartId).slice(0, 64),
      title: String(fallback).trim().slice(0, 100) || chartId,
      titleEn: String(input.titleEn ?? fallback).trim().slice(0, 100) || chartId,
      currency, timeZone: tz, exchange: String(input.exchange ?? optExchange ?? defaultExchange).slice(0, 40), priceBasis: basis,
      volumeUnit: String(input.volumeUnit ?? "shares").slice(0, 40), sourceId: "local", series,
      annotations: (input.annotations ?? []).slice(0, 2000).map((note, index) => {
        if (!validDate(note.startDate) || !validDate(note.knownAt ?? note.startDate) ||
            (note.knownAt ?? note.startDate) < note.startDate) throw Error("Invalid annotation date");
        const price = numeric(note.price);
        if (price !== null && (!Number.isFinite(price) || price <= 0 || price > 1e12)) throw Error("Invalid annotation price");
        return {
          id: "import-" + index, kind: note.kind === "line" && price ? "line" : "note",
          startDate: note.startDate, knownAt: note.knownAt ?? note.startDate, price,
          text: String(note.text ?? note.tag ?? "").slice(0, 500),
          tagEn: String(note.tagEn ?? note.text ?? note.tag ?? "").slice(0, 500)
        };
      })
    };
  }

  async function read(file, max = limit) {
    if (!file || file.size > max) throw Error("File size limit: " + Math.round(max / 1048576) + " MiB");
    return new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()).replace(/^\uFEFF/, "");
  }

  async function importChart(file, options = {}) {
    const text = await read(file);
    const csv = /\.csv$/i.test(file.name);
    if (!csv && !/\.json$/i.test(file.name)) throw Error("Choose a CSV or JSON file");
    const input = csv ? csvRows(text) : JSON.parse(text);
    const typed = String(options.title ?? "").trim();
    const title = typed || (csv || Array.isArray(input) ? file.name.replace(/\.[^.]+$/, "") : undefined);
    return normalizeChart(input, { ...options, title });
  }

  /* ---- private chart pack: { format: "wat-pack", version: 1, title, charts: [...] } ----
     A pack is only ever read from a file the user picks on their own machine (or their own
     Drive desktop folder). Nothing here fetches one, and the public bundle ships none. */
  function hash8(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36).toUpperCase().padStart(7, "0");
  }

  function fundamentalsOf(list) {
    if (!Array.isArray(list)) return [];
    const opt = value => {
      const n = numeric(value);
      return n === null || !Number.isFinite(n) || Math.abs(n) > 1e12 ? null : n;
    };
    return list.slice(0, 120).filter(q => q && validDate(q.date) && Number.isFinite(numeric(q.eps))).map(q => ({
      quarter: String(q.quarter ?? q.date.slice(2, 7)).slice(0, 8), date: q.date, eps: numeric(q.eps),
      epsYoY: opt(q.epsYoY), salesM: opt(q.salesM) ?? 0, salesYoY: opt(q.salesYoY)
    })).sort((a, b) => a.date.localeCompare(b.date));
  }

  function normalizePack(input) {
    if (!input || typeof input !== "object" || Array.isArray(input) || input.format !== "wat-pack") throw Error("Not a wat-pack file");
    if (input.version !== 1) throw Error("Unsupported pack version");
    if (!Array.isArray(input.charts) || !input.charts.length || input.charts.length > packMax) throw Error("Expected 1–" + packMax + " charts in a pack");
    const title = String(input.title ?? "").trim().slice(0, 80) || "Private pack";
    const packId = hash8(String(input.id ?? title));
    const seen = new Set();
    const charts = [];
    const skipped = [];
    input.charts.forEach((raw, index) => {
      const no = index + 1;
      try {
        if (!raw || typeof raw !== "object") throw Error("Invalid chart entry");
        let key = String((Array.isArray(raw) ? "" : raw.id ?? raw.chartId ?? "") || no).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || String(no);
        if (seen.has(key)) key += "-" + no;
        seen.add(key);
        const name = Array.isArray(raw) ? title + " #" + no : raw.title ?? raw.symbol ?? title + " #" + no;
        const chart = normalizeChart(raw, { id: "PACK-" + packId + "-" + key, title: String(name) });
        chart.exchange = Array.isArray(raw) || raw.exchange == null ? "PACK" : chart.exchange;
        chart.pack = { id: packId, title, no };
        if (!Array.isArray(raw)) {
          const funds = fundamentalsOf(raw.fundamentals);
          if (funds.length) chart.fundamentals = funds;
          if (raw.summary != null) chart.summary = String(raw.summary).slice(0, 240);
          if (raw.pattern != null) chart.pattern = String(raw.pattern).slice(0, 80);
        }
        charts.push(chart);
      } catch (error) {
        skipped.push({ no, reason: String(error && error.message || error).slice(0, 120) });
      }
    });
    if (!charts.length) throw Error("No valid chart in the pack" + (skipped[0] ? " (#" + skipped[0].no + ": " + skipped[0].reason + ")" : ""));
    return { id: packId, title, charts, skipped };
  }

  /* One door for the chart menu & drag-and-drop: CSV, single-chart JSON, or private pack. */
  async function importFile(file, options = {}) {
    const name = file && file.name || "";
    const csv = /\.csv$/i.test(name);
    if (!csv && !/\.json$/i.test(name)) throw Error("Choose a CSV, JSON or .wat-pack.json file");
    const text = await read(file, csv ? limit : packLimit);
    const input = csv ? csvRows(text) : JSON.parse(text);
    if (!csv && input && !Array.isArray(input) && input.format === "wat-pack") {
      return { kind: "pack", ...normalizePack(input) };
    }
    if (file.size > limit) throw Error("File size limit: " + Math.round(limit / 1048576) + " MiB");
    const typed = String(options.title ?? "").trim();
    const title = typed || (csv || Array.isArray(input) ? name.replace(/\.[^.]+$/, "") : undefined);
    const chart = normalizeChart(input, { ...options, title });
    return {
      kind: "chart",
      chart,
      meta: csv ? input._csvMeta : { format: "json", label: "JSON", skipped: 0 }
    };
  }

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function toCSV(rows) {
    return [columns.join(","), ...rows.map(row => columns.map(k => row[k] ?? "").join(","))].join("\n") + "\n";
  }

  W.files = {
    aggregate,
    csvRows,
    detectCsvFormat,
    download,
    importChart,
    importFile,
    indicators,
    inferInterval,
    normalizeChart,
    normalizePack,
    parseDate,
    parseNumber,
    read,
    toCSV,
    validDate
  };
})();
