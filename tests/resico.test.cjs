const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const r = require('../resico.js');

// Valores esperados calculados a mano con la tabla mensual del art. 113-E LISR
// (última reforma DOF 13-11-2026) y la retención de 1.25% del art. 113-J.

test('RESICO 2027: parámetros verificados en la LISR', () => {
  assert.equal(r.RESICO_2027.topeAnual, 5000000);
  assert.equal(r.RESICO_2027.tasaRetencionPM, 0.0125);
  assert.deepEqual(r.RESICO_2027.tablaMensual.map((t) => [t.hasta, t.tasa]), [
    [25000, 0.01], [50000, 0.011], [83333.33, 0.015], [208333.33, 0.02], [5000000, 0.025]
  ]);
  assert.deepEqual(r.RESICO_2027.tablaAnual.map((t) => [t.hasta, t.tasa]), [
    [300000, 0.01], [600000, 0.011], [1000000, 0.015], [2500000, 0.02], [5000000, 0.025]
  ]);
});

test('tramo 1%: hasta $25,000 al mes', () => {
  const a = r.calcularResicoMensual({ ingresosMes: 20000 });
  assert.equal(a.tasa, 0.01);
  assert.equal(a.isrDeterminado, 200);
  assert.equal(a.isrAPagar, 200);
  const limite = r.calcularResicoMensual({ ingresosMes: 25000 });
  assert.equal(limite.tasa, 0.01);
  assert.equal(limite.isrAPagar, 250);
});

test('tramo 1.10%: más de $25,000 y hasta $50,000', () => {
  const a = r.calcularResicoMensual({ ingresosMes: 25000.01 });
  assert.equal(a.tasa, 0.011);
  const b = r.calcularResicoMensual({ ingresosMes: 30000 });
  assert.equal(b.tasa, 0.011);
  assert.equal(b.isrAPagar, 330);
  assert.equal(r.calcularResicoMensual({ ingresosMes: 50000 }).tasa, 0.011);
});

test('tramo 1.50%: más de $50,000 y hasta $83,333.33', () => {
  assert.equal(r.calcularResicoMensual({ ingresosMes: 50000.01 }).tasa, 0.015);
  const a = r.calcularResicoMensual({ ingresosMes: 80000 });
  assert.equal(a.tasa, 0.015);
  assert.equal(a.isrAPagar, 1200);
  assert.equal(r.calcularResicoMensual({ ingresosMes: 83333.33 }).tasa, 0.015);
});

test('tramo 2.00%: más de $83,333.33 y hasta $208,333.33', () => {
  assert.equal(r.calcularResicoMensual({ ingresosMes: 83333.34 }).tasa, 0.02);
  const a = r.calcularResicoMensual({ ingresosMes: 150000 });
  assert.equal(a.tasa, 0.02);
  assert.equal(a.isrAPagar, 3000);
  assert.equal(r.calcularResicoMensual({ ingresosMes: 208333.33 }).tasa, 0.02);
});

test('tramo 2.50%: más de $208,333.33 y hasta $5,000,000', () => {
  assert.equal(r.calcularResicoMensual({ ingresosMes: 208333.34 }).tasa, 0.025);
  const a = r.calcularResicoMensual({ ingresosMes: 300000 });
  assert.equal(a.tasa, 0.025);
  assert.equal(a.isrAPagar, 7500);
  const tope = r.calcularResicoMensual({ ingresosMes: 5000000 });
  assert.equal(tope.tasa, 0.025);
  assert.equal(tope.isrAPagar, 125000);
  assert.equal(tope.rebasaTope, false);
});

test('retención de 1.25% cuando pagan personas morales', () => {
  // $100,000 al 2.00% = $2,000; $60,000 de personas morales x 1.25% = $750; a pagar $1,250.
  const a = r.calcularResicoMensual({ ingresosMes: 100000, ingresosPersonasMorales: 60000 });
  assert.equal(a.isrDeterminado, 2000);
  assert.equal(a.retencion, 750);
  assert.equal(a.isrAPagar, 1250);
  assert.equal(a.saldoAFavor, 0);
  // Todo cobrado a personas morales en el tramo de 1%: $20,000 -> ISR $200, retención $250, diferencia a favor $50.
  const b = r.calcularResicoMensual({ ingresosMes: 20000, ingresosPersonasMorales: 20000 });
  assert.equal(b.isrDeterminado, 200);
  assert.equal(b.retencion, 250);
  assert.equal(b.isrAPagar, 0);
  assert.equal(b.saldoAFavor, 50);
});

test('rechaza ingresos a personas morales mayores que el total del mes', () => {
  const a = r.calcularResicoMensual({ ingresosMes: 10000, ingresosPersonasMorales: 10001 });
  assert.match(a.error, /personas morales/);
});

test('avisa cuando el acumulado del año rebasa el tope de $5,000,000', () => {
  const dentro = r.calcularResicoMensual({ ingresosMes: 400000, acumuladoAnio: 5000000 });
  assert.equal(dentro.rebasaTope, false);
  assert.equal(dentro.margenTope, 0);
  const fuera = r.calcularResicoMensual({ ingresosMes: 400000, acumuladoAnio: 5000000.01 });
  assert.equal(fuera.rebasaTope, true);
  const mesFuera = r.calcularResicoMensual({ ingresosMes: 5000000.01 });
  assert.equal(mesFuera.rebasaTope, true);
  assert.equal(mesFuera.fueraDeTabla, true);
  const inconsistente = r.calcularResicoMensual({ ingresosMes: 40000, acumuladoAnio: 30000 });
  assert.equal(inconsistente.acumuladoMenorQueMes, true);
  const sinAcumulado = r.calcularResicoMensual({ ingresosMes: 40000, acumuladoAnio: '' });
  assert.equal(sinAcumulado.acumuladoCapturado, null);
  assert.equal(sinAcumulado.rebasaTope, false);
});

test('ingresos en cero o negativos no generan impuesto', () => {
  assert.equal(r.calcularResicoMensual({ ingresosMes: 0 }).isrAPagar, 0);
  assert.equal(r.calcularResicoMensual({ ingresosMes: -500 }).isrAPagar, 0);
});

test('declaración anual usa la tabla anual del art. 113-F', () => {
  const a = r.calcularResicoAnual({ ingresosAnio: 600000, pagosMensuales: 5000, retenciones: 1000 });
  assert.equal(a.tasa, 0.011);
  assert.equal(a.isrAnual, 6600);
  assert.equal(a.aPagar, 600);
  const b = r.calcularResicoAnual({ ingresosAnio: 1200000 });
  assert.equal(b.tasa, 0.02);
  assert.equal(b.isrAnual, 24000);
});

test('la página RESICO tiene SEO básico y está enlazada desde portada y sitemap', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'resico.html'), 'utf8');
  assert.match(html, /<html lang="es-MX">/);
  assert.match(html, /<title>[^<]*RESICO 2027[^<]*<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]*2027[^"]*">/);
  assert.match(html, /rel="canonical" href="https:\/\/juanma280597\.github\.io\/calculadoras-mx\/resico\.html"/);
  assert.match(html, /"@type":"WebApplication"/);
  assert.match(html, /src="resico\.js"/);
  assert.doesNotMatch(html, /<ins[^>]*adsbygoogle/);
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(index, /href="resico\.html"/);
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /calculadoras-mx\/resico\.html/);
  const js = fs.readFileSync(path.join(root, 'resico.js'), 'utf8');
  assert.doesNotMatch(js + html, /AIza|api[_-]?key/i);
});

function resultadoVisible(mes, acumulado) {
  const campos = { r_mes: { value: mes }, r_pm: { value: '0' }, r_acum: { value: acumulado }, r_res: {} };
  const document = { getElementById: id => campos[id], addEventListener() {} };
  const js = fs.readFileSync(path.join(__dirname, '..', 'resico.js'), 'utf8');
  require('node:vm').runInNewContext(js, { document });
  return campos.r_res.innerHTML;
}

test('solo informa margen con acumulado válido dentro del límite', () => {
  assert.equal(r.calcularResicoMensual({ ingresosMes: 20000 }).margenTope, null);
  assert.doesNotMatch(resultadoVisible('20000', ''), /Margen/);
  assert.match(resultadoVisible('20000', '20000'), /4,980,000\.00/);
  assert.match(resultadoVisible('20000', '5000000'), /Margen[^<]*<\/td><td[^>]*>\$0\.00/);
});

test('al cruzar este mes conserva la tasa mensual incluso si antes estaba justo en el límite', () => {
  for (const total of ['5010000', '5020000']) {
    const html = resultadoVisible('20000', total);
    assert.match(html, /mes siguiente/);
    assert.match(html, /1\.00%/);
    assert.match(html, /\$200\.00/);
    assert.doesNotMatch(html, /2\.5|Margen/);
  }
});

for (const [mes, total, aviso] of [
  ['20000', '10000', /debe incluir/],
  ['20000', '5030000', /antes de este mes/],
  ['20000', '5020000.01', /antes de este mes/],
  ['5000000.01', '', /tabla mensual/]
]) {
  test(`sin estimación para mes ${mes} y acumulado ${total || 'omitido'}`, () => {
    const html = resultadoVisible(mes, total);
    assert.match(html, aviso);
    assert.doesNotMatch(html, /Margen|%|a pagar|a favor|ISR determinado/i);
    const a = r.calcularResicoMensual({ ingresosMes: mes, acumuladoAnio: total });
    assert.ok(a.error);
    for (const campo of ['tasa', 'isrDeterminado', 'isrAPagar', 'saldoAFavor', 'margenTope']) {
      assert.equal(a[campo], undefined);
    }
  });
}
