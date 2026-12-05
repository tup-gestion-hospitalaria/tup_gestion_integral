import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { access, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const buildRoot = new URL('../dist/frontend/browser/', import.meta.url);
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

async function main() {
  const chromePath = await firstAccessible(chromeCandidates);
  if (!chromePath) {
    throw new Error('Chrome no está disponible. Definí CHROME_PATH para ejecutar la prueba.');
  }

  await access(new URL('index.html', buildRoot));
  const webServer = createStaticServer(buildRoot);
  await listen(webServer);
  const webPort = webServer.address().port;
  const debugPort = await reservePort();
  const profileDirectory = await mkdtemp(join(tmpdir(), 'gi15-chrome-'));
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profileDirectory}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let cdp;
  try {
    await waitForChrome(debugPort);
    const target = await fetch(
      `http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(`http://127.0.0.1:${webPort}/login`)}`,
      { method: 'PUT' },
    ).then(assertResponse);
    cdp = await CdpConnection.open(target.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const viewports = [
      { width: 320, height: 800 },
      { width: 768, height: 900 },
      { width: 1280, height: 800 },
    ];
    const measurements = [];

    for (const viewport of viewports) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        ...viewport,
        deviceScaleFactor: 1,
        mobile: viewport.width <= 768,
      });
      const loaded = cdp.waitFor('Page.loadEventFired');
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${webPort}/login` });
      await loaded;
      await waitForCondition(cdp, `document.querySelectorAll('.login-input').length === 2`);

      const measurement = await evaluate(
        cdp,
        `(() => {
      const root = document.documentElement;
      const inputs = [...document.querySelectorAll('.login-input')];
      return {
        viewport: { width: innerWidth, height: innerHeight },
        clientWidth: root.clientWidth,
        scrollWidth: root.scrollWidth,
        overflowHorizontal: root.scrollWidth > root.clientWidth + 1,
        labelledInputs: inputs.filter((input) => input.labels?.length > 0).length,
        lang: root.lang,
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content ?? ''
      };
    })()`,
      );

      assert(!measurement.overflowHorizontal, `Overflow horizontal a ${viewport.width}px`);
      assert(measurement.labelledInputs === 2, `Inputs sin label a ${viewport.width}px`);
      assert(measurement.lang === 'es', 'El idioma del documento debe ser español');
      assert(measurement.title.trim(), 'El documento debe tener título');
      assert(measurement.description.trim(), 'El documento debe tener meta description');
      measurements.push(measurement);
    }

    await evaluate(cdp, `document.activeElement?.blur()`);
    await press(cdp, 'Tab', 9);
    assert(
      await evaluate(cdp, `document.activeElement?.classList.contains('skip-link')`),
      'El primer Tab debe revelar el enlace para saltar al contenido',
    );
    await press(cdp, 'Enter', 13);
    assert(
      (await evaluate(cdp, `document.activeElement?.id`)) === 'login-main',
      'Enter en el skip link debe enfocar el contenido principal',
    );

    const registerButton = await evaluate(
      cdp,
      `(() => {
    const button = document.querySelector('.register-button');
    button?.focus();
    return { found: !!button, disabled: !!button?.disabled, focused: document.activeElement === button };
  })()`,
    );
    assert(
      registerButton.found && !registerButton.disabled && registerButton.focused,
      'El botón de registro debe ser enfocable',
    );
    await press(cdp, ' ', 32);
    await waitForCondition(cdp, `document.querySelector('.register-form') !== null`);
    assert(
      (await evaluate(cdp, `document.activeElement?.id`)) === 'register-display-name',
      'El diálogo debe enfocar su primer campo',
    );
    const dialogA11y = await evaluate(
      cdp,
      `(() => {
    const inputs = [...document.querySelectorAll('.register-form input')];
    const container = document.querySelector('[role="dialog"], [role="alertdialog"]');
    return {
      form: document.querySelector('.register-form')?.tagName,
      inputs: inputs.length,
      labelledInputs: inputs.filter((input) => input.labels?.length > 0).length,
      role: container?.getAttribute('role') ?? ''
    };
  })()`,
    );
    assert(dialogA11y.form === 'FORM', 'El registro debe usar un formulario semántico');
    assert(
      dialogA11y.inputs === 5 && dialogA11y.labelledInputs === 5,
      'Todos los campos de registro deben tener label',
    );

    await press(cdp, 'Enter', 13);
    await waitForCondition(cdp, `document.querySelector('#register-error[role="alert"]') !== null`);
    await evaluate(cdp, `document.querySelector('.dialog-actions button[type="button"]').focus()`);
    await press(cdp, 'Enter', 13);
    await waitForCondition(cdp, `document.querySelector('.register-form') === null`);
    assert(
      await evaluate(cdp, `document.activeElement?.classList.contains('register-button')`),
      'Al cerrar el diálogo el foco debe volver al botón que lo abrió',
    );

    console.log(JSON.stringify({ status: 'passed', measurements, dialogA11y }, null, 2));
  } finally {
    cdp?.close();
    const chromeExited = chrome.exitCode === null ? once(chrome, 'exit') : Promise.resolve();
    chrome.kill();
    await Promise.race([chromeExited, delay(3000)]);
    await close(webServer);
    await rm(profileDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function firstAccessible(paths) {
  for (const path of paths) {
    try {
      await access(path);
      return path;
    } catch {
      // Continúa con la siguiente ubicación conocida.
    }
  }
  return null;
}

function createStaticServer(rootUrl) {
  return createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const relative = normalize(pathname).replace(/^[/\\]+/, '');
      let resource = new URL(relative || 'index.html', rootUrl);
      try {
        if ((await stat(resource)).isDirectory()) resource = new URL('index.html', resource);
      } catch {
        resource = new URL('index.html', rootUrl);
      }
      const body = await readFile(resource);
      const types = {
        '.css': 'text/css',
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.json': 'application/json',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
        '.woff2': 'font/woff2',
      };
      response.writeHead(200, {
        'Content-Type': types[extname(resource.pathname)] ?? 'application/octet-stream',
      });
      response.end(body);
    } catch (error) {
      response.writeHead(500);
      response.end(String(error));
    }
  });
}

async function reservePort() {
  const server = createServer();
  await listen(server);
  const port = server.address().port;
  await close(server);
  return port;
}

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

async function waitForChrome(port) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return;
    } catch {
      // Chrome todavía está iniciando.
    }
    await delay(100);
  }
  throw new Error('Chrome no abrió el puerto de depuración');
}

async function assertResponse(response) {
  if (!response.ok) throw new Error(`Chrome DevTools respondió ${response.status}`);
  return response.json();
}

async function evaluate(cdp, expression) {
  const response = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text);
  return response.result.value;
}

async function waitForCondition(cdp, expression) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await evaluate(cdp, expression)) return;
    await delay(50);
  }
  throw new Error(`No se cumplió la condición: ${expression}`);
}

async function press(cdp, key, windowsVirtualKeyCode) {
  const code = key === ' ' ? 'Space' : key;
  const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined;
  const event = {
    key,
    code,
    text,
    unmodifiedText: text,
    windowsVirtualKeyCode,
    nativeVirtualKeyCode: windowsVirtualKeyCode,
  };
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  await delay(100);
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

class CdpConnection {
  static async open(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    return new CdpConnection(socket);
  }

  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.waiters = new Map();
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) pending?.reject(new Error(message.error.message));
        else pending?.resolve(message.result);
        return;
      }
      const waiter = this.waiters.get(message.method)?.shift();
      waiter?.(message.params);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  waitFor(method) {
    return new Promise((resolve) => {
      const waiters = this.waiters.get(method) ?? [];
      waiters.push(resolve);
      this.waiters.set(method, waiters);
    });
  }

  close() {
    this.socket.close();
  }
}

await main();
