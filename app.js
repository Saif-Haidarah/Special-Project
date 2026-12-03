if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

if (window.mermaid) {
  mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "loose" });
}

const STORAGE_KEY = "lean_ai_pwa_v3";
let abortController = null;
let activeVaultFiles = [];
let currentArtifactCode = "";
let currentArtifactType = "html";

let state = {
  provider: "lean",
  apiUrl: "",
  accessKey: "",
  model: "qwen2.5:3b",
  temperature: 0.3,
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
  clearAllBtn: document.getElementById("clear-all-btn"),
  chatList: document.getElementById("chat-list"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  checkHealthBtn: document.getElementById("check-health-btn"),
  toggleArtifactBtn: document.getElementById("toggle-artifact-btn"),
  themeToggleBtn: document.getElementById("theme-toggle-btn"),
  toggleSettingsBtn: document.getElementById("toggle-settings-btn"),
  settingsBar: document.getElementById("settings-bar"),
  providerSelect: document.getElementById("provider-select"),
  apiUrlInput: document.getElementById("api-url-input"),
  accessKeyInput: document.getElementById("access-key-input"),
  modelSelect: document.getElementById("model-select"),
  tempInput: document.getElementById("temp-input"),
  messages: document.getElementById("messages"),
  attachmentsBar: document.getElementById("attachments-bar"),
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

function readSettings() {
  state.provider = el.providerSelect.value;
  state.apiUrl = (el.apiUrlInput.value || "").trim().replace(/\/+$/, "");
  el.apiUrlInput.value = state.apiUrl;
  state.accessKey = (el.accessKeyInput.value || "").trim();
  state.model = el.modelSelect.value;
  state.temperature = parseFloat(el.tempInput.value) || 0.3;
  saveState();
}

function getHeaders(extra = {}) {
  const h = Object.assign({ "Content-Type": "application/json" }, extra);
  if (state.provider === "openai") {
    if (state.accessKey) h["Authorization"] = "Bearer " + state.accessKey;
  } else {
    if (state.accessKey) h["X-Access-Key"] = state.accessKey;
  }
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
      saveState();
      renderChatList();
      renderMessages();
      el.sidebar.classList.remove("open");
    };
    div.innerHTML = `<span class="chat-title">${chat.title}</span><button class="del-btn" type="button">✕</button>`;
    div.querySelector(".del-btn").onclick = (e) => {
      e.stopPropagation();
      state.chats = state.chats.filter(x => x.id !== chat.id);
      if (!state.chats.length) return createNewChat();
      if (state.activeChatId === chat.id) state.activeChatId = state.chats[0].id;
      saveState();
      renderChatList();
      renderMessages();
    };
    el.chatList.appendChild(div);
  });
}
function formatMarkdown(text) {
  let s = (text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  s = s.replace(/```(\w*)\n([\s\(\S\)]*?)```/g, '<pre><code>$2</code></pre>');
  s = s.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  return s.replace(/\n/g, "<br>");
}

function renderMath(target) {
  if (window.renderMathInElement && target) {
    try {
      renderMathInElement(target, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false
      });
    } catch {}
  }
}

function renderMessages() {
  const chat = getActiveChat();
  el.messages.innerHTML = "";
  if (!chat || !chat.messages.length) {
    el.messages.innerHTML = `<div class="msg assistant">أهلاً بك! أدخل <b>رابط النفق</b> و<b>مفتاح الوصول</b> في الإعدادات ثم اضغط «فحص».<br>يمكنك رفع ملفات PDF أو صور ليتم حفظها في الخزنة مرة واحدة، أو طلب رسم تفاعلي ليظهر في لوحة الـ Artifacts.</div>`;
    return;
  }
  chat.messages.forEach((m, idx) => {
    const div = document.createElement("div");
    div.className = "msg " + m.role;
    div.innerHTML = formatMarkdown(m.content);
    if (m.role === "assistant") {
      div.innerHTML += `<div class="msg-actions"><button class="mini-btn" type="button" onclick="copyMsg(${idx})">نسخ</button><button class="mini-btn" type="button" onclick="openArtifactFromMsg(${idx})">📊 عرض Artifact</button></div>`;
    }
    renderMath(div);
    el.messages.appendChild(div);
  });
  el.messages.scrollTop = el.messages.scrollHeight;
}

window.copyMsg = (idx) => {
  const chat = getActiveChat();
  if (chat && chat.messages[idx]) navigator.clipboard.writeText(chat.messages[idx].content);
};

window.openArtifactFromMsg = (idx) => {
  const chat = getActiveChat();
  if (chat && chat.messages[idx]) extractAndRenderArtifact(chat.messages[idx].content);
};

async function extractAndRenderArtifact(fullText) {
  const htmlMatch = fullText.match(/```html\s*([\s\(\S\)]*?)```/i);
  const mermaidMatch = fullText.match(/```mermaid\s*([\s\(\S\)]*?)```/i);

  if (htmlMatch && htmlMatch[1].trim()) {
    currentArtifactType = "html";
    currentArtifactCode = htmlMatch[1].trim();
    el.artifactTitle.textContent = "✨ تطبيق / رسم تفاعلي (HTML)";
    el.artifactMermaid.style.display = "none";
    el.artifactFrame.style.display = "block";
    el.artifactFrame.srcdoc = currentArtifactCode;
    el.artifactSection.classList.add("open");
  } else if (mermaidMatch && mermaidMatch[1].trim()) {
    currentArtifactType = "mermaid";
    currentArtifactCode = mermaidMatch[1].trim();
    el.artifactTitle.textContent = "📊 مخطط توضيحي (Mermaid)";
    el.artifactFrame.style.display = "none";
    el.artifactMermaid.style.display = "flex";
    el.artifactSection.classList.add("open");
    try {
      if (window.mermaid) {
        const { svg } = await mermaid.render("m_" + Date.now(), currentArtifactCode);
        el.artifactMermaid.innerHTML = svg;
      }
    } catch {
      el.artifactMermaid.innerHTML = `<pre>${currentArtifactCode}</pre>`;
    }
  }
}

function renderVaultChips() {
  el.attachmentsBar.innerHTML = "";
  if (!activeVaultFiles.length) {
    el.attachmentsBar.classList.remove("has-items");
    return;
  }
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
  if (!state.apiUrl) {
    if (!silent) alert("أدخل رابط النفق أولاً.");
    return;
  }
  el.statusText.textContent = "جاري الفحص...";
  try {
    const endpoint = state.provider === "openai" ? "/models" : "/health";
    const res = await fetch(state.apiUrl + endpoint, { headers: getHeaders() });
    if (!res.ok) throw new Error();
    el.statusDot.className = "dot ok";
    el.statusText.textContent = "متصل";
    el.settingsBar.classList.remove("open");

    if (state.provider === "lean") {
      const tagsRes = await fetch(state.apiUrl + "/api/tags", { headers: getHeaders() });
      if (tagsRes.ok) {
        const data = await tagsRes.json();
        if (data.models && data.models.length) {
          el.modelSelect.innerHTML = data.models.map(m => `<option value="${m.name}">${m.name}</option>`).join("");
          state.model = el.modelSelect.value;
          saveState();
        }
      }
    }
  } catch {
    el.statusDot.className = "dot err";
    el.statusText.textContent = "تعذر الاتصال";
  }
}

el.fileInput.onchange = async (e) => {
  readSettings();
  if (!state.apiUrl) return alert("أدخل رابط النفق ومفتاح الوصول أولاً.");
  const files = Array.from(e.target.files || []);
  for (const file of files) {
    el.statusText.textContent = `⏳ معالجة ${file.name}...`;
    const b64 = await new Promise(r => {
      const reader = new FileReader();
      reader.onload = () => r(reader.result.split(",")[1]);
      reader.readAsDataURL(file);
    });
    try {
      const res = await fetch(state.apiUrl + "/vault/ingest", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ name: file.name, base64: b64 })
      });
      if (!res.ok) throw new Error();
      const info = await res.json();
      if (info.hash && !activeVaultFiles.some(x => x.hash === info.hash)) {
        activeVaultFiles.push({ hash: info.hash, name: info.name });
      }
      renderVaultChips();
      el.statusText.textContent = "متصل";
    } catch {
      alert("فشل رفع الملف للخزنة. تأكد من مفتاح الوصول.");
      el.statusText.textContent = "متصل";
    }
  }
  el.fileInput.value = "";
};

async function sendMessage() {
  const prompt = el.promptInput.value.trim();
  if (!prompt) return;
  readSettings();
  if (!state.apiUrl) return alert("أدخل رابط النفق في الإعدادات أولاً.");

  const chat = getActiveChat();
  if (!chat.messages.length) chat.title = prompt.slice(0, 30);
  chat.messages.push({ role: "user", content: prompt });
  el.promptInput.value = "";
  el.promptInput.style.height = "36px";
  renderChatList();
  renderMessages();

  const assistantMsg = { role: "assistant", content: "" };
  chat.messages.push(assistantMsg);
  const liveDiv = document.createElement("div");
  liveDiv.className = "msg assistant";
  liveDiv.textContent = "⏳ جاري المعالجة...";
  el.messages.appendChild(liveDiv);

  el.sendBtn.style.display = "none";
  el.stopBtn.style.display = "inline-flex";
  abortController = new AbortController();

  try {
    const isLean = state.provider === "lean";
    const url = state.apiUrl + (isLean ? "/api/lean-chat" : "/chat/completions");
    const payload = isLean
      ? { prompt, model: state.model, file_hashes: activeVaultFiles.map(f => f.hash), web_search: state.webSearch, temperature: state.temperature }
      : { model: state.model, messages: chat.messages.slice(0, -1), temperature: state.temperature, stream: true };

    const res = await fetch(url, {
      method: "POST",
      headers: getHeaders(),
      signal: abortController.signal,
      body: JSON.stringify(payload)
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
      for (const line of lines) {
        const t = line.trim();
        if (!t) continue;
        try {
          if (isLean) {
            const j = JSON.parse(t);
            if (j.message && j.message.content) assistantMsg.content += j.message.content;
          } else if (t.startsWith("data:") && t !== "data: [DONE]") {
            const j = JSON.parse(t.slice(5));
            const delta = j.choices?.[0]?.delta?.content || "";
            assistantMsg.content += delta;
          }
          liveDiv.innerHTML = formatMarkdown(assistantMsg.content);
          el.messages.scrollTop = el.messages.scrollHeight;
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

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
  const rec = new SpeechRec();
  rec.lang = "ar-SA";
  rec.onstart = () => el.micBtn.classList.add("recording");
  rec.onend = () => el.micBtn.classList.remove("recording");
  rec.onresult = (e) => {
    el.promptInput.value += (el.promptInput.value ? " " : "") + e.results[0][0].transcript;
    el.promptInput.dispatchEvent(new Event("input"));
  };
  el.micBtn.onclick = () => rec.start();
} else {
  el.micBtn.style.display = "none";
}

el.checkHealthBtn.onclick = () => checkHealth(false);
el.newChatBtn.onclick = createNewChat;
el.clearAllBtn.onclick = () => { if (confirm("مسح جميع المحادثات؟")) { state.chats = []; createNewChat(); } };
el.toggleSettingsBtn.onclick = () => el.settingsBar.classList.toggle("open");
el.toggleArtifactBtn.onclick = () => el.artifactSection.classList.toggle("open");
el.closeArtifactBtn.onclick = () => el.artifactSection.classList.remove("open");
el.downloadArtifactBtn.onclick = () => {
  if (!currentArtifactCode) return;
  const blob = new Blob([currentArtifactCode], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `artifact_${Date.now()}.${currentArtifactType === "html" ? "html" : "mmd"}`;
  a.click();
};
el.themeToggleBtn.onclick = () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", state.theme);
  saveState();
};
el.menuBtn.onclick = (e) => { e.stopPropagation(); el.sidebar.classList.toggle("open"); };
el.plusBtn.onclick = (e) => { e.stopPropagation(); el.plusMenu.classList.toggle("open"); };
el.attachMenuBtn.onclick = () => { el.plusMenu.classList.remove("open"); el.fileInput.click(); };
el.webToggleBtn.onclick = () => {
  state.webSearch = !state.webSearch;
  el.webBadge.textContent = state.webSearch ? "مفعّل" : "متوقف";
  saveState();
  el.plusMenu.classList.remove("open");
};
document.addEventListener("click", () => {
  el.plusMenu.classList.remove("open");
  el.sidebar.classList.remove("open");
});
el.sendBtn.onclick = sendMessage;
el.stopBtn.onclick = () => abortController && abortController.abort();
el.promptInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
el.promptInput.addEventListener("input", () => {
  el.promptInput.style.height = "36px";
  el.promptInput.style.height = Math.min(el.promptInput.scrollHeight, 140) + "px";
  el.sendBtn.classList.toggle("ready", el.promptInput.value.trim().length > 0);
});
el.chatSearch.oninput = renderChatList;

(async function init() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try { state = Object.assign(state, JSON.parse(saved)); } catch {}
  }

  try {
    const cfgRes = await fetch("./config.json?t=" + Date.now(), { cache: "no-store" });
    if (cfgRes.ok) {
      const cfg = await cfgRes.json();
      if (cfg && cfg.apiUrl && cfg.apiUrl.trim() && state.provider === "lean") {
        state.apiUrl = cfg.apiUrl.trim().replace(/\/+$/, "");
      }
    }
  } catch {}

  document.documentElement.setAttribute("data-theme", state.theme || "dark");
  el.providerSelect.value = state.provider;
  el.apiUrlInput.value = state.apiUrl;
  el.accessKeyInput.value = state.accessKey;
  el.tempInput.value = state.temperature;
  el.webBadge.textContent = state.webSearch ? "مفعّل" : "متوقف";

  if (!state.chats.length) createNewChat();
  else { renderChatList(); renderMessages(); }

  if (state.apiUrl && state.accessKey) {
    checkHealth(true);
  }
})();


