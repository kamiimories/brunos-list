const IDB = "BrunoListV2";
let orders = JSON.parse(localStorage.getItem("bruno_v2_orders") || "[]");
let undoStack = [];
let ordersDir = null;
let pdfDir = null;
let pdfNames = [];

function today() {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function stamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
function openSuiteApp(which) {
  const key = which === "clip" ? "suite_url_clip" : which === "dock" ? "suite_url_dock" : "suite_url_bruno";
  let url = localStorage.getItem(key) || "";
  if (!url) {
    url = prompt(which === "clip" ? "Paste Clipboard URL:" : which === "dock" ? "Paste Dock URL:" : "Paste Bruno URL:", "");
    if (!url) return;
    localStorage.setItem(key, url.trim());
  }
  window.open(url, "_blank");
}
function toast(m) {
  const el = document.getElementById("toast");
  el.textContent = m; el.classList.remove("hidden");
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.add("hidden"), 2800);
}
function openIdb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("h");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbSet(k, v) {
  const db = await openIdb();
  return new Promise((res, rej) => {
    const t = db.transaction("h", "readwrite");
    t.objectStore("h").put(v, k);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}
async function idbGet(k) {
  const db = await openIdb();
  return new Promise((res, rej) => {
    const q = db.transaction("h", "readonly").objectStore("h").get(k);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

function status() {
  const p = [];
  if (ordersDir) p.push("Orders folder linked");
  if (pdfDir) p.push(`${pdfNames.length} PDFs`);
  document.getElementById("status").textContent = p.join(" · ") || "Link Orders folder to deploy, or use Load list";
}
function persist() { localStorage.setItem("bruno_v2_orders", JSON.stringify(orders)); }
function lineKey(po, part) {
  return `${String(po || "").trim().toLowerCase()}||${String(part || "").trim().toLowerCase()}`;
}
function saveState() {
  undoStack.push(JSON.stringify(orders));
  if (undoStack.length > 50) undoStack.shift();
  updateUndoBtn();
}
function undo() {
  if (!undoStack.length) return;
  orders = JSON.parse(undoStack.pop());
  persist();
  updateUndoBtn();
  render();
  toast("Undone");
}
function updateUndoBtn() {
  const btn = document.getElementById("undoBtn");
  const c = document.getElementById("undoCount");
  if (btn) btn.disabled = !undoStack.length;
  if (c) c.textContent = undoStack.length ? `(${undoStack.length})` : "";
}

function parseCsv(row) {
  const out = []; let cur = "", q = false;
  for (const ch of row) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map(x => x.replace(/^"|"$/g, "").trim());
}
function normDate(s) {
  if (!s) return "";
  s = String(s).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    let y = parseInt(m[3], 10);
    if (y < 100) y += 2000;
    const p = n => String(n).padStart(2, "0");
    return `${y}-${p(m[1])}-${p(m[2])}`;
  }
  return s;
}

function rowHtml() {
  return `<div class="add-row relative grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-2xl bg-cream-50 border border-cream-200">
    <button type="button" class="absolute top-2 right-2 text-xs font-bold text-rose-600 hover:underline" onclick="this.closest('.add-row').remove()">Remove</button>
    <div class="flex items-end gap-2 pb-1">
      <label class="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-2 cursor-pointer">
        <input type="checkbox" class="pri w-4 h-4 accent-amber-500" /> Priority
      </label>
    </div>
    <div><label class="text-[10px] font-bold uppercase text-slate-400">Order date</label><input type="date" class="od w-full px-2 py-1.5 rounded-lg border text-sm" value="${today()}" /></div>
    <div><label class="text-[10px] font-bold uppercase text-slate-400">Due date</label><input type="date" class="dd w-full px-2 py-1.5 rounded-lg border text-sm" value="${today()}" /></div>
    <div><label class="text-[10px] font-bold uppercase text-slate-400">Designation</label><input type="text" list="desigList" class="des w-full px-2 py-1.5 rounded-lg border text-sm" value="Wolfsteel" placeholder="Wolfsteel / NAC / custom" /></div>
    <div><label class="text-[10px] font-bold uppercase text-slate-400">Part #</label><input type="text" list="pdfList" class="pn w-full px-2 py-1.5 rounded-lg border text-sm" placeholder="autocomplete from PDFs" /></div>
    <div><label class="text-[10px] font-bold uppercase text-slate-400">Qty</label><input type="number" min="1" value="1" class="qy w-full px-2 py-1.5 rounded-lg border text-sm" /></div>
    <div><label class="text-[10px] font-bold uppercase text-slate-400">PO</label><input type="text" class="po w-full px-2 py-1.5 rounded-lg border text-sm" placeholder="same PO ok for other parts" /></div>
  </div>`;
}
function openAdd() {
  document.getElementById("addRows").innerHTML = rowHtml();
  document.getElementById("addModal").classList.remove("hidden");
}
function closeAdd() { document.getElementById("addModal").classList.add("hidden"); }
function addRow() { document.getElementById("addRows").insertAdjacentHTML("beforeend", rowHtml()); }
function commitAdds() {
  const rows = [...document.querySelectorAll("#addRows .add-row")];
  let added = 0;
  for (const r of rows) {
    const orderDate = r.querySelector(".od").value || today();
    const dueDate = r.querySelector(".dd").value || today();
    const designation = r.querySelector(".des").value;
    const partNo = r.querySelector(".pn").value.trim();
    const qty = parseInt(r.querySelector(".qy").value, 10) || 1;
    const po = r.querySelector(".po").value.trim();
    if (!partNo || !po) { alert("Each row needs Part # and PO"); return; }
    const key = lineKey(po, partNo);
    if (orders.some(o => lineKey(o.po, o.partNo) === key)) {
      alert(`Duplicate line: PO ${po} + Part ${partNo}`); return;
    }
    // also no dup within the form itself beyond this loop — track as we go
    const priority = r.querySelector(".pri").checked;
    orders.push({ orderDate, dueDate, designation, partNo, qty, po, priority });
    added++;
  }
  saveState();
  persist(); render(); closeAdd();
  toast(`Added ${added} order(s)`);
}

async function setOrdersFolder() {
  if (!window.showDirectoryPicker) return alert("Use Chrome/Edge");
  try {
    ordersDir = await window.showDirectoryPicker({ mode: "readwrite" });
    await idbSet("ordersDir", ordersDir);
    status(); toast("Orders folder linked");
  } catch (e) { if (e.name !== "AbortError") console.error(e); }
}
async function setPdfFolder() {
  if (!window.showDirectoryPicker) return alert("Use Chrome/Edge");
  try {
    pdfDir = await window.showDirectoryPicker({ mode: "read" });
    await idbSet("pdfDir", pdfDir);
    await scanPdfs();
    status(); toast(`${pdfNames.length} PDF name(s) for autocomplete`);
  } catch (e) { if (e.name !== "AbortError") console.error(e); }
}
async function scanPdfs() {
  pdfNames = [];
  if (!pdfDir) return;
  async function walk(dir) {
    for await (const e of dir.values()) {
      if (e.kind === "file" && e.name.toLowerCase().endsWith(".pdf"))
        pdfNames.push(e.name.replace(/\.pdf$/i, ""));
      else if (e.kind === "directory") { try { await walk(e); } catch (_) {} }
    }
  }
  await walk(pdfDir);
  const dl = document.getElementById("pdfList");
  dl.innerHTML = pdfNames.map(n => `<option value="${n.replace(/"/g, "&quot;")}"></option>`).join("");
}

/** Clipboard-compatible format */
function ordersCsv() {
  let csv = "Priority,Order Date,Due Date,Designation,Part Number,QTY,PO\n";
  orders.forEach(o => {
    const des = (o.designation || "Wolfsteel").trim() || "Wolfsteel";
    csv += [
      o.priority ? "True" : "False",
      o.orderDate || "",
      o.dueDate || "",
      `"${des}"`,
      `"${o.partNo || ""}"`,
      o.qty,
      `"${o.po || ""}"`,
    ].join(",") + "\n";
  });
  return "\ufeff" + csv;
}

async function deployOrders() {
  if (!orders.length) return alert("Nothing to deploy");
  const name = `orders_${stamp()}.csv`;
  const body = ordersCsv();

  if (ordersDir) {
    const fh = await ordersDir.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(body);
    await w.close();
    toast(`Deployed ${name} to Orders folder`);
    return;
  }

  // No folder — save file picker / download
  if (window.showSaveFilePicker) {
    try {
      const fh = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: "CSV", accept: { "text/csv": [".csv"] } }],
      });
      const w = await fh.createWritable();
      await w.write(body);
      await w.close();
      toast(`Saved ${name}`);
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8;" }));
  a.download = name;
  a.click();
  toast(`Downloaded ${name}`);
}

function applyLoadedOrders(next, sourceName) {
  saveState();
  orders = next;
  persist();
  render();
  toast(`Loaded ${orders.length} from ${sourceName}`);
}

function parseOrdersText(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const header = parseCsv(lines[0]).map(h => h.toLowerCase().replace(/\s+/g, ""));
  const idx = (names) => {
    for (const n of names) {
      const i = header.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
  // New: Priority,Order Date,Due Date,Designation,Part Number,QTY,PO
  // Old: DateAdded,DueDate,Qty,Part,Designation,PO
  const iPri = idx(["priority"]);
  const iOrder = idx(["orderdate", "dateadded"]);
  const iDue = idx(["duedate", "due"]);
  const iDes = idx(["designation"]);
  const iPart = idx(["partnumber", "part"]);
  const iQty = idx(["qty", "quantity"]);
  const iPo = idx(["po", "purchaseorder"]);

  const next = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const v = parseCsv(lines[i]);
    const partNo = (iPart >= 0 ? v[iPart] : "").trim();
    const po = (iPo >= 0 ? v[iPo] : "").trim();
    if (!partNo && !po) continue;
    let designation = ((iDes >= 0 ? v[iDes] : "Wolfsteel") || "Wolfsteel").trim();
    const priRaw = iPri >= 0 ? v[iPri] : "";
    next.push({
      priority: /true|yes|1/i.test(priRaw),
      orderDate: normDate(iOrder >= 0 ? v[iOrder] : ""),
      dueDate: normDate(iDue >= 0 ? v[iDue] : ""),
      designation,
      partNo,
      qty: parseInt(iQty >= 0 ? v[iQty] : "1", 10) || 1,
      po,
    });
  }
  return next;
}

/** File picker load (primary) */
function loadListPicker() {
  const input = document.getElementById("csvPicker");
  input.value = "";
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const text = await file.text();
    const next = parseOrdersText(text);
    if (!next.length) return alert("No orders found in that file");
    if (orders.length && !confirm(`Replace working list (${orders.length}) with ${next.length} from ${file.name}?`)) return;
    applyLoadedOrders(next, file.name);
  };
  input.click();
}

async function setOrdersFolderAndMaybeLoad() {
  await setOrdersFolder();
}


function getPreviousBusinessDay(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() - 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function getDayOfWeek(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: "short" });
}
let calCursor = null; // YYYY-MM-01 — full month view (same as Clipboard)
function openCalendar() {
  if (!calCursor) {
    const t = today();
    calCursor = t.slice(0, 8) + "01";
  }
  renderCalendar();
  document.getElementById("calendarModal").classList.remove("hidden");
}
function closeCalendar() { document.getElementById("calendarModal").classList.add("hidden"); }
function calShift(months) {
  const d = new Date(calCursor + "T00:00:00");
  d.setMonth(d.getMonth() + months);
  const p = n => String(n).padStart(2, "0");
  calCursor = `${d.getFullYear()}-${p(d.getMonth() + 1)}-01`;
  renderCalendar();
}
function renderCalendar() {
  const body = document.getElementById("calendarBody");
  if (!body) return;
  if (!calCursor) {
    const t = today();
    calCursor = t.slice(0, 8) + "01";
  }
  const start = new Date(calCursor + "T00:00:00");
  if (isNaN(start.getTime())) {
    body.innerHTML = `<p class="text-rose-600">Calendar date error</p>`;
    return;
  }
  const year = start.getFullYear(), month = start.getMonth();
  const firstDow = (start.getDay() + 6) % 7; // Mon = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const byDate = {};
  orders.forEach(o => {
    const ds = normDate(o.dueDate || "");
    if (!ds) return;
    if (!byDate[ds]) byDate[ds] = [];
    byDate[ds].push(o);
  });
  const monthName = start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  let html = `<div class="flex items-center justify-between mb-3 gap-2">
    <button type="button" class="btn-trendy px-3 py-1.5 rounded-xl text-xs font-bold bg-white border" onclick="calShift(-1)">‹ Prev</button>
    <div class="font-display font-extrabold text-lg">${monthName}</div>
    <button type="button" class="btn-trendy px-3 py-1.5 rounded-xl text-xs font-bold bg-white border" onclick="calShift(1)">Next ›</button>
  </div>
  <div class="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-slate-400 mb-1">
    <div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div><div>Sun</div>
  </div>
  <div class="grid grid-cols-7 gap-1">`;
  for (let i = 0; i < firstDow; i++) {
    html += `<div class="min-h-[72px] rounded-lg bg-transparent"></div>`;
  }
  const p = n => String(n).padStart(2, "0");
  const t = today();
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${year}-${p(month + 1)}-${p(day)}`;
    const list = byDate[ds] || [];
    const isToday = ds === t;
    const border = isToday ? "border-lavender-500 ring-1 ring-lavender-300" : "border-cream-200";
    const bg = list.length ? "bg-sage-50/60" : "bg-white";
    const items = list.slice(0, 4).map(o =>
      `<div class="truncate text-[10px] leading-tight">${o.priority ? "★ " : ""}${o.qty || ""} ${o.partNo || ""}</div>`
    ).join("") + (list.length > 4 ? `<div class="text-[10px] text-slate-400">+${list.length - 4} more</div>` : "");
    html += `<button type="button" class="min-h-[72px] text-left p-1.5 rounded-lg border ${border} ${bg} hover:bg-cream-50" onclick="showCalDay('${ds}')">
      <div class="text-[11px] font-bold text-slate-700 mb-0.5">${day}${list.length ? ` · ${list.length}` : ""}</div>
      ${items}
    </button>`;
  }
  html += `</div>
  <div id="calDayDetail" class="mt-4 text-sm text-slate-600 border-t border-cream-200 pt-3"></div>`;
  body.innerHTML = html;
}
function showCalDay(ds) {
  const el = document.getElementById("calDayDetail");
  if (!el) return;
  const list = orders.filter(o => normDate(o.dueDate || "") === ds);
  if (!list.length) {
    el.innerHTML = `<p class="text-slate-400">No orders due ${ds} · ${getDayOfWeek(ds)}</p>`;
    return;
  }
  el.innerHTML = `<div class="font-bold mb-2">${ds} · ${getDayOfWeek(ds)} · ${list.length} order(s)</div>` +
    list.map(o =>
      `<div class="py-1.5 border-b border-cream-100 flex flex-wrap gap-x-3 gap-y-0.5">
        <span>${o.priority ? "★ " : ""}${o.qty || ""} × <strong>${o.partNo || ""}</strong></span>
        <span class="text-slate-500">${o.designation || ""}</span>
        <span class="font-semibold">${o.po || ""}</span>
      </div>`
    ).join("");
}

function dueSortKey(d) {
  const n = normDate(d || "");
  return n || "9999-99-99";
}
function sortOrdersByDue() {
  try {
    saveState();
    // Normalize dates so mixed MM/DD/YYYY and YYYY-MM-DD sort correctly
    orders.forEach(o => {
      if (o.dueDate) o.dueDate = normDate(o.dueDate) || o.dueDate;
      if (o.orderDate) o.orderDate = normDate(o.orderDate) || o.orderDate;
    });
    orders.sort((a, b) => {
      // Priority on top, then due date ascending
      if (!!a.priority !== !!b.priority) return a.priority ? -1 : 1;
      const c = dueSortKey(a.dueDate).localeCompare(dueSortKey(b.dueDate));
      if (c !== 0) return c;
      return String(a.po || "").localeCompare(String(b.po || ""));
    });
    persist();
    render(true); // skip re-sort inside render — already sorted
    toast("Sorted: priority on top, then due date");
  } catch (e) {
    console.error(e);
    alert("Sort failed: " + (e.message || e));
  }
}

function renderShipByStrip() {
  const strip = document.getElementById("shipByStrip");
  if (!strip) return;
  const t = today();
  const counts = {};
  orders.forEach(o => {
    if (!o.dueDate) return;
    const sb = getPreviousBusinessDay(o.dueDate);
    counts[sb] = (counts[sb] || 0) + 1;
  });
  const dates = Object.keys(counts).sort();
  if (!dates.length) {
    strip.textContent = "Ship-by week · no due dates on list";
    return;
  }
  strip.innerHTML = dates.map(d => {
    let cls = "inline-block mr-2 mb-1 px-2 py-1 rounded-lg bg-cream-100 text-slate-700 text-xs font-semibold";
    if (d < t) cls += " text-rose-700 bg-rose-50";
    else if (d === t) cls += " text-amber-800 bg-amber-50";
    return `<span class="${cls}">${getDayOfWeek(d)} ${d.slice(5)} · ${counts[d]} order${counts[d] === 1 ? "" : "s"}</span>`;
  }).join("");
}

function deleteOrder(i) {
  saveState();
  orders.splice(i, 1);
  persist();
  render();
}
function clearList() {
  if (!confirm("Clear working list?")) return;
  saveState();
  orders = [];
  persist();
  render();
}

function updateOrder(i, field, value) {
  if (!orders[i]) return;
  saveState();
  if (field === "priority") {
    orders[i].priority = !!value;
  } else if (field === "qty") {
    orders[i].qty = parseInt(value, 10) || 1;
  } else if (field === "po" || field === "partNo") {
    const next = { ...orders[i], [field]: String(value || "").trim() };
    const key = lineKey(next.po, next.partNo);
    if (next.po && next.partNo && orders.some((o, j) => j !== i && lineKey(o.po, o.partNo) === key)) {
      alert(`Duplicate line: PO ${next.po} + Part ${next.partNo}`);
      render();
      return;
    }
    orders[i][field] = String(value || "").trim();
  } else if (field === "designation") {
    orders[i].designation = String(value || "").trim() || "Wolfsteel";
  } else {
    orders[i][field] = value;
  }
  persist();
  if (field === "priority") {
    render();
    return;
  }
  if (field === "dueDate") {
    orders[i].dueDate = normDate(value) || value;
    persist();
    render();
    return;
  }
  renderShipByStrip();
}

function render(skipSort) {
  document.getElementById("count").textContent = `(${orders.length})`;
  if (!skipSort) {
    orders.forEach(o => {
      if (o.dueDate) o.dueDate = normDate(o.dueDate) || o.dueDate;
    });
    orders.sort((a, b) => {
      if (!!a.priority !== !!b.priority) return a.priority ? -1 : 1;
      const c = dueSortKey(a.dueDate).localeCompare(dueSortKey(b.dueDate));
      if (c !== 0) return c;
      return String(a.po || "").localeCompare(String(b.po || ""));
    });
  }
  renderShipByStrip();
  const tb = document.getElementById("table");
  if (!orders.length) {
    tb.innerHTML = `<tr><td colspan="8" class="text-center text-slate-400 py-8">Add orders, then Deploy — or Load list via file picker</td></tr>`;
  } else {
    tb.innerHTML = orders.map((o, i) => {
      const des = /nac/i.test(o.designation || "") ? "NAC" : "Wolfsteel";
      const dueLabel = o.dueDate ? `<span class="text-[10px] text-slate-400 ml-1">${getDayOfWeek(o.dueDate)}</span>` : "";
      return `<tr class="${o.priority ? 'bg-amber-50/60' : ''}">
      <td class="text-center">
        <input type="checkbox" class="w-4 h-4 accent-amber-500 cursor-pointer" ${o.priority ? "checked" : ""} onchange="updateOrder(${i},'priority',this.checked)" title="Priority" />
      </td>
      <td><input type="date" class="px-2 py-1 rounded-lg border text-sm w-36" value="${o.orderDate || ""}" onchange="updateOrder(${i},'orderDate',this.value)" /></td>
      <td><div class="flex items-center gap-1"><input type="date" class="px-2 py-1 rounded-lg border text-sm w-36" value="${o.dueDate || ""}" onchange="updateOrder(${i},'dueDate',this.value)" />${dueLabel}</div></td>
      <td><input type="text" list="desigList" class="px-2 py-1 rounded-lg border text-sm w-28" value="${String(o.designation || "").replace(/"/g, "&quot;")}" onchange="updateOrder(${i},'designation',this.value)" /></td>
      <td><input type="text" list="pdfList" class="px-2 py-1 rounded-lg border text-sm w-36" value="${String(o.partNo || "").replace(/"/g, "&quot;")}" onchange="updateOrder(${i},'partNo',this.value)" /></td>
      <td><input type="number" min="1" class="px-2 py-1 rounded-lg border text-sm w-20" value="${o.qty || 1}" onchange="updateOrder(${i},'qty',this.value)" /></td>
      <td><input type="text" class="px-2 py-1 rounded-lg border text-sm w-32 font-semibold" value="${String(o.po || "").replace(/"/g, "&quot;")}" onchange="updateOrder(${i},'po',this.value)" /></td>
      <td><button class="btn-action btn-delete btn-trendy" onclick="deleteOrder(${i})">Del</button></td>
    </tr>`;
    }).join("");
  }
  if (window.lucide) lucide.createIcons();
}

async function restore() {
  try {
    const od = await idbGet("ordersDir");
    if (od) {
      let p = await od.queryPermission({ mode: "readwrite" });
      if (p !== "granted") p = await od.requestPermission({ mode: "readwrite" });
      if (p === "granted") ordersDir = od;
    }
    const pd = await idbGet("pdfDir");
    if (pd) {
      let p = await pd.queryPermission({ mode: "read" });
      if (p !== "granted") p = await pd.requestPermission({ mode: "read" });
      if (p === "granted") { pdfDir = pd; await scanPdfs(); }
    }
  } catch (e) { console.warn(e); }
  status();
}
document.addEventListener("DOMContentLoaded", async () => {
  await restore();
  render();
  if (window.lucide) lucide.createIcons();
});
