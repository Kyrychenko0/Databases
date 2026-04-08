(() => {
  const regEmail = document.getElementById("regEmail");
  const regUser = document.getElementById("regUser");
  const regPass = document.getElementById("regPass");
  const regBtn = document.getElementById("regBtn");
  const authStatus = document.getElementById("authStatus");
  const errEmail = document.getElementById("errEmail");
  const errUser = document.getElementById("errUser");
  const errPass = document.getElementById("errPass");

  function setAuthStatus(text, ok) {
    if (!authStatus) return;
    authStatus.textContent = text;
    authStatus.className = "status" + (ok ? " success" : " error");
  }

  function clearFieldErrors() {
    if (errEmail) errEmail.textContent = "";
    if (errUser) errUser.textContent = "";
    if (errPass) errPass.textContent = "";
  }

  regBtn.addEventListener("click", function () {
    const email = regEmail.value.trim();
    const username = regUser.value.trim();
    const password = regPass.value.trim();

    clearFieldErrors();

    if (!email) errEmail.textContent = "Введіть email";
    if (!username) errUser.textContent = "Введіть логін";
    if (!password) errPass.textContent = "Введіть пароль";
    if (!email || !username || !password) return setAuthStatus("Заповніть всі поля", false);

    if (email.length > 100) {
      errEmail.textContent = "Email занадто довгий";
      return setAuthStatus("Перевірте email", false);
    }
    if (!/^[^\s@]+@(gmail\.com|knu\.ua)$/i.test(email)) {
      errEmail.textContent = "Тільки @gmail.com або @knu.ua";
      return setAuthStatus("Перевірте email", false);
    }
    if (username.length < 3 || username.length > 30) {
      errUser.textContent = "Логін 3-30 символів";
      return setAuthStatus("Перевірте логін", false);
    }
    if (!/^[A-Za-z0-9._-]+$/.test(username)) {
      errUser.textContent = "Лише латиниця, цифри, . _ -";
      return setAuthStatus("Перевірте логін", false);
    }

    fetch("/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, username, password })
    })
      .then(r => r.json())
      .then(res => {
        if (res.error) return setAuthStatus(res.error, false);
        setAuthStatus("Реєстрація успішна", true);
      })
      .catch(() => setAuthStatus("Помилка реєстрації", false));
  });
})();
