import { useState, useRef, useEffect } from 'react'
import MessageBubble from './MessageBubble'

const SUGERENCIAS = [
  'Generá un resumen ejecutivo de los datos',
  '¿Cuáles son los valores más altos y más bajos?',
  'Analizá la distribución de las columnas principales',
  'Identificá patrones o tendencias importantes',
]

export default function ChatInterface({ history, loading, dataLoaded, onSendMessage }) {
  const [input, setInput] = useState('')
  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history, loading])

  function handleSubmit(e) {
    e.preventDefault()
    const msg = input.trim()
    if (!msg || loading || !dataLoaded) return
    onSendMessage(msg)
    setInput('')
    inputRef.current?.focus()
  }

  function handleSuggestion(s) {
    if (loading || !dataLoaded) return
    onSendMessage(s)
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Mensajes */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        {history.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center h-full text-center py-10">
            {!dataLoaded ? (
              <>
                <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center text-3xl mb-4">
                  📂
                </div>
                <p className="text-gray-600 font-medium">Conectá tus datos primero</p>
                <p className="text-gray-400 text-sm mt-1 max-w-xs">
                  Subí un archivo CSV/Excel o conectá a BigQuery desde el panel izquierdo
                </p>
              </>
            ) : (
              <>
                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center text-3xl mb-4">
                  💬
                </div>
                <p className="text-gray-700 font-medium text-lg">¿Qué querés analizar?</p>
                <p className="text-gray-400 text-sm mt-1 mb-8">
                  Escribí una pregunta o elegí una sugerencia para empezar
                </p>
                <div className="grid grid-cols-2 gap-2 max-w-md w-full">
                  {SUGERENCIAS.map((s) => (
                    <button
                      key={s}
                      onClick={() => handleSuggestion(s)}
                      className="text-left text-xs text-gray-600 bg-white border border-gray-200 rounded-xl p-3.5 hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50 transition-colors leading-snug"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {history.map((msg, i) => (
          <MessageBubble key={i} role={msg.role} content={msg.content} />
        ))}

        {/* Indicador de escritura */}
        {loading && (
          <div className="flex gap-3 items-start">
            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-sm flex-shrink-0">
              🤖
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm">
              <div className="flex gap-1 items-center h-4">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="w-1.5 h-1.5 rounded-full bg-gray-400 inline-block dot-bounce"
                    style={{ animationDelay: `${i * 0.2}s` }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 bg-white px-6 py-4 flex-shrink-0">
        <form onSubmit={handleSubmit} className="flex gap-3 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSubmit(e)
              }
            }}
            placeholder={
              !dataLoaded
                ? 'Primero conectá tus datos...'
                : 'Escribí tu pregunta... (Enter para enviar, Shift+Enter para nueva línea)'
            }
            disabled={!dataLoaded || loading}
            rows={1}
            className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50 disabled:bg-gray-50 disabled:text-gray-400 resize-none leading-relaxed"
            style={{ minHeight: '44px', maxHeight: '120px' }}
          />
          <button
            type="submit"
            disabled={!input.trim() || loading || !dataLoaded}
            className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex-shrink-0 h-[44px]"
          >
            Enviar
          </button>
        </form>
        <p className="text-xs text-gray-400 mt-2">
          Podés hacer seguimiento de cualquier análisis previo en la misma conversación.
        </p>
      </div>
    </div>
  )
}
