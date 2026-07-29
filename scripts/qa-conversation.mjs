// QA visual del vertical slice conversacional contra el preview (5175).
// Recorre: home vacío → foco teclado → escenarios → intro → sesión (tutor,
// texto, feedback, reintento, pausa) → resumen → home con historial → drills →
// light → móvil 375/320 vía CDP (los viewports chicos directos se recortan en
// Edge headless: usar Emulation.setDeviceMetricsOverride).

import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.QA_BASE ?? 'http://localhost:5175';
mkdirSync('qa/conversation', { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const shot = async (name) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `qa/conversation/${name}.png` });
  console.log(`✓ ${name}`);
};

const ANSWERS = [
  'hello my name is alejandro nice to meet you',
  'i am from peru i live in lima',
  'i work in construction i have my own company',
  'yes i have a wife and two kids',
  'i like to play soccer and spend time with my family',
  'sure here is my card let us keep in touch',
];

const answerByText = async (text) => {
  const input = page.locator('#conv-answer');
  await input.waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(() => {
    const el = document.getElementById('conv-answer');
    return el && !el.disabled;
  }, { timeout: 20000 });
  await input.fill(text);
  await input.press('Enter');
  await page.locator('button', { hasText: 'Continuar' }).or(page.locator('button', { hasText: 'Ver resumen' })).first().waitFor({ timeout: 15000 });
};

/* ---------- desktop 1440 ---------- */
await page.goto(BASE, { waitUntil: 'networkidle' });
await shot('01-home-vacio');

// foco visible por teclado
await page.keyboard.press('Tab');
await page.keyboard.press('Tab');
await page.keyboard.press('Tab');
await shot('02-home-foco-teclado');

// escenarios
await page.getByRole('button', { name: /Ver las 5 situaciones/ }).click();
await shot('03-escenarios');

// intro de sesión (permiso de micrófono explicado)
await page.getByRole('button', { name: /Conocer a alguien/ }).click();
await shot('04-sesion-intro');

// comenzar → tutor habla → estado del pill
await page.getByRole('button', { name: /Comenzar conversación/ }).click();
await page.waitForTimeout(1200);
await shot('05-sesion-tutor');

// pausa y reanudar
await page.getByRole('button', { name: 'Pausar sesión' }).click();
await shot('06-sesion-pausada');
await page.getByRole('button', { name: 'Continuar', exact: true }).click();
await page.waitForTimeout(300);

// modo texto (si hay ASR el toggle existe; si no, ya está en texto)
const writeToggle = page.getByRole('button', { name: 'Escribir' });
if (await writeToggle.count()) await writeToggle.click();

// turno 1 completo → feedback
await answerByText(ANSWERS[0]);
await shot('07-sesion-feedback');

// reintento
await page.getByRole('button', { name: /Repetir intento/ }).click();
await page.waitForTimeout(400);
await shot('08-sesion-reintento');
await answerByText('hi i am alejandro nice to meet you too');
await page.locator('button', { hasText: 'Continuar' }).first().click();

// turnos 2-6 de corrido
for (let i = 1; i < ANSWERS.length; i += 1) {
  await answerByText(ANSWERS[i]);
  const next = page.locator('button', { hasText: i === ANSWERS.length - 1 ? 'Ver resumen' : 'Continuar' }).first();
  await next.click();
  await page.waitForTimeout(250);
}

// resumen con progreso guardado
await page.waitForTimeout(800);
await shot('09-resumen');

// home con historial
await page.getByRole('button', { name: 'Inicio' }).click();
await page.waitForTimeout(500);
await shot('10-home-con-historial');

// drills hub (capa secundaria re-tematizada)
await page.getByRole('button', { name: /Entrenamiento dirigido/ }).click();
await shot('11-drills-hub');
await page.getByRole('button', { name: 'Volver al inicio' }).click();

// light theme
await page.getByRole('button', { name: /modo claro/i }).click();
await shot('12-home-light');
await page.getByRole('button', { name: /modo oscuro/i }).click();

/* ---------- móvil: contexto Playwright con emulación de dispositivo ----------
   (setViewportSize/CDP manual no sirven: Playwright re-aplica su viewport;
   el contexto isMobile usa Emulation.setDeviceMetricsOverride correctamente) */
const mobile375 = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const m375 = await mobile375.newPage();
const mshot = async (target, name) => {
  await target.waitForTimeout(400);
  await target.screenshot({ path: `qa/conversation/${name}.png` });
  console.log(`✓ ${name}`);
};
await m375.goto(BASE, { waitUntil: 'networkidle' });
await mshot(m375, '13-home-movil-375');
await m375.getByRole('button', { name: 'Iniciar conversación' }).click();
await m375.waitForTimeout(500);
await mshot(m375, '14-intro-movil-375');
await m375.getByRole('button', { name: /Comenzar conversación/ }).click();
await m375.waitForTimeout(1500);
await mshot(m375, '15-sesion-movil-375');
await mobile375.close();

const mobile320 = await browser.newContext({ viewport: { width: 320, height: 700 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const m320 = await mobile320.newPage();
await m320.goto(BASE, { waitUntil: 'networkidle' });
await mshot(m320, '16-home-movil-320');
await mobile320.close();

await browser.close();
console.log('QA conversacional completo.');
