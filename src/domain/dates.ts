const MILLISECONDS_PER_DAY = 86_400_000
const BRASILIA_TIME_ZONE = 'America/Sao_Paulo'
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const brasiliaDate = new Intl.DateTimeFormat('en-CA', { timeZone: BRASILIA_TIME_ZONE })
const brasiliaDateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: BRASILIA_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const toUtcTime = (date: string) => Date.parse(`${date}T00:00:00Z`)
const fromUtcTime = (time: number) => new Date(time).toISOString().slice(0, 10)

export function dateInBrasilia(instant: Date): string {
  return brasiliaDate.format(instant)
}

export function isValidDate(text: string): boolean {
  if (!DATE_PATTERN.test(text)) return false
  const time = toUtcTime(text)
  return !Number.isNaN(time) && fromUtcTime(time) === text
}

export function daysBetween(from: string, to: string): number {
  return (toUtcTime(to) - toUtcTime(from)) / MILLISECONDS_PER_DAY
}

export function addDays(date: string, days: number): string {
  return fromUtcTime(toUtcTime(date) + days * MILLISECONDS_PER_DAY)
}

export function formatDate(date: string): string {
  return date.split('-').reverse().join('/')
}

export function formatDateTime(instant: string): string {
  return brasiliaDateTime.format(new Date(instant))
}
