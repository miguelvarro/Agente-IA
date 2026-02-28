(() => {
  const CFG = window.AGENT_CONFIG || {};
  const endpoint = CFG.endpoint || "./agent.php";
  const siteToken = CFG.siteToken || "";
  const title = CFG.title || "Asistente";
  const placeholder = CFG.placeholder || "Escribe tu pregunta…";

  let csrfToken = null;
  let isOpen = false;
  let isHandshaking = false;

  function el(tag, attrs = {}, children = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k === "style") n.setAttribute("style", v);
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const c of children) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    return n;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  async function postForm(params) {
    const body = new URLSearchParams(params);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      credentials: "same-origin",
      body
    });
    const txt = await res.text();
    let json;
    try { json = JSON.parse(txt); } catch { throw new Error("Respuesta no JSON del servidor."); }
    if (!res.ok || json.ok === false) {
      throw new Error(json && json.error ? json.error : "Error del servidor.");
    }
    return json;
  }

  // ---------- UI ----------
  const style = el("style", {}, [`
    :root{
      --jv-bg: #07070a;
      --jv-panel: rgba(12,12,16,.92);
      --jv-panel2: rgba(18,18,24,.92);
      --jv-ink: #f3f4f6;
      --jv-muted: rgba(243,244,246,.72);
      --jv-border: rgba(255,255,255,.08);
      --jv-border2: rgba(255,255,255,.12);

      --jv-orange: #ff6a00;
      --jv-orange2: #ff9a2e;
      --jv-orange3: #ff3d00;

      --jv-shadow: 0 22px 70px rgba(0,0,0,.55);
      --jv-glow: 0 0 0 1px rgba(255,106,0,.25), 0 0 22px rgba(255,106,0,.18);
      --jv-radius: 16px;
      --jv-radius2: 14px;
      --jv-font: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Apple Color Emoji","Segoe UI Emoji";
    }

    .jv-agent-btn{
      position:fixed; right:18px; bottom:18px; z-index:2147483647;
      width:58px; height:58px; border-radius:999px; border:0;
      cursor:pointer;
      box-shadow: 0 18px 55px rgba(0,0,0,.55), 0 0 0 1px rgba(255,106,0,.22);
      background: radial-gradient(120% 120% at 20% 15%, rgba(255,154,46,.95) 0%, rgba(255,106,0,.95) 35%, rgba(255,61,0,.92) 100%);
      color:#111;
      display:flex; align-items:center; justify-content:center;
      font-size:22px; line-height:1;
      user-select:none;
      transition: transform .12s ease, filter .12s ease;
    }
    .jv-agent-btn:hover{ transform: translateY(-1px); filter: saturate(1.08); }
    .jv-agent-btn:active{ transform: translateY(0px) scale(.98); }

    .jv-agent-panel{
      position:fixed; right:18px; bottom:90px; z-index:2147483647;
      width:380px; max-width:calc(100vw - 36px);
      height:540px; max-height:calc(100vh - 120px);
      background: linear-gradient(180deg, var(--jv-panel) 0%, var(--jv-panel2) 100%);
      border:1px solid var(--jv-border);
      border-radius: var(--jv-radius);
      box-shadow: var(--jv-shadow);
      overflow:hidden;
      display:none;
      font-family: var(--jv-font);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
    }
    .jv-agent-panel.open{ display:flex; flex-direction:column; }

    .jv-agent-header{
      padding:12px 14px;
      background:
        radial-gradient(120% 120% at 15% 0%, rgba(255,106,0,.35) 0%, rgba(0,0,0,0) 55%),
        linear-gradient(180deg, rgba(10,10,14,.98) 0%, rgba(10,10,14,.92) 100%);
      color:var(--jv-ink);
      display:flex; align-items:center; justify-content:space-between;
      gap:10px;
      border-bottom: 1px solid var(--jv-border);
    }
    .jv-agent-title{
      font-size:13px;
      font-weight:700;
      letter-spacing:.2px;
      display:flex; align-items:center; gap:8px;
    }
    .jv-agent-title:before{
      content:"";
      width:10px; height:10px; border-radius:999px;
      background: radial-gradient(circle at 30% 30%, var(--jv-orange2), var(--jv-orange3));
      box-shadow: 0 0 0 1px rgba(255,106,0,.28), 0 0 18px rgba(255,106,0,.22);
      display:inline-block;
    }

    .jv-agent-close{
      width:34px; height:34px; border-radius:12px; border:0;
      cursor:pointer;
      background: rgba(255,255,255,.06);
      color: var(--jv-ink);
      display:flex; align-items:center; justify-content:center;
      font-size:18px;
      transition: background .12s ease, transform .12s ease;
    }
    .jv-agent-close:hover{ background: rgba(255,255,255,.10); transform: translateY(-1px); }
    .jv-agent-close:active{ transform: translateY(0px) scale(.98); }

    .jv-agent-body{
      padding:12px;
      background:
        radial-gradient(120% 90% at 20% 0%, rgba(255,106,0,.08) 0%, rgba(0,0,0,0) 55%),
        linear-gradient(180deg, rgba(6,6,10,.75) 0%, rgba(6,6,10,.92) 100%);
      flex:1;
      overflow:auto;
      display:flex;
      flex-direction:column;
      gap:10px;
    }
    .jv-agent-body::-webkit-scrollbar{ width:10px; }
    .jv-agent-body::-webkit-scrollbar-thumb{
      background: rgba(255,255,255,.10);
      border-radius: 999px;
      border: 2px solid rgba(0,0,0,.35);
    }
    .jv-agent-body::-webkit-scrollbar-thumb:hover{ background: rgba(255,255,255,.14); }

    .jv-agent-bubble.me{
      margin-left:auto;
      background:
      radial-gradient(140% 120% at 20% 20%, rgba(255,0,0,.18) 0%, rgba(200,0,0,.10) 38%, rgba(120,0,0,.06) 100%),
      rgba(255,255,255,.03);
      border:1px solid rgba(255,0,0,.45); /* rojo más agresivo */
      box-shadow:
      0 0 0 1px rgba(255,0,0,.25),
      0 0 22px rgba(255,0,0,.25);
    }

     .jv-agent-bubble{
       max-width:90%;
       padding:10px 12px;
       border-radius: var(--jv-radius2);
       border:1px solid rgba(255,106,0,.28); /* AI naranja */
       background: rgba(255,255,255,.04);
       font-size:13px;
       line-height:1.35;
       color: var(--jv-ink);
       white-space:pre-wrap;
       word-break:break-word;
       box-shadow: 0 0 0 1px rgba(255,106,0,.12),
		   0 0 18px rgba(255,106,0,.12);
     }

    .jv-agent-footer{
      padding:10px;
      background: rgba(10,10,14,.98);
      border-top:1px solid var(--jv-border);
      display:flex;
      gap:8px;
      align-items:flex-end;
    }

    .jv-agent-input{
      flex:1;
      min-height:44px;
      max-height:140px;
      resize:none;
      border:1px solid rgba(255,255,255,.12);
      border-radius: 14px;
      padding:10px 10px;
      font-size:13px;
      outline:none;
      background: rgba(255,255,255,.04);
      color: var(--jv-ink);
      transition: border-color .12s ease, box-shadow .12s ease;
    }
    .jv-agent-input::placeholder{ color: rgba(243,244,246,.45); }
    .jv-agent-input:focus{
      border-color: rgba(255,106,0,.35);
      box-shadow: 0 0 0 3px rgba(255,106,0,.12);
    }

    .jv-agent-send{
      width:46px; height:46px;
      border-radius:14px; border:0;
      cursor:pointer;
      background: radial-gradient(120% 120% at 20% 15%, rgba(255,154,46,.95) 0%, rgba(255,106,0,.95) 40%, rgba(255,61,0,.92) 100%);
      color:#0b0b0f;
      display:flex; align-items:center; justify-content:center;
      font-size:18px;
      box-shadow: 0 14px 40px rgba(0,0,0,.45), 0 0 0 1px rgba(255,106,0,.22);
      transition: transform .12s ease, filter .12s ease, opacity .12s ease;
    }
    .jv-agent-send:hover{ transform: translateY(-1px); filter: saturate(1.08); }
    .jv-agent-send:active{ transform: translateY(0px) scale(.98); }
    .jv-agent-send:disabled{ opacity:.55; cursor:not-allowed; filter: grayscale(.2); }

    .jv-agent-loading{
      display:inline-flex; align-items:center; gap:8px;
      font-size:12px;
      color: var(--jv-muted);
    }
    .jv-agent-spinner{
      width:16px; height:16px;
      border-radius:999px;
      border:2px solid rgba(255,255,255,.18);
      border-top-color: rgba(255,106,0,.85);
      animation:jvspin .8s linear infinite;
      box-shadow: 0 0 14px rgba(255,106,0,.15);
    }
    @keyframes jvspin{ to{ transform:rotate(360deg); } }

    /* Pequeño “pop” de apertura */
    .jv-agent-panel.open{
      animation: jvpop .14s ease-out;
      transform-origin: bottom right;
    }
    @keyframes jvpop{
      from{ transform: translateY(6px) scale(.98); opacity:.85; }
      to{ transform: translateY(0) scale(1); opacity:1; }
    }
  `]);

  const body = el("div", { class: "jv-agent-body" });

  const btn = el("button", {
    class: "jv-agent-btn",
    type: "button",
    "aria-label": "Abrir asistente",
    onclick: async () => {
      toggle(true);
      await ensureHandshake();
      input.focus();
    }
  }, ["💬"]);

  const closeBtn = el("button", {
    class: "jv-agent-close",
    type: "button",
    "aria-label": "Cerrar",
    onclick: () => toggle(false)
  }, ["×"]);

  const header = el("div", { class: "jv-agent-header" }, [
    el("div", { class: "jv-agent-title" }, [title]),
    closeBtn
  ]);

  const input = el("textarea", {
    class: "jv-agent-input",
    placeholder,
    rows: "1"
  });

  const sendBtn = el("button", {
    class: "jv-agent-send",
    type: "button",
    "aria-label": "Enviar"
  }, ["➤"]);

  const panel = el("div", { class: "jv-agent-panel" }, [
    header,
    body,
    el("div", { class: "jv-agent-footer" }, [input, sendBtn])
  ]);

  document.head.appendChild(style);
  document.body.appendChild(btn);
  document.body.appendChild(panel);

  function toggle(open) {
    isOpen = !!open;
    panel.classList.toggle("open", isOpen);
  }

  function addBubble(text, who) {
    const b = el("div", { class: "jv-agent-bubble" + (who === "me" ? " me" : "") });
    b.innerHTML = escapeHtml(text);
    body.appendChild(b);
    body.scrollTop = body.scrollHeight;
    return b;
  }

  function addLoading() {
    const wrap = el("div", { class: "jv-agent-bubble" }, [
      el("div", { class: "jv-agent-loading" }, [
        el("div", { class: "jv-agent-spinner" }),
        el("span", {}, ["Pensando…"])
      ])
    ]);
    body.appendChild(wrap);
    body.scrollTop = body.scrollHeight;
    return wrap;
  }

  async function ensureHandshake() {
    if (csrfToken || isHandshaking) return;
    isHandshaking = true;
    try {
      const json = await postForm({ action: "handshake", siteToken });
      csrfToken = json.csrf || null;
    } finally {
      isHandshaking = false;
    }
  }

  async function send() {
    const q = (input.value || "").trim();
    if (!q) return;

    input.value = "";
    addBubble(q, "me");

    sendBtn.disabled = true;
    input.disabled = true;

    const loading = addLoading();

    try {
      await ensureHandshake();
      const json = await postForm({
        action: "ask",
        siteToken,
        csrf: csrfToken || "",
        question: q
      });

      loading.remove();
      addBubble(json.answer || "(Sin respuesta)", "ai");
    } catch (e) {
      loading.remove();
      addBubble("Error: " + (e && e.message ? e.message : "No se pudo completar la solicitud."), "ai");
    } finally {
      sendBtn.disabled = false;
      input.disabled = false;
      input.focus();
    }
  }

  // Enter para enviar, Shift+Enter para salto de línea
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      send();
    }
  });

  sendBtn.addEventListener("click", send);

  // Mensaje inicial
  addBubble("Hola. Solo respondo preguntas técnicas de programación y desarrollo. ¿Qué necesitas?", "ai");
})();
