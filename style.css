:root {
  --bg: #0d1117;
  --panel: #161b22;
  --panel-2: #21262d;
  --text: #e6edf3;
  --muted: #8b949e;
  --accent: #2f81f7;
  --ok: #3fb950;
  --err: #f85149;
  --border: #30363d;
}

* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif;
  background: var(--bg);
  color: var(--text);
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

header {
  background: var(--panel);
  border-bottom: 1px solid var(--border);
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 0.95rem; }

.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--panel-2);
  border: 1px solid var(--border);
}

.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
.dot.ok { background: var(--ok); }
.dot.err { background: var(--err); }

.btn {
  background: var(--panel-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 0.82rem;
  cursor: pointer;
}
.btn:hover { border-color: var(--accent); }
.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.danger { color: var(--err); border-color: rgba(248,81,73,0.4); }

.settings-drawer {
  background: var(--panel);
  border-bottom: 1px solid var(--border);
  padding: 12px 14px;
  display: none;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
}
.settings-drawer.open { display: grid; }

.field { display: flex; flex-direction: column; gap: 4px; }
.field label { font-size: 0.75rem; color: var(--muted); }
.field input, .field select {
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 7px 10px;
  font-size: 0.88rem;
}

.workspace { flex: 1; display: flex; min-height: 0; overflow: hidden; }
.chat-pane { flex: 1; display: flex; flex-direction: column; min-width: 0; border-left: 1px solid var(--border); }
.artifact-pane { width: 48%; background: var(--panel); display: none; flex-direction: column; min-width: 320px; }
.artifact-pane.open { display: flex; }

.artifact-header {
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.85rem;
  font-weight: 600;
}

.artifact-frame { flex: 1; width: 100%; border: none; background: #ffffff; }
.artifact-mermaid-box {
  flex: 1;
  padding: 16px;
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg);
  direction: ltr;
}

#messages {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.msg {
  max-width: 88%;
  padding: 12px 15px;
  border-radius: 14px;
  line-height: 1.7;
  font-size: 0.94rem;
  word-wrap: break-word;
}
.msg.user { align-self: flex-start; background: var(--accent); color: #fff; border-bottom-right-radius: 4px; }
.msg.assistant { align-self: stretch; max-width: 100%; background: var(--panel); border: 1px solid var(--border); }
.msg pre {
  background: #010409;
  padding: 10px;
  border-radius: 8px;
  overflow-x: auto;
  direction: ltr;
  text-align: left;
  margin: 8px 0;
  font-size: 0.83rem;
  border: 1px solid var(--border);
}

.vault-bar {
  padding: 6px 14px;
  background: var(--panel);
  border-top: 1px solid var(--border);
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  align-items: center;
  font-size: 0.78rem;
}

.file-chip {
  background: var(--panel-2);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 3px 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.file-chip button { background: none; border: none; color: var(--muted); cursor: pointer; }

footer {
  padding: 10px 14px;
  background: var(--bg);
  border-top: 1px solid var(--border);
  display: flex;
  gap: 8px;
  align-items: flex-end;
}

textarea {
  flex: 1;
  background: var(--panel);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 0.95rem;
  font-family: inherit;
  resize: none;
  min-height: 42px;
  max-height: 130px;
  outline: none;
}
textarea:focus { border-color: var(--accent); }

@media (max-width: 820px) {
  .workspace { flex-direction: column; }
  .artifact-pane { width: 100%; height: 50%; border-top: 2px solid var(--accent); }
}
