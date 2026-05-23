const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const crypto = require('crypto');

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

const targetUserId = 'f786fe7b-a66a-41e1-a7d0-7302daba4544'; // me.sparkycash@gmail.com
const testRawKey = 'ph_live_testkey_1234567890abcdefghijklmnopqrstuvwxyz';
const testPrefix = 'ph_live_testke';
const testHash = crypto.createHash('sha256').update(testRawKey).digest('hex');

async function main() {
  try {
    await client.connect();
    console.log('Connected to DB.');

    // 1. Create a test API key for targetUserId in the database
    console.log('Inserting test API key...');
    await client.query('DELETE FROM api_keys WHERE key_prefix = $1', [testPrefix]); // Clean up past run if any
    await client.query(
      `INSERT INTO api_keys (user_id, name, key_hash, key_prefix)
       VALUES ($1, $2, $3, $4)`,
      [targetUserId, 'Test Integration Key', testHash, testPrefix]
    );
    console.log('Test key inserted successfully.');

    // 2. Perform End-to-End HTTP requests against the localhost server
    console.log('\n--- Test 1: POST to /api/publish without key ---');
    let res = await fetch('http://localhost:3000/api/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: 'facebook',
        caption: 'Hello, World!',
      })
    });
    console.log('Status:', res.status);
    console.log('Body:', await res.json());

    console.log('\n--- Test 2: POST to /api/publish with invalid key ---');
    res = await fetch('http://localhost:3000/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ph_live_invalid_key_value_here'
      },
      body: JSON.stringify({
        platform: 'facebook',
        caption: 'Hello, World!',
      })
    });
    console.log('Status:', res.status);
    console.log('Body:', await res.json());

    console.log('\n--- Test 3: POST to /api/publish with missing platform parameter ---');
    res = await fetch('http://localhost:3000/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${testRawKey}`
      },
      body: JSON.stringify({
        caption: 'Hello, World!',
      })
    });
    console.log('Status:', res.status);
    console.log('Body:', await res.json());

    console.log('\n--- Test 4: POST to /api/publish with invalid platform ---');
    res = await fetch('http://localhost:3000/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${testRawKey}`
      },
      body: JSON.stringify({
        platform: 'myspace',
        caption: 'Hello, World!',
      })
    });
    console.log('Status:', res.status);
    console.log('Body:', await res.json());

    console.log('\n--- Test 5: POST to /api/publish with valid parameters (facebook) ---');
    console.log('This will try to post to facebook. Since it is using live connection info it might trigger a post or fail depending on token validity. Let us check.');
    res = await fetch('http://localhost:3000/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${testRawKey}`
      },
      body: JSON.stringify({
        platform: 'facebook',
        caption: 'Hello from PostHive API! 🐝',
        mediaUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800'
      })
    });
    console.log('Status:', res.status);
    console.log('Body:', await res.json());

    // 3. Verify key last_used was updated
    const keyCheck = await client.query('SELECT last_used FROM api_keys WHERE key_prefix = $1', [testPrefix]);
    console.log('\nLast used timestamp for key:', keyCheck.rows[0].last_used);

    // Clean up test key
    await client.query('DELETE FROM api_keys WHERE key_prefix = $1', [testPrefix]);
    console.log('Cleaned up test key.');

  } catch (err) {
    console.error('Error running integration test:', err);
  } finally {
    await client.end();
  }
}

main();
