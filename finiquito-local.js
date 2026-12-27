(() => {
  const help = document.getElementById("f_help");
  const explanation = document.getElementById("f_explanation");
  const result = document.getElementById("f_res");

  function explain() {
    if (!help.open) return;
    const total = result.querySelector(".big");
    if (!total) {
      explanation.textContent = result.querySelector(".result-error")?.textContent || "Elige fechas válidas de ingreso y salida.";
      return;
    }
    if (!document.getElementById("f_sal").value) {
      explanation.textContent = `El sueldo está vacío y se calcula como cero. El total estimado es ${total.textContent}. Captura tu sueldo mensual bruto para actualizarlo.`;
      return;
    }

    // Leer las partidas ya calculadas, sin repetir las reglas de elegibilidad.
    const items = new Map(Array.from(result.querySelectorAll("tr:not(.total)"),
      row => [row.cells[0].textContent, row.cells[1].textContent]));
    const parts = [
      `El total de ${total.textContent} es bruto, antes de posibles retenciones.`,
      `El finiquito reúne el sueldo pendiente, el aguinaldo proporcional (${items.get("Aguinaldo proporcional")}), las vacaciones pendientes y la prima vacacional. La prima es un pago adicional al de las vacaciones.`
    ];
    const months = items.get("3 meses (salario integrado estimado)");
    if (months) {
      parts.push(`Por despido se suman ${months} por tres meses de salario integrado estimado.`);
      const extra = items.get("20 días por año (si aplican)");
      parts.push(extra
        ? `Al marcar la opción de 20 días por año agregaste ${extra}. Su aplicación depende del caso.`
        : "El total no incluye los 20 días por año.");
    } else {
      parts.push("En la renuncia no se suma indemnización por despido.");
    }
    const premium = items.get("Prima de antigüedad");
    if (premium) parts.push(`El total también incluye ${premium} de prima de antigüedad.`);
    explanation.textContent = parts.join(" ");
  }

  help.addEventListener("toggle", () => {
    if (!help.open) return;
    // Actualizar también si el navegador restauró campos sin emitir eventos.
    if (typeof finiquito === "function") finiquito();
    explain();
  });
  new MutationObserver(explain).observe(result, { childList: true });
  explain();
})();
