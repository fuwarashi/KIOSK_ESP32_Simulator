/**
 * update-firmware-url.js
 * ----------------------
 * Uses 'localtunnel' (no account required) to expose your local server
 * and then automatically updates sketch.ino with all three API URLs.
 *
 * Usage:
 *   node update-firmware-url.js
 *
 * After running, rebuild the firmware:
 *   pio run
 * Then restart the Wokwi simulation.
 *
 * NOTE: localtunnel is free but occasionally unstable. If you have an
 * ngrok account, prefer: node update-ngrok-url.js
 */

const fs   = require('fs');
const path = require('path');

const SKETCH_PATH = path.join(__dirname, 'sketch.ino');

function applyUrlToSketch(tunnelUrl) {
  tunnelUrl = tunnelUrl.replace(/\/$/, '');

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

  let changeCount = 0;
  for (const { regex, value } of replacements) {
    const before = content;
    content = content.replace(regex, value);
    if (content !== before) changeCount++;
  }

  if (changeCount === 0) {
    throw new Error('No URL constants found in sketch.ino — check the file format.');
  }

  fs.writeFileSync(SKETCH_PATH, content, 'utf8');
  return changeCount;
}

async function updateFirmwareUrl() {
  try {
    console.log('🌐 Starting localtunnel on port 3000...');
    const localtunnel = require('localtunnel');
    
    const tunnel = await localtunnel({ port: 3000 });

    console.log(`✅ Tunnel URL: ${tunnel.url}`);

    const changed = applyUrlToSketch(tunnel.url);

    console.log(`\n✅ Updated ${changed} URL(s) in sketch.ino:`);
    console.log(`   Event:     ${tunnel.url}/api/hardware/event`);
    console.log(`   Status:    ${tunnel.url}/api/hardware/status`);
    console.log(`   Heartbeat: ${tunnel.url}/api/hardware/heartbeat`);
    console.log('\n📋 Next steps:');
    console.log('   1. Keep this terminal open (tunnel must stay alive)');
    console.log('   2. Run in another terminal:  pio run');
    console.log('   3. Restart the Wokwi simulation in VS Code');
    console.log('   4. Watch Serial Monitor — you should see "[API] Heartbeat online"\n');

    tunnel.on('close', () => {
      console.warn('\n⚠️  Tunnel closed! Re-run this script to get a new URL and rebuild.');
    });

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.log('\n💡 Try the ngrok method instead:');
    console.log('   npm run tunnel   (in one terminal)');
    console.log('   node update-ngrok-url.js   (in another terminal)');
    process.exit(1);
  }
}

// Only run if called directly
if (require.main === module) {
  updateFirmwareUrl();
}

module.exports = { updateFirmwareUrl };