// Recorrido visual con Edge headless contra el preview (http://localhost:5175).
// Uso: npm run preview (en otra terminal) y luego: npm run qa
// Screenshots → qa/*.png

import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.QA_BASE ?? 'http://localhost:5175';
mkdirSync('qa', { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });

const shot = async (name) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `qa/${name}.png` });
  console.log(`✓ qa/${name}.png`);
};

await page.goto(BASE, { waitUntil: 'networkidle' });
await shot('01-home-dark');

// tema claro
await page.getByRole('button', { name: /modo claro/i }).click();
await shot('02-home-light');
await page.getByRole('button', { name: /modo oscuro/i }).click();

// setup arena
await page.getByRole('button', { name: /Arena de Vocabulario/ }).click();
await shot('03-setup-arena');

// arena: pregunta
await page.getByRole('button', { name: 'ENTRENAR' }).click();
await page.waitForTimeout(600);
await shot('04-arena-pregunta');

// arena: feedback de respuesta (click primera opción)
const firstChoice = page.locator('.te-choice').first();
await firstChoice.click();
await page.waitForTimeout(250);
await shot('05-arena-feedback');

// salir al home
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: /Volver/ }).click();
await page.waitForTimeout(300);

// speaking lab setup
await page.getByRole('button', { name: /Speaking Lab/ }).click();
await shot('06-setup-speaking');
await page.getByRole('button', { name: 'ENTRENAR' }).click();
await page.waitForTimeout(900);
await shot('07-speaking-lab');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: /Volver/ }).click();
await page.waitForTimeout(300);

// pares mínimos (rondas de oído)
await page.getByRole('button', { name: /Pares Mínimos/ }).click();
await page.getByRole('button', { name: 'ENTRENAR' }).click();
await page.waitForTimeout(900);
await shot('08-pares-minimos');
await page.locator('.te-pair').first().click();
await page.waitForTimeout(400);
await shot('09-pares-feedback');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: /Volver/ }).click();
await page.waitForTimeout(300);

// flash cards
await page.getByRole('button', { name: /Flash Cards/ }).click();
await page.getByRole('button', { name: 'ENTRENAR' }).click();
await page.waitForTimeout(700);
await shot('10-flashcard-frente');
await page.keyboard.press(' ');
await page.waitForTimeout(500);
await shot('11-flashcard-reverso');

// móvil: home
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
await page.waitForTimeout(400);
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE, { waitUntil: 'networkidle' });
await shot('12-home-mobile');

await browser.close();
console.log('QA visual completo.');
