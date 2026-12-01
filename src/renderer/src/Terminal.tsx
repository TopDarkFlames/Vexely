import { useEffect, useRef } from 'react'
import { Terminal as XTerm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebglAddon } from '@xterm/addon-webgl'
import { Unicode11Addon } from '@xterm/addon-unicode11'

export function Terminal({ nodeId, cwd }: { nodeId: string; cwd?: string }) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current!
    const term = new XTerm({ fontFamily: 'monospace', fontSize: 14, cursorBlink: true, allowProposedApi: true })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new Unicode11Addon())
    term.unicode.activeVersion = '11'
    term.open(host)
    fit.fit()

    // Aberto num navegador comum (sem o preload), não há API do Electron: avisa em vez de quebrar o quadro.
    if (!window.vexely) {
      term.write('[Vexely: API do Electron indisponível; abra pelo app]\r\n')
      return () => term.dispose()
    }

    // A janela tem ~16 contextos WebGL: só o terminal focado e visível usa um; o resto fica no DOM.
    let webgl: WebglAddon | undefined
    let focused = false
    // Só vira true quando o IntersectionObserver confirmar; evita gastar um contexto num nó fora da tela.
    let visible = false
    // Depois de perder o contexto (ou falhar ao criar), este terminal fica no DOM de vez.
    let webglBroken = false
    const syncWebgl = (): void => {
      if (focused && visible && !webgl && !webglBroken) {
        try {
          webgl = new WebglAddon()
          webgl.onContextLoss(() => {
            webglBroken = true
            webgl?.dispose()
            webgl = undefined
          })
          term.loadAddon(webgl)
        } catch {
          webglBroken = true
          try {
            webgl?.dispose()
          } catch {
            // addon nem chegou a carregar
          }
          webgl = undefined
        }
      } else if (!(focused && visible) && webgl) {
        webgl.dispose()
        webgl = undefined
      }
    }
    const onFocus = (): void => {
      focused = true
      syncWebgl()
    }
    const onBlur = (): void => {
      focused = false
      syncWebgl()
    }
    term.textarea!.addEventListener('focus', onFocus)
    term.textarea!.addEventListener('blur', onBlur)
    const visibility = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      syncWebgl()
    })
    visibility.observe(host)

    const { pty } = window.vexely
    const offData = pty.onData((e) => e.nodeId === nodeId && term.write(e.data))
    const offExit = pty.onExit((e) => e.nodeId === nodeId && term.write('\r\n[processo encerrado]\r\n'))
    const input = term.onData((data) => pty.write(nodeId, data))
    const resize = term.onResize(({ cols, rows }) => pty.resize(nodeId, cols, rows))
    pty.spawn({ nodeId, cols: term.cols, rows: term.rows, cwd }).catch((err: unknown) => {
      term.write(`\r\n[erro ao abrir o terminal: ${err instanceof Error ? err.message : String(err)}]\r\n`)
    })
    term.focus()

    // O zoom do quadro é transform CSS e não muda o tamanho de layout, então isto só dispara
    // quando o nó é redimensionado; o debounce evita um resize do pty a cada passo do NodeResizer.
    let timer: ReturnType<typeof setTimeout> | undefined
    const sizeObserver = new ResizeObserver(() => {
      clearTimeout(timer)
      timer = setTimeout(() => fit.fit(), 100)
    })
    sizeObserver.observe(host)

    return () => {
      clearTimeout(timer)
      sizeObserver.disconnect()
      visibility.disconnect()
      term.textarea?.removeEventListener('focus', onFocus)
      term.textarea?.removeEventListener('blur', onBlur)
      resize.dispose()
      input.dispose()
      offData()
      offExit()
      pty.kill(nodeId)
      term.dispose()
    }
    // cwd só vale na abertura; mudar a prop não reabre o terminal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId])

  // nodrag: o mouse seleciona texto; nowheel: a rolagem não dá zoom; nokey: teclas não viram atalho do quadro.
  return <div ref={hostRef} className="terminal-host nodrag nowheel nokey" />
}
