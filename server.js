const express = require("express");
const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http, { pingTimeout: 60000 });
const fs = require("fs");
const path = require("path");

app.use(express.static("public"));

let rawWords = {};
try {
  rawWords = JSON.parse(fs.readFileSync(path.join(__dirname,'words.json'),'utf8'));
} catch(e) {
  rawWords = { categories: { general: ["brak"] } };
}

let categories = {};
if (rawWords.categories) categories = rawWords.categories; else categories = {general: rawWords.general||[]};

for (let cat in categories) {
  let seen = new Set();
  categories[cat] = categories[cat].map(w=>String(w).replace(/[0-9]+$/,'').trim()).filter(w=>{
    if(!w||seen.has(w)) return false;
    seen.add(w);
    return true;
  });
}

const rooms = {};
function makeRoomCode(){return Math.random().toString(36).substring(2,6).toUpperCase();}
function generateId(){return Math.random().toString(36).substring(2,10);}

function pickWord(room){
  const pool = categories[room.category]||[];
  if(pool.length===0) return "BRAK_SŁÓW";
  for(let i=0;i<500;i++){const w=pool[Math.floor(Math.random()*pool.length)];if(!room.lastWords.includes(w)) return w;}
  return pool[Math.floor(Math.random()*pool.length)];
}

io.on("connection",(socket)=>{
  socket.on("createRoom",({name,category})=>{
    const code=makeRoomCode();
    if(!categories[category]) category="general";
    const playerId=generateId();
    rooms[code]={players:[{id:playerId,name,socketId:socket.id,connected:true}],host:playerId,category,lastWords:[],lastWordsLimit:100};
    socket.join(code);
    socket.emit("roomCreated",{code,playerId,category});
    io.to(code).emit("updatePlayers",rooms[code].players.map(p=>p.name));
  });

  socket.on("joinRoom",({name,code,playerId})=>{
    code=(code||'').toUpperCase();
    const room=rooms[code];
    if(!room){socket.emit("errorMsg","Pokój nie istnieje");return;}
    if(playerId){
      const p=room.players.find(x=>x.id===playerId);
      if(p){p.socketId=socket.id;p.connected=true;socket.join(code);socket.emit("joinedRoom",{code,playerId,category:room.category,name:p.name});io.to(code).emit("updatePlayers",room.players.map(p=>p.name));if(room.host===playerId)socket.emit("youAreHost");return;}
    }
    const newId=generateId();
    room.players.push({id:newId,name,socketId:socket.id,connected:true});
    socket.join(code);
    socket.emit("joinedRoom",{code,playerId:newId,category:room.category,name});
    io.to(code).emit("updatePlayers",room.players.map(p=>p.name));
  });

  function startRound(code,playerId,eventName){
    const room=rooms[code];
    if(!room)return;
    if(room.host!==playerId){socket.emit("errorMsg","Tylko host może rozpocząć grę");return;}
    const word=pickWord(room);
    room.lastWords.push(word);if(room.lastWords.length>room.lastWordsLimit)room.lastWords.shift();
    const players=room.players.filter(p=>p.connected);
    if(players.length===0)return;
    const impostor=players[Math.floor(Math.random()*players.length)];
    players.forEach(p=>{
      const w=(p.id===impostor.id)?"IMPOSTOR":word;
      io.to(p.socketId).emit(eventName,{word:w,category:room.category,impostorId:impostor.id});
    });
  }

  socket.on("startGame",({code,playerId})=>startRound(code,playerId,"gameStarted"));
  socket.on("playAgain",({code,playerId})=>startRound(code,playerId,"newRound"));

  socket.on("disconnecting",()=>{
    for(const code of socket.rooms){
      const room=rooms[code];if(!room)continue;
      const p=room.players.find(pl=>pl.socketId===socket.id);
      if(p){p.connected=false;io.to(code).emit("updatePlayers",room.players.map(pl=>pl.name+(pl.connected?"":" (offline)")));}
    }
  });
});

const PORT=process.env.PORT||3000;
http.listen(PORT,()=>console.log("Server running on "+PORT));
