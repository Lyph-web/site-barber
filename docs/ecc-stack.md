# Stack do ECC usada neste projeto

Origem: fork [Lyph-web/ECC](https://github.com/Lyph-web/ECC) (everything-claude-code), commit `4adeee6`.
Tudo fica em `.claude/` e é carregado automaticamente pelo Claude Code ao abrir esta pasta.

## Skills (`.claude/skills/`)

**Front-end e Next.js**
- `nextjs-turbopack`: Next.js 16+ e Turbopack
- `react-patterns`: hooks, Server/Client Components, Suspense
- `react-performance`: otimizações de React/Next.js
- `typescript-patterns`: TypeScript estrito
- `frontend-patterns`: estado, composição, performance

**Design, animação e UX**
- `frontend-design-direction`: direção visual que foge do "template"
- `design-system`: tokens e consistência visual
- `make-interfaces-feel-better`: acabamento e micro-detalhes
- `motion-foundations`, `motion-patterns`, `motion-advanced`: animações (tokens, springs, transições, gestos)
- `brand-discovery`, `brand-voice`: identidade e tom de voz da marca

**Acessibilidade e SEO**
- `accessibility`, `frontend-a11y`: WCAG 2.2 AA
- `seo`: SEO técnico e on-page

**Qualidade e testes**
- `coding-standards`, `tdd-workflow`, `react-testing`, `e2e-testing`, `browser-qa`, `verification-loop`

**Segurança**
- `security-review`, `web-perimeter-owasp-2025-audit`

**Back-end (fase 2)**
- `api-design`, `backend-patterns`, `postgres-patterns`, `prisma-patterns`, `database-migrations`, `error-handling`

**Deploy e fluxo**
- `deployment-patterns`, `git-workflow`, `search-first`, `documentation-lookup`, `architecture-decision-records`

## Agentes (`.claude/agents/`)

`planner`, `architect`, `code-reviewer`, `typescript-reviewer`, `react-reviewer`, `react-build-resolver`,
`build-error-resolver`, `security-reviewer`, `seo-specialist`, `a11y-architect`, `e2e-runner`,
`performance-optimizer`, `doc-updater`, `database-reviewer`, `tdd-guide`

## Comandos (`.claude/commands/`)

`/plan`, `/feature-dev`, `/code-review`, `/react-build`, `/react-review`, `/react-test`, `/build-fix`,
`/test-coverage`, `/update-docs`

## Regras (`.claude/rules/`)

`common`, `typescript`, `react`, `web`

## Atualizar a partir do ECC

```bash
git clone --depth 1 https://github.com/Lyph-web/ECC.git /tmp/ecc
cp -r /tmp/ecc/skills/<nome> .claude/skills/
```
