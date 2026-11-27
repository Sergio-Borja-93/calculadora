"use strict";
// Edificamás · Calculadora móvil (PWA). Datos guardados en el teléfono (localStorage).
const VERSION = "1.0";
const $ = s => document.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
};
const copia = o => JSON.parse(JSON.stringify(o));

// ---------- Valores iniciales (los mismos de la versión de escritorio) ----------
const CFG0 = {
  empresa: "EDIFICAMAS", telefono: "0981549496", ciudad: "Tobati", direccion: "Barrio San Antonio",
  capSencillo: 11000, capDoble: 17000, validez: 7, ganMin: 0, logo: "", camionDef: "Sencillo",
  materiales: [
    { id: 1, pres: "Ladrillo Hueco", tobati: 950, peso: 2.5, activo: true },
    { id: 2, pres: "Ladrillo Comun", tobati: 530, peso: 1.2, activo: true },
    { id: 3, pres: "Ladrillo 3 Agujero", tobati: 650, peso: 1.4, activo: true },
    { id: 4, pres: "Teja", tobati: 1000, peso: 2.0, activo: true },
    { id: 5, pres: "Tejuelon", tobati: 2000, peso: 2.8, activo: true }
  ],
  sigId: 6
};
const nuevaCarga = () => ({ camion: cfg ? cfg.camionDef : "Sencillo", flete: 0, q: {} });
const nuevoCalc = () => ({ cliente: "", telefono: "", ciudad: "", factura: "NO", dos: false, modo: "dividir",
  presup: 0, vista: 0, cargas: [nuevaCarga(), nuevaCarga()], editId: null });

let cfg = null;
cfg = Object.assign(copia(CFG0), LS.get("edi_cfg", {}));
let calc = Object.assign(nuevoCalc(), LS.get("edi_calc", {}));
let hist = LS.get("edi_hist", []);
let tab = "calc";
const guardarCfg = () => LS.set("edi_cfg", cfg);
const guardarCalc = () => LS.set("edi_calc", calc);
const guardarHist = () => LS.set("edi_hist", hist);

// ---------- Formatos ----------
const miles = n => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const fmtGs = n => (Math.round(n) < 0 ? "-" : "") + miles(n) + " Gs.";
const fmtNum = n => { n = Number(n) || 0; if (Number.isInteger(n)) return (n < 0 ? "-" : "") + miles(n);
  return n.toFixed(1).replace(".", ","); };
const parseN = t => { t = String(t ?? "").replace(/\s/g, "").replace(/\./g, "").replace(",", "."); return parseFloat(t) || 0; };
const parseDec = t => parseFloat(String(t ?? "").replace(",", ".")) || 0;
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fechaLatina = iso => iso.split("-").reverse().join("/");
const pad4 = n => String(n).padStart(4, "0");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const colorGan = (v, min = null) => v < 0 ? "bad" : (min !== null && v < min ? "warn" : (v > 0 ? "ok" : ""));

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.style.display = "block";
  clearTimeout(toast._t); toast._t = setTimeout(() => t.style.display = "none", 2600);
}

// ---------- Cálculos (misma lógica que la versión de escritorio) ----------
const matsActivos = () => cfg.materiales.filter(m => m.activo);
const capacidad = c => c.camion === "Doble Eje" ? +cfg.capDoble : +cfg.capSencillo;

function leerCarga(c) {
  // Con Factura SÍ el precio al cliente lleva +10% de IVA; la ganancia se calcula sobre el precio base.
  const m = calc.factura === "SÍ" ? 1.1 : 1;
  const items = [], filas = {};
  const tot = { cant: 0, peso: 0, costo: 0, venta: 0, cli: 0, flete: +c.flete || 0 };
  for (const mat of matsActivos()) {
    const q = c.q[mat.id] || {};
    const cant = +q.cant || 0, precio = +q.precio || 0;
    const peso = cant * mat.peso, costo = cant * mat.tobati, venta = cant * precio;
    filas[mat.id] = { peso, costo, venta, gan: venta - costo };
    if (cant > 0) items.push({ material: mat.pres, cantidad: cant, precio: precio * m, costoU: mat.tobati,
      peso, costo, subtotal: venta * m });
    tot.cant += cant; tot.peso += peso; tot.costo += costo; tot.venta += venta; tot.cli += venta * m;
  }
  return { items, tot, filas };
}
function unir(items) { // junta el mismo material al mismo precio en una sola línea
  const out = [];
  for (const it of items) {
    const u = out.find(x => x.material === it.material && Math.abs(x.precio - it.precio) < 0.01);
    if (u) { u.cantidad += it.cantidad; u.peso += it.peso; u.costo += it.costo; u.subtotal += it.subtotal; }
    else out.push({ ...it });
  }
  return out;
}
const cargasPres = () => !calc.dos ? [0] : (calc.modo === "dividir" ? [0, 1] : [calc.presup]);
function leerTodo() {
  const items = [], t = { cant: 0, peso: 0, costo: 0, venta: 0, cli: 0, flete: 0 };
  for (const i of cargasPres()) {
    const r = leerCarga(calc.cargas[i]); items.push(...r.items);
    for (const k in t) t[k] += r.tot[k];
  }
  return { items: unir(items), t };
}
function estadoCarga(c, peso) {
  const cap = capacidad(c), pct = cap > 0 ? peso / cap * 100 : 0;
  let cls = "ok", txt = `${fmtNum(peso)} / ${fmtNum(cap)} kg (${pct.toFixed(0)}%)`;
  if (cap > 0 && peso > cap) { cls = "bad"; txt += " ⚠ no entra"; } else if (pct >= 90) cls = "warn";
  return { pct, cls, txt };
}
function datosPresupuesto() {
  const { items, t } = leerTodo();
  const rec = calc.editId ? hist.find(h => h.id === calc.editId) : null;
  return { numero: rec ? rec.numero : null, fecha: rec ? rec.fecha : hoy(), cliente: calc.cliente.trim(),
    telefono: calc.telefono.trim(), ciudad: calc.ciudad.trim(), factura: calc.factura,
    items, total: t.cli, peso: t.peso };
}

// ---------- Navegación ----------
$("#nav").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  tab = b.dataset.t; render(); window.scrollTo(0, 0);
});
function render() {
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("on", b.dataset.t === tab));
  const rec = calc.editId ? hist.find(h => h.id === calc.editId) : null;
  $("#sub").textContent = rec ? `Editando N° ${pad4(rec.numero)}` : "";
  $("#resumen").style.display = tab === "calc" ? "block" : "none";
  ({ calc: renderCalc, pres: renderPres, hist: renderHist, conf: renderConf })[tab]();
}
const seg = (name, opts, val) => `<div class="seg" data-seg="${name}">` +
  opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(val) ? "on" : ""}">${l}</button>`).join("") + `</div>`;

// ---------- Pestaña CALCULAR ----------
function renderCalc() {
  const c = calc.cargas[calc.dos ? calc.vista : 0];
  let h = `<div class="h">Cliente</div><div class="card">
    <input data-c="cliente" placeholder="Nombre del cliente" value="${esc(calc.cliente)}">
    <div class="row" style="margin-top:8px">
      <input data-c="telefono" type="tel" placeholder="Teléfono" value="${esc(calc.telefono)}">
      <input data-c="ciudad" placeholder="Ciudad" value="${esc(calc.ciudad)}"></div>
    <div class="row sp" style="margin-top:10px"><span>Factura</span>
      <div style="width:150px">${seg("factura", [["NO", "NO"], ["SÍ", "SÍ (+IVA)"]], calc.factura)}</div></div>
  </div>
  <div class="card"><div class="row sp"><span>Dos camiones</span>
    <label class="toggle"><input type="checkbox" id="dos" ${calc.dos ? "checked" : ""}><i></i></label></div>`;
  if (calc.dos) {
    h += `<div style="margin-top:10px">${seg("modo", [["dividir", "Dividir carga"], ["comparar", "Comparar"]], calc.modo)}</div>`;
    if (calc.modo === "comparar") h += `<label class="f">Va al presupuesto</label>${seg("presup", [[0, "Carga A"], [1, "Carga B"]], calc.presup)}`;
    h += `<p class="mut" style="margin:8px 2px 0">${calc.modo === "dividir"
      ? "Suma las dos cargas en un solo presupuesto (2 viajes)." : "No suma: muestra cuál deja más ganancia."}</p>`;
  }
  h += `</div>`;
  if (calc.dos) h += `<div style="margin:14px 0 4px">${seg("vista", [[0, "🚚 Carga A"], [1, "🚚 Carga B"]], calc.vista)}</div>`;
  h += `<div class="card">
    ${seg("camion", [["Sencillo", `Sencillo · ${fmtNum(cfg.capSencillo)} kg`], ["Doble Eje", `Doble Eje · ${fmtNum(cfg.capDoble)} kg`]], c.camion)}
    <label class="f">Flete de este viaje (Gs.)</label>
    <input class="num" data-k="flete" inputmode="numeric" placeholder="0" value="${c.flete ? miles(c.flete) : ""}">
    <div class="row sp" style="margin-top:10px"><span class="mut">Carga del camión</span><span id="cap-txt"></span></div>
    <div class="bar"><i id="cap-bar"></i></div></div>
  <div class="h">Materiales</div>`;
  for (const m of matsActivos()) {
    const q = c.q[m.id] || {};
    h += `<div class="mat"><div class="row sp"><span class="t">${esc(m.pres)}</span>
      <span class="mut">Tobatí ${fmtGs(m.tobati)} · ${fmtNum(m.peso)} kg</span></div>
      <div class="g"><div><label>Cantidad</label><input class="num" data-q="cant" data-m="${m.id}" inputmode="numeric" placeholder="0" value="${q.cant ? miles(q.cant) : ""}"></div>
      <div><label>Precio de venta c/u</label><input class="num" data-q="precio" data-m="${m.id}" inputmode="numeric" placeholder="0" value="${q.precio ? miles(q.precio) : ""}"></div></div>
      <div class="calc" id="mc-${m.id}"></div></div>`;
  }
  if (!matsActivos().length) h += `<div class="empty">No hay materiales activos. Agregalos en Ajustes.</div>`;
  h += `<div class="mut" id="ctot" style="margin:6px 2px 12px"></div>
    <div class="row"><button class="btn sec grow" id="limpiar">Limpiar</button>
    <button class="btn grow" id="guardar">💾 Guardar presupuesto</button></div>`;
  $("#main").innerHTML = h;
  actualizarCalc();
}

function actualizarCalc() {
  const vis = calc.dos ? calc.vista : 0;
  const r = leerCarga(calc.cargas[vis]);
  for (const m of matsActivos()) {
    const el = document.getElementById("mc-" + m.id); if (!el) continue;
    const f = r.filas[m.id];
    el.innerHTML = f.costo || f.venta
      ? `<span>${fmtNum(f.peso)} kg</span><span>Costo ${fmtGs(f.costo)}</span><span class="${colorGan(f.gan)}">Gan. ${fmtGs(f.gan)}</span>` : "";
  }
  const ec = estadoCarga(calc.cargas[vis], r.tot.peso);
  const ct = $("#cap-txt"); if (ct) { ct.textContent = ec.txt; ct.className = ec.cls; }
  const bar = $("#cap-bar"); if (bar) { bar.style.width = Math.min(ec.pct, 100) + "%";
    bar.style.background = `var(--${ec.cls === "ok" ? "ok" : ec.cls === "warn" ? "warn" : "bad"})`; }
  const tt = $("#ctot"); if (tt) tt.textContent = calc.dos
    ? `Carga ${"AB"[vis]}: ${fmtNum(r.tot.cant)} u · venta ${fmtGs(r.tot.venta)} · bruta ${fmtGs(r.tot.venta - r.tot.costo)}` : "";
  renderResumen();
}

function renderResumen() {
  const { t } = leerTodo();
  const bruta = t.venta - t.costo, neta = bruta - t.flete;
  const totales = calc.cargas.map(c => leerCarga(c).tot);
  let carga;
  if (calc.dos && calc.modo === "dividir") {
    carga = totales.map((tt, i) => { const e = estadoCarga(calc.cargas[i], tt.peso);
      return `<span class="${e.cls}">${"AB"[i]}: ${e.pct.toFixed(0)}%</span>`; }).join(" · ");
  } else {
    const i = cargasPres()[0], e = estadoCarga(calc.cargas[i], totales[i].peso);
    carga = `<span class="${e.cls}">${e.txt}</span>`;
  }
  let comp = "";
  if (calc.dos && calc.modo === "comparar") {
    const netas = totales.map(tt => tt.venta - tt.costo - tt.flete), dif = netas[0] - netas[1];
    comp = `<div><span>Neta A / B</span><span><span class="${colorGan(netas[0])}">${fmtGs(netas[0])}</span> · <span class="${colorGan(netas[1])}">${fmtGs(netas[1])}</span></span></div>
      <div><span></span><b>${Math.abs(dif) < 0.5 ? "Las dos dejan lo mismo" : `${fmtGs(Math.abs(dif))} a favor de la Carga ${dif > 0 ? "A" : "B"}`}</b></div>`;
  }
  const r = $("#resumen");
  r.innerHTML = `<div class="row sp"><div><div class="mut">Ganancia neta ▾</div>
      <div class="big ${colorGan(neta, +cfg.ganMin)}">${fmtGs(neta)}</div></div>
    <div style="text-align:right"><div class="mut">Total cliente${calc.factura === "SÍ" ? " (IVA incl.)" : ""}</div>
      <div style="font-weight:700;font-size:17px">${fmtGs(t.cli)}</div></div></div>
    <div class="det">
      <div><span>Venta (sin IVA)</span><span>${fmtGs(t.venta)}</span></div>
      <div><span>Costo Tobatí</span><span>${fmtGs(t.costo)}</span></div>
      <div><span>Ganancia bruta</span><span class="${colorGan(bruta)}">${fmtGs(bruta)}</span></div>
      <div><span>Flete${calc.dos && calc.modo === "dividir" ? " (2 viajes)" : ""}</span><span>${fmtGs(t.flete)}</span></div>
      <div><span>Camión</span><span>${carga}</span></div>${comp}</div>`;
}
$("#resumen").addEventListener("click", () => $("#resumen").classList.toggle("open"));

// Eventos de la calculadora
$("#main").addEventListener("input", e => {
  const el = e.target;
  if (tab === "calc") {
    if (el.dataset.c) { calc[el.dataset.c] = el.value; guardarCalc(); return; }
    if (el.dataset.q || el.dataset.k) {
      const v = parseN(el.value); el.value = v ? miles(v) : "";
      const c = calc.cargas[calc.dos ? calc.vista : 0];
      if (el.dataset.k) c.flete = v;
      else { const q = c.q[el.dataset.m] = c.q[el.dataset.m] || {}; q[el.dataset.q] = v; }
      guardarCalc(); actualizarCalc();
    }
  } else if (tab === "conf") confInput(el);
  else if (tab === "hist" && el.id === "buscar") { buscar = el.value; listarHist(); }
});
$("#main").addEventListener("change", e => { if (tab === "calc" && e.target.id === "dos") {
  calc.dos = e.target.checked; if (!calc.dos) calc.vista = 0; guardarCalc(); renderCalc(); } });
$("#main").addEventListener("click", e => {
  const sb = e.target.closest("[data-seg] button");
  if (sb && tab === "calc") {
    const k = sb.parentElement.dataset.seg, v = sb.dataset.v;
    if (k === "camion") { calc.cargas[calc.dos ? calc.vista : 0].camion = v; if (!calc.dos || calc.vista === 0) { cfg.camionDef = v; guardarCfg(); } }
    else calc[k] = ["presup", "vista"].includes(k) ? +v : v;
    guardarCalc(); renderCalc(); return;
  }
  const id = e.target.id;
  if (id === "limpiar") { if (confirm("¿Limpiar la calculadora?")) { calc = nuevoCalc(); guardarCalc(); render(); } }
  else if (id === "guardar") guardarPresupuesto();
});

function guardarPresupuesto() {
  const { items, t } = leerTodo();
  if (!items.length) { toast("Cargá al menos una cantidad para guardar."); return; }
  const rec = calc.editId ? hist.find(h => h.id === calc.editId) : null;
  const hacer = actualizar => {
    const bruta = t.venta - t.costo;
    const datos = { cliente: calc.cliente.trim(), telefono: calc.telefono.trim(), ciudad: calc.ciudad.trim(),
      factura: calc.factura, items, total: t.cli, peso: t.peso, costo: t.costo, bruta, neta: bruta - t.flete,
      flete: t.flete, estado: copia({ ...calc, editId: null }) };
    let r;
    if (actualizar) { r = Object.assign(rec, datos); }
    else {
      r = { id: Date.now(), numero: hist.reduce((m, h) => Math.max(m, h.numero), 0) + 1, fecha: hoy(), ...datos };
      hist.push(r);
    }
    guardarHist(); calc.editId = r.id; guardarCalc(); cerrarModal();
    toast(`Presupuesto N° ${pad4(r.numero)} ${actualizar ? "actualizado" : "guardado"}`);
    tab = "pres"; render();
  };
  if (rec) modal(`<h3 style="margin-top:0">Guardar presupuesto</h3>
    <p class="mut">Estás editando el N° ${pad4(rec.numero)}.</p>
    <button class="btn" style="width:100%" id="m-act">Actualizar N° ${pad4(rec.numero)}</button>
    <button class="btn sec" style="width:100%;margin-top:8px" id="m-new">Guardar como nuevo</button>
    <button class="btn sec" style="width:100%;margin-top:8px" id="m-x">Cancelar</button>`,
    { "m-act": () => hacer(true), "m-new": () => hacer(false), "m-x": cerrarModal });
  else hacer(false);
}

// ---------- Modal ----------
function modal(html, acciones = {}) {
  cerrarModal();
  const m = document.createElement("div"); m.className = "modal"; m.id = "modal";
  m.innerHTML = `<div class="box">${html}</div>`;
  m.addEventListener("click", e => { if (e.target === m) cerrarModal(); const f = acciones[e.target.id]; if (f) f(); });
  document.body.appendChild(m); return m;
}
const cerrarModal = () => { const m = $("#modal"); if (m) m.remove(); };

// ---------- Vista de presupuesto (hoja) ----------
function hojaHTML(d) {
  const dir = [`<b>${esc(cfg.ciudad)}</b>`, esc(cfg.direccion), cfg.telefono ? "Tel.: " + esc(cfg.telefono) : ""].filter(Boolean).join("<br>");
  let filas = d.items.map(it => `<tr><td>${esc(it.material)}</td><td>${fmtNum(it.cantidad)}</td><td>${fmtGs(it.precio)}</td><td>${fmtGs(it.subtotal)}</td></tr>`).join("");
  return `<div class="hoja"><div class="top"><img src="${cfg.logo || "logo.png"}" alt=""><div class="dir">${dir}</div></div>
    <div class="banda"><span>PRESUPUESTO${d.numero ? "&nbsp; N° " + pad4(d.numero) : ""}</span><span>Fecha: ${fechaLatina(d.fecha)}</span></div>
    <div class="cli"><span>Nombre</span><span>${esc(d.cliente) || "—"}</span><span>Teléfono</span><span>${esc(d.telefono) || "—"}</span>
      <span>Ciudad</span><span>${esc(d.ciudad) || "—"}</span><span>Factura</span><span>${d.factura}</span></div>
    <table><tr><th>Material</th><th>Cant.</th><th>Precio unit.</th><th>Total</th></tr>${filas}
      <tr class="tot"><td>TOTAL</td><td></td><td></td><td>${fmtGs(d.total)}</td></tr></table>
    <p style="font-size:12px">Peso total de la carga: <b>${fmtNum(d.peso)} kg</b></p>
    <div class="pie">${pieTexto(d)}</div></div>`;
}
const pieTexto = d => (d.factura === "SÍ" ? "Precios con IVA (10%) incluido · " : "") +
  `Presupuesto válido por ${cfg.validez} días · Precios expresados en guaraníes` + (cfg.empresa ? ` · ${cfg.empresa}` : "");

function renderPres() {
  const d = datosPresupuesto();
  if (!d.items.length) { $("#main").innerHTML = `<div class="empty">📄<br>Todavía no hay cantidades cargadas.<br>Andá a <b>Calcular</b> para armar el presupuesto.</div>`; return; }
  $("#main").innerHTML = `<p class="mut" style="margin:12px 2px 0">Así lo ve el cliente (sin costos ni ganancias)${d.numero ? "" : " · todavía sin guardar"}.</p>
    ${hojaHTML(d)}
    <div class="row" style="margin-top:12px"><button class="btn grow" id="p-share">📤 Compartir PDF</button>
    <button class="btn sec" id="p-down">⬇️</button></div>`;
  $("#p-share").onclick = () => compartirPDF(d);
  $("#p-down").onclick = () => { const b = pdfBlob(d); if (b) descargar(b, nombreArchivo(d)); };
}

// ---------- PDF (jsPDF) ----------
let LOGO = null; // {url, w, h, fmt}
function cargarLogo() {
  const src = cfg.logo || "logo.png";
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement("canvas"); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0);
    LOGO = { url: cv.toDataURL("image/jpeg", 0.92), w: cv.width, h: cv.height, fmt: "JPEG" };
  };
  img.onerror = () => LOGO = null;
  img.src = src;
}
const nombreArchivo = d => (d.numero ? `Presupuesto_${pad4(d.numero)}` : "Presupuesto") +
  (d.cliente ? "_" + d.cliente.replace(/[^\wáéíóúñÁÉÍÓÚÑ]+/g, "_") : "") + ".pdf";

function pdfBlob(d) {
  if (!window.jspdf) { toast("Falta el generador de PDF: abrí la app una vez con internet."); return null; }
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  const L = 18, W = 174, GOLD = [232, 163, 61], DARK = [51, 48, 43], CREAM = [251, 243, 226], GRIS = [125, 125, 125];
  let y = 16, headH = 12;
  if (LOGO) { let w = 50, h = w * LOGO.h / LOGO.w; if (h > 26) { h = 26; w = h * LOGO.w / LOGO.h; }
    doc.addImage(LOGO.url, LOGO.fmt, L, y, w, h); headH = h; }
  else { doc.setFont("helvetica", "bold"); doc.setFontSize(24); doc.setTextColor(...GOLD); doc.text(cfg.empresa, L, y + 9); }
  const dir = [cfg.ciudad, cfg.direccion, cfg.telefono ? "Tel.: " + cfg.telefono : ""].filter(Boolean);
  doc.setFontSize(10); doc.setTextColor(...GRIS);
  let yy = y + headH / 2 - (dir.length - 1) * 2.5 + 1.5;
  dir.forEach((t, i) => { doc.setFont("helvetica", i === 0 ? "bold" : "normal"); doc.text(t, L + W, yy, { align: "right" }); yy += 5; });
  y += headH + 6;
  // Banda dorada
  doc.setFillColor(...GOLD); doc.rect(L, y, W, 11, "F"); doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(13);
  doc.text(d.numero ? `PRESUPUESTO   N° ${pad4(d.numero)}` : "PRESUPUESTO", L + 4, y + 7.3);
  doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.text("Fecha: " + fechaLatina(d.fecha), L + W - 4, y + 7.3, { align: "right" });
  y += 18;
  // Datos del cliente
  const celda = (lbl, val, x1, x2) => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...GRIS); doc.text(lbl, x1, y);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...DARK);
    doc.text(doc.splitTextToSize(val || "—", W * 0.39)[0], x2, y);
  };
  celda("Nombre", d.cliente, L, L + W * 0.14); celda("Ciudad", d.ciudad, L + W * 0.55, L + W * 0.69); y += 7;
  celda("Teléfono", d.telefono, L, L + W * 0.14); celda("Factura", d.factura, L + W * 0.55, L + W * 0.69); y += 9;
  // Tabla
  const cw = [0.38, 0.16, 0.22, 0.24].map(p => p * W), cx = [L]; cw.forEach((w, i) => cx.push(cx[i] + w));
  const fila = (vals, h, fill, color, bold, size) => {
    if (y + h > 280) { doc.addPage(); y = 16; }
    if (fill) { doc.setFillColor(...fill); doc.rect(L, y, W, h, "F"); }
    doc.setTextColor(...color); doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size);
    vals.forEach((v, i) => i === 0 ? doc.text(String(v), cx[0] + 3, y + h / 2 + 1.5)
      : doc.text(String(v), cx[i + 1] - 3, y + h / 2 + 1.5, { align: "right" }));
    y += h;
  };
  fila(["Material", "Cantidad", "Precio unitario", "Total"], 9, DARK, [255, 255, 255], true, 11);
  d.items.forEach((it, i) => {
    fila([it.material, fmtNum(it.cantidad), fmtGs(it.precio), fmtGs(it.subtotal)], 8, i % 2 ? CREAM : [255, 255, 255], DARK, false, 11);
    doc.setDrawColor(227, 217, 196); doc.setLineWidth(0.3); doc.line(L, y, L + W, y);
  });
  fila(["TOTAL", "", "", fmtGs(d.total)], 10, GOLD, [255, 255, 255], true, 13);
  y += 8;
  doc.setFontSize(10); doc.setTextColor(...DARK); doc.setFont("helvetica", "normal");
  doc.text("Peso total de la carga: ", L, y);
  doc.setFont("helvetica", "bold"); doc.text(fmtNum(d.peso) + " kg", L + doc.getTextWidth("Peso total de la carga: "), y);
  y += 12; doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRIS);
  doc.text(doc.splitTextToSize(pieTexto(d), W), L, y);
  return doc.output("blob");
}
function descargar(blob, nombre) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function compartirArchivo(blob, nombre, tipo) {
  const file = new File([blob], nombre, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nombre }); }
    catch (e) { if (e.name !== "AbortError") descargar(blob, nombre); }
  } else descargar(blob, nombre);
}
function compartirPDF(d) { const b = pdfBlob(d); if (b) compartirArchivo(b, nombreArchivo(d), "application/pdf"); }

// ---------- Pestaña HISTORIAL ----------
let buscar = "";
function renderHist() {
  $("#main").innerHTML = `<input id="buscar" type="search" placeholder="🔍 Buscar por nombre o teléfono" value="${esc(buscar)}" style="margin-top:12px">
    <div id="lista"></div>`;
  listarHist();
}
function listarHist() {
  const q = buscar.trim().toLowerCase();
  const lista = hist.filter(h => !q || (h.cliente || "").toLowerCase().includes(q) || (h.telefono || "").includes(q))
    .sort((a, b) => b.numero - a.numero);
  $("#lista").innerHTML = lista.length ? lista.map(h => `<div class="hist">
      <div class="row sp"><b>N° ${pad4(h.numero)}</b><span class="mut">${fechaLatina(h.fecha)}${h.factura === "SÍ" ? " · Factura" : ""}</span></div>
      <div>${esc(h.cliente) || "<span class='mut'>Sin nombre</span>"}${h.telefono ? ` <span class="mut">· ${esc(h.telefono)}</span>` : ""}</div>
      <div class="row sp" style="margin-top:4px"><span>Total ${fmtGs(h.total)}</span><span class="${colorGan(h.neta)}">Neta ${fmtGs(h.neta)}</span></div>
      <div class="acc"><button class="btn sm" data-h="pdf" data-id="${h.id}">📤 PDF</button>
        <button class="btn sm sec" data-h="abrir" data-id="${h.id}">↩️ Abrir</button>
        <button class="btn sm sec" data-h="datos" data-id="${h.id}">✏️ Datos</button>
        <button class="btn sm bad" data-h="borrar" data-id="${h.id}">🗑</button></div></div>`).join("")
    : `<div class="empty">${hist.length ? "Sin resultados." : "🗂️<br>Todavía no guardaste presupuestos."}</div>`;
}
$("#main").addEventListener("click", e => {
  if (tab !== "hist") return;
  const b = e.target.closest("[data-h]"); if (!b) return;
  const h = hist.find(x => x.id === +b.dataset.id); if (!h) return;
  const acc = b.dataset.h;
  if (acc === "pdf") compartirPDF(h);
  else if (acc === "abrir") {
    if (!h.estado) { toast("Este presupuesto no se puede abrir en la calculadora."); return; }
    calc = Object.assign(nuevoCalc(), copia(h.estado), { editId: h.id }); guardarCalc();
    tab = "calc"; render(); toast(`N° ${pad4(h.numero)} abierto en la calculadora`);
  } else if (acc === "borrar") {
    if (!confirm(`¿Borrar el presupuesto N° ${pad4(h.numero)}${h.cliente ? " de " + h.cliente : ""}? No se puede deshacer.`)) return;
    hist = hist.filter(x => x !== h); guardarHist();
    if (calc.editId === h.id) { calc.editId = null; guardarCalc(); }
    render();
  } else if (acc === "datos") editarDatos(h);
});
function editarDatos(h) {
  let fac = h.factura;
  const m = modal(`<h3 style="margin-top:0">Datos del N° ${pad4(h.numero)}</h3>
    <label class="f">Nombre</label><input id="e-cli" value="${esc(h.cliente)}">
    <label class="f">Teléfono</label><input id="e-tel" type="tel" value="${esc(h.telefono)}">
    <label class="f">Ciudad</label><input id="e-ciu" value="${esc(h.ciudad)}">
    <label class="f">Factura (cambia los precios ±10%)</label>${seg("efac", [["NO", "NO"], ["SÍ", "SÍ (+IVA)"]], fac)}
    <div class="row" style="margin-top:14px"><button class="btn sec grow" id="e-x">Cancelar</button><button class="btn grow" id="e-ok">Guardar</button></div>`,
    { "e-x": cerrarModal, "e-ok": () => {
      h.cliente = $("#e-cli").value.trim(); h.telefono = $("#e-tel").value.trim(); h.ciudad = $("#e-ciu").value.trim();
      if (fac !== h.factura) { const f = fac === "SÍ" ? 1.1 : 1 / 1.1;
        h.items.forEach(it => { it.precio *= f; it.subtotal *= f; }); h.total *= f; h.factura = fac; }
      if (h.estado) Object.assign(h.estado, { cliente: h.cliente, telefono: h.telefono, ciudad: h.ciudad, factura: h.factura });
      guardarHist(); cerrarModal(); render(); toast("Datos actualizados");
    } });
  m.querySelector("[data-seg]").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    fac = b.dataset.v; m.querySelectorAll("[data-seg] button").forEach(x => x.classList.toggle("on", x === b)); });
}

// ---------- Pestaña AJUSTES ----------
function renderConf() {
  const inp = (k, lbl, type = "text", extra = "") => `<label class="f">${lbl}</label><input data-cfg="${k}" type="${type}" ${extra} value="${esc(cfg[k])}">`;
  let h = `<div class="h">Empresa</div><div class="card">
    ${inp("empresa", "Nombre")}${inp("telefono", "Teléfono", "tel")}${inp("ciudad", "Ciudad")}${inp("direccion", "Dirección")}
    <label class="f">Logo del presupuesto</label>
    <div class="row"><img src="${cfg.logo || "logo.png"}" style="height:54px;background:#fff;border-radius:8px;padding:4px">
      <label class="btn sm sec">Cambiar<input type="file" accept="image/*" id="logo-file" hidden></label>
      ${cfg.logo ? `<button class="btn sm sec" id="logo-orig">Original</button>` : ""}</div></div>
  <div class="h">Materiales</div>`;
  cfg.materiales.forEach(m => {
    h += `<div class="mat"><div class="row sp"><input data-mat="pres" data-id="${m.id}" value="${esc(m.pres)}" style="font-weight:700">
      <label class="toggle" title="Activo"><input type="checkbox" data-mat="activo" data-id="${m.id}" ${m.activo ? "checked" : ""}><i></i></label></div>
      <div class="g"><div><label>Precio Tobatí (Gs.)</label><input class="num" data-mat="tobati" data-id="${m.id}" inputmode="numeric" value="${miles(m.tobati)}"></div>
      <div><label>Peso por unidad (kg)</label><input class="num" data-mat="peso" data-id="${m.id}" inputmode="decimal" value="${String(m.peso).replace(".", ",")}"></div></div>
      <div style="text-align:right;margin-top:6px"><button class="btn sm bad" data-delmat="${m.id}">Quitar</button></div></div>`;
  });
  h += `<button class="btn sec" style="width:100%" id="addmat">＋ Agregar material</button>
  <div class="h">Parámetros</div><div class="card">
    ${inp("capSencillo", "Capacidad camión Sencillo (kg)", "text", 'inputmode="numeric" class="num"')}
    ${inp("capDoble", "Capacidad camión Doble Eje (kg)", "text", 'inputmode="numeric" class="num"')}
    ${inp("validez", "Validez del presupuesto (días)", "text", 'inputmode="numeric" class="num"')}
    ${inp("ganMin", "Ganancia neta mínima (aviso en amarillo, Gs.)", "text", 'inputmode="numeric" class="num"')}
  </div>
  <div class="h">Copia de seguridad</div><div class="card">
    <p class="mut" style="margin-top:0">Los datos viven solo en este teléfono. Exportá una copia de vez en cuando (por ejemplo, a tu WhatsApp o Drive).</p>
    <div class="row"><button class="btn grow" id="exp">📤 Exportar</button>
    <label class="btn sec grow" style="text-align:center">📥 Importar<input type="file" accept=".json,application/json" id="imp" hidden></label></div></div>
  <p class="mut" style="text-align:center;margin-top:18px">Los cambios se guardan solos · v${VERSION}</p>`;
  $("#main").innerHTML = h;
  ["capSencillo", "capDoble", "validez", "ganMin"].forEach(k => { const el = document.querySelector(`[data-cfg="${k}"]`); el.value = miles(cfg[k]); });
}
function confInput(el) {
  if (el.dataset.cfg) {
    const k = el.dataset.cfg;
    if (["capSencillo", "capDoble", "validez", "ganMin"].includes(k)) { const v = parseN(el.value); el.value = v ? miles(v) : ""; cfg[k] = v; }
    else cfg[k] = el.value;
    guardarCfg(); return;
  }
  if (el.dataset.mat) {
    const m = cfg.materiales.find(x => x.id === +el.dataset.id); const k = el.dataset.mat;
    if (k === "pres") m.pres = el.value;
    else if (k === "tobati") { const v = parseN(el.value); el.value = v ? miles(v) : ""; m.tobati = v; }
    else if (k === "peso") m.peso = parseDec(el.value);
    guardarCfg();
  }
}
$("#main").addEventListener("change", async e => {
  if (tab !== "conf") return;
  const el = e.target;
  if (el.dataset.mat === "activo") { cfg.materiales.find(x => x.id === +el.dataset.id).activo = el.checked; guardarCfg(); }
  else if (el.id === "logo-file" && el.files[0]) {
    const img = new Image(); img.src = URL.createObjectURL(el.files[0]); await img.decode();
    const s = Math.min(1, 700 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
    const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
    cfg.logo = cv.toDataURL("image/jpeg", 0.9); guardarCfg(); cargarLogo(); renderConf(); toast("Logo actualizado");
  } else if (el.id === "imp" && el.files[0]) {
    try {
      const d = JSON.parse(await el.files[0].text());
      if (d.app !== "edificamas" || !d.cfg || !Array.isArray(d.hist)) throw new Error();
      if (!confirm(`Se reemplazarán los datos de este teléfono por la copia del ${d.fecha || "?"} (${d.hist.length} presupuestos). ¿Seguir?`)) return;
      cfg = Object.assign(copia(CFG0), d.cfg); hist = d.hist; guardarCfg(); guardarHist();
      calc = nuevoCalc(); guardarCalc(); cargarLogo(); render(); toast("Copia importada");
    } catch (err) { toast("Ese archivo no es una copia válida de Edificamás."); }
  }
});
$("#main").addEventListener("click", e => {
  if (tab !== "conf") return;
  const t = e.target;
  if (t.id === "addmat") { cfg.materiales.push({ id: cfg.sigId++, pres: "Nuevo material", tobati: 0, peso: 0, activo: true }); guardarCfg(); renderConf();
    const ins = document.querySelectorAll('[data-mat="pres"]'); const last = ins[ins.length - 1]; last.focus(); last.select(); }
  else if (t.dataset.delmat) { const m = cfg.materiales.find(x => x.id === +t.dataset.delmat);
    if (confirm(`¿Quitar "${m.pres}"? Los presupuestos ya guardados no cambian.`)) { cfg.materiales = cfg.materiales.filter(x => x !== m); guardarCfg(); renderConf(); } }
  else if (t.id === "logo-orig") { cfg.logo = ""; guardarCfg(); cargarLogo(); renderConf(); }
  else if (t.id === "exp") {
    const d = { app: "edificamas", v: 1, fecha: hoy(), cfg, hist };
    compartirArchivo(new Blob([JSON.stringify(d)], { type: "application/json" }), `Edificamas_copia_${hoy()}.json`, "application/json");
  }
});

// ---------- Inicio ----------
cargarLogo();
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
