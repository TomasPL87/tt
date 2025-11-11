const socket = io();

const createBtn = document.getElementById("createBtn");
const joinBtn = document.getElementById("joinBtn");
const startBtn = document.getElementById("startBtn");
const playAgainBtn = document.getElementById("playAgainBtn");

const menu = document.getElementById("menu");
const game = document.getElementById("game");
const playersDiv = document.getElementById("players");
const wordArea = document.getElementById("wordArea");
const yourWord = document.getElementById("yourWord");
const roomCodeText = document.getElementById("roomCode");
const errorDiv = document.getElementById("error");
const nameInput = document.getElementById("nameInput");
const categorySelect = document.getElementById("categorySelect");

let currentRoom = null;
let playerId = localStorage.getItem("playerId") || null;
let playerName = localStorage.getItem("playerName") || "";
let amHost = false;

// populate name if saved
if (playerName) nameInput.value = playerName;

// load categories from server static file (public/words-used.json) or fallback to words.json
fetch('/words-used.json').then(r=>r.json()).then(data=>{
  const cats = Object.keys(data.categories || data);
  categorySelect.innerHTML = cats.map(c=>`<option value="${c}">${c}</option>`).join('');
}).catch(e=>{
  // fallback: try words.json
  fetch('/words.json').then(r=>r.json()).then(data=>{
    const cats = Object.keys(data.categories || data);
    categorySelect.innerHTML = cats.map(c=>`<option value="${c}">${c}</option>`).join('');
  }).catch(err=>{
    console.warn('Could not load categories', err);
    categorySelect.innerHTML = `<option value="general">general</option>`;
  });
});

createBtn.onclick = () => {
  const name = nameInput.value.trim();
  if (!name) { errorDiv.textContent = "Podaj nick"; return; }
  const category = categorySelect.value || "general";
  socket.emit("createRoom", { name, category });
  playerName = name;
  localStorage.setItem("playerName", name);
};

joinBtn.onclick = () => {
  const name = nameInput.value.trim();
  const code = document.getElementById("joinCode").value.trim().toUpperCase();
  if (!name || !code) { errorDiv.textContent = "Podaj nick i kod pokoju"; return; }
  socket.emit("joinRoom", { name, code, playerId });
  playerName = name;
  localStorage.setItem("playerName", name);
};

socket.on("roomCreated", ({code, playerId: pid, category}) => {
  currentRoom = code;
  playerId = pid;
  amHost = true;
  localStorage.setItem("playerId", playerId);
  roomCodeText.textContent = code;
  menu.style.display = "none";
  game.style.display = "block";
  startBtn.style.display = "inline-block";
  document.getElementById("chosenCategory").textContent = category;
});

socket.on("joinedRoom", ({code, playerId: pid, category, name}) => {
  currentRoom = code;
  playerId = pid;
  localStorage.setItem("playerId", playerId);
  roomCodeText.textContent = code;
  menu.style.display = "none";
  game.style.display = "block";
  document.getElementById("chosenCategory").textContent = category;
});

socket.on("updatePlayers", (players) => {
  playersDiv.innerHTML = players.map(p=>`<div>${p}</div>`).join('');
});

socket.on("youAreHost", ()=> {
  amHost = true;
  startBtn.style.display = "inline-block";
});

startBtn.onclick = () => {
  if (!currentRoom) return;
  socket.emit("startGame", { code: currentRoom, playerId });
  startBtn.style.display = "none";
};

socket.on("gameStarted", ({word, category}) => {
  wordArea.style.display = "block";
  yourWord.textContent = word;
  playAgainBtn.style.display = "inline-block";
  errorDiv.textContent = "";
});

// playAgain logic (host only)
playAgainBtn.onclick = () => {
  if (!amHost) { errorDiv.textContent = "Tylko host może rozpocząć nową rundę"; return; }
  socket.emit("playAgain", { code: currentRoom, playerId });
  playAgainBtn.style.display = "none";
};

socket.on("newRound", ({word}) => {
  wordArea.style.display = "block";
  yourWord.textContent = word;
  playAgainBtn.style.display = "inline-block";
});

socket.on("errorMsg", (m) => {
  errorDiv.textContent = m;
});

// Attempt auto-rejoin after page load if we have stored room code and id
window.addEventListener("load", ()=>{
  const savedRoom = localStorage.getItem("lastRoom");
  if (savedRoom && playerId) {
    // try rejoin silently
    socket.emit("joinRoom", { name: localStorage.getItem("playerName")||"Player", code: savedRoom, playerId });
  }
});

// when we join/create store lastRoom
socket.on("joinedRoom", ({code})=>{
  localStorage.setItem("lastRoom", code);
});
socket.on("roomCreated", ({code})=>{
  localStorage.setItem("lastRoom", code);
});
