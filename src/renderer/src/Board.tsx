import { useRef } from 'react'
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

export function Board() {
  const [nodes, , onNodesChange] = useNodesState(initialNodes)
  const flow = useRef<ReactFlowInstance<TerminalNodeType>>(null)
  const last = useRef<Viewport>({ x: 0, y: 0, zoom: 1 })

  // Só a roda (e a pinça, que chega como roda) encaixa no 1; botões e fit view seguem livres.
  const onMove: OnMove = (event, viewport) => {
    const snapped = event?.type === 'wheel' ? snapToOne(last.current, viewport) : null
    last.current = snapped ?? viewport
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
