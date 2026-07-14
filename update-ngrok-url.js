/**
 * update-ngrok-url.js
 * -------------------
 * Updates sketch.ino with the current ngrok tunnel URL so the ESP32
 * firmware can reach your local server through the tunnel.
 *
 * Usage (3 options, from simplest to most automated):
 *
 *   Option A — pass URL directly (RECOMMENDED):
 *     node update-ngrok-url.js https://abc123.ngrok-free.app
 *
 *   Option B — auto-detect from running ngrok (ngrok must already be running):
 *     node update-ngrok-url.js
 *
 * After running this script, rebuild the firmware:
 *   pio run
 * Then restart the Wokwi simulation in VS Code.
 */

const fs   = require('fs');
const path = require('path');
const http = require('http');

const SKETCH_PATH = path.join(__dirname, 'sketch.ino');

// ─── Helpers ────────────────────────────────────────────────────────────────

function applyUrlToSketch(tunnelUrl) {
  // Strip trailing slash
  tunnelUrl = tunnelUrl.replace(/\/$/, '');

  if (!tunnelUrl.startsWith('http')) {
    throw new Error(`Invalid URL: "${tunnelUrl}" — must start with http:// or https://`);
  }

  let content = fs.readFileSync(SKETCH_PATH, 'utf8');

  const replacements = [
    {
      regex: /const char\* kioskApiUrl\s*=\s*".*?";/g,
      value: `const char* kioskApiUrl = "${tunnelUrl}/api/hardware/event";`
    },
    {
      regex: /const char\* kioskStatusUrl\s*=\s*".*?";/g,
      value: `const char* kioskStatusUrl = "${tunnelUrl}/api/hardware/status";`
    },
    {
      regex: /const char\* kioskHeartbeatUrl\s*=\s*".*?";/g,
      value: `const char* kioskHeartbeatUrl = "${tunnelUrl}/api/hardware/heartbeat";`
    }
  ];

  let matched = 0;
  for (const { regex, value } of replacements) {
    if (regex.test(content)) matched++;
    regex.lastIndex = 0;
    content = content.replace(regex, value);
  }

  if (matched === 0) {
    throw new Error('No URL constants found in sketch.ino — check the file format.');
  }

  fs.writeFileSync(SKETCH_PATH, content, 'utf8');
  console.log(`\n✅ Updated ${changeCount} URL(s) in sketch.ino:`);
  console.log(`   Event:     ${tunnelUrl}/api/hardware/event`);
  console.log(`   Status:    ${tunnelUrl}/api/hardware/status`);
  console.log(`   Heartbeat: ${tunnelUrl}/api/hardware/heartbeat`);
  console.log('\n📋 Next steps:');
  console.log('   1. Run:  pio run          (rebuild firmware)');
  console.log('   2. Restart the Wokwi simulation in VS Code');
  console.log('   3. Watch the Serial Monitor — you should see "[API] Heartbeat online"\n');
}

// ─── Auto-detect from ngrok local API ───────────────────────────────────────

function detectNgrokUrl() {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: '127.0.0.1',
      port: 4040,
      path: '/api/tunnels',
      method: 'GET'
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const tunnels = parsed.tunnels || [];
          // Prefer HTTPS tunnel
          const https = tunnels.find(t => t.proto === 'https');
          const any   = tunnels[0];
          const tunnel = https || any;
          if (!tunnel) return reject(new Error('ngrok is running but no tunnels were found.'));
          resolve(tunnel.public_url);
        } catch {
          reject(new Error('Failed to parse ngrok API response.'));
        }
      });
    });

    req.on('error', () => {
      reject(new Error(
        'Could not reach the ngrok API at localhost:4040.\n' +
        '   → Make sure ngrok is already running (npm run tunnel) before running this script,\n' +
        '   → OR pass the URL directly: node update-ngrok-url.js https://YOUR-URL.ngrok-free.app'
      ));
    });

    req.setTimeout(3000, () => {
      req.destroy();
      reject(new Error('Timeout connecting to ngrok API.'));
    });

    req.end();
  });
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const argUrl = process.argv[2];

  if (argUrl) {
    console.log(`🔗 Using provided URL: ${argUrl}`);
    applyUrlToSketch(argUrl);
  } else {
    console.log('🔍 No URL provided — auto-detecting from running ngrok...');
    try {
      const detected = await detectNgrokUrl();
      console.log(`✅ Detected tunnel: ${detected}`);
      applyUrlToSketch(detected);
    } catch (err) {
      console.error(`\n❌ ${err.message}\n`);
      process.exit(1);
    }
  }
}

main();