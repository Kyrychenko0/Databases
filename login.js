(() => {
  const logUser = document.getElementById("logUser");
  const logPass = document.getElementById("logPass");
  const logBtn = document.getElementById("logBtn");
  const authStatus = document.getElementById("authStatus");
  const regPanel = document.getElementById("regPanel");
  const showReg = document.getElementById("showReg");
  const loginPanel = document.getElementById("loginPanel");
  const regLink = document.getElementById("regLink");
  const backToLogin = document.getElementById("backToLogin");
  const authTitle = document.getElementById("authTitle");

  function setAuthStatus(text, ok) {
    if (!authStatus) return;
    authStatus.textContent = text;
    authStatus.className = "status" + (ok ? " success" : " error");
  }

  showReg.addEventListener("click", function (e) {
    e.preventDefault();
    regPanel.style.display = "grid";
    loginPanel.style.display = "none";
    regLink.style.display = "none";
    backToLogin.style.display = "block";
    authTitle.textContent = "Реєстрація";
    authStatus.textContent = "";
  });

  backToLogin.addEventListener("click", function (e) {
    e.preventDefault();
    regPanel.style.display = "none";
    loginPanel.style.display = "grid";
    regLink.style.display = "block";
    backToLogin.style.display = "none";
    authTitle.textContent = "Вхід";
    authStatus.textContent = "";
  });

  logBtn.addEventListener("click", function () {
    const username = logUser.value.trim();
    const password = logPass.value.trim();
    if (!username || !password) return setAuthStatus("Введіть логін і пароль", false);

    fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    })
      .then(r => r.json())
      .then(res => {
        if (res.error) return setAuthStatus(res.error, false);
        localStorage.setItem("user", username);
        localStorage.setItem("pass", password);
        setAuthStatus("Вхід успішний", true);
        window.location.href = "index.html";
      })
      .catch(() => setAuthStatus("Помилка входу", false));
  });
})();
