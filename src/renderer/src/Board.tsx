import { useEffect, useRef, useState } from 'react'
import {
  Background,
  Controls,
  Panel,
  ReactFlow,
  useNodesState,
  useReactFlow,
  type Edge,
  type NodeTypes,
  type OnMove,
  type ReactFlowInstance,
  type Viewport,
  type XYPosition
} from '@xyflow/react'
import type { BoardState } from '../../shared/ipc'
import { TerminalNode, type TerminalNodeType } from './nodes/TerminalNode'
import { snapToOne } from './zoomSnap'

// Fora do componente: objetos novos a cada render fariam o React Flow remontar nós e refazer o layout.
const nodeTypes: NodeTypes = { terminal: TerminalNode }
const initialNodes: TerminalNodeType[] = []
const edges: Edge[] = []

// O id do nó também é o nodeId do pty (BOARD_NODE_ID).
const newTerminal = (position: XYPosition): TerminalNodeType => ({
  id: `terminal-${crypto.randomUUID()}`,
  type: 'terminal',
  position,
  data: {},
  width: 640,
  height: 400,
  dragHandle: '.node-titlebar'
})

const SAVE_DELAY_MS = 500
const EMPTY: BoardState = { version: 1, nodes: [], viewport: { x: 0, y: 0, zoom: 1 } }

const toNodes = (b: BoardState): TerminalNodeType[] =>
  b.nodes.map((n) => ({
    id: n.id,
    type: 'terminal',
    position: { x: n.x, y: n.y },
    data: { cwd: n.cwd, cli: n.cli },
    width: n.width,
    height: n.height,
    dragHandle: '.node-titlebar'
  }))

function Toolbar() {
  const { addNodes, getNodes, screenToFlowPosition } = useReactFlow()
  const add = (): void => {
    // Desloca cada novo nó para não nascer exatamente em cima do anterior.
    const offset = (getNodes().length % 10) * 30
    addNodes(newTerminal(screenToFlowPosition({ x: 80 + offset, y: 80 + offset })))
  }
  return (
    <Panel position="top-left">
      <button className="toolbar-button" onClick={add}>
        + Terminal
      </button>
    </Panel>
  )
}

// Carrega o quadro salvo antes de montar o React Flow; sem a API (navegador) começa vazio.
export function Board() {
  const [saved, setSaved] = useState<BoardState | null>(null)
  useEffect(() => {
    const load = window.vexely?.board.load() ?? Promise.resolve(null)
    void load.catch(() => null).then((b) => setSaved(b ?? EMPTY))
  }, [])
  return saved ? <LoadedBoard initial={saved} /> : null
}

function LoadedBoard({ initial }: { initial: BoardState }) {
  const [nodes, , onNodesChange] = useNodesState(toNodes(initial))
  const flow = useRef<ReactFlowInstance<TerminalNodeType>>(null)
  const last = useRef<Viewport>(initial.viewport)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef({ nodes, viewport: initial.viewport })
  latest.current.nodes = nodes

  const sendNow = (): void => {
    clearTimeout(timer.current)
    timer.current = undefined
    window.vexely?.board.save({
      version: 1,
      viewport: latest.current.viewport,
      nodes: latest.current.nodes.map((n) => ({
        id: n.id,
        x: n.position.x,
        y: n.position.y,
        width: n.width ?? n.measured?.width ?? 640,
        height: n.height ?? n.measured?.height ?? 400,
        cwd: n.data.cwd,
        cli: n.data.cli
      }))
    })
  }
  // Debounce: arrasto e zoom geram dezenas de eventos por segundo; só o último estado é enviado.
  const schedule = (): void => {
    clearTimeout(timer.current)
    timer.current = setTimeout(sendNow, SAVE_DELAY_MS)
  }
  useEffect(() => {
    schedule()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes])
  // Fechar a janela antes do debounce não pode perder a última mudança.
  useEffect(() => {
    window.addEventListener('pagehide', sendNow)
    return () => window.removeEventListener('pagehide', sendNow)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Só a roda (e a pinça, que chega como roda) encaixa no 1; botões e fit view seguem livres.
  const onMove: OnMove = (event, viewport) => {
    const snapped = event?.type === 'wheel' ? snapToOne(last.current, viewport) : null
    last.current = snapped ?? viewport
    latest.current.viewport = last.current
    schedule()
    if (snapped) flow.current?.setViewport(snapped)
  }

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onInit={(instance) => (flow.current = instance)}
      onMove={onMove}
      defaultViewport={initial.viewport}
      // Fechar só pelo botão: Delete/Backspace não podem matar um agente por engano.
      deleteKeyCode={null}
      minZoom={0.1}
      colorMode="dark"
    >
      <Background />
      <Controls />
      <Toolbar />
    </ReactFlow>
  )
}
