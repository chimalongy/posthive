const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const envPath = path.join(__dirname, '..', '.env');
if (!fs.existsSync(envPath)) {
  console.error('.env file not found');
  process.exit(1);
}

const envContent = fs.readFileSync(envPath, 'utf8');
const dbUrlLine = envContent.split('\n').find(line => line.trim().startsWith('DATABASE_URL='));
const databaseUrl = dbUrlLine.split('DATABASE_URL=')[1].trim();

const client = new Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

async function main() {
  try {
    await client.connect();
    
    // 1. Fetch Users
    const usersRes = await client.query('SELECT id, email, is_verified FROM users');
    console.log('--- Users ---');
    console.log(usersRes.rows);

    // 2. Fetch Connected Platforms
    const platRes = await client.query('SELECT user_id, platform, is_active FROM connected_platforms');
    console.log('\n--- Connected Platforms ---');
    console.log(platRes.rows);

  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
}

main();
