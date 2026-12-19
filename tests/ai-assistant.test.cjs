const test = require('node:test');
const assert = require('node:assert/strict');
const ai = require('../ai-assistant.js');
const fs = require('node:fs');
const path = require('node:path');

test('buildPayload recorta y solo incluye la pregunta en modo ask', () => {
  const p = ai.buildPayload({ tool: 'ptu', mode: 'explain', inputs: 'a'.repeat(5000), result: 'r'.repeat(5000), question: 'no debe ir' });
  assert.equal(p.question, undefined);
  assert.ok(p.inputs.length <= 1200 && p.result.length <= 1800);
  const q = ai.buildPayload({ tool: 'ptu', mode: 'ask', inputs: '', result: 'x', question: 'q'.repeat(999) });
  assert.equal(q.question.length, 300);
});

test('fallbackText es útil y específico por calculadora', () => {
  assert.match(ai.fallbackText('aguinaldo'), /30 UMA/);
  assert.match(ai.fallbackText('desconocida'), /no puedo generar la explicación con IA/);
});

test('requestAssistant: éxito, respaldo del servidor, error de red y sin endpoint', async () => {
  const payload = { tool: 'aguinaldo', mode: 'explain', inputs: '', result: 'x' };
  const ok = await ai.requestAssistant('https://w.test/api/explain', payload, async () => ({ ok: true, json: async () => ({ ok: true, text: 'Hola' }) }));
  assert.deepEqual(ok, { ok: true, text: 'Hola' });
  const fb = await ai.requestAssistant('https://w.test/api/explain', payload, async () => ({ ok: true, json: async () => ({ ok: false, fallback: true, message: 'No disponible' }) }));
  assert.equal(fb.ok, false); assert.equal(fb.message, 'No disponible');
  const lim = await ai.requestAssistant('https://w.test/api/explain', payload, async () => ({ ok: false, json: async () => ({ ok: false, fallback: true, message: 'Muchas consultas' }) }));
  assert.equal(lim.message, 'Muchas consultas');
  const net = await ai.requestAssistant('https://w.test/api/explain', payload, async () => { throw new TypeError('Failed to fetch'); });
  assert.equal(net.ok, false); assert.match(net.message, /aguinaldo|IA/);
  const none = await ai.requestAssistant('', payload, async () => { throw new Error('no debe llamarse'); });
  assert.equal(none.ok, false);
});

test('mount no hace nada (función apagada) cuando el endpoint está vacío', () => {
  assert.equal(ai.mount({}, { endpoint: '' }), null);
  assert.equal(ai.mount({}, undefined), null);
});

test('ai-config.js apunta solo al Worker propio (https) y ninguna página incluye claves', () => {
  const root = path.join(__dirname, '..');
  const cfg = fs.readFileSync(path.join(root, 'ai-config.js'), 'utf8');
  assert.match(cfg, /endpoint:\s*(""|"https:\/\/calculadoras-mx-ia\.[a-z0-9-]+\.workers\.dev\/api\/explain")/);
  for (const f of fs.readdirSync(root).filter((n) => /\.(html|js)$/.test(n))) {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(s), `${f} no debe contener una clave de Google`);
    assert.ok(!/GEMINI_API_KEY\s*[:=]\s*["'][^"']+["']/.test(s), `${f} no debe fijar GEMINI_API_KEY`);
  }
});

test('las 5 calculadoras con IA cargan ai-config.js antes de ai-assistant.js y sus ids están mapeados', () => {
  const root = path.join(__dirname, '..');
  const pages = ['sueldo-neto', 'aguinaldo', 'vacaciones-prima-vacacional', 'horas-extra', 'ptu'];
  for (const p of pages) {
    const s = fs.readFileSync(path.join(root, p + '.html'), 'utf8');
    const a = s.indexOf('ai-config.js'); const b = s.indexOf('ai-assistant.js');
    assert.ok(a > 0 && b > a, `${p}: orden de scripts`);
    const id = (s.match(/id="([a-z]_res)"/) || [])[1];
    assert.ok(ai.TOOL_BY_RESULT_ID[id], `${p}: ${id} mapeado`);
  }
});

test('Finiquito usa la explicación local sin cargar el asistente remoto', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'finiquito-liquidacion.html'), 'utf8');
  assert.doesNotMatch(html, /ai-(config|assistant)\.js/);
  assert.match(html, /calc\.js.*finiquito-local\.js/s);
});
