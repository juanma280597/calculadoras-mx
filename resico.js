"use strict";

// Calculadora RESICO 2027 (personas físicas).
// Fuente: Ley del ISR, arts. 113-E, 113-F y 113-J, texto vigente con la última reforma
// publicada en el DOF el 13-11-2026 (Cámara de Diputados):
// https://www.diputados.gob.mx/LeyesBiblio/pdf/LISR.pdf
// El decreto entra en vigor el 1 de enero de 2027 (artículo transitorio único).

const RESICO_2027 = {
  anio: 2027,
  topeAnual: 5000000,
  tasaRetencionPM: 0.0125,
  // Tabla mensual del art. 113-E: la tasa del tramo se aplica al total de ingresos del mes.
  tablaMensual: [
    { hasta: 25000, tasa: 0.01 },
    { hasta: 50000, tasa: 0.011 },
    { hasta: 83333.33, tasa: 0.015 },
    { hasta: 208333.33, tasa: 0.02 },
    { hasta: 5000000, tasa: 0.025 }
  ],
  // Tabla anual del art. 113-F (declaración anual de abril).
  tablaAnual: [
    { hasta: 300000, tasa: 0.01 },
    { hasta: 600000, tasa: 0.011 },
    { hasta: 1000000, tasa: 0.015 },
    { hasta: 2500000, tasa: 0.02 },
    { hasta: 5000000, tasa: 0.025 }
  ]
};

const roundResico = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

function tramoResico(ingresos, tabla) {
  const monto = Math.max(0, Number(ingresos) || 0);
  for (let i = 0; i < tabla.length; i++) {
    if (monto <= tabla[i].hasta) return { indice: i, desde: i === 0 ? 0 : tabla[i - 1].hasta, hasta: tabla[i].hasta, tasa: tabla[i].tasa };
  }
  return null; // por encima del último renglón de la tabla (tope del régimen)
}

function calcularResicoMensual({ ingresosMes, ingresosPersonasMorales = 0, acumuladoAnio = null }) {
  const mes = Math.max(0, Number(ingresosMes) || 0);
  const morales = Math.max(0, Number(ingresosPersonasMorales) || 0);
  const acumuladoCapturado = acumuladoAnio === null || acumuladoAnio === undefined || acumuladoAnio === "" ? null : Number(acumuladoAnio);

  if (morales > mes) {
    return { error: "Los ingresos cobrados a personas morales no pueden ser mayores que los ingresos cobrados del mes." };
  }

  if (acumuladoCapturado !== null && (!Number.isFinite(acumuladoCapturado) || acumuladoCapturado < mes)) {
    return {
      acumuladoMenorQueMes: acumuladoCapturado < mes,
      error: "Revisa el acumulado del año. Debe ser un monto válido y debe incluir los ingresos de este mes."
    };
  }

  const tramo = tramoResico(mes, RESICO_2027.tablaMensual);
  const tope = RESICO_2027.topeAnual;
  // Art. 113-E: el cambio de régimen surte efecto desde el mes siguiente al cruce.
  const rebasadoAntes = acumuladoCapturado !== null && roundResico(acumuladoCapturado - mes) > tope;
  if (!tramo || rebasadoAntes) {
    const avisos = [];
    if (rebasadoAntes) avisos.push("El acumulado ya superaba $5,000,000 antes de este mes. RESICO dejó de aplicar desde el mes siguiente al cruce (art. 113-E).");
    if (!tramo) avisos.push("Los ingresos del mes exceden el último tramo de la tabla mensual del art. 113-E ($5,000,000).");
    return { rebasaTope: true, fueraDeTabla: !tramo, error: avisos.join(" ") + " No se estima ISR RESICO para este mes." };
  }

  const tasa = tramo.tasa;
  const isrDeterminado = roundResico(mes * tasa);
  const retencion = roundResico(morales * RESICO_2027.tasaRetencionPM);
  const diferencia = roundResico(isrDeterminado - retencion);

  const rebasaTope = acumuladoCapturado !== null && acumuladoCapturado > tope;

  return {
    ingresosMes: roundResico(mes),
    ingresosPersonasMorales: roundResico(morales),
    tramo,
    fueraDeTabla: false,
    tasa,
    isrDeterminado,
    retencion,
    isrAPagar: Math.max(0, diferencia),
    saldoAFavor: diferencia < 0 ? roundResico(-diferencia) : 0,
    acumuladoCapturado,
    acumulado: acumuladoCapturado,
    acumuladoMenorQueMes: false,
    rebasaTope,
    margenTope: acumuladoCapturado === null || rebasaTope ? null : roundResico(tope - acumuladoCapturado)
  };
}

function calcularResicoAnual({ ingresosAnio, pagosMensuales = 0, retenciones = 0 }) {
  const anio = Math.max(0, Number(ingresosAnio) || 0);
  const tramo = tramoResico(anio, RESICO_2027.tablaAnual);
  const tasa = tramo ? tramo.tasa : 0.025;
  const isrAnual = roundResico(anio * tasa);
  const acreditado = roundResico(Math.max(0, Number(pagosMensuales) || 0) + Math.max(0, Number(retenciones) || 0));
  const diferencia = roundResico(isrAnual - acreditado);
  return {
    ingresosAnio: roundResico(anio),
    tramo,
    tasa,
    isrAnual,
    acreditado,
    aPagar: Math.max(0, diferencia),
    saldoAFavor: diferencia < 0 ? roundResico(-diferencia) : 0,
    rebasaTope: anio > RESICO_2027.topeAnual
  };
}

const CMX_RESICO = { RESICO_2027, tramoResico, calcularResicoMensual, calcularResicoAnual };
if (typeof module !== "undefined" && module.exports) module.exports = CMX_RESICO;
if (typeof globalThis !== "undefined") globalThis.CMX_RESICO = CMX_RESICO;

if (typeof document !== "undefined") {
  const $r = (id) => document.getElementById(id);
  const fmt = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const money = (v) => fmt.format(Number.isFinite(v) ? v : 0);
  const pct = (t) => (t * 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
  const num = (id) => {
    const el = $r(id);
    if (!el || el.value.trim() === "") return null;
    const v = Number.parseFloat(el.value);
    return Number.isFinite(v) ? Math.max(0, v) : null;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const tabla = (rows) => `<table class="breakdown" style="table-layout:fixed"><colgroup><col style="width:58%"><col></colgroup>${rows.map((r) => `<tr${r[2] ? ' class="total"' : ""}><td>${r[0]}</td><td style="white-space:normal;overflow-wrap:anywhere">${r[1]}</td></tr>`).join("")}</table>`;
  const rangoTramo = (t) => t.desde === 0 ? `Hasta ${money(t.hasta)}` : `${money(t.desde)} – ${money(t.hasta)}`;

  function renderResico() {
    const out = $r("r_res");
    if (!out) return;
    if (["r_mes", "r_pm", "r_acum"].some(id => {
      const campo = $r(id);
      return campo.validity?.badInput || Number(campo.value) < 0;
    })) {
      out.innerHTML = '<div class="result-error">Revisa los importes. Usa números iguales o mayores que cero.</div>';
      return;
    }
    const mes = num("r_mes");
    if (mes === null) {
      out.innerHTML = '<p class="result-note">Captura los ingresos cobrados del mes (sin IVA) para ver el ISR estimado.</p>';
      return;
    }
    const r = calcularResicoMensual({
      ingresosMes: mes,
      ingresosPersonasMorales: num("r_pm") ?? 0,
      acumuladoAnio: num("r_acum")
    });
    if (r.error) {
      out.innerHTML = `<div class="result-error">${esc(r.error)}</div>`;
      return;
    }
    const kicker = r.saldoAFavor > 0 ? "Saldo a favor estimado del mes" : "ISR RESICO estimado a pagar del mes";
    const big = r.saldoAFavor > 0 ? r.saldoAFavor : r.isrAPagar;
    const rows = [
      ["Ingresos del mes (sin IVA)", money(r.ingresosMes)],
      ["Tramo mensual (art. 113-E)", rangoTramo(r.tramo)],
      ["Tasa aplicada", pct(r.tasa)],
      ["ISR determinado del mes", money(r.isrDeterminado)],
      ["Cobrado a personas morales", money(r.ingresosPersonasMorales)],
      ["Retención personas morales (1.25%)", (r.retencion > 0 ? "−" : "") + money(r.retencion)],
      [r.saldoAFavor > 0 ? "Saldo a favor estimado" : "ISR estimado a pagar", money(big), true]
    ];
    if (r.acumuladoCapturado !== null) {
      rows.push(["Acumulado del año", money(r.acumulado)]);
      if (r.margenTope !== null) rows.push(["Margen antes del tope de $5,000,000", money(r.margenTope)]);
    }
    const notas = [];
    if (r.acumuladoCapturado === null) {
      notas.push("Sin el acumulado del año no se puede verificar el tope anual.");
    } else if (r.rebasaTope) {
      notas.push("<strong>Atención:</strong> este mes rebasaste el tope de $5,000,000. La estimación usa la tasa del mes. RESICO deja de aplicar a partir del mes siguiente (art. 113-E).");
    } else if (r.margenTope === 0) {
      notas.push("Alcanzaste el tope anual de $5,000,000 sin rebasarlo.");
    }
    if (r.saldoAFavor > 0) {
      notas.push("La retención de 1.25% es mayor que el ISR determinado porque la tasa del mes es de 1.00% o 1.10%. Revisa con tu contador cómo se acredita la diferencia.");
    }
    notas.push("Se paga a más tardar el día 17 del mes siguiente. Estimación informativa; no incluye IVA.");
    out.innerHTML = `<div class="result-kicker">${kicker}</div><div class="big">${money(big)}</div>` + tabla(rows) + notas.map((n) => `<p class="result-note">${n}</p>`).join("");
  }

  document.addEventListener("input", renderResico);
  document.addEventListener("change", renderResico);
  renderResico();
}
