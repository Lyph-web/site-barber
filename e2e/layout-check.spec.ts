import { test, expect } from '@playwright/test'
test('cabeçalho e login', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  await page.setViewportSize({ width: mobile ? 390 : 1178, height: 810 })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.screenshot({
    path: 'test-results/home-' + info.project.name + '.png',
    fullPage: true,
    scale: 'css',
  })
  await expect(page.locator('main>section').nth(1)).toHaveAttribute('id', 'clube')
  await page.locator('#plans button').first().click()
  await expect(page.locator('.comparison')).toContainText('economiza')
  await page.locator('#login').click()
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.locator('.customer input[name=email]')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page
    .locator('header')
    .screenshot({ path: 'test-results/' + info.project.name + '.png', animations: 'disabled' })
})
