import { randomInt, randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { example } from '../src/features/admin/example'
import type { Access } from '../src/features/admin/model'

const rpc = '/rest/v1/rpc/admin_dashboard'
const email = 'equipe@example.com'

async function openPanel(page: Page, access: Access) {
  const calls: string[] = []
  const user = {
    id: randomUUID(),
    email,
    role: 'authenticated',
    aud: 'authenticated',
    user_metadata: { role: 'owner' },
    app_metadata: {},
    factors: [],
  }
  await page.route('**/*', async (route) => {
    const { hostname, port, pathname } = new URL(route.request().url())
    if (['127.0.0.1', 'localhost'].includes(hostname) && ['3000', '3093'].includes(port))
      return route.continue()
    calls.push(pathname)
    if (pathname === '/auth/v1/token')
      return route.fulfill({
        json: {
          user,
          access_token: randomUUID(),
          refresh_token: randomUUID(),
          token_type: 'bearer',
          expires_in: 3600,
        },
      })
    if (pathname === '/auth/v1/user') return route.fulfill({ json: user })
    if (pathname === '/auth/v1/logout') return route.fulfill({ status: 204 })
    if (pathname === rpc) return route.fulfill({ json: access })
    return route.abort()
  })
  await page.goto('/admin')
  return calls
}

async function login(page: Page) {
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.locator('input[name=password]').fill(randomUUID())
  await page.getByRole('button', { name: 'Entrar no painel' }).click()
}

async function checkLayout(page: Page) {
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

test('demonstração não exige sessão nem consulta o banco', async ({ page }) => {
  const calls = await openPanel(page, { status: 'denied' })
  const demo = page.getByRole('button', { name: 'Ver demonstração' })
  test.skip(!(await demo.count()), 'Demonstração desativada neste build')
  await page.screenshot({
    path: 'test-results/admin-login-' + page.viewportSize()?.width + '.png',
    scale: 'css',
  })
  await demo.click()
  await checkLayout(page)
  await expect(page.getByText(/Dados fictícios/)).toBeVisible()
  await page.screenshot({
    path: 'test-results/admin-painel-' + page.viewportSize()?.width + '.png',
    scale: 'css',
    fullPage: false,
  })
  await page.setViewportSize({ width: 320, height: 640 })
  await checkLayout(page)
  await page.getByRole('button', { name: 'Voltar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toHaveCount(0)
  expect(calls).toEqual([])
})

test.describe('permissões do painel', () => {
  test.skip(process.env.MOCK_AUTH !== '1', 'Usa somente a API simulada em build local')

  for (const role of ['owner', 'manager'] as const) {
    test('resumo e saída de ' + role, async ({ page }) => {
      const calls = await openPanel(page, {
        status: 'ready',
        data: { ...example, role, unit: 'Unidade de teste' },
      })
      await login(page)
      await checkLayout(page)
      await expect(
        page.getByText('Unidade de teste').filter({ visible: true }).first(),
      ).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Próximos atendimentos' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Faturamento acumulado' })).toHaveCount(
        role === 'owner' ? 1 : 0,
      )
      await expect(page.getByText('Assinantes ativos')).toHaveCount(role === 'owner' ? 1 : 0)
      expect(calls.filter((path) => path === rpc)).toHaveLength(1)
      await page.getByRole('button', { name: 'Sair', exact: true }).click()
      await expect(page.locator('#resumo')).toHaveCount(0)
      await expect.poll(() => calls.includes('/auth/v1/logout')).toBe(true)
      await page.reload()
      await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible()
    })
  }

  test('conta sem movimento não confunde o painel com a demonstração', async ({ page }) => {
    await openPanel(page, {
      status: 'ready',
      data: {
        ...example,
        unit: 'Sem unidade cadastrada',
        appointments: 0,
        occupancy: null,
        daily: [0],
        previous: [0],
        revenue: 0,
        plans: [],
        upcoming: [],
      },
    })
    await login(page)
    await checkLayout(page)
    await expect(page.getByText('Nenhuma assinatura ativa.')).toBeVisible()
    await expect(page.getByText('Nenhum atendimento previsto.')).toBeVisible()
    await expect(page.getByText(/Dados fictícios/)).toHaveCount(0)
    await page.screenshot({
      path: 'test-results/admin-vazio-' + page.viewportSize()?.width + '.png',
      scale: 'css',
    })
  })
  test('papel declarado pelo usuário não concede acesso', async ({ page }) => {
    const calls = await openPanel(page, { status: 'denied' })
    await login(page)
    await expect(page.getByText(/Acesso restrito/).first()).toBeVisible()
    expect(calls).toContain(rpc)
    await expect(page.locator('#resumo')).toHaveCount(0)
  })

  test('exige segundo fator antes de exibir informações administrativas', async ({ page }) => {
    await openPanel(page, { status: 'mfa' })
    await login(page)
    await expect(page.getByRole('button', { name: 'Configurar autenticador' })).toBeVisible()
    await expect(page.locator('#resumo')).toHaveCount(0)
  })

  test('configura, valida o segundo fator, atualiza e encerra se a permissão for revogada', async ({
    page,
  }) => {
    const replies: Access[] = [
      { status: 'mfa' },
      { status: 'ready', data: example },
      { status: 'denied' },
    ]
    await openPanel(page, { status: 'denied' })
    await page.route('**' + rpc, (route) => route.fulfill({ json: replies.shift() }))
    const factor = randomUUID()
    await page.route('**/auth/v1/factors', (route) =>
      route.fulfill({
        json: {
          id: factor,
          type: 'totp',
          totp: {
            qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
            secret: randomUUID(),
          },
        },
      }),
    )
    await page.route('**/auth/v1/factors/' + factor + '/challenge', (route) =>
      route.fulfill({ json: { id: randomUUID(), type: 'totp' } }),
    )
    await page.route('**/auth/v1/factors/' + factor + '/verify', (route) =>
      route.fulfill({
        json: {
          access_token: randomUUID(),
          refresh_token: randomUUID(),
          expires_in: 3600,
          token_type: 'bearer',
          user: { id: randomUUID(), email },
        },
      }),
    )
    await login(page)
    await page.getByRole('button', { name: 'Configurar autenticador' }).click()
    const manual = page.getByRole('button', { name: 'Neste celular' })
    const mobile = (page.viewportSize()?.width ?? 0) < 700
    await expect(manual).toHaveAttribute('aria-pressed', String(mobile))
    await page.getByRole('button', { name: 'QR em outra tela' }).click()
    await expect(page.getByAltText(/QR code/)).toBeVisible()
    await manual.click()
    await expect(page.locator('code')).toHaveCount(0)
    await page.getByRole('button', { name: 'Mostrar chave' }).click()
    await expect(page.locator('code')).toBeVisible()
    await page.getByRole('button', { name: 'Ocultar chave' }).click()
    await expect(page.locator('code')).toHaveCount(0)
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async () => {
            throw Error()
          },
        },
      }),
    )
    await page.getByRole('button', { name: 'Copiar chave' }).click()
    await expect(page.getByText(/copie manualmente/)).toBeVisible()
    await expect(page.locator('code')).toBeVisible()
    await page.route(
      '**/auth/v1/factors/' + factor + '/verify',
      (route) =>
        route.fulfill({
          status: 422,
          json: { code: 'mfa_verification_failed', message: 'invalid' },
        }),
      { times: 1 },
    )
    await page.getByLabel('Código do autenticador').fill(String(randomInt(100000, 1000000)))
    await page.getByRole('button', { name: 'Confirmar código' }).click()
    await expect(page.getByText(/Código inválido/)).toBeVisible()
    await expect(page.locator('#resumo')).toHaveCount(0)
    await page.getByLabel('Código do autenticador').fill(String(randomInt(100000, 1000000)))
    await page.getByRole('button', { name: 'Confirmar código' }).click()
    await checkLayout(page)
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
    await page.getByRole('button', { name: 'Atualizar' }).click()
    await expect(page.getByText(/Acesso restrito/)).toBeVisible()
    await expect(page.locator('#resumo')).toHaveCount(0)
  })

  for (const status of ['verified', 'unverified']) {
    test('retoma um autenticador ' + status + ' sem duplicar fatores', async ({ page }) => {
      await openPanel(page, { status: 'mfa' })
      const id = randomUUID()
      await page.route('**/auth/v1/user', (route) =>
        route.fulfill({
          json: { id: randomUUID(), email, factors: [{ id, factor_type: 'totp', status }] },
        }),
      )
      await login(page)
      await expect(page.getByLabel('Código do autenticador')).toBeVisible()
      const restart = page.getByRole('button', { name: /Configurar de novo/ })
      if (status === 'verified') {
        await expect(restart).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Configurar autenticador' })).toHaveCount(0)
        return
      }
      const ops: string[] = []
      await page.route('**/auth/v1/factors/' + id, (route) => {
        ops.push(route.request().method())
        return route.fulfill({ json: { id } })
      })
      await page.route('**/auth/v1/factors', (route) => {
        ops.push(route.request().method())
        return route.fulfill({
          json: { id: randomUUID(), type: 'totp', totp: { secret: randomUUID() } },
        })
      })
      await restart.click()
      expect(ops).toEqual([])
      await page.getByRole('button', { name: 'Configurar autenticador' }).click()
      await expect(page.getByRole('button', { name: 'Copiar chave' })).toBeVisible()
      expect(ops).toEqual(['DELETE', 'POST'])
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }),
      )
      await page.getByRole('button', { name: 'Copiar chave' }).click()
      await expect(page.getByText(/Chave copiada/)).toBeVisible()
      await page.getByRole('button', { name: 'Voltar ao login' }).click()
      await expect(page.locator('code')).toHaveCount(0)
      await expect(page.locator('#resumo')).toHaveCount(0)
    })
  }
})

test('agenda de demonstração alterna datas, filtra, remarca e altera atendimentos sem rede', async ({
  page,
}) => {
  const calls = await openPanel(page, { status: 'denied' })
  const demo = page.getByRole('button', { name: 'Ver demonstração' })
  test.skip(!(await demo.count()), 'Demonstração desativada neste build')
  await demo.click()
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.getByText('24 registros')).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({
    path: 'test-results/agenda-' + page.viewportSize()?.width + '.png',
    scale: 'css',
  })
  await button('Semana').click()
  await button('Próxima semana').click()
  await expect(page.getByText('0 registros')).toBeVisible()
  await button('Hoje').click()
  await page.getByLabel('Filtrar por profissional').selectOption({ index: 1 })
  await expect(page.getByText('6 registros')).toBeVisible()
  await button('Remarcar').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Horário').selectOption('11:30')
  await button('Confirmar').click()
  await expect(dialog.getByRole('alert')).toContainText('reserva')
  await dialog.getByLabel('Horário').selectOption('17:30')
  await button('Confirmar').click()
  await expect(dialog).toHaveCount(0)
  await button('Iniciar atendimento').click()
  await button('Confirmar').click()
  await button('Concluir atendimento').click()
  await button('Confirmar').click()
  await page.getByRole('button', { name: /Novo agendamento|Agendar/ }).click()
  await expect(dialog.locator('input[name=email]')).toHaveCount(0)
  await dialog.getByLabel('Horário').selectOption('19:30')
  await button('Confirmar').click()
  await expect(page.getByText('7 registros')).toBeVisible()
  await page.getByRole('button', { name: /Cliente de demonstração/ }).click()
  await button('Cancelar').click()
  await button('Confirmar').click()
  await expect(
    page.getByRole('button', { name: /Cliente de demonstração.*Cancelado/ }),
  ).toBeVisible()
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('link', { name: 'Visão geral' }).click()
  await checkLayout(page)
  expect(calls).toEqual([])
})
test('agenda real só busca a semana selecionada e encerra ao perder permissão', async ({
  page,
}) => {
  test.skip(process.env.MOCK_AUTH !== '1', 'API simulada localmente')
  await openPanel(page, { status: 'ready', data: example })
  const weeks: string[] = []
  await page.route('**/rest/v1/rpc/admin_agenda', (route) => {
    weeks.push(route.request().postDataJSON().p_start)
    return route.fulfill({
      json:
        weeks.length === 1
          ? { status: 'ready', data: { staff: [], visits: [] } }
          : { status: 'denied' },
    })
  })
  await login(page)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await expect(page.getByText(/Nenhum profissional/)).toBeVisible()
  await page.getByRole('button', { name: /Qua 16/i }).click()
  await page.getByRole('button', { name: 'Próxima semana' }).click()
  await expect(page.getByText(/Acesso à agenda encerrado/)).toBeVisible()
  expect(weeks).toEqual(['2026-12-14', '2026-12-21'])
})

test('encaixe autenticado confirma o preço no servidor e recarrega a semana e o resumo', async ({
  page,
}) => {
  test.skip(process.env.MOCK_AUTH !== '1', 'API simulada localmente')
  const calls = await openPanel(page, { status: 'ready', data: example })
  const staff = {
    name: 'Equipe teste',
    unit: 'Unidade',
    id: randomUUID(),
    unitId: randomUUID(),
    services: [{ id: randomUUID(), name: 'Avulso', price: 4500 }],
  }
  let loaded = 0
  await page.route('**/rest/v1/rpc/admin_agenda', (route) => {
    loaded++
    return route.fulfill({ json: { status: 'ready', data: { staff: [staff], visits: [] } } })
  })
  await page.route('**/rest/v1/rpc/admin_agenda_change', (route) => {
    const { p_change } = route.request().postDataJSON()
    expect(p_change).toEqual({
      action: 'create',
      staffId: staff.id,
      unitId: staff.unitId,
      serviceId: staff.services[0].id,
      day: example.day,
      time: '17:30',
      email,
    })
    return route.fulfill({ json: { status: 'ok' } })
  })
  await login(page)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('button', { name: /Novo agendamento|Agendar/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/E-mail do cliente/).fill(email)
  await dialog.getByLabel('Horário').selectOption('17:30')
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(page.getByText('Alteração salva.')).toBeVisible()
  await expect.poll(() => loaded).toBe(2)
  await expect.poll(() => calls.filter((x) => x === rpc).length).toBe(2)
})
