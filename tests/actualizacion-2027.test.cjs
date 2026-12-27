const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const c = require('../calc.js');

const raiz = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

test('salario mínimo 2027 coincide con el DOF del 21/12/2026', () => {
  assert.deepEqual({ ...c.SALARIO_MINIMO_POR_ANIO[2027] }, { general: 348.12, frontera: 462.91 });
  assert.deepEqual({ ...c.SALARIO_MINIMO }, { general: 348.12, frontera: 462.91 });
  assert.equal(c.ANIO_SALARIO_MINIMO_VIGENTE, 2027);
});

test('salario mínimo 2026 se conserva para salidas de 2026', () => {
  assert.deepEqual({ ...c.SALARIO_MINIMO_POR_ANIO[2026] }, { general: 315.04, frontera: 440.87 });
});

test('el salario mínimo del tope de prima de antigüedad depende del año de salida', () => {
  const d = (s) => { const [y, m, dd] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
  assert.equal(c.salarioMinimoParaSalida(d('2026-12-31'), 'general'), 315.04);
  assert.equal(c.salarioMinimoParaSalida(d('2026-12-31'), 'frontera'), 440.87);
  assert.equal(c.salarioMinimoParaSalida(d('2027-01-01'), 'general'), 348.12);
  assert.equal(c.salarioMinimoParaSalida(d('2027-01-01'), 'frontera'), 462.91);
  assert.equal(c.salarioMinimoParaSalida(d('2027-06-15'), 'otra'), 348.12);
  assert.equal(c.salarioMinimoParaSalida(d('2025-05-01'), 'general'), 278.80);
  assert.equal(c.salarioMinimoParaSalida(null, 'general'), null);
});

// Ejecuta calc.js dentro de un DOM mínimo para probar el finiquito de punta a punta.
function correrFiniquito(valores) {
  const elementos = {};
  const el = (id, extra = {}) => (elementos[id] = Object.assign({ id, value: '', checked: false, textContent: '', innerHTML: '' }, extra));
  el('f_res');
  el('f_tipo', { value: valores.tipo });
  el('f_sal', { value: String(valores.sueldo) });
  const opciones = [el('opt_general', { value: 'general' }), el('opt_frontera', { value: 'frontera' })];
  el('f_area', { value: valores.area, options: opciones });
  el('f_ing', { value: valores.ingreso });
  el('f_sali', { value: valores.salida });
  el('f_ag', { value: '15' });
  el('f_pv', { value: '25' });
  el('f_pen', { value: '0' });
  el('f_vd', { value: '0' });
  el('f_vp', { value: '0' });
  el('f_20', { checked: false });
  const document = {
    addEventListener() {},
    getElementById: (id) => elementos[id] || null
  };
  vm.runInNewContext(leer('calc.js'), { document, Intl, console });
  return { html: elementos.f_res.innerHTML, opciones };
}

function fila(html, etiqueta) {
  const re = new RegExp('<tr><td>' + etiqueta.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&') + '</td><td[^>]*>([^<]+)</td></tr>');
  const m = html.match(re);
  return m ? m[1] : null;
}

const pesos = (txt) => Number(String(txt).replace(/[^0-9.-]/g, ''));

test('finiquito con despido en 2027 topa la prima de antigüedad con el salario mínimo 2027', () => {
  const { html, opciones } = correrFiniquito({ tipo: 'd', sueldo: 30000, area: 'general', ingreso: '2017-01-01', salida: '2027-01-01' });
  // Días inclusivos: del 2017-01-01 al 2027-01-01 son 3,653 días. Cálculo manual: diario 1,000 > 2 × 348.12 = 696.24 → prima = 696.24 × 12 × (3653 / 365.2425) = 83,561.95
  assert.equal(fila(html, 'Prima de antigüedad'), '$83,561.95');
  assert.match(opciones[0].textContent, /2027 · \$348\.12/);
  assert.match(opciones[1].textContent, /2027 · \$462\.91/);
});

test('finiquito con despido en 2026 sigue usando el salario mínimo 2026', () => {
  const { html, opciones } = correrFiniquito({ tipo: 'd', sueldo: 30000, area: 'general', ingreso: '2016-01-01', salida: '2026-12-31' });
  // Cálculo manual: diario 1,000 > 2 × 315.04 = 630.08 → prima = 630.08 × 12 × (4018 / 365.2425) = 83,177.44
  assert.equal(fila(html, 'Prima de antigüedad'), '$83,177.44');
  assert.match(opciones[0].textContent, /2026 · \$315\.04/);
});

test('finiquito en frontera norte 2027 usa $462.91', () => {
  const { html } = correrFiniquito({ tipo: 'd', sueldo: 30000, area: 'frontera', ingreso: '2017-01-01', salida: '2027-01-01' });
  // Cálculo manual: 2 × 462.91 = 925.82 → prima = 925.82 × 12 × (3653 / 365.2425) = 111,115.89
  assert.equal(fila(html, 'Prima de antigüedad'), '$111,115.89');
});

test('ISR, UMA y subsidio siguen con los valores vigentes publicados', () => {
  assert.equal(c.UMA, 117.31);
  assert.equal(c.UMA_MENSUAL, 3566.22);
  assert.equal(c.SUBSIDIO_LIMITE, 11492.66);
  assert.equal(c.subsidioDisponible(10000, 'feb-dic'), 535.65);
  assert.equal(c.subsidioDisponible(10000, 'enero'), 536.21);
  assert.equal(c.isrMensual(20000), 2383.65);
});

test('títulos y metadatos de las calculadoras indican 2027, salvo aguinaldo 2026', () => {
  for (const f of ['index.html', 'sueldo-neto.html', 'finiquito-liquidacion.html', 'vacaciones-prima-vacacional.html', 'horas-extra.html', 'ptu.html']) {
    const titulo = leer(f).match(/<title>([^<]+)<\/title>/)[1];
    assert.match(titulo, /2027/, f);
    assert.doesNotMatch(titulo, /2026/, f);
  }
  assert.match(leer('aguinaldo.html').match(/<title>([^<]+)<\/title>/)[1], /aguinaldo México 2026/);
});

test('ninguna página muestra ya los salarios mínimos 2026 como vigentes', () => {
  const html = leer('finiquito-liquidacion.html');
  assert.doesNotMatch(html, /\$315\.04|\$440\.87/);
  assert.match(html, /\$348\.12/);
  assert.match(html, /\$462\.91/);
  assert.match(html, /codigo=5808309&fecha=21\/12\/2026/);
});

test('el selector de subsidio no promete una cuota 2027 aún no publicada', () => {
  const html = leer('sueldo-neto.html');
  assert.doesNotMatch(html, /de 2027<\/option>/);
  assert.match(html, /Enero de 2026 \(cuota especial\)/);
});

test('despido en 2025 aplica el doble del mínimo de la zona solo si se supera', () => {
  for (const [area, tope] of [['general', 557.60], ['frontera', 839.76]]) {
    for (const sueldo of [9000, 30000]) {
      const { html, opciones } = correrFiniquito({ tipo: 'd', sueldo, area, ingreso: '2015-01-01', salida: '2025-01-01' });
      const prima = Math.min(sueldo / 30, tope) * 12 * (3654 / 365.2425);
      assert.equal(pesos(fila(html, 'Prima de antigüedad')), Number(prima.toFixed(2)));
      assert.match(opciones[0].textContent, /2025 · \$278\.80/);
      assert.match(opciones[1].textContent, /2025 · \$419\.88/);
    }
  }
  assert.equal(c.salarioMinimoParaSalida(new Date('2025-12-31'), 'frontera'), 419.88);
  assert.equal(c.salarioMinimoParaSalida(new Date('2026-01-01'), 'general'), 315.04);
  assert.equal(c.salarioMinimoParaSalida(new Date('2027-12-31'), 'general'), 348.12);
});

test('sin tabla solo se omite el total si corresponde prima', () => {
  for (const salida of ['2024-12-31', '2028-01-01']) {
    const datos = { sueldo: 30000, area: 'general', salida };
    for (const tipo of ['d', 'r']) {
      const { html, opciones } = correrFiniquito({ ...datos, tipo, ingreso: '2000-01-01' });
      assert.match(html, /salario mínimo/);
      assert.ok(html.includes(salida.slice(0, 4)));
      assert.doesNotMatch(html, /class="big"|Total finiquito/);
      for (const opcion of opciones) assert.doesNotMatch(opcion.textContent, /\$/);
    }
    const { html } = correrFiniquito({ ...datos, tipo: 'r', ingreso: '2020-01-01' });
    assert.match(html, /Total finiquito/);
    assert.doesNotMatch(html, /Prima de antigüedad/);
  }
});
