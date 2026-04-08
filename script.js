// Дуже простий JS для select/insert/update + авторизація

const tableSelect = document.getElementById("tableSelect");
const actionSelect = document.getElementById("actionSelect");
const runBtn = document.getElementById("runBtn");
const searchInput = document.getElementById("searchInput");
const statusEl = document.getElementById("status");
const tablesEl = document.getElementById("tables");
const allTablesEl = document.getElementById("allTables");
const infoTitle = document.getElementById("infoTitle");
const infoBody = document.getElementById("infoBody");

const isQueryPage = tableSelect && actionSelect && runBtn && tablesEl;
const isAllPage = allTablesEl;

let data = {};
let schema = {};
let keepStatus = false;

function setStatus(text) {
  if (statusEl) {
    statusEl.textContent = text;
    statusEl.className = "status";
  }
}

function setInfo(action) {
  if (!infoTitle || !infoBody) return;
  if (action === "select") {
    infoTitle.textContent = "select";
    infoBody.innerHTML = "<p>Показує всі рядки вибраної таблиці. Пошук працює по всіх колонках.</p>";
  }
  if (action === "insert") {
    infoTitle.textContent = "insert";
    infoBody.innerHTML = "<p>PK + поля. Порожні ігноруються. PK вже є - помилка.</p>";
  }
  if (action === "update") {
    infoTitle.textContent = "update";
    infoBody.innerHTML = "<p>Оновлення в таблиці. Поля редагуються прямо у списку, кнопка «Зберегти» біля рядка. NULL = поле стає порожнім. PK можна змінити, якщо не автоінкремент.</p>";
  }
}

function getAuth() {
  const username = localStorage.getItem("user");
  const password = localStorage.getItem("pass");
  return { username, password };
}

function authHeaders() {
  const auth = getAuth();
  return {
    "x-user": auth.username || "",
    "x-pass": auth.password || ""
  };
}

function requireLogin() {
  const auth = getAuth();
  if (!auth.username || !auth.password) {
    window.location.href = "auth.html";
    return false;
  }
  return true;
}

function makeTable(name, rows) {
  const wrap = document.createElement("div");
  wrap.className = "table";

  const h = document.createElement("h2");
  h.textContent = name;
  wrap.appendChild(h);

  if (!rows || rows.length === 0) {
    const p = document.createElement("p");
    p.textContent = "Нічого не знайдено.";
    wrap.appendChild(p);
    return wrap;
  }

  const table = document.createElement("table");
  const head = document.createElement("tr");

  const info = schema[name];
  const cols = info && info.columns ? info.columns : Object.keys(rows[0]);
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

function makeEditableTable(name, rows) {
  const wrap = document.createElement("div");
  wrap.className = "table";

  const h = document.createElement("h2");
  h.textContent = name;
  wrap.appendChild(h);

  const info = schema[name];
  const cols = info && info.columns ? info.columns : [];
  const pk = info ? info.primaryKey : "";
  const pkAuto = info ? !!info.pkAutoIncrement : false;

  if (!rows || rows.length === 0) {
    const p = document.createElement("p");
    p.textContent = "Нічого не знайдено.";
    wrap.appendChild(p);
    return wrap;
  }

  const table = document.createElement("table");
  const head = document.createElement("tr");

  for (let i = 0; i < cols.length; i++) {
    const th = document.createElement("th");
    th.textContent = cols[i];
    head.appendChild(th);
  }

  const thAct = document.createElement("th");
  thAct.textContent = "Дії";
  head.appendChild(thAct);
  table.appendChild(head);

  function norm(v) {
    if (v === null || v === undefined) return "";
    return String(v);
  }

  for (let r = 0; r < rows.length; r++) {
    const tr = document.createElement("tr");
    const original = rows[r] || {};
    const inputs = {};

    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.value = norm(original[col]);
      input.dataset.col = col;
      if (col === pk && pkAuto) input.disabled = true;
      td.appendChild(input);
      tr.appendChild(td);
      inputs[col] = input;
    }

    const act = document.createElement("td");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "row-save";
    btn.textContent = "Зберегти";

    btn.addEventListener("click", function () {
      if (!pk) {
        setStatus("Немає PK для оновлення");
        statusEl.classList.add("error");
        return;
      }

      const pkOld = norm(original[pk]);
      const pkInput = inputs[pk];
      const pkNow = pkInput ? pkInput.value.toString().trim() : pkOld;

      if (pkNow === "") {
        setStatus("PK не може бути порожнім");
        statusEl.classList.add("error");
        return;
      }

      const values = {};
      for (let c = 0; c < cols.length; c++) {
        const col = cols[c];
        if (col === pk) continue;
        const raw = inputs[col].value.toString();
        const trimmed = raw.trim();
        const originalVal = norm(original[col]);
        if (trimmed === originalVal) continue;
        values[col] = trimmed.toUpperCase() === "NULL" ? null : trimmed;
      }

      const hasPkChange = pkNow !== pkOld;
      if (Object.keys(values).length === 0 && !hasPkChange) {
        setStatus("Немає змін для цього рядка");
        statusEl.classList.add("error");
        return;
      }

      fetch("/update", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          table: name,
          pkName: pk,
          pkValue: pkOld,
          pkNew: hasPkChange ? pkNow : undefined,
          values: values
        })
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res.error) {
            setStatus(res.error);
            statusEl.classList.add("error");
            return;
          }
          setStatus("Збережено");
          statusEl.classList.add("success");
          keepStatus = true;
          load();
        })
        .catch(function () {
          setStatus("Помилка запиту");
          statusEl.classList.add("error");
        });
    });

    act.appendChild(btn);
    tr.appendChild(act);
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

  if (action === "update") {
    const pkNewLabel = document.createElement("label");
    pkNewLabel.textContent = pk + " (новий PK)";
    const pkNewInput = document.createElement("input");
    pkNewInput.name = "pk_new";
    pkNewInput.placeholder = pk;
    if (info.pkAutoIncrement) pkNewInput.disabled = true;
    pkNewLabel.appendChild(pkNewInput);
    form.appendChild(pkNewLabel);
  }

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
    if (!pkValue) {
      setStatus("Вкажіть PK");
      statusEl.classList.add("error");
      return;
    }

    const pkNewValue = action === "update" ? (fd.get("pk_new") || "").toString().trim() : "";

    const values = {};
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i];
      if (col === pk) continue;
      const v = (fd.get(col) || "").toString().trim();
      if (!v) continue;
      values[col] = v.toUpperCase() === "NULL" ? null : v;
    }

    if (Object.keys(values).length === 0 && !pkNewValue) {
      setStatus("Заповніть хоча б одне поле");
      statusEl.classList.add("error");
      return;
    }

    const url = action === "insert" ? "/insert" : "/update";
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({
        table: tableName,
        pkName: pk,
        pkValue: pkValue,
        pkNew: pkNewValue || undefined,
        values: values
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res.error) {
          setStatus(res.error);
          statusEl.classList.add("error");
          return;
        }
        setStatus("Успішно");
        statusEl.classList.add("success");
        keepStatus = true;
        load();
      })
      .catch(function () {
        setStatus("Помилка запиту");
        statusEl.classList.add("error");
      });
  });

  tablesEl.innerHTML = "";
  tablesEl.appendChild(form);
}

function showQuery() {
  if (!isQueryPage) return;
  const table = tableSelect.value;
  const action = actionSelect.value;

  setInfo(action);

  if (searchInput) {
    searchInput.disabled = action === "insert";
    if (action === "insert") searchInput.value = "";
  }

  if (action === "select") {
    tablesEl.innerHTML = "";
    tablesEl.appendChild(makeTable(table, data[table] || []));
    setStatus("Показано дані");
  } else if (action === "update") {
    tablesEl.innerHTML = "";
    tablesEl.appendChild(makeEditableTable(table, data[table] || []));
    setStatus("Можна редагувати рядки");
  } else {
    makeForm(table, action);
    if (!keepStatus) {
      setStatus("Заповніть форму");
    } else {
      keepStatus = false;
    }
  }
}

function fetchTableData(table, q) {
  const params = new URLSearchParams();
  params.set("table", table);
  if (q) params.set("q", q);

  return fetch(`/getData?${params.toString()}`, { headers: authHeaders() })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      if (res.error) {
        setStatus(res.error);
        statusEl.classList.add("error");
        return;
      }
      data[table] = res[table] || [];
    });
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
  const headers = authHeaders();
  Promise.all([
    fetch("/getData", { headers }).then(function (r) { return r.json(); }),
    fetch("/getSchema", { headers }).then(function (r) { return r.json(); })
  ])
    .then(function (res) {
      if (res[0].error) {
        setStatus(res[0].error);
        statusEl.classList.add("error");
        return;
      }
      data = res[0] || {};
      schema = res[1] || {};
      fillTableSelect();
      showQuery();
      showAll();
    })
    .catch(function () {
      setStatus("Помилка завантаження");
      statusEl.classList.add("error");
    });
}

if (isQueryPage || isAllPage) {
  if (!requireLogin()) {
    // редіректимо якщо немає логіну
  } else {
    if (isQueryPage) {
      runBtn.addEventListener("click", function () {
        const action = actionSelect.value;
        if (action === "select" || action === "update") {
          const q = (searchInput && searchInput.value || "").toString().trim();
          fetchTableData(tableSelect.value, q).then(showQuery);
        } else {
          showQuery();
        }
      });
      actionSelect.addEventListener("change", showQuery);
    }
    load();
  }
}
