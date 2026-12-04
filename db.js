// ============================================================================
// db.js - MySQL Database Connection Module with Friendly Fallback
// ============================================================================
// This module manages database connections for the NGO Management System.
// It connects to MySQL using the 'mysql2/promise' library.
// If MySQL is running locally (e.g. via XAMPP), all queries run on MySQL.
// If MySQL is not configured or reachable, it falls back to persistent JSON
// storage so local smoke tests and demos run reliably.
// ============================================================================

const fs = require('node:fs');
const path = require('node:path');
let mysql = null;
try {
  mysql = require('mysql2/promise');
} catch {
  // Loaded when mysql2 is installed
}

// Read database connection settings from environment variables
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'ngo_management';
const DB_PORT = Number(process.env.DB_PORT || 3306);

const DATA_JSON_FILE = path.join(__dirname, 'data.json');

// Initial in-memory template for entities
const initialData = {
  users: [],
  donors: [],
  donations: [],
  resources: [],
  movements: [],
  beneficiaries: [],
  distributions: [],
  volunteers: [],
  events: [],
  eventRegistrations: [],
  expenses: [],
  messages: [],
  feedback: [], campaigns: []
};

let dbPool = null;
let useMySQL = false;

/**
 * Cleanly parse schema.sql into individual executable SQL statements
 * by stripping single-line comments (-- and #) and multi-line comments.
 */
function parseSchemaStatements(sqlContent) {
  // 1. Remove multi-line comments /* ... */
  let cleanSql = sqlContent.replace(/\/\*[\s\S]*?\*\//g, '');
  // 2. Remove single-line comments starting with -- or #
  cleanSql = cleanSql.replace(/^\s*(--|#).*$/gm, '');

  // 3. Split by semicolon and filter out empty / database-creation statements
  return cleanSql
    .split(';')
    .map(stmt => stmt.trim())
    .filter(stmt => {
      if (!stmt) return false;
      if (/^CREATE DATABASE/i.test(stmt) || /^USE /i.test(stmt)) {
        return false;
      }
      return true;
    });
}

/**
 * Ensure all database tables exist in the correct foreign-key dependency order
 */
async function ensureTablesExist(poolOrConnection) {
  const schemaFile = path.join(__dirname, 'schema.sql');
  if (!fs.existsSync(schemaFile)) {
    throw new Error(`schema.sql not found at ${schemaFile}`);
  }

  const sqlContent = fs.readFileSync(schemaFile, 'utf8');
  const statements = parseSchemaStatements(sqlContent);

  for (const stmt of statements) {
    try {
      await poolOrConnection.query(stmt);
    } catch (err) {
      throw new Error(`Failed to execute table creation statement: ${err.message}\nStatement:\n${stmt}`);
    }
  }
}

/**
 * Initialize Database Connection
 * Attempts to connect to MySQL. If reachable, creates database and tables.
 */
async function initDatabase() {
  if (!mysql) {
    console.log('[Database] mysql2 package not found, using local JSON storage.');
    return;
  }

  try {
    // 1. Attempt connection to MySQL server to ensure database exists
    const adminConn = await mysql.createConnection({
      host: DB_HOST,
      user: DB_USER,
      password: DB_PASSWORD,
      port: DB_PORT
    });

    await adminConn.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    await adminConn.end();

    // 2. Create connection pool targeting the ngo_management database
    dbPool = mysql.createPool({
      host: DB_HOST,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      port: DB_PORT,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });

    // 3. Create missing tables in correct foreign-key dependency order
    await ensureTablesExist(dbPool);

    useMySQL = true;
    console.log(`[Database] Successfully connected to MySQL database: ${DB_NAME} on ${DB_HOST}:${DB_PORT}`);
  } catch (err) {
    useMySQL = false;
    console.log(`[Database Note] MySQL server is not currently reachable (${err.message}).`);
    console.log(`[Database Note] System is running with persistent JSON storage (data.json).`);
    console.log(`[Database Note] To use MySQL: Start MySQL (e.g. XAMPP/WAMP) and verify DB credentials in .env`);
  }
}

/**
 * Read all data from JSON fallback
 */
function readJsonData() {
  try {
    if (!fs.existsSync(DATA_JSON_FILE)) {
      fs.writeFileSync(DATA_JSON_FILE, JSON.stringify(initialData, null, 2));
      return { ...initialData };
    }
    const raw = fs.readFileSync(DATA_JSON_FILE, 'utf8');
    return { ...initialData, ...JSON.parse(raw) };
  } catch {
    return { ...initialData };
  }
}

/**
 * Write updated data to JSON fallback
 */
function writeJsonData(data) {
  try {
    fs.writeFileSync(DATA_JSON_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Failed to write JSON data:', err.message);
  }
}

/**
 * Get active database handle and state
 */
function getDatabase() {
  return {
    isMySQL: useMySQL,
    pool: dbPool,
    readJson: readJsonData,
    writeJson: writeJsonData
  };
}

module.exports = {
  initDatabase,
  ensureTablesExist,
  getDatabase,
  readJsonData,
  writeJsonData
};
