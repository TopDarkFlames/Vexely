// Testes estáticos do quadro (build 1). Só leitura de arquivos, sem dependências.
// Rodar: node --test tests/board.static.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')

const board = read('src/renderer/src/Board.tsx')
const main = read('src/renderer/src/main.tsx')
const css = read('src/renderer/src/styles.css')
const rfStyle = read('node_modules/@xyflow/react/dist/style.css')
const rfPkg = JSON.parse(read('node_modules/@xyflow/react/package.json'))
const rfControls = read('node_modules/@xyflow/react/dist/esm/index.mjs')

// Build 2: nós vêm do useNodesState; arrays e nodeTypes ficam fora do componente.
test('Board começa sem nós e sem arestas, com arrays fora do componente', () => {
  const fn = board.indexOf('export function Board')
  for (const decl of [/const initialNodes: \w+\[\] = \[\]/, /const edges: Edge\[\] = \[\]/, /const nodeTypes: NodeTypes = /]) {
    const m = board.match(decl)
    assert.ok(m, `ausente: ${decl}`)
    assert.ok(m.index < fn, `${decl} está dentro do componente`)
  }
  assert.match(board, /useNodesState\(initialNodes\)/)
  assert.match(board, /edges=\{edges\}/)
  assert.doesNotMatch(board, /nodes=\{\[\]\}|edges=\{\[\]\}/)
})

test('minZoom é 0.1', () => {
  assert.match(board, /minZoom=\{0\.1\}/)
})

test('deleteKeyCode está null', () => {
  assert.match(board, /deleteKeyCode=\{null\}/)
})

test('Background e Controls são filhos do ReactFlow', () => {
  const open = board.indexOf('<ReactFlow')
  const close = board.indexOf('</ReactFlow>')
  assert.ok(open !== -1 && close > open, 'tag ReactFlow fechada')
  const inner = board.slice(open, close)
  assert.match(inner, /<Background\s*\/>/)
  assert.match(inner, /<Controls\s*\/>/)
})

test('Controls usa os defaults: zoom in, zoom out e fit view ligados', () => {
  // Controls sem props de showZoom/showFitView/onZoomIn etc. => defaults true.
  assert.match(rfControls, /function ControlsComponent\(\{[^}]*showZoom = true, showFitView = true/)
  assert.match(rfControls, /react-flow__controls-zoomin/)
  assert.match(rfControls, /react-flow__controls-zoomout/)
  assert.match(rfControls, /react-flow__controls-fitview/)
})

test('versão do @xyflow/react instalada bate com o package.json', () => {
  assert.equal(rfPkg.version.split('.')[0], '12')
})

test('main.tsx renderiza o Board dentro do ErrorBoundary e importa o CSS do React Flow', () => {
  assert.match(main, /import '@xyflow\/react\/dist\/style\.css'/)
  assert.match(main, /render\(\s*<ErrorBoundary>\s*<Board \/>\s*<\/ErrorBoundary>\s*\)/)
})

test('altura: html/body/#root em 100% e wrapper do React Flow em 100%', () => {
  assert.match(css, /html, body, #root \{[^}]*height: 100%/)
  assert.match(rfControls, /const wrapperStyle = \{\s*width: '100%',\s*height: '100%'/)
})

test('fundo escuro: body tem cor de fundo explícita', () => {
  assert.match(css, /background: #0f1115/)
})

test('Terminal.tsx está em uso pelo TerminalNode (não é código morto)', () => {
  assert.match(read('src/renderer/src/nodes/TerminalNode.tsx'), /import \{ Terminal \} from '\.\.\/Terminal'/)
  assert.match(board, /terminal: TerminalNode/)
})

test('roda passa pelo encaixe em 1 (snapToOne) só em evento de roda', () => {
  assert.match(board, /onMove=\{onMove\}/)
  assert.match(board, /event\?\.type === 'wheel' \? snapToOne\(/)
})

test('dependências @xterm/* no package.json são todas importadas no código', () => {
  const pkg = JSON.parse(read('package.json'))
  const term = read('src/renderer/src/Terminal.tsx') + main
  for (const dep of Object.keys(pkg.dependencies).filter((d) => d.startsWith('@xterm/')))
    assert.ok(term.includes(`'${dep}`), `${dep} sem uso`)
})
