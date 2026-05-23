import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

// 1. Manually resolve dirname and load .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.join(__dirname, '..', '.env');

if (!fs.existsSync(envPath)) {
  console.error('.env file not found at:', envPath);
  process.exit(1);
}

const envContent = fs.readFileSync(envPath, 'utf8');
envContent.split('\n').forEach(line => {
  const trimmed = line.trim();
  if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
    const parts = trimmed.split('=');
    const key = parts[0].trim();
    // Rejoin the rest in case the value has '=' inside it
    const value = parts.slice(1).join('=').trim().replace(/^['"]|['"]$/g, '');
    process.env[key] = value;
  }
});

// Now import database connection which relies on process.env.DATABASE_URL
const { query } = await import('../src/lib/db.js');

const targetUserId = 'f786fe7b-a66a-41e1-a7d0-7302daba4544'; // me.sparkycash@gmail.com
const testRawKey = 'ph_live_testkey_1234567890abcdefghijklmnopqrstuvwxyz';
const testPrefix = 'ph_live_testke';
const testHash = crypto.createHash('sha256').update(testRawKey).digest('hex');

async function testAuthAndValidation() {
  console.log('Starting API Key Auth & Validation unit tests...');

  try {
    // 1. Insert test API key
    console.log('\n[1] Creating test API key in DB...');
    await query('DELETE FROM api_keys WHERE key_prefix = $1', [testPrefix]);
    await query(
      `INSERT INTO api_keys (user_id, name, key_hash, key_prefix)
       VALUES ($1, $2, $3, $4)`,
      [targetUserId, 'Test Key', testHash, testPrefix]
    );
    console.log('✓ API Key inserted.');

    // 2. Simulate API key authentication check
    console.log('\n[2] Verifying lookup by API key hash...');
    const incomingKey = testRawKey;
    const computedHash = crypto.createHash('sha256').update(incomingKey).digest('hex');

    const keyRes = await query(
      'SELECT user_id, id FROM api_keys WHERE key_hash = $1',
      [computedHash]
    );

    if (keyRes.rows.length === 0) {
      throw new Error('API Key verification failed: Key not found');
    }

    const dbKey = keyRes.rows[0];
    console.log(`✓ Key validated successfully. Associated user_id: ${dbKey.user_id}`);

    // 3. Update last used timestamp
    console.log('\n[3] Updating last_used timestamp...');
    await query('UPDATE api_keys SET last_used = NOW() WHERE id = $1', [dbKey.id]);
    const updatedKeyRes = await query('SELECT last_used FROM api_keys WHERE id = $1', [dbKey.id]);
    console.log(`✓ Timestamp updated to: ${updatedKeyRes.rows[0].last_used}`);

    // 4. Validate platform verification logic
    console.log('\n[4] Testing platform verification logic...');
    
    // Test: Valid connected platform (facebook)
    const validPlatform = 'facebook';
    const platRes1 = await query(
      'SELECT id, platform, is_active FROM connected_platforms WHERE user_id = $1 AND platform = $2 AND is_active = TRUE',
      [dbKey.user_id, validPlatform]
    );
    
    if (platRes1.rows.length === 0) {
      throw new Error(`Platform verification failed: ${validPlatform} is connected but lookup returned 0 rows`);
    }
    console.log(`✓ Valid platform "${validPlatform}" correctly verified (found row: ${platRes1.rows[0].platform}).`);

    // Test: Invalid platform (myspace)
    const invalidPlatform = 'myspace';
    const platRes2 = await query(
      'SELECT id FROM connected_platforms WHERE user_id = $1 AND platform = $2 AND is_active = TRUE',
      [dbKey.user_id, invalidPlatform]
    );

    if (platRes2.rows.length > 0) {
      throw new Error(`Platform verification failed: "${invalidPlatform}" should not be connected`);
    }
    console.log(`✓ Invalid platform "${invalidPlatform}" correctly rejected (returned 0 rows).`);

    // 5. Clean up
    console.log('\n[5] Cleaning up test API key...');
    await query('DELETE FROM api_keys WHERE key_prefix = $1', [testPrefix]);
    console.log('✓ Cleaned up.');
    console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY! Database models and logic are verified.');

  } catch (err) {
    console.error('❌ Test failed:', err);
  }
}

testAuthAndValidation();
