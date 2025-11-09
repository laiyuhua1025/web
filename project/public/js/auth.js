// 登入
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const studentId = document.getElementById("studentId").value;
    const password = document.getElementById("password").value;

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, password }),
    });

    const data = await res.json();
    alert(data.message);
    if (res.ok) {
      localStorage.setItem("user", JSON.stringify(data.user));
      window.location.href = "index.html";
    }
  });
}

// 註冊
const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const studentId = document.getElementById("studentId").value;
    const name = document.getElementById("name").value;
    const password = document.getElementById("password").value;

    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, name, password }),
    });

    const data = await res.json();
    alert(data.message);
    if (res.ok) window.location.href = "login.html";
  });
}
