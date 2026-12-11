/* Gráficas SVG sin dependencias externas (cero costo, cero CDN). */
(function (global) {
  const NS = "http://www.w3.org/2000/svg";
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const fmt = (n) => "$" + Math.round(n).toLocaleString("es-MX");

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* Barras agrupadas: real vs estimado por día */
  function serie(container, datos) {
    container.innerHTML = "";
    const W = 760, H = 240, P = { l: 48, r: 10, t: 10, b: 28 };
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Ingresos de los últimos 30 días" }, container);
    const max = Math.max(1, ...datos.map((d) => Math.max(d.real, d.estimado)));
    const iw = W - P.l - P.r, ih = H - P.t - P.b, bw = iw / datos.length;
    for (let i = 0; i <= 4; i++) {
      const y = P.t + ih - (ih * i) / 4;
      el("line", { x1: P.l, x2: W - P.r, y1: y, y2: y, stroke: css("--line") }, svg);
      const t = el("text", { x: P.l - 6, y: y + 4, "text-anchor": "end", "font-size": 11, fill: css("--muted") }, svg);
      t.textContent = fmt((max * i) / 4);
    }
    datos.forEach((d, i) => {
      const x = P.l + i * bw;
      const he = (d.estimado / max) * ih, hr = (d.real / max) * ih;
      const r1 = el("rect", { x: x + bw * 0.1, y: P.t + ih - he, width: bw * 0.38, height: he, fill: css("--est"), rx: 2 }, svg);
      const r2 = el("rect", { x: x + bw * 0.5, y: P.t + ih - hr, width: bw * 0.38, height: hr, fill: css("--accent"), rx: 2 }, svg);
      const tip = `${d.fecha}: real ${fmt(d.real)} · estimado ${fmt(d.estimado)}`;
      el("title", {}, r1).textContent = tip; el("title", {}, r2).textContent = tip;
      if (i % 5 === 0 || i === datos.length - 1) {
        const t = el("text", { x: x + bw / 2, y: H - 8, "text-anchor": "middle", "font-size": 10, fill: css("--muted") }, svg);
        t.textContent = d.fecha.slice(5);
      }
    });
  }

  /* Barras horizontales: MXN/h por actividad */
  function horizontal(container, items, etiqueta, valor) {
    container.innerHTML = "";
    if (!items.length) { container.innerHTML = '<p class="muted">Aún no hay datos cobrados.</p>'; return; }
    const W = 520, fila = 30, H = items.length * fila + 10, L = 170;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, container);
    const max = Math.max(1, ...items.map((x) => x[valor]));
    items.forEach((it, i) => {
      const y = 5 + i * fila;
      const t = el("text", { x: L - 8, y: y + 18, "text-anchor": "end", "font-size": 12, fill: css("--text") }, svg);
      t.textContent = String(it[etiqueta]).slice(0, 24);
      const w = ((W - L - 70) * it[valor]) / max;
      el("rect", { x: L, y: y + 4, width: Math.max(2, w), height: 20, rx: 4, fill: css("--accent") }, svg);
      const v = el("text", { x: L + w + 6, y: y + 18, "font-size": 12, fill: css("--muted") }, svg);
      v.textContent = fmt(it[valor]) + "/h";
    });
  }

  global.Charts = { serie, horizontal, fmt };
})(window);
