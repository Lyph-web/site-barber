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

test('clientes na demonstração: ficha, histórico, filtros, agenda e edição em memória', async ({
  page,
}) => {
  const calls = await openPanel(page, { status: 'denied' })
  const demo = page.getByRole('button', { name: 'Ver demonstração' })
  test.skip(!(await demo.count()), 'Demonstração desativada neste build')
  await demo.click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const link = page.getByRole('link', { name: 'Clientes', exact: true })
  const record = page.getByRole('region', { name: 'Ficha do cliente' })
  const narrow = (page.viewportSize()?.width ?? 0) < 1131
  const search = page.getByLabel('Buscar clientes')
  await link.click()
  const joao = button('Abrir ficha de João Silva')
  await expect(joao).toBeVisible()
  if (!narrow) await expect(record.getByText(/2 de 4 usos/)).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({
    path: 'test-results/lista-' + page.viewportSize()?.width + '.png',
    scale: 'css',
    fullPage: true,
  })
  await button('Próxima página').click()
  await expect(joao).toHaveCount(0)
  await button('Página anterior').click()
  await expect(joao).toBeVisible()
  await page.getByLabel('Filtrar por plano').selectOption({ label: 'Clube Light' })
  await page.getByLabel('Filtrar por assinatura').selectOption('pending')
  await expect(button('Abrir ficha de Carlos Lima')).toBeVisible()
  await button('Limpar filtros').click()
  await search.fill('inexistente@example.com')
  await expect(page.getByText('Nenhum cliente encontrado.')).toBeVisible()
  await search.fill('joao.silva@')
  await joao.click()
  await expect(record.getByText(/2 de 4 usos/)).toBeVisible()
  await page.screenshot({
    path: 'test-results/ficha-' + page.viewportSize()?.width + '.png',
    scale: 'css',
    fullPage: true,
  })
  await button('Histórico').click()
  await record.getByRole('button', { name: 'Próxima página' }).click()
  await expect(record.getByText('6–8 de 8')).toBeVisible()
  await button('Resumo').click()
  await button('Novo agendamento').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/Cliente · João Silva/)).toBeVisible()
  await dialog.getByLabel('Horário').selectOption('18:30')
  await button('Confirmar').click()
  await expect(page.getByText(/Simulação atualizada/)).toBeVisible()
  await expect(page.getByRole('button', { name: /João Silva/ })).toHaveCount(2)
  await link.click()
  await button('Novo cliente').click()
  await dialog.getByLabel('Nome completo').fill('Visitante de Teste')
  await dialog.getByLabel('E-mail').fill('joao.silva@example.com')
  await button('Salvar cliente').click()
  await expect(dialog.getByRole('alert')).toContainText('já está cadastrado')
  await dialog.getByLabel('E-mail').fill('visitante@example.com')
  await button('Salvar cliente').click()
  await expect(record.getByRole('heading', { name: 'Visitante de Teste' })).toBeVisible()
  await expect(button('Novo agendamento')).toHaveCount(0)
  await expect(button('Copiar link do site')).toBeVisible()
  await button('Editar cliente').click()
  await dialog.getByLabel('Nome completo').fill('Visitante atualizado')
  await button('Salvar alterações').click()
  await expect(record.getByRole('heading', { name: 'Visitante atualizado' })).toBeVisible()
  expect(page.url()).not.toContain('visitante')
  await page.setViewportSize({ width: 320, height: 640 })
  await expect(button('Lista de clientes')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await button('Lista de clientes').click()
  await expect(search).not.toBeFocused()
  await expect(button('Abrir ficha de Visitante atualizado')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(calls).toEqual([])
})
for (const role of ['manager', 'owner'] as const) {
  test('clientes com acesso de ' + role + ' e sessão revogada', async ({ page }) => {
    test.skip(process.env.MOCK_AUTH !== '1', 'Somente com API local')
    const calls = await openPanel(page, { status: 'ready', data: { ...example, role } })
    const row = {
      id: randomUUID(),
      name: 'Cliente exemplo',
      status: 'none',
      maskedPhone: null,
      plan: null,
      lastVisit: null,
    }
    let revoked = false
    await page.route('**/rest/v1/rpc/admin_clients', (route) =>
      route.fulfill({
        json: revoked
          ? { status: 'denied' }
          : { status: 'ready', data: { total: 1, active: 0, plans: [], rows: [row] } },
      }),
    )
    await page.route('**/rest/v1/rpc/admin_client', (route) =>
      route.fulfill({
        json: {
          status: 'ready',
          data: {
            ...row,
            email: role === 'owner' ? 'cliente@example.com' : null,
            phone: null,
            since: example.day,
            updatedAt: example.day,
            used: null,
            limit: null,
            periodEnd: null,
            history: [],
            historyTotal: 0,
            upcoming: null,
          },
        },
      }),
    )
    await login(page)
    await page.getByRole('link', { name: 'Clientes' }).click()
    await page.getByRole('button', { name: 'Abrir ficha de Cliente exemplo' }).click()
    await expect(page.getByText('Nenhum atendimento anterior.')).toBeVisible()
    for (const name of ['Novo cliente', 'Editar cliente', 'Novo agendamento']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(
        role === 'owner' ? 1 : 0,
      )
    }
    if (role === 'owner') {
      await page.getByRole('button', { name: 'Editar cliente' }).click()
      await expect(page.getByRole('dialog').locator('input[type=email]')).toHaveCount(0)
      await page.getByRole('button', { name: 'Cancelar' }).click()
    }
    if ((page.viewportSize()?.width ?? 0) < 1131)
      await page.getByRole('button', { name: 'Lista de clientes' }).click()
    revoked = true
    await page.getByLabel('Buscar clientes').fill('Teste')
    await expect(page.getByText(/Acesso aos clientes encerrado/)).toBeVisible()
    await expect(page.getByText('Cliente exemplo')).toHaveCount(0)
    await expect.poll(() => calls.includes('/auth/v1/logout')).toBe(true)
  })
}

test('planos na demonstração: filtra assinaturas, abre a ficha e cria sem gravar no banco', async ({
  page,
}) => {
  const calls = await openPanel(page, { status: 'denied' })
  const demo = page.getByRole('button', { name: 'Ver demonstração' })
  test.skip(!(await demo.count()), 'Demonstração desativada neste build')
  await demo.click()
  const plans = page.getByRole('link', { name: 'Planos', exact: true })
  await plans.click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.getByRole('region', { name: 'Clube Light' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Clube Light' })).toContainText('4 cortes por mês')
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({
    path: 'test-results/planos-' + page.viewportSize()?.width + '.png',
    scale: 'css',
    fullPage: true,
  })
  if ((page.viewportSize()?.width ?? 0) < 700)
    await page.getByRole('button', { name: /Ver assinaturas/ }).click()
  const filter = page.getByLabel('Filtrar por situação')
  await filter.selectOption('active')
  await expect(button('Abrir ficha de João Silva')).toBeVisible()
  await filter.selectOption('pending')
  await expect(button('Abrir ficha de João Silva')).toHaveCount(0)
  await button('Abrir ficha de Carlos Lima').click()
  const record = page.getByRole('region', { name: 'Ficha do cliente' })
  await expect(record.getByRole('heading', { name: 'Carlos Lima' })).toBeVisible()
  await expect(page).toHaveURL(/#clientes$/)
  await plans.click()
  await button('Novo plano').click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Nome do plano').fill('Clube de teste')
  await editor.getByLabel('Mensalidade (R$)').fill('99,90')
  await editor.getByLabel('Visitas por mês').fill('2')
  await editor.getByLabel('Segunda').check()
  await button('Criar plano').click()
  await expect(editor.getByRole('alert')).toContainText('ao menos um serviço')
  await editor.getByLabel('Corte social').check()
  await button('Criar plano').click()
  await expect(editor).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Clube de teste' })).toBeVisible()
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(calls).toEqual([])
})

test('gerente não acessa planos pelo endereço nem consulta o catálogo', async ({ page }) => {
  test.skip(process.env.MOCK_AUTH !== '1', 'Somente com API local')
  const calls = await openPanel(page, { status: 'ready', data: { ...example, role: 'manager' } })
  await page.route('**/rest/v1/rpc/admin_clients', (route) =>
    route.fulfill({
      json: { status: 'ready', data: { total: 0, active: 0, rows: [], plans: [] } },
    }),
  )
  await login(page)
  await page.getByRole('link', { name: 'Clientes' }).click()
  await expect(page.getByText('Nenhum cliente cadastrado.')).toBeVisible()
  await page.evaluate(() => {
    window.location.hash = 'assinaturas'
  })
  await checkLayout(page)
  await expect(page.getByRole('link', { name: 'Planos' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Novo plano' })).toHaveCount(0)
  expect(calls.some((path) => path.includes('admin_plan'))).toBe(false)
})

test('proprietário confirma a pausa, salva em centavos e perde acesso se a sessão expirar', async ({
  page,
}) => {
  test.skip(process.env.MOCK_AUTH !== '1', 'Somente com API local')
  const calls = await openPanel(page, { status: 'ready', data: example })
  const service = { id: randomUUID(), name: 'Corte social' }
  const plan = {
    id: randomUUID(),
    revision: '1',
    name: 'Clube de teste',
    active: true,
    price: 8990,
    uses: 4,
    days: [1, 2, 3],
    services: [service.id],
  }
  let revoked = false
  const writes: unknown[] = []
  await page.route('**/rest/v1/rpc/admin_plans', (route) => {
    const data = {
      plans: [{ ...plan, count: 1 }],
      services: [service],
      subscriptions: [],
      total: 0,
    }
    return route.fulfill({ json: revoked ? { status: 'denied' } : { status: 'ready', data } })
  })
  await page.route('**/rest/v1/rpc/admin_plan_save', (route) => {
    const { p_input } = route.request().postDataJSON()
    writes.push(p_input)
    Object.assign(plan, p_input, { revision: '2' })
    return route.fulfill({ json: { status: 'ok', id: plan.id } })
  })
  await login(page)
  const plans = page.getByRole('link', { name: 'Planos', exact: true })
  await plans.click()
  await page.getByRole('button', { name: 'Editar plano' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Mensalidade (R$)').fill('93,75')
  await editor.getByLabel('Disponível para novas assinaturas').uncheck()
  const expected = { ...plan, price: 9375, active: false }
  const confirm = editor.getByLabel('Confirmo as alterações para os assinantes atuais')
  await expect(confirm).toHaveJSProperty('required', true)
  await confirm.check()
  await editor.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByText('Pausado', { exact: true }).filter({ visible: true })).toBeVisible()
  expect(writes).toEqual([expected])
  await page.getByRole('link', { name: 'Visão geral' }).click()
  await checkLayout(page)
  revoked = true
  await plans.click()
  await expect(page.getByRole('button', { name: 'Entrar no painel' })).toBeVisible()
  await expect(page.getByText('Clube de teste')).toHaveCount(0)
  await expect.poll(() => calls.includes('/auth/v1/logout')).toBe(true)
})
