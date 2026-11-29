/* =========================================================
   THE GANGLEADERS — CONFIG BLOCK (EDIT THESE 3 VALUES)
   ========================================================= */
const PLACEHOLDER_ANON_KEY = "PASTE_YOUR_SUPABASE_ANON_KEY_HERE";

const CONFIG = {
  // 1. Change this to your friend group's secret passcode (e.g. "1234")
  GROUP_PASSCODE: "raghumaksudu",

  // 2. Paste your Supabase Project URL (Settings -> API)
  SUPABASE_URL: "https://qrayzofxagiapffimzmp.supabase.co",

  // 3. Paste your Supabase anon / publishable key (Settings -> API)
  SUPABASE_ANON_KEY: "sb_publishable_wueBhafvcGkPKff_X5uXpQ_vyeGJjJb",

  // Compression & anti-spam settings
  MAX_IMAGE_DIMENSION: 1200,
  JPEG_QUALITY: 0.78,
  MESSAGE_COOLDOWN_SECONDS: 25,
};

/* =========================================================
   STATE & SUPABASE INIT
   ========================================================= */
const hasSupabaseLib = Boolean(
  window.supabase && typeof window.supabase.createClient === "function"
);
const hasUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(
  (CONFIG.SUPABASE_URL || "").trim()
);
const hasKey =
  typeof CONFIG.SUPABASE_ANON_KEY === "string" &&
  CONFIG.SUPABASE_ANON_KEY.length > 20 &&
  CONFIG.SUPABASE_ANON_KEY !== PLACEHOLDER_ANON_KEY &&
  !CONFIG.SUPABASE_ANON_KEY.startsWith("PASTE_");

const isConfigured = hasSupabaseLib && hasUrl && hasKey;

let db = null;
let realtimeChannel = null;

if (isConfigured) {
  try {
    db = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  } catch (err) {
    console.error("Supabase init error:", err);
    db = null;
  }
} else {
  console.warn("Supabase not configured:", { hasSupabaseLib, hasUrl, hasKey });
}

const state = {
  memories: [],
  messages: [],
  comments: [],
  activeMemoryId: null,
  compressedBlob: null,
  cooldownTimer: null,
};

const STORAGE_AUTH_KEY = "gangleaders_unlocked_v1";
const STORAGE_COOLDOWN_KEY = "gangleaders_last_msg_ts";

/* =========================================================
   DOM ELEMENTS
   ========================================================= */
const el = {
  gate: document.getElementById("gate"),
  gateForm: document.getElementById("gate-form"),
  passcodeInput: document.getElementById("passcode-input"),
  gateError: document.getElementById("gate-error"),
  app: document.getElementById("app"),
  configBanner: document.getElementById("config-banner"),
  lockBtn: document.getElementById("lock-btn"),

  tabMemories: document.getElementById("tab-memories"),
  tabMessages: document.getElementById("tab-messages"),
  panelMemories: document.getElementById("panel-memories"),
  panelMessages: document.getElementById("panel-messages"),
  memoryCount: document.getElementById("memory-count"),
  messageCount: document.getElementById("message-count"),

  openUploadBtn: document.getElementById("open-upload-btn"),
  uploadDrawer: document.getElementById("upload-drawer"),
  closeUploadBtn: document.getElementById("close-upload-btn"),
  memoryForm: document.getElementById("memory-form"),
  photoInput: document.getElementById("photo-input"),
  photoPreviewWrap: document.getElementById("photo-preview-wrap"),
  photoPreview: document.getElementById("photo-preview"),
  photoMeta: document.getElementById("photo-meta"),
  captionInput: document.getElementById("caption-input"),
  dateInput: document.getElementById("date-input"),
  tagInput: document.getElementById("tag-input"),
  uploadSubmitBtn: document.getElementById("upload-submit-btn"),
  uploadStatus: document.getElementById("upload-status"),
  memoryGrid: document.getElementById("memory-grid"),
  memoryEmpty: document.getElementById("memory-empty"),

  messageForm: document.getElementById("message-form"),
  messageInput: document.getElementById("message-input"),
  charCount: document.getElementById("char-count"),
  messageSubmitBtn: document.getElementById("message-submit-btn"),
  messageStatus: document.getElementById("message-status"),
  messageFeed: document.getElementById("message-feed"),
  messageEmpty: document.getElementById("message-empty"),

  lightbox: document.getElementById("lightbox"),
  lightboxClose: document.getElementById("lightbox-close"),
  lightboxImg: document.getElementById("lightbox-img"),
  lightboxIndex: document.getElementById("lightbox-index"),
  lightboxCaption: document.getElementById("lightbox-caption"),
  lightboxDate: document.getElementById("lightbox-date"),
  lightboxTag: document.getElementById("lightbox-tag"),
  lightboxCommentCount: document.getElementById("lightbox-comment-count"),
  lightboxCommentList: document.getElementById("lightbox-comment-list"),
  commentForm: document.getElementById("comment-form"),
  commentAuthor: document.getElementById("comment-author"),
  commentInput: document.getElementById("comment-input"),
  commentSubmitBtn: document.getElementById("comment-submit-btn"),
  commentStatus: document.getElementById("comment-status"),
};

/* =========================================================
   UTILITIES
   ========================================================= */
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return dateStr;
  return d
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    .toUpperCase();
}

function formatTimestamp(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  return d
    .toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    })
    .toUpperCase();
}

function setTodayDate() {
  if (!el.dateInput) return;
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  el.dateInput.value = `${yyyy}-${mm}-${dd}`;
}

/* =========================================================
   CLIENT-SIDE IMAGE COMPRESSION (HTML5 CANVAS)
   ========================================================= */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image format."));
      img.onload = () => {
        let { width, height } = img;
        const maxDim = CONFIG.MAX_IMAGE_DIMENSION;

        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error("Compression failed."));
            resolve({ blob, width, height });
          },
          "image/jpeg",
          CONFIG.JPEG_QUALITY
        );
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* =========================================================
   PASSCODE GATE & TABS
   ========================================================= */
function unlockApp() {
  if (el.gate) el.gate.hidden = true;
  if (el.app) el.app.hidden = false;

  if (!db) {
    if (el.configBanner) {
      el.configBanner.hidden = false;
      el.configBanner.textContent = !hasSupabaseLib
        ? "SUPABASE LIBRARY FAILED TO LOAD — CHECK YOUR INTERNET OR SCRIPT TAG."
        : "SETUP MODE: Paste your Supabase URL & Anon Key at the top of app.js.";
    }
  } else {
    if (el.configBanner) el.configBanner.hidden = true;
    loadAllData();
    subscribeRealtime();
  }
  updateCooldownUI();
}

function lockApp() {
  localStorage.removeItem(STORAGE_AUTH_KEY);
  clearInterval(state.cooldownTimer);
  if (el.app) el.app.hidden = true;
  if (el.gate) el.gate.hidden = false;
  if (el.passcodeInput) el.passcodeInput.value = "";
  if (el.gateError) el.gateError.hidden = true;
}

if (el.gateForm) {
  el.gateForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const entered = (el.passcodeInput ? el.passcodeInput.value : "").trim();
    if (entered === CONFIG.GROUP_PASSCODE) {
      localStorage.setItem(STORAGE_AUTH_KEY, "1");
      if (el.gateError) el.gateError.hidden = true;
      unlockApp();
    } else if (el.gateError) {
      el.gateError.textContent = "WRONG PASSCODE. PRINCIPAL SIR SAYS NO.";
      el.gateError.hidden = false;
      if (el.passcodeInput) el.passcodeInput.select();
    }
  });
}

if (el.lockBtn) {
  el.lockBtn.addEventListener("click", lockApp);
}

function switchTab(target) {
  const isMem = target === "memories";
  if (el.tabMemories) el.tabMemories.classList.toggle("is-active", isMem);
  if (el.tabMessages) el.tabMessages.classList.toggle("is-active", !isMem);
  if (el.panelMemories) el.panelMemories.hidden = !isMem;
  if (el.panelMessages) el.panelMessages.hidden = isMem;
}

if (el.tabMemories) el.tabMemories.addEventListener("click", () => switchTab("memories"));
if (el.tabMessages) el.tabMessages.addEventListener("click", () => switchTab("messages"));

/* =========================================================
   RENDERING
   ========================================================= */
function renderMemories() {
  if (el.memoryCount) el.memoryCount.textContent = state.memories.length;

  if (state.memories.length === 0) {
    if (el.memoryGrid) el.memoryGrid.innerHTML = "";
    if (el.memoryEmpty) el.memoryEmpty.hidden = false;
    return;
  }

  if (el.memoryEmpty) el.memoryEmpty.hidden = true;
  const total = state.memories.length;

  if (el.memoryGrid) {
    el.memoryGrid.innerHTML = state.memories
      .map((item, idx) => {
        const frameNum = String(total - idx).padStart(3, "0");
        const tagHtml = item.location_tag
          ? `<span class="memory-tag">${escapeHtml(item.location_tag)}</span>`
          : "";
        const cCount = state.comments.filter(
          (c) => String(c.memory_id) === String(item.id)
        ).length;
        return `
          <article class="memory-card" data-id="${escapeHtml(item.id)}" data-frame="${frameNum}">
            <div class="memory-card-top">
              <span>FRAME #${frameNum}</span>
              <span>${formatDate(item.memory_date)}</span>
            </div>
            <div class="memory-frame">
              <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.caption)}" loading="lazy" />
            </div>
            <p class="memory-caption">${escapeHtml(item.caption)}</p>
            ${tagHtml}
            <p class="memory-comment-count">${cCount} ${cCount === 1 ? "COMMENT" : "COMMENTS"}</p>
          </article>
        `;
      })
      .join("");
  }
}

function renderMessages() {
  if (el.messageCount) el.messageCount.textContent = state.messages.length;

  if (state.messages.length === 0) {
    if (el.messageFeed) el.messageFeed.innerHTML = "";
    if (el.messageEmpty) el.messageEmpty.hidden = false;
    return;
  }

  if (el.messageEmpty) el.messageEmpty.hidden = true;
  const total = state.messages.length;

  if (el.messageFeed) {
    el.messageFeed.innerHTML = state.messages
      .map((msg, idx) => {
        const slipNum = String(total - idx).padStart(3, "0");
        return `
          <article class="slip-card">
            <div class="slip-header">
              <span>SLIP #${slipNum} // ANONYMOUS</span>
              <span>${formatTimestamp(msg.created_at)}</span>
            </div>
            <p class="slip-body">${escapeHtml(msg.content)}</p>
          </article>
        `;
      })
      .join("");
  }
}

/* =========================================================
   LIGHTBOX & COMMENTS
   ========================================================= */
function getCommentsForMemory(memoryId) {
  return state.comments.filter((c) => String(c.memory_id) === String(memoryId));
}

function renderLightboxComments(memoryId) {
  const list = getCommentsForMemory(memoryId);
  if (el.lightboxCommentCount) el.lightboxCommentCount.textContent = list.length;

  if (!el.lightboxCommentList) return;

  if (list.length === 0) {
    el.lightboxCommentList.innerHTML = `<p class="preview-meta">NO COMMENTS YET. START THE THREAD.</p>`;
    return;
  }

  el.lightboxCommentList.innerHTML = list
    .map(
      (c) => `
      <div class="comment-item">
        <div class="comment-head">
          <span>${escapeHtml(c.author_tag || "GANGLEADER")}</span>
          <span>${formatTimestamp(c.created_at)}</span>
        </div>
        <p class="comment-body">${escapeHtml(c.body)}</p>
      </div>
    `
    )
    .join("");
}

function openLightbox(memory, frameNum) {
  state.activeMemoryId = memory.id;
  if (el.lightboxIndex) el.lightboxIndex.textContent = `FRAME #${frameNum}`;
  if (el.lightboxImg) el.lightboxImg.src = memory.image_url;
  if (el.lightboxCaption) el.lightboxCaption.textContent = memory.caption;
  if (el.lightboxDate) el.lightboxDate.textContent = formatDate(memory.memory_date);
  if (el.lightboxTag) el.lightboxTag.textContent = memory.location_tag ? `// ${memory.location_tag}` : "";
  if (el.commentStatus) el.commentStatus.textContent = "";
  renderLightboxComments(memory.id);
  if (el.lightbox) el.lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  state.activeMemoryId = null;
  if (el.lightbox) el.lightbox.hidden = true;
  if (el.lightboxImg) el.lightboxImg.src = "";
  document.body.style.overflow = "";
}

if (el.memoryGrid) {
  el.memoryGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".memory-card");
    if (!card) return;
    const found = state.memories.find((m) => String(m.id) === String(card.dataset.id));
    if (found) openLightbox(found, card.dataset.frame);
  });
}

if (el.lightboxClose) el.lightboxClose.addEventListener("click", closeLightbox);
if (el.lightbox) {
  el.lightbox.addEventListener("click", (e) => {
    if (e.target === el.lightbox) closeLightbox();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && el.lightbox && !el.lightbox.hidden) closeLightbox();
});

if (el.commentForm) {
  el.commentForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!db || state.activeMemoryId === null) return;

    const body = (el.commentInput ? el.commentInput.value : "").trim();
    const authorTag = (el.commentAuthor ? el.commentAuthor.value : "").trim();
    if (!body) return;

    if (el.commentSubmitBtn) el.commentSubmitBtn.disabled = true;
    if (el.commentStatus) el.commentStatus.textContent = "POSTING...";

    try {
      const { data: inserted, error } = await db
        .from("comments")
        .insert([
          {
            memory_id: state.activeMemoryId,
            author_tag: authorTag || null,
            body,
          },
        ])
        .select()
        .single();
      if (error) throw error;

      if (inserted && !state.comments.some((c) => String(c.id) === String(inserted.id))) {
        state.comments.push(inserted);
        renderLightboxComments(state.activeMemoryId);
        renderMemories();
      }

      if (el.commentInput) el.commentInput.value = "";
      if (el.commentStatus) el.commentStatus.textContent = "";
    } catch (err) {
      if (el.commentStatus) el.commentStatus.textContent = `FAILED: ${err.message}`;
    } finally {
      if (el.commentSubmitBtn) el.commentSubmitBtn.disabled = false;
    }
  });
}

/* =========================================================
   PHOTO UPLOAD FLOW
   ========================================================= */
if (el.openUploadBtn) {
  el.openUploadBtn.addEventListener("click", () => {
    if (!el.uploadDrawer) return;
    el.uploadDrawer.hidden = !el.uploadDrawer.hidden;
    if (!el.uploadDrawer.hidden) setTodayDate();
  });
}

if (el.closeUploadBtn) {
  el.closeUploadBtn.addEventListener("click", () => {
    if (el.uploadDrawer) el.uploadDrawer.hidden = true;
  });
}

if (el.photoInput) {
  el.photoInput.addEventListener("change", async () => {
    const file = el.photoInput.files[0];
    state.compressedBlob = null;
    if (!file) {
      if (el.photoPreviewWrap) el.photoPreviewWrap.hidden = true;
      return;
    }

    if (el.uploadStatus) el.uploadStatus.textContent = "COMPRESSING PHOTO...";
    try {
      const { blob, width, height } = await compressImage(file);
      state.compressedBlob = blob;
      if (el.photoPreview) el.photoPreview.src = URL.createObjectURL(blob);
      const kb = Math.round(blob.size / 1024);
      if (el.photoMeta) el.photoMeta.textContent = `READY: ${width}x${height}px (${kb} KB)`;
      if (el.photoPreviewWrap) el.photoPreviewWrap.hidden = false;
      if (el.uploadStatus) el.uploadStatus.textContent = "";
    } catch (err) {
      if (el.uploadStatus) el.uploadStatus.textContent = err.message;
    }
  });
}

if (el.memoryForm) {
  el.memoryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!db) {
      if (el.uploadStatus) el.uploadStatus.textContent = "ADD SUPABASE KEYS IN app.js FIRST.";
      return;
    }
    if (!state.compressedBlob) {
      if (el.uploadStatus) el.uploadStatus.textContent = "CHOOSE A PHOTO FIRST.";
      return;
    }

    const caption = (el.captionInput ? el.captionInput.value : "").trim();
    const memoryDate = el.dateInput ? el.dateInput.value : "";
    const locationTag = (el.tagInput ? el.tagInput.value : "").trim();
    if (!caption || !memoryDate) return;

    if (el.uploadSubmitBtn) el.uploadSubmitBtn.disabled = true;
    if (el.uploadStatus) el.uploadStatus.textContent = "UPLOADING TO ARCHIVE...";

    try {
      const fileName = `frame_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`;

      const { error: storageError } = await db.storage
        .from("memories")
        .upload(fileName, state.compressedBlob, {
          contentType: "image/jpeg",
          cacheControl: "31536000",
        });
      if (storageError) throw storageError;

      const { data: urlData } = db.storage.from("memories").getPublicUrl(fileName);

      const { data: inserted, error: dbError } = await db
        .from("memories")
        .insert([
          {
            image_url: urlData.publicUrl,
            caption,
            memory_date: memoryDate,
            location_tag: locationTag || null,
          },
        ])
        .select()
        .single();
      if (dbError) throw dbError;

      if (inserted && !state.memories.some((m) => String(m.id) === String(inserted.id))) {
        state.memories.unshift(inserted);
        renderMemories();
      }

      el.memoryForm.reset();
      state.compressedBlob = null;
      if (el.photoPreviewWrap) el.photoPreviewWrap.hidden = true;
      if (el.uploadStatus) el.uploadStatus.textContent = "";
      if (el.uploadDrawer) el.uploadDrawer.hidden = true;
    } catch (err) {
      if (el.uploadStatus) el.uploadStatus.textContent = `UPLOAD FAILED: ${err.message}`;
    } finally {
      if (el.uploadSubmitBtn) el.uploadSubmitBtn.disabled = false;
    }
  });
}

/* =========================================================
   ANONYMOUS MESSAGES + COOLDOWN
   ========================================================= */
if (el.messageInput) {
  el.messageInput.addEventListener("input", () => {
    if (el.charCount) el.charCount.textContent = el.messageInput.value.length;
  });
}

function getRemainingCooldown() {
  const lastTs = Number(localStorage.getItem(STORAGE_COOLDOWN_KEY) || 0);
  const elapsedSec = Math.floor((Date.now() - lastTs) / 1000);
  return Math.max(0, CONFIG.MESSAGE_COOLDOWN_SECONDS - elapsedSec);
}

function updateCooldownUI() {
  clearInterval(state.cooldownTimer);
  const tick = () => {
    const rem = getRemainingCooldown();
    if (rem > 0) {
      if (el.messageSubmitBtn) {
        el.messageSubmitBtn.disabled = true;
        el.messageSubmitBtn.textContent = `WAIT ${rem}S`;
      }
    } else {
      if (el.messageSubmitBtn) {
        el.messageSubmitBtn.disabled = false;
        el.messageSubmitBtn.textContent = "DROP SLIP";
      }
      clearInterval(state.cooldownTimer);
    }
  };
  tick();
  if (getRemainingCooldown() > 0) {
    state.cooldownTimer = setInterval(tick, 1000);
  }
}

if (el.messageForm) {
  el.messageForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!db) {
      if (el.messageStatus) el.messageStatus.textContent = "ADD SUPABASE KEYS IN app.js FIRST.";
      return;
    }
    if (getRemainingCooldown() > 0) {
      updateCooldownUI();
      return;
    }

    const content = (el.messageInput ? el.messageInput.value : "").trim();
    if (!content) return;

    if (el.messageSubmitBtn) el.messageSubmitBtn.disabled = true;
    if (el.messageStatus) el.messageStatus.textContent = "DROPPING SLIP...";

    try {
      const { data: inserted, error } = await db
        .from("messages")
        .insert([{ content }])
        .select()
        .single();
      if (error) throw error;

      if (inserted && !state.messages.some((m) => String(m.id) === String(inserted.id))) {
        state.messages.unshift(inserted);
        renderMessages();
      }

      localStorage.setItem(STORAGE_COOLDOWN_KEY, String(Date.now()));
      if (el.messageInput) el.messageInput.value = "";
      if (el.charCount) el.charCount.textContent = "0";
      if (el.messageStatus) el.messageStatus.textContent = "";
      updateCooldownUI();
    } catch (err) {
      if (el.messageStatus) el.messageStatus.textContent = `FAILED: ${err.message}`;
      if (el.messageSubmitBtn) el.messageSubmitBtn.disabled = false;
    }
  });
}

/* =========================================================
   SUPABASE LOAD & REALTIME SYNC
   ========================================================= */
async function loadAllData() {
  if (!db) return;

  try {
    const [memRes, msgRes, comRes] = await Promise.all([
      db.from("memories").select("*").order("created_at", { ascending: false }),
      db.from("messages").select("*").order("created_at", { ascending: false }),
      db.from("comments").select("*").order("created_at", { ascending: true }),
    ]);

    if (memRes.error) console.error("Failed to load memories:", memRes.error);
    if (msgRes.error) console.error("Failed to load messages:", msgRes.error);
    if (comRes.error) console.error("Failed to load comments:", comRes.error);

    state.memories = memRes.data || [];
    state.messages = msgRes.data || [];
    state.comments = comRes.data || [];

    renderMemories();
    renderMessages();
  } catch (err) {
    console.error("Archive load error:", err);
  }
}

function subscribeRealtime() {
  if (!db || realtimeChannel) return;

  realtimeChannel = db
    .channel("gangleaders-realtime")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "memories" },
      (payload) => {
        const item = payload.new;
        if (item && !state.memories.some((m) => String(m.id) === String(item.id))) {
          state.memories.unshift(item);
          renderMemories();
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages" },
      (payload) => {
        const msg = payload.new;
        if (msg && !state.messages.some((m) => String(m.id) === String(msg.id))) {
          state.messages.unshift(msg);
          renderMessages();
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "comments" },
      (payload) => {
        const comment = payload.new;
        if (comment && !state.comments.some((c) => String(c.id) === String(comment.id))) {
          state.comments.push(comment);
          renderMemories();
          if (
            state.activeMemoryId !== null &&
            String(state.activeMemoryId) === String(comment.memory_id)
          ) {
            renderLightboxComments(state.activeMemoryId);
          }
        }
      }
    )
    .subscribe();
}

/* =========================================================
   INIT (AUTO-UNLOCK IF ALREADY AUTHENTICATED)
   ========================================================= */
if (localStorage.getItem(STORAGE_AUTH_KEY) === "1") {
  unlockApp();
} else {
  if (el.gate) el.gate.hidden = false;
  if (el.app) el.app.hidden = true;
}
