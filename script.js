// Дуже простий JS для select/insert/update

const tableSelect = document.getElementById("tableSelect");
const actionSelect = document.getElementById("actionSelect");
const runBtn = document.getElementById("runBtn");
const statusEl = document.getElementById("status");
const tablesEl = document.getElementById("tables");
const allTablesEl = document.getElementById("allTables");
const infoTitle = document.getElementById("infoTitle");
const infoBody = document.getElementById("infoBody");

const isQueryPage = tableSelect && actionSelect && runBtn && tablesEl;
const isAllPage = allTablesEl;

let data = {};
let schema = {};

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function setInfo(action) {
  if (!infoTitle || !infoBody) return;
  if (action === "select") {
    infoTitle.textContent = "select";
    infoBody.innerHTML = "<p>Показує всі рядки вибраної таблиці.</p>";
  }
  if (action === "insert") {
    infoTitle.textContent = "insert";
    infoBody.innerHTML = "<p>PK + поля. Порожні ігноруються. PK вже є - помилка.</p>";
  }
  if (action === "update") {
    infoTitle.textContent = "update";
    infoBody.innerHTML = "<p>Оновлення по PK. Порожнє поле - без змін. NULL - поле стає порожнім.</p>";
  }
}

function makeTable(name, rows) {
  const wrap = document.createElement("div");
  wrap.className = "table";

  const h = document.createElement("h2");
  h.textContent = name;
  wrap.appendChild(h);

  if (!rows || rows.length === 0) {
    const p = document.createElement("p");
    p.textContent = "Таблиця порожня.";
    wrap.appendChild(p);
    return wrap;
  }

  const table = document.createElement("table");
  const head = document.createElement("tr");

  const cols = Object.keys(rows[0]);
  for (let i = 0; i < cols.length; i++) {
    const th = document.createElement("th");
    th.textContent = cols[i];
    head.appendChild(th);
  }
  table.appendChild(head);

  for (let r = 0; r < rows.length; r++) {
    const tr = document.createElement("tr");
    const vals = Object.values(rows[r]);
    for (let c = 0; c < vals.length; c++) {
      const td = document.createElement("td");
      td.textContent = vals[c];
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }

  wrap.appendChild(table);
  return wrap;
}

function makeForm(tableName, action) {
  const info = schema[tableName];
  if (!info) {
    tablesEl.innerHTML = "<p>Немає даних для форми.</p>";
    return;
  }

  const pk = info.primaryKey;
  const cols = info.columns || [];
  if (!pk || cols.length === 0) {
    tablesEl.innerHTML = "<p>Немає даних для форми.</p>";
    return;
  }

  const form = document.createElement("form");
  form.className = "panel";

  const pkLabel = document.createElement("label");
  pkLabel.textContent = pk + " (PK)";
  const pkInput = document.createElement("input");
  pkInput.name = "pk";
  pkInput.placeholder = pk;
  pkLabel.appendChild(pkInput);
  form.appendChild(pkLabel);

  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    if (col === pk) continue;

    const label = document.createElement("label");
    label.textContent = col;

    const input = document.createElement("input");
    input.name = col;
    input.placeholder = col;

    label.appendChild(input);
    form.appendChild(label);
  }

  const btn = document.createElement("button");
  btn.type = "submit";
  btn.textContent = action === "insert" ? "Додати" : "Оновити";
  form.appendChild(btn);

  form.addEventListener("submit", function (e) {
    e.preventDefault();

    const fd = new FormData(form);
    const pkValue = (fd.get("pk") || "").toString().trim();
    if (!pkValue) return setStatus("Вкажіть PK");

    const values = {};
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i];
      if (col === pk) continue;
      const v = (fd.get(col) || "").toString().trim();
      if (!v) continue;
      values[col] = v.toUpperCase() === "NULL" ? null : v;
    }

    if (Object.keys(values).length === 0) return setStatus("Заповніть хоча б одне поле");

    const url = action === "insert" ? "/insert" : "/update";
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ table: tableName, pkName: pk, pkValue: pkValue, values: values })
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res.error) return setStatus(res.error);
        setStatus("Готово");
        load();
      })
      .catch(function () { setStatus("Помилка запиту"); });
  });

  tablesEl.innerHTML = "";
  tablesEl.appendChild(form);
}

function showQuery() {
  if (!isQueryPage) return;
  const table = tableSelect.value;
  const action = actionSelect.value;

  setInfo(action);

  if (action === "select") {
    tablesEl.innerHTML = "";
    tablesEl.appendChild(makeTable(table, data[table] || []));
    setStatus("Показано дані");
  } else {
    makeForm(table, action);
    setStatus("Заповніть форму");
  }
}

function showAll() {
  if (!isAllPage) return;
  allTablesEl.innerHTML = "";
  const names = Object.keys(data);
  for (let i = 0; i < names.length; i++) {
    const t = names[i];
    allTablesEl.appendChild(makeTable(t, data[t] || []));
  }
}

function fillTableSelect() {
  if (!isQueryPage) return;
  tableSelect.innerHTML = "";
  const names = Object.keys(data);
  for (let i = 0; i < names.length; i++) {
    const opt = document.createElement("option");
    opt.textContent = names[i];
    opt.value = names[i];
    tableSelect.appendChild(opt);
  }
}

function load() {
  Promise.all([
    fetch("/getData").then(function (r) { return r.json(); }),
    fetch("/getSchema").then(function (r) { return r.json(); })
  ])
    .then(function (res) {
      data = res[0] || {};
      schema = res[1] || {};
      fillTableSelect();
      showQuery();
      showAll();
    })
    .catch(function () { setStatus("Помилка завантаження"); });
}

if (isQueryPage) {
  runBtn.addEventListener("click", showQuery);
  actionSelect.addEventListener("change", showQuery);
}

load();
