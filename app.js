const STORAGE_KEY = "atelier_tandem_proto_v1";

let state = {
  users: [],
  likedIds: [],
  flaggedIds: [],
  activeTags: []
};

// Initialize app
async function init() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    state = JSON.parse(saved);
  } else {
    await loadSeedData();
  }
  bindEvents();
  render();
}

async function loadSeedData() {
  const res = await fetch("./mock-users.json");
  const seedUsers = await res.json();
  state = {
    users: seedUsers,
    likedIds: [],
    flaggedIds: [],
    activeTags: []
  };
  saveState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// Render Tag Filter Bar & Cards
function render() {
  renderTagBar();
  renderFeed();
}

function getVisibleUsers() {
  return state.users.filter((u) => {
    if (state.flaggedIds.includes(u.id)) return false;
    if (state.activeTags.length === 0) return true;
    return state.activeTags.every((tag) => u.tags.includes(tag));
  });
}

function renderTagBar() {
  const tagBar = document.getElementById("tagFilterBar");
  const clearBtn = document.getElementById("clearFiltersBtn");
  const visibleUsers = state.users.filter((u) => !state.flaggedIds.includes(u.id));

  const allTags = [...new Set(visibleUsers.flatMap((u) => u.tags))].sort();

  clearBtn.classList.toggle("hidden", state.activeTags.length === 0);

  tagBar.innerHTML = allTags
    .map((tag) => {
      const isActive = state.activeTags.includes(tag);
      return `<button class="tag-pill ${isActive ? "active" : ""}" data-tag="${tag}">${tag}</button>`;
    })
    .join("");
}

function renderFeed() {
  const grid = document.getElementById("feedGrid");
  const meta = document.getElementById("resultsMeta");
  const users = getVisibleUsers();

  meta.textContent = `Showing ${users.length} artist${users.length === 1 ? "" : "s"}`;

  if (users.length === 0) {
    grid.innerHTML = `<p>No artists match all selected tags. Try clearing a filter!</p>`;
    return;
  }

  grid.innerHTML = users
    .map((user) => {
      const isLiked = state.likedIds.includes(user.id);
      const likeCount = user.likes + (isLiked ? 1 : 0);

      // Dynamic Discord button: shows handle on hover, copies + opens on click
      const discordBtn = user.contacts?.discord
        ? `<button
             class="btn btn-discord btn-sm discord-action"
             data-handle="${escapeHtml(user.contacts.discord)}"
             data-username="${escapeHtml(user.username)}"
             data-tags="${escapeHtml(user.tags.join(" "))}"
             title="Discord: @${escapeHtml(user.contacts.discord)}">
             Discord
           </button>`
        : "";

      // Dynamic Email button: opens copy pop-up
      const emailBtn = user.contacts?.email
        ? `<button
             class="btn btn-secondary btn-sm email-action"
             data-email="${escapeHtml(user.contacts.email)}"
             data-username="${escapeHtml(user.username)}"
             data-tags="${escapeHtml(user.tags.join(" "))}"
             title="Click to view & copy email">
             Email
           </button>`
        : "";

      const tagsHtml = user.tags
        .map((t) => `<span class="card-tag" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>`)
        .join("");

      return `
        <article class="card">
          <div class="card-art">${user.artwork_svg}</div>
          <div class="card-body">
            <div class="card-top">
              <span class="username">${escapeHtml(user.username)}</span>
              <button class="flag-btn" data-flag-id="${user.id}" data-flag-name="${escapeHtml(user.username)}" title="Flag post">Flag</button>
            </div>
            <p class="bio">${escapeHtml(user.bio)}</p>
            <div class="card-tags">${tagsHtml}</div>
            <div class="card-actions">
              <div class="contact-group">
                ${discordBtn}
                ${emailBtn}
              </div>
              <button class="like-btn ${isLiked ? "liked" : ""}" data-like-id="${user.id}">
                ♥ ${likeCount}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

// Event Delegation & Handlers
function bindEvents() {
  // Tag filter clicks (from bar or card tags)
  document.addEventListener("click", (e) => {
    const tagTarget = e.target.closest("[data-tag]");
    if (tagTarget) {
      const tag = tagTarget.dataset.tag;
      if (state.activeTags.includes(tag)) {
        state.activeTags = state.activeTags.filter((t) => t !== tag);
      } else {
        state.activeTags.push(tag);
      }
      render();
      return;
    }

    // Like toggle
    const likeBtn = e.target.closest("[data-like-id]");
    if (likeBtn) {
      const id = likeBtn.dataset.likeId;
      if (state.likedIds.includes(id)) {
        state.likedIds = state.likedIds.filter((x) => x !== id);
      } else {
        state.likedIds.push(id);
      }
      saveState();
      renderFeed();
      return;
    }

    // Discord button: copy handle + intro & launch Discord
    const discordBtn = e.target.closest(".discord-action");
    if (discordBtn) {
      const { handle, username, tags } = discordBtn.dataset;
      copyText(handle);
      showToast(`Copied Discord handle "@${handle}"! Opening Discord...`);
      // Attempt to open Discord app/web cleanly without storing static links in DOM
      setTimeout(() => {
        window.open("https://discord.com/app", "_blank", "noopener");
      }, 600);
      return;
    }

    // Email button: open modal
    const emailBtn = e.target.closest(".email-action");
    if (emailBtn) {
      const { email, username, tags } = emailBtn.dataset;
      const intro = `Hi ${username}, I saw your card on AtelierTandem (${tags}) and would love to connect as art partners!`;
      document.getElementById("modalEmailValue").textContent = email;
      document.getElementById("introSnippetEmail").value = intro;
      document.getElementById("mailtoFallbackLink").href =
        `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Art Partner via AtelierTandem")}&body=${encodeURIComponent(intro)}`;
      document.getElementById("emailModal").showModal();
      return;
    }

    // Flag button
    const flagBtn = e.target.closest("[data-flag-id]");
    if (flagBtn) {
      const form = document.getElementById("flagForm");
      form.dataset.targetId = flagBtn.dataset.flagId;
      document.getElementById("flagTargetName").textContent = flagBtn.dataset.flagName;
      document.getElementById("flagModal").showModal();
      return;
    }

    // Close modal buttons
    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) {
      document.getElementById(closeBtn.dataset.close).close();
    }
  });

  // Hover swap on Discord buttons (shows handle only on hover)
  document.addEventListener("mouseover", (e) => {
    const discordBtn = e.target.closest(".discord-action");
    if (discordBtn) {
      discordBtn.textContent = `@${discordBtn.dataset.handle}`;
    }
  });

  document.addEventListener("mouseout", (e) => {
    const discordBtn = e.target.closest(".discord-action");
    if (discordBtn) {
      discordBtn.textContent = "Discord";
    }
  });

  // Clear filters
  document.getElementById("clearFiltersBtn").addEventListener("click", () => {
    state.activeTags = [];
    render();
  });

  // Copy buttons inside Email modal
  document.getElementById("copyEmailBtn").addEventListener("click", () => {
    const email = document.getElementById("modalEmailValue").textContent;
    copyText(email);
    showToast("Email address copied!");
  });

  document.getElementById("copyIntroEmailBtn").addEventListener("click", () => {
    const intro = document.getElementById("introSnippetEmail").value;
    copyText(intro);
    showToast("Intro message copied!");
  });

  // Open New Post Modal
  document.getElementById("openPostModalBtn").addEventListener("click", () => {
    document.getElementById("postModal").showModal();
  });

  // Submit New Post
  document.getElementById("newPostForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const username = document.getElementById("postUsername").value.trim();
    const bio = document.getElementById("postBio").value.trim();
    const rawTags = document.getElementById("postTags").value.split(",");
    const discord = document.getElementById("postDiscord").value.trim().replace(/^@/, "");
    const email = document.getElementById("postEmail").value.trim();

    const tags = rawTags
      .map((t) => t.trim().toLowerCase().replace(/\s+/g, "-"))
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));

    const newUser = {
      id: `usr_${Date.now()}`,
      username,
      bio,
      tags: tags.length ? tags : ["#art-buddy"],
      contacts: {
        discord: discord || null,
        email: email || null
      },
      likes: 1,
      artwork_svg: generatePlaceholderSvg(username)
    };

    state.users.unshift(newUser);
    saveState();
    e.target.reset();
    document.getElementById("postModal").close();
    render();
    showToast("Your card is live in this browser!");
  });

  // Submit Flag
  document.getElementById("flagForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const targetId = e.target.dataset.targetId;
    if (targetId && !state.flaggedIds.includes(targetId)) {
      state.flaggedIds.push(targetId);
      saveState();
      render();
      showToast("Post flagged and hidden from your feed.");
    }
    document.getElementById("flagModal").close();
  });

  // Reset Demo Data
  document.getElementById("resetDemoBtn").addEventListener("click", async () => {
    localStorage.removeItem(STORAGE_KEY);
    await loadSeedData();
    render();
    showToast("Prototype reset to original mock users.");
  });
}

// Helpers
function copyText(text) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
}

let toastTimer;
function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generatePlaceholderSvg(seed) {
  const hue = [...seed].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 360;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 360'>
    <rect width='600' height='360' fill='hsl(${hue}, 65%, 90%)'/>
    <circle cx='300' cy='180' r='90' fill='hsl(${hue}, 70%, 55%)' opacity='0.8'/>
    <circle cx='355' cy='145' r='55' fill='hsl(${(hue + 50) % 360}, 75%, 60%)' opacity='0.7'/>
  </svg>`;
}

init();
