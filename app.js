if (window.mermaid) {
  mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "loose" });
}

const el = {
  apiUrl: document.getElementById("api-url"),
  accessKey: document.getElementById("access-key"),
  modelSelect: document.getElementById("model-select"),
  webSearch: document.getElementById("web-search-chk"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  healthBtn: document.getElementById("health-btn"),
  settingsDrawer: document.getElementById("settings-drawer"),
  toggleSettingsBtn: document.getElementById("toggle-settings-btn"),
  messages: document.getElementById("messages"),
  promptInput: document.getElementById("prompt-input"),
  sendBtn: document.getElementById("send-btn"),
  uploadBtn: document.getElementById("upload-btn"),
  fileInput: document.getElementById("file-input"),
  vaultBar: document.getElementById("vault-bar"),
  vaultStatus: document.getElementById("vault-status"),
  artifactPane: document.getElementById("artifact-pane"),
  toggleArtifactBtn: document.getElementById("toggle-artifact-btn"),
  closeArtifactBtn: document.getElementById("close-artifact-btn"),
  downloadArtifactBtn: document.getElementById("download-artifact-btn"),
  artifactFrame: document.getElementById("artifact-frame"),
  artifactMermaid: document.getElementById("artifact-mermaid"),
  artifactTitle: document.getElementById("artifact-title")
};

let activeFiles = [];
let currentArtifactCode = "";
let currentArtifactType = "html";

el.apiUrl.value = localStorage.getItem("lean_api_url") || "";
el.accessKey.value = localStorage.getItem("lean_access_key") || "";

function saveConfig() {
  const url = el.apiUrl.value.trim().replace(/\/+$/, "");
  el.apiUrl.value = url;
  localStorage.setItem("lean_api_url", url);
  localStorage.setItem("lean_access_key", el.accessKey.value.trim());
}

function getHeaders(extra = {}) {
  return Object.assign({
    "Content-Type": "application/json",
    "X-Access-Key": el.accessKey.value.trim()
  }, extra);
}

el.toggleSettingsBtn.onclick = () => el.settingsDrawer.classList.toggle("open");
el.toggleArtifactBtn.onclick = () => el.artifactPane.classList.toggle("open");
el.closeArtifactBtn.onclick = () => el.artifactPane.classList.remove("open");

async function checkConnection() {
  saveConfig();
  const base = el.apiUrl.value;
  if (!base) return alert("أدخل رابط النفق أولاً.");
  el.statusText.textContent = "جاري الفحص...";
  try {
    const res = await fetch(base + "/health");
    if (!res.ok) throw new Error();
    const data = await res.json();
    el.statusDot.className = "dot ok";
    el.statusText.textContent = "متصل (" + (data.model || "جاهز") + ")";
    el.settingsDrawer.classList.remove("open");

    const tagsRes = await fetch(base + "/api/tags", { headers: getHeaders() });
    if (tagsRes.ok) {
      const tags = await tagsRes.json();
      if (tags.models && tags.models.length) {
        el.modelSelect.innerHTML = tags.models.map(m => `<option value="${m.name}">${m.name}</option>`).join("");
      }
    }
  } catch {
    el.statusDot.className = "dot err";
    el.statusText.textContent = "تعذر الاتصال";
  }
}
el.healthBtn.onclick = checkConnection;

el.uploadBtn.onclick = () => el.fileInput.click();
el.fileInput.onchange = async (e) => {
  saveConfig();
  const base = el.apiUrl.value;
  if (!base) return alert("أدخل رابط النفق ومفتاح الوصول أولاً.");
  const files = Array.from(e.target.files || []);
  for (const file of files) {
    el.vaultStatus.textContent = `⏳ جاري قراءة وحفظ ${file.name} على الخادم...`;
    const b64 = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.readAsDataURL(file);
    });
    try {
      const res = await fetch(base + "/vault/ingest", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ name: file.name, base64: b64 })
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const info = await res.json();
      if (info.hash && !activeFiles.some(f => f.hash === info.hash)) {
        activeFiles.push({ hash: info.hash, name: info.name });
      }
      renderVaultFiles();
    } catch {
      alert("فشل رفع الملف: تأكد من صحة مفتاح الوصول.");
    }
  }
  el.fileInput.value = "";
};

function renderVaultFiles() {
  el.vaultBar.innerHTML = `<span style="color:var(--muted);">📁 الملفات النشطة:</span>`;
  if (!activeFiles.length) {
    el.vaultBar.innerHTML += `<span style="color:var(--muted);">لا توجد ملفات</span>`;
    return;
  }
  activeFiles.forEach((f, idx) => {
    const chip = document.createElement("span");
    chip.className = "file-chip";
    chip.innerHTML = `<span>📄 ${f.name}</span><button onclick="removeFile(${idx})">✕</button>`;
    el.vaultBar.appendChild(chip);
  });
}
window.removeFile = (idx) => { activeFiles.splice(idx, 1); renderVaultFiles(); };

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
    el.artifactPane.classList.add("open");
  } else if (mermaidMatch && mermaidMatch[1].trim()) {
    currentArtifactType = "mermaid";
    currentArtifactCode = mermaidMatch[1].trim();
    el.artifactTitle.textContent = "📊 مخطط توضيحي (Mermaid)";
    el.artifactFrame.style.display = "none";
    el.artifactMermaid.style.display = "flex";
    el.artifactPane.classList.add("open");
    try {
      if (window.mermaid) {
        const { svg } = await mermaid.render("m_" + Date.now(), currentArtifactCode);
        el.artifactMermaid.innerHTML = svg;
      } else {
        el.artifactMermaid.innerHTML = `<pre>${currentArtifactCode}</pre>`;
      }
    } catch {
      el.artifactMermaid.innerHTML = `<pre>${currentArtifactCode}</pre>`;
    }
  }
}

el.downloadArtifactBtn.onclick = () => {
  if (!currentArtifactCode) return;
  const ext = currentArtifactType === "html" ? "html" : "mmd";
  const blob = new Blob([currentArtifactCode], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `artifact_${Date.now()}.${ext}`;
  a.click();
};

function formatText(txt) {
  let safe = txt.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  safe = safe.replace(/```(\w*)\n([\s\(\S\)]*?)```/g, '<pre><code>$2</code></pre>');
  safe = safe.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  return safe.replace(/\n/g, "<br>");
}

async function sendMessage() {
  const prompt = el.promptInput.value.trim();
  if (!prompt) return;
  saveConfig();
  const base = el.apiUrl.value;
  if (!base) return alert("أدخل رابط النفق أولاً.");

  const userDiv = document.createElement("div");
  userDiv.className = "msg user";
  userDiv.textContent = prompt;
  el.messages.appendChild(userDiv);

  el.promptInput.value = "";
  const botDiv = document.createElement("div");
  botDiv.className = "msg assistant";
  botDiv.textContent = "⏳ جاري المعالجة...";
  el.messages.appendChild(botDiv);
  el.messages.scrollTop = el.messages.scrollHeight;

  let fullReply = "";
  try {
    const res = await fetch(base + "/api/lean-chat", {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        prompt: prompt,
        model: el.modelSelect.value,
        file_hashes: activeFiles.map(f => f.hash),
        web_search: el.webSearch.checked,
        temperature: 0.3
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
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const j = JSON.parse(line);
          if (j.message && j.message.content) {
            fullReply += j.message.content;
            botDiv.innerHTML = formatText(fullReply);
            el.messages.scrollTop = el.messages.scrollHeight;
          }
        } catch {}
      }
    }
    await extractAndRenderArtifact(fullReply);
  } catch (err) {
    botDiv.textContent = "خطأ في الاتصال: " + err.message;
  }
}

el.sendBtn.onclick = sendMessage;
el.promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
