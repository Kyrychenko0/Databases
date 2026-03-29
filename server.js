const express = require("express");
const mysql = require("mysql2/promise");

const app = express();
const port = 3000;

const db = {
  host: "localhost",
  user: "root",
  password: "1234",
  database: "lab_1"
};

const tables = ["dov_firm_v", "dov_t_tov", "pre_tov", "real_tov"];

app.use(express.json());
app.use(express.static(__dirname));

const pool = mysql.createPool(db);

// SELECT: всі таблиці
app.get("/getData", async (req, res) => {
  try {
    const data = {};
    for (const t of tables) {
      const [rows] = await pool.query(`SELECT * FROM ${t}`);
      data[t] = rows;
    }
    res.json(data);
  } catch {
    res.status(500).json({ error: "Помилка SELECT" });
  }
});

// SCHEMA: колонки + PK
app.get("/getSchema", async (req, res) => {
  try {
    const schema = {};
    for (const t of tables) {
      const [cols] = await pool.query(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
        [db.database, t]
      );
      const [pk] = await pool.query(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY' LIMIT 1",
        [db.database, t]
      );
      schema[t] = {
        columns: cols.map(c => c.COLUMN_NAME),
        primaryKey: pk[0] ? pk[0].COLUMN_NAME : ""
      };
    }
    res.json(schema);
  } catch {
    res.status(500).json({ error: "Помилка SCHEMA" });
  }
});

// INSERT
app.post("/insert", async (req, res) => {
  try {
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

// UPDATE
app.post("/update", async (req, res) => {
  try {
    const { table, pkName, pkValue, values } = req.body;
    if (!table || !pkName || pkValue === undefined) {
      return res.status(400).json({ error: "Некоректні дані" });
    }

    const keys = Object.keys(values || {});
    if (keys.length === 0) {
      return res.status(400).json({ error: "Немає полів для оновлення" });
    }

    const setSql = keys.map(k => `${k} = ?`).join(",");
    const params = keys.map(k => values[k]);
    params.push(pkValue);

    const sql = `UPDATE ${table} SET ${setSql} WHERE ${pkName} = ?`;
    const [result] = await pool.query(sql, params);

    if (result.affectedRows === 0) {
      const [check] = await pool.query(
        `SELECT 1 FROM ${table} WHERE ${pkName} = ? LIMIT 1`,
        [pkValue]
      );
      if (check.length === 0) {
        return res.status(404).json({ error: "PK не знайдено" });
      }
    }

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Помилка UPDATE" });
  }
});

app.listen(port, () => {
  console.log(`Server: http://127.0.0.1:${port}`);
});
