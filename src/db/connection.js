import mysql from "mysql2/promise";

let pool = null;

function getConnectionConfig() {
  const host = process.env.MYSQL_HOST || "localhost";
  const port = parseInt(process.env.MYSQL_PORT || "3306", 10);
  const user = process.env.MYSQL_USER || "root";
  const password = process.env.MYSQL_PASSWORD || "";
  const database = process.env.MYSQL_DATABASE;

  if (!database) {
    throw new Error(
      "MYSQL_DATABASE environment variable is required. " +
        "Set it in your MCP client config or .env file."
    );
  }

  return {
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
  };
}

export function getPool() {
  if (!pool) {
    pool = mysql.createPool(getConnectionConfig());
  }
  return pool;
}

export async function testConnection() {
  const conn = await getPool().getConnection();
  try {
    await conn.ping();
    return true;
  } finally {
    conn.release();
  }
}

export async function executeQuery(sql, params = []) {
  const [rows, fields] = await getPool().execute(sql, params);
  return { rows, fields };
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
