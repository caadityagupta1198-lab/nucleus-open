import { useCallback, useEffect, useMemo, useState } from 'react'
import { Send } from 'lucide-react'
import { api } from '../api.js'
import { useToast } from '../context/ToastContext.jsx'
import { formatDateTime } from '../utils/format.js'

export default function ConversationsPage() {
  const { notify } = useToast()
  const [messages, setMessages] = useState([])
  const [selectedParty, setSelectedParty] = useState('')
  const [draft, setDraft] = useState('')

  const load = useCallback(async () => {
    try {
      const list = await api('/api/conversations')
      setMessages(list)
      if (!selectedParty && list[0]) setSelectedParty(list[0].party_name)
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [notify, selectedParty])

  useEffect(() => {
    load()
  }, [load])

  const threads = useMemo(() => {
    const map = new Map()
    for (const m of messages) {
      if (!map.has(m.party_name)) {
        map.set(m.party_name, { party_name: m.party_name, po_id: m.po_id, po_number: m.po_number, items: [] })
      }
      map.get(m.party_name).items.push(m)
    }
    return [...map.values()]
  }, [messages])

  const activeThread = threads.find((t) => t.party_name === selectedParty) || threads[0]

  async function handleSend(e) {
    e.preventDefault()
    if (!draft.trim() || !activeThread) return
    try {
      await api('/api/conversations', {
        method: 'POST',
        body: { po_id: activeThread.po_id, party_name: activeThread.party_name, message: draft },
      })
      setDraft('')
      const updated = await api('/api/conversations')
      setMessages(updated)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Conversations</h1>
          <p>Deal-linked buyer and supplier message threads tied directly to purchase orders.</p>
        </div>
      </div>

      <div className="chat-layout">
        <div className="chat-list">
          {threads.map((t) => {
            const last = t.items[t.items.length - 1]
            return (
              <button
                key={t.party_name}
                type="button"
                className={`chat-thread-btn ${activeThread?.party_name === t.party_name ? 'active' : ''}`}
                onClick={() => setSelectedParty(t.party_name)}
              >
                <div className="cell-primary">{t.party_name}</div>
                {t.po_number && <div className="po-link" style={{ fontSize: 12 }}>{t.po_number}</div>}
                <div className="cell-sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {last?.message}
                </div>
              </button>
            )
          })}
        </div>

        <div className="chat-pane">
          <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)' }}>
            <strong>{activeThread?.party_name || 'Select a thread'}</strong>
            {activeThread?.po_number && <span className="sku-more-pill">{activeThread.po_number}</span>}
          </div>

          <div className="chat-messages">
            {(activeThread?.items || []).map((m) => (
              <div key={m.id} className={`chat-bubble ${m.sender_role}`}>
                <div>{m.message}</div>
                <div className="meta">{m.sender_name} · {formatDateTime(m.created_at)}</div>
              </div>
            ))}
          </div>

          <form className="chat-composer" onSubmit={handleSend}>
            <input
              className="input"
              placeholder="Write a message about dispatch, QC report, or pricing..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">
              <Send size={15} /> Send
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
