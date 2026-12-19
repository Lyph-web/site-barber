import { expect, test } from '@playwright/test'

test('home carrega com título e chamada principal', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/Navalha & Co\./)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /ver planos/i })).toBeVisible()
})
