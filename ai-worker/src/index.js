// Punto de entrada del Worker. Cloudflare solo admite exportar los manejadores aquí;
// toda la lógica (y sus pruebas) vive en core.js.
import { handle } from "./core.js";

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
