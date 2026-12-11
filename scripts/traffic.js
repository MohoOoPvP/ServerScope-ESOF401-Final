'use strict';

// Generates demo traffic: mostly normal requests plus some 404s, 409s, 500s
// and a few slow requests, so metrics and logs have something to show.
//
// Usage: node scripts/traffic.js [baseUrl] [rounds]
//   node scripts/traffic.js http://localhost:3000 50

const base = process.argv[2] || 'http://localhost:3000';
const rounds = Number(process.argv[3]) || 50;

const plan = [
  ['GET', '/servers'],
  ['GET', '/servers?region=eu'],
  ['GET', '/servers/eu-1'],
  ['GET', '/servers/us-1'],
  ['POST', '/servers/us-1/join'],
  ['GET', '/health'],
  ['GET', '/servers/does-not-exist'], // 404
  ['POST', '/servers/eu-2/join'], // 409 full
  ['POST', '/servers/asia-1/join'], // 409 maintenance
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const counts = {};
  for (let i = 0; i < rounds; i++) {
    const requests = [...plan];
    if (i % 5 === 0) requests.push(['POST', '/servers/broken-1/join']); // 500
    if (i % 10 === 0) requests.push(['GET', '/servers?delay=1500']); // slow request

    for (const [method, path] of requests) {
      try {
        const res = await fetch(base + path, { method });
        counts[res.status] = (counts[res.status] || 0) + 1;
      } catch (err) {
        counts.failed = (counts.failed || 0) + 1;
      }
    }
    process.stdout.write(`\rround ${i + 1}/${rounds}`);
    await sleep(200);
  }
  console.log('\nResponses by status:', counts);
}

main();
