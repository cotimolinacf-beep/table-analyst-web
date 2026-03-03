import { useState } from 'react'
import DataSourcePanel from './components/DataSourcePanel'
import ChatInterface from './components/ChatInterface'

const API = import.meta.env.VITE_API_URL || '/api'

export default function App() {
  const [dataInfo, setDataInfo] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleFileUpload(file) {
    setLoading(true)
    setError('')
    const formData = new FormData()
    formData.append('file', file)
    try {
      const res = await fetch(`${API}/upload`, { method: 'POST', body: formData })
      if (!res.ok) throw new Error((await res.json()).detail)
      const data = await res.json()
      setDataInfo({ ...data, source: 'archivo' })
      setHistory([])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleBigQueryConnect(bqConfig) {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`${API}/connect-bigquery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bqConfig),
      })
      if (!res.ok) throw new Error((await res.json()).detail)
      const data = await res.json()
      setDataInfo({ ...data, source: 'BigQuery' })
      setHistory([])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleSendMessage(message) {
    const newHistory = [...history, { role: 'user', content: message }]
    setHistory(newHistory)
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history }),
      })
      if (!res.ok) throw new Error((await res.json()).detail)
      const data = await res.json()
      setHistory([...newHistory, { role: 'assistant', content: data.response }])
    } catch (e) {
      setError(e.message)
      setHistory(history) // revert on error
    } finally {
      setLoading(false)
    }
  }

  function handleReset() {
    setDataInfo(null)
    setHistory([])
    setError('')
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Panel izquierdo: fuente de datos */}
      <DataSourcePanel
        dataInfo={dataInfo}
        loading={loading}
        onFileUpload={handleFileUpload}
        onBigQueryConnect={handleBigQueryConnect}
        onReset={handleReset}
      />

      {/* Panel derecho: chat */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
          <h1 className="text-lg font-semibold text-gray-900">Analista de Datos</h1>
          <p className="text-sm text-gray-500">
            Hacé preguntas en lenguaje natural sobre tus datos
          </p>
        </header>

        {error && (
          <div className="bg-red-50 border-b border-red-200 text-red-700 px-6 py-3 text-sm flex-shrink-0">
            ⚠ {error}
          </div>
        )}

        <ChatInterface
          history={history}
          loading={loading}
          dataLoaded={!!dataInfo}
          onSendMessage={handleSendMessage}
        />
      </div>
    </div>
  )
}
