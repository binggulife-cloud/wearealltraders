/* ==========================================================================
   We Are All Traders — 3-tier AI Connect (Local · BYOK · Web Handoff · MCP)
   1. Local instant (default): 0ms, free, 0 external requests.
   2. BYOK direct browser call: 6 providers (Gemini, OpenAI, Anthropic, xAI,
      OpenRouter, local Ollama). Keys live in session memory by default and
      only persist to localStorage('wat_byok_v1') when explicitly opted in.
      Keys are NEVER placed in scene/workspace/.wat.json or Drive sync.
   3. 0-setup Web AI handoff: one-click copy prompt + open ChatGPT / Gemini /
      Claude / Grok + inline JSON patch validator & atomic apply.
   4. Local wat-mcp bridge: seamless link to the existing mcpDialog.
   ========================================================================== */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'wat_byok_v1';
  const $ = (id) => document.getElementById(id);
  const store = () => global.WATStore;
  const app = () => global.WATApp;
  const cz = () => global.WATCustomizer;
  const t = (en, ko) => (global.WATI18n ? global.WATI18n.t(en, ko) : en);

  const PROVIDERS = {
    gemini: {
      id: 'gemini',
      label: 'Google Gemini',
      short: 'Gemini',
      badge: '추천 · 무료 AI Studio 키',
      defaultModel: 'gemini-2.5-flash',
      needsKey: true,
      guideUrl: 'https://aistudio.google.com/apikey',
      guideText: 'Get free AI Studio key in 30s ↗',
      guideTextKo: '30초 무료 AI Studio 키 발급 ↗',
      note: 'Calls Google AI Studio directly from your browser with a free key.',
      noteKo: 'Google AI Studio 무료 키로 브라우저에서 직접 호출합니다.'
    },
    openai: {
      id: 'openai',
      label: 'OpenAI (GPT)',
      short: 'GPT',
      badge: 'BYOK',
      defaultModel: 'gpt-4.1-mini',
      needsKey: true,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      note: 'Editable model name (e.g. gpt-4.1-mini, gpt-4o-mini).',
      noteKo: '모델명을 직접 바꿀 수 있어요 (예: gpt-4.1-mini, gpt-4o-mini).'
    },
    anthropic: {
      id: 'anthropic',
      label: 'Anthropic (Claude)',
      short: 'Claude',
      badge: 'Direct Browser',
      defaultModel: 'claude-sonnet-4-20250514',
      needsKey: true,
      endpoint: 'https://api.anthropic.com/v1/messages',
      note: 'Calls Anthropic directly from browser via anthropic-dangerous-direct-browser-access.',
      noteKo: 'anthropic-dangerous-direct-browser-access 헤더로 브라우저에서 직접 호출합니다.'
    },
    xai: {
      id: 'xai',
      label: 'xAI (Grok)',
      short: 'Grok',
      badge: 'BYOK',
      defaultModel: 'grok-3-mini',
      needsKey: true,
      endpoint: 'https://api.x.ai/v1/chat/completions',
      note: 'Calls xAI OpenAI-compatible endpoint directly.',
      noteKo: 'xAI OpenAI 호환 엔드포인트로 직접 호출합니다.'
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      short: 'OpenRouter',
      badge: 'Multi-model',
      defaultModel: 'google/gemini-2.5-flash',
      needsKey: true,
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      note: 'Access multiple models with one OpenRouter key.',
      noteKo: 'OpenRouter 키 하나로 여러 모델을 선택할 수 있어요.'
    },
    ollama: {
      id: 'ollama',
      label: 'Local Ollama',
      short: 'Ollama',
      badge: 'No Key · Local',
      defaultModel: 'qwen2.5-coder:7b',
      needsKey: false,
      endpoint: 'http://localhost:11434/api/chat',
      note: 'Connects directly to your local http://localhost:11434 (no API key needed).',
      noteKo: '내 컴퓨터의 http://localhost:11434 로 직접 연결합니다. 키가 필요 없어요.'
    }
  };

  const WEB_AIS = [
    { id: 'chatgpt', label: 'Open in ChatGPT', labelKo: 'ChatGPT에서 열기', short: 'ChatGPT', url: 'https://chatgpt.com/' },
    { id: 'gemini', label: 'Open in Gemini', labelKo: 'Gemini에서 열기', short: 'Gemini', url: 'https://gemini.google.com/app' },
    { id: 'claude', label: 'Open in Claude', labelKo: 'Claude에서 열기', short: 'Claude', url: 'https://claude.ai/new' },
    { id: 'grok', label: 'Open in Grok', labelKo: 'Grok에서 열기', short: 'Grok', url: 'https://grok.com/' }
  ];

  const RESPONSE_SCHEMA_DOC = [
    '## 응답 형식 (엄격한 JSON 객체 하나만 출력)',
    '반드시 아래 JSON 스키마에 맞는 단일 JSON 객체만 반환하세요. 마크다운 설명이나 여분 텍스트를 넣지 마세요.',
    '{',
    '  "reply": "사용자에게 보여줄 한국어 한두 문장 설명",',
    '  "patch": { /* 선택: 허용 어휘의 선언적 scene 패치 (preset, theme, barStyle, scale, style, panels, overlays, ui, card, modules, layout, indicatorsAdd, annotationsAdd) */ },',
    '  "indicator": { "id": "custom-id", "name": "지표 이름", "code": "function compute({bars,tf,fundamentals,helpers}){ return {lines:[],bands:[],highlights:[],markers:[],badges:[]}; }" },',
    '  "annotation": { "type": "callout", "barIndex": 60, "price": 72.5, "label": "라벨", "sub": "설명" },',
    '  "inlineActions": [',
    '    { "label": "버튼 이름", "say": "로컬 명령 문장" },',
    '    { "label": "패치 적용 버튼", "patch": { "barStyle": "candle" } }',
    '  ]',
    '}',
    'patch, indicator, annotation, inlineActions는 필요한 것만 포함하세요. 확실하지 않은 키는 절대 넣지 마세요.'
  ].join('\n');

  /* Session-memory state by default; never placed inside WATStore. */
  const state = {
    mode: 'local', // 'local' | 'byok'
    provider: 'gemini',
    model: PROVIDERS.gemini.defaultModel,
    secret: '',
    remember: false,
    busy: false
  };

  function loadRemembered() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      if (saved.provider && PROVIDERS[saved.provider]) state.provider = saved.provider;
      if (typeof saved.model === 'string' && saved.model.trim()) state.model = saved.model.trim();
      if (typeof saved.secret === 'string') state.secret = saved.secret;
      if (saved.mode === 'byok' || saved.mode === 'local') state.mode = saved.mode;
      state.remember = true;
    } catch (e) { /* ignore malformed storage */ }
  }

  function persistState() {
    try {
      if (!global.localStorage) return;
      if (state.remember) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify({
          mode: state.mode,
          provider: state.provider,
          model: state.model,
          secret: state.secret
        }));
      } else {
        global.localStorage.removeItem(STORAGE_KEY);
      }
    } catch (e) { /* ignore storage quota/privacy errors */ }
  }

  function getProvider(id) {
    return PROVIDERS[id || state.provider] || PROVIDERS.gemini;
  }

  function isByokReady() {
    if (state.mode !== 'byok') return false;
    const p = getProvider();
    return p.needsKey ? Boolean(state.secret && state.secret.trim()) : true;
  }

  function buildStructuredPrompt(requestText) {
    const s = store();
    const base = cz().buildPromptForAI(requestText);
    const inds = (s.indicators && Array.isArray(s.indicators.items) ? s.indicators.items : [])
      .map((item) => ({ id: item.id, name: item.name, enabled: Boolean(item.enabled) }));
    return [
      base,
      '',
      '## 현재 지표 목록',
      JSON.stringify(inds),
      '',
      RESPONSE_SCHEMA_DOC
    ].join('\n');
  }

  function buildSystemPrompt() {
    return [
      'You are the chart-studio assistant for We Are All Traders.',
      'Return ONLY a valid JSON object matching { "reply": string, "patch"?: object, "indicator"?: object, "annotation"?: object, "inlineActions"?: array }.',
      'Use only the allowed scene vocabulary. Keep reply concise in Korean (1-2 sentences).',
      'Educational and research tool only; never provide investment advice.'
    ].join(' ');
  }

  function extractJsonText(raw) {
    const str = String(raw || '').trim();
    if (!str) throw new Error('AI 응답이 비어 있어요.');
    const fence = str.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) return fence[1].trim();
    const first = str.indexOf('{');
    const last = str.lastIndexOf('}');
    if (first >= 0 && last > first) return str.slice(first, last + 1);
    return str;
  }

  const DIRECT_PATCH_KEYS = new Set([
    'preset', 'layer', 'theme', 'barStyle', 'scale', 'style', 'panels',
    'overlays', 'ui', 'card', 'modules', 'layout', 'indicatorsAdd', 'annotationsAdd', 'ops'
  ]);

  function normalizePayload(rawInput) {
    let obj = rawInput;
    if (typeof rawInput === 'string') {
      obj = JSON.parse(extractJsonText(rawInput));
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('JSON 객체 형식이 아니에요.');
    }

    const looksStructured = 'reply' in obj || 'patch' in obj || 'indicator' in obj || 'annotation' in obj || 'inlineActions' in obj;
    const reply = typeof obj.reply === 'string' && obj.reply.trim()
      ? obj.reply.trim().slice(0, 600)
      : 'AI 응답을 적용했어요.';

    let combined = null;
    if (looksStructured) {
      if (obj.patch && typeof obj.patch === 'object' && !Array.isArray(obj.patch)) {
        combined = JSON.parse(JSON.stringify(obj.patch));
      }
    } else if (Object.keys(obj).some((k) => DIRECT_PATCH_KEYS.has(k))) {
      combined = JSON.parse(JSON.stringify(obj));
    }

    if (obj.indicator && typeof obj.indicator === 'object' && !Array.isArray(obj.indicator)) {
      if (!combined) combined = {};
      if (!Array.isArray(combined.indicatorsAdd)) combined.indicatorsAdd = [];
      combined.indicatorsAdd.push(obj.indicator);
    }

    if (obj.annotation && typeof obj.annotation === 'object' && !Array.isArray(obj.annotation)) {
      if (!combined) combined = {};
      if (!Array.isArray(combined.annotationsAdd)) combined.annotationsAdd = [];
      combined.annotationsAdd.push(Object.assign({}, obj.annotation, { tier: 'ai' }));
    }

    if (combined && Array.isArray(combined.annotationsAdd)) {
      combined.annotationsAdd = combined.annotationsAdd.map((a) => (
        a && typeof a === 'object' ? Object.assign({}, a, { tier: 'ai' }) : a
      ));
    }

    const inlineActions = Array.isArray(obj.inlineActions)
      ? obj.inlineActions
        .filter((a) => a && typeof a === 'object' && typeof a.label === 'string' && a.label.trim())
        .slice(0, 6)
        .map((a) => ({
          label: a.label.trim().slice(0, 32),
          say: typeof a.say === 'string' && a.say.trim() ? a.say.trim().slice(0, 120) : null,
          patch: a.patch && typeof a.patch === 'object' && !Array.isArray(a.patch) ? a.patch : null
        }))
        .filter((a) => a.say || a.patch)
      : [];

    return { reply, patch: combined, inlineActions };
  }

  function applyAiPayload(rawInput, label) {
    const parsed = normalizePayload(rawInput);
    if (!parsed.patch || Object.keys(parsed.patch).length === 0) {
      return {
        ok: true,
        reply: parsed.reply,
        diffLines: [],
        patch: null,
        inlineActions: parsed.inlineActions,
        changed: false
      };
    }

    const check = cz().validatePatchOnCopy(parsed.patch);
    if (!check.ok) {
      return {
        ok: false,
        reply: parsed.reply,
        errors: check.errors || ['패치 검증 실패'],
        inlineActions: parsed.inlineActions,
        changed: false
      };
    }

    const diffLines = cz().applyValidatedPatch(parsed.patch, label || ('AI · ' + getProvider().short));
    return {
      ok: true,
      reply: parsed.reply,
      diffLines,
      patch: parsed.patch,
      inlineActions: parsed.inlineActions,
      changed: diffLines.length > 0
    };
  }

  async function callProvider(requestText) {
    const p = getProvider();
    if (p.needsKey && (!state.secret || !state.secret.trim())) {
      throw new Error(p.label + ' API 키를 먼저 입력해 주세요.');
    }
    const model = (state.model || p.defaultModel).trim();
    const secret = (state.secret || '').trim();
    const systemPrompt = buildSystemPrompt();
    const userPrompt = buildStructuredPrompt(requestText);

    let url;
    let headers;
    let body;

    if (p.id === 'gemini') {
      url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      headers = {
        'Content-Type': 'application/json',
        'x-goog-api-key': secret
      };
      body = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json'
        }
      };
    } else if (p.id === 'anthropic') {
      url = p.endpoint;
      headers = {
        'Content-Type': 'application/json',
        'x-api-key': secret,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      };
      body = {
        model,
        max_tokens: 2048,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }]
      };
    } else if (p.id === 'ollama') {
      url = p.endpoint;
      headers = { 'Content-Type': 'application/json' };
      body = {
        model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      };
    } else {
      // openai, xai, openrouter (OpenAI-compatible Chat Completions)
      url = p.endpoint;
      headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + secret
      };
      if (p.id === 'openrouter') {
        headers['X-Title'] = 'We Are All Traders';
      }
      body = {
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      };
    }

    const res = await global.fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      let detail = 'HTTP ' + res.status;
      try {
        const errJson = await res.json();
        const msg = (errJson && errJson.error && (errJson.error.message || errJson.error)) || errJson.message;
        if (typeof msg === 'string' && msg.trim()) detail += ' · ' + msg.trim().slice(0, 140);
      } catch (e) { /* keep status */ }
      throw new Error(p.label + ' 호출 실패 (' + detail + ')');
    }

    const data = await res.json();
    if (p.id === 'gemini') {
      const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      if (!Array.isArray(parts) || !parts.length) throw new Error('Gemini 응답에서 텍스트를 찾지 못했어요.');
      return parts.map((x) => x.text || '').join('\n');
    }
    if (p.id === 'anthropic') {
      const blocks = data && data.content;
      if (!Array.isArray(blocks) || !blocks.length) throw new Error('Claude 응답에서 텍스트를 찾지 못했어요.');
      return blocks.filter((b) => b.type === 'text').map((b) => b.text || '').join('\n');
    }
    if (p.id === 'ollama') {
      const text = data && data.message && data.message.content;
      if (typeof text !== 'string') throw new Error('Ollama 응답에서 텍스트를 찾지 못했어요.');
      return text;
    }
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof content !== 'string') throw new Error(p.label + ' 응답에서 텍스트를 찾지 못했어요.');
    return content;
  }

  async function ask(requestText) {
    if (!isByokReady()) {
      throw new Error('BYOK 연결이 활성화되지 않았어요.');
    }
    if (state.busy) {
      throw new Error('이전 AI 요청을 처리하는 중이에요.');
    }
    state.busy = true;
    syncUi();
    try {
      const rawText = await callProvider(requestText);
      const p = getProvider();
      return applyAiPayload(rawText, 'AI · ' + p.short);
    } finally {
      state.busy = false;
      syncUi();
    }
  }

  function openWebHandoff(targetId, requestText, onAfter) {
    const target = WEB_AIS.find((w) => w.id === targetId);
    if (!target) return;
    const prompt = buildStructuredPrompt(requestText);
    app().copy(prompt, target.short + '용 프롬프트를 복사했어요. 열린 탭에 그대로 붙여 넣으세요.');
    try {
      global.open(target.url, '_blank', 'noopener,noreferrer');
    } catch (e) { /* popup blocked — prompt is already copied */ }
    if (typeof onAfter === 'function') onAfter(target);
  }

  /* ---- Dialog & Status UI ---- */
  function syncStatusChips() {
    const ready = isByokReady();
    const p = getProvider();
    const mcpLinked = Boolean((global.WATMcp && global.WATMcp.isLinked()) || ($('btnMcpOpen') && $('btnMcpOpen').dataset.linked === 'true'));

    let shortLabel = t('Local Instant', '로컬 즉시');
    let barText = t('AI · Local', 'AI · 로컬');
    let subText = t('Local rules · 0 model calls · 0 logs', '로컬 규칙 · 모델 호출 0 · 서버 로그 0');

    if (state.busy) {
      shortLabel = p.short + '…';
      barText = 'AI · ' + p.short + '…';
      subText = t('Waiting for ' + p.label + '…', p.label + ' 응답 대기 중…');
    } else if (ready) {
      shortLabel = p.short + t(' Direct', ' 직결');
      barText = 'AI · ' + p.short;
      subText = t('Local-first + ' + p.label + ' (' + (state.model || p.defaultModel) + ')', '로컬 우선 + ' + p.label + ' (' + (state.model || p.defaultModel) + ')');
    } else if (mcpLinked) {
      shortLabel = t('MCP Linked', 'MCP 연결됨');
      barText = 'AI · MCP';
      subText = t('Local rules + wat-mcp agent connected', '로컬 규칙 + wat-mcp 에이전트 연결됨');
    }

    const headerAi = $('btnChat');
    if (headerAi) headerAi.dataset.linked = String(ready || mcpLinked);

    const chatBtn = $('btnAiConnectChat');
    if (chatBtn) {
      chatBtn.dataset.linked = String(ready || mcpLinked);
      const lbl = chatBtn.querySelector('span');
      if (lbl) lbl.textContent = ready ? 'AI · ' + p.short : (mcpLinked ? 'AI · MCP' : t('AI Connect', 'AI 연결'));
    }
    const barBtn = $('btnAiConnectBar');
    if (barBtn) {
      barBtn.dataset.linked = String(ready || mcpLinked);
      const lbl = barBtn.querySelector('span');
      if (lbl) lbl.textContent = barText;
    }
    const chatSub = $('chatSubStatus');
    if (chatSub) chatSub.textContent = subText;

    const modalStatus = $('aiConnectStatus');
    if (modalStatus) {
      if (ready) {
        modalStatus.textContent = t(
          '✓ ' + p.label + ' (' + (state.model || p.defaultModel) + ') active · ' + (state.remember ? 'Saved in browser (wat_byok_v1)' : 'Session memory (clears on close)'),
          '✓ ' + p.label + ' (' + (state.model || p.defaultModel) + ') 직결 활성 · ' + (state.remember ? '이 브라우저에 저장됨 (wat_byok_v1)' : '세션 메모리 (탭 닫으면 파기)')
        );
        modalStatus.className = 'status-line ok';
      } else if (state.mode === 'byok' && p.needsKey) {
        modalStatus.textContent = t(
          'Enter your ' + p.label + ' API key for direct browser fallback. (0 external requests right now)',
          p.label + ' API 키를 입력하면 로컬 파서로 못 읽는 문장을 브라우저에서 직접 호출해요. (현재 외부 요청 0건)'
        );
        modalStatus.className = 'status-line';
      } else {
        modalStatus.textContent = t(
          'Mode 1 · Local instant engine active (0ms · Free · 0 external AI requests)',
          '모드 1 · 로컬 즉시 엔진 사용 중 (0ms · 무료 · 외부 AI 요청 0건)'
        );
        modalStatus.className = 'status-line';
      }
    }

    const mcpNote = $('aiMcpSummary');
    if (mcpNote) {
      mcpNote.textContent = mcpLinked
        ? t('✓ Local wat-mcp bridge is connected to this tab.', '✓ 로컬 wat-mcp 브리지가 이 탭에 연결되어 있어요.')
        : t('Not connected · Run wat-mcp in your terminal and enter the port and one-time code.', '현재 미연결 · 터미널에서 wat-mcp를 실행하고 포트와 1회 코드를 입력해 연결합니다.');
    }

    return shortLabel;
  }

  function syncProviderForm() {
    const p = getProvider();
    const sel = $('aiProvider');
    const modelInput = $('aiModel');
    const keyInput = $('aiSecretInput');
    const keyRow = $('aiSecretField');
    const guideLink = $('aiProviderGuide');
    const noteEl = $('aiProviderNote');
    const rememberChk = $('chkAiRemember');
    const modeLocal = $('aiModeLocal');
    const modeByok = $('aiModeByok');
    const byokFields = $('aiByokFields');

    if (sel) sel.value = p.id;
    if (modelInput) {
      modelInput.value = state.model || p.defaultModel;
      modelInput.placeholder = p.defaultModel;
    }
    if (keyInput) {
      keyInput.value = state.secret;
      keyInput.disabled = !p.needsKey;
      keyInput.placeholder = p.needsKey
        ? t('Paste your API key for direct browser calls', '브라우저에서 직접 호출할 키를 붙여 넣으세요')
        : t('Local Ollama does not need an API key', '로컬 Ollama는 API 키가 필요 없어요');
    }
    if (keyRow) keyRow.classList.toggle('is-muted', !p.needsKey);
    if (guideLink) {
      if (p.guideUrl) {
        guideLink.href = p.guideUrl;
        guideLink.textContent = t(p.guideText || 'API Key Guide ↗', p.guideTextKo || '발급 가이드 ↗');
        guideLink.hidden = false;
      } else {
        guideLink.hidden = true;
      }
    }
    if (noteEl) noteEl.textContent = t(p.note, p.noteKo || p.note);
    if (rememberChk) rememberChk.checked = state.remember;
    if (modeLocal) modeLocal.setAttribute('aria-pressed', String(state.mode === 'local'));
    if (modeByok) modeByok.setAttribute('aria-pressed', String(state.mode === 'byok'));
    if (byokFields) byokFields.classList.toggle('is-inactive', state.mode !== 'byok');
  }

  function syncUi() {
    syncProviderForm();
    syncStatusChips();
  }

  function bindDialog() {
    const dlg = $('aiConnectDialog');
    if (!dlg) return;

    const openBtns = [$('btnAiConnectChat'), $('btnAiConnectBar')].filter(Boolean);
    openBtns.forEach((btn) => btn.addEventListener('click', () => AiConnect.open()));

    // Tabs inside AI Connect dialog
    const tabBtns = dlg.querySelectorAll('[data-ai-tab]');
    const panes = {
      connect: $('aiPaneConnect'),
      handoff: $('aiPaneHandoff'),
      mcp: $('aiPaneMcp')
    };
    tabBtns.forEach((btn) => btn.addEventListener('click', () => {
      const target = btn.dataset.aiTab;
      tabBtns.forEach((b) => {
        const active = b.dataset.aiTab === target;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      Object.entries(panes).forEach(([k, node]) => {
        if (node) node.classList.toggle('hidden', k !== target);
      });
      syncStatusChips();
    }));

    // Mode 1 vs Mode 2 buttons
    const modeLocal = $('aiModeLocal');
    const modeByok = $('aiModeByok');
    if (modeLocal) {
      modeLocal.addEventListener('click', () => {
        state.mode = 'local';
        persistState();
        syncUi();
      });
    }
    if (modeByok) {
      modeByok.addEventListener('click', () => {
        state.mode = 'byok';
        persistState();
        syncUi();
      });
    }

    // Provider select
    const sel = $('aiProvider');
    if (sel) {
      sel.addEventListener('change', () => {
        const next = getProvider(sel.value);
        state.provider = next.id;
        state.model = next.defaultModel;
        state.mode = 'byok';
        persistState();
        syncUi();
      });
    }

    // Save BYOK form
    const form = $('aiByokForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const p = getProvider($('aiProvider').value);
        const model = ($('aiModel').value || '').trim() || p.defaultModel;
        const secret = ($('aiSecretInput').value || '').trim();
        const remember = Boolean($('chkAiRemember') && $('chkAiRemember').checked);
        if (p.needsKey && !secret) {
          const st = $('aiConnectStatus');
          if (st) {
            st.textContent = p.label + ' API 키를 입력해 주세요.';
            st.className = 'status-line err';
          }
          return;
        }
        state.mode = 'byok';
        state.provider = p.id;
        state.model = model;
        state.secret = p.needsKey ? secret : '';
        state.remember = remember;
        persistState();
        syncUi();
        app().toast(p.label + ' 직결을 켰어요. ' + (remember ? '이 브라우저에 저장됨.' : '탭을 닫으면 키가 자동 파기돼요.'));
      });
    }

    // Clear / disconnect BYOK
    const clearBtn = $('btnAiClearKey');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.mode = 'local';
        state.secret = '';
        state.remember = false;
        try { if (global.localStorage) global.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
        syncUi();
        app().toast('API 키를 지우고 로컬 즉시 모드로 돌아갔어요.');
      });
    }

    // Remember checkbox immediate sync
    const rememberChk = $('chkAiRemember');
    if (rememberChk) {
      rememberChk.addEventListener('change', () => {
        state.remember = rememberChk.checked;
        persistState();
        syncStatusChips();
      });
    }

    // Mode 3: Web AI handoff buttons inside dialog
    const handoffInput = $('aiHandoffAsk');
    const handoffPasteWrap = $('aiHandoffPasteWrap');
    const handoffPaste = $('aiHandoffPatch');
    const handoffVerdict = $('aiHandoffVerdict');
    const handoffApply = $('btnAiHandoffApply');

    const checkHandoffPatch = () => {
      if (!handoffPaste || !handoffVerdict || !handoffApply) return null;
      handoffApply.disabled = true;
      const val = handoffPaste.value.trim();
      if (!val) {
        handoffVerdict.textContent = 'AI가 돌려준 JSON 응답을 붙여 넣으면 사본 선검증 후 적용합니다.';
        handoffVerdict.dataset.state = '';
        return null;
      }
      try {
        const parsed = normalizePayload(val);
        if (!parsed.patch || !Object.keys(parsed.patch).length) {
          handoffVerdict.textContent = '적용할 패치 필드가 없어요.';
          handoffVerdict.dataset.state = 'bad';
          return null;
        }
        const res = cz().validatePatchOnCopy(parsed.patch);
        if (!res.ok) {
          handoffVerdict.textContent = '검증 실패 · ' + res.errors.slice(0, 3).join(' / ');
          handoffVerdict.dataset.state = 'bad';
          return null;
        }
        handoffVerdict.textContent = '✓ 사본 검증 통과 · 변경 ' + res.diffLines.length + '건';
        handoffVerdict.dataset.state = 'ok';
        handoffApply.disabled = false;
        return parsed;
      } catch (err) {
        handoffVerdict.textContent = 'JSON 파싱 실패 · ' + err.message;
        handoffVerdict.dataset.state = 'bad';
        return null;
      }
    };

    if (handoffPaste) handoffPaste.addEventListener('input', checkHandoffPatch);
    if (handoffApply) {
      handoffApply.addEventListener('click', () => {
        const checked = checkHandoffPatch();
        if (!checked) return;
        const base = store().undoStack.length;
        try {
          const out = applyAiPayload(handoffPaste.value, '웹 AI Patch 적용');
          if (!out.ok) {
            handoffVerdict.textContent = '검증 실패 · ' + out.errors.join(' / ');
            handoffVerdict.dataset.state = 'bad';
            return;
          }
          handoffPaste.value = '';
          checkHandoffPatch();
          if (dlg.open) dlg.close();
          if (global.WATChat) {
            global.WATChat.open(true);
            global.WATChat.post({
              role: 'bot',
              state: 'ok',
              text: out.reply,
              detail: out.diffLines.slice(0, 6).join('\n'),
              inlineActions: out.inlineActions,
              base,
              changed: out.changed
            });
          }
          app().toast('웹 AI 패치를 원자적으로 적용했어요.');
        } catch (err) {
          handoffVerdict.textContent = '적용 실패 · ' + err.message;
          handoffVerdict.dataset.state = 'bad';
        }
      });
    }

    dlg.querySelectorAll('[data-web-ai]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const askText = handoffInput ? handoffInput.value.trim() : '';
        openWebHandoff(btn.dataset.webAi, askText, () => {
          if (handoffPasteWrap) handoffPasteWrap.hidden = false;
          if (handoffPaste) handoffPaste.focus();
        });
      });
    });

    // Mode 4: open existing MCP dialog
    const openMcp = $('btnAiOpenMcp');
    if (openMcp) {
      openMcp.addEventListener('click', () => {
        if (dlg.open) dlg.close();
        app().openDialog('mcpDialog');
      });
    }
  }

  const AiConnect = {
    PROVIDERS,
    WEB_AIS,
    STORAGE_KEY,

    init() {
      loadRemembered();
      bindDialog();
      syncUi();
      if (global.WATI18n) global.WATI18n.subscribe(() => syncUi());
      const mcpBtn = $('btnMcpOpen');
      if (mcpBtn && global.MutationObserver) {
        new global.MutationObserver(() => syncStatusChips()).observe(mcpBtn, { attributes: true, attributeFilter: ['data-linked'] });
      }
    },

    open(tab) {
      syncUi();
      const dlg = $('aiConnectDialog');
      if (!dlg) return;
      if (tab) {
        const btn = dlg.querySelector('[data-ai-tab="' + tab + '"]');
        if (btn) btn.click();
      }
      app().openDialog('aiConnectDialog');
    },

    getStatus() {
      const p = getProvider();
      return {
        mode: state.mode,
        ready: isByokReady(),
        provider: p.id,
        providerLabel: p.label,
        providerShort: p.short,
        model: state.model || p.defaultModel,
        remember: state.remember,
        busy: state.busy
      };
    },

    configure(opts) {
      if (!opts || typeof opts !== 'object') return this.getStatus();
      if (opts.provider && PROVIDERS[opts.provider]) {
        state.provider = opts.provider;
        state.model = opts.model || PROVIDERS[opts.provider].defaultModel;
      }
      if (typeof opts.model === 'string' && opts.model.trim()) state.model = opts.model.trim();
      if (typeof opts.secret === 'string') state.secret = opts.secret;
      if (opts.mode === 'byok' || opts.mode === 'local') state.mode = opts.mode;
      if (typeof opts.remember === 'boolean') state.remember = opts.remember;
      persistState();
      syncUi();
      return this.getStatus();
    },

    isByokReady,
    buildStructuredPrompt,
    normalizePayload,
    applyAiPayload,
    ask,
    openWebHandoff,
    syncUi
  };

  global.WATAiConnect = AiConnect;
})(window);
