import { createHash, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import type { FastifyRequest } from 'fastify'

const UNKNOWN_IP = '0.0.0.0'

const digest = (text: string) => createHash('sha256').update(text).digest()
const isSame = (informed: unknown, secret: string) => typeof informed === 'string' && timingSafeEqual(digest(informed), digest(secret))

// O endereço vem de cabeçalhos, e o banco recusa um texto que não seja um IP.
export function readClientIp({ headers, ip, socket }: Pick<FastifyRequest, 'headers' | 'ip' | 'socket'>, portalSecret?: string): string {
  const informed = headers['x-portal-client-ip']
  const isFromPortal = Boolean(portalSecret) && isSame(headers['x-portal-secret'], portalSecret ?? '')
  const candidates = [isFromPortal && informed, ip, socket.remoteAddress].map((address) => String(address).split('%')[0])
  return candidates.find((address) => isIP(address)) ?? UNKNOWN_IP
}
