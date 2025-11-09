// ===============================
// 發布貼文
// ===============================
const postForm = document.getElementById("postForm");
const contentInput = document.getElementById("content");
const categorySelect = document.getElementById("category");
const imageInput = document.getElementById("image");

// 使用者資料（登入後儲存在 localStorage）
const user = JSON.parse(localStorage.getItem("user"));

// 表單送出事件
postForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  if (!user) {
    alert("請先登入！");
    window.location.href = "login.html";
    return;
  }

  const content = contentInput.value.trim();
  const category = categorySelect.value;
  const file = imageInput.files[0];

  if (!content || !category) {
    alert("請輸入內容並選擇分類！");
    return;
  }

  // 使用 FormData 上傳（支援圖片檔案）
  const formData = new FormData();
  formData.append("author", user.name);
  formData.append("content", content);
  formData.append("category", category);
  if (file) {
    formData.append("image", file);
  }

  try {
    const res = await fetch("/api/posts", {
      method: "POST",
      body: formData,
    });

    const data = await res.json();

    if (res.ok) {
      alert("✅ 貼文發布成功！");
      postForm.reset();
      // 重新載入貼文
      if (typeof loadPosts === "function") {
        loadPosts();
      }
    } else {
      alert("❌ 發布失敗：" + (data.message || "伺服器錯誤"));
    }
  } catch (err) {
    console.error("上傳貼文錯誤：", err);
    alert("❌ 貼文上傳時發生錯誤");
  }
});
