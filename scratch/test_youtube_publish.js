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

const targetUserId = '42f40b8a-73ae-4749-8aaf-35a6a7d9774c'; // User geniusdomainnames@gmail.com (who has youtube connected)
const testRawKey = 'ph_live_testyoutube_key_987654321';
const testPrefix = 'ph_live_testyo';
const testHash = crypto.createHash('sha256').update(testRawKey).digest('hex');

async function main() {
  try {
    await client.connect();
    console.log('Connected to DB.');

    // 1. Insert test key
    console.log('Inserting test API key for YouTube validation test...');
    await client.query('DELETE FROM api_keys WHERE key_prefix = $1', [testPrefix]);
    await client.query(
      `INSERT INTO api_keys (user_id, name, key_hash, key_prefix)
       VALUES ($1, $2, $3, $4)`,
      [targetUserId, 'Test YouTube Key', testHash, testPrefix]
    );

    // 2. Perform validation tests against Next.js local server
    console.log('\n--- Test 1: POST to /api/publish with youtube and missing parameters ---');
    let res = await fetch('http://localhost:3000/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${testRawKey}`
      },
      body: JSON.stringify({
        platform: 'youtube',
        post_title: 'My Video Title',
        media_url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800'
        // Missing description and thumbnail_url
      })
    });
    console.log('Status (Should be 400):', res.status);
    console.log('Body:', await res.json());

    console.log('\n--- Test 2: POST to /api/publish with youtube and all parameters ---');
    console.log('Note: This will validate and then call the YouTube poster module. Since it uses live tokens, it may fail token refresh (or succeed) - we are verifying it passes the validation stage.');
    res = await fetch('http://localhost:3000/api/publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${testRawKey}`
      },
      body: JSON.stringify({
        platform: 'youtube',
        post_title: 'Automated Test Video Title',
        description: 'This video was published automatically using the PostHive API!',
        media_url: 'https://www.w3schools.com/html/mov_bbb.mp4',
        thumbnail_url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800'
      })
    });
    console.log('Status (Should be 500 or 200 - representing active execution of posters, not a 400 validation error):', res.status);
    console.log('Body:', await res.json());

    // Clean up
    await client.query('DELETE FROM api_keys WHERE key_prefix = $1', [testPrefix]);
    console.log('\nCleaned up test key.');

  } catch (err) {
    console.error('Error running test:', err);
  } finally {
    await client.end();
  }
}

main();
