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
              <span class="username">${escapeHtml(person.username)}</span>
              ${isMe ? `<span class="you-badge">You</span>` : ""}
            </div>
          </div>

          <div class="meta-pills">
            <span class="meta-chip">📍 ${escapeHtml(person.town)}, ${escapeHtml(person.country)}</span>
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
      <div class="placard-artist">${escapeHtml(artwork.artist)}</div>
      ${artwork.museum ? `<div class="placard-museum">🏛 ${escapeHtml(artwork.museum)}</div>` : ""}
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
        ? `<img class="blog-art-banner" src="${escapeHtml(art.image_url)}" alt="${escapeHtml(art.title)} by ${escapeHtml(art.artist)}" loading="lazy" />`
        : renderPlacardHtml(art);

      const excerpt =
        blog.body.length > 165 ? blog.body.slice(0, 165).trim() + "…" : blog.body;

      return `
        <article class="blog-card">
          ${topMediaHtml}
          <div class="blog-card-body">
            <h3 class="blog-title">${escapeHtml(blog.title)}</h3>
            <div class="blog-byline">
              By <strong>${escapeHtml(blog.author)}</strong> · ${escapeHtml(blog.created_at)}
              ${art.image_url ? ` · <em>${escapeHtml(art.artist)}</em>` : ""}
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
    `Written by ${blog.author} · ${blog.created_at}`;

  const artContainer = document.getElementById("readBlogArtworkContainer");
  if (art.image_url) {
    artContainer.innerHTML = `
      <img class="read-essay-img" src="${escapeHtml(art.image_url)}" alt="${escapeHtml(art.title)}" />
      <div class="read-essay-caption">
        <strong>${escapeHtml(art.title)}</strong> — ${escapeHtml(art.artist)}
        ${art.museum ? ` (${escapeHtml(art.museum)})` : ""}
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
  resultsBox.innerHTML = `<span class="note-muted">Searching The Met Museum Open Access collection...</span>`;

  try {
    const searchUrl = `https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&isPublicDomain=true&q=${encodeURIComponent(query)}`;
    const res = await fetch(searchUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const objectIds = (data.objectIDs || []).slice(0, 5);
    if (objectIds.length === 0) {
      resultsBox.innerHTML = `<span class="note-muted">No public-domain image found in this open API—your essay will display a clean museum placard instead!</span>`;
      return;
    }

    const details = await Promise.all(
      objectIds.map((id) =>
        fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      )
    );

    const matches = details.filter((item) => item && item.isPublicDomain && item.primaryImageSmall);

    if (matches.length === 0) {
      resultsBox.innerHTML = `<span class="note-muted">No public-domain image found—your essay will display a clean museum placard instead!</span>`;
      return;
    }

    resultsBox.innerHTML = matches
      .map((item) => `
        <button type="button" class="api-result-item pick-api-art-btn"
          data-title="${escapeHtml(item.title)}"
          data-artist="${escapeHtml(item.artistDisplayName || artist)}"
          data-museum="The Metropolitan Museum of Art"
          data-img="${escapeHtml(item.primaryImageSmall)}">
          <img class="api-result-thumb" src="${escapeHtml(item.primaryImageSmall)}" alt="" />
          <div>
            <strong>${escapeHtml(item.title)}</strong><br/>
            <span class="note-muted">${escapeHtml(item.artistDisplayName || "Unknown Artist")} · The Met (Public Domain)</span>
          </div>
        </button>
      `)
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
        : `<button type="button" class="btn btn-primary btn-sm toggle-join-btn" data-group-id="${grp.id}">Join Group</button>`;

      return `
        <article class="card ${isMember ? "own-card" : ""}">
          <div class="card-top">
            <span class="username">${escapeHtml(grp.name)}</span>
          </div>

          <div class="meta-pills">
            <span class="meta-chip">📍 ${escapeHtml(grp.town)}, ${escapeHtml(grp.country)}</span>
            <span class="meta-chip">💬 ${escapeHtml(grp.language)}</span>
            <span class="meta-chip">👥 ${grp.members.length} member${grp.members.length === 1 ? "" : "s"}</span>
          </div>

          <p class="bio">${escapeHtml(grp.description)}</p>

          <div class="card-actions">
            <button type="button" class="btn btn-ghost btn-sm open-group-detail-btn" data-group-id="${grp.id}">
              Meetup Board (${postCount})
            </button>
            ${joinBtnHtml}
          </div>
        </article>
      `;
    })
    .join("");
}

function openGroupDetail(groupId) {
  const grp = state.groups.find((g) => g.id === groupId);
  if (!grp) return;
  state.selectedGroupId = groupId;

  const isLoggedIn = Boolean(state.currentUser);
  const isMember = isLoggedIn && grp.members.includes(state.currentUser);

  document.getElementById("detailGroupName").textContent = grp.name;
  document.getElementById("detailGroupMeta").textContent =
    `${grp.town}, ${grp.country} · Language: ${grp.language} · Created by ${grp.creator}`;
  document.getElementById("detailGroupDesc").textContent = grp.description;

  document.getElementById("detailGroupMembers").innerHTML =
    `<strong>Members (${grp.members.length}):</strong> ` +
    grp.members.map((m) => `<span class="member-chip">${escapeHtml(m)}</span>`).join("");

  const postsList = document.getElementById("groupPostsList");
  if (!grp.posts || grp.posts.length === 0) {
    postsList.innerHTML = `<p class="note-muted">No meetup proposals posted yet. Be the first to suggest one!</p>`;
  } else {
    postsList.innerHTML = grp.posts
      .map(
        (post) => `
        <div class="group-post-item">
          <div class="gp-top">
            <span class="gp-title">${escapeHtml(post.title)}</span>
            ${post.event_date ? `<span class="gp-date">📅 ${escapeHtml(post.event_date)}</span>` : ""}
          </div>
          <p class="gp-body">${escapeHtml(post.body)}</p>
          <span class="gp-author">Posted by <strong>${escapeHtml(post.author)}</strong> · ${escapeHtml(post.created_at)}</span>
        </div>
      `
      )
      .join("");
  }

  const postForm = document.getElementById("newGroupPostForm");
  const note = document.getElementById("joinToPostNote");

  if (isMember) {
    postForm.classList.remove("hidden");
    note.classList.add("hidden");
  } else {
    postForm.classList.add("hidden");
    note.classList.remove("hidden");
    note.textContent = isLoggedIn
      ? "Join this group to post meetup proposals or start discussions."
      : "Log in and join this group to post meetup proposals.";
  }

  openModal("groupDetailModal");
}

function openEditProfileModal() {
  if (!state.currentUser) return;
  const existing = getProfileByUsername(state.currentUser);
  document.getElementById("profTown").value = existing?.town || "";
  document.getElementById("profCountry").value = existing?.country || "";
  document.getElementById("profLanguages").value = (existing?.languages || []).join(", ");
  document.getElementById("profBio").value = existing?.bio || "";
  document.getElementById("profArtists").value = (existing?.favorite_artists || []).join(", ");
  document.getElementById("profDiscord").value = existing?.contacts?.discord || "";
  document.getElementById("profEmail").value = existing?.contacts?.email || "";
  openModal("profileModal");
}

// ==================== EVENTS ====================
function bindEvents() {
  document.addEventListener("click", (e) => {
    // View Tabs
    const navTab = e.target.closest(".nav-tab");
    if (navTab) {
      state.activeView = navTab.dataset.view;
      saveState();
      render();
      return;
    }

    // Login triggers
    if (e.target.closest("#openLoginModalBtn, #bannerLoginBtn, .prompt-login-btn")) {
      closeModal("readBlogModal");
      openModal("loginModal");
      return;
    }

    // Edit profile triggers
    if (e.target.closest("#editProfileBtn, .open-edit-profile-inline")) {
      openEditProfileModal();
      return;
    }

    // Jump from Blog to Author Profile
    const viewAuthorBtn = e.target.closest(".view-author-btn");
    if (viewAuthorBtn) {
      closeModal("readBlogModal");
      state.activeView = "people";
      state.filters.query = viewAuthorBtn.dataset.author;
      document.getElementById("searchInput").value = viewAuthorBtn.dataset.author;
      render();
      return;
    }

    // Read Blog button
    const readBlogBtn = e.target.closest(".read-blog-btn");
    if (readBlogBtn) {
      openReadBlogModal(readBlogBtn.dataset.blogId);
      return;
    }

    // Pick Open-Access API Image in Write Blog Modal
    const pickApiBtn = e.target.closest(".pick-api-art-btn");
    if (pickApiBtn) {
      const { title, artist, museum, img } = pickApiBtn.dataset;
      document.getElementById("artTitleInput").value = title;
      document.getElementById("artArtistInput").value = artist;
      document.getElementById("artMuseumInput").value = museum || "The Metropolitan Museum of Art";
      state.draftArtworkImage = {
        image_url: img,
        attribution: `Public Domain · ${museum || "The Met"} Open Access API`
      };
      document.getElementById("apiSearchResults").classList.add("hidden");
      const preview = document.getElementById("selectedArtPreview");
      preview.classList.remove("hidden");
      preview.innerHTML = `<img src="${img}" style="width:40px;height:40px;object-fit:cover;border-radius:4px;" /> <span>Attached verified open-access image for <strong>${escapeHtml(title)}</strong></span>`;
      document.getElementById("clearSelectedArtImgBtn").classList.remove("hidden");
      return;
    }

    // Artist tag pill toggle
    const artistTag = e.target.closest("[data-artist-tag]");
    if (artistTag) {
      const tag = artistTag.dataset.artistTag;
      if (state.filters.tags.includes(tag)) {
        state.filters.tags = state.filters.tags.filter((t) => t !== tag);
      } else {
        state.filters.tags.push(tag);
      }
      render();
      return;
    }

    // Discord button
    const discordBtn = e.target.closest(".discord-action");
    if (discordBtn) {
      const handle = discordBtn.dataset.handle;
      copyText(handle);
      showToast(`Copied Discord handle "@${handle}"! Opening Discord...`);
      setTimeout(() => window.open("https://discord.com/app", "_blank", "noopener"), 600);
      return;
    }

    // Email button
    const emailBtn = e.target.closest(".email-action");
    if (emailBtn) {
      const { email, username, artists } = emailBtn.dataset;
      const intro = `Hi ${username}, I saw your profile/essay on AtelierTandem (${artists || "art"}) and would love to connect!`;
      document.getElementById("modalEmailValue").textContent = email;
      document.getElementById("introSnippetEmail").value = intro;
      document.getElementById("mailtoFallbackLink").href =
        `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Art Meetup / Chat via AtelierTandem")}&body=${encodeURIComponent(intro)}`;
      openModal("emailModal");
      return;
    }

    // Join / Leave Group
    const joinBtn = e.target.closest(".toggle-join-btn");
    if (joinBtn) {
      if (!state.currentUser) return;
      const grp = state.groups.find((g) => g.id === joinBtn.dataset.groupId);
      if (!grp) return;
      if (grp.members.includes(state.currentUser)) {
        grp.members = grp.members.filter((m) => m !== state.currentUser);
        showToast(`Left "${grp.name}"`);
      } else {
        grp.members.push(state.currentUser);
        showToast(`Joined "${grp.name}"!`);
      }
      saveState();
      renderGroupsGrid();
      return;
    }

    // Open Group Detail / Meetup Board
    const detailBtn = e.target.closest(".open-group-detail-btn");
    if (detailBtn) {
      openGroupDetail(detailBtn.dataset.groupId);
      return;
    }

    // Close modal
    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) {
      closeModal(closeBtn.dataset.close);
    }
  });

  // Hover preview for Discord buttons
  document.addEventListener("mouseover", (e) => {
    const btn = e.target.closest(".discord-action");
    if (btn) btn.textContent = `@${btn.dataset.handle}`;
  });
  document.addEventListener("mouseout", (e) => {
    const btn = e.target.closest(".discord-action");
    if (btn) btn.textContent = "Discord";
  });

  // People search & select filters
  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.filters.query = e.target.value;
    renderPeopleGrid();
    renderPeopleFilters();
  });

  document.getElementById("countryFilter").addEventListener("change", (e) => {
    state.filters.country = e.target.value;
    renderPeopleGrid();
    renderPeopleFilters();
  });

  document.getElementById("languageFilter").addEventListener("change", (e) => {
    state.filters.language = e.target.value;
    renderPeopleGrid();
    renderPeopleFilters();
  });

  document.getElementById("clearPeopleFiltersBtn").addEventListener("click", () => {
    state.filters.query = "";
    state.filters.country = "";
    state.filters.language = "";
    state.filters.tags = [];
    document.getElementById("searchInput").value = "";
    render();
  });

  // Blog Search
  document.getElementById("blogSearchInput").addEventListener("input", (e) => {
    state.filters.blogQuery = e.target.value;
    renderBlogsGrid();
  });

  // Open Write Blog Modal
  document.getElementById("openWriteBlogBtn").addEventListener("click", () => {
    if (!state.currentUser) return;
    state.draftArtworkImage = null;
    document.getElementById("writeBlogForm").reset();
    document.getElementById("apiSearchResults").classList.add("hidden");
    document.getElementById("selectedArtPreview").classList.add("hidden");
    document.getElementById("clearSelectedArtImgBtn").classList.add("hidden");
    openModal("writeBlogModal");
  });

  document.getElementById("searchOpenApiBtn").addEventListener("click", searchOpenAccessMuseum);

  document.getElementById("clearSelectedArtImgBtn").addEventListener("click", () => {
    state.draftArtworkImage = null;
    document.getElementById("selectedArtPreview").classList.add("hidden");
    document.getElementById("clearSelectedArtImgBtn").classList.add("hidden");
  });

  // Submit New Blog Essay
  document.getElementById("writeBlogForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.currentUser) return;

    const newBlog = {
      id: `blog_${Date.now()}`,
      author: state.currentUser,
      title: document.getElementById("blogTitleInput").value.trim(),
      artwork: {
        title: document.getElementById("artTitleInput").value.trim(),
        artist: document.getElementById("artArtistInput").value.trim(),
        museum: document.getElementById("artMuseumInput").value.trim() || null,
        image_url: state.draftArtworkImage?.image_url || null,
        attribution: state.draftArtworkImage?.attribution || null
      },
      body: document.getElementById("blogBodyInput").value.trim(),
      created_at: "Just now"
    };

    state.blogs.unshift(newBlog);
    state.draftArtworkImage = null;
    saveState();
    e.target.reset();
    closeModal("writeBlogModal");
    renderBlogsGrid();
    showToast("Your essay is published!");
  });

  // Only My Groups checkbox
  document.getElementById("onlyMyGroupsCheck").addEventListener("change", (e) => {
    state.filters.onlyMyGroups = e.target.checked;
    renderGroupsGrid();
  });

  // Login dropdown
  document.getElementById("loginPresetSelect").addEventListener("change", (e) => {
    const isCustom = e.target.value === "custom";
    document.getElementById("customLoginNameWrap").classList.toggle("hidden", !isCustom);
    document.getElementById("loginCustomName").required = isCustom;
  });

  // Login Submit
  document.getElementById("loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const preset = document.getElementById("loginPresetSelect").value;
    const name =
      preset === "custom"
        ? document.getElementById("loginCustomName").value.trim()
        : preset;
    if (!name) return;

    state.currentUser = name;
    saveState();
    closeModal("loginModal");
    render();

    if (!getProfileByUsername(name)) {
      showToast(`Welcome ${name}! Fill out your art profile so others can find you.`);
      openEditProfileModal();
    } else {
      showToast(`Signed in as ${name}`);
    }
  });

  // Logout
  document.getElementById("logoutBtn").addEventListener("click", () => {
    state.currentUser = null;
    state.filters.onlyMyGroups = false;
    document.getElementById("onlyMyGroupsCheck").checked = false;
    saveState();
    render();
    showToast("Logged out — browsing as guest.");
  });

  // Save Profile Form
  document.getElementById("profileForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.currentUser) return;

    const town = document.getElementById("profTown").value.trim();
    const country = document.getElementById("profCountry").value.trim();
    const languages = document
      .getElementById("profLanguages")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const bio = document.getElementById("profBio").value.trim();
    const favorite_artists = document
      .getElementById("profArtists")
      .value.split(",")
      .map((t) => t.trim().toLowerCase().replace(/\s+/g, "-"))
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));
    const discord = document.getElementById("profDiscord").value.trim().replace(/^@/, "");
    const email = document.getElementById("profEmail").value.trim();

    const existing = getProfileByUsername(state.currentUser);
    if (existing) {
      Object.assign(existing, {
        town,
        country,
        languages,
        bio,
        favorite_artists,
        contacts: { discord: discord || null, email: email || null }
      });
    } else {
      state.profiles.unshift({
        id: `usr_${Date.now()}`,
        username: state.currentUser,
        town,
        country,
        languages,
        bio,
        favorite_artists,
        contacts: { discord: discord || null, email: email || null }
      });
    }

    saveState();
    closeModal("profileModal");
    render();
    showToast("Profile saved!");
  });

  // Open Create Group Modal
  document.getElementById("openCreateGroupBtn").addEventListener("click", () => {
    if (!state.currentUser) return;
    openModal("createGroupModal");
  });

  // Create Group Submit
  document.getElementById("createGroupForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.currentUser) return;

    const newGroup = {
      id: `grp_${Date.now()}`,
      name: document.getElementById("grpName").value.trim(),
      town: document.getElementById("grpTown").value.trim(),
      country: document.getElementById("grpCountry").value.trim(),
      language: document.getElementById("grpLanguage").value.trim(),
      description: document.getElementById("grpDesc").value.trim(),
      creator: state.currentUser,
      members: [state.currentUser],
      posts: []
    };

    state.groups.unshift(newGroup);
    saveState();
    e.target.reset();
    closeModal("createGroupModal");
    renderGroupsGrid();
    showToast(`Created group "${newGroup.name}"!`);
  });

  // Post Meetup to Group
  document.getElementById("newGroupPostForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.currentUser || !state.selectedGroupId) return;
    const grp = state.groups.find((g) => g.id === state.selectedGroupId);
    if (!grp) return;

    grp.posts.unshift({
      id: `post_${Date.now()}`,
      author: state.currentUser,
      title: document.getElementById("gpTitle").value.trim(),
      event_date: document.getElementById("gpDate").value.trim(),
      body: document.getElementById("gpBody").value.trim(),
      created_at: "Just now"
    });

    saveState();
    e.target.reset();
    openGroupDetail(grp.id);
    renderGroupsGrid();
    showToast("Meetup proposal posted!");
  });

  // Copy buttons in Email modal
  document.getElementById("copyEmailBtn").addEventListener("click", () => {
    copyText(document.getElementById("modalEmailValue").textContent);
    showToast("Email address copied!");
  });

  document.getElementById("copyIntroEmailBtn").addEventListener("click", () => {
    copyText(document.getElementById("introSnippetEmail").value);
    showToast("Intro message copied!");
  });

  // Reset Demo
  document.getElementById("resetDemoBtn").addEventListener("click", async () => {
    localStorage.removeItem(STORAGE_KEY);
    await loadSeedData();
    document.getElementById("searchInput").value = "";
    document.getElementById("blogSearchInput").value = "";
    document.getElementById("onlyMyGroupsCheck").checked = false;
    render();
    showToast("Reset to initial profiles, essays, and groups.");
  });
}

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

init();
