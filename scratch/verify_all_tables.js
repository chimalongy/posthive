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

// 2. Initialize pg client
const client = new Client({
  connectionString: databaseUrl,
  ssl: {
    rejectUnauthorized: false
  }
});

const expectedTables = ['users', 'profiles', 'media_uploads', 'connected_platforms', 'posts'];

async function main() {
  try {
    await client.connect();
    console.log('Successfully connected to Postgres.\n');

    for (const tableName of expectedTables) {
      const tableCheck = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' AND table_name = $1
        );
      `, [tableName]);

      const exists = tableCheck.rows[0].exists;
      if (!exists) {
        console.log(`❌ Table "${tableName}" DOES NOT EXIST!`);
        continue;
      }

      console.log(`✅ Table "${tableName}" exists.`);
      const columnsRes = await client.query(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position;
      `, [tableName]);

      columnsRes.rows.forEach(col => {
        console.log(`   - ${col.column_name} (${col.data_type}, nullable: ${col.is_nullable})`);
      });
      console.log();
    }

  } catch (err) {
    console.error('Error verifying database:', err);
  } finally {
    await client.end();
  }
}

main();
