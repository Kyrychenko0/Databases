const express = require("express");
const mysql = require("mysql2/promise");
const crypto = require("crypto");
const { createMySqlUser, dropMySqlUser } = require("./rights");

const app = express();
const port = 3000;

const db = {
  host: "localhost",
  user: "root",
  password: "1234",
  database: "lab_1"
};

const tables = ["dov_firm_v", "dov_t_tov", "pre_tov", "real_tov"];
const pool = mysql.createPool(db);

app.use(express.json());
app.use(express.static(__dirname));

// ---------- auth helpers ----------
async function checkUser(username, password) {
  if (!username || !password) return null;
  const [rows] = await pool.query(
    "SELECT password_hash, salt FROM users WHERE username = ? LIMIT 1",
    [username]
  );
  if (rows.length === 0) return null;

  const salt = rows[0].salt;
  const hash = crypto.createHash("sha256").update(salt + password).digest("hex");
  if (hash !== rows[0].password_hash) return null;

  return { ok: true };
}

function getAuth(req) {
  return {
    username: req.headers["x-user"],
    password: req.headers["x-pass"]
  };
}

// ---------- register ----------
app.post("/register", async (req, res) => {
  try {
    const { email, username, password } = req.body;
    if (!email || !username || !password) return res.status(400).json({ error: "Дані порожні" });
    if (email.length > 100) return res.status(400).json({ error: "Email занадто довгий" });
    if (!/^[^\s@]+@(gmail\.com|knu\.ua)$/i.test(email)) {
      return res.status(400).json({ error: "Email має бути @gmail.com або @knu.ua" });
    }
    if (username.length < 3 || username.length > 30) {
      return res.status(400).json({ error: "Логін 3-30 символів" });
    }
    if (!/^[A-Za-z0-9._-]+$/.test(username)) {
      return res.status(400).json({ error: "Логін: лише латиниця, цифри, . _ - без пробілів" });
    }

    const [exist] = await pool.query(
      "SELECT 1 FROM users WHERE username = ? OR email = ?",
      [username, email]
    );
    if (exist.length > 0) return res.status(409).json({ error: "Користувач вже існує" });

    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.createHash("sha256").update(salt + password).digest("hex");

    try {
      await createMySqlUser(pool, username, password, "localhost");
    } catch (e) {
      const msg = e && e.code === "ER_CANNOT_USER" ? "Немає прав для створення MySQL користувача" : "Не вдалося створити MySQL користувача";
      return res.status(500).json({ error: msg });
    }

    try {
      await pool.query(
        "INSERT INTO users (email, username, password_hash, salt) VALUES (?, ?, ?, ?)",
        [email, username, hash, salt]
      );
    } catch {
      try { await dropMySqlUser(pool, username, "localhost"); } catch {}
      return res.status(500).json({ error: "Помилка реєстрації" });
    }

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Помилка реєстрації" });
  }
});

// ---------- login ----------
app.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "Дані порожні" });

    const [rows] = await pool.query(
      "SELECT password_hash, salt FROM users WHERE username = ? LIMIT 1",
      [username]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Користувача не знайдено" });

    const salt = rows[0].salt;
    const hash = crypto.createHash("sha256").update(salt + password).digest("hex");
    if (hash !== rows[0].password_hash) return res.status(401).json({ error: "Неправильний пароль" });

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Помилка входу" });
  }
});

// ---------- helpers ----------
async function getTableColumns(table) {
  const [cols] = await pool.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
    [db.database, table]
  );
  return cols.map(c => c.COLUMN_NAME);
}

async function getColumnsInfo(table) {
  const [cols] = await pool.query(
    "SELECT COLUMN_NAME, EXTRA FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
    [db.database, table]
  );
  return cols.map(c => ({ name: c.COLUMN_NAME, extra: c.EXTRA || "" }));
}

async function getPrimaryKey(table) {
  const [pk] = await pool.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY' LIMIT 1",
    [db.database, table]
  );
  return pk[0] ? pk[0].COLUMN_NAME : "";
}

function validateTable(table) {
  return tables.includes(table);
}

function buildSearchWhere(columns, q) {
  if (!q) return { sql: "", params: [] };
  const like = `%${q.toLowerCase()}%`;
  const parts = columns.map(c => `LOWER(CAST(\`${c}\` AS CHAR)) LIKE ?`);
  return { sql: `WHERE ${parts.join(" OR ")}`, params: columns.map(() => like) };
}

// ---------- SELECT: всі таблиці / пошук ----------
app.get("/getData", async (req, res) => {
  try {
    const auth = getAuth(req);
    const user = await checkUser(auth.username, auth.password);
    if (!user) return res.status(401).json({ error: "Немає доступу" });

    const q = (req.query.q || "").toString().trim();
    const table = (req.query.table || "").toString().trim();

    const data = {};
    const targetTables = table ? [table] : tables;
    for (const t of targetTables) {
      if (!validateTable(t)) return res.status(400).json({ error: "Невідома таблиця" });

      if (q) {
        const cols = await getTableColumns(t);
        const where = buildSearchWhere(cols, q);
        const [rows] = await pool.query(`SELECT * FROM \`${t}\` ${where.sql}`, where.params);
        data[t] = rows;
      } else {
        const [rows] = await pool.query(`SELECT * FROM \`${t}\``);
        data[t] = rows;
      }
    }
    res.json(data);
  } catch {
    res.status(500).json({ error: "Помилка SELECT" });
  }
});

// ---------- SCHEMA: колонки + PK ----------
app.get("/getSchema", async (req, res) => {
  try {
    const auth = getAuth(req);
    const user = await checkUser(auth.username, auth.password);
    if (!user) return res.status(401).json({ error: "Немає доступу" });

    const schema = {};
    for (const t of tables) {
      const colsInfo = await getColumnsInfo(t);
      const cols = colsInfo.map(c => c.name);
      const pk = await getPrimaryKey(t);
      const pkInfo = colsInfo.find(c => c.name === pk);
      const pkAutoIncrement = pkInfo ? pkInfo.extra.toLowerCase().includes("auto_increment") : false;
      schema[t] = { columns: cols, primaryKey: pk, pkAutoIncrement: pkAutoIncrement };
    }
    res.json(schema);
  } catch {
    res.status(500).json({ error: "Помилка SCHEMA" });
  }
});

// ---------- INSERT ----------
app.post("/insert", async (req, res) => {
  try {
    const auth = getAuth(req);
    const user = await checkUser(auth.username, auth.password);
    if (!user) return res.status(401).json({ error: "Немає доступу" });
    const { table, pkName, pkValue, values } = req.body;
    if (!table || !pkName || pkValue === undefined) {
      return res.status(400).json({ error: "Некоректні дані" });
    }

    const [exist] = await pool.query(
      `SELECT 1 FROM ${table} WHERE ${pkName} = ? LIMIT 1`,
      [pkValue]
    );
    if (exist.length > 0) {
      return res.status(409).json({ error: "PK вже існує" });
    }

    const cols = [pkName];
    const params = [pkValue];
    for (const key in values) {
      cols.push(key);
      params.push(values[key]);
    }

    const marks = cols.map(() => "?").join(",");
    const sql = `INSERT INTO ${table} (${cols.join(",")}) VALUES (${marks})`;
    await pool.query(sql, params);

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Помилка INSERT" });
  }
});

// ---------- UPDATE ----------
app.post("/update", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const auth = getAuth(req);
    const user = await checkUser(auth.username, auth.password);
    if (!user) return res.status(401).json({ error: "Немає доступу" });
    const { table, pkName, pkValue, values, pkNew } = req.body;
    if (!table || !pkName || pkValue === undefined) {
      return res.status(400).json({ error: "Некоректні дані" });
    }
    if (!validateTable(table)) {
      return res.status(400).json({ error: "Невідома таблиця" });
    }

    const actualPk = await getPrimaryKey(table);
    if (!actualPk || actualPk !== pkName) {
      return res.status(400).json({ error: "PK не співпадає зі схемою" });
    }

    const cols = await getTableColumns(table);
    const safeValues = {};
    Object.keys(values || {}).forEach(k => {
      if (k !== pkName && cols.includes(k)) safeValues[k] = values[k];
    });

    const hasPkChange = pkNew !== undefined && pkNew !== null && pkNew !== "" && pkNew !== pkValue;
    if (Object.keys(safeValues).length === 0 && !hasPkChange) {
      return res.status(400).json({ error: "Немає полів для оновлення" });
    }

    await conn.beginTransaction();

    const [exists] = await conn.query(
      `SELECT 1 FROM \`${table}\` WHERE \`${pkName}\` = ? LIMIT 1`,
      [pkValue]
    );
    if (exists.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: "PK не знайдено" });
    }

    if (hasPkChange) {
      const [dup] = await conn.query(
        `SELECT 1 FROM \`${table}\` WHERE \`${pkName}\` = ? LIMIT 1`,
        [pkNew]
      );
      if (dup.length > 0) {
        await conn.rollback();
        return res.status(409).json({ error: "Новий PK вже існує" });
      }
    }

    const keys = Object.keys(safeValues);
    const setParts = keys.map(k => `\`${k}\` = ?`);
    const params = keys.map(k => safeValues[k]);
    if (hasPkChange) {
      setParts.push(`\`${pkName}\` = ?`);
      params.push(pkNew);
    }
    params.push(pkValue);

    const sql = `UPDATE \`${table}\` SET ${setParts.join(",")} WHERE \`${pkName}\` = ?`;
    await conn.query(sql, params);

    if (hasPkChange) {
      const [refs] = await conn.query(
        "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME = ? AND REFERENCED_COLUMN_NAME = ?",
        [db.database, table, pkName]
      );
      for (const r of refs) {
        await conn.query(
          `UPDATE \`${r.TABLE_NAME}\` SET \`${r.COLUMN_NAME}\` = ? WHERE \`${r.COLUMN_NAME}\` = ?`,
          [pkNew, pkValue]
        );
      }
    }

    await conn.commit();
    res.json({ success: true });
  } catch {
    try { await conn.rollback(); } catch {}
    res.status(500).json({ error: "Помилка UPDATE" });
  } finally {
    conn.release();
  }
});

app.listen(port, () => {
  console.log(`Server: http://127.0.0.1:${port}`);
});
