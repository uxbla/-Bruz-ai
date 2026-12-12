const sidebar = document.getElementById("sidebar");
const scrim = document.getElementById("scrim");
const menuOpen = document.getElementById("menuOpen");
const sidebarClose = document.getElementById("sidebarClose");
const newChatButton = document.getElementById("newChat");
const welcome = document.getElementById("welcome");
const messages = document.getElementById("messages");
const conversation = document.getElementById("conversation");
const form = document.getElementById("composerForm");
const input = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const themeToggle = document.getElementById("themeToggle");
const settingsOpen = document.getElementById("settingsOpen");
const settingsModal = document.getElementById("settingsModal");
const settingsClose = document.getElementById("settingsClose");
const darkSetting = document.getElementById("darkSetting");
const responseStyle = document.getElementById("responseStyle");

let isBusy = false;
let chatHistory = [];

function setSidebar(open) {
  sidebar.classList.toggle("open", open);
  scrim.classList.toggle("open", open);
}

menuOpen.addEventListener("click", () => setSidebar(true));
sidebarClose.addEventListener("click", () => setSidebar(false));
scrim.addEventListener("click", () => setSidebar(false));

function resizeInput() {
  input.style.height = "42px";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
  sendButton.disabled = !input.value.trim() || isBusy;
}

input.addEventListener("input", resizeInput);
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

function createBubble(role, text) {
  const row = document.createElement("div");
  row.className = `message-row ${role}`;
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  row.appendChild(bubble);
  messages.appendChild(row);
  conversation.scrollTop = conversation.scrollHeight;
  return bubble;
}

function createTyping() {
  const row = document.createElement("div");
  row.className = "message-row assistant";
  const bubble = document.createElement("div");
  bubble.className = "bubble typing";
  bubble.innerHTML = "<i></i><i></i><i></i>";
  row.appendChild(bubble);
  messages.appendChild(row);
  conversation.scrollTop = conversation.scrollHeight;
  return row;
}

function demoResponse(question) {
  const lower = question.toLowerCase();
  if (/(reja|bugun|ish)/.test(lower)) {
    return "1. Eng muhim 3 ta vazifani aniqlang.\n2. Har bir vazifa uchun 25 daqiqalik fokusli vaqt ajrating.\n3. Xabarlarni va ma’lumotni bir joyga jamlang.\n4. Tushlikdan oldin birinchi natijani yakunlang.\n5. Kun oxirida tugallangan ishlarni tekshirib, ertangi asosiy vazifani belgilang.";
  }
  if (/(tarjima|translate)/.test(lower)) {
    return "Kichik qadamlarda, har kuni bajarilgan ish — hech qachon boshlangan mukammal rejadan ustundir.";
  }
  if (/(quyosh|planet|sayyora|kosmos)/.test(lower)) {
    return "Quyosh — oilamizdagi katta o‘choq kabi. Quyosh atrofida sakkiz sayyora aylanadi. Eng yaqin — Merkuriy, eng ulkan — Yupiter. Yer bu oilada hayot paydo bo‘lgan yagona sayyora deb bizga ma’lum.";
  }
  if (/(xat|minnatdorchilik|rahmat)/.test(lower)) {
    return "Hurmatli do‘stim,\n\nMenga ko‘maklashganingiz va yonimda bo‘lganingiz uchun chin dildan minnatdorman. Sizning mehringiz va ishonchingiz juda qadrli.\n\nRahmat!";
  }
  if (/(sen kim|kim san|bruz)/.test(lower)) {
    return "Men BRUZ AI — savollaringizga yordam beruvchi, tabiiy va tushunarli javoblar beradigan sun’iy intellekt yordamchisiman.";
  }
  return "Albatta. Iltimos, savolingizni bir oz batafsilroq yozing: natija qaysi formatda bo‘lishi kerak, kim uchun mo‘ljallangan va qancha vaqt bor?";
}

async function sendMessage(text) {
  const trimmed = text.trim();
  if (!trimmed || isBusy) return;

  welcome.hidden = true;
  messages.classList.add("active");
  createBubble("user", trimmed);
  input.value = "";
  resizeInput();
  isBusy = true;
  sendButton.disabled = true;

  const typing = createTyping();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [...chatHistory, { role: "user", content: trimmed }],
      }),
    });

    if (response.ok) {
      const contentType = response.headers.get("content-type") || "";
      let answer = "";
      if (contentType.includes("text/plain") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        typing.remove();
        const bubble = createBubble("assistant", "");
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          answer += decoder.decode(value, { stream: true });
          bubble.textContent = answer;
          conversation.scrollTop = conversation.scrollHeight;
        }
      } else {
        const data = await response.json();
        answer = data.error ? "Xozirgi brauzer muhiti AI xizmatiga ulanmagan." : (data.answer || demoResponse(trimmed));
        typing.remove();
        createBubble("assistant", answer);
      }

      if (answer) {
        chatHistory.push({ role: "user", content: trimmed });
        chatHistory.push({ role: "assistant", content: answer });
        return;
      }
    }
    throw new Error("Fallback demo");
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 550));
    typing.remove();
    const answer = demoResponse(trimmed);
    createBubble("assistant", answer);
    chatHistory.push({ role: "user", content: trimmed });
    chatHistory.push({ role: "assistant", content: answer });
  } finally {
    isBusy = false;
    resizeInput();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(input.value);
});

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt));
});

function resetChat() {
  chatHistory = [];
  messages.innerHTML = "";
  messages.classList.remove("active");
  welcome.hidden = false;
  input.value = "";
  resizeInput();
  setSidebar(false);
  document.getElementById("chatTitle").textContent = "Yangi suhbat";
}

newChatButton.addEventListener("click", resetChat);

function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");
  darkSetting.checked = theme === "dark";
  localStorage.setItem("bruz-theme", theme);
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#1d2027" : "#f7f8fc";
}

const savedTheme = localStorage.getItem("bruz-theme");
const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
applyTheme(savedTheme || preferredTheme);

themeToggle.addEventListener("click", () => {
  applyTheme(document.body.classList.contains("dark") ? "light" : "dark");
});

darkSetting.addEventListener("change", () => applyTheme(darkSetting.checked ? "dark" : "light"));

settingsOpen.addEventListener("click", () => {
  settingsModal.hidden = false;
  setSidebar(false);
});
settingsClose.addEventListener("click", () => { settingsModal.hidden = true; });
settingsModal.addEventListener("click", (event) => {
  if (event.target === settingsModal) settingsModal.hidden = true;
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setSidebar(false);
    settingsModal.hidden = true;
  }
});
