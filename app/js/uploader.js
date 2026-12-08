(() => {
  window.WATModules ??= {};
  const W = window.WATModules;
  const columns = ["date", "o", "h", "l", "c", "v", "maShort", "maLong", "benchmark", "rs"];
  const limit = 15 * 1024 * 1024;
  const packLimit = 64 * 1024 * 1024;
  const packMax = 500;

  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const stamp = Date.parse(value);
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
  }

  function csvRows(text) {
    const rows = [];
    let row = [];
    let value = "";
    let quoted = false;
    let closed = false;
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i] ?? "\n";
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') {
          value += '"';
          i++;
        } else if (ch === '"') {
          quoted = false;
          closed = true;
        } else {
          value += ch;
        }
      } else if (ch === "," || ch === "\r" || ch === "\n") {
        row.push(value.trim());
        value = "";
        closed = false;
        if (ch !== ",") {
          if (row.some(Boolean)) rows.push(row);
          row = [];
          if (ch === "\r" && text[i + 1] === "\n") i++;
        }
      } else if (ch === '"' && !value && !closed) {
        quoted = true;
      } else {
        if (closed && !/\s/.test(ch) || ch === '"') throw Error("Invalid CSV quotes");
        if (!closed) value += ch;
      }
    }
    if (quoted) throw Error("Unclosed CSV field");
    const aliases = {open: "o", high: "h", low: "l", close: "c", volume: "v"};
    const header = rows.shift()?.map(key => aliases[key.toLowerCase()] || key.toLowerCase()) || [];
    if (new Set(header).size !== header.length || !["date", "h", "l", "c", "v"].every(key => header.includes(key))) {
      throw Error("CSV header: date,o,h,l,c,v");
    }
    return rows.map((cells, index) => {
      if (cells.length !== header.length) throw Error("CSV row " + (index + 2));
      return Object.fromEntries(header.map((key, i) => [key, cells[i] === "" ? null : cells[i]]));
    });
  }

  function numeric(value) {
    if (value == null || value === "") return null;
    if (typeof value !== "number" && (typeof value !== "string" ||
        !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value))) return NaN;
    return Number(value);
  }

  function normalizeBars(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 100000) throw Error("Expected 1–100,000 bars");
    const dates = new Set();
    return rows.map((row, i) => {
      if (!row || !validDate(row.date) || dates.has(row.date)) throw Error("Invalid or duplicate date #" + (i + 1));
      dates.add(row.date);
      const {date} = row;
      const o = numeric(row.o ?? row.open);
      const h = numeric(row.h ?? row.high);
      const l = numeric(row.l ?? row.low);
      const c = numeric(row.c ?? row.close);
      const v = numeric(row.v ?? row.volume);
      const benchmark = numeric(row.benchmark);
      if (![h, l, c].every(x => Number.isFinite(x) && x > 0 && x <= 1e12) ||
          (o !== null && (!Number.isFinite(o) || o < l || o > h)) ||
          (v !== null && (!Number.isFinite(v) || v < 0 || v > 1e15)) ||
          (benchmark !== null && (!Number.isFinite(benchmark) || benchmark <= 0 || benchmark > 1e12)) ||
          c < l || c > h) throw Error("Invalid OHLCV: " + date);
      return {date, o, h, l, c, v, benchmark};
    }).sort((a, b) => a.date.localeCompare(b.date));
  }

  function weekKey(date) {
    const value = new Date(date);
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
        ...row, maShort: i + 1 >= periods[0] ? short / periods[0] : null,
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
      if (!week) groups.set(key, {...row});
      else {
        week.date = row.date;
        week.h = Math.max(week.h, row.h);
        week.l = Math.min(week.l, row.l);
        week.c = row.c;
        week.benchmark = row.benchmark;
        week.v = week.v === null || row.v === null ? null : week.v + row.v;
      }
    }
    return [...groups.values()];
  }

  function normalizeChart(input, {id, title, interval = "daily", priceBasis = "splitAdjusted"} = {}) {
    if (!input || typeof input !== "object") throw Error("Invalid chart JSON");
    if (input.version !== undefined && input.version !== 1) throw Error("Unsupported chart version");
    const raw = input.interval ?? interval;
    const tf = {d: "daily", "1d": "daily", w: "weekly", "1w": "weekly"}[raw] || raw;
    if (!["daily", "weekly"].includes(tf)) throw Error("Invalid interval");
    const basis = input.priceBasis ?? priceBasis;
    if (!["raw", "splitAdjusted"].includes(basis)) throw Error("Invalid price basis");
    const source = Array.isArray(input) ? {[tf]: input} : input.series ?? {[tf]: input.bars};
    if (!source || Object.keys(source).some(key => !["daily", "weekly"].includes(key))) throw Error("Invalid series");
    const daily = Object.hasOwn(source, "daily") ? normalizeBars(source.daily) : null;
    const weekly = daily ? aggregate(daily) :
      Object.hasOwn(source, "weekly") ? normalizeBars(source.weekly) : null;
    if (!weekly || !daily && new Set(weekly.map(row => weekKey(row.date))).size !== weekly.length) {
      throw Error("Expected at most one weekly bar per week");
    }
    const series = {weekly: indicators(weekly, [10, 40])};
    if (daily) series.daily = indicators(daily, [50, 200]);
    const chartId = id ?? "LOCAL-" + crypto.randomUUID();
    const currency = String(input.currency ?? "USD");
    if (!/^[A-Z]{3}$/.test(currency)) throw Error("Use a three-letter currency code");
    const fallback = title ?? input.title ?? input.symbol ?? "Local chart";
    const tz = String(input.timeZone ?? "UTC").slice(0, 64);
    new Intl.DateTimeFormat("en", {timeZone: tz});
    return {
      version: 1, chartId, instrumentId: chartId, symbol: String(input.symbol ?? chartId).slice(0, 64),
      title: String(fallback).trim().slice(0, 100) || chartId,
      titleEn: String(input.titleEn ?? fallback).trim().slice(0, 100) || chartId,
      currency, timeZone: tz, exchange: String(input.exchange ?? "LOCAL").slice(0, 40), priceBasis: basis,
      volumeUnit: String(input.volumeUnit ?? "shares").slice(0, 40), sourceId: "local", series,
      annotations: (input.annotations ?? []).slice(0, 2000).map((note, index) => {
        if (!validDate(note.startDate) || !validDate(note.knownAt ?? note.startDate) ||
            (note.knownAt ?? note.startDate) < note.startDate) throw Error("Invalid annotation date");
        const price = numeric(note.price);
        if (price !== null && (!Number.isFinite(price) || price <= 0 || price > 1e12)) throw Error("Invalid annotation price");
        return {id: "import-" + index, kind: note.kind === "line" && price ? "line" : "note",
          startDate: note.startDate, knownAt: note.knownAt ?? note.startDate, price,
          text: String(note.text ?? note.tag ?? "").slice(0, 500),
          tagEn: String(note.tagEn ?? note.text ?? note.tag ?? "").slice(0, 500)};
      })
    };
  }

  async function read(file, max = limit) {
    if (!file || file.size > max) throw Error("File size limit: " + Math.round(max / 1048576) + " MiB");
    return new TextDecoder("utf-8", {fatal: true}).decode(await file.arrayBuffer()).replace(/^\uFEFF/, "");
  }

  async function importChart(file, options) {
    const text = await read(file);
    const csv = /\.csv$/i.test(file.name);
    if (!csv && !/\.json$/i.test(file.name)) throw Error("Choose a CSV or JSON file");
    const input = csv ? csvRows(text) : JSON.parse(text);
    const title = options.title.trim() || (csv || Array.isArray(input) ? file.name.replace(/\.[^.]+$/, "") : undefined);
    return normalizeChart(input, {...options, title});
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
        const chart = normalizeChart(raw, {id: "PACK-" + packId + "-" + key, title: String(name)});
        chart.exchange = Array.isArray(raw) || raw.exchange == null ? "PACK" : chart.exchange;
        chart.pack = {id: packId, title, no};
        if (!Array.isArray(raw)) {
          const funds = fundamentalsOf(raw.fundamentals);
          if (funds.length) chart.fundamentals = funds;
          if (raw.summary != null) chart.summary = String(raw.summary).slice(0, 240);
          if (raw.pattern != null) chart.pattern = String(raw.pattern).slice(0, 80);
        }
        charts.push(chart);
      } catch (error) {
        skipped.push({no, reason: String(error && error.message || error).slice(0, 120)});
      }
    });
    if (!charts.length) throw Error("No valid chart in the pack" + (skipped[0] ? " (#" + skipped[0].no + ": " + skipped[0].reason + ")" : ""));
    return {id: packId, title, charts, skipped};
  }

  /* One door for the chart menu: a CSV, a single-chart JSON or a private pack. */
  async function importFile(file, options = {}) {
    const name = file && file.name || "";
    const csv = /\.csv$/i.test(name);
    if (!csv && !/\.json$/i.test(name)) throw Error("Choose a CSV, JSON or .wat-pack.json file");
    const text = await read(file, csv ? limit : packLimit);
    const input = csv ? csvRows(text) : JSON.parse(text);
    if (!csv && input && !Array.isArray(input) && input.format === "wat-pack") {
      return {kind: "pack", ...normalizePack(input)};
    }
    if (file.size > limit) throw Error("File size limit: " + Math.round(limit / 1048576) + " MiB");
    const typed = String(options.title ?? "").trim();
    const title = typed || (csv || Array.isArray(input) ? name.replace(/\.[^.]+$/, "") : undefined);
    return {kind: "chart", chart: normalizeChart(input, {...options, title})};
  }

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], {type}));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function toCSV(rows) {
    return [columns.join(","), ...rows.map(row => columns.map(k => row[k] ?? "").join(","))].join("\n") + "\n";
  }

  W.files = {download, importChart, importFile, normalizeChart, normalizePack, read, toCSV, validDate};
})();
