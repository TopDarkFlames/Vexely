import { NodeResizer, useReactFlow, type Node, type NodeProps } from '@xyflow/react'
import { Terminal } from '../Terminal'

export type TerminalNodeType = Node<{ cwd?: string; cli?: string }, 'terminal'>

export function TerminalNode({ id, selected, data }: NodeProps<TerminalNodeType>) {
  const { deleteElements } = useReactFlow()
  return (
    <div className="board-node">
      <NodeResizer isVisible={selected} minWidth={240} minHeight={140} />
      <div className="node-titlebar">
        <span>Terminal</span>
        {/* Remover o nó desmonta o Terminal, que mata o pty. */}
        <button className="nodrag" onClick={() => void deleteElements({ nodes: [{ id }] })} title="Fechar">
          ×
        </button>
      </div>
      <Terminal nodeId={id} cwd={data.cwd} />
    </div>
  )
}
