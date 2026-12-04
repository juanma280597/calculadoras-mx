"use strict";
// Asistente con IA opcional: explica el resultado y responde preguntas.
// No contiene claves; llama a un Worker propio (ver ai-worker/) y, si falla,
// muestra una explicación básica generada localmente.

(function (root) {
  const TOOL_BY_RESULT_ID = {
    s_res: "sueldo",
    f_res: "finiquito",
    a_res: "aguinaldo",
    v_res: "vacaciones",
    h_res: "horas-extra",
    p_res: "ptu",
  };
  const MAX_QUESTION = 300;
  const MAX_INPUTS = 1200;
  const MAX_RESULT = 1800;
  const COOLDOWN_MS = 4000;

  const squash = (text, max) => String(text || "").replace(/\s+/g, " ").trim().slice(0, max);

  function collectInputs(card) {
    const parts = [];
    card.querySelectorAll("input, select").forEach((el) => {
      if (el.type === "hidden" || el.type === "button" || !el.id) return;
      const label = card.querySelector(`label[for="${el.id}"]`);
      let value = el.value;
      if (el.type === "checkbox" || el.type === "radio") value = el.checked ? "sí" : "no";
      else if (el.tagName === "SELECT" && el.selectedOptions && el.selectedOptions[0]) value = el.selectedOptions[0].textContent;
      if (value === "" || value == null) return;
      parts.push(`${squash(label ? label.textContent : el.id, 80)}: ${squash(value, 40)}`);
    });
    return squash(parts.join("; "), MAX_INPUTS);
  }

  function buildPayload({ tool, mode, inputs, result, question }) {
    const payload = { tool, mode, inputs: squash(inputs, MAX_INPUTS), result: squash(result, MAX_RESULT) };
    if (mode === "ask") payload.question = squash(question, MAX_QUESTION);
    return payload;
  }

  function fallbackText(tool) {
    const base =
      "Por ahora no puedo generar la explicación con IA. Mientras tanto: revisa el desglose del resultado, compáralo con tu recibo de nómina o con lo que te informe tu patrón y consulta las fuentes oficiales al final de la página.";
    const extra = {
      sueldo: " Recuerda que el IMSS y el subsidio al empleo se estiman; tu nómina real puede variar.",
      finiquito: " El finiquito y la liquidación dependen de la causa de la salida y de lo que ya te hayan pagado.",
      aguinaldo: " La parte exenta del aguinaldo es de 30 UMA; solo se calcula ISR sobre el excedente.",
      vacaciones: " Los días de vacaciones mínimos dependen de tus años de servicio según la LFT.",
      "horas-extra": " Las primeras 9 horas extra semanales se pagan dobles y las demás triples.",
      ptu: " La PTU depende de la utilidad fiscal de la empresa y de tus días trabajados y salarios.",
    };
    return base + (extra[tool] || "");
  }

  async function requestAssistant(endpoint, payload, fetchImpl) {
    const doFetch = fetchImpl || (typeof fetch === "function" ? fetch : null);
    if (!endpoint || !doFetch) return { ok: false, message: fallbackText(payload.tool) };
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
    try {
      const response = await doFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      });
      let data = null;
      try {
        data = await response.json();
      } catch (_) {
        data = null;
      }
      if (response.ok && data && data.ok && typeof data.text === "string" && data.text) return { ok: true, text: data.text };
      const message = data && typeof data.message === "string" && data.message ? data.message : null;
      if (data && data.fallback) return { ok: false, message: message || fallbackText(payload.tool), fallback: true };
      if (data && typeof data.error === "string") return { ok: false, message: data.error };
      return { ok: false, message: fallbackText(payload.tool) };
    } catch (_) {
      return { ok: false, message: fallbackText(payload.tool) };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function mount(doc, config, fetchImpl) {
    const endpoint = config && typeof config.endpoint === "string" ? config.endpoint.trim() : "";
    if (!endpoint) return null; // función apagada
    const resultEl = Object.keys(TOOL_BY_RESULT_ID).map((id) => doc.getElementById(id)).find(Boolean);
    if (!resultEl) return null;
    const tool = TOOL_BY_RESULT_ID[resultEl.id];
    const card = resultEl.closest(".calc-card") || doc.body;

    const box = doc.createElement("section");
    box.className = "ai-box";
    box.setAttribute("aria-labelledby", "ai-title");
    box.innerHTML =
      '<h3 id="ai-title">Asistente con IA <span class="badge">Beta</span></h3>' +
      '<p class="ai-note">Pide una explicación de tu resultado o haz una pregunta. No escribas datos personales (nombre, RFC, CURP, empresa). Se envían a Google solo los montos y tu pregunta para generar la respuesta.</p>' +
      '<div class="action-row"><button class="btn secondary" type="button" data-ai="explain">Explícame mi resultado</button></div>' +
      '<div class="ai-ask"><label for="ai-question">O pregunta algo sobre este cálculo</label>' +
      `<div class="ai-ask-row"><input id="ai-question" type="text" maxlength="${MAX_QUESTION}" autocomplete="off" placeholder="Ej. ¿Por qué se descuenta ISR?">` +
      '<button class="btn" type="button" data-ai="ask">Preguntar</button></div></div>' +
      '<div class="ai-out" role="status" aria-live="polite"></div>' +
      '<p class="ai-note">Respuesta generada por IA; puede contener errores. Es informativa y no sustituye asesoría fiscal, contable o legal.</p>';
    const anchor = card.querySelector(".action-row") || resultEl;
    anchor.insertAdjacentElement("afterend", box);

    const out = box.querySelector(".ai-out");
    const input = box.querySelector("#ai-question");
    let busy = false;
    let last = 0;

    async function run(mode) {
      if (busy) return;
      const resultText = squash(resultEl.textContent, MAX_RESULT);
      if (resultText.length < 5 || resultEl.querySelector(".result-error")) {
        out.textContent = "Primero completa los datos para obtener un resultado.";
        return;
      }
      const question = input.value;
      if (mode === "ask" && squash(question, MAX_QUESTION).length < 3) {
        out.textContent = "Escribe tu pregunta.";
        return;
      }
      const now = Date.now();
      if (now - last < COOLDOWN_MS) {
        out.textContent = "Espera unos segundos antes de volver a consultar.";
        return;
      }
      busy = true;
      last = now;
      box.querySelectorAll("button").forEach((b) => (b.disabled = true));
      out.textContent = "Pensando…";
      const payload = buildPayload({ tool, mode, inputs: collectInputs(card), result: resultText, question });
      const answer = await requestAssistant(endpoint, payload, fetchImpl);
      out.textContent = answer.ok ? answer.text : answer.message; // textContent: nunca HTML de la IA
      out.classList.toggle("ai-fallback", !answer.ok);
      box.querySelectorAll("button").forEach((b) => (b.disabled = false));
      busy = false;
    }

    box.querySelectorAll("button[data-ai]").forEach((b) => b.addEventListener("click", () => run(b.dataset.ai)));
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") run("ask");
    });
    return box;
  }

  const api = { TOOL_BY_RESULT_ID, collectInputs, buildPayload, fallbackText, requestAssistant, mount };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined" && root.CALC_AI) {
    const start = () => mount(document, root.CALC_AI);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
