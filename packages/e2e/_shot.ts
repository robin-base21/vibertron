import { chromium } from '@playwright/test';
const out = process.argv[2]!;
const b = await chromium.launch({ executablePath: '/usr/bin/chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
for (const [name, path] of [['november', '/events/busan-build-sunday-vibe-coding-buildathon-november'], ['events', '/events']]) {
	await p.goto('http://localhost:3100' + path, { waitUntil: 'networkidle' });
	await p.waitForTimeout(4000); // previews fetch in the background
	await p.reload({ waitUntil: 'networkidle' });
	await p.screenshot({ path: `${out}/${name}.png`, fullPage: name === 'events' });
}
await b.close();
