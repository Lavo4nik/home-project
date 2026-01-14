document.addEventListener("DOMContentLoaded", () => {
    const LS_KEY = "offline_users_queue";
    const SERVER_KEY = "fake_server_users";
    const SERVER_DOWN_KEY = "fake_server_down"; // збережемо стан тумблера

    // --------- NETWORK ----------
    function isOnline() {
        return navigator.onLine;
    }

    // --------- LOCALSTORAGE QUEUE ----------
    function getOfflineUsers() {
        return JSON.parse(localStorage.getItem(LS_KEY)) || [];
    }

    function saveOfflineUser(user) {
        const users = getOfflineUsers();
        users.push(user);
        localStorage.setItem(LS_KEY, JSON.stringify(users));
    }

    function clearOffline() {
        localStorage.removeItem(LS_KEY);
    }

    // --------- “SERVER” (sessionStorage) ----------
    function getServerUsers() {
        return JSON.parse(sessionStorage.getItem(SERVER_KEY)) || [];
    }

    function setServerUsers(users) {
        sessionStorage.setItem(SERVER_KEY, JSON.stringify(users));
    }

    // --------- SERVER DOWN SIMULATION ----------
    function isServerDown() {
        return localStorage.getItem(SERVER_DOWN_KEY) === "1";
    }

    function setServerDown(value) {
        localStorage.setItem(SERVER_DOWN_KEY, value ? "1" : "0");
    }

    // Эмуляция чтения/отправки на сервер:
    // если серверDown=true -> бросаем ошибку
    function serverSend(user) {
        if (isServerDown()) throw new Error("SERVER_DOWN");
        const users = getServerUsers();
        users.push(user);
        setServerUsers(users);
    }

    function serverRead() {
        if (isServerDown()) throw new Error("SERVER_DOWN");
        return getServerUsers();
    }

    // --------- UI ----------
    const netStatusEl = document.getElementById("netStatus");
    const listEl = document.getElementById("list");
    const serverToggle = document.getElementById("serverDownToggle");
    const serverInfo = document.getElementById("serverInfo");

    function render(users, source) {
        if (users.length === 0) {
            listEl.innerHTML = `<div class="muted">Немає даних (${source})</div>`;
            return;
        }

        listEl.innerHTML = users.map(u => `
      <div class="card">
        <b>${u.lastName} ${u.firstName}</b> (${u.age})
        <div class="muted">Освіта: ${u.education}</div>
        <div class="muted">Посада: ${u.position}</div>
        <div class="muted">Джерело: ${source}</div>
      </div>
    `).join("");
    }

    function updateStatus() {
        // статус сети
        if (isOnline()) {
            netStatusEl.className = "status online";
            netStatusEl.textContent = "ONLINE: дані йдуть на сервер (якщо він працює)";
        } else {
            netStatusEl.className = "status offline";
            netStatusEl.textContent = "OFFLINE: дані зберігаються в LocalStorage";
        }

        // статус сервера
        if (isServerDown()) {
            serverInfo.textContent = "Server: DOWN (імітація)";
            serverInfo.style.borderColor = "#ffb3b3";
            serverInfo.style.background = "#fff0f0";
        } else {
            serverInfo.textContent = "Server: OK";
            serverInfo.style.borderColor = "#ddd";
            serverInfo.style.background = "#fafafa";
        }
    }

    // --------- SYNC логика ----------
    function syncOfflineToServer() {
        // синхронизируем только если online и сервер работает
        if (!isOnline()) {
            alert("Немає інтернету. Синхронізація неможлива.");
            return;
        }
        if (isServerDown()) {
            alert("Сервер 'лежить' (імітація). Увімкніть Server: OK і повторіть.");
            return;
        }

        const offline = getOfflineUsers();
        if (offline.length === 0) {
            alert("У LocalStorage немає даних для синхронізації.");
            return;
        }

        // отправляем все на сервер
        offline.forEach(u => serverSend(u));
        clearOffline();

        // показываем данные сервера
        render(serverRead(), "Server");
        alert("Синхронізація виконана. LocalStorage очищено.");
    }

    // --------- EVENTS ----------
    document.getElementById("userForm").addEventListener("submit", (e) => {
        e.preventDefault();

        const form = e.target;
        const user = {
            lastName: form.lastName.value.trim(),
            firstName: form.firstName.value.trim(),
            age: Number(form.age.value),
            education: form.education.value,
            position: form.position.value.trim(),
            createdAt: Date.now()
        };

        // Варианты:
        // 1) OFFLINE -> LocalStorage
        // 2) ONLINE, но сервер DOWN -> тоже LocalStorage (fallback)
        // 3) ONLINE и сервер OK -> сервер

        if (!isOnline()) {
            saveOfflineUser(user);
            render(getOfflineUsers(), "LocalStorage");
            alert("OFFLINE: збережено в LocalStorage");
        } else {
            try {
                serverSend(user);
                render(serverRead(), "Server");
                alert("ONLINE: відправлено на сервер");
            } catch (err) {
                // сервер “отвалился” -> сохраняем локально
                saveOfflineUser(user);
                render(getOfflineUsers(), "LocalStorage (fallback, server down)");
                alert("Сервер не відповідає (імітація). Збережено в LocalStorage.");
            }
        }

        form.reset();
        form.education.value = "";
    });

    document.getElementById("btnLoad").addEventListener("click", () => {
        // загрузка с сервера (если он работает)
        if (!isOnline()) {
            alert("Немає інтернету. Сервер недоступний.");
            return;
        }
        try {
            render(serverRead(), "Server");
        } catch (err) {
            alert("Сервер 'лежить' (імітація). Неможливо завантажити.");
            // покажем, что есть локально
            render(getOfflineUsers(), "LocalStorage");
        }
    });

    document.getElementById("btnClear").addEventListener("click", () => {
        const before = getOfflineUsers().length;
        clearOffline();
        render([], "LocalStorage");
        alert(`LocalStorage очищено. Було записів: ${before}`);
    });

    document.getElementById("btnSync").addEventListener("click", () => {
        syncOfflineToServer();
    });

    // Тумблер “сервер упал”
    serverToggle.addEventListener("change", () => {
        setServerDown(serverToggle.checked);
        updateStatus();
        // если сервер снова подняли, можно автоматически синкнуть (но оставим кнопкой — проще)
    });

    // слушатели сети
    window.addEventListener("online", () => {
        updateStatus();
        // По ТЗ: при выходе онлайн — вытянуть из LocalStorage и опубликовать.
        // Но добавим условие: сервер должен работать, иначе нет смысла “публиковать” на сервер.
        if (!isServerDown()) {
            const offline = getOfflineUsers();
            if (offline.length > 0) {
                offline.forEach(u => serverSend(u));
                clearOffline();
                render(serverRead(), "Server");
                alert("Ви ONLINE. OFFLINE-дані відправлені на сервер. LocalStorage очищено.");
            } else {
                // просто покажем сервер
                try { render(serverRead(), "Server"); } catch (e) { }
            }
        } else {
            // сервер down — покажем local
            render(getOfflineUsers(), "LocalStorage (server down)");
        }
    });

    window.addEventListener("offline", () => {
        updateStatus();
        render(getOfflineUsers(), "LocalStorage");
    });

    // --------- INIT ----------
    // восстановим положение тумблера
    serverToggle.checked = isServerDown();
    updateStatus();

    // При первом открытии:
    // сначала рисуем localStorage, если есть, иначе — сервер (если доступен)
    const offline = getOfflineUsers();
    if (offline.length > 0) {
        render(offline, "LocalStorage");
    } else {
        if (isOnline() && !isServerDown()) {
            try { render(serverRead(), "Server"); }
            catch { render([], "Server"); }
        } else {
            render([], "LocalStorage");
        }
    }
});
