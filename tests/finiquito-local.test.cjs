const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const script = fs.readFileSync(require.resolve('../finiquito-local.js'), 'utf8');

function loadExplanation(salary, total, error) {
  const fields = {
    f_help: { open: true, addEventListener() {} },
    f_explanation: { textContent: 'Completa los datos' },
    f_sal: { value: salary },
    f_res: {
      querySelector(selector) {
        const textContent = selector === '.big' ? total : selector === '.result-error' ? error : null;
        return textContent ? { textContent } : null;
      },
      querySelectorAll: () => [{ cells: [{ textContent: 'Aguinaldo proporcional' }, { textContent: '$0.00' }] }]
    }
  };
  let refresh;
  vm.runInNewContext(script, {
    document: { getElementById: id => fields[id] },
    MutationObserver: class {
      constructor(callback) { refresh = callback; }
      observe() {}
    }
  });
  return { explanation: fields.f_explanation, refresh };
}

test('explica el resultado si el detalle ya estaba abierto al cargar', () => {
  const { explanation } = loadExplanation('18000', '$5,490.41');
  assert.match(explanation.textContent, /\$5,490\.41/);
});

test('distingue el sueldo vacío del cero explícito al actualizar', () => {
  const empty = loadExplanation('', '$0.00');
  empty.refresh();
  assert.match(empty.explanation.textContent, /sueldo.*vacío.*\$0\.00/);
  const zero = loadExplanation('0', '$0.00');
  zero.refresh();
  assert.match(zero.explanation.textContent, /El total de \$0\.00 es bruto/);
});

test('prioriza el error de fechas cuando no hay total', () => {
  const { explanation, refresh } = loadExplanation('', null);
  refresh();
  assert.match(explanation.textContent, /fechas/);
  assert.doesNotMatch(explanation.textContent, /sueldo/);
});

test('el detalle reproduce el aviso de salario mínimo sin atribuirlo a fechas inválidas', () => {
  const aviso = 'No hay datos de salario mínimo para 2028.';
  const { explanation, refresh } = loadExplanation('30000', null, aviso);
  refresh();
  assert.equal(explanation.textContent, aviso);
});
