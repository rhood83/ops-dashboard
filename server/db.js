require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:               process.env.DB_HOST     || 'localhost',
  port:               process.env.DB_PORT     || 3306,
  database:           process.env.DB_NAME,
  user:               process.env.DB_USER,
  password:           process.env.DB_PASS,
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
  timezone:           '+00:00',
});

// Test connection on startup
pool.getConnection()
  .then(conn => {
    console.log(`[db] Connected to MariaDB — ${process.env.DB_NAME}@${process.env.DB_HOST}`);
    conn.release();
  })
  .catch(err => {
    console.error('[db] Connection failed:', err.message);
    console.error('     Check your .env DB_HOST / DB_USER / DB_PASS / DB_NAME');
  });

module.exports = pool;
