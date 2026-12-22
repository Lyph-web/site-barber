import { expect, test } from '@playwright/test'

test('senha visível sob demanda e diálogo sem sobreposição', async ({ page }, info) => {
  await page.route('https://**/*', (route) => route.abort())
  await page.goto('/')
  const mobile = info.project.name === 'mobile'
  if (mobile) await page.setViewportSize({ width: 320, height: 568 })
  const dialog = page.locator('dialog.customer')
  const open = async (name: string) => {
    await page.locator('#login').click()
    await expect(page.locator('#account-options')).toHaveCount(0)
    await expect(dialog.locator('.auth-tabs').getByText(name)).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.screenshot({
      path: 'test-results/login-' + page.viewportSize()?.width + '.png',
      scale: 'css',
    })
    await expect(dialog).toBeVisible()
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    const logo = await dialog.locator('.logo').boundingBox()
    const close = await dialog.locator('.exit').boundingBox()
    const body = await dialog.locator('.customer-body').boundingBox()
    expect(logo!.x + logo!.width).toBeLessThan(close!.x)
    expect(logo!.y + logo!.height).toBeLessThanOrEqual(body!.y)
  }
  await open('Entrar')
  const password = dialog.locator('[name=password]')
  test.skip(await password.isDisabled(), 'A autenticação está desativada neste build')
  await password.fill('Amostra123!')
  if (mobile) await page.setViewportSize({ width: 320, height: 310 })
  const toggle = dialog.getByRole('button', { name: 'Mostrar senha', exact: true })
  await toggle.click()
  await expect(password).toHaveAttribute('type', 'text')
  await expect(password).toHaveValue('Amostra123!')
  await expect(password).toBeInViewport({ ratio: 1 })
  await expect(dialog).toBeInViewport({ ratio: 1 })
  await dialog.getByRole('button', { name: 'Ocultar senha', exact: true }).click()
  await expect(password).toHaveAttribute('type', 'password')
  await toggle.click()
  await page.keyboard.press('Escape')
  if (mobile) await page.setViewportSize({ width: 390, height: 844 })
  await open('Entrar')
  await expect(password).toHaveAttribute('type', 'password')
  await expect(password).toHaveValue('')
  await dialog.getByText('Criar conta', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Mostrar confirmação de senha' }).click()
  await expect(dialog.locator('[name=repeat]')).toHaveAttribute('type', 'text')
  await expect(password).toHaveAttribute('type', 'password')
})
