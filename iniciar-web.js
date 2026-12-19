'use strict';

const { spawn } = require('node:child_process');
const port = Number(process.env.PORT || 3000);
const url = `http://localhost:${port}`;

async function available() {
  try {
    const response = await fetch(`${url}/api/config`, { signal: AbortSignal.timeout(1000) });
    if (!response.ok) return false;
    const config = await response.json();
    return Array.isArray(config.colors) && typeof config.demo === 'boolean';
  } catch {
    return false;
  }
}

function openBrowser() {
  const browser = spawn('cmd.exe', ['/d', '/c', 'start', '', `${url}/`], {
    windowsHide: true, stdio: 'ignore', detached: true
  });
  browser.unref();
  console.log(`Regala Arte: ${url}/`);
}

async function main() {
  if (await available()) {
    openBrowser();
    return;
  }
  const server = spawn(process.execPath, ['server.js'], { stdio: 'inherit' });
  server.on('exit', code => { process.exitCode = code ?? 0; });
  process.on('SIGINT', () => server.kill());
  for (let attempt = 0; attempt < 60 && server.exitCode === null; attempt++) {
    if (await available()) {
      openBrowser();
      console.log('Deja esta ventana abierta mientras usas el aplicativo.');
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (server.exitCode === null) server.kill();
  console.error('No fue posible iniciar el aplicativo web. Revisa los mensajes anteriores.');
  process.exitCode = 1;
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
