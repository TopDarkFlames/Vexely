// Teste estático (sem abrir o app): checagem de window.vexely e error boundary. Rodar: node --test tests/erro-boundary.static.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const read = (p) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', p), 'utf8')

test('Terminal checa window.vexely antes de usar o pty e avisa no terminal', () => {
  const t = read('src/renderer/src/Terminal.tsx')
  const check = t.indexOf('if (!window.vexely)')
  assert.ok(check !== -1, 'sem checagem de window.vexely')
  assert.ok(check < t.indexOf('const { pty } = window.vexely'), 'checagem depois do uso')
  assert.match(t, /\[Vexely: API do Electron indisponível; abra pelo app\]/)
  assert.match(t.slice(check, t.indexOf('const { pty }')), /return \(\) => term\.dispose\(\)/)
})

test('ErrorBoundary é classe com getDerivedStateFromError e componentDidCatch', () => {
  const b = read('src/renderer/src/ErrorBoundary.tsx')
  assert.match(b, /class ErrorBoundary extends Component/)
  assert.match(b, /static getDerivedStateFromError/)
  assert.match(b, /componentDidCatch/)
})

test('main.tsx envolve o Board no ErrorBoundary', () => {
  assert.match(read('src/renderer/src/main.tsx'), /<ErrorBoundary>\s*<Board \/>\s*<\/ErrorBoundary>/)
})
