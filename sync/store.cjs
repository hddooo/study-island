'use strict';
const { Pool } = require('pg');

function database(connectionString, ca) {
  const url = new URL(connectionString);
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.password ||
      url.search || url.hash || !/^si_sync_service(?:\.[a-z0-9]+)?$/.test(url.username) ||
      !/^(?:[a-z0-9-]+\.pooler\.supabase\.com|db\.[a-z0-9]+\.supabase\.co)$/.test(url.hostname) ||
      !['', '5432', '6543'].includes(url.port)) throw Error('Restricted Supabase connection required');
  // Reject URL parameters that could override TLS settings, including sslmode.
  const pool = new Pool({ connectionString, max: 3, idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 7000, ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) } });
  pool.on('error', () => console.error('Database connection closed'));
  return pool;
}

const {invoke}=require('./db-operations.mjs');
const exchange=(pool,owner,request)=>invoke(pool,'sync',{owner,request});
module.exports={database,exchange};
