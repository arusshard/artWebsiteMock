const STORAGE_KEY = "atelier_tandem_v3_proto";

let state = {
  currentUser: null,
  activeView: "people", // "people" | "blogs" | "groups"
  profiles: [],
  groups: [],
  blogs: [],
  filters: {
    query: "",
    country: "",
    language: "",
    tags: [],
    blogQuery: "",
    onlyMyGroups: false
  },
  selectedGroupId: null,
  draftArtworkImage: null // { image_url, attribution } from Open Access API
};

async function init() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        state = parsed;
      } else {
        await loadSeedData();
      }
    } else {
      await loadSeedData();
    }
  } catch (err) {
    console.error("Error loading mock-data.json:", err);
  }
  bindEvents();
  render();
}

async function loadSeedData() {
  const res = await fetch("./mock-data.json");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const seed = await res.json();
  state = {
    currentUser: null,
    activeView: "people",
    profiles: seed.profiles || [],
    groups: seed.groups || [],
    blogs: seed.blogs || [],
    filters: {
      query: "",
      country: "",
      language: "",
      tags: [],
      blogQuery: "",
      onlyMyGroups: false
    },
    selectedGroupId: null,
    draftArtworkImage: null
  };
  saveState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function openModal(id) {
  const d = document.getElementById(id);
  if (!d) return;
  if (typeof d.showModal === "function") {
    if (!d.open) d.showModal();
  } else {
    d.setAttribute("open", "true");
  }
}

function closeModal(id) {
  const d = document.getElementById(id);
  if (!d) return;
  if (typeof d.close === "function" && d.open) {
    d.close();
  } else {
    d.removeAttribute("open");
  }
}

function getProfileByUsername(name) {
  if (!name) return null;
  return state.profiles.find(
    (p) => p.username.toLowerCase() === name.toLowerCase()
  );
}

// ==================== MASTER RENDER ====================
function render() {
  renderAuthAndTabs();
  if (state.activeView === "people") {
    renderPeopleFilters();
    renderPeopleGrid();
  } else if (state.activeView === "blogs") {
    renderBlogsGrid();
  } else {
    renderGroupsGrid();
  }
}

function renderAuthAndTabs() {
  const isLoggedIn = Boolean(state.currentUser);

  const authPill = document.getElementById("authStatusPill");
  authPill.classList.toggle("hidden", !isLoggedIn);
  authPill.textContent = isLoggedIn ? `Signed in as ${state.currentUser}` : "";

  document.getElementById("editProfileBtn").classList.toggle("hidden", !isLoggedIn);
  document.getElementById("logoutBtn").classList.toggle("hidden", !isLoggedIn);
  document.getElementById("openLoginModalBtn").classList.toggle("hidden", isLoggedIn);
  document.getElementById("guestBanner").classList.toggle("hidden", isLoggedIn);

  document.getElementById("openWriteBlogBtn").classList.toggle("hidden", !isLoggedIn);
  document.getElementById("openCreateGroupBtn").classList.toggle("hidden", !isLoggedIn);
  document.getElementById("onlyMyGroupsWrap").classList.toggle("hidden", !isLoggedIn);

  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.view === state.activeView);
  });

  document.getElementById("peopleView").classList.toggle("hidden", state.activeView !== "people");
  document.getElementById("blogsView").classList.toggle("hidden", state.activeView !== "blogs");
  document.getElementById("groupsView").classList.toggle("hidden", state.activeView !== "groups");
}

// ==================== PEOPLE VIEW ====================
function renderPeopleFilters() {
  const countrySelect = document.getElementById("countryFilter");
  const langSelect = document.getElementById("languageFilter");
  const tagBar = document.getElementById("artistTagBar");

  const countries = [...new Set(state.profiles.map((p) => p.country).filter(Boolean))].sort();
  countrySelect.innerHTML =
    `<option value="">All Countries</option>` +
    countries.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  countrySelect.value = state.filters.country;

  const languages = [...new Set(state.profiles.flatMap((p) => p.languages || []))].sort();
  langSelect.innerHTML =
    `<option value="">All Languages</option>` +
    languages.map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join("");
  langSelect.value = state.filters.language;

  const allArtists = [...new Set(state.profiles.flatMap((p) => p.favorite_artists || []))].sort();
  tagBar.innerHTML = allArtists
    .map((tag) => {
      const active = state.filters.tags.includes(tag);
      return `<button type="button" class="tag-pill ${active ? "active" : ""}" data-artist-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`;
    })
    .join("");

  const hasFilters =
    Boolean(state.filters.query) ||
    Boolean(state.filters.country) ||
    Boolean(state.filters.language) ||
    state.filters.tags.length > 0;
  document.getElementById("clearPeopleFiltersBtn").classList.toggle("hidden", !hasFilters);
}

function getFilteredProfiles() {
  const q = state.filters.query.toLowerCase().trim();
  return state.profiles.filter((p) => {
    if (state.filters.country && p.country !== state.filters.country) return false;
    if (state.filters.language && !(p.languages || []).includes(state.filters.language)) return false;
    if (
      state.filters.tags.length > 0 &&
      !state.filters.tags.every((t) => (p.favorite_artists || []).includes(t))
    ) {
      return false;
    }
    if (q) {
      const haystack = [
        p.username,
        p.town,
        p.country,
        p.bio,
        ...(p.languages || []),
        ...(p.favorite_artists || [])
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function renderPeopleGrid() {
  const grid = document.getElementById("peopleGrid");
  const meta = document.getElementById("peopleResultsMeta");
  const list = getFilteredProfiles();
  const isLoggedIn = Boolean(state.currentUser);

  meta.textContent = `Showing ${list.length} art lover${list.length === 1 ? "" : "s"}`;

  if (list.length === 0) {
    grid.innerHTML = `<p>No profiles match those filters yet. Try clearing a filter!</p>`;
    return;
  }

  grid.innerHTML = list
    .map((person) => {
      const isMe =
        isLoggedIn && person.username.toLowerCase() === state.currentUser.toLowerCase();

      let contactHtml = "";
      if (!isLoggedIn) {
        contactHtml = `<button type="button" class="btn btn-locked btn-sm prompt-login-btn">Log in to connect</button>`;
      } else if (isMe) {
        contactHtml = `<button type="button" class="btn btn-secondary btn-sm open-edit-profile-inline">Edit Your Profile</button>`;
      } else {
        const discordBtn = person.contacts?.discord
          ? `<button type="button" class="btn btn-discord btn-sm discord-action" data-handle="${escapeHtml(person.contacts.discord)}">Discord</button>`
          : "";
        const emailBtn = person.contacts?.email
          ? `<button type="button" class="btn btn-secondary btn-sm email-action" data-email="${escapeHtml(person.contacts.email)}" data-username="${escapeHtml(person.username)}" data-artists="${escapeHtml((person.favorite_artists || []).slice(0, 2).join(", "))}">Email</button>`
          : "";
        contactHtml = discordBtn + emailBtn || `<span class="note-muted">No direct contact listed</span>`;
      }

      const artistChips = (person.favorite_artists || [])
        .map((t) => `<span class="card-tag" data-artist-tag="${escapeHtml(t)}">${escapeHtml(t)}</span>`)
        .join("");

      return `
        <article class="card ${isMe ? "own-card" : ""}">
          <div class="card-top">
            <div>
              <span class="username">${escapeHtml(person.username)}</span>${isMe ? `<span class="you-badge">You</span>` : ""}
            </div>
          </div>

          <div class="meta-pills">
            <span class="meta-chip">📍 ${escapeHtml(person.town)},${escapeHtml(person.country)}</span>
            <span class="meta-chip">💬 ${(person.languages || []).map(escapeHtml).join(", ")}</span>
          </div>

          <p class="bio">${escapeHtml(person.bio)}</p>

          <div class="card-tags">${artistChips}</div>

          <div class="card-actions">
            <div class="contact-group">${contactHtml}</div>
          </div>
        </article>
      `;
    })
    .join("");
}

// ==================== BLOGS / ESSAYS VIEW ====================
function renderPlacardHtml(artwork) {
  return `
    <div class="museum-placard">
      <span class="placard-tag">Linked Artwork</span>
      <div class="placard-title">“${escapeHtml(artwork.title)}”</div>
      <div class="placard-artist">${escapeHtml(artwork.artist)}</div>${artwork.museum ? `<div class="placard-museum">🏛 ${escapeHtml(artwork.museum)}</div>` : ""}
    </div>
  `;
}

function renderBlogsGrid() {
  const grid = document.getElementById("blogsGrid");
  const q = (state.filters.blogQuery || "").toLowerCase().trim();

  const filtered = state.blogs.filter((b) => {
    if (!q) return true;
    const hay = [
      b.title,
      b.author,
      b.body,
      b.artwork?.title,
      b.artwork?.artist,
      b.artwork?.museum
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<p>No essays match your search yet.</p>`;
    return;
  }

  grid.innerHTML = filtered
    .map((blog) => {
      const art = blog.artwork || {};
      const topMediaHtml = art.image_url
        ? `<img class="blog-art-banner" src="${escapeHtml(art.image_url)}" alt="${escapeHtml(art.title)} by${escapeHtml(art.artist)}" loading="lazy" />`
        : renderPlacardHtml(art);

      const excerpt =
        blog.body.length > 165 ? blog.body.slice(0, 165).trim() + "…" : blog.body;

      return `
        <article class="blog-card">
          ${topMediaHtml}
          <div class="blog-card-body">
            <h3 class="blog-title">${escapeHtml(blog.title)}</h3>
            <div class="blog-byline">
              By <strong>${escapeHtml(blog.author)}</strong> · ${escapeHtml(blog.created_at)}${art.image_url ? ` · <em>${escapeHtml(art.artist)}</em>` : ""}
            </div>
            <p class="blog-excerpt">${escapeHtml(excerpt)}</p>
            <div class="card-actions">
              <button type="button" class="btn btn-primary btn-sm read-blog-btn" data-blog-id="${blog.id}">
                Read Essay
              </button>
              <button type="button" class="btn btn-ghost btn-sm view-author-btn" data-author="${escapeHtml(blog.author)}">
                Author Profile
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function openReadBlogModal(blogId) {
  const blog = state.blogs.find((b) => b.id === blogId);
  if (!blog) return;

  const art = blog.artwork || {};
  document.getElementById("readBlogTitle").textContent = blog.title;
  document.getElementById("readBlogMeta").textContent =
    `Written by ${blog.author} ·${blog.created_at}`;

  const artContainer = document.getElementById("readBlogArtworkContainer");
  if (art.image_url) {
    artContainer.innerHTML = `
      <img class="read-essay-img" src="${escapeHtml(art.image_url)}" alt="${escapeHtml(art.title)}" />
      <div class="read-essay-caption">
        <strong>${escapeHtml(art.title)}</strong> — ${escapeHtml(art.artist)}${art.museum ? ` (${escapeHtml(art.museum)})` : ""}
        ${art.attribution ? ` · ${escapeHtml(art.attribution)}` : ""}
      </div>
    `;
  } else {
    artContainer.innerHTML = `<div style="margin-top: 10px; border-radius: 8px; overflow: hidden; border: 1px solid var(--border);">${renderPlacardHtml(art)}</div>`;
  }

  document.getElementById("readBlogBody").textContent = blog.body;

  const authorProfile = getProfileByUsername(blog.author);
  const authorBar = document.getElementById("readBlogAuthorBar");
  const isLoggedIn = Boolean(state.currentUser);

  let actionButtons = `<button type="button" class="btn btn-secondary btn-sm view-author-btn" data-author="${escapeHtml(blog.author)}">View ${escapeHtml(blog.author)}'s Profile</button>`;

  if (!isLoggedIn) {
    actionButtons += `<button type="button" class="btn btn-locked btn-sm prompt-login-btn">Log in to message ${escapeHtml(blog.author)}</button>`;
  } else if (authorProfile && authorProfile.username.toLowerCase() !== state.currentUser.toLowerCase()) {
    if (authorProfile.contacts?.discord) {
      actionButtons += `<button type="button" class="btn btn-discord btn-sm discord-action" data-handle="${escapeHtml(authorProfile.contacts.discord)}">Discord</button>`;
    }
    if (authorProfile.contacts?.email) {
      actionButtons += `<button type="button" class="btn btn-secondary btn-sm email-action" data-email="${escapeHtml(authorProfile.contacts.email)}" data-username="${escapeHtml(authorProfile.username)}" data-artists="${escapeHtml(art.artist || "")}">Email</button>`;
    }
  }

  authorBar.innerHTML = `
    <span class="note-muted">Enjoyed this reflection? Connect with <strong>${escapeHtml(blog.author)}</strong>:</span>
    <div class="contact-group">${actionButtons}</div>
  `;

  openModal("readBlogModal");
}

// Live Open-Access Museum Search (Art Institute of Chicago Public API)
async function searchOpenAccessMuseum() {
  const title = document.getElementById("artTitleInput").value.trim();
  const artist = document.getElementById("artArtistInput").value.trim();
  const query = [title, artist].filter(Boolean).join(" ");

  if (!query) {
    showToast("Enter an artwork title or artist name first.");
    return;
  }

  const resultsBox = document.getElementById("apiSearchResults");
  resultsBox.classList.remove("hidden");
  resultsBox.innerHTML = `<span class="note-muted">Searching Art Institute of Chicago Open Access collection...</span>`;

  try {
    const url = `https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(query)}&fields=id,title,artist_title,image_id,is_public_domain&limit=5`; const res = await fetch(url); if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const matches = (data.data || []).filter((item) => item.is_public_domain && item.image_id);

    if (matches.length === 0) {
      resultsBox.innerHTML = `<span class="note-muted">No public-domain image found in this open API—your essay will display a clean museum placard instead!</span>`;
      return;
    }

    resultsBox.innerHTML = matches
      .map((item) => {
        const thumbUrl = `https://www.artic.edu/iiif/2/${item.image_id}/full/200,/0/default.jpg`; const fullUrl = `https://www.artic.edu/iiif/2/${item.image_id}/full/843,/0/default.jpg`;
        return `
          <button type="button" class="api-result-item pick-api-art-btn"
            data-title="${escapeHtml(item.title)}"
            data-artist="${escapeHtml(item.artist_title || artist)}"
            data-img="${escapeHtml(fullUrl)}">
            <img class="api-result-thumb" src="${thumbUrl}" alt="" />
            <div>
              <strong>${escapeHtml(item.title)}</strong><br/>
              <span class="note-muted">${escapeHtml(item.artist_title || "Unknown Artist")} · Art Institute of Chicago (Public Domain)</span>
            </div>
          </button>
        `;
      })
      .join("");
  } catch (err) {
    resultsBox.innerHTML = `<span class="note-muted">Could not reach open-access API right now—essay will use the museum placard fallback.</span>`;
  }
}

// ==================== GROUPS VIEW ====================
function renderGroupsGrid() {
  const grid = document.getElementById("groupsGrid");
  const isLoggedIn = Boolean(state.currentUser);

  let groups = state.groups;
  if (isLoggedIn && state.filters.onlyMyGroups) {
    groups = groups.filter((g) => g.members.includes(state.currentUser));
  }

  if (groups.length === 0) {
    grid.innerHTML = `<p>No groups found for this filter.</p>`;
    return;
  }

  grid.innerHTML = groups
    .map((grp) => {
      const isMember = isLoggedIn && grp.members.includes(state.currentUser);
      const postCount = grp.posts?.length || 0;

      const joinBtnHtml = !isLoggedIn
        ? `<button type="button" class="btn btn-locked btn-sm prompt-login-btn">Log in to join</button>`
        : isMember
        ? `<button type="button" class="btn btn-secondary btn-sm toggle-join-btn" data-group-id="${grp.id}">Joined ✓</button>`
        : `<button type="button" class="btn btn-primary btn-sm toggle-join-btn" data-group-id="${grp.id}">
