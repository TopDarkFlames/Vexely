import { app } from 'electron'
import { closeSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import type { BoardState } from '../shared/ipc'

// Valida e normaliza: o JSON do disco e o que chega do renderer são entrada não confiável.
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && !v.includes('\0')

export function parseBoard(raw: unknown): BoardState | null {
  const r = raw as Partial<BoardState> | null
  if (typeof r !== 'object' || r === null || r.version !== 1 || !Array.isArray(r.nodes)) return null
  const v = r.viewport
  if (!v || !num(v.x) || !num(v.y) || !num(v.zoom) || v.zoom <= 0) return null
  if (r.nodes.length > 500) return null
  const ids = new Set<string>()
  const nodes: BoardState['nodes'] = []
  for (const n of r.nodes) {
    if (!n || !str(n.id, 200) || ids.has(n.id)) return null
    if (![n.x, n.y, n.width, n.height].every(num) || n.width <= 0 || n.height <= 0) return null
    ids.add(n.id)
    nodes.push({
      id: n.id, x: n.x, y: n.y, width: n.width, height: n.height,
      ...(str(n.cwd, 4096) ? { cwd: n.cwd } : {}),
      ...(str(n.cli, 200) ? { cli: n.cli } : {})
    })
  }
  return { version: 1, nodes, viewport: { x: v.x, y: v.y, zoom: v.zoom } }
}

const file = (): string => join(app.getPath('userData'), 'board.json')

// JSON inválido nunca é sobrescrito: vai para .bak (com data, sem apagar .bak antigo) e o início é vazio.
export function loadBoard(): BoardState | null {
  const path = file()
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    return null // primeira execução
  }
  try {
    const parsed = parseBoard(JSON.parse(text))
    if (parsed) return parsed
  } catch {
    // cai no backup abaixo
  }
  try {
    renameSync(path, `${path}.${Date.now()}.bak`)
  } catch (err) {
    console.error('[Vexely] não consegui mover o quadro inválido para .bak:', err)
  }
  return null
}

// Único escritor: guarda só o estado mais novo e grava um por vez (tmp, fsync, rename).
let pending: BoardState | null = null
let writing = false
let idle: Promise<void> = Promise.resolve()

function writeAtomic(state: BoardState): void {
  const path = file()
  const tmp = `${path}.tmp`
  const fd = openSync(tmp, 'w', 0o600)
  try {
    writeSync(fd, JSON.stringify(state))
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(tmp, path)
}

export function saveBoard(raw: unknown): void {
  const state = parseBoard(raw)
  if (!state) return
  pending = state
  if (writing) return
  writing = true
  idle = new Promise((resolve) => {
    setImmediate(() => {
      while (pending) {
        const s = pending
        pending = null
        try {
          writeAtomic(s)
        } catch (err) {
          console.error('[Vexely] falha ao salvar o quadro:', err)
        }
      }
      writing = false
      resolve()
    })
  })
}

// Chamado antes de sair: espera a gravação em andamento.
export const flushBoard = (): Promise<void> => idle
