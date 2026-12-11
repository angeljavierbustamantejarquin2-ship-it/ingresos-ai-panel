/* INGRESOS AI — lógica del panel. Todo texto externo se escapa (los avisos vienen de internet). */
(function () {
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "#");
  const B64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  /* ---------- Carga y descifrado ---------- */
  async function descifrar(p, password) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: B64(p.salt), iterations: p.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const plano = await crypto.subtle.decrypt({ name: "AES-GCM", iv: B64(p.iv) }, key, B64(p.ct));
    return JSON.parse(new TextDecoder().decode(plano));
  }

  async function cargar() {
    if (window.INGRESOS_DATOS) return iniciar(window.INGRESOS_DATOS);  // vista previa autocontenida
    const nocache = "?t=" + Date.now();
    let r = await fetch("data/data.json" + nocache);
    if (r.ok) return iniciar(await r.json());
    r = await fetch("data/data.enc.json" + nocache);
    if (!r.ok) { document.body.insertAdjacentHTML("beforeend", '<p class="card login">Aún no hay datos. Ejecuta el workflow "Actualizar dashboard".</p>'); return; }
    const paquete = await r.json();
    const guardada = sessionStorage.getItem("ia_pwd");
    if (guardada) { try { return iniciar(await descifrar(paquete, guardada)); } catch (e) { sessionStorage.removeItem("ia_pwd"); } }
    $("#login").hidden = false;
    $("#form-login").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const pwd = $("#pwd").value;
      try {
        const datos = await descifrar(paquete, pwd);
        sessionStorage.setItem("ia_pwd", pwd);
        $("#login").hidden = true;
        iniciar(datos);
      } catch (e) { $("#login-error").hidden = false; }
    });
  }

  /* ---------- Render ---------- */
  function iniciar(d) {
    $("#app").hidden = false;
    const f = d.finanzas;
    $("#banner-demo").hidden = !f.solo_ficticios;
    $("#generado").textContent = new Date(d.generado).toLocaleString("es-MX");

    // KPIs
    $("#k-dia").textContent = fmt(f.dia.real); $("#k-dia-est").textContent = "estimado " + fmt(f.dia.estimado);
    $("#k-sem").textContent = fmt(f.semana.real); $("#k-sem-est").textContent = "estimado " + fmt(f.semana.estimado);
    $("#k-mes").textContent = fmt(f.mes.real); $("#k-mes-est").textContent = "estimado " + fmt(f.mes.estimado);
    $("#k-pend").textContent = fmt(f.pendiente_cobro);
    $("#meta-dia").textContent = fmt(f.dia.meta).replace(".00", "");
    for (const [k, b] of [["dia", f.dia], ["sem", f.semana], ["mes", f.mes]]) {
      $("#bar-" + k).style.width = Math.min(100, b.pct) + "%";
      $("#txt-" + k).textContent = `${fmt(b.real)} de ${fmt(b.meta)} (${b.pct}%) · faltan ${fmt(Math.max(0, b.meta - b.real))}`;
    }

    // Top oportunidades
    const opps = d.oportunidades || [];
    $("#top-opps").innerHTML = opps.filter((o) => ["alta", "media", "pendiente_autorizacion"].includes(o.prioridad)).slice(0, 6)
      .map((o) => `<li><a href="${safeUrl(o.sitio)}" target="_blank" rel="noopener">${esc(o.nombre)}</a> — <b>${o.puntuacion}</b> pts <span class="pill p-${esc(o.prioridad)}">${esc(o.prioridad === "pendiente_autorizacion" ? "confirma edad" : o.prioridad)}</span></li>`).join("")
      || '<li class="muted">Confirma tu edad en la configuración para habilitar más plataformas.</li>';

    // Autorizaciones
    const aut = (d.alertas || []).filter((a) => a.nivel === "autorizacion");
    $("#pend-autorizacion").innerHTML = aut.slice(0, 8).map((a) => `<li>${esc(a.mensaje)}</li>`).join("") || '<li class="muted">Nada pendiente.</li>';

    // Oportunidades (tabla con filtro)
    const pintarOpps = () => {
      const fil = $("#f-prioridad").value;
      $("#t-opps tbody").innerHTML = opps.filter((o) => !fil || o.prioridad === fil).map((o) => `
        <tr><td><a href="${safeUrl(o.sitio)}" target="_blank" rel="noopener">${esc(o.nombre)}</a><br><small class="muted">${esc(o.categoria)} · México: ${esc(o.disponible_mexico)}</small></td>
        <td><b>${o.puntuacion ?? "—"}</b></td>
        <td><span class="pill p-${esc(o.prioridad)}">${esc(o.prioridad)}</span><br><small class="muted">${esc(o.estado_acceso)}</small></td>
        <td>${esc(o.mxn_hora_min)}–${esc(o.mxn_hora_max)}<br><small class="muted">${esc(o.remuneracion_estimada)}</small></td>
        <td>${o.edad_minima ? esc(o.edad_minima) + "+" : "—"}${o.permite_tutor ? "<br><small class='muted'>con tutor</small>" : ""}</td>
        <td><small>${esc(o.metodo_pago)}</small></td>
        <td><small>${esc(o.riesgos)}</small></td></tr>`).join("");
    };
    $("#f-prioridad").onchange = pintarOpps; pintarOpps();

    $("#t-leads tbody").innerHTML = (d.leads || []).map((l) => `
      <tr><td><a href="${safeUrl(l.url)}" target="_blank" rel="noopener">${esc(l.titulo)}</a><br><small class="muted">${esc(l.empresa)}</small></td>
      <td>${esc(l.servicio)}</td><td>${l.puntuacion ?? "—"}</td>
      <td>${l.cotizacion ? fmt(l.cotizacion.precio_mxn) : "—"}</td><td>${esc(l.estado)}</td>
      <td><a href="${safeUrl(l.fuente_url)}" target="_blank" rel="noopener">${esc(l.fuente)}</a></td></tr>`).join("")
      || '<tr><td colspan="6" class="muted">Sin avisos todavía. Se buscan una vez al día.</td></tr>';

    // Kanban de trabajos
    const columnas = [["disponible", "Disponibles"], ["preparada", "Preparadas"], ["en_revision", "En revisión"],
      ["entregada", "Entregadas"], ["pagada", "Pagadas"], ["requiere_humano", "Requieren intervención"]];
    const tareas = d.tareas || [];
    $("#kanban").innerHTML = columnas.map(([k, n]) => {
      const ts = tareas.filter((t) => t.estado === k);
      return `<div class="col"><h4>${n}<span class="pill">${ts.length}</span></h4>${ts.map((t) => `
        <div class="task"><b>${esc(t.titulo)}</b>${t.cliente ? esc(t.cliente) + " · " : ""}${t.precio_sugerido_mxn ? fmt(t.precio_sugerido_mxn) : ""}
        <br><code>${esc(t.id)}</code>${(t.archivos || []).map((a) => `<br><small>📄 ${esc(a)}</small>`).join("")}</div>`).join("")}</div>`;
    }).join("");

    // Estadísticas
    Charts.serie($("#chart-serie"), f.serie_30d || []);
    Charts.horizontal($("#chart-actividad"), (f.por_actividad || []).filter((x) => x.mxn_hora_real > 0), "categoria", "mxn_hora_real");
    $("#t-plat tbody").innerHTML = (f.por_plataforma || []).map((p) => `<tr><td>${esc(p.plataforma)}</td><td>${fmt(p.estimado)}</td><td>${fmt(p.real)}</td><td>${fmt(p.mxn_hora_real)}</td></tr>`).join("");
    $("#prom-hora").textContent = fmt(f.promedio_hora);
    $("#recs-encuestas").innerHTML = (d.encuestas || []).map((r) => `<li><b>${esc(r.plataforma)}</b>: ${fmt(r.mxn_hora_real)}/h — ${esc(r.accion)}</li>`).join("")
      || '<li class="muted">Registra tus sesiones de encuestas para saber si valen la pena.</li>';

    // Alertas
    const alertas = d.alertas || [];
    $("#badge-alertas").textContent = alertas.filter((a) => a.nivel !== "info").length || "";
    $("#lista-alertas").innerHTML = alertas.map((a) => `<li class="${esc(a.nivel)}">${esc(a.mensaje)}<small>${esc(a.tipo)} · ${new Date(a.ultima_vez).toLocaleString("es-MX")}</small></li>`).join("")
      || '<li>Sin alertas.</li>';
    $("#t-runs tbody").innerHTML = (d.ejecuciones || []).map((r) => `<tr><td>${new Date(r.fecha).toLocaleString("es-MX")}</td><td>${esc(r.modulo)}</td><td>${r.ok ? "✅" : "❌ " + esc(r.detalle)}</td></tr>`).join("");
  }

  /* ---------- Pestañas (también por #enlace, p. ej. .../dashboard/#alertas) ---------- */
  const abrir = (nombre) => {
    const b = document.querySelector(`#tabs button[data-tab="${nombre}"]`);
    if (!b) return;
    document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("active", x === b));
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + nombre));
  };
  document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => { abrir(b.dataset.tab); history.replaceState(null, "", "#" + b.dataset.tab); }));
  if (location.hash) abrir(location.hash.slice(1));

  cargar();
})();
