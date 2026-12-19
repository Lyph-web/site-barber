# 0006. Motion para a interface, GSAP para a narrativa da landing

- Status: Aceita · Data: 2026-12-18

## Contexto

O site precisa ser interativo e dinâmico. Duas bibliotecas fortes disputam o espaço: **Motion**
(`motion/react`) e **GSAP**, que é 100% gratuito desde a aquisição pela Webflow, incluindo
ScrollTrigger e SplitText. Usar as duas sem regra gera código inconsistente e bundle maior.

## Decisão

- **Motion**: tudo que é interface React. Botões, modais, toasts, transições de página e de layout,
  o wizard de agendamento, listas e gestos do painel admin.
- **GSAP**: só nas seções de narrativa da landing (Fase 3). Animações ligadas ao scroll com pin e
  scrub (ScrollTrigger), timelines coreografadas do hero e texto animado (SplitText).
- GSAP sempre via `useGSAP` com `scope`, em Client Components, nunca no SSR, carregado só nas
  seções que o usam.
- Ambas respeitam `prefers-reduced-motion` (Motion com `useReducedMotion`, GSAP com
  `gsap.matchMedia()`).

## Alternativas

- **Só Motion**: tem `useScroll`, mas pin e scrub com timelines longas ficam trabalhosos.
- **Só GSAP**: perde a integração declarativa com o React (layout e exit animations).

## Consequências

- As skills oficiais do GSAP (`greensock/gsap-skills`) ficam em `.claude/skills/gsap-*`, junto com
  as skills de motion do ECC.
- A skill `gsap-react` recomenda GSAP para qualquer animação em React; neste projeto vale a divisão
  acima.
