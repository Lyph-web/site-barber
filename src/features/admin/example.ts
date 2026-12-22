import type { DashboardData } from './model'

// Exclusivo para a apresentação, sem sessão ou consultas ao banco.
export const example: DashboardData = {
  name: 'André Lima',
  role: 'owner',
  unit: 'Bistek Bela Vista',
  day: '2026-12-15',
  revenue: 1845000,
  appointments: 24,
  occupancy: 75,
  plans: [
    { name: 'Clube Light', count: 64 },
    { name: 'Clube Duo', count: 40 },
    { name: 'Clube Completo', count: 24 },
  ],
  daily: [
    900, 2300, 3250, 5700, 7100, 7100, 8200, 9400, 11900, 12700, 13100, 14600, 14600, 17900, 18450,
  ].map((v) => v * 100),
  previous: [
    700, 2100, 3000, 4000, 4900, 5500, 6800, 6800, 7600, 9400, 10600, 11500, 12700, 14300, 16420,
  ].map((v) => v * 100),
  upcoming: [
    {
      time: '10:00',
      client: 'João Silva',
      barber: 'Diego',
      service: 'Corte social + extras',
      plan: 'Clube Light',
      amount: 4950,
    },
    {
      time: '10:00',
      client: 'Pedro Reis',
      barber: 'Rafael',
      service: 'Corte degradê',
      plan: null,
      amount: 6000,
    },
    {
      time: '10:30',
      client: 'Felipe Costa',
      barber: 'Marina',
      service: 'Pigmentação',
      plan: null,
      amount: 3500,
    },
    {
      time: '11:00',
      client: 'André Costa',
      barber: 'Lucas',
      service: 'Corte + barba',
      plan: 'Clube Duo',
      amount: 0,
    },
  ],
}
