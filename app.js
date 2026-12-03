if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

if (window.mermaid) {
  mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "loose" });
}

const STORAGE_KEY = "hybrid_ai_pwa_v4";
const ENGINE_MODELS = {
  gemini: [
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2.0-flash"
  ],
  groq: [
    "llama-3.1-8b-instant",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b"
  ],
  openrouter: [
    "openrouter/free",
    "deepseek/deepseek-r1-0528:free",
    "qwen/qwen3-32b",
    "google/gemma-3-27b-it:free"
  ],
  ollama: [
    "qwen2.5:1.5b",
    "qwen2.5:3b",
    "qwen2.5:7b",
    "deepseek-r1:1.5b"
  ]
};


let abortController = null;
let activeVaultFiles = [];
let currentArtifactCode = "";
let currentArtifactType = "html";

let state = {
  engine: "gemini",
  model: "gemini-2.5-flash",
  apiUrl: "",
  accessKey: "",
  extKey: "",
  theme: "dark",
  webSearch: false,
  chats: [],
  activeChatId: null
};

const el = {
  sidebar: document.getElementById("sidebar"),
  menuBtn: document.getElementById("menu-btn"),
  chatSearch: document.getElementById("chat-search"),
  newChatBtn: document.getElementById("new-chat-btn"),
  exportJsonBtn: document.getElementById("export-json-btn"),
  exportMdBtn: document.getElementById("export-md-btn"),
  shutdownBtn: document.getElementById("shutdown-btn"),
  clearAllBtn: document.getElementById("clear-all-btn"),
  chatList: document.getElementById("chat-list"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  checkHealthBtn: document.getElementById("check-health-btn"),
  toggleArtifactBtn: document.getElementById("toggle-artifact-btn"),
  themeToggleBtn: document.getElementById("theme-toggle-btn"),
  toggleSettingsBtn: document.getElementById("toggle-settings-btn"),
  settingsBar: document.getElementById("settings-bar"),
  engineSelect: document.getElementById("engine-select"),
  modelSelect: document.getElementById("model-select"),
  apiUrlInput: document.getElementById("api-url-input"),
  accessKeyInput: document.getElementById("access-key-input"),
  extKeyInput: document.getElementById("ext-key-input"),
  messages: document.getElementById("messages"),
  attachmentsBar: document.getElementById("attachments-bar"),
  vaultModal: document.getElementById("vault-modal"),
  closeVaultBtn: document.getElementById("close-vault-btn"),
  vaultList: document.getElementById("vault-list"),
  openVaultBtn: document.getElementById("open-vault-btn"),
  plusBtn: document.getElementById("plus-btn"),
  plusMenu: document.getElementById("plus-menu"),
  attachMenuBtn: document.getElementById("attach-menu-btn"),
  webToggleBtn: document.getElementById("web-toggle-btn"),
  webBadge: document.getElementById("web-badge"),
  fileInput: document.getElementById("file-input"),
  promptInput: document.getElementById("prompt-input"),
  micBtn: document.getElementById("mic-btn"),
  stopBtn: document.getElementById("stop-btn"),
  sendBtn: document.getElementById("send-btn"),
  artifactSection: document.getElementById("artifact-section"),
  artifactTitle: document.getElementById("artifact-title"),
  downloadArtifactBtn: document.getElementById("download-artifact-btn"),
  closeArtifactBtn: document.getElementById("close-artifact-btn"),
  artifactFrame: document.getElementById("artifact-frame"),
  artifactMermaid: document.getElementById("artifact-mermaid")
};

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function populateModels(engine, installedList = []) {
  const list = engine === "ollama" && installedList.length ? installedList : (ENGINE_MODELS[engine] || []);
  el.modelSelect.innerHTML = list.map(m => `<option value="${m}">${m}</option>`).join("");
  if (list.includes(state.model)) el.modelSelect.value = state.model;
  else if (list.length) { state.model = list[0]; el.modelSelect.value = list[0]; }
}

function readSettings() {
  state.engine = el.engineSelect.value;
  state.model = el.modelSelect.value;
  state.apiUrl = (el.apiUrlInput.value || "").trim().replace(/\/+$/, "");
  el.apiUrlInput.value = state.apiUrl;
  state.accessKey = (el.accessKeyInput.value || "").trim();
  state.extKey = (el.extKeyInput.value || "").trim();
  saveState();
}

function getHeaders() {
  const h = { "Content-Type": "application/json" };
  if (state.accessKey) h["X-Access-Key"] = state.accessKey;
  return h;
}

function getActiveChat() {
  return state.chats.find(c => c.id === state.activeChatId);
}

function createNewChat() {
  const chat = { id: "c_" + Date.now(), title: "محادثة جديدة", messages: [] };
  state.chats.unshift(chat);
  state.activeChatId = chat.id;
  saveState();
  renderChatList();
  renderMessages();
}

function renderChatList() {
  const q = (el.chatSearch.value || "").toLowerCase();
  el.chatList.innerHTML = "";
  state.chats.filter(c => c.title.toLowerCase().includes(q)).forEach(chat => {
    const div = document.createElement("div");
    div.className = "chat-item" + (chat.id === state.activeChatId ? " active" : "");
    div.onclick = () => {
      state.activeChatId = chat.id;
      saveState(); renderChatList(); renderMessages();
      el.sidebar.classList.remove("open");
    };
    div.innerHTML = `<span class="chat-title">${chat.title}</span><button class="del-btn" type="button">✕</button>`;
    div.querySelector(".del-btn").onclick = (e) => {
      e.stopPropagation();
      state.chats = state.chats.filter(x => x.id !== chat.id);
      if (!state.chats.length) return createNewChat();
      if (state.activeChatId === chat.id) state.activeChatId = state.chats[0].id;
      saveState(); renderChatList(); renderMessages();
    };
    el.chatList.appendChild(div);
  });
}
function formatMarkdown(text) {
  let s = (text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  s = s.replace(/<think>([\s\S]*?)<\/think>/g, '<details style="opacity:0.75;margin-bottom:8px;border:1px solid var(--border);padding:6px;border-radius:8px;"><summary>💭 عملية التفكير (DeepSeek-R1)</summary><div style="margin-top:6px;white-space:pre-wrap;">$1</div></details>');
  s = s.replace(/```(\w*)\n([\s\(\S\)]*?)```/g, '<pre><code>$2</code></pre>');
  s = s.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  return s.replace(/\n/g, "<br>");
}

function renderMath(target) {
  if (window.renderMathInElement && target) {
    try {
      renderMathInElement(target, {
        delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }],
        throwOnError: false
      });
    } catch {}
  }
}

function renderMessages() {
  const chat = getActiveChat();
  el.messages.innerHTML = "";
  if (!chat || !chat.messages.length) {
    el.messages.innerHTML = `<div class="msg assistant">أهلاً بك! اختر محركك المفضل من ⚙️ الإعدادات (<b>Gemini</b>، <b>Groq</b>، <b>OpenRouter</b>، أو <b>Colab CPU</b>) واضغط «فحص».<br>يمكنك رفع ملفات PDF/صور أو الاختيار من ملفاتك المحفوظة في الخزنة عبر زر <b>+</b>.</div>`;
    return;
  }
  chat.messages.forEach((m, idx) => {
    const div = document.createElement("div");
    div.className = "msg " + m.role;
    div.innerHTML = formatMarkdown(m.content);
    if (m.role === "assistant") {
      const regen = idx === chat.messages.length - 1 ? `<button class="mini-btn" type="button" onclick="regenerateLast()">↻ إعادة</button>` : "";
      div.innerHTML += `<div class="msg-actions"><button class="mini-btn" type="button" onclick="speakMsg(${idx}, this)">🔊</button><button class="mini-btn" type="button" onclick="copyMsg(${idx})">نسخ</button><button class="mini-btn" type="button" onclick="openArtifactFromMsg(${idx})">📊 Artifact</button>${regen}</div>`;
    }
    renderMath(div);
    el.messages.appendChild(div);
  });
 const isNearBottom = el.messages.scrollHeight - el.messages.scrollTop - el.messages.clientHeight < 140;
if (isNearBottom) el.messages.scrollTop = el.messages.scrollHeight;

}

window.copyMsg = (idx) => {
  const m = getActiveChat()?.messages[idx];
  if (m) navigator.clipboard.writeText(m.content);
};

window.speakMsg = (idx, btn) => {
  if (!("speechSynthesis" in window)) return;
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); btn.textContent = "🔊"; return; }
  const m = getActiveChat()?.messages[idx];
  if (!m) return;
  const clean = m.content.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```[\s\(\S\)]*?```/g, "").slice(0, 2000);
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = "ar-SA";
  u.onend = () => btn.textContent = "🔊";
  btn.textContent = "⏹";
  speechSynthesis.speak(u);
};

window.openArtifactFromMsg = (idx) => {
  const m = getActiveChat()?.messages[idx];
  if (m) extractAndRenderArtifact(m.content);
};

window.regenerateLast = async () => {
  const chat = getActiveChat();
  if (!chat || chat.messages.length < 2) return;
  const prevUser = chat.messages[chat.messages.length - 2];
  if (prevUser.role !== "user") return;
  chat.messages.splice(chat.messages.length - 2, 2);
  el.promptInput.value = prevUser.content;
  await sendMessage();
};

async function extractAndRenderArtifact(fullText) {
  const htmlMatch = fullText.match(/```html\s*([\s\(\S\)]*?)```/i);
  const mermaidMatch = fullText.match(/```mermaid\s*([\s\(\S\)]*?)```/i);
  if (htmlMatch && htmlMatch[1].trim()) {
    currentArtifactType = "html";
    currentArtifactCode = htmlMatch[1].trim();
    el.artifactTitle.textContent = "✨ تطبيق / رسم تفاعلي";
    el.artifactMermaid.style.display = "none";
    el.artifactFrame.style.display = "block";
    el.artifactFrame.srcdoc = currentArtifactCode;
    el.artifactSection.classList.add("open");
  } else if (mermaidMatch && mermaidMatch[1].trim()) {
    currentArtifactType = "mermaid";
    currentArtifactCode = mermaidMatch[1].trim();
    el.artifactTitle.textContent = "📊 مخطط توضيحي";
    el.artifactFrame.style.display = "none";
    el.artifactMermaid.style.display = "flex";
    el.artifactSection.classList.add("open");
    try {
      const { svg } = await mermaid.render("m_" + Date.now(), currentArtifactCode);
      el.artifactMermaid.innerHTML = svg;
    } catch { el.artifactMermaid.innerHTML = `<pre>${currentArtifactCode}</pre>`; }
  }
}

function renderVaultChips() {
  el.attachmentsBar.innerHTML = "";
  if (!activeVaultFiles.length) { el.attachmentsBar.classList.remove("has-items"); return; }
  el.attachmentsBar.classList.add("has-items");
  activeVaultFiles.forEach((f, idx) => {
    const chip = document.createElement("div");
    chip.className = "att-chip";
    chip.innerHTML = `<span>📄 ${f.name}</span><button type="button" onclick="removeVaultFile(${idx})">✕</button>`;
    el.attachmentsBar.appendChild(chip);
  });
}
window.removeVaultFile = (idx) => { activeVaultFiles.splice(idx, 1); renderVaultChips(); };
async function checkHealth(silent = false) {
  readSettings();
  if (!state.apiUrl) { if (!silent) alert("أدخل رابط خادم Colab أولاً."); return; }
  el.statusText.textContent = "فحص...";
  try {
    const res = await fetch(state.apiUrl + "/health");
    if (!res.ok) throw new Error();
    el.statusDot.className = "dot ok";
    el.statusText.textContent = "متصل";
    el.settingsBar.classList.remove("open");

    if (state.engine === "ollama") {
      const tRes = await fetch(state.apiUrl + "/api/tags", { headers: getHeaders() });
      if (tRes.ok) {
        const data = await tRes.json();
        if (data.models?.length) populateModels("ollama", data.models.map(m => m.name));
      }
    }
  } catch {
    el.statusDot.className = "dot err";
    el.statusText.textContent = "غير متصل";
  }
}

el.openVaultBtn.onclick = async () => {
  el.plusMenu.classList.remove("open");
  readSettings();
  if (!state.apiUrl) return alert("أدخل رابط الخادم أولاً.");
  el.vaultList.innerHTML = "جاري الجلب...";
  el.vaultModal.classList.add("open");
  try {
    const res = await fetch(state.apiUrl + "/vault/files", { headers: getHeaders() });
    if (!res.ok) throw new Error();
    const data = await res.json();
    el.vaultList.innerHTML = "";
    if (!data.files?.length) { el.vaultList.textContent = "لا توجد ملفات محفوظة بعد."; return; }
    data.files.forEach(f => {
      const item = document.createElement("div");
      item.className = "vault-item";
      item.innerHTML = `<span>📄 ${f.name}</span><span style="color:var(--accent);">+ إضافة</span>`;
      item.onclick = () => {
        if (!activeVaultFiles.some(x => x.hash === f.hash)) { activeVaultFiles.push(f); renderVaultChips(); }
        el.vaultModal.classList.remove("open");
      };
      el.vaultList.appendChild(item);
    });
  } catch { el.vaultList.textContent = "تعذر جلب الملفات. تأكد من مفتاح الوصول."; }
};
el.closeVaultBtn.onclick = () => el.vaultModal.classList.remove("open");

el.fileInput.onchange = async (e) => {
  readSettings();
  if (!state.apiUrl) return alert("أدخل رابط الخادم ومفتاح الوصول أولاً.");
  for (const file of Array.from(e.target.files || [])) {
    el.statusText.textContent = `⏳ ${file.name}`;
    const b64 = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result.split(",")[1]); rd.readAsDataURL(file); });
    try {
      const res = await fetch(state.apiUrl + "/vault/ingest", { method: "POST", headers: getHeaders(), body: JSON.stringify({ name: file.name, base64: b64 }) });
      if (!res.ok) throw new Error();
      const info = await res.json();
      if (info.hash && !activeVaultFiles.some(x => x.hash === info.hash)) { activeVaultFiles.push({ hash: info.hash, name: info.name }); renderVaultChips(); }
    } catch { alert("فشل رفع: " + file.name); }
    el.statusText.textContent = "متصل";
  }
  el.fileInput.value = "";
};

async function sendMessage() {
  const prompt = el.promptInput.value.trim();
  if (!prompt) return;
  readSettings();
  if (!state.apiUrl) return alert("أدخل رابط الخادم في الإعدادات أولاً.");

  const chat = getActiveChat();
  if (!chat.messages.length) chat.title = prompt.slice(0, 28);
  chat.messages.push({ role: "user", content: prompt });
  el.promptInput.value = "";
  el.promptInput.style.height = "36px";
  renderChatList();
  renderMessages();

  const assistantMsg = { role: "assistant", content: "" };
  chat.messages.push(assistantMsg);
  const liveDiv = document.createElement("div");
  liveDiv.className = "msg assistant";
  liveDiv.textContent = "⚡ جاري التوليد...";
  el.messages.appendChild(liveDiv);

  el.sendBtn.style.display = "none";
  el.stopBtn.style.display = "inline-flex";
  abortController = new AbortController();

  try {
    const res = await fetch(state.apiUrl + "/api/lean-chat", {
      method: "POST", headers: getHeaders(), signal: abortController.signal,
      body: JSON.stringify({
        prompt, session_id: chat.id, engine: state.engine, model: state.model,
        ext_key: state.extKey, file_hashes: activeVaultFiles.map(f => f.hash), web_search: state.webSearch
      })
    });
    if (!res.ok) throw new Error("HTTP " + res.status);

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const ln of lines) {
        if (!ln.trim()) continue;
        try {
          const j = JSON.parse(ln);
          if (j.message?.content) {
            assistantMsg.content += j.message.content;
            liveDiv.innerHTML = formatMarkdown(assistantMsg.content);
            el.messages.scrollTop = el.messages.scrollHeight;
          }
        } catch {}
      }
    }
    await extractAndRenderArtifact(assistantMsg.content);
  } catch (err) {
    assistantMsg.content = err.name === "AbortError" ? "[تم الإيقاف]" : "خطأ: " + err.message;
  } finally {
    saveState();
    el.sendBtn.style.display = "inline-flex";
    el.stopBtn.style.display = "none";
    abortController = null;
    renderMessages();
  }
}

el.engineSelect.onchange = () => { populateModels(el.engineSelect.value); readSettings(); };
el.modelSelect.onchange = readSettings;
el.checkHealthBtn.onclick = () => checkHealth(false);
el.newChatBtn.onclick = createNewChat;
el.clearAllBtn.onclick = () => { if (confirm("مسح كل المحادثات؟")) { state.chats = []; createNewChat(); } };
el.toggleSettingsBtn.onclick = () => el.settingsBar.classList.toggle("open");
el.toggleArtifactBtn.onclick = () => el.artifactSection.classList.toggle("open");
el.closeArtifactBtn.onclick = () => el.artifactSection.classList.remove("open");
el.downloadArtifactBtn.onclick = () => {
  if (!currentArtifactCode) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([currentArtifactCode], { type: "text/plain;charset=utf-8" }));
  a.download = `artifact_${Date.now()}.${currentArtifactType === "html" ? "html" : "mmd"}`;
  a.click();
};
el.exportJsonBtn.onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state.chats, null, 2)], { type: "application/json" }));
  a.download = `chats_${Date.now()}.json`; a.click();
};
el.exportMdBtn.onclick = () => {
  const c = getActiveChat(); if (!c) return;
  const md = c.messages.map(m => `### ${m.role === "user" ? "أنت" : "المساعد"}\n${m.content}`).join("\n\n---\n\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  a.download = `${c.title}.md`; a.click();
};
el.shutdownBtn.onclick = async () => {
  readSettings();
  if (!state.apiUrl || !confirm("إيقاف خادم Colab الآن؟")) return;
  await fetch(state.apiUrl + "/admin/shutdown", { method: "POST", headers: getHeaders() }).catch(() => {});
  el.statusDot.className = "dot err"; el.statusText.textContent = "تم الإيقاف";
};
el.themeToggleBtn.onclick = () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", state.theme); saveState();
};
el.menuBtn.onclick = (e) => { e.stopPropagation(); el.sidebar.classList.toggle("open"); };
el.plusBtn.onclick = (e) => { e.stopPropagation(); el.plusMenu.classList.toggle("open"); };
el.attachMenuBtn.onclick = () => { el.plusMenu.classList.remove("open"); el.fileInput.click(); };
el.webToggleBtn.onclick = () => {
  state.webSearch = !state.webSearch;
  el.webBadge.textContent = state.webSearch ? "مفعّل" : "متوقف";
  saveState(); el.plusMenu.classList.remove("open");
};
document.addEventListener("click", (e) => {
  if (!el.plusMenu.contains(e.target) && e.target !== el.plusBtn) el.plusMenu.classList.remove("open");
  if (!el.sidebar.contains(e.target) && e.target !== el.menuBtn) el.sidebar.classList.remove("open");
});
el.sendBtn.onclick = sendMessage;
el.stopBtn.onclick = () => abortController && abortController.abort();
el.promptInput.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
el.promptInput.addEventListener("input", () => {
  el.promptInput.style.height = "36px";
  el.promptInput.style.height = Math.min(el.promptInput.scrollHeight, 130) + "px";
  el.sendBtn.classList.toggle("ready", el.promptInput.value.trim().length > 0);
});
el.chatSearch.oninput = renderChatList;

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
  const rec = new SpeechRec(); rec.lang = "ar-SA";
  rec.onstart = () => el.micBtn.classList.add("recording");
  rec.onend = () => el.micBtn.classList.remove("recording");
  rec.onresult = e => { el.promptInput.value += " " + e.results[0][0].transcript; el.promptInput.dispatchEvent(new Event("input")); };
  el.micBtn.onclick = () => rec.start();
} else el.micBtn.style.display = "none";

(async function init() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) { try { state = Object.assign(state, JSON.parse(saved)); } catch {} }
  try {
    const cfgRes = await fetch("./config.json?t=" + Date.now(), { cache: "no-store" });
    if (cfgRes.ok) {
      const cfg = await cfgRes.json();
      if (cfg?.apiUrl?.trim()) state.apiUrl = cfg.apiUrl.trim().replace(/\/+$/, "");
    }
  } catch {}
  document.documentElement.setAttribute("data-theme", state.theme || "dark");
  el.engineSelect.value = state.engine;
  populateModels(state.engine);
  el.apiUrlInput.value = state.apiUrl;
  el.accessKeyInput.value = state.accessKey;
  el.extKeyInput.value = state.extKey;
  el.webBadge.textContent = state.webSearch ? "مفعّل" : "متوقف";
  if (!state.chats.length) createNewChat(); else { renderChatList(); renderMessages(); }
  if (state.apiUrl && state.accessKey) checkHealth(true);
})();


