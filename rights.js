function createMySqlUser(pool, username, password, host = "localhost") {
  const userIdent = `${pool.escape(username)}@${pool.escape(host)}`;
  const passSql = pool.escape(password);
  const createSql = `CREATE USER ${userIdent} IDENTIFIED BY ${passSql}`;
  const grantSql = `GRANT ALL PRIVILEGES ON *.* TO ${userIdent} WITH GRANT OPTION`;
  return pool.query(createSql).then(() => pool.query(grantSql));
}

function dropMySqlUser(pool, username, host = "localhost") {
  const userIdent = `${pool.escape(username)}@${pool.escape(host)}`;
  const sql = `DROP USER ${userIdent}`;
  return pool.query(sql);
}

module.exports = { createMySqlUser, dropMySqlUser };
