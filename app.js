(() => {
  const STORAGE_KEY = "cloud_assistant_state_v1";
  const MAX_STORED_IMAGE_CHARS = 900_000;
  const SYSTEM_PRESETS = {
    default: "أجب بدقة ووضوح واختصار ذكي دون حشو أو مقدمات إنشائية. نظّم الإجابة بعناوين ونقاط واضحة.",
    data: "أنت محلل بيانات ومهندس SQL خبير. قدّم استعلامات واضحة، تحليلاً دقيقاً، وجداول مقارنة عند الحاجة.",
    code: "أنت مطور ومراجع برمجيات دقيق. اكتب شيفرات كاملة قابلة للتشغيل مباشرة ووضّح الأسباب والحدود الحدية.",
    editor: "أنت محرر لغوي وصياغي محترف. حسّن الوضوح والدقة والانسيابية مع الحفاظ على المعنى الكامل."
  };

  const DEFAULT_STATE = {
    theme: document.documentElement.dataset.theme || "dark",
    provider: "ollama",
    apiUrl: "",
    apiKey: "",
    model: "",
    customModel: "",
    modelsCache: [],
    temperature: 0.3,
    contextTurns: 6,
    shutdownToken: "",
    accessKey: "",
    memoryNotes: "",
    systemPrompt: SYSTEM_PRESETS.default,
    activePreset: "default",
    webSearchEnabled: false,
    activeChatId: null,
    chats: []
  };

  const els = {
    sidebar: document.getElementById("sidebar"),
    menuBtn: document.getElementById("menu-btn"),
    newChatBtn: document.getElementById("new-chat-btn"),
    chatSearchInput: document.getElementById("chat-search-input"),
    chatList: document.getElementById("chat-list"),
    exportJsonBtn: document.getElementById("export-json-btn"),
    importJsonBtn: document.getElementById("import-json-btn"),
    importFileInput: document.getElementById("import-file-input"),
    exportMdBtn: document.getElementById("export-md-btn"),
    resetContextBtn: document.getElementById("reset-context-btn"),
    clearAllBtn: document.getElementById("clear-all-btn"),
    statusDot: document.getElementById("status-dot"),
    statusText: document.getElementById("status-text"),
    checkHealthBtn: document.getElementById("check-health-btn"),
    shutdownServerBtn: document.getElementById("shutdown-server-btn"),
    installPwaBtn: document.getElementById("install-pwa-btn"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    toggleSettingsBtn: document.getElementById("toggle-settings-btn"),
    settingsBar: document.getElementById("settings-bar"),
    providerSelect: document.getElementById("provider-select"),
    presetOllamaBtn: document.getElementById("preset-ollama-btn"),
    presetGroqBtn: document.getElementById("preset-groq-btn"),
    presetOpenrouterBtn: document.getElementById("preset-openrouter-btn"),
    apiUrlLabel: document.getElementById("api-url-label"),
    apiUrlInput: document.getElementById("api-url-input"),
    apiKeyField: document.getElementById("api-key-field"),
    apiKeyInput: document.getElementById("api-key-input"),
    modelSelect: document.getElementById("model-select"),
    deleteModelBtn: document.getElementById("delete-model-btn"),
    customModelInput: document.getElementById("custom-model-input"),
    pullModelField: document.getElementById("pull-model-field"),
    pullModelInput: document.getElementById("pull-model-input"),
    pullModelBtn: document.getElementById("pull-model-btn"),
    modelManagerStatus: document.getElementById("model-manager-status"),
    tempInput: document.getElementById("temp-input"),
    contextTurnsInput: document.getElementById("context-turns-input"),
    shutdownTokenField: document.getElementById("shutdown-token-field"),
    shutdownTokenInput: document.getElementById("shutdown-token-input"),
    accessKeyField: document.getElementById("access-key-field"),
    accessKeyInput: document.getElementById("access-key-input"),
    memoryNotesInput: document.getElementById("memory-notes-input"),
    systemPromptInput: document.getElementById("system-prompt-input"),
    presetsRow: document.getElementById("presets-row"),
    messages: document.getElementById("messages"),
    attachmentsBar: document.getElementById("attachments-bar"),
    plusMenu: document.getElementById("plus-menu"),
    attachMenuBtn: document.getElementById("attach-menu-btn"),
    webToggleBtn: document.getElementById("web-toggle-btn"),
    webStateBadge: document.getElementById("web-state-badge"),
    fileInput: document.getElementById("file-input"),
    plusBtn: document.getElementById("plus-btn"),
    promptInput: document.getElementById("prompt-input"),
    micBtn: document.getElementById("mic-btn"),
    stopBtn: document.getElementById("stop-btn"),
    sendBtn: document.getElementById("send-btn")
  };

  let state = loadState();
  let pendingAttachments = [];
  let activeAbortController = null;
  let isStreaming = false;
  let deferredInstallPrompt = null;
  let recognition = null;
  let isRecording = false;

  function uid() {
    return "c_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const merged = { ...DEFAULT_STATE, ...(parsed || {}) };
      if (!Array.isArray(merged.chats) || merged.chats.length === 0) {
        const first = createNewChatObj();
        merged.chats = [first];
        merged.activeChatId = first.id;
      } else if (!merged.chats.some((c) => c.id === merged.activeChatId)) {
        merged.activeChatId = merged.chats[0].id;
      }
      return merged;
    } catch {
      return createInitialState();
    }
  }

  function createNewChatObj(title = "محادثة جديدة") {
    return {
      id: uid(),
      title,
      createdAt: Date.now(),
      contextResetAt: 0,
      messages: []
    };
  }

  function createInitialState() {
    const first = createNewChatObj();
    return { ...DEFAULT_STATE, chats: [first], activeChatId: first.id };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      try {
        const trimmedChats = state.chats.map((c) => ({
          ...c,
          messages: Array.isArray(c.messages)
            ? c.messages.slice(-20).map((m) => ({
                ...m,
                attachments: Array.isArray(m.attachments)
                  ? m.attachments.map((a) => ({ name: a.name, type: a.type, dataUrl: "" }))
                  : []
              }))
            : []
        }));
        state.chats = trimmedChats;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        setModelStatus("تنبيه: تم تقليص سجل قديم أو صور لتفادي امتلاء التخزين المحلي.");
      } catch {
        setStatus("err", "تعذر حفظ البيانات محلياً");
      }
    }
  }

  const debouncedSave = (() => {
    let timerId = null;
    return () => {
      clearTimeout(timerId);
      timerId = setTimeout(saveState, 350);
    };
  })();

  function getActiveChat() {
    return state.chats.find((c) => c.id === state.activeChatId) || state.chats[0];
  }

  function getActiveModel() {
    const custom = (els.customModelInput.value || state.customModel || "").trim();
    if (custom) return custom;
    return (els.modelSelect.value || state.model || "").trim();
  }

  function setStatus(mode, text) {
    els.statusDot.className = "dot" + (mode ? " " + mode : "");
    els.statusText.textContent = text;
  }

  function setModelStatus(msg) {
    els.modelManagerStatus.textContent = msg || "";
  }

  function applyTheme(themeName) {
    const next = themeName === "light" ? "light" : "dark";
    state.theme = next;
    document.documentElement.dataset.theme = next;
    els.themeToggleBtn.setAttribute("aria-pressed", String(next === "dark"));
    els.themeToggleBtn.setAttribute(
      "aria-label",
      next === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"
    );
    document.querySelectorAll('meta[name="theme-color"]').forEach((metaEl) => {
      metaEl.setAttribute("content", next === "light" ? "#f6f8fa" : "#0d1117");
    });
    saveState();
  }

  function syncWebToggleUI() {
    const on = Boolean(state.webSearchEnabled);
    els.webToggleBtn.setAttribute("aria-pressed", String(on));
    els.webStateBadge.textContent = on ? "مفعّل" : "متوقف";
    els.webStateBadge.classList.toggle("on", on);
  }

  function renderModelOptions(models = []) {
    const current = (state.model || "").trim();
    els.modelSelect.innerHTML = "";
    const unique = [...new Set((models || []).map((m) => String(m).trim()).filter(Boolean))];
    if (current && !unique.includes(current)) {
      unique.unshift(current);
    }
    for (const name of unique) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      els.modelSelect.appendChild(opt);
    }
    if (current && unique.includes(current)) {
      els.modelSelect.value = current;
    } else if (unique.length > 0) {
      els.modelSelect.value = unique[0];
      state.model = unique[0];
    } else {
      state.model = "";
    }
  }

  function applyProviderUI(resetModels = false) {
    const prov = state.provider === "openai" ? "openai" : "ollama";
    const isOpenAI = prov === "openai";

    els.apiKeyField.style.display = isOpenAI ? "" : "none";
    els.pullModelField.style.display = isOpenAI ? "none" : "";
    els.shutdownTokenField.style.display = isOpenAI ? "none" : "";
    els.accessKeyField.style.display = isOpenAI ? "none" : "";
    els.deleteModelBtn.style.display = isOpenAI ? "none" : "";

    els.apiUrlLabel.textContent = isOpenAI ? "رابط المزود (OpenAI Compatible Base URL)" : "رابط نفق Colab أو خادم Ollama";
    els.apiUrlInput.placeholder = isOpenAI
      ? "https://api.groq.com/openai/v1 أو https://openrouter.ai/api/v1"
      : "https://xxxx.trycloudflare.com";

    if (resetModels) {
      state.model = "";
      state.customModel = "";
      state.modelsCache = [];
      els.customModelInput.value = "";
      renderModelOptions([]);
    }
  }

  function setProvider(newProv, presetUrl = null) {
    const changed = state.provider !== newProv;
    state.provider = newProv === "openai" ? "openai" : "ollama";
    els.providerSelect.value = state.provider;
    if (presetUrl !== null) {
      state.apiUrl = presetUrl;
      els.apiUrlInput.value = presetUrl;
    }
    applyProviderUI(changed);
    saveState();
  }

  function setStreamingState(streaming) {
    isStreaming = streaming;
    els.sendBtn.hidden = streaming;
    els.sendBtn.disabled = streaming;
    els.stopBtn.hidden = !streaming;
    els.stopBtn.disabled = !streaming;
    els.promptInput.disabled = streaming;

    if (streaming) {
      els.messages.setAttribute("aria-busy", "true");
      els.messages.setAttribute("aria-live", "off");
      setStatus("busy", "جاري التوليد...");
    } else {
      els.messages.setAttribute("aria-busy", "false");
      els.messages.setAttribute("aria-live", "polite");
      activeAbortController = null;
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatInlineMarkdown(text) {
    let s = escapeHtml(text);
    s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }

  function renderMarkdownLite(mdText) {
    const raw = String(mdText || "");
    const parts = raw.split(/(```[\s\S]*?```)/g);
    const htmlBlocks = [];

    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith("```") && part.endsWith("```")) {
        const inner = part.slice(3, -3);
        const firstNl = inner.indexOf("\n");
        const lang = firstNl > 0 ? inner.slice(0, firstNl).trim() : "";
        const codeBody = firstNl > 0 ? inner.slice(firstNl + 1) : inner;
        const langClass = lang ? ` class="language-${escapeHtml(lang)}"` : "";
        htmlBlocks.push(`<pre><code${langClass}>${escapeHtml(codeBody)}</code></pre>`);
        continue;
      }

      const lines = part.split("\n");
      let inUl = false;
      let inOl = false;
      let paraLines = [];

      const flushPara = () => {
        if (paraLines.length) {
          htmlBlocks.push(`<p>${formatInlineMarkdown(paraLines.join(" "))}</p>`);
          paraLines = [];
        }
      };

      const closeLists = () => {
        if (inUl) {
          htmlBlocks.push("</ul>");
          inUl = false;
        }
        if (inOl) {
          htmlBlocks.push("</ol>");
          inOl = false;
        }
      };

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          flushPara();
          closeLists();
          continue;
        }
        if (/^---+$/.test(trimmed)) {
          flushPara();
          closeLists();
          htmlBlocks.push("<hr />");
          continue;
        }
        const hMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
        if (hMatch) {
          flushPara();
          closeLists();
          const lvl = hMatch[1].length;
          htmlBlocks.push(`<h${lvl}>${formatInlineMarkdown(hMatch[2])}</h${lvl}>`);
          continue;
        }
        if (trimmed.startsWith("> ")) {
          flushPara();
          closeLists();
          htmlBlocks.push(`<blockquote>${formatInlineMarkdown(trimmed.slice(2))}</blockquote>`);
          continue;
        }
        const ulMatch = trimmed.match(/^[-*+]\s+(.*)$/);
        if (ulMatch) {
          flushPara();
          if (inOl) {
            htmlBlocks.push("</ol>");
            inOl = false;
          }
          if (!inUl) {
            htmlBlocks.push("<ul>");
            inUl = true;
          }
          htmlBlocks.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
          continue;
        }
        const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
        if (olMatch) {
          flushPara();
          if (inUl) {
            htmlBlocks.push("</ul>");
            inUl = false;
          }
          if (!inOl) {
            htmlBlocks.push("<ol>");
            inOl = true;
          }
          htmlBlocks.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
          continue;
        }

        closeLists();
        paraLines.push(trimmed);
      }
      flushPara();
      closeLists();
    }

    return htmlBlocks.join("");
  }

  function createMessageElement(msg) {
    const wrap = document.createElement("article");
    wrap.className = "msg " + (msg.role === "user" ? "user" : "assistant");

    const meta = document.createElement("div");
    meta.className = "msg-meta";

    const roleLabel = document.createElement("span");
    roleLabel.textContent = msg.role === "user" ? "أنت" : (msg.model || "المساعد");

    const actions = document.createElement("div");
    actions.className = "msg-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "msg-action-btn";
    copyBtn.textContent = "نسخ";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(msg.content || "");
        copyBtn.textContent = "تم النسخ";
        setTimeout(() => { copyBtn.textContent = "نسخ"; }, 1200);
      } catch {
        setStatus("err", "تعذر النسخ");
      }
    });

    actions.appendChild(copyBtn);
    meta.appendChild(roleLabel);
    meta.appendChild(actions);

    const body = document.createElement("div");
    body.className = "msg-body";
    body.innerHTML = renderMarkdownLite(msg.content || "");

    wrap.appendChild(meta);
    wrap.appendChild(body);

    if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
      const attWrap = document.createElement("div");
      attWrap.className = "msg-attachments";
      for (const att of msg.attachments) {
        const safeImg = typeof att.dataUrl === "string" && att.dataUrl.startsWith("data:image/");
        if (att.type && att.type.startsWith("image/") && safeImg) {
          const img = document.createElement("img");
          img.className = "msg-att-thumb";
          img.src = att.dataUrl;
          img.alt = att.name || "مرفق صورة";
          attWrap.appendChild(img);
        } else {
          const badge = document.createElement("span");
          badge.className = "msg-att-file";
          badge.textContent = `📄 ${att.name || "ملف"}`;
          attWrap.appendChild(badge);
        }
      }
      wrap.appendChild(attWrap);
    }

    return wrap;
  }

  function renderMessages() {
    const chat = getActiveChat();
    els.messages.innerHTML = "";
    for (const m of chat.messages || []) {
      els.messages.appendChild(createMessageElement(m));
    }
    els.messages.scrollTop = els.messages.scrollHeight;
  }

  function renderChatList() {
    const q = (els.chatSearchInput.value || "").trim().toLowerCase();
    els.chatList.innerHTML = "";

    const filtered = state.chats.filter((c) => {
      if (!q) return true;
      const inTitle = (c.title || "").toLowerCase().includes(q);
      const inMsgs = (c.messages || []).some((m) => (m.content || "").toLowerCase().includes(q));
      return inTitle || inMsgs;
    });

    for (const chat of filtered) {
      const item = document.createElement("div");
      item.className = "chat-item" + (chat.id === state.activeChatId ? " active" : "");

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "chat-title";
      selectBtn.textContent = chat.title || "محادثة جديدة";
      selectBtn.addEventListener("click", () => {
        state.activeChatId = chat.id;
        saveState();
        renderChatList();
        renderMessages();
        setSidebarOpen(false);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "chat-del";
      delBtn.textContent = "×";
      delBtn.setAttribute("aria-label", `حذف محادثة ${chat.title || ""}`);
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!window.confirm(`حذف محادثة "${chat.title || "محادثة جديدة"}"؟`)) return;
        if (state.chats.length === 1) {
          const fresh = createNewChatObj();
          state.chats = [fresh];
          state.activeChatId = fresh.id;
        } else {
          state.chats = state.chats.filter((c) => c.id !== chat.id);
          if (state.activeChatId === chat.id) {
            state.activeChatId = state.chats[0].id;
          }
        }
        saveState();
        renderChatList();
        renderMessages();
      });

      item.appendChild(selectBtn);
      item.appendChild(delBtn);
      els.chatList.appendChild(item);
    }
  }

  function renderAttachmentsBar() {
    els.attachmentsBar.innerHTML = "";
    if (!pendingAttachments.length) {
      els.attachmentsBar.classList.remove("has-items");
      return;
    }
    els.attachmentsBar.classList.add("has-items");
    pendingAttachments.forEach((att, idx) => {
      const chip = document.createElement("span");
      chip.className = "att-chip";
      const lbl = document.createElement("span");
      lbl.textContent = att.name;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.textContent = "×";
      rm.setAttribute("aria-label", `إزالة ${att.name}`);
      rm.addEventListener("click", () => {
        pendingAttachments.splice(idx, 1);
        renderAttachmentsBar();
      });
      chip.appendChild(lbl);
      chip.appendChild(rm);
      els.attachmentsBar.appendChild(chip);
    });
  }

  function setSidebarOpen(open) {
    const val = Boolean(open);
    els.sidebar.classList.toggle("open", val);
    els.menuBtn.setAttribute("aria-expanded", String(val));
  }

  function setSettingsOpen(open) {
    const val = Boolean(open);
    els.settingsBar.classList.toggle("open", val);
    els.toggleSettingsBtn.setAttribute("aria-expanded", String(val));
  }

  function positionPlusMenu() {
    const rect = els.plusBtn.getBoundingClientRect();
    const menuWidth = Math.max(210, els.plusMenu.offsetWidth || 210);
    const viewportW = window.innerWidth || document.documentElement.clientWidth;
    let left = rect.left;
    if (document.dir === "rtl") {
      left = rect.right - menuWidth;
    }
    left = Math.max(10, Math.min(left, viewportW - menuWidth - 10));
    els.plusMenu.style.left = `${Math.round(left)}px`;
    els.plusMenu.style.right = "auto";
    els.plusMenu.style.top = "auto";
    els.plusMenu.style.bottom = `${Math.max(64, Math.round(window.innerHeight - rect.top + 8))}px`;
  }

  function setPlusMenuOpen(open) {
    const val = Boolean(open);
    els.plusMenu.classList.toggle("open", val);
    els.plusBtn.setAttribute("aria-expanded", String(val));
    if (val) {
      positionPlusMenu();
    }
  }

  function autoResizePrompt() {
    els.promptInput.style.height = "auto";
    els.promptInput.style.height = Math.min(150, els.promptInput.scrollHeight) + "px";
  }

  function buildHeaders(includeJson = true) {
    const headers = {};
    if (includeJson) headers["Content-Type"] = "application/json";
    if (state.provider === "ollama") {
      if (state.accessKey) headers["X-Access-Key"] = state.accessKey;
    } else if (state.apiKey) {
      headers["Authorization"] = "Bearer " + state.apiKey;
    }
    return headers;
  }

  function getNormalizedBaseUrl() {
    let base = (els.apiUrlInput.value || state.apiUrl || "").trim().replace(/\/+$/, "");
    if (!base && state.provider === "openai") {
      base = "https://api.groq.com/openai/v1";
    }
    return base;
  }

  async function fetchJsonSafe(url, options = {}) {
    const resp = await fetch(url, options);
    const rawText = await resp.text();
    let data = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }
    if (!resp.ok) {
      const errDetail = (data && (data.error || data.message)) || rawText.slice(0, 180) || `HTTP ${resp.status}`;
      throw new Error(errDetail);
    }
    return { resp, data, rawText };
  }

  async function checkHealthAndModels() {
    const base = getNormalizedBaseUrl();
    if (!base) {
      setStatus("err", "أدخل رابط المزود أولاً");
      return;
    }
    state.apiUrl = base;
    saveState();
    setStatus("busy", "جاري الفحص...");

    try {
      if (state.provider === "ollama") {
        let healthOk = false;
        try {
          const h = await fetchJsonSafe(`${base}/health`, {
            headers: buildHeaders(false),
            signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
          });
          healthOk = Boolean(h.data && h.data.ok);
        } catch {
          healthOk = false;
        }

        const tags = await fetchJsonSafe(`${base}/api/tags`, {
          headers: buildHeaders(false),
          signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
        });
        const models = ((tags.data && tags.data.models) || []).map((m) => m.name).filter(Boolean);
        state.modelsCache = models;
        renderModelOptions(models);
        saveState();
        setStatus("ok", healthOk ? `متصل (${models.length} نموذج)` : `متصل بـ Ollama (${models.length})`);
      } else {
        const res = await fetchJsonSafe(`${base}/models`, {
          headers: buildHeaders(false),
          signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined
        });
        const models = ((res.data && res.data.data) || []).map((m) => m.id).filter(Boolean);
        state.modelsCache = models;
        renderModelOptions(models);
        saveState();
        setStatus("ok", `متصل (${models.length} نموذج)`);
      }
    } catch (err) {
      setStatus("err", "فشل الاتصال");
      setModelStatus(`تعذر جلب النماذج: ${err.message}`);
    }
  }

  async function pullOllamaModel() {
    if (state.provider !== "ollama") return;
    const base = getNormalizedBaseUrl();
    const name = (els.pullModelInput.value || "").trim();
    if (!base || !name) {
      setModelStatus("أدخل اسم النموذج والرابط أولاً.");
      return;
    }
    els.pullModelBtn.disabled = true;
    setModelStatus(`جاري سحب ${name}...`);
    try {
      await fetchJsonSafe(`${base}/api/pull`, {
        method: "POST",
        headers: buildHeaders(true),
        body: JSON.stringify({ name, stream: false })
      });
      setModelStatus(`تم سحب ${name} بنجاح.`);
      state.model = name;
      els.pullModelInput.value = "";
      await checkHealthAndModels();
    } catch (err) {
      setModelStatus(`فشل السحب: ${err.message}`);
    } finally {
      els.pullModelBtn.disabled = false;
    }
  }

  async function deleteOllamaModel() {
    if (state.provider !== "ollama") return;
    const targetModel = (els.modelSelect.value || "").trim();
    const base = getNormalizedBaseUrl();
    if (!base || !targetModel) {
      setModelStatus("اختر نموذجاً لحذفه.");
      return;
    }
    if (!window.confirm(`هل أنت متأكد من حذف النموذج "${targetModel}" من الخادم؟`)) {
      return;
    }
    els.deleteModelBtn.disabled = true;
    setModelStatus(`جاري حذف ${targetModel}...`);
    try {
      await fetchJsonSafe(`${base}/api/delete`, {
        method: "DELETE",
        headers: buildHeaders(true),
        body: JSON.stringify({ name: targetModel })
      });
      setModelStatus(`تم حذف ${targetModel}.`);
      if (state.model === targetModel) state.model = "";
      await checkHealthAndModels();
    } catch (err) {
      setModelStatus(`فشل الحذف: ${err.message}`);
    } finally {
      els.deleteModelBtn.disabled = false;
    }
  }

  async function shutdownColabServer() {
    if (state.provider !== "ollama") return;
    const base = getNormalizedBaseUrl();
    const token = (els.shutdownTokenInput.value || state.shutdownToken || "").trim();
    if (!base || !token) {
      setStatus("err", "أدخل رمز الإيقاف أولاً");
      return;
    }
    if (!window.confirm("إرسال أمر إيقاف خادم Colab والنفق؟")) return;
    try {
      const headers = buildHeaders(true);
      headers["X-Shutdown-Token"] = token;
      await fetchJsonSafe(`${base}/admin/shutdown`, {
        method: "POST",
        headers,
        body: JSON.stringify({ token })
      });
      setStatus("err", "تم إيقاف الخادم");
    } catch (err) {
      setStatus("err", `فشل الإيقاف: ${err.message}`);
    }
  }

  function buildContextMessages(chat) {
    const limit = Math.max(2, Math.min(20, parseInt(els.contextTurnsInput.value || state.contextTurns || 6, 10) || 6));
    const resetTs = chat.contextResetAt || 0;
    const eligible = (chat.messages || []).filter((m) => !m.error && (m.ts || 0) >= resetTs);
    return eligible.slice(-limit).map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.content || ""
    }));
  }

  function buildSystemInstruction() {
    const parts = [];
    const sys = (els.systemPromptInput.value || state.systemPrompt || "").trim();
    if (sys) parts.push(sys);
    const mem = (els.memoryNotesInput.value || state.memoryNotes || "").trim();
    if (mem) parts.push("ملاحظات ذاكرة دائمة:\n" + mem);
    return parts.join("\n\n");
  }

  function applyNdjsonLine(cleanLine, assistantMsg, assistantDomBody) {
    if (!cleanLine) return;
    try {
      const obj = JSON.parse(cleanLine);
      const delta = (obj.message && obj.message.content) || obj.response || "";
      if (delta) {
        assistantMsg.content += delta;
        if (assistantDomBody) {
          assistantDomBody.innerHTML = renderMarkdownLite(assistantMsg.content);
          els.messages.scrollTop = els.messages.scrollHeight;
        }
      }
    } catch {
      // تجاهل سطر غير مكتمل أو غير JSON
    }
  }

  async function sendMessage() {
    if (isStreaming) return;
    const prompt = (els.promptInput.value || "").trim();
    if (!prompt && pendingAttachments.length === 0) return;

    const base = getNormalizedBaseUrl();
    if (!base) {
      setStatus("err", "أدخل رابط المزود في الإعدادات");
      setSettingsOpen(true);
      return;
    }

    const modelName = getActiveModel();
    if (!modelName) {
      setStatus("err", "اختر أو أدخل اسم نموذج أولاً");
      setSettingsOpen(true);
      return;
    }

    state.apiUrl = base;
    state.model = modelName;
    state.customModel = (els.customModelInput.value || "").trim();
    state.temperature = Math.max(0, Math.min(2, parseFloat(els.tempInput.value) || 0.3));
    state.contextTurns = Math.max(2, Math.min(20, parseInt(els.contextTurnsInput.value, 10) || 6));
    state.apiKey = (els.apiKeyInput.value || "").trim();
    state.shutdownToken = (els.shutdownTokenInput.value || "").trim();
    state.accessKey = (els.accessKeyInput.value || "").trim();
    state.memoryNotes = els.memoryNotesInput.value || "";
    state.systemPrompt = els.systemPromptInput.value || "";

    const chat = getActiveChat();
    if (!chat.messages.length && prompt) {
      chat.title = prompt.slice(0, 36) + (prompt.length > 36 ? "..." : "");
    }

    const historyMsgs = buildContextMessages(chat);

    const attachmentSummary = pendingAttachments
      .filter((a) => !a.type || !a.type.startsWith("image/"))
      .map((a) => `[ملف: ${a.name}]\n${(a.textContent || "").slice(0, 2500)}`)
      .join("\n\n");

    const effectiveUserText = [prompt, attachmentSummary].filter(Boolean).join("\n\n");

    const serializedAttachments = pendingAttachments.map((a) => {
      const isImg = Boolean(a.type && a.type.startsWith("image/") && a.dataUrl);
      const keepImg = isImg && a.dataUrl.length <= MAX_STORED_IMAGE_CHARS;
      return {
        name: a.name,
        type: a.type,
        dataUrl: keepImg ? a.dataUrl : ""
      };
    });

    const userMsg = {
      id: uid(),
      role: "user",
      content: effectiveUserText,
      ts: Date.now(),
      attachments: serializedAttachments
    };

    chat.messages.push(userMsg);
    pendingAttachments = [];
    renderAttachmentsBar();

    els.promptInput.value = "";
    autoResizePrompt();

    const assistantMsg = {
      id: uid(),
      role: "assistant",
      content: "",
      model: modelName,
      ts: Date.now()
    };
    chat.messages.push(assistantMsg);

    saveState();
    renderChatList();
    renderMessages();

    const lastMsgEl = els.messages.lastElementChild;
    const assistantDomBody = lastMsgEl ? lastMsgEl.querySelector(".msg-body") : null;
    const controller = new AbortController();
    activeAbortController = controller;
    setStreamingState(true);

    try {
      const systemText = buildSystemInstruction();
      const hasImage = userMsg.attachments.some((a) => a.dataUrl);

      if (state.provider === "ollama" && historyMsgs.length === 0 && !hasImage) {
        const res = await fetchJsonSafe(`${base}/api/smart-chat`, {
          method: "POST",
          headers: buildHeaders(true),
          signal: controller.signal,
          body: JSON.stringify({
            session_id: chat.id,
            model: modelName,
            prompt: effectiveUserText,
            auto_search: Boolean(state.webSearchEnabled),
            system_prompt: systemText,
            options: { temperature: state.temperature }
          })
        });
        assistantMsg.content = (res.data && res.data.response) || "";
      } else if (state.provider === "ollama") {
        const msgs = [];
        if (systemText) msgs.push({ role: "system", content: systemText });
        msgs.push(...historyMsgs);
        msgs.push({ role: "user", content: effectiveUserText });

        const resp = await fetch(`${base}/api/chat`, {
          method: "POST",
          headers: buildHeaders(true),
          signal: controller.signal,
          body: JSON.stringify({
            model: modelName,
            messages: msgs,
            stream: true,
            options: { temperature: state.temperature }
          })
        });
        if (!resp.ok) {
          const errTxt = await resp.text();
          throw new Error(errTxt.slice(0, 180) || `HTTP ${resp.status}`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const ln of lines) {
            applyNdjsonLine(ln.trim(), assistantMsg, assistantDomBody);
          }
        }
        if (buffer.trim()) {
          applyNdjsonLine(buffer.trim(), assistantMsg, assistantDomBody);
        }
      } else {
        const msgs = [];
        if (systemText) msgs.push({ role: "system", content: systemText });
        msgs.push(...historyMsgs);
        msgs.push({ role: "user", content: effectiveUserText });

        const res = await fetchJsonSafe(`${base}/chat/completions`, {
          method: "POST",
          headers: buildHeaders(true),
          signal: controller.signal,
          body: JSON.stringify({
            model: modelName,
            messages: msgs,
            temperature: state.temperature,
            stream: false
          })
        });
        const choiceMsg = res.data && res.data.choices && res.data.choices[0] && res.data.choices[0].message;
        assistantMsg.content = (choiceMsg && choiceMsg.content) || "";
      }

      if (!assistantMsg.content.trim()) {
        assistantMsg.content = "لم يرد النموذج بنص.";
      }
      setStatus("ok", "جاهز");
    } catch (err) {
      if (err && err.name === "AbortError") {
        assistantMsg.content = (assistantMsg.content || "") + "\n\n*(تم إيقاف التوليد)*";
        assistantMsg.error = true;
        setStatus("ok", "تم الإيقاف");
      } else {
        let errDetail = err && err.message ? err.message : "خطأ غير معروف";
        if (err && err.name === "TypeError" && /fetch/i.test(errDetail)) {
          errDetail = "تعذر الوصول للخادم. تحقق من أن النفق نشط، وCORS مسموح، والرابط صحيح.";
        }
        assistantMsg.content = `تعذر إكمال الطلب: ${errDetail}`;
        assistantMsg.error = true;
        setStatus("err", "خطأ في الاتصال");
      }
    } finally {
      saveState();
      setStreamingState(false);
      if (assistantDomBody) {
        assistantDomBody.innerHTML = renderMarkdownLite(assistantMsg.content);
        els.messages.scrollTop = els.messages.scrollHeight;
      }
    }
  }

  function stopGeneration() {
    if (activeAbortController) {
      activeAbortController.abort();
    }
  }

  function handleFileSelection(files) {
    if (!files || !files.length) return;
    Array.from(files).forEach((file) => {
      if (file.type && file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          pendingAttachments.push({
            name: file.name,
            type: file.type,
            dataUrl: String(reader.result || ""),
            textContent: ""
          });
          renderAttachmentsBar();
        };
        reader.readAsDataURL(file);
      } else if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
        setModelStatus(`تنبيه: ملف PDF (${file.name}) يُرفق كاسم ملف حالياً دون استخراج تلقائي للنص.`);
        pendingAttachments.push({
          name: file.name,
          type: file.type || "application/pdf",
          dataUrl: "",
          textContent: `[مرفق PDF: ${file.name}]`
        });
        renderAttachmentsBar();
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          pendingAttachments.push({
            name: file.name,
            type: file.type || "text/plain",
            dataUrl: "",
            textContent: String(reader.result || "").slice(0, 6000)
          });
          renderAttachmentsBar();
        };
        reader.readAsText(file);
      }
    });
  }

  function setupVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      els.micBtn.disabled = true;
      els.micBtn.title = "الإدخال الصوتي غير مدعوم في هذا المتصفح";
      return;
    }
    recognition = new SpeechRec();
    recognition.lang = "ar-SA";
    recognition.interimResults = false;
    recognition.onresult = (ev) => {
      const transcript = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
      if (transcript) {
        els.promptInput.value = (els.promptInput.value ? els.promptInput.value + " " : "") + transcript;
        autoResizePrompt();
      }
    };
    recognition.onend = () => {
      isRecording = false;
      els.micBtn.classList.remove("recording");
    };
    recognition.onerror = () => {
      isRecording = false;
      els.micBtn.classList.remove("recording");
    };
    els.micBtn.addEventListener("click", () => {
      if (!recognition) return;
      if (isRecording) {
        recognition.stop();
      } else {
        isRecording = true;
        els.micBtn.classList.add("recording");
        recognition.start();
      }
    });
  }

  function exportJson() {
    const safeState = {
      ...state,
      apiKey: "",
      shutdownToken: "",
      accessKey: ""
    };
    const blob = new Blob([JSON.stringify(safeState, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chats-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (state.apiKey || state.shutdownToken || state.accessKey) {
      setStatus("ok", "تم التصدير دون مفاتيح سرية");
    }
  }

  function importJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (!Array.isArray(parsed.chats) || !parsed.chats.length) {
          throw new Error("ملف JSON لا يحتوي على محادثات صالحة.");
        }
        state = {
          ...DEFAULT_STATE,
          ...parsed,
          apiKey: state.apiKey,
          shutdownToken: state.shutdownToken,
          accessKey: state.accessKey,
          chats: parsed.chats,
          activeChatId: parsed.chats[0].id
        };
        hydrateControlsFromState();
        saveState();
        renderChatList();
        renderMessages();
        setStatus("ok", "تم الاستيراد");
      } catch (err) {
        setStatus("err", `فشل الاستيراد: ${err.message}`);
      }
    };
    reader.readAsText(file);
  }

  function exportMarkdown() {
    const chat = getActiveChat();
    const lines = [`# ${chat.title || "محادثة"}`, ""];
    for (const m of chat.messages || []) {
      lines.push(`### ${m.role === "user" ? "أنت" : "المساعد"}`);
      lines.push("");
      lines.push(m.content || "");
      lines.push("");
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(chat.title || "chat").replace(/[^\w\u0600-\u06FF-]+/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function tryLoadRemoteConfigJson(force = false) {
    if (!force && state.apiUrl) return;
    try {
      const resp = await fetch("./config.json", { cache: "no-store" });
      if (!resp.ok) return;
      const cfg = await resp.json();
      if (cfg && typeof cfg.apiUrl === "string" && /^https?:\/\//i.test(cfg.apiUrl.trim())) {
        state.apiUrl = cfg.apiUrl.trim();
        els.apiUrlInput.value = state.apiUrl;
        saveState();
      }
    } catch {
      // تجاهل بهدوء إذا لم يكن موجوداً أو غير صالح
    }
  }

  function hydrateControlsFromState() {
    applyTheme(state.theme);
    els.providerSelect.value = state.provider === "openai" ? "openai" : "ollama";
    els.apiUrlInput.value = state.apiUrl || "";
    els.apiKeyInput.value = state.apiKey || "";
    els.customModelInput.value = state.customModel || "";
    els.tempInput.value = String(state.temperature ?? 0.3);
    els.contextTurnsInput.value = String(state.contextTurns ?? 6);
    els.shutdownTokenInput.value = state.shutdownToken || "";
    els.accessKeyInput.value = state.accessKey || "";
    els.memoryNotesInput.value = state.memoryNotes || "";
    els.systemPromptInput.value = state.systemPrompt || SYSTEM_PRESETS.default;
    applyProviderUI(false);
    renderModelOptions(state.modelsCache || []);
    syncWebToggleUI();
  }

  function bindEvents() {
    els.menuBtn.addEventListener("click", () => {
      setSidebarOpen(!els.sidebar.classList.contains("open"));
    });

    els.toggleSettingsBtn.addEventListener("click", () => {
      setSettingsOpen(!els.settingsBar.classList.contains("open"));
    });

    els.themeToggleBtn.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    els.providerSelect.addEventListener("change", async () => {
      const nextProv = els.providerSelect.value === "openai" ? "openai" : "ollama";
      if (nextProv !== state.provider) {
        if (nextProv === "openai") {
          const currentUrl = (els.apiUrlInput.value || state.apiUrl || "").trim();
          setProvider("openai", currentUrl && !/trycloudflare|localhost|127\.0\.0\.1/i.test(currentUrl) ? currentUrl : "https://api.groq.com/openai/v1");
        } else {
          setProvider("ollama", "");
          await tryLoadRemoteConfigJson(true);
        }
        setModelStatus("تم تغيير المزود — تحقق من الرابط واضغط فحص.");
      }
    });

    els.presetOllamaBtn.addEventListener("click", async () => {
      setProvider("ollama", "");
      await tryLoadRemoteConfigJson(true);
    });

    els.presetGroqBtn.addEventListener("click", () => {
      setProvider("openai", "https://api.groq.com/openai/v1");
    });

    els.presetOpenrouterBtn.addEventListener("click", () => {
      setProvider("openai", "https://openrouter.ai/api/v1");
    });

    els.checkHealthBtn.addEventListener("click", checkHealthAndModels);
    els.pullModelBtn.addEventListener("click", pullOllamaModel);
    els.deleteModelBtn.addEventListener("click", deleteOllamaModel);
    els.shutdownServerBtn.addEventListener("click", shutdownColabServer);

    els.modelSelect.addEventListener("change", () => {
      state.model = els.modelSelect.value;
      saveState();
    });

    els.customModelInput.addEventListener("input", () => {
      state.customModel = els.customModelInput.value;
      debouncedSave();
    });

    els.apiUrlInput.addEventListener("change", () => {
      state.apiUrl = els.apiUrlInput.value.trim();
      saveState();
    });

    els.apiKeyInput.addEventListener("change", () => {
      state.apiKey = els.apiKeyInput.value.trim();
      saveState();
    });

    els.shutdownTokenInput.addEventListener("change", () => {
      state.shutdownToken = els.shutdownTokenInput.value.trim();
      saveState();
    });

    els.accessKeyInput.addEventListener("change", () => {
      state.accessKey = els.accessKeyInput.value.trim();
      saveState();
    });

    els.memoryNotesInput.addEventListener("input", () => {
      state.memoryNotes = els.memoryNotesInput.value;
      debouncedSave();
    });

    els.systemPromptInput.addEventListener("input", () => {
      state.systemPrompt = els.systemPromptInput.value;
      debouncedSave();
    });

    els.presetsRow.addEventListener("click", (e) => {
      const chip = e.target.closest(".preset-chip");
      if (!chip) return;
      const key = chip.dataset.preset;
      if (SYSTEM_PRESETS[key]) {
        state.activePreset = key;
        state.systemPrompt = SYSTEM_PRESETS[key];
        els.systemPromptInput.value = state.systemPrompt;
        saveState();
      }
    });

    els.newChatBtn.addEventListener("click", () => {
      const fresh = createNewChatObj();
      state.chats.unshift(fresh);
      state.activeChatId = fresh.id;
      saveState();
      renderChatList();
      renderMessages();
      setSidebarOpen(false);
    });

    els.chatSearchInput.addEventListener("input", renderChatList);
    els.chatSearchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        els.chatSearchInput.value = "";
        renderChatList();
      }
    });

    els.resetContextBtn.addEventListener("click", () => {
      const chat = getActiveChat();
      if (!window.confirm("تفريغ سجل الرسائل في الجلسة الحالية مع الإبقاء على الذاكرة الدائمة؟")) return;
      chat.messages = [];
      chat.contextResetAt = Date.now();
      saveState();
      renderChatList();
      renderMessages();
      setStatus("ok", "تم تفريغ سياق الجلسة");
    });

    els.clearAllBtn.addEventListener("click", () => {
      if (!window.confirm("مسح جميع المحادثات نهائياً؟")) return;
      const fresh = createNewChatObj();
      state.chats = [fresh];
      state.activeChatId = fresh.id;
      saveState();
      renderChatList();
      renderMessages();
    });

    els.exportJsonBtn.addEventListener("click", exportJson);
    els.importJsonBtn.addEventListener("click", () => els.importFileInput.click());
    els.importFileInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importJson(file);
      e.target.value = "";
    });
    els.exportMdBtn.addEventListener("click", exportMarkdown);

    els.plusBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setPlusMenuOpen(!els.plusMenu.classList.contains("open"));
    });

    els.attachMenuBtn.addEventListener("click", () => {
      setPlusMenuOpen(false);
      els.fileInput.click();
    });

    els.fileInput.addEventListener("change", (e) => {
      handleFileSelection(e.target.files);
      e.target.value = "";
    });

    els.webToggleBtn.addEventListener("click", () => {
      state.webSearchEnabled = !state.webSearchEnabled;
      syncWebToggleUI();
      saveState();
      setPlusMenuOpen(false);
    });

    document.addEventListener("click", (e) => {
      if (!els.plusMenu.contains(e.target) && e.target !== els.plusBtn && !els.plusBtn.contains(e.target)) {
        setPlusMenuOpen(false);
      }
    });

    window.addEventListener("resize", () => {
      if (els.plusMenu.classList.contains("open")) {
        positionPlusMenu();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        setPlusMenuOpen(false);
        setSidebarOpen(false);
      }
    });

    els.promptInput.addEventListener("input", autoResizePrompt);
    els.promptInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    els.sendBtn.addEventListener("click", sendMessage);
    els.stopBtn.addEventListener("click", stopGeneration);

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      els.installPwaBtn.style.display = "";
    });

    els.installPwaBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      els.installPwaBtn.style.display = "none";
    });

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./service-worker.js?v=1").catch(() => {});
      });
    }
  }

  hydrateControlsFromState();
  bindEvents();
  setupVoiceInput();
  renderChatList();
  renderMessages();
  autoResizePrompt();
  tryLoadRemoteConfigJson(false);
})();
