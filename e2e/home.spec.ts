import { expect, test } from '@playwright/test'

test('home carrega com título e chamada principal', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/Barba Grossa/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (await page.locator('#toggle').isVisible()) await page.locator('#toggle').click()
  await expect(page.getByRole('link', { name: /ver planos/i })).toBeVisible()
})

test('menu da conta e horários em meia hora', async ({ page }) => {
  await page.goto('/')
  await page.locator('#login').click()
  await expect(page.getByRole('link', { name: 'Entrar' })).toHaveAttribute(
    'href',
    'https://cashbarber.com.br/barbagrossa/login',
  )
  await expect(page.getByRole('link', { name: 'Criar conta' })).toHaveAttribute(
    'href',
    'https://cashbarber.com.br/barbagrossa/register',
  )
  await page.keyboard.press('Escape')
  await expect(page.locator('#account-options')).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.locator('.hero button').click()
  await page.locator('#next').click()
  const times = page.locator('.grid:not(.days) button')
  await expect(times.first()).toBeVisible()
  expect((await times.allTextContents()).every((t) => /^\d\d:(00|30)$/.test(t))).toBeTruthy()
  await times.first().click()
  await page.locator('#next').click()
  await page.locator('#next').click()
  await expect(page.locator('#stepTitle')).toHaveText('Simulação concluída')
})
