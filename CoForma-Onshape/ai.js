// CoForma · collegamento con l'AI della Chat (modalità «AI libera» e «Approfondisci»).
// L'AI dipende dalla chiave che salva la persona:
//   «sk-ant-…» → Claude (Anthropic), con l'SDK ufficiale in vendor/anthropic-sdk.js;
//   «sk-…»     → ChatGPT (OpenAI), API Responses con fetch;
//   «AIza…»    → Gemini (Google), API generateContent con fetch.
// Tutte e tre hanno la ricerca web (per le fonti) e i comandi sul pannello (assistente.js).
// La chiave resta nel browser: chrome.storage dell'estensione oppure, fuori
// dall'estensione, localStorage di questa pagina.

import Anthropic from './vendor/anthropic-sdk.js';

const PROVIDERS = {
  anthropic: { id: 'anthropic', nome: 'Claude', azienda: 'Anthropic', modello: 'claude-opus-5-5' },
  openai: { id: 'openai', nome: 'ChatGPT', azienda: 'OpenAI', modello: 'gpt-6.2-sol' },
  gemini: { id: 'gemini', nome: 'Gemini', azienda: 'Google', modello: 'gemini-4-hydrogen' },
};
const MAX_TOOL_ROUNDS = 8;

function riconosci(key) {
  const k = String(key || '').trim();
  if (k.startsWith('sk-ant-')) return PROVIDERS.anthropic;
  if (k.startsWith('AIza')) return PROVIDERS.gemini;
  if (k.startsWith('sk-')) return PROVIDERS.openai;
  return null;
}

/* —— Impostazioni salvate nel browser —— */
const extStore = globalThis.chrome?.storage?.local;

async function readSetting(key) {
  try {
    if (extStore) return (await extStore.get(key))[key] ?? null;
    return localStorage.getItem(key);
  } catch { return null; }
}

async function writeSetting(key, value) {
  try {
    if (extStore) {
      if (value === null) await extStore.remove(key);
      else await extStore.set({ [key]: value });
    } else if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* niente: la modalità resta quella di prima */ }
}

let settings = { key: null, mode: 'demo' };
const ready = (async () => {
  settings.key = await readSetting('coforma-ai-key');
  settings.mode = (await readSetting('coforma-ai-mode')) === 'ai' ? 'ai' : 'demo';
})();
const provider = () => riconosci(settings.key);

/* —— Errori in italiano, per la chat —— */
function explainAnthropic(err) {
  if (err instanceof Anthropic.AuthenticationError) return T('La chiave di Claude non è valida o è stata revocata. Controllala nelle impostazioni dell\'AI.');
  if (err instanceof Anthropic.PermissionDeniedError) return T('La chiave di Claude non ha i permessi per questo modello.');
  if (err instanceof Anthropic.RateLimitError) return T('Troppe richieste in poco tempo, oppure credito API esaurito. Riprova tra poco o controlla la console di Anthropic.');
  if (err instanceof Anthropic.BadRequestError) return T`Richiesta rifiutata dall'API: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return T('Non riesco a raggiungere l\'API di Anthropic. Controlla la connessione.');
  if (err instanceof Anthropic.APIError) return T`Errore dell'API (${err.status ?? '?'}): ${err.message}`;
  return T`Errore imprevisto: ${err?.message || err}`;
}

class ErroreAI extends Error {}

// Chiamata JSON a OpenAI o Google: l'errore torna già spiegato in italiano
async function postJson(p, url, headers, body, method = 'POST') {
  let res;
  try {
    res = await fetch(url, {
      method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ErroreAI(T`Non riesco a raggiungere l'API di ${p.azienda}. Controlla la connessione (o un blocco del browser).`);
  }
  let out = {};
  try { out = await res.json(); } catch { /* risposta non JSON */ }
  if (res.ok) return out;
  const msg = String(out?.error?.message || '').slice(0, 300);
  const s = res.status;
  if (s === 401 || (s === 400 && /api key|api_key/i.test(msg))) throw new ErroreAI(T`La chiave di ${p.nome} non è valida o è stata revocata. Controllala nelle impostazioni dell'AI.`);
  if (s === 403) throw new ErroreAI(T`${p.azienda} non permette a questa chiave di usare ${p.modello}${msg ? `: ${msg}` : ''}.`);
  if (s === 404) throw new ErroreAI(T`Il modello ${p.modello} non è disponibile per questa chiave di ${p.nome}.`);
  if (s === 429) throw new ErroreAI(T`Troppe richieste, oppure credito o limite di spesa esaurito sul tuo account ${p.azienda}. Riprova tra poco o controlla il tuo account.`);
  throw new ErroreAI(T`Errore dell'API di ${p.azienda} (${s})${msg ? `: ${msg}` : ''}`);
}

/* —— Fonti di una risposta ——
   fonti: citazioni che l'API attacca al testo (verificate). cercate: tutti i link
   restituiti dalla ricerca web, per controllare i link che l'AI scrive nel testo.
   Solo https, uno per URL. */
const https = (u) => typeof u === 'string' && /^https:\/\//.test(u);
function linkDentro(valore, cercate, profondita = 0) {
  if (typeof valore === 'string') {
    for (const m of valore.matchAll(/https:\/\/[^\s"'<>()[\]{}]+/g)) {
      const url = m[0].replace(/[.,;:!?]+$/, '');
      if (!cercate.has(url)) cercate.set(url, { title: url, url });
    }
    return;
  }
  if (!valore || typeof valore !== 'object' || profondita > 6) return;
  if (Array.isArray(valore)) { valore.forEach((v) => linkDentro(v, cercate, profondita + 1)); return; }
  if (https(valore.url)) cercate.set(valore.url, { title: valore.title || valore.url, url: valore.url });
  Object.values(valore).forEach((v) => linkDentro(v, cercate, profondita + 1));
}
const elenco = (fonti, cercate) => ({ fonti: [...fonti.values()], cercate: [...cercate.values()] });

/* —— La cronologia della chat non cresce senza limite ——
   Si tengono gli ultimi ~30 messaggi, ripartendo da una domanda della persona. */
const MAX_STORIA = 30;
const INIZIO = {
  anthropic: (m) => m.role === 'user' && !(Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_result')),
  openai: (m) => m.role === 'user',
  gemini: (m) => m.role === 'user' && !(m.parts || []).some((x) => x.functionResponse),
};
function potatura(history, p) {
  if (history.length <= MAX_STORIA) return;
  let i = history.length - MAX_STORIA;
  while (i < history.length && !INIZIO[p.id](history[i])) i++;
  history.splice(0, i);
}

// Esegue un comando del pannello e lo segnala alla chat
async function eseguiComando(runTool, onToolUse, name, input) {
  let outcome;
  try { outcome = await runTool(name, input); } catch (err) { outcome = { ok: false, text: String(err?.message || err) }; }
  onToolUse?.(name, input, outcome);
  return outcome;
}

/* —— Claude (Anthropic) —— */
const RICERCA_ANTHROPIC = { type: 'web_search_20260209', name: 'web_search', max_uses: 4 };

function raccogliFontiAnthropic(message, fonti, cercate) {
  for (const b of message.content || []) {
    if (b.type === 'text') {
      for (const c of b.citations || []) if (https(c.url)) fonti.set(c.url, { title: c.title || c.url, url: c.url });
    } else if (b.type !== 'thinking' && b.type !== 'redacted_thinking' && b.type !== 'tool_use') {
      linkDentro(b, cercate);
    }
  }
}

async function turnoAnthropic({ p, history, userContent, system, tools, runTool, onText, onToolUse, fail }) {
  const api = new Anthropic({ apiKey: settings.key, dangerouslyAllowBrowser: true, maxRetries: 2 });
  history.push({ role: 'user', content: userContent });
  let parseRetries = 0;
  const fonti = new Map();
  const cercate = new Map();
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const stream = api.beta.messages.stream({
      model: p.modello,
      max_tokens: 16000, // risposte da chat: tetto di costo, il pensiero è adattivo
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      cache_control: { type: 'ephemeral' },
      system,
      tools: [...tools, RICERCA_ANTHROPIC],
      messages: history,
    });
    stream.on('text', (delta) => onText(delta));

    let message;
    try {
      message = await stream.finalMessage();
      parseRetries = 0;
      raccogliFontiAnthropic(message, fonti, cercate);
    } catch (err) {
      // Input di un comando illeggibile o connessione caduta: si ripete il turno.
      if (err instanceof Anthropic.APIError || parseRetries++ >= 2) return fail(explainAnthropic(err));
      continue;
    }

    if (message.stop_reason === 'refusal') {
      history.push({ role: 'assistant', content: message.content });
      return { refusal: true, ...elenco(fonti, cercate) };
    }
    if (message.stop_reason === 'pause_turn') {
      history.push({ role: 'assistant', content: message.content });
      continue;
    }
    const toolUses = message.content.filter((b) => b.type === 'tool_use');
    if (!toolUses.length) {
      history.push({ role: 'assistant', content: message.content });
      return { done: true, truncated: message.stop_reason === 'max_tokens', ...elenco(fonti, cercate) };
    }
    if (message.stop_reason === 'max_tokens') return fail(T('La risposta è stata troncata prima di completare un comando. Riprova con una richiesta più breve.'));

    history.push({ role: 'assistant', content: message.content });
    const results = [];
    for (const use of toolUses) {
      const outcome = await eseguiComando(runTool, onToolUse, use.name, use.input);
      results.push({ type: 'tool_result', tool_use_id: use.id, content: outcome.text, ...(outcome.ok ? {} : { is_error: true }) });
    }
    history.push({ role: 'user', content: results });
  }
  return fail(T('L\'assistente ha eseguito troppi comandi di fila e l\'ho fermato. Riprova con una richiesta più precisa.'));
}

/* —— ChatGPT (OpenAI, API Responses) —— */
async function turnoOpenAI({ p, history, userContent, system, tools, runTool, onText, onToolUse, fail }) {
  history.push({ role: 'user', content: userContent.map((b) => ({ type: 'input_text', text: b.text })) });
  const funzioni = tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.input_schema, strict: false }));
  const fonti = new Map();
  const cercate = new Map();
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let r;
    try {
      r = await postJson(p, 'https://api.openai.com/v1/responses', { Authorization: `Bearer ${settings.key}` }, {
        model: p.modello,
        instructions: system,
        input: history,
        tools: [...funzioni, { type: 'web_search' }],
        reasoning: { effort: 'low' },
        max_output_tokens: 16000,
        include: ['web_search_call.action.sources'],
      });
    } catch (err) {
      return fail(err instanceof ErroreAI ? err.message : T`Errore imprevisto: ${err?.message || err}`);
    }
    if (r.error) return fail(T`Errore dell'API di OpenAI: ${r.error.message || r.error.code}`);
    const out = Array.isArray(r.output) ? r.output : [];
    let testo = '';
    let rifiuto = false;
    out.forEach((item) => {
      if (item.type === 'message') {
        (item.content || []).forEach((c) => {
          if (c.type === 'output_text') {
            testo += c.text || '';
            (c.annotations || []).forEach((a) => { if (a.type === 'url_citation' && https(a.url)) fonti.set(a.url, { title: a.title || a.url, url: a.url }); });
          }
          if (c.type === 'refusal') rifiuto = true;
        });
      } else if (item.type === 'web_search_call') {
        linkDentro(item.action || {}, cercate);
      }
    });
    if (testo) onText(testo);
    history.push(...out);
    if (rifiuto) return { refusal: true, ...elenco(fonti, cercate) };
    const chiamate = out.filter((i) => i.type === 'function_call');
    if (!chiamate.length) return { done: true, truncated: r.incomplete_details?.reason === 'max_output_tokens', ...elenco(fonti, cercate) };
    if (r.incomplete_details?.reason === 'max_output_tokens') return fail(T('La risposta è stata troncata prima di completare un comando. Riprova con una richiesta più breve.'));
    for (const c of chiamate) {
      let input = {};
      let outcome;
      try { input = JSON.parse(c.arguments || '{}'); } catch { outcome = { ok: false, text: T('argomenti del comando non leggibili') }; }
      if (!outcome) outcome = await eseguiComando(runTool, onToolUse, c.name, input);
      history.push({ type: 'function_call_output', call_id: c.call_id, output: outcome.ok ? outcome.text : `ERRORE: ${outcome.text}` });
    }
  }
  return fail(T('L\'assistente ha eseguito troppi comandi di fila e l\'ho fermato. Riprova con una richiesta più precisa.'));
}

/* —— Gemini (Google, generateContent) —— */
const BLOCCO_GEMINI = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']);

async function turnoGemini({ p, history, userContent, system, tools, runTool, onText, onToolUse, fail }) {
  history.push({ role: 'user', parts: userContent.map((b) => ({ text: b.text })) });
  const funzioni = tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.input_schema }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.modello)}:generateContent`;
  const fonti = new Map();
  const cercate = new Map();
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let r;
    try {
      r = await postJson(p, url, { 'x-goog-api-key': settings.key }, {
        systemInstruction: { parts: [{ text: system }] },
        contents: history,
        tools: [{ functionDeclarations: funzioni }, { googleSearch: {} }],
        generationConfig: { maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: 'LOW' } },
      });
    } catch (err) {
      return fail(err instanceof ErroreAI ? err.message : T`Errore imprevisto: ${err?.message || err}`);
    }
    const cand = r.candidates?.[0];
    if (!cand) return r.promptFeedback?.blockReason ? { refusal: true, ...elenco(fonti, cercate) } : fail(T('Gemini non ha dato una risposta. Riprova.'));
    (cand.groundingMetadata?.groundingChunks || []).forEach((g) => {
      if (https(g.web?.uri)) fonti.set(g.web.uri, { title: g.web.title || g.web.uri, url: g.web.uri });
    });
    const content = { role: 'model', parts: cand.content?.parts || [] };
    if (!content.parts.length) return BLOCCO_GEMINI.has(cand.finishReason) ? { refusal: true, ...elenco(fonti, cercate) } : fail(T('Gemini non ha dato una risposta. Riprova.'));
    // Le parti del modello tornano a Gemini così come sono (anche le firme del pensiero)
    history.push(content);
    const testo = content.parts.filter((x) => typeof x.text === 'string' && !x.thought).map((x) => x.text).join('');
    if (testo) onText(testo);
    if (BLOCCO_GEMINI.has(cand.finishReason)) return { refusal: true, ...elenco(fonti, cercate) };
    const chiamate = content.parts.filter((x) => x.functionCall).map((x) => x.functionCall);
    if (!chiamate.length) return { done: true, truncated: cand.finishReason === 'MAX_TOKENS', ...elenco(fonti, cercate) };
    if (cand.finishReason === 'MAX_TOKENS') return fail(T('La risposta è stata troncata prima di completare un comando. Riprova con una richiesta più breve.'));
    const risposte = [];
    for (const c of chiamate) {
      const outcome = await eseguiComando(runTool, onToolUse, c.name, c.args || {});
      risposte.push({ functionResponse: { name: c.name, ...(c.id ? { id: c.id } : {}), response: outcome.ok ? { output: outcome.text } : { error: outcome.text } } });
    }
    history.push({ role: 'user', parts: risposte });
  }
  return fail(T('L\'assistente ha eseguito troppi comandi di fila e l\'ho fermato. Riprova con una richiesta più precisa.'));
}

/* —— Un turno di conversazione, con eventuali comandi sul pannello ——
   history: la cronologia della chat (aggiornata qui, nel formato dell'AI in uso).
   tools: definizioni dei comandi (formato Anthropic: name, description, input_schema);
   runTool(name, input) li esegue e valida l'input, restituendo { ok, text }. */
async function runTurn({ history, userContent, system, tools, runTool, onText, onToolUse }) {
  await ready;
  const p = provider();
  if (!settings.key || !p) throw new Error(T('Manca una chiave API valida.'));
  // Se la persona cambia AI, la conversazione riparte: i formati non sono compatibili
  if (history.provider !== p.id) { history.length = 0; history.provider = p.id; }
  potatura(history, p);
  // Se il turno fallisce la cronologia torna com'era: si tolgono solo messaggi in coda
  const startLength = history.length;
  const fail = (text) => { history.length = startLength; return { error: text }; };
  const turno = { anthropic: turnoAnthropic, openai: turnoOpenAI, gemini: turnoGemini }[p.id];
  return turno({ p, history, userContent, system, tools, runTool, onText, onToolUse, fail });
}

/* —— Verifica della chiave ——
   Claude: una richiesta minima. ChatGPT e Gemini: si legge la scheda del modello,
   che non costa nulla e dice se la chiave vale e se il modello è disponibile. */
async function testKey(key) {
  const p = riconosci(key);
  if (!p) return { ok: false, text: T('Chiave non riconosciuta: deve iniziare con «sk-ant-» (Claude), «sk-» (ChatGPT) o «AIza» (Gemini).') };
  try {
    if (p.id === 'anthropic') {
      const api = new Anthropic({ apiKey: key.trim(), dangerouslyAllowBrowser: true, maxRetries: 0 });
      await api.messages.create({ model: p.modello, max_tokens: 64, output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'Rispondi solo: ok' }] });
    } else if (p.id === 'openai') {
      await postJson(p, `https://api.openai.com/v1/models/${encodeURIComponent(p.modello)}`, { Authorization: `Bearer ${key.trim()}` }, null, 'GET');
    } else {
      await postJson(p, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.modello)}`, { 'x-goog-api-key': key.trim() }, null, 'GET');
    }
    return { ok: true, provider: p };
  } catch (err) {
    return { ok: false, text: p.id === 'anthropic' && !(err instanceof ErroreAI) ? explainAnthropic(err) : err.message };
  }
}

window.CoFormaAI = {
  ready,
  PROVIDERS: Object.values(PROVIDERS),
  riconosci,
  get provider() { return settings.key ? provider() : null; },
  get model() { return provider()?.modello ?? null; },
  get mode() { return settings.mode; },
  get hasKey() { return !!settings.key && !!provider(); },
  maskedKey: () => (settings.key ? `${settings.key.slice(0, 7)}…${settings.key.slice(-4)}` : null),
  async setMode(mode) { settings.mode = mode === 'ai' ? 'ai' : 'demo'; await writeSetting('coforma-ai-mode', settings.mode); },
  async saveKey(key) { settings.key = key.trim(); await writeSetting('coforma-ai-key', settings.key); },
  async clearKey() { settings.key = null; await writeSetting('coforma-ai-key', null); },
  testKey,
  runTurn,
};
window.dispatchEvent(new Event('coforma-ai-ready'));
