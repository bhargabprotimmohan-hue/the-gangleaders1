/* =========================================================
   THE GANGLEADERS — CONFIG BLOCK (EDIT THESE 3 VALUES)
   ========================================================= */
const CONFIG = {
  // 1. Change this to your friend group's secret passcode
  GROUP_PASSCODE: "raghumaksudu",

  // 2. Paste your Supabase Project URL (Settings -> API)
  SUPABASE_URL: "https://qrayzofxagiapffimzmp.supabase.co",

  // 3. Paste your Supabase anon public key (Settings -> API)
  SUPABASE_ANON_KEY: "sb_publishable_wueBhafvcGkPKff_X5uXpQ_vyeGJjJb",

  // Compression & anti-spam settings
  MAX_IMAGE_DIMENSION: 1200,
  JPEG_QUALITY: 0.78,
  MESSAGE_COOLDOWN_SECONDS: 25,
};

/* =========================================================
   STATE & SUPABASE INIT
   ========================================================= */
const isConfigured =
  CONFIG.SUPABASE_URL.startsWith("https://") &&
  CONFIG.SUPABASE_ANON_KEY !== "YOUR_SUPABASE_ANON_KEY" &&
  CONFIG.SUPABASE_ANON_KEY.length > 20;

const db = isConfigured
  ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY)
  : null;

const state = {  lightboxCommentCount: document.getElementById("lightbox-comment-count"),
  lightboxCommentList: document.getElementById("lightbox-comment-list"),
  commentForm: document.getElementById("comment-form"),
  commentAuthor: document.getElementById("comment-author"),
  commentInput: document.getElementById("comment-input"),
  commentSubmitBtn: document.getElementById("comment-submit-btn"),
  commentStatus: document.getElementById("comment-status"),
               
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
  el.gate.hidden = true;
  el.app.hidden = false;
  if (!isConfigured) {
    el.configBanner.hidden = false;
  } else {
    loadAllData();
    subscribeRealtime();
  }
  updateCooldownUI();
}

function lockApp() {
  localStorage.removeItem(STORAGE_AUTH_KEY);
  el.app.hidden = true;
  el.gate.hidden = false;
  el.passcodeInput.value = "";
  el.gateError.hidden = true;
}

el.gateForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const entered = el.passcodeInput.value.trim();
  if (entered === CONFIG.GROUP_PASSCODE) {
    localStorage.setItem(STORAGE_AUTH_KEY, "1");
    el.gateError.hidden = true;
    unlockApp();
  } else {
    el.gateError.textContent = "WRONG PASSCODE. PRINCIPAL SIR SAYS NO.";
    el.gateError.hidden = false;
    el.passcodeInput.select();
  }
});

el.lockBtn.addEventListener("click", lockApp);

function switchTab(target) {
  const isMem = target === "memories";
  el.tabMemories.classList.toggle("is-active", isMem);
  el.tabMessages.classList.toggle("is-active", !isMem);
  el.panelMemories.hidden = !isMem;
  el.panelMessages.hidden = isMem;
}

el.tabMemories.addEventListener("click", () => switchTab("memories"));
el.tabMessages.addEventListener("click", () => switchTab("messages"));

/* =========================================================
   RENDERING
   ========================================================= */
function renderMemories(      const cCount = state.comments.filter((c) => c.memory_id === item.id).length;
  el.memoryCount.textContent = state.memories.length;

  if (state.memories.length === 0) {
    el.memoryGrid.innerHTML = "";
    el.memoryEmpty.hidden = false;
    return;
  }

  el.memoryEmpty.hidden = true;
  const total = state.memories.length;

  el.memoryGrid.innerHTML = state.memories
        .map((item, idx) => {
      const frameNum = String(total - idx).padStart(3, "0");
      const cCount = state.comments.filter((c) => c.memory_id === item.id).length;
      const tagHtml = item.location_tag
        ? `<span class="memory-tag">${escapeHtml(item.location_tag)}</span>`
        : "";
      return `
        <article class="memory-card" data-id="${item.id}" data-frame="${frameNum}">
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

function renderMessages() {
  el.messageCount.textContent = state.messages.length;

  if (state.messages.length === 0) {
    el.messageFeed.innerHTML = "";
    el.messageEmpty.hidden = false;
    return;
  }

  el.messageEmpty.hidden = true;
  const total = state.messages.length;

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
function getCommentsForMemory(memoryId) {
  return state.comments.filter((c) => c.memory_id === memoryId);
}

function renderLightboxComments(memoryId) {
  const list = getCommentsForMemory(memoryId);
  el.lightboxCommentCount.textContent = list.length;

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

el.commentForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!db || !state.activeMemoryId) return;

  const body = el.commentInput.value.trim();
  const authorTag = el.commentAuthor.value.trim();
  if (!body) return;

  el.commentSubmitBtn.disabled = true;
  el.commentStatus.textContent = "POSTING...";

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

    if (inserted && !state.comments.some((c) => c.id === inserted.id)) {
      state.comments.push(inserted);
      renderLightboxComments(state.activeMemoryId);
      renderMemories();
    }

    el.commentInput.value = "";
    el.commentStatus.textContent = "";
  } catch (err) {
    el.commentStatus.textContent = `FAILED: ${err.message}`;
  } finally {
    el.commentSubmitBtn.disabled = false;
  }
});

function openLightbox(memory, frameNum) {
  state.activeMemoryId = memory.id;
  el.lightboxIndex.textContent = `FRAME #${frameNum}`;
  el.lightboxImg.src = memory.image_url;
  el.lightboxCaption.textContent = memory.caption;
  el.lightboxDate.textContent = formatDate(memory.memory_date);
  el.lightboxTag.textContent = memory.location_tag ? `// ${memory.location_tag}` : "";
  el.commentStatus.textContent = "";
  renderLightboxComments(memory.id);
  el.lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  state.activeMemoryId = null;
  el.lightbox.hidden = true;
  el.lightboxImg.src = "";
  document.body.style.overflow = "";
}

/* =========================================================
   LIGHTBOX
   ========================================================= */
function openLightbox(memory, frameNum) {
  el.lightboxIndex.textContent = `FRAME #${frameNum}`;
  el.lightboxImg.src = memory.image_url;
  el.lightboxCaption.textContent = memory.caption;
  el.lightboxDate.textContent = formatDate(memory.memory_date);
  el.lightboxTag.textContent = memory.location_tag ? `// ${memory.location_tag}` : "";
  el.lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  el.lightbox.hidden = true;
  el.lightboxImg.src = "";
  document.body.style.overflow = "";
}

el.memoryGrid.addEventListener("click", (e) => {
  const card = e.target.closest(".memory-card");
  if (!card) return;
  const id = Number(card.dataset.id);
  const found = state.memories.find((m) => m.id === id);
  if (found) openLightbox(found, card.dataset.frame);
});

el.lightboxClose.addEventListener("click", closeLightbox);
el.lightbox.addEventListener("click", (e) => {
  if (e.target === el.lightbox) closeLightbox();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !el.lightbox.hidden) closeLightbox();
});

/* =========================================================
   PHOTO UPLOAD FLOW
   ========================================================= */
el.openUploadBtn.addEventListener("click", () => {
  el.uploadDrawer.hidden = !el.uploadDrawer.hidden;
  if (!el.uploadDrawer.hidden) setTodayDate();
});

el.closeUploadBtn.addEventListener("click", () => {
  el.uploadDrawer.hidden = true;
});

el.photoInput.addEventListener("change", async () => {
  const file = el.photoInput.files[0];
  state.compressedBlob = null;
  if (!file) {
    el.photoPreviewWrap.hidden = true;
    return;
  }

  el.uploadStatus.textContent = "COMPRESSING PHOTO...";
  try {
    const { blob, width, height } = await compressImage(file);
    state.compressedBlob = blob;
    el.photoPreview.src = URL.createObjectURL(blob);
    const kb = Math.round(blob.size / 1024);
    el.photoMeta.textContent = `READY: ${width}x${height}px (${kb} KB)`;
    el.photoPreviewWrap.hidden = false;
    el.uploadStatus.textContent = "";
  } catch (err) {
    el.uploadStatus.textContent = err.message;
  }
});

el.memoryForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!db) {
    el.uploadStatus.textContent = "ADD SUPABASE KEYS IN app.js FIRST.";
    return;
  }
  if (!state.compressedBlob) {
    el.uploadStatus.textContent = "CHOOSE A PHOTO FIRST.";
    return;
  }

  const caption = el.captionInput.value.trim();
  const memoryDate = el.dateInput.value;
  const locationTag = el.tagInput.value.trim();
  if (!caption || !memoryDate) return;

  el.uploadSubmitBtn.disabled = true;
  el.uploadStatus.textContent = "UPLOADING TO ARCHIVE...";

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

    if (inserted && !state.memories.some((m) => m.id === inserted.id)) {
      state.memories.unshift(inserted);
      renderMemories();
    }

    el.memoryForm.reset();
    state.compressedBlob = null;
    el.photoPreviewWrap.hidden = true;
    el.uploadStatus.textContent = "";
    el.uploadDrawer.hidden = true;
  } catch (err) {
    el.uploadStatus.textContent = `UPLOAD FAILED: ${err.message}`;
  } finally {
    el.uploadSubmitBtn.disabled = false;
  }
});

/* =========================================================
   ANONYMOUS MESSAGES + COOLDOWN
   ========================================================= */
el.messageInput.addEventListener("input", () => {
  el.charCount.textContent = el.messageInput.value.length;
});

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
      el.messageSubmitBtn.disabled = true;
      el.messageSubmitBtn.textContent = `WAIT ${rem}S`;
    } else {
      el.messageSubmitBtn.disabled = false;
      el.messageSubmitBtn.textContent = "DROP SLIP";
      clearInterval(state.cooldownTimer);
    }
  };
  tick();
  if (getRemainingCooldown() > 0) {
    state.cooldownTimer = setInterval(tick, 1000);
  }
}

el.messageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!db) {
    el.messageStatus.textContent = "ADD SUPABASE KEYS IN app.js FIRST.";
    return;
  }
  if (getRemainingCooldown() > 0) return;

  const content = el.messageInput.value.trim();
  if (!content) return;

  el.messageSubmitBtn.disabled = true;
  el.messageStatus.textContent = "POSTING...";

  try {
    const { data: inserted, error } = await db
      .from("messages")
      .insert([{ content }])
      .select()
      .single();
    if (error) throw error;

    if (inserted && !state.messages.some((m) => m.id === inserted.id)) {
      state.messages.unshift(inserted);
      renderMessages();
    }

    localStorage.setItem(STORAGE_COOLDOWN_KEY, String(Date.now()));
    el.messageInput.value = "";
    el.charCount.textContent = "0";
    el.messageStatus.textContent = "DROPPED.";
    setTimeout(() => (el.messageStatus.textContent = ""), 2500);
    updateCooldownUI();
  } catch (err) {
    el.messageStatus.textContent = `ERROR: ${err.message}`;
    el.messageSubmitBtn.disabled = false;
  }
});

/* =========================================================
   SUPABASE FETCH & REALTIME SYNC
   ========================================================= */
async function loadAllData() {
  const [memRes, msgRes] = await Promise.all([
    db.from("memories").select("*").order("created_at", { ascending: false }),
    db.from("messages").select("*").order("created_at", { ascending: false }),
  ]);

  if (!memRes.error && memRes.data) {
    state.memories = memRes.data;
    renderMemories();
  }
  if (!msgRes.error && msgRes.data) {
    state.messages = msgRes.data;
    renderMessages();
  }
}

function subscribeRealtime() {
  db.channel("gangleaders-live")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "memories" },
      (payload) => {
        if (!state.memories.some((m) => m.id === payload.new.id)) {
          state.memories.unshift(payload.new);
          renderMemories();
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages" },
      (payload) => {
        if (!state.messages.some((m) => m.id === payload.new.id)) {
          state.messages.unshift(payload.new);
          renderMessages();
        }
      }
    )
    .subscribe();
}

/* =========================================================
   BOOT
   ========================================================= */
setTodayDate();
if (localStorage.getItem(STORAGE_AUTH_KEY) === "1") {
  unlockApp();
    }
  
