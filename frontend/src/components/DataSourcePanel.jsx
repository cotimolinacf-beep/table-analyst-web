import { useState, useRef } from 'react'

const TABS = [
  { id: 'archivo', label: '📁 Archivo' },
  { id: 'bigquery', label: '☁️ BigQuery' },
]

export default function DataSourcePanel({
  dataInfo,
  loading,
  onFileUpload,
  onBigQueryConnect,
  onReset,
}) {
  const [tab, setTab] = useState('archivo')
  const [dragging, setDragging] = useState(false)
  const [bq, setBq] = useState({ project: '', dataset: '', table: '', sa: '' })
  const fileRef = useRef(null)

  function handleFile(file) {
    if (file) onFileUpload(file)
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragging(false)
    handleFile(e.dataTransfer.files[0])
  }

  function handleBqSubmit(e) {
    e.preventDefault()
    let sa
    try {
      sa = JSON.parse(bq.sa)
    } catch {
      alert('El service account debe ser un JSON válido.')
      return
    }
    onBigQueryConnect({
      service_account: sa,
      project: bq.project,
      dataset: bq.dataset,
      table: bq.table,
    })
  }

  const modeLabel = (mode) =>
    mode === 'directo'
      ? '⚡ Directo (datos en contexto)'
      : '🔍 SQL (consultas automáticas)'

  return (
    <aside className="w-72 flex-shrink-0 bg-white border-r border-gray-200 flex flex-col h-full">
      {/* Título */}
      <div className="px-4 py-4 border-b border-gray-100">
        <h2 className="font-semibold text-gray-900 text-sm">Fuente de datos</h2>
        <p className="text-xs text-gray-400 mt-0.5">
          Conectá tus datos para empezar
        </p>
      </div>

      {!dataInfo ? (
        <>
          {/* Tabs */}
          <div className="flex border-b border-gray-100">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                  tab === t.id
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/40'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 flex-1 overflow-y-auto">
            {/* Tab: Archivo */}
            {tab === 'archivo' && (
              <div className="space-y-3">
                <p className="text-xs text-gray-500">
                  Formatos soportados: CSV, XLS, XLSX
                </p>
                <div
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                    dragging
                      ? 'border-blue-400 bg-blue-50'
                      : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
                  }`}
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDrop}
                >
                  <div className="text-3xl mb-2">📊</div>
                  <p className="text-sm font-medium text-gray-700">
                    Arrastrá tu archivo
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    o hacé click para seleccionar
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    className="hidden"
                    accept=".csv,.xls,.xlsx"
                    onChange={(e) => handleFile(e.target.files[0])}
                  />
                </div>
                {loading && (
                  <p className="text-xs text-blue-600 flex items-center gap-1.5">
                    <span className="inline-block animate-spin">⟳</span>
                    Cargando archivo...
                  </p>
                )}
              </div>
            )}

            {/* Tab: BigQuery */}
            {tab === 'bigquery' && (
              <form onSubmit={handleBqSubmit} className="space-y-3">
                <p className="text-xs text-gray-500">
                  Conectate a una tabla de BigQuery con tu service account.
                </p>
                {[
                  { key: 'project', label: 'Proyecto ID', placeholder: 'mi-proyecto-gcp' },
                  { key: 'dataset', label: 'Dataset', placeholder: 'mi_dataset' },
                  { key: 'table', label: 'Tabla', placeholder: 'mi_tabla' },
                ].map(({ key, label, placeholder }) => (
                  <div key={key}>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      {label}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={placeholder}
                      value={bq[key]}
                      onChange={(e) =>
                        setBq((p) => ({ ...p, [key]: e.target.value }))
                      }
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100"
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Service Account (JSON)
                  </label>
                  <textarea
                    required
                    rows={6}
                    placeholder={'{\n  "type": "service_account",\n  ...\n}'}
                    value={bq.sa}
                    onChange={(e) =>
                      setBq((p) => ({ ...p, sa: e.target.value }))
                    }
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-600 text-white py-2 rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {loading ? '⟳ Conectando...' : 'Conectar a BigQuery'}
                </button>
              </form>
            )}
          </div>
        </>
      ) : (
        /* Datos conectados */
        <div className="p-4 flex-1 flex flex-col gap-4 overflow-y-auto">
          {/* Badge de éxito */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center text-white text-xs">
                ✓
              </span>
              <span className="text-sm font-medium text-emerald-800">
                Datos conectados
              </span>
            </div>
            <p className="text-xs text-gray-700 font-medium truncate">
              {dataInfo.filename || dataInfo.table}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {dataInfo.row_count?.toLocaleString()} filas
            </p>
            <p className="text-xs text-gray-500">
              {modeLabel(dataInfo.mode)}
            </p>
          </div>

          {/* Esquema */}
          <details>
            <summary className="text-xs font-medium text-gray-500 cursor-pointer hover:text-gray-700 select-none">
              Ver esquema ▾
            </summary>
            <pre className="mt-2 bg-gray-50 border border-gray-100 rounded-lg p-3 text-xs overflow-auto max-h-64 whitespace-pre-wrap text-gray-600 leading-relaxed">
              {dataInfo.schema}
            </pre>
          </details>

          {/* Cambiar datos */}
          <div className="mt-auto">
            <button
              onClick={onReset}
              className="w-full text-xs text-gray-500 hover:text-gray-800 border border-gray-200 rounded-lg py-2 px-3 transition-colors hover:bg-gray-50"
            >
              ↩ Cambiar fuente de datos
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
