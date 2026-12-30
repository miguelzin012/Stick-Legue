/* Stick League 3D — protótipo arcade.
   Física local: integração simples com gravidade, amortecimento, quique e colisões.
   A implementação é intencionalmente autocontida para o modo offline funcionar sem Node. */
(() => {
  const $ = id => document.getElementById(id);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071522);
  scene.fog = new THREE.Fog(0x071522, 45, 100);
  const camera = new THREE.PerspectiveCamera(62, innerWidth/innerHeight, .1, 180);
  const renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $("game-root").appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xbdeaff,0x203040,1.25));
  const sun = new THREE.DirectionalLight(0xffffff,1.35); sun.position.set(-12,25,12); sun.castShadow=true; scene.add(sun);

  const mat = (color, roughness=.7, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
  const green=mat(0x147a55), white=mat(0xe9f6ff), dark=mat(0x12212d), blue=mat(0x26b9ff), orange=mat(0xff913d), ballMat=mat(0xf2f5f7,.35);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36,52),green); floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; scene.add(floor);
  function line(x1,z1,x2,z2,color=0xd5f5e9){
    const g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x1,.035,z1),new THREE.Vector3(x2,.035,z2)]);
    const m=new THREE.Line(g,new THREE.LineBasicMaterial({color}));scene.add(m);
  }
  line(-18,-26,18,-26);line(18,-26,18,26);line(18,26,-18,26);line(-18,26,-18,-26);
  line(-18,0,18,0);
  const circlePts=[];for(let i=0;i<=64;i++){let a=i/64*Math.PI*2;circlePts.push(new THREE.Vector3(Math.cos(a)*5,.04,Math.sin(a)*5))}
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(circlePts),new THREE.LineBasicMaterial({color:0xd5f5e9})));
  // Paredes laterais e fundos; aberturas centrais dos gols ficam livres.
  function wall(x,z,w,d,h=2.4){
    const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(0x25445a,.8));o.position.set(x,h/2,z);o.receiveShadow=true;o.castShadow=true;scene.add(o);
  }
  wall(-18,0,.5,52);wall(18,0,.5,52);
  // Fundos divididos deixam o vão central dos gols aberto.
  wall(-11,-26,13.8,.5);wall(11,-26,13.8,.5);
  wall(-11,26,13.8,.5);wall(11,26,13.8,.5);
  function goal(z,teamMat){
    const frame=mat(0xe6f4ff,.3,.3), post=(x,y,zz,w,h,d)=>{let m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),frame);m.position.set(x,y,zz);scene.add(m)};
    post(-4.2,1.8,z,.22,3.6,.22);post(4.2,1.8,z,.22,3.6,.22);post(0,3.6,z,8.6,.22,.22);
    const net=new THREE.Mesh(new THREE.BoxGeometry(8.2,3.4,2.2),new THREE.MeshBasicMaterial({color:teamMat,wireframe:true,transparent:true,opacity:.5}));
    net.position.set(0,1.7,z+(z<0?1.1:-1.1));scene.add(net);
  }
  goal(-25.2,0x36aaff);goal(25.2,0xff963e);

  const ball = new THREE.Mesh(new THREE.SphereGeometry(.85,24,18),ballMat);ball.castShadow=true;scene.add(ball);
  // Painéis escuros na bola dão leitura visual sem texturas externas.
  const ballStripe=new THREE.Mesh(new THREE.TorusGeometry(.86,.035,6,32),mat(0x263746));ballStripe.rotation.x=Math.PI/2;ball.add(ballStripe);

  function cylinderBetween(a,b,r,material){
    const dir=new THREE.Vector3().subVectors(b,a), mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),8),material);
    mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());mesh.castShadow=true;return mesh;
  }
  function makeStick(color){
    const root=new THREE.Group();scene.add(root);
    const torso=new THREE.Mesh(new THREE.CylinderGeometry(.22,.27,1.25,8),mat(0x182a38));torso.position.y=1.55;root.add(torso);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.42,14,12),mat(0xf0d5b4));head.position.y=2.48;root.add(head);
    const eyes=new THREE.Mesh(new THREE.BoxGeometry(.28,.045,.035),mat(0x15202b));eyes.position.set(0,2.5,.38);root.add(eyes);
    const limbs=[];
    for(let side of [-1,1]){
      const arm=new THREE.Group();arm.position.set(side*.28,1.95,0);root.add(arm);
      const upper=new THREE.Mesh(new THREE.CylinderGeometry(.09,.11,.72,7),mat(color));upper.position.y=-.32;arm.add(upper);
      const leg=new THREE.Group();leg.position.set(side*.14,.95,0);root.add(leg);
      const shin=new THREE.Mesh(new THREE.CylinderGeometry(.11,.13,.82,7),mat(color));shin.position.y=-.38;leg.add(shin);
      limbs.push({arm,leg,side});
    }
    const chest=new THREE.Mesh(new THREE.BoxGeometry(.44,.3,.12),mat(color));chest.position.set(0,1.8,.23);root.add(chest);
    return {root,limbs,boost:100,team:color,velocity:0};
  }
  const player=makeStick(0x25baff), bots=[];
  const remote=new Map();
  const state={active:false,mode:"offline",paused:false,level:"medium",score:[0,0],time:180,ball:{x:0,y:.85,z:0,vx:0,vy:0,vz:0},dashCooldown:0,keys:{},touch:{},socket:null,playerId:null,team:0};
  let last=performance.now(), aiClock=0;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function resetMatch(){state.score=[0,0];state.time=180;Object.assign(state.ball,{x:0,y:.85,z:0,vx:0,vy:0,vz:0});player.root.position.set(0,0,17);player.root.rotation.y=Math.PI;player.boost=100;bots.forEach((b,i)=>b.root.position.set(i?5:-5,0,-15));}
  function setScreen(id){["menu","difficulty","online-panel","pause-panel"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
  function showHud(on){$("hud").classList.toggle("hidden",!on);$("touch-controls").classList.toggle("hidden",!on);}
  function startOffline(level){state.mode="offline";state.level=level;state.active=true;state.paused=false;bots.splice(0).forEach(b=>scene.remove(b.root));const count=2;
    for(let i=0;i<count;i++){let b=makeStick(0xff943e);b.root.position.set(i?5:-5,0,-15-i*2);bots.push(b)}
    resetMatch();setScreen("");showHud(true);
  }
  function updateStick(s,dt,speed){
    const swing=Math.sin(performance.now()*.012*speed)*.55;
    s.limbs.forEach((l,i)=>{l.leg.rotation.x=swing*(i?1:-1);l.arm.rotation.x=-swing*(i?1:-1)*.8});
  }
  function inputValues(){
    let f=(state.keys.KeyW||state.keys.ArrowUp||state.touch.forward?1:0)-(state.keys.KeyS||state.keys.ArrowDown||state.touch.back?1:0);
    let t=(state.keys.KeyD||state.keys.ArrowRight||state.touch.right?1:0)-(state.keys.KeyA||state.keys.ArrowLeft||state.touch.left?1:0);
    return {forward:f,turn:t,boost:!!(state.keys.ShiftLeft||state.keys.ShiftRight||state.touch.boost),dash:!!(state.keys.Space||state.touch.dash)};
  }
  function movePlayer(dt){
    const inp=inputValues();player.root.rotation.y-=inp.turn*2.55*dt;
    const boosted=inp.boost&&player.boost>0,speed=boosted?13:8;
    player.boost=clamp(player.boost+(boosted?-32:19)*dt,0,100);
    player.root.position.x+=Math.sin(player.root.rotation.y)*inp.forward*speed*dt;
    player.root.position.z+=Math.cos(player.root.rotation.y)*inp.forward*speed*dt;
    if(inp.dash&&state.dashCooldown<=0){player.root.position.x+=Math.sin(player.root.rotation.y)*1.7;player.root.position.z+=Math.cos(player.root.rotation.y)*1.7;state.dashCooldown=.55}
    player.root.position.x=clamp(player.root.position.x,-16.2,16.2);player.root.position.z=clamp(player.root.position.z,-24.2,24.2);
    updateStick(player,dt,Math.abs(inp.forward)*speed);state.dashCooldown=Math.max(0,state.dashCooldown-dt);
  }
  function botThink(bot,dt){
    const b=state.ball, p=bot.root.position, level=state.level;
    // Fácil: alvo atrasado, velocidade menor e erro aleatório no ângulo do chute.
    // Médio: perseguição direta e orientação do chute para o gol do jogador.
    // Difícil: prevê alguns instantes da trajetória e prioriza interceptar bolas perigosas.
    let tx=b.x,tz=b.z, speed=level==="easy"?3.1:level==="medium"?5.1:7.2;
    if(level==="easy"){tx+=(Math.sin(aiClock*1.7)*2.5);tz+=2.0;}
    if(level==="hard"){
      tx+=b.vx*.42;tz+=b.vz*.42;
      if(Math.abs(b.z)>16&&Math.sign(b.z)===-1) {tx=b.x*.75;tz=b.z+2.8;}
      speed+=Math.hypot(b.vx,b.vz)>.5?2.0:0;
    }
    const dx=tx-p.x,dz=tz-p.z,desired=Math.atan2(dx,dz);
    let diff=Math.atan2(Math.sin(desired-bot.root.rotation.y),Math.cos(desired-bot.root.rotation.y));
    bot.root.rotation.y+=clamp(diff,-2.2*dt,2.2*dt);
    const dist=Math.hypot(dx,dz);
    if(dist>1.8){p.x+=Math.sin(bot.root.rotation.y)*speed*dt;p.z+=Math.cos(bot.root.rotation.y)*speed*dt;}
    p.x=clamp(p.x,-15.8,15.8);p.z=clamp(p.z,-23.8,23.8);
    updateStick(bot,dt,speed);
    if(level==="hard"&&dist<4&&bot.boost>2){p.x+=Math.sin(bot.root.rotation.y)*.10;bot.boost-=15*dt}else bot.boost=Math.min(100,bot.boost+10*dt);
  }
  function ballPhysics(dt){
    const b=state.ball;b.vy-=18*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
    b.vx*=Math.pow(.986,dt*60);b.vz*=Math.pow(.986,dt*60);
    if(b.y<.85){b.y=.85;b.vy=Math.abs(b.vy)*.67;if(Math.abs(b.vy)<.65)b.vy=0;b.vx*=.985;b.vz*=.985}
    if(Math.abs(b.x)>17.1){b.x=Math.sign(b.x)*17.1;b.vx*=-.82}
    // A bola pode entrar no gol pelo vão central; fora dele, rebate no fundo.
    if(Math.abs(b.z)>25.1&&(Math.abs(b.x)>4.25||b.y>4.0)){b.z=Math.sign(b.z)*25.1;b.vz*=-.82}
    const kick=(s,isBot=false)=>{
      const p=s.root.position,dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);
      if(d<1.72&&b.y<3.5){
        const angle=s.root.rotation.y,err=isBot&&state.level==="easy"?(Math.random()-.5)*1.5:0;
        b.vx+=Math.sin(angle+err)*11+dx*1.5;b.vz+=Math.cos(angle+err)*11+dz*1.5;
        b.vy=Math.max(b.vy,3.6);
      }
    };
    kick(player);bots.forEach(b=>kick(b,true));
    if(b.z<-25.1&&Math.abs(b.x)<4.25&&b.y<4){state.score[0]++;resetBallLocal()}
    if(b.z>25.1&&Math.abs(b.x)<4.25&&b.y<4){state.score[1]++;resetBallLocal()}
  }
  function resetBallLocal(){Object.assign(state.ball,{x:0,y:1.1,z:0,vx:0,vy:0,vz:0})}
  function updateHud(){
    $("blue-score").textContent=state.score[0];$("orange-score").textContent=state.score[1];
    let t=Math.max(0,Math.ceil(state.time));$("clock").textContent=String(Math.floor(t/60)).padStart(2,"0")+":"+String(t%60).padStart(2,"0");
    $("boost-bar").style.width=player.boost+"%";
  }
  function cameraFollow(dt){
    const p=player.root.position,yaw=player.root.rotation.y;
    const desired=new THREE.Vector3(p.x-Math.sin(yaw)*8,p.y+5.1,p.z-Math.cos(yaw)*8);
    camera.position.lerp(desired,1-Math.pow(.001,dt));camera.lookAt(p.x,p.y+1.25,p.z+Math.cos(yaw)*3);
  }
  function updateOnline(dt){
    if(!state.socket)return;
    const inp=inputValues();
    state.socket.emit("input",inp);
    if(state.latest){
      const st=state.latest;state.score=st.score;state.time=st.time;
      Object.assign(state.ball,st.ball);
      const seen=new Set();
      st.players.forEach(data=>{
        if(data.id===state.playerId){player.root.position.set(data.x,0,data.z);player.root.rotation.y=data.yaw;player.boost=data.boost;return}
        seen.add(data.id);let s=remote.get(data.id);
        if(!s){s=makeStick(data.team===0?0x25baff:0xff943e);remote.set(data.id,s)}
        s.root.position.lerp(new THREE.Vector3(data.x,0,data.z),.45);s.root.rotation.y=data.yaw;updateStick(s,dt,4);
      });
      for(const [id,s] of remote)if(!seen.has(id)){scene.remove(s.root);remote.delete(id)}
    }
  }
  function animate(now){
    requestAnimationFrame(animate);const dt=Math.min(.04,(now-last)/1000);last=now;
    if(state.active&&!state.paused){
      aiClock+=dt;
      if(state.mode==="offline"){movePlayer(dt);bots.forEach(b=>botThink(b,dt));ballPhysics(dt);state.time=Math.max(0,state.time-dt);if(state.time<=0)state.paused=true}
      else updateOnline(dt);
      ball.position.set(state.ball.x,state.ball.y,state.ball.z);cameraFollow(dt);updateHud();
    }
    renderer.render(scene,camera);
  }
  requestAnimationFrame(animate);
  addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
  addEventListener("keydown",e=>{state.keys[e.code]=true;if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();});
  addEventListener("keyup",e=>state.keys[e.code]=false);
  document.querySelectorAll("#touch-controls button").forEach(btn=>{
    const k=btn.dataset.key;const down=e=>{e.preventDefault();state.touch[k]=true},up=e=>{e.preventDefault();state.touch[k]=false};
    btn.addEventListener("pointerdown",down);btn.addEventListener("pointerup",up);btn.addEventListener("pointercancel",up);btn.addEventListener("pointerleave",up);
  });
  $("offline-btn").onclick=()=>setScreen("difficulty");
  document.querySelectorAll(".difficulty").forEach(b=>b.onclick=()=>startOffline(b.dataset.level));
  document.querySelectorAll(".back-menu").forEach(b=>b.onclick=()=>setScreen("menu"));
  $("online-btn").onclick=()=>setScreen("online-panel");
  $("join-btn").onclick=()=>{
    if(!window.io){$("online-status").textContent="Socket.io não carregou. Confira sua internet.";return}
    const socket=io();state.socket=socket;state.mode="online";$("online-status").textContent="Conectando...";
    socket.on("connect",()=>socket.emit("joinRoom",{room:$("room-code").value,name:$("player-name").value}));
    socket.on("joined",data=>{state.playerId=data.id;state.team=data.team;state.active=true;state.paused=false;setScreen("");showHud(true);$("online-status").textContent="Conectado à sala "+data.room});
    socket.on("state",st=>state.latest=st);socket.on("roomError",msg=>$("online-status").textContent=msg);
    socket.on("disconnect",()=>{state.active=false;showHud(false);setScreen("online-panel");$("online-status").textContent="Conexão encerrada."});
  };
  $("pause-btn").onclick=()=>{state.paused=true;setScreen("pause-panel")};
  $("resume-btn").onclick=()=>{state.paused=false;setScreen("");};
  $("quit-btn").onclick=()=>{if(state.socket){state.socket.disconnect();state.socket=null}state.active=false;showHud(false);setScreen("menu")};
  // Inicializa a cena e deixa o menu visível; câmera não consulta a bola para orientar-se.
  player.root.position.set(0,0,17);player.root.rotation.y=Math.PI;camera.position.set(0,7,25);camera.lookAt(0,1,17);
})();
