// Encaixe do zoom da roda em 1 (build 2). Node puro: node --test tests/zoom-snap.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { snapToOne } from '../src/renderer/src/zoomSnap.ts'

// Passo da roda do d3: zoom ancorado num ponto da tela (sx, sy).
const wheel = (vp, factor, sx, sy) => {
  const zoom = vp.zoom * factor
  return { x: sx - ((sx - vp.x) * zoom) / vp.zoom, y: sy - ((sy - vp.y) * zoom) / vp.zoom, zoom }
}
const flowPoint = (vp, sx, sy) => [(sx - vp.x) / vp.zoom, (sy - vp.y) / vp.zoom]
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`)

test('subindo e cruzando o 1, para exatamente em 1 e mantém o ponto sob o cursor', () => {
  const prev = { x: 37, y: -12, zoom: 0.9 }
  const next = wheel(prev, 1.15, 400, 300)
  const snapped = snapToOne(prev, next)
  assert.equal(snapped.zoom, 1)
  const [fx, fy] = flowPoint(prev, 400, 300)
  const [gx, gy] = flowPoint(snapped, 400, 300)
  close(fx, gx)
  close(fy, gy)
})

test('descendo e cruzando o 1, também para em 1', () => {
  const prev = { x: 0, y: 0, zoom: 1.1 }
  const snapped = snapToOne(prev, wheel(prev, 1 / 1.15, 100, 50))
  assert.equal(snapped.zoom, 1)
})

test('sem cruzar o 1, não mexe', () => {
  assert.equal(snapToOne({ x: 0, y: 0, zoom: 0.5 }, { x: 0, y: 0, zoom: 0.6 }), null)
  assert.equal(snapToOne({ x: 0, y: 0, zoom: 1.2 }, { x: 0, y: 0, zoom: 1.5 }), null)
})

test('saindo de exatamente 1, não prende: o próximo passo segue livre', () => {
  assert.equal(snapToOne({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0, zoom: 1.15 }), null)
  assert.equal(snapToOne({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0, zoom: 0.87 }), null)
})

test('roteiro do passo 4: rolando para cima a partir de 0.1, passa por exatamente 1', () => {
  let vp = { x: 0, y: 0, zoom: 0.1 }
  const vistos = []
  for (let i = 0; i < 30 && vp.zoom < 2; i++) {
    const next = wheel(vp, 1.15, 640, 400)
    vp = snapToOne(vp, next) ?? next
    vistos.push(vp.zoom)
  }
  assert.ok(vistos.includes(1), `não parou em 1: ${vistos.map((z) => z.toFixed(3)).join(' ')}`)
})
