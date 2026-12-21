import { test, expect } from '@playwright/test'
test('cadastro, login, consultas pessoais e saída com API de teste', async ({ page }) => {
  test.skip(process.env.MOCK_AUTH !== '1', 'Use somente com o build de teste local.')
  const user = {
    id: '00000000-0000-4000-8000-000000000123',
    email: 'cliente@example.com',
    role: 'authenticated',
    aud: 'authenticated',
    user_metadata: {},
    app_metadata: {},
  }
  const profile = { full_name: 'Marcos Souza', phone: '48988887777' }
  const calls: string[] = []
  await page.route('http://127.0.0.1:54999/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    calls.push(path)
    let json: unknown = {}
    if (path === '/auth/v1/signup') json = user
    if (path === '/auth/v1/token')
      json = {
        user,
        access_token: 'test-only',
        refresh_token: 'test-refresh',
        token_type: 'bearer',
        expires_in: 3600,
      }
    if (path === '/auth/v1/user') json = user
    if (path.startsWith('/rest/')) {
      expect(url.searchParams.get(path.endsWith('profiles') ? 'id' : 'client_id')).toBe(
        'eq.' + user.id,
      )
      if (path.endsWith('profiles')) {
        if (req.method() === 'PATCH') Object.assign(profile, req.postDataJSON())
        json = profile
      }
      if (path.endsWith('appointments'))
        json = [
          {
            id: '1',
            starts_at: '2035-10-01T15:00:00Z',
            status: 'scheduled',
            total_cents: 5000,
            appointment_services: [{ name: 'Corte teste' }],
          },
        ]
      if (path.endsWith('subscriptions'))
        json = [{ status: 'active', plans: { name: 'Plano teste' } }]
    }
    await route.fulfill({ json })
  })
  await page.goto('/')
  await page.locator('#login').click()
  await page.locator('#account-options').getByText('Criar conta').click()
  const dialog = page.locator('.customer')
  await dialog.locator('[name=name]').fill(profile.full_name)
  await dialog.locator('[name=email]').fill(user.email)
  await dialog.locator('[name=password]').fill('TesteConta123!')
  await dialog.locator('[name=repeat]').fill('SenhaIncorreta!')
  await dialog.locator('form button').click()
  await expect(dialog.getByRole('status')).toContainText('iguais')
  expect(calls).not.toContain('/auth/v1/signup')
  await dialog.locator('[name=repeat]').fill('TesteConta123!')
  await dialog.locator('form button').click()
  await expect(dialog.getByRole('status')).toContainText('Verifique')
  await dialog.getByText('Esqueci minha senha').click()
  await dialog.locator('[name=email]').fill(user.email)
  await dialog.locator('form button').click()
  await expect(dialog.getByRole('status')).toContainText('confira seu e-mail')
  expect(calls).toContain('/auth/v1/recover')
  await dialog.getByText('Voltar para entrar').click()
  await dialog.locator('[name=email]').fill(user.email)
  await dialog.locator('[name=password]').fill('TesteConta123!')
  await dialog.locator('form button').click()
  await expect(dialog.getByText('Corte teste')).toBeVisible()
  await dialog.getByText('Histórico', { exact: true }).click()
  await expect(dialog.getByText('Nenhum atendimento anterior.')).toBeVisible()
  await dialog.getByText('Clube', { exact: true }).click()
  await expect(dialog.getByText('Plano teste')).toBeVisible()
  await dialog.getByText('Perfil', { exact: true }).click()
  await dialog.locator('[name=name]').fill('Marcos Silva')
  await dialog.getByText('Salvar alterações').click()
  await expect(dialog.getByText('Perfil atualizado.')).toBeVisible()
  await dialog.getByText('Sair da conta').click()
  await expect(dialog).toBeHidden()
  expect(calls).toContain('/auth/v1/logout')
})
test('sem conexão, não aceita credenciais e mostra o exemplo', async ({ page }) => {
  await page.goto('/')
  await page.locator('#login').click()
  await page.locator('#account-options').getByText('Entrar').click()
  const dialog = page.locator('.customer')
  test.skip(await dialog.locator('[name=password]').isEnabled(), 'Supabase ativo')
  await dialog.getByText('Conhecer a área do cliente').click()
  await expect(dialog.getByText('Exemplo fictício', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Perfil' }).click()
  await expect(dialog.locator('[name=name]')).toBeDisabled()
})
