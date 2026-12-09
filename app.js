(() => {
  const CATEGORIES = [
    { name: "Toate", color: "#94a3b8" },
    { name: "Urgent", color: "#ef4444" },
    { name: "Facturi & Plăți", color: "#f59e0b" },
    { name: "Muncă & Proiecte", color: "#6366f1" },
    { name: "Notificări", color: "#3b82f6" },
    { name: "Promoții", color: "#ec4899" },
    { name: "Personal", color: "#10b981" },
    { name: "Altele", color: "#64748b" },
  ];

  const DEFAULT_RULES = [
    {
      id: "r-urgent",
      keywords: ["urgent", "asap", "termen limită", "deadline", "critic", "imediat"],
      field: "any",
      category: "Urgent",
      priority: 3,
    },
    {
      id: "r-facturi",
      keywords: ["factură", "factura", "invoice", "plată", "plata", "payment", "chitanță", "receipt", "iban", "scadență"],
      field: "any",
      category: "Facturi & Plăți",
      priority: 3,
    },
    {
      id: "r-munca",
      keywords: ["proiect", "ședință", "sedinta", "meeting", "jira", "github", "gitlab", "sprint", "deploy", "raport"],
      field: "any",
      category: "Muncă & Proiecte",
      priority: 2,
    },
    {
      id: "r-notificari",
      keywords: ["noreply", "no-reply", "notification", "alertă", "alerta", "security", "autentificare", "cod de verificare"],
      field: "any",
      category: "Notificări",
      priority: 2,
    },
    {
      id: "r-promotii",
      keywords: ["newsletter", "unsubscribe", "dezabonare", "reducere", "ofertă", "oferta", "promo", "discount", "sale"],
      field: "any",
      category: "Promoții",
      priority: 1,
    },
    {
      id: "r-personal",
      keywords: ["familie", "vacanță", "vacanta", "weekend", "salut", "petrecere", "aniversare"],
      field: "any",
      category: "Personal",
      priority: 2,
    },
  ];

  const STORAGE_KEY = "mailsort.rules.v1";

  const state = {
    emails: [],
    selectedId: null,
    activeCategory: "Toate",
    search: "",
    sortBy: "date",
    sortDir: "desc",
    filterAttachments: false,
    filterHighPriority: false,
    rules: loadRules(),
  };

  // DOM References
  const el = {
    fileInput: document.getElementById("fileInput"),
    folderInput: document.getElementById("folderInput"),
    loadDemoBtn: document.getElementById("loadDemoBtn"),
    emptyDemoBtn: document.getElementById("emptyDemoBtn"),
    rulesBtn: document.getElementById("rulesBtn"),
    exportBtn: document.getElementById("exportBtn"),
    exportMenu: document.getElementById("exportMenu"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),
    categoryList: document.getElementById("categoryList"),
    filterAttachments: document.getElementById("filterAttachments"),
    filterHighPriority: document.getElementById("filterHighPriority"),
    statTotal: document.getElementById("statTotal"),
    statVisible: document.getElementById("statVisible"),
    statSenders: document.getElementById("statSenders"),
    searchInput: document.getElementById("searchInput"),
    sortBy: document.getElementById("sortBy"),
    sortDirBtn: document.getElementById("sortDirBtn"),
    emailList: document.getElementById("emailList"),
    previewPane: document.getElementById("previewPane"),
    rulesModal: document.getElementById("rulesModal"),
    closeRulesBtn: document.getElementById("closeRulesBtn"),
    addRuleForm: document.getElementById("addRuleForm"),
    ruleKeywords: document.getElementById("ruleKeywords"),
    ruleField: document.getElementById("ruleField"),
    ruleCategory: document.getElementById("ruleCategory"),
    rulePriority: document.getElementById("rulePriority"),
    rulesList: document.getElementById("rulesList"),
    resetRulesBtn: document.getElementById("resetRulesBtn"),
    applyRulesBtn: document.getElementById("applyRulesBtn"),
    dropZone: document.getElementById("dropZone"),
    dropOverlay: document.getElementById("dropOverlay"),
  };

  function loadRules() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (_) {}
    return structuredClone(DEFAULT_RULES);
  }

  function saveRules() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.rules));
  }

  // --- Decoding & Parsing Helpers ---

  function decodeRfc2047(text) {
    if (!text) return "";
    return text.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_, charset, enc, data) => {
      try {
        let bytes;
        if (enc.toUpperCase() === "B") {
          const bin = atob(data.replace(/\s+/g, ""));
          bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        } else {
          const qp = data.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (_, hex) =>
            String.fromCharCode(parseInt(hex, 16))
          );
          bytes = Uint8Array.from(qp, (c) => c.charCodeAt(0));
        }
        return new TextDecoder(charset.toLowerCase()).decode(bytes);
      } catch {
        return data;
      }
    });
  }

  function decodeQuotedPrintable(str) {
    const cleaned = str.replace(/=\r?\n/g, "");
    const bytes = [];
    for (let i = 0; i < cleaned.length; i++) {
      if (cleaned[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
        bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(cleaned.charCodeAt(i) & 0xff);
      }
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
  }

  function decodeBase64Utf8(str) {
    try {
      const bin = atob(str.replace(/\s+/g, ""));
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    } catch {
      return str;
    }
  }

  function stripHtml(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
  }

  function parseHeaders(headerBlock) {
    const unfolded = headerBlock.replace(/\r?\n[ \t]+/g, " ");
    const headers = {};
    for (const line of unfolded.split(/\r?\n/)) {
      const idx = line.indexOf(":");
      if (idx > 0) {
        const key = line.slice(0, idx).trim().toLowerCase();
        const val = decodeRfc2047(line.slice(idx + 1).trim());
        headers[key] = headers[key] ? `${headers[key]}, ${val}` : val;
      }
    }
    return headers;
  }

  function extractMimeBody(headers, rawBody) {
    const ct = headers["content-type"] || "text/plain";
    const cte = (headers["content-transfer-encoding"] || "").toLowerCase();
    const boundaryMatch = ct.match(/boundary="?([^";\r\n]+)"?/i);

    let attachments = 0;

    if (boundaryMatch) {
      const boundary = boundaryMatch[1];
      const parts = rawBody.split(`--${boundary}`);
      let plainText = "";
      let htmlText = "";

      for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed || trimmed === "--") continue;
        const sepIdx = part.search(/\r?\n\r?\n/);
        if (sepIdx === -1) continue;
        const partHeaders = parseHeaders(part.slice(0, sepIdx));
        const partBody = part.slice(sepIdx).replace(/^\r?\n\r?\n/, "");
        const partCt = (partHeaders["content-type"] || "").toLowerCase();
        const partDisp = (partHeaders["content-disposition"] || "").toLowerCase();

        if (partDisp.includes("attachment") || (partDisp.includes("filename=") && !partCt.startsWith("text/"))) {
          attachments++;
          continue;
        }

        const nested = extractMimeBody(partHeaders, partBody);
        attachments += nested.attachments;
        if (partCt.includes("multipart/")) {
          if (nested.text && !plainText) plainText = nested.text;
        } else if (partCt.includes("text/plain") && !plainText) {
          plainText = nested.text;
        } else if (partCt.includes("text/html") && !htmlText) {
          htmlText = nested.text;
        }
      }
      return { text: plainText || htmlText || "", attachments };
    }

    let decoded = rawBody;
    if (cte.includes("base64")) decoded = decodeBase64Utf8(rawBody);
    else if (cte.includes("quoted-printable")) decoded = decodeQuotedPrintable(rawBody);

    if (ct.toLowerCase().includes("text/html")) {
      decoded = stripHtml(decoded);
    }
    return { text: decoded.trim(), attachments };
  }

  function parseEml(raw, sourceName) {
    const sepIdx = raw.search(/\r?\n\r?\n/);
    const headerBlock = sepIdx === -1 ? raw : raw.slice(0, sepIdx);
    const rawBody = sepIdx === -1 ? "" : raw.slice(sepIdx).replace(/^\r?\n\r?\n/, "");
    const headers = parseHeaders(headerBlock);
    const { text, attachments } = extractMimeBody(headers, rawBody);

    return normalizeEmail({
      from: headers["from"] || "Necunoscut",
      to: headers["to"] || "",
      subject: headers["subject"] || "(Fără subiect)",
      date: headers["date"] || "",
      body: text,
      attachments,
      source: sourceName,
    });
  }

  function parseMbox(raw, sourceName) {
    const chunks = raw.split(/^From [^\r\n]*\r?\n/m).filter((c) => c.trim());
    return chunks.map((chunk, i) => parseEml(chunk, `${sourceName} #${i + 1}`));
  }

  function parseCsvRows(text) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r" && text[i + 1] === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function parseCsv(raw, sourceName) {
    const rows = parseCsvRows(raw).filter((r) => r.some((cell) => cell.trim() !== ""));
    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const findCol = (candidates) => headers.findIndex((h) => candidates.some((c) => h.includes(c)));

    const idxFrom = findCol(["from", "sender", "expeditor"]);
    const idxTo = findCol(["to", "recipient", "destinatar"]);
    const idxSubj = findCol(["subject", "subiect", "title"]);
    const idxDate = findCol(["date", "data", "time", "sent"]);
    const idxBody = findCol(["body", "content", "message", "snippet", "continut"]);
    const idxAtt = findCol(["attach", "atasament"]);

    return rows.slice(1).map((r) =>
      normalizeEmail({
        from: idxFrom >= 0 ? r[idxFrom] : "Necunoscut",
        to: idxTo >= 0 ? r[idxTo] : "",
        subject: idxSubj >= 0 ? r[idxSubj] : "(Fără subiect)",
        date: idxDate >= 0 ? r[idxDate] : "",
        body: idxBody >= 0 ? r[idxBody] : r.join(" | "),
        attachments: idxAtt >= 0 ? Number(r[idxAtt]) || (r[idxAtt] === "true" ? 1 : 0) : 0,
        source: sourceName,
      })
    );
  }

  function parseJson(raw, sourceName) {
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : parsed.emails || parsed.messages || parsed.data || [];
    if (!Array.isArray(items)) return [];

    return items.map((item) =>
      normalizeEmail({
        from: item.from || item.sender || item.expeditor || "Necunoscut",
        to: item.to || item.recipient || "",
        subject: item.subject || item.subiect || item.title || "(Fără subiect)",
        date: item.date || item.data || item.timestamp || "",
        body: item.body || item.content || item.text || item.snippet || "",
        attachments: Array.isArray(item.attachments) ? item.attachments.length : Number(item.attachments) || 0,
        source: sourceName,
      })
    );
  }

  function normalizeEmail(raw) {
    const parsedDate = raw.date ? new Date(raw.date) : null;
    const timestamp = parsedDate && !isNaN(parsedDate.getTime()) ? parsedDate.getTime() : 0;

    const email = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      from: String(raw.from || "Necunoscut").trim(),
      to: String(raw.to || "").trim(),
      subject: String(raw.subject || "(Fără subiect)").trim(),
      dateStr: raw.date ? String(raw.date).trim() : "Dată necunoscută",
      timestamp,
      body: String(raw.body || "").trim(),
      attachments: Number(raw.attachments) || 0,
      source: raw.source || "manual",
      category: "Altele",
      priority: 1,
      manualCategory: false,
    };
    return classifyEmail(email);
  }

  // --- Classification & Sorting ---

  function classifyEmail(email) {
    if (email.manualCategory) return email;

    const haystacks = {
      from: email.from.toLowerCase(),
      subject: email.subject.toLowerCase(),
      body: email.body.toLowerCase(),
      any: `${email.from} ${email.subject} ${email.body}`.toLowerCase(),
    };

    for (const rule of state.rules) {
      const target = haystacks[rule.field] || haystacks.any;
      const matched = rule.keywords.some((kw) => kw && target.includes(kw.toLowerCase()));
      if (matched) {
        email.category = rule.category;
        email.priority = Number(rule.priority) || 2;
        return email;
      }
    }

    email.category = "Altele";
    email.priority = 1;
    return email;
  }

  function reclassifyAll() {
    state.emails = state.emails.map((mail) => classifyEmail(mail));
    render();
  }

  function getFilteredEmails() {
    const q = state.search.trim().toLowerCase();
    const list = state.emails.filter((m) => {
      if (state.activeCategory !== "Toate" && m.category !== state.activeCategory) return false;
      if (state.filterAttachments && m.attachments <= 0) return false;
      if (state.filterHighPriority && m.priority < 3) return false;
      if (q) {
        const hay = `${m.from} ${m.subject} ${m.body} ${m.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = state.sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      switch (state.sortBy) {
        case "date":
          return (a.timestamp - b.timestamp) * dir;
        case "priority":
          return (a.priority - b.priority || a.timestamp - b.timestamp) * dir;
        case "sender":
          return a.from.localeCompare(b.from, "ro") * dir;
        case "subject":
          return a.subject.localeCompare(b.subject, "ro") * dir;
        case "category":
          return a.category.localeCompare(b.category, "ro") * dir;
        default:
          return 0;
      }
    });
    return list;
  }

  // --- Rendering ---

  function formatShortDate(email) {
    if (!email.timestamp) return "—";
    return new Intl.DateTimeFormat("ro-RO", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(email.timestamp));
  }

  function priorityLabel(p) {
    if (p >= 3) return "Ridicată";
    if (p === 2) return "Medie";
    return "Scăzută";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderCategories() {
    const counts = { Toate: state.emails.length };
    for (const c of CATEGORIES) {
      if (c.name !== "Toate") counts[c.name] = 0;
    }
    for (const m of state.emails) {
      counts[m.category] = (counts[m.category] || 0) + 1;
    }

    el.categoryList.innerHTML = CATEGORIES.map((c) => {
      const active = state.activeCategory === c.name ? "active" : "";
      return `
        <li class="category-item ${active}" data-cat="${escapeHtml(c.name)}">
          <span class="category-left">
            <span class="dot" style="background:${c.color}"></span>
            <span>${escapeHtml(c.name)}</span>
          </span>
          <span class="count-pill">${counts[c.name] || 0}</span>
        </li>
      `;
    }).join("");
  }

  function renderList(filtered) {
    if (state.emails.length === 0) {
      el.emailList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📥</div>
          <h2>Trage fișierele aici</h2>
          <p>Suportă <code>.eml</code>, <code>.mbox</code>, <code>.csv</code> și <code>.json</code> (procesare 100% locală).</p>
          <button id="emptyDemoBtnInline" class="btn btn-primary" type="button">Încarcă 12 mailuri demo</button>
        </div>
      `;
      document.getElementById("emptyDemoBtnInline")?.addEventListener("click", loadDemoEmails);
      return;
    }

    if (filtered.length === 0) {
      el.emailList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🔎</div>
          <p>Niciun mail nu corespunde filtrelor curente.</p>
        </div>
      `;
      return;
    }

    el.emailList.innerHTML = filtered
      .map((m) => {
        const selected = m.id === state.selectedId ? "selected" : "";
        const att = m.attachments > 0 ? `<span class="badge">📎 ${m.attachments}</span>` : "";
        return `
          <article class="email-card ${selected}" data-id="${escapeHtml(m.id)}">
            <div class="email-card-top">
              <span class="email-sender">${escapeHtml(m.from)}</span>
              <span class="email-date">${escapeHtml(formatShortDate(m))}</span>
            </div>
            <div class="email-subject">${escapeHtml(m.subject)}</div>
            <div class="email-meta">
              <span class="badge">${escapeHtml(m.category)}</span>
              <span class="badge priority-${m.priority}">${priorityLabel(m.priority)}</span>
              ${att}
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderPreview() {
    const mail = state.emails.find((m) => m.id === state.selectedId);
    if (!mail) {
      el.previewPane.innerHTML = `
        <div class="empty-preview">
          <p>Selectează un mail din listă pentru a vedea detaliile și categoria detectată.</p>
        </div>
      `;
      return;
    }

    const catOptions = CATEGORIES.filter((c) => c.name !== "Toate")
      .map(
        (c) =>
          `<option value="${escapeHtml(c.name)}" ${c.name === mail.category ? "selected" : ""}>${escapeHtml(
            c.name
          )}</option>`
      )
      .join("");

    el.previewPane.innerHTML = `
      <div class="preview-header">
        <h2 class="preview-subject">${escapeHtml(mail.subject)}</h2>
        <div class="preview-meta-grid">
          <span class="meta-label">De la:</span><span>${escapeHtml(mail.from)}</span>
          <span class="meta-label">Către:</span><span>${escapeHtml(mail.to || "—")}</span>
          <span class="meta-label">Data:</span><span>${escapeHtml(mail.dateStr)}</span>
          <span class="meta-label">Sursă:</span><span>${escapeHtml(mail.source)}</span>
        </div>
        <div class="preview-actions">
          <label class="meta-label" for="manualCatSelect">Categorie:</label>
          <select id="manualCatSelect" class="btn btn-secondary">${catOptions}</select>
          <span class="badge priority-${mail.priority}">Prioritate: ${priorityLabel(mail.priority)}</span>
          ${mail.attachments > 0 ? `<span class="badge">📎 ${mail.attachments} atașament(e)</span>` : ""}
        </div>
      </div>
      <div class="preview-body">${escapeHtml(mail.body || "(Conținut gol)")}</div>
    `;

    document.getElementById("manualCatSelect")?.addEventListener("change", (e) => {
      mail.category = e.target.value;
      mail.manualCategory = true;
      render();
    });
  }

  function renderStats(filtered) {
    el.statTotal.textContent = state.emails.length;
    el.statVisible.textContent = filtered.length;
    const uniqueSenders = new Set(state.emails.map((m) => m.from.toLowerCase()));
    el.statSenders.textContent = uniqueSenders.size;
    el.exportBtn.disabled = filtered.length === 0;
  }

  function render() {
    const filtered = getFilteredEmails();
    renderCategories();
    renderList(filtered);
    renderPreview();
    renderStats(filtered);
  }

  function renderRulesModal() {
    el.rulesList.innerHTML = state.rules
      .map(
        (r) => `
        <div class="rule-row">
          <div>
            <strong>${escapeHtml(r.category)}</strong>
            <span class="badge priority-${r.priority}">${priorityLabel(r.priority)}</span>
            <div class="subtitle">Câmp: ${escapeHtml(r.field)} · Cuvinte: ${escapeHtml(r.keywords.join(", "))}</div>
          </div>
          <button class="btn btn-ghost" data-del-rule="${escapeHtml(r.id)}" type="button">Șterge</button>
        </div>
      `
      )
      .join("");
  }

  // --- File Loading ---

  async function handleFiles(fileList) {
    const files = Array.from(fileList);
    if (!files.length) return;

    const imported = [];
    for (const file of files) {
      const ext = file.name.split(".").pop().toLowerCase();
      if (!["eml", "mbox", "csv", "json", "txt"].includes(ext)) continue;
      const text = await file.text();
      try {
        if (ext === "eml" || ext === "txt") {
          imported.push(parseEml(text, file.name));
        } else if (ext === "mbox") {
          imported.push(...parseMbox(text, file.name));
        } else if (ext === "csv") {
          imported.push(...parseCsv(text, file.name));
        } else if (ext === "json") {
          imported.push(...parseJson(text, file.name));
        }
      } catch (err) {
        console.error(`Eroare la parsarea ${file.name}:`, err);
      }
    }

    if (imported.length) {
      state.emails.push(...imported);
      state.selectedId = imported[0].id;
      render();
    }
  }

  function loadDemoEmails() {
    const now = Date.now();
    const h = 3600 * 1000;
    const demo = [
      {
        from: "Enel Energie <facturi@enel.ro>",
        to: "tu@exemplu.ro",
        subject: "Factură nouă emisă - Scadență 15 zile",
        date: new Date(now - 2 * h).toISOString(),
        body: "Bună ziua,\n\nFactura dvs. pentru luna curentă în valoare de 245,80 RON a fost emisă. Vă rugăm să efectuați plata până la data scadenței.",
        attachments: 1,
        source: "demo",
      },
      {
        from: "Andrei Popescu <andrei@companie.ro>",
        to: "echipa@companie.ro",
        subject: "URGENT: Deadline proiect client până azi la 18:00",
        date: new Date(now - 4 * h).toISOString(),
        body: "Salut,\n\nAvem nevoie de livrarea finală pentru raportul de sprint până azi la ora 18:00. Verificați task-urile din Jira.",
        attachments: 0,
        source: "demo",
      },
      {
        from: "GitHub <noreply@github.com>",
        to: "dev@exemplu.ro",
        subject: "[mail-sorter] Pull Request #42 merged",
        date: new Date(now - 6 * h).toISOString(),
        body: "Notification: Pull request #42 has been merged into main branch.",
        attachments: 0,
        source: "demo",
      },
      {
        from: "eMAG <newsletter@emag.ro>",
        to: "tu@exemplu.ro",
        subject: "Ofertă specială: Reduceri de până la 40% la laptopuri!",
        date: new Date(now - 10 * h).toISOString(),
        body: "Profită de campania de promoții din acest weekend. Pentru dezabonare / unsubscribe click aici.",
        attachments: 0,
        source: "demo",
      },
      {
        from: "Maria Ionescu <maria.ionescu@gmail.com>",
        to: "tu@exemplu.ro",
        subject: "Planuri de vacanță pentru weekend?",
        date: new Date(now - 18 * h).toISOString(),
        body: "Salut! Ne vedem sâmbătă cu familia la munte? Anunță-mă dacă poți ajunge.",
        attachments: 2,
        source: "demo",
      },
      {
        from: "AWS Billing <no-reply@amazonaws.com>",
        to: "finance@companie.ro",
        subject: "AWS Invoice Available - Payment Confirmation",
        date: new Date(now - 26 * h).toISOString(),
        body: "Your monthly AWS invoice is ready. Payment was processed automatically.",
        attachments: 1,
        source: "demo",
      },
      {
        from: "Securitate Cont <security@google.com>",
        to: "tu@exemplu.ro",
        subject: "Alertă de securitate: Autentificare nouă pe Windows",
        date: new Date(now - 30 * h).toISOString(),
        body: "O nouă autentificare a fost detectată. Dacă nu ai fost tu, schimbă parola imediat.",
        attachments: 0,
        source: "demo",
      },
      {
        from: "HR Departament <hr@companie.ro>",
        to: "all@companie.ro",
        subject: "Invitație ședință lunară de proiect",
        date: new Date(now - 40 * h).toISOString(),
        body: "Vă invităm joi la ora 11:00 la ședința de aliniere pe proiectele Q4.",
        attachments: 1,
        source: "demo",
      },
      {
        from: "Booking.com <newsletter@booking.com>",
        to: "tu@exemplu.ro",
        subject: "Discount 20% la următoarele rezervări",
        date: new Date(now - 50 * h).toISOString(),
        body: "Ofertă limitată pentru destinații europene. Unsubscribe anytime.",
        attachments: 0,
        source: "demo",
      },
      {
        from: "Curier Express <notificari@curier.ro>",
        to: "tu@exemplu.ro",
        subject: "Coletul tău este în curs de livrare",
        date: new Date(now - 55 * h).toISOString(),
        body: "Curierul va ajunge astăzi între 12:00 și 15:00.",
        attachments: 0,
        source: "demo",
      },
      {
        from: "Elena Radu <elena@designstudio.ro>",
        to: "tu@exemplu.ro",
        subject: "Feedback mockup aplicație",
        date: new Date(now - 72 * h).toISOString(),
        body: "Am atașat ultima versiune a interfeței pentru proiect.",
        attachments: 3,
        source: "demo",
      },
      {
        from: "Sistem Backup <admin@server.local>",
        to: "ops@companie.ro",
        subject: "Raport zilnic server",
        date: new Date(now - 80 * h).toISOString(),
        body: "Backup-ul nocturn s-a finalizat cu succes fără erori.",
        attachments: 0,
        source: "demo",
      },
    ];

    state.emails = demo.map((d) => normalizeEmail(d));
    state.selectedId = state.emails[0]?.id || null;
    render();
  }

  // --- Export ---

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const rows = getFilteredEmails();
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Categorie", "Prioritate", "Expeditor", "Destinatar", "Subiect", "Data", "Atasamente", "Sursa"];
    const lines = [
      header.join(","),
      ...rows.map((m) =>
        [
          esc(m.category),
          esc(priorityLabel(m.priority)),
          esc(m.from),
          esc(m.to),
          esc(m.subject),
          esc(m.dateStr),
          m.attachments,
          esc(m.source),
        ].join(",")
      ),
    ];
    downloadFile("mailuri-sortate.csv", "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8");
  }

  function exportJson() {
    const rows = getFilteredEmails();
    downloadFile("mailuri-sortate.json", JSON.stringify(rows, null, 2), "application/json");
  }

  // --- Event Listeners ---

  el.fileInput.addEventListener("change", (e) => handleFiles(e.target.files));
  el.folderInput.addEventListener("change", (e) => handleFiles(e.target.files));
  el.loadDemoBtn.addEventListener("click", loadDemoEmails);
  el.emptyDemoBtn?.addEventListener("click", loadDemoEmails);

  el.categoryList.addEventListener("click", (e) => {
    const item = e.target.closest(".category-item");
    if (!item) return;
    state.activeCategory = item.dataset.cat;
    render();
  });

  el.emailList.addEventListener("click", (e) => {
    const card = e.target.closest(".email-card");
    if (!card) return;
    state.selectedId = card.dataset.id;
    render();
  });

  el.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    render();
  });

  el.sortBy.addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    render();
  });

  el.sortDirBtn.addEventListener("click", () => {
    state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
    el.sortDirBtn.textContent = state.sortDir === "desc" ? "↓" : "↑";
    render();
  });

  el.filterAttachments.addEventListener("change", (e) => {
    state.filterAttachments = e.target.checked;
    render();
  });

  el.filterHighPriority.addEventListener("change", (e) => {
    state.filterHighPriority = e.target.checked;
    render();
  });

  el.exportBtn.addEventListener("click", () => {
    el.exportMenu.classList.toggle("hidden");
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".dropdown")) el.exportMenu.classList.add("hidden");
  });

  el.exportCsvBtn.addEventListener("click", () => {
    el.exportMenu.classList.add("hidden");
    exportCsv();
  });

  el.exportJsonBtn.addEventListener("click", () => {
    el.exportMenu.classList.add("hidden");
    exportJson();
  });

  // Rules Modal
  el.rulesBtn.addEventListener("click", () => {
    renderRulesModal();
    el.rulesModal.classList.remove("hidden");
  });

  el.closeRulesBtn.addEventListener("click", () => el.rulesModal.classList.add("hidden"));

  el.addRuleForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const keywords = el.ruleKeywords.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!keywords.length) return;

    state.rules.unshift({
      id: `r-${Date.now()}`,
      keywords,
      field: el.ruleField.value,
      category: el.ruleCategory.value,
      priority: Number(el.rulePriority.value),
    });
    saveRules();
    el.ruleKeywords.value = "";
    renderRulesModal();
  });

  el.rulesList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-del-rule]");
    if (!btn) return;
    state.rules = state.rules.filter((r) => r.id !== btn.dataset.delRule);
    saveRules();
    renderRulesModal();
  });

  el.resetRulesBtn.addEventListener("click", () => {
    state.rules = structuredClone(DEFAULT_RULES);
    saveRules();
    renderRulesModal();
  });

  el.applyRulesBtn.addEventListener("click", () => {
    el.rulesModal.classList.add("hidden");
    reclassifyAll();
  });

  // Drag & Drop
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    el.dropOverlay.classList.remove("hidden");
  });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) el.dropOverlay.classList.add("hidden");
  });
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    el.dropOverlay.classList.add("hidden");
    if (e.dataTransfer?.files?.length) {
      handleFiles(e.dataTransfer.files);
    }
  });

  render();
})();
