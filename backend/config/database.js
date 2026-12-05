const mysql = require('mysql2/promise');
require('dotenv').config();

let pool = null;

async function initDB() {
  try {
    const useSSL = String(process.env.DB_SSL || '').toLowerCase() === 'true';

    pool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'campuscare_db',
      ssl: useSSL ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
      waitForConnections: true,
      connectionLimit: 10
    });

    await pool.query('SELECT 1');
    await pool.query(`
      ALTER TABLE users
      MODIFY COLUMN role ENUM('student', 'faculty', 'maintenance', 'admin') NOT NULL DEFAULT 'student'
    `);
    await pool.query(`
      UPDATE users
      SET role = CASE
        WHEN UPPER(TRIM(institutional_id)) LIKE 'FAC-%' THEN 'faculty'
        WHEN UPPER(TRIM(institutional_id)) LIKE 'ADM-%' THEN 'admin'
        WHEN UPPER(TRIM(institutional_id)) LIKE 'MNT-%' THEN 'maintenance'
        ELSE 'student'
      END
      WHERE role IS NULL OR TRIM(role) = '' OR LOWER(TRIM(role)) NOT IN ('student', 'faculty', 'maintenance', 'admin')
    `);

    console.log('[Database] Successfully connected to MySQL database.');
  } catch (err) {
    console.error('[Database Error] Failed to connect to MySQL database:', err.message);
    process.exit(1);
  }
}

module.exports = {
  initDB,
  getPool: () => pool
};
