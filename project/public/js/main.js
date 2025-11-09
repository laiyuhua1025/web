// main.js - all pages logic (login / register / index / post)
// ---------------------------------------------------------

const base = ""; // 如果前端與 server 同 origin，否則設完整 host (e.g. "http://localhost:3000")

/* -------------------------
   Helper utilities
   ------------------------- */
function showAlert(msg) { alert(msg); }
function handleFetchJson(res) { return res.json().then(j => ({ ok: res.ok, body: j })); }
function timeAgo(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "剛剛";
  if (s < 3600) return `${Math.floor(s/60)} 分鐘前`;
  if (s < 86400) return `${Math.floor(s/3600)} 小時前`;
  return `${Math.floor(s/86400)} 天前`;
}
function escapeHTML(str) {
  if (!str) return "";
  return String(str).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

/* -------------------------
   PAGE: login.html
   ------------------------- */
if (location.pathname.endsWith("/login.html") || location.pathname.endsWith("/login")) {
  const form = document.getElementById("loginForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const studentId = document.getElementById("studentId").value.trim();
    const password = document.getElementById("password").value.trim();
    if (!studentId || !password) return showAlert("請輸入學號與密碼");

    try {
      const res = await fetch(base + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, password })
      });
      const { ok, body } = await handleFetchJson(res);
      if (!ok) return showAlert(body.message || "登入失敗");
      // body.user expected { id, studentId, name }
      localStorage.setItem("user", JSON.stringify(body.user));
      location.href = "index.html";
    } catch (err) {
      console.error(err);
      showAlert("伺服器錯誤");
    }
  });
}

/* -------------------------
   PAGE: register.html
   ------------------------- */
if (location.pathname.endsWith("/register.html") || location.pathname.endsWith("/register")) {
  const form = document.getElementById("registerForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const studentId = document.getElementById("regStudentId").value.trim();
    const name = document.getElementById("regName").value.trim();
    const password = document.getElementById("regPassword").value.trim();
    if (!studentId || !name || !password) return showAlert("請填寫所有欄位");

    try {
      const res = await fetch(base + "/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, name, password })
      });
      const { ok, body } = await handleFetchJson(res);
      if (!ok) return showAlert(body.message || "註冊失敗");
      showAlert("註冊成功，請登入");
      location.href = "login.html";
    } catch (err) {
      console.error(err);
      showAlert("伺服器錯誤");
    }
  });
}

/* -------------------------
   PAGE: post.html (發文)
   ------------------------- */
if (location.pathname.endsWith("/post.html") || location.pathname.endsWith("/post")) {
  // require login
  const user = JSON.parse(localStorage.getItem("user"));
  if (!user) { alert("請先登入"); location.href = "login.html"; }
  const form = document.getElementById("postForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const content = document.getElementById("content").value.trim();
    const city = document.getElementById("city").value;
    const category = document.getElementById("category").value;
    const image = document.getElementById("image").files[0];

    if (!content || !city || !category) return showAlert("請填寫所有欄位");

    const fd = new FormData();
    fd.append("author", user.name);
    fd.append("content", content);
    fd.append("city", city);
    fd.append("category", category);
    if (image) fd.append("image", image);

    try {
      const res = await fetch(base + "/api/posts", { method: "POST", body: fd });
      const { ok, body } = await handleFetchJson(res);
      if (!ok) return showAlert(body.message || "發布失敗");
      showAlert("發布成功");
      location.href = "index.html";
    } catch (err) {
      console.error(err);
      showAlert("上傳失敗");
    }
  });
}

/* -------------------------
   PAGE: index.html (首頁)
   ------------------------- */
if (location.pathname.endsWith("/index.html") || location.pathname === "/" || location.pathname.endsWith("/")) {
  // check login
  const user = JSON.parse(localStorage.getItem("user"));
  if (!user) { alert("請先登入"); location.href = "login.html"; }

  // UI bindings
  document.getElementById("userInfo").textContent = `👤 ${user.name}`;
  document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("user");
    location.href = "login.html";
  });
  document.getElementById("goToPost").addEventListener("click", () => location.href = "post.html");

  const filter = document.getElementById("filterCategory");
  filter.addEventListener("change", () => loadPosts(filter.value));

  // Load posts
  async function loadPosts(category = "all") {
    try {
      const res = await fetch(base + "/api/posts");
      const posts = await res.json();
      const list = document.getElementById("postList");
      list.innerHTML = "";
      const filtered = category === "all" ? posts : posts.filter(p => p.category === category);
      if (!filtered.length) { list.innerHTML = `<p class="no-post">目前沒有貼文</p>`; return; }

      // reverse chronological if your API returns ascending
      filtered.slice().reverse().forEach(post => {
        const card = document.createElement("article");
        card.className = "post-card";
        const author = escapeHTML(post.author || "匿名");
        const city = escapeHTML(post.city || "未指定城市");
        const categoryLabel = escapeHTML(post.category || "");
        const content = escapeHTML(post.content || "");
        const time = timeAgo(post.timestamp || post.created_at);

        // image path (server should serve /uploads)
        const imgHtml = post.image ? `<img src="/uploads/${encodeURIComponent(post.image)}" alt="貼文圖片" class="post-image">` : "";

        // delete button only if owner
        const userData = JSON.parse(localStorage.getItem("user"));
        const isOwner = userData && userData.name === post.author;
        const deleteHtml = isOwner ? `<button class="delete-btn" data-id="${post.id}">刪除</button>` : "";

        card.innerHTML = `
          <div class="card-inner">
            <div class="post-top">
              <div>
                <span class="post-author">${author}</span>
                <span class="post-city"> · 📍${city}</span>
              </div>
              <div>
                <span class="post-time">${time}</span>
              </div>
            </div>

            ${imgHtml}
            <div class="post-content">${content}</div>

            <div class="post-meta">
              <div>#${categoryLabel}</div>
              <div class="post-footer">
                <button class="like-btn" data-id="${post.id}">❤️ ${post.likes||0}</button>
                ${deleteHtml}
              </div>
            </div>
          </div>
        `;
        list.appendChild(card);
      });

      // attach image click -> lightbox
      document.querySelectorAll(".post-image").forEach(img => {
        img.addEventListener("click", (e) => {
          const lb = document.getElementById("lightbox");
          const lbImg = lb.querySelector("img");
          lbImg.src = e.currentTarget.src.replace(/%2F/g, "/");
          lb.classList.add("active");
        });
      });

      // close lightbox
      const lb = document.getElementById("lightbox");
      lb.addEventListener("click", (e) => {
        if (e.target === lb || e.target.tagName === "IMG") { lb.classList.remove("active"); lb.querySelector("img").src = ""; }
      });

      // like buttons
      document.querySelectorAll(".like-btn").forEach(btn => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.id;
          try {
            await fetch(base + `/api/posts/${id}/like`, { method: "POST" });
            // reload posts quickly
            loadPosts(filter.value);
          } catch (err) { console.error("like err", err); }
        });
      });

      // delete buttons
    document.querySelectorAll(".delete-btn").forEach(btn => {
  btn.addEventListener("click", async () => {
    const id = btn.dataset.id;
    if (!confirm("確定要刪除此貼文？")) return;

    const user = JSON.parse(localStorage.getItem("user")); // { id, studentId, name }
    try {
      const res = await fetch(`/api/posts/${id}?author=${encodeURIComponent(user.name)}&studentId=${encodeURIComponent(user.studentId)}`, {
        method: "DELETE"
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        alert(data.message || "刪除失敗");
        console.warn("Delete failed:", res.status, data);
        return;
      }

      alert(data.message || "已刪除");
      // 重新載入列表（維持當前篩選值）
      const filter = document.getElementById("filterCategory");
      loadPosts(filter ? filter.value : "all");
    } catch (err) {
      console.error("刪除時發生錯誤：", err);
      alert("刪除時發生錯誤");
    }
  });
});


    } catch (err) {
      console.error("loadPosts error", err);
      document.getElementById("postList").innerHTML = "<p class='no-post'>載入貼文失敗</p>";
    }
  }

  // initial load
  loadPosts();
}
