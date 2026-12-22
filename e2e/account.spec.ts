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
  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    if (['127.0.0.1', 'localhost'].includes(url.hostname) && ['3000', '3093'].includes(url.port))
      return route.continue()
    if (!path.startsWith('/auth/v1/') && !path.startsWith('/rest/v1/')) return route.abort()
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
      if (path.endsWith('subscriptions')) json = []
    }
    await route.fulfill({ json })
  })
  await page.goto('/')
  await page.locator('#login').click()
  await page.locator('.auth-tabs').getByText('Criar conta').click()
  const dialog = page.locator('.customer')
  await dialog.locator('[name=name]').fill(profile.full_name)
  await dialog.locator('[name=email]').fill(user.email)
  await dialog.locator('[name=password]').fill('TesteConta123!')
  await dialog.locator('[name=repeat]').fill('SenhaIncorreta!')
  await dialog.locator('form button[type=submit]').click()
  await expect(dialog.getByRole('status')).toContainText('iguais')
  expect(calls).not.toContain('/auth/v1/signup')
  await dialog.locator('[name=repeat]').fill('TesteConta123!')
  await dialog.locator('form button[type=submit]').click()
  await expect(dialog.getByRole('status')).toContainText('Verifique')
  await dialog.getByText('Esqueci minha senha').click()
  await expect(dialog.locator('[name=email]')).toHaveValue(user.email)
  await expect(dialog.locator('[name=password]')).toHaveCount(0)
  await dialog.locator('form button[type=submit]').click()
  await expect(dialog.getByRole('status')).toContainText('confira seu e-mail')
  expect(calls).toContain('/auth/v1/recover')
  await dialog.getByText('Voltar para entrar').click()
  await dialog.locator('[name=email]').fill(user.email)
  await dialog.locator('[name=password]').fill('TesteConta123!')
  await dialog.locator('form button[type=submit]').click()
  await expect(dialog.getByText('Corte teste')).toBeVisible()
  const checkLayout = async (name: string) => {
    expect(
      await dialog.locator('.portal-content').evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)
    await page.screenshot({
      path: 'test-results/' + name + '-' + page.viewportSize()?.width + '.png',
      scale: 'css',
    })
  }
  await checkLayout('agenda')
  await expect(dialog.locator('.quick-services button')).toHaveCount(6)
  await expect(dialog.getByText('Conheça os planos ↗')).toBeVisible()
  await expect(dialog.locator('.quick-services s')).toHaveCount(0)
  await expect(dialog.locator('.portal-nav button[aria-pressed=true]')).toHaveText('Agenda')
  await expect(dialog.locator('.exit')).toHaveCount(0)
  const home = dialog.getByRole('button', { name: 'Barba Grossa, voltar ao início' })
  await home.click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await page.getByRole('button', { name: 'Minha área', exact: true }).click()
  await expect(page.locator('#account-options')).toHaveCount(0)
  await expect(dialog.getByText('Corte teste')).toBeVisible()
  await page.route('**/rest/v1/subscriptions*', (route) =>
    route.fulfill({
      json: [
        { status: 'active', current_period_end: '2020-01-01', plans: { name: 'Clube Light' } },
      ],
    }),
  )
  await page.reload()
  await expect(dialog.locator('.member-pass')).toContainText('Sem plano')
  await expect(
    dialog.locator('.quick-services button').filter({ hasText: 'Sobrancelha' }),
  ).toContainText('15,00')
  await page.unroute('**/rest/v1/subscriptions*')
  await page.route('**/rest/v1/subscriptions*', (route) =>
    route.fulfill({
      json: [
        { status: 'canceled' },
        { status: 'active', current_period_end: '2099-01-01', plans: { name: 'Clube Light' } },
      ],
    }),
  )
  await page.reload()
  await expect(dialog.locator('.member-pass')).toContainText('Plano ativo')
  await expect(dialog.locator('.member-pass')).toContainText('Clube Light')
  await expect(dialog.locator('.quick-services').first().locator('button')).toHaveCount(2)
  await dialog.locator('.quick-services button').first().click()
  await expect(dialog.locator('.total strong')).toHaveText('Total R$ 0,00')
  const brow = dialog.locator('.service').filter({ hasText: 'Sobrancelha' })
  await brow.click()
  await expect(dialog.locator('.total strong')).toHaveText('Total R$ 13,50')
  await brow.click()
  await dialog.locator('.service').filter({ hasText: 'Barba completa' }).click()
  await expect(dialog.locator('.total strong')).toHaveText('Total R$ 36,00')
  await expect(dialog.locator('.total')).toContainText('Pagamento na barbearia')
  await checkLayout('extras')
  await dialog.locator('#next').click()
  await dialog.locator('.grid:not(.days) button').first().click()
  for (let i = 0; i < 3; i++) await dialog.locator('#next').click()
  await expect(dialog.locator('.visit').filter({ hasText: 'Barba completa' })).toContainText(
    '36,00',
  )
  await page.evaluate((id) => localStorage.removeItem('bg-customer-demo-v1:' + id), user.id)
  await page.unroute('**/rest/v1/subscriptions*')
  await page.reload()
  await expect(dialog.getByText('Corte teste')).toBeVisible()
  await page.goto('/?recuperar=1')
  await expect(dialog.getByText('Salvar senha')).toBeVisible()
  await dialog.locator('[name=password]').fill('NovaSenhaTeste123!')
  await dialog.locator('[name=repeat]').fill('NovaSenhaTeste123!')
  await dialog.getByText('Salvar senha').click()
  await expect(dialog.getByText('Senha atualizada com sucesso.')).toBeVisible()
  await expect(dialog.getByText('Corte teste')).toBeVisible()
  await dialog.getByText('Histórico', { exact: true }).click()
  await expect(dialog.getByText('Nenhum atendimento anterior.')).toBeVisible()
  await dialog.getByText('Clube', { exact: true }).click()
  await expect(dialog.getByText('Sem plano').first()).toBeVisible()
  await dialog.getByText('Perfil', { exact: true }).click()
  await checkLayout('perfil')
  await expect(dialog.getByText('Configurar autenticador')).toBeVisible()
  await dialog.locator('[name=city]').fill('São José')
  await dialog.locator('[name=cep]').fill('88100-000')
  await dialog.locator('[name=birth_date]').fill('1995-01-01')
  await dialog.locator('[name=notify_news]').check()
  await dialog.locator('[name=name]').fill('Marcos Silva')
  await dialog.getByText('Salvar alterações').click()
  await expect(dialog.getByText('Perfil atualizado.')).toBeVisible()
  await home.click()
  await page.locator('.hero button').click()
  await dialog.locator('.service').filter({ hasText: 'Corte + barba' }).click()
  await expect(dialog.locator('.total')).toContainText('80,00')
  await dialog.locator('#next').click()
  for (let i = 0; i < 5; i++) await dialog.getByLabel('Próxima semana').click()
  await dialog.locator('.grid:not(.days) button').first().click()
  await checkLayout('horarios')
  await dialog.locator('#next').click()
  await dialog.locator('#next').click()
  await dialog.locator('#next').click()
  await expect(dialog.locator('.visit').filter({ hasText: 'Corte + barba' })).toBeVisible()
  await dialog.getByText('Remarcar', { exact: true }).click()
  await dialog.locator('#next').click()
  await dialog.getByLabel('Próxima semana').click()
  await dialog.getByLabel('Próxima semana').click()
  await dialog.locator('.grid:not(.days) button').first().click()
  for (let i = 0; i < 3; i++) await dialog.locator('#next').click()
  await expect(dialog.locator('.visit').filter({ hasText: 'Corte + barba' })).toHaveCount(1)
  await dialog.getByText('Cancelar', { exact: true }).click()
  await dialog.getByText('Confirmar cancelamento').click()
  await dialog.getByText('Histórico', { exact: true }).click()
  await expect(dialog.locator('.visit')).toContainText('Cancelado')
  await dialog.getByText('Clube', { exact: true }).click()
  await dialog
    .locator('.member-plans>div')
    .filter({ hasText: 'Clube Completo' })
    .getByRole('button')
    .click()
  await dialog.getByText('Confirmar simulação').click()
  await checkLayout('clube')
  await dialog.getByText('Serviços avulsos', { exact: true }).click()
  await expect(dialog.locator('.member-plans')).toHaveCount(0)
  await dialog.getByText('← Voltar aos planos').click()
  await dialog
    .locator('.member-plans>div')
    .filter({ hasText: 'Clube Light' })
    .getByRole('button')
    .click()
  await dialog.getByText('Confirmar simulação').click()
  await expect(dialog.locator('.member-pass')).toContainText('Segunda, terça e quarta')
  await expect(dialog.locator('.extras')).toContainText('36,00')
  await dialog
    .locator('.member-plans>div')
    .filter({ hasText: 'Clube Duo' })
    .getByRole('button')
    .click()
  await dialog.getByText('Confirmar simulação').click()
  await expect(dialog.locator('.member-pass h3')).toHaveText('Clube Duo')
  await dialog
    .locator('.member-plans>div')
    .filter({ hasText: 'Clube Completo' })
    .getByRole('button')
    .click()
  await dialog.getByText('Confirmar simulação').click()
  await home.click()
  await page.locator('.hero button').click()
  await expect(dialog.locator('.total')).toContainText('Valor integral')
  await brow.click()
  await dialog.getByText('Tem um cupom?').click()
  await dialog.getByLabel('Código do cupom').fill('INVALIDO')
  await expect(dialog.locator('.total strong')).toHaveText('Total R$ 15,00')
  await expect(dialog.getByText('Cupom inválido ou indisponível.')).toBeVisible()
  await dialog.getByText('Sair da conta').click()
  await expect(dialog).toBeHidden()
  expect(calls).toContain('/auth/v1/logout')
})
test('sem conexão, não aceita credenciais e mostra o exemplo', async ({ page }) => {
  await page.goto('/')
  await page.locator('#login').click()
  const dialog = page.locator('.customer')
  test.skip(await dialog.locator('[name=password]').isEnabled(), 'Supabase ativo')
  await dialog.getByText('Conhecer a área do cliente').click()
  await expect(dialog.getByText('Exemplo fictício', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Perfil' }).click()
  await expect(dialog.locator('[name=name]')).toBeDisabled()
})
