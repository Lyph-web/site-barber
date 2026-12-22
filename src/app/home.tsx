'use client'
import { Customer, type AccountHandle } from '@/features/account/customer'

import Image from 'next/image'
import { useEffect, useState, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Booking } from '@/features/booking/booking'
import { services, plans } from '@/features/booking/demo'
import { formatBRL } from '@/lib/utils/money'

export default function Home() {
  const [signed, setSigned] = useState(false)
  const [menu, setMenu] = useState('')
  const [plan, setPlan] = useState<number | null>(null)
  const [visits, setVisits] = useState(4)
  const account = useRef<AccountHandle>(null)
  const [booking, setBooking] = useState<number | null>(null)
  function book(service: number) {
    if (signed && account.current) account.current.schedule(service)
    else setBooking(service)
  }
  useEffect(() => {
    const dismiss = (e: Event) => {
      if (e.target instanceof Element && !e.target.closest('#login,#toggle')) setMenu('')
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        document.querySelector<HTMLButtonElement>('header button[aria-expanded=true]')?.focus()
        setMenu('')
      }
    }
    document.addEventListener('click', dismiss)
    document.addEventListener('keydown', escape)
    gsap.registerPlugin(ScrollTrigger)
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.rule', { scaleX: 0, duration: 0.42 })
      gsap.from('#equipe .info', {
        scrollTrigger: { trigger: '.team', start: '25% bottom' },
        y: 12,
        opacity: 0.85,
        duration: 0.36,
      })
    })
    mm.add('(min-width:801px) and (prefers-reduced-motion: no-preference)', () => {
      gsap
        .timeline({
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
        })
        .to('.portrait .photo', { scale: 1.03, ease: 'none' })
      gsap.from('.cut', {
        scale: 1.06,
        scrollTrigger: {
          trigger: '#servicos',
          start: 'top bottom',
          end: 'center center',
          scrub: true,
        },
      })
    })
    return () => {
      mm.revert()
      document.removeEventListener('click', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return (
    <>
      <div className="preview">Prévia independente · Preços e agendamentos simulados</div>

      <svg aria-hidden="true" style={{ display: 'none' }}>
        <symbol id="calendar" viewBox="0 0 24 24">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 2v6m10-6v6M3 11h18m-12 5 2 2 4-4" />
        </symbol>
        <symbol id="pin" viewBox="0 0 24 24">
          <path d="M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </symbol>
      </svg>
      <header>
        <div className="wrap bar">
          <a href="#inicio" aria-label="Barba Grossa, início">
            <Image
              unoptimized
              className="logo"
              src="/marca.png"
              alt="Barba Grossa Barbearia"
              width={276}
              height={98}
            />
          </a>
          <nav id="nav">
            <a className="club-link" href="#clube">
              Clube
            </a>
            <a href="#servicos">Serviços</a>
            <a href="#equipe">Equipe</a>

            <a href="#local">Localização</a>
          </nav>
          <div className="tools">
            <button className="outline" onClick={() => book(0)}>
              Agendar horário <span>↗</span>
            </button>
            <div className="account">
              <button
                id="login"
                onClick={() => account.current?.openAccount()}
                aria-controls="customer-dialog"
                aria-haspopup="dialog"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="7" r="4" />
                  <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
                </svg>
                {signed ? 'Minha área' : 'Login'}
              </button>
              <Customer onClose={() => setMenu('')} ref={account} onSession={setSigned} />
            </div>
          </div>
          <button
            id="toggle"
            onClick={() => setMenu(menu === 'nav' ? '' : 'nav')}
            aria-expanded={menu === 'nav'}
            aria-controls="nav"
            aria-label="Menu"
          >
            <i></i>
            <i></i>
          </button>
        </div>
        <div className="rule"></div>
      </header>
      <main id="inicio">
        <section className="hero">
          <div className="portrait">
            <div className="photo" role="img" aria-label="Perfil com degradê e barba aparada"></div>
          </div>
          <div className="wrap copy">
            <h1>
              Não é só
              <br />
              <em>um corte.</em>
            </h1>
            <p>É a imagem que você passa.</p>
            <div className="teaser">
              Clube Barba Grossa <b>desde {formatBRL(Math.min(...plans.map((p) => p[1])))}/mês</b>
            </div>
            <div className="actions">
              <a href="#clube" className="btn">
                Ver planos <span aria-hidden="true">↓</span>
              </a>
              <button onClick={() => book(0)}>
                <svg>
                  <use href="#calendar" />
                </svg>
                Agendar horário
              </button>
            </div>
            <a className="address" href="#local">
              <svg>
                <use href="#pin" />
              </svg>{' '}
              Bistek Bela Vista <b>/</b> São José, SC
            </a>
          </div>
        </section>
        <section id="clube">
          <div className="wrap">
            <small>01 &nbsp; / &nbsp; Assinaturas mensais</small>
            <h2>Clube Barba Grossa</h2>
            <p className="note">Compare os benefícios e simule a economia. Valores ilustrativos.</p>
            <div id="plans">
              {plans.map(([name, cents, desc, conditions], i) => {
                const count = i === 1 ? visits : 4
                const service = services[[0, 3, 3][i]]
                const difference = count * service.price - cents
                return (
                  <article key={name} className={i === 1 ? 'selected' : ''}>
                    <h3>{name}</h3>
                    <div>
                      <strong>{formatBRL(cents)}</strong> / mês
                    </div>
                    <p>{desc}</p>
                    <div className="benefits">{conditions}</div>
                    <button
                      aria-expanded={plan === i}
                      onClick={() => setPlan(plan === i ? null : i)}
                    >
                      {plan === i ? 'Fechar comparação' : 'Simular economia'}
                      <span aria-hidden="true">{plan === i ? '−' : '+'}</span>
                    </button>
                    {plan === i && (
                      <div className="comparison">
                        {i === 1 && (
                          <label>
                            Visitas por mês
                            <select value={visits} onChange={(e) => setVisits(+e.target.value)}>
                              {[1, 2, 3, 4, 5, 6, 7, 8].map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <div aria-live="polite">
                          {count} × {service.name} a {formatBRL(service.price)} ={' '}
                          {formatBRL(count * service.price)}
                          <br />
                          <b>
                            {difference > 0 ? 'Você economiza ' : 'O avulso custa '}
                            {formatBRL(Math.abs(difference))}
                            {difference <= 0 ? ' a menos' : ''} por mês.
                          </b>
                        </div>
                        {signed && (
                          <button onClick={() => account.current?.club(i)}>
                            Ver no meu clube →
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </div>
        </section>
        <section id="servicos" className="wrap split">
          <div className="frame">
            <div
              className="photo cut"
              role="img"
              aria-label="Acabamento do degradê com máquina"
            ></div>
          </div>
          <div>
            <small>02 &nbsp; / &nbsp; Avulso</small>
            <h2>Nossos serviços</h2>
            <p className="note">Valores ilustrativos</p>
            {services.map((s, i) => (
              <details key={s.name} className="row">
                <summary>
                  {s.name}
                  <span>{formatBRL(s.price)}</span>
                  <b aria-hidden="true">+</b>
                </summary>
                <div className="detail">
                  <p>{s.detail}</p>
                  <button onClick={() => book(i)}>Agendar {s.name.toLowerCase()}</button>
                </div>
              </details>
            ))}
          </div>
        </section>
        <section id="equipe" className="split full">
          <div className="info">
            <small>03 &nbsp; / &nbsp; Equipe</small>
            <h2>Quem faz o corte</h2>
            <p>Escolha seu barbeiro ou veja o primeiro horário disponível com a equipe.</p>
            <button className="dark" onClick={() => book(0)}>
              Escolher profissional <span>›</span>
            </button>
          </div>
          <div className="frame">
            <div
              className="photo team"
              role="img"
              aria-label="Dois barbeiros no salão, imagem ilustrativa"
            ></div>
          </div>
        </section>
        <section id="local" className="split full">
          <div className="info">
            <small>04 &nbsp; / &nbsp; Localização</small>
            <h2>Bistek Bela Vista</h2>
            <p>São José, SC &nbsp; • &nbsp; (48) 98451-5048</p>
            <div className="actions">
              <a
                className="btn dark"
                href="https://www.google.com/maps/search/?api=1&query=Barba+Grossa+Bistek+Bela+Vista+Sao+Jose+SC"
                target="_blank"
                rel="noopener"
              >
                Como chegar ↗
              </a>
              <a className="btn" href="https://wa.me/5548984515048" target="_blank" rel="noopener">
                WhatsApp ↗
              </a>
            </div>
          </div>
          <div className="frame">
            <div
              className="photo shop"
              role="img"
              aria-label="Salão de barbearia ilustrativo"
            ></div>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap bar">
          <Image
            unoptimized
            className="logo"
            src="/marca.png"
            alt="Barba Grossa Barbearia"
            width={276}
            height={98}
          />
          <strong>Respeito • Atitude • Estilo</strong>
          <button onClick={() => book(0)}>Agendar horário ↗</button>
        </div>
        <p>Estudo visual / Fotos de IA, profissionais, preços e agenda fictícios</p>
      </footer>

      {booking !== null && <Booking initial={booking} onClose={() => setBooking(null)} />}
    </>
  )
}
