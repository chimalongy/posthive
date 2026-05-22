const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

// 1. Read .env file to get DATABASE_URL
const envPath = path.join(__dirname, '..', '.env');
if (!fs.existsSync(envPath)) {
  console.error('.env file not found at:', envPath);
  process.exit(1);
}

const envContent = fs.readFileSync(envPath, 'utf8');
const dbUrlLine = envContent.split('\n').find(line => line.trim().startsWith('DATABASE_URL='));

if (!dbUrlLine) {
  console.error('DATABASE_URL not found in .env file');
  process.exit(1);
}

const databaseUrl = dbUrlLine.split('DATABASE_URL=')[1].trim();
console.log('Connecting to database...');

// 2. Initialize pg client and run queries
const client = new Client({
  connectionString: databaseUrl,
  ssl: {
    rejectUnauthorized: false
  }
});

async function main() {
  try {
    await client.connect();
    console.log('Successfully connected to Postgres.');

    // Add column if it does not exist
    console.log('Altering "users" table to add "verification_code"...');
    await client.query('ALTER TABLE public.users ADD COLUMN IF NOT EXISTS verification_code TEXT;');
    console.log('Altered successfully.');

    // Fetch existing columns to verify
    const res = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'public' AND table_name = 'users';
    `);

    console.log('\nCurrent columns in "users" table:');
    res.rows.forEach(row => {
      console.log(` - ${row.column_name} (${row.data_type})`);
    });

  } catch (err) {
    console.error('Error executing query:', err);
  } finally {
    await client.end();
  }
}

main();
