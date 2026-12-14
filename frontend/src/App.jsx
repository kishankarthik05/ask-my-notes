import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";
import GlowCursor from "./GlowCursor";
import Voice from "./Voice";

const API = "http://localhost:8000";
const STORAGE_KEY = "ask-my-notes-chats";

function showSources(sources) {
  const names = sources.map((s) => `${s.source} p.${s.page}`);
  return [...new Set(names)].join(" · ");
}

function loadChats() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function App() {
  const [conversations, setConversations] = useState(loadChats);
  const [activeChatId, setActiveChatId] = useState(
    () => loadChats()[0]?.id || null
  );

  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [agentMode, setAgentMode] = useState(false);
  const [documents, setDocuments] = useState([]);

  const messages =
    conversations.find((chat) => chat.id === activeChatId)?.messages || [];

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  }, [conversations]);

  function addMessage(msg) {
    const chatId = activeChatId || crypto.randomUUID();

    if (!activeChatId) {
      setActiveChatId(chatId);
    }

    setConversations((old) => {
      const existing = old.find((chat) => chat.id === chatId);

      if (existing) {
        return old.map((chat) =>
          chat.id === chatId
            ? { ...chat, messages: [...chat.messages, msg] }
            : chat
        );
      }

      const title =
        msg.role === "user"
          ? msg.text.slice(0, 38)
          : "New conversation";

      return [
        {
          id: chatId,
          title,
          messages: [msg],
          updatedAt: Date.now(),
        },
        ...old,
      ];
    });

    setConversations((old) =>
      old.map((chat) =>
        chat.id === chatId
          ? { ...chat, updatedAt: Date.now() }
          : chat
      ).sort((a, b) => b.updatedAt - a.updatedAt)
    );
  }

  function newChat() {
    setActiveChatId(null);
    setQuestion("");
  }

  function deleteChat(id) {
    setConversations((old) => old.filter((chat) => chat.id !== id));

    if (activeChatId === id) {
      const remaining = conversations.filter((chat) => chat.id !== id);
      setActiveChatId(remaining[0]?.id || null);
    }
  }

  async function askQuestion() {
    if (!question.trim() || loading) return;

    const myQuestion = question;
    addMessage({ role: "user", text: myQuestion });
    setQuestion("");
    setLoading(true);

    try {
      const res = await fetch(`${API}/${agentMode ? "agent" : "ask"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: myQuestion }),
      });

      if (!res.ok) throw new Error("Server error");

      const data = await res.json();

      addMessage({
        role: "bot",
        text: data.answer,
        sources: data.sources,
        steps: data.steps,
      });
    } catch {
      addMessage({
        role: "bot",
        text: "Unable to connect. Please check whether the backend is running.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function uploadPdf(e) {
    const file = e.target.files[0];
    if (!file) return;

    const form = new FormData();
    form.append("file", file);
    setLoading(true);

    try {
      const res = await fetch(`${API}/upload`, {
        method: "POST",
        body: form,
      });

      if (!res.ok) throw new Error("Upload error");

      const data = await res.json();
      setDocuments((old) => [...new Set([...old, file.name])]);
      addMessage({ role: "bot", text: data.message });
    } catch {
      addMessage({
        role: "bot",
        text: "PDF upload failed. Please try again.",
      });
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="workspace">
      <GlowCursor />
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">✦</div>
          <div>
            <h2>Ask My Notes</h2>
            <span>AI STUDY WORKSPACE</span>
          </div>
        </div>

        <button className="new-chat" onClick={newChat}>
          <span>＋</span> New Chat
        </button>

        <div className="sidebar-section">
          <span className="section-label">WORKSPACE</span>
          <div className="sidebar-link active">
            <span>◈</span> Chat Assistant
          </div>
          <div className="sidebar-link">
            <span>▤</span> My Documents
            <span className="item-count">{documents.length}</span>
          </div>
        </div>

        <div className="sidebar-section history-section">
          <span className="section-label">RECENT CHATS</span>

          {conversations.length === 0 ? (
            <p className="empty-docs">Your conversations will appear here.</p>
          ) : (
            conversations.map((chat) => (
              <div
                className={`history-item ${activeChatId === chat.id ? "selected" : ""}`}
                key={chat.id}
              >
                <button
                  className="history-title"
                  onClick={() => {
                    setActiveChatId(chat.id);
                    setQuestion("");
                  }}
                  title={chat.title}
                >
                  <span>◷</span>
                  <span className="history-text">{chat.title}</span>
                </button>
                <button
                  className="delete-chat"
                  onClick={() => deleteChat(chat.id)}
                  title="Delete conversation"
                  aria-label="Delete conversation"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>

        <div className="sidebar-section document-section">
          <span className="section-label">UPLOADED DOCUMENTS</span>
          {documents.length === 0 ? (
            <p className="empty-docs">Your uploaded PDFs will appear here.</p>
          ) : (
            documents.map((doc, i) => (
              <div className="document-item" key={`${doc}-${i}`}>
                <span>▤</span>
                <span className="document-name" title={doc}>{doc}</span>
              </div>
            ))
          )}
        </div>

        <div className="sidebar-bottom">
          <div className="profile-icon">AI</div>
          <div>
            <strong>Study Workspace</strong>
            <span>Personal assistant</span>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div>
            <span className="topbar-label">YOUR WORKSPACE</span>
            <h3>AI Chat Assistant</h3>
          </div>

          <label className={`mode-switch ${agentMode ? "enabled" : ""}`}>
            <input
              type="checkbox"
              checked={agentMode}
              onChange={(e) => setAgentMode(e.target.checked)}
            />
            <span className="switch-track"></span>
            <span>Agent Mode</span>
            <span className="mode-status">{agentMode ? "ON" : "OFF"}</span>
          </label>
          <Voice onResponse={(text) => addMessage({ role: "bot", text })} />
        </header>

        <section className="chat-area">
          {messages.length === 0 && (
            <div className="welcome">
              <div className="ai-orb"><span>✦</span></div>
              <span className="welcome-tag">YOUR PERSONAL AI STUDY PARTNER</span>
              <h1>What would you like<br />to <span>learn today?</span></h1>
              <p>
                Ask questions about your notes, explore concepts,<br />
                and let AI help you study smarter.
              </p>

              <div className="suggestions">
                <button onClick={() => setQuestion("Summarize my uploaded notes")}>
                  <span>▤</span>
                  <strong>Summarize notes</strong>
                  <small>Get the key concepts</small>
                </button>
                <button onClick={() => setQuestion("Explain an important topic from my notes")}>
                  <span>✧</span>
                  <strong>Explain a topic</strong>
                  <small>Understand difficult concepts</small>
                </button>
                <button onClick={() => setQuestion("Create revision questions from my notes")}>
                  <span>◈</span>
                  <strong>Revision help</strong>
                  <small>Prepare for your exams</small>
                </button>
              </div>
            </div>
          )}

          <div className="messages">
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                <div className="message-avatar">
                  {m.role === "user" ? "Y" : "✦"}
                </div>
                <div className="message-content">
                  <span className="message-author">
                    {m.role === "user" ? "You" : "Study Assistant"}
                  </span>
                  <div className="markdown-content">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {m.text}
                    </ReactMarkdown>
                  </div>

                  {m.role === "bot" && (
                    <button
                      className="copy-response"
                      onClick={() => navigator.clipboard.writeText(m.text)}
                      title="Copy response"
                    >
                      <span>?</span> Copy response
                    </button>
                  )}
                  {m.sources && (
                    <small className="message-meta">
                      ▤ Sources: {showSources(m.sources)}
                    </small>
                  )}
                  {m.steps && m.steps.length > 0 && (
                    <small className="tool-meta">
                      ⚙ Tools: {m.steps.join(" → ")}
                    </small>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="msg bot">
                <div className="message-avatar">✦</div>
                <div className="message-content">
                  <span className="message-author">Study Assistant</span>
                  <p className="typing">Thinking<span>.</span><span>.</span><span>.</span></p>
                </div>
              </div>
            )}
          </div>
        </section>

        <footer className="composer-area">
          <div className="ask-box">
            <label className="upload">
              <input
                type="file"
                accept=".pdf"
                hidden
                onChange={uploadPdf}
                disabled={loading}
              />
              <span>＋</span> Attach PDF
            </label>

            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && askQuestion()}
              placeholder="Ask anything about your notes..."
              disabled={loading}
            />

            <button onClick={askQuestion} disabled={loading || !question.trim()}>
              ↑
            </button>
          </div>
          <p className="composer-note">
            AI can make mistakes. Verify important information with your notes.
          </p>
        </footer>
      </main>
    </div>
  );
}

export default App;


