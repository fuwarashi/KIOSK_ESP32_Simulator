/**
 * update-local-url.js
 * -------------------
 * Detects your machine's current local WiFi IP and updates sketch.ino
 * so the ESP32 can reach the server over the same office WiFi network.
 *
 * Usage:
 *   node update-local-url.js            ← auto-detect IP
 *   node update-local-url.js 192.168.1.5 ← use specific IP
 *
 * After running, rebuild the firmware:
 *   platformio run
 * Then flash to the ESP32.
 */

const fs   = require('fs');
const path = require('path');
const os   = require('os');

const SKETCH_PATH = path.join(__dirname, 'sketch.ino');
const PORT = 3000;

// ─── Auto-detect the best local IPv4 address ────────────────────────────────

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;

      // Skip VPN addresses (Radmin, Hamachi, etc.) and APIPA (169.254.x.x)
      if (addr.address.startsWith('169.254')) continue;
      if (addr.address.startsWith('26.'))     continue; // Radmin VPN range

      const isWifi = /wi.?fi|wlan|wireless/i.test(name);
      candidates.push({ ip: addr.address, name, isWifi });
    }
  }

  if (candidates.length === 0) {
    throw new Error('No suitable network interface found. Are you connected to WiFi?');
  }

  // Prefer WiFi over other adapters
  const wifi = candidates.find(c => c.isWifi);
  const chosen = wifi || candidates[0];

  console.log(`\n📡 Network interfaces found:`);
  for (const c of candidates) {
    console.log(`   ${c.isWifi ? '✅ WiFi' : '  '} ${c.name.padEnd(20)} ${c.ip}`);
  }
  console.log(`\n🎯 Using: ${chosen.name} → ${chosen.ip}`);

  return chosen.ip;
}

// ─── Apply URL to sketch.ino ─────────────────────────────────────────────────

function applyUrlToSketch(ip) {
  const base = `http://${ip}:${PORT}`;
  let content = fs.readFileSync(SKETCH_PATH, 'utf8');

  const replacements = [
    {
      regex: /const char\* kioskApiUrl\s*=\s*".*?";/g,
      value: `const char* kioskApiUrl = "${base}/api/hardware/event";`
    },
    {
      regex: /const char\* kioskStatusUrl\s*=\s*".*?";/g,
      value: `const char* kioskStatusUrl = "${base}/api/hardware/status";`
    },
    {
      regex: /const char\* kioskHeartbeatUrl\s*=\s*".*?";/g,
      value: `const char* kioskHeartbeatUrl = "${base}/api/hardware/heartbeat";`
    }
  ];

  let matched = 0;
  for (const { regex, value } of replacements) {
    // Use test() to check the constant EXISTS (even if value is unchanged)
    if (regex.test(content)) matched++;
    regex.lastIndex = 0; // reset after test() on a /g regex
    content = content.replace(regex, value);
  }

  if (matched === 0) {
    throw new Error('No URL constants found in sketch.ino — file may be corrupted.');
  }

  fs.writeFileSync(SKETCH_PATH, content, 'utf8');

  console.log(`\n✅ Updated ${matched} URL(s) in sketch.ino:`);
  console.log(`   Event:     ${base}/api/hardware/event`);
  console.log(`   Status:    ${base}/api/hardware/status`);
  console.log(`   Heartbeat: ${base}/api/hardware/heartbeat`);
  console.log('\n📋 Next steps:');
  console.log('   1. Set the office WiFi credentials in sketch.ino (ssid / password)');
  console.log('   2. Run:  platformio run   (compile firmware)');
  console.log('   3. Connect ESP32 via USB and run:  platformio run --target upload');
  console.log('   4. Open Serial Monitor to confirm connection');
  console.log('   5. Open http://localhost:3000 — hardware status should go green\n');
}

// ─── Main ────────────────────────────────────────────────────────────────────

function main() {
  const argIp = process.argv[2];
  const ip = argIp || getLocalIp();
  applyUrlToSketch(ip);
}

main();
