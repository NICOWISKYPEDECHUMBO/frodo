// Streets of PDF (Turbo) - embutido no site
// Mantém o jogo leve e sincronizável com a tabela de GUIAS.

function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function normText(s){ return (s ?? '').toString().trim(); }
function normKey(s){ return normText(s).toLowerCase(); }

function statusToLight(status){
  const st = normKey(status);
  if (!st) return 'red';
  if (st.includes('pago')) return 'green';
  if (st.includes('auditoria')) return 'yellow';
  return 'red';
}

function hashStr(str){
  let h = 2166136261;
  for (let i=0;i<str.length;i++){
    h ^= str.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeEnemySvg(variant){
  // 6 variações simples (roupa/cor/acessórios)
  const v = variant % 6;
  const shirt = ['#212121','#0d47a1','#1b5e20','#4a148c','#bf360c','#263238'][v];
  const hair  = ['#111','#3e2723','#1a237e','#263238','#4e342e','#000'][v];
  const acc   = ['#00e676','#ffd54f','#ff5252','#40c4ff','#ff8a65','#b388ff'][v];
  return encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 70" shape-rendering="crispEdges">
      <ellipse cx="20" cy="65" rx="15" ry="5" fill="rgba(0,0,0,0.35)"/>
      <rect x="10" y="40" width="8" height="25" fill="#333"/>
      <rect x="22" y="40" width="8" height="25" fill="#333"/>
      <rect x="8" y="60" width="10" height="5" fill="#111"/>
      <rect x="22" y="60" width="10" height="5" fill="#111"/>
      <rect x="8" y="15" width="24" height="25" fill="${shirt}"/>
      <rect x="16" y="15" width="8" height="25" fill="#ffccbc"/>
      <rect x="2" y="15" width="8" height="20" fill="#ffccbc"/>
      <rect x="30" y="15" width="8" height="20" fill="#ffccbc"/>
      <rect x="12" y="2" width="16" height="14" fill="#ffccbc"/>
      <rect x="12" y="0" width="16" height="4" fill="${hair}"/>
      <rect x="12" y="8" width="6" height="2" fill="#111"/>
      <rect x="22" y="8" width="6" height="2" fill="#111"/>
      <rect x="18" y="-5" width="4" height="10" fill="${acc}"/>
    </svg>`);
}

class Particle {
  constructor(x, y, color, type){
    this.x=x; this.y=y; this.color=color; this.type=type;
    this.life=28;
    this.vx=(Math.random()-0.5)*10;
    this.vy=(Math.random()-0.5)*10;
    this.size=Math.random()*6+2;
  }
  update(){ this.x+=this.vx; this.y+=this.vy; this.life--; this.size*=0.9; }
  draw(ctx){
    ctx.fillStyle=this.color;
    if(this.type==='hit'){ ctx.fillRect(this.x, this.y, this.size, this.size); }
    else { ctx.beginPath(); ctx.arc(this.x,this.y,this.size,0,Math.PI*2); ctx.fill(); }
  }
}

class Entity {
  constructor(x, z, label){
    this.x=x;
    this.y=0;
    this.z=z;
    this.w=40;
    this.h=80;
    this.label=label;
    this.state='IDLE';
    this.facing=1;
    this.hp=100;
  }
  getScreenY(){ return this.z + this.y; }
  containsPoint(worldX, worldY){
    const sx=this.x;
    const sy=this.getScreenY() - (this.h/2);
    return (worldX>=sx-40 && worldX<=sx+40 && worldY>=sy-70 && worldY<=sy+20);
  }
}

class Player extends Entity {
  constructor(getWorldLimits){
    super(200, 360, 'HERO');
    this.getWorldLimits=getWorldLimits;
    this.targetX=null;
    this.targetZ=null;
    this.targetEnemy=null;
    this.speed=7.0;
    this.attackRange=80;
    this.attackCooldown=0;
    this.attackType='PUNCH';
  }
  update(game){
    if(this.attackCooldown>0) this.attackCooldown--;

    if(this.state==='ATTACK'){
      if(this.attackCooldown===0) this.state='IDLE';
      return;
    }

    if(this.targetEnemy){
      if(this.targetEnemy.state==='DEAD'){
        this.targetEnemy=null;
        this.state='IDLE';
        return;
      }
      const dx=this.targetEnemy.x-this.x;
      const dz=this.targetEnemy.z-this.z;
      const dist=Math.sqrt(dx*dx+dz*dz);
      if(dist<this.attackRange && Math.abs(dz)<26){
        this.attack(game, this.targetEnemy);
      } else {
        this.moveTowards(this.targetEnemy.x, this.targetEnemy.z, dist);
      }
    } else if(this.targetX!==null && this.targetZ!==null){
      const dx=this.targetX-this.x;
      const dz=this.targetZ-this.z;
      const dist=Math.sqrt(dx*dx+dz*dz);
      if(dist<10){
        this.targetX=null;
        this.targetZ=null;
        this.state='IDLE';
      } else {
        this.moveTowards(this.targetX, this.targetZ, dist);
      }
    } else {
      this.state='IDLE';
    }
  }
  moveTowards(tx, tz, dist){
    this.state='WALK';
    const dx=tx-this.x;
    const dz=tz-this.z;
    this.facing = dx>0 ? 1 : -1;
    this.x += (dx/dist)*this.speed;
    this.z += (dz/dist)*(this.speed*0.8);

    const lim=this.getWorldLimits();
    this.x = clamp(this.x, 20, lim.worldW - 20);
    this.z = clamp(this.z, lim.zMin, lim.zMax);
  }
  attack(game, enemy){
    this.state='ATTACK';
    this.attackCooldown=14;
    this.targetX=null; this.targetZ=null;
    this.attackType = Math.random()>0.5 ? 'PUNCH' : 'KICK';
    setTimeout(()=>{
      if(enemy.state!=='DEAD'){
        enemy.takeDamage(game, 25);
        game.addParticle(enemy.x, enemy.getScreenY()-40, '#ff0000', 'hit');
        game.screenshake=5;
      }
    }, 90);
  }
  draw(ctx, sprite, now){
    const screenY=this.getScreenY();

    // indicador
    if(this.targetX!==null && !this.targetEnemy){
      ctx.strokeStyle='#0f0';
      ctx.beginPath();
      ctx.arc(this.targetX, this.targetZ, 6 + (now % 500)/22, 0, Math.PI*2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(this.x, screenY);
    ctx.scale(this.facing, 1);

    if(this.state==='ATTACK'){
      // Ataque desenhado (rápido e legível)
      ctx.translate(10,0);

      // perna base
      ctx.fillStyle='#1a237e';
      ctx.fillRect(-10,-30,10,30);

      // tronco
      ctx.fillStyle='#fff';
      ctx.fillRect(-10,-55,20,25);

      // cabeça/bandana
      ctx.fillStyle='#ffccbc';
      ctx.fillRect(-6,-68,14,13);
      ctx.fillStyle='#d50000';
      ctx.fillRect(-6,-70,14,4);
      ctx.fillRect(-14,-68,8,4);

      if(this.attackType==='PUNCH'){
        ctx.fillStyle='#1a237e';
        ctx.fillRect(5,-30,10,30);
        ctx.fillStyle='#ffccbc';
        ctx.fillRect(10,-55,25,10);
        ctx.fillStyle='#d50000';
        ctx.fillRect(35,-57,12,14);
      } else {
        // guarda
        ctx.fillStyle='#ffccbc';
        ctx.fillRect(0,-50,15,15);
        ctx.fillStyle='#d50000';
        ctx.fillRect(10,-50,10,10);

        // chute
        ctx.save();
        ctx.translate(5,-40);
        ctx.rotate(-45*Math.PI/180);
        ctx.fillStyle='#1a237e';
        ctx.fillRect(0,0,35,12);
        ctx.fillStyle='#111';
        ctx.fillRect(35,-2,10,16);
        ctx.restore();
      }
    } else if(this.state==='WALK'){
      const bob=Math.sin(now/50)*3;
      ctx.drawImage(sprite, -20, -70+bob, 40, 70);
    } else {
      ctx.drawImage(sprite, -20, -70, 40, 70);
    }

    ctx.restore();
  }
}

class Enemy extends Entity {
  constructor(x, z, label, meta){
    super(x, z, label);
    this.meta=meta;
    this.state='IDLE';
    this.speed=4.1; // mais rápido
    this.variant=(meta?.variant ?? 0) % 6;
    this.light=meta?.light ?? 'red';
    this.sprite = new Image();
    this.sprite.src = `data:image/svg+xml;utf8,${makeEnemySvg(this.variant)}`;
  }
  takeDamage(game, amount){
    this.hp -= amount;
    this.state='HURT';
    this.x -= this.facing * 12;
    if(this.hp <= 0){
      this.state='DEAD';
      game.score += 500;
      game.kills++;
      game.addParticle(this.x, this.getScreenY()-40, '#fff', 'explosion');
    }
  }
  update(game, sepX, sepZ){
    if(this.state==='DEAD') return;

    if(this.state==='HURT'){
      this.x -= this.facing * 2;
      if(Math.random() < 0.08) this.state='IDLE';
      return;
    }

    const p=game.player;
    const dx=p.x-this.x;
    const dz=p.z-this.z;
    const dist=Math.sqrt(dx*dx+dz*dz) || 1;
    this.facing = dx>0 ? 1 : -1;

    // Objetivo: aproximar, mas sem colar (mantém distância)
    const desired = 70;
    let move=dist>desired;

    if(move){
      this.state='WALK';
      // aproxima
      let vx=(dx/dist)*this.speed;
      let vz=(dz/dist)*(this.speed*0.72);
      // separação (anti-aglomeração)
      vx += sepX * 0.75;
      vz += sepZ * 0.75;

      // leve "slot" por inimigo (para não empilhar no mesmo ponto)
      const slot = (this.variant - 2.5) * 9;
      vz += slot * 0.01;

      this.x += vx;
      this.z += vz;
    } else {
      this.state='IDLE';
      if(Math.random() < 0.02){
        this.state='ATTACK';
        setTimeout(()=>{ if(this.state==='ATTACK') this.state='IDLE'; }, 350);
      }
    }

    const lim=game.getWorldLimits();
    this.z = clamp(this.z, lim.zMin, lim.zMax);
    this.x = clamp(this.x, 0, lim.worldW);
  }
  draw(ctx, now, isTarget){
    const screenY=this.getScreenY();

    if(this.state==='DEAD'){
      ctx.globalAlpha=0.5;
      ctx.save();
      ctx.translate(this.x, screenY);
      ctx.rotate(Math.PI/2);
      ctx.drawImage(this.sprite, -20, -70, 40, 70);
      ctx.restore();
      ctx.globalAlpha=1.0;
      return;
    }

    if(isTarget){
      ctx.strokeStyle='#f00';
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.ellipse(this.x, this.z, 25, 10, 0, 0, Math.PI*2);
      ctx.stroke();
    }

    // semáforo
    const light = this.light;
    const dot = light==='green' ? '🟢' : (light==='yellow' ? '🟡' : '🔴');

    // label (curto)
    const label = `${dot} ${this.label}`;
    ctx.fillStyle='#fff';
    ctx.font='bold 11px system-ui, -apple-system, Segoe UI, Roboto, Arial';
    ctx.textAlign='center';
    const max = 28;
    const txt = label.length>max ? (label.slice(0, max-1) + '…') : label;
    ctx.fillText(txt, this.x, screenY - 86);

    // HP
    ctx.fillStyle='#333';
    ctx.fillRect(this.x-20, screenY-80, 40, 4);
    ctx.fillStyle='#f44336';
    ctx.fillRect(this.x-20, screenY-80, 40*(this.hp/100), 4);

    ctx.save();
    ctx.translate(this.x, screenY);
    ctx.scale(this.facing, 1);

    if(this.state==='HURT'){
      ctx.globalCompositeOperation='source-atop';
      ctx.fillStyle='red';
    }

    if(this.state==='ATTACK'){
      ctx.drawImage(this.sprite, -15, -70, 40, 70);
      ctx.fillStyle='#212121';
      ctx.fillRect(15, -45, 15, 6);
    } else {
      const bob = this.state==='WALK' ? Math.sin(now/80)*3 : 0;
      ctx.drawImage(this.sprite, -20, -70+bob, 40, 70);
    }

    ctx.restore();
  }
}

export function createStreetsGame(canvas, hud){
  if(!canvas) return null;
  const ctx = canvas.getContext('2d');

  // mundo dinâmico
  let WORLD_WIDTH = 2500;
  const Z_MIN = 260;
  const Z_MAX = 440;

  const state = {
    player: null,
    enemies: [],
    particles: [],
    bgCity: [],
    score: 0,
    kills: 0,
    cameraX: 0,
    screenshake: 0,
    lastEnemyCount: 0,
    running: true
  };

  function rebuildCity(){
    state.bgCity=[];
    for(let x=0; x<WORLD_WIDTH; x+=60){
      state.bgCity.push({
        x,
        w: 50 + Math.random()*30,
        h: 100 + Math.random()*200,
        windows: Math.random() > 0.5
      });
    }
  }

  function getWorldLimits(){
    return { worldW: WORLD_WIDTH, zMin: Z_MIN, zMax: Z_MAX };
  }

  const playerSprite = new Image();
  playerSprite.src = `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 70" shape-rendering="crispEdges">
      <ellipse cx="20" cy="65" rx="15" ry="5" fill="rgba(0,0,0,0.3)"/>
      <rect x="10" y="40" width="8" height="25" fill="#1a237e"/>
      <rect x="22" y="40" width="8" height="25" fill="#1a237e"/>
      <rect x="8" y="15" width="24" height="25" fill="#fff"/>
      <rect x="10" y="15" width="20" height="10" fill="#e0e0e0"/>
      <rect x="2" y="15" width="8" height="20" fill="#ffccbc"/>
      <rect x="30" y="15" width="8" height="20" fill="#ffccbc"/>
      <rect x="12" y="2" width="16" height="14" fill="#ffccbc"/>
      <rect x="12" y="0" width="16" height="4" fill="#d50000"/>
      <rect x="32" y="2" width="6" height="4" fill="#d50000"/>
      <rect x="2" y="32" width="8" height="8" fill="#d50000"/>
      <rect x="30" y="32" width="8" height="8" fill="#d50000"/>
    </svg>`)}
  `;

  function addParticle(x,y,color,type){
    for(let i=0;i<6;i++) state.particles.push(new Particle(x,y,color,type));
  }

  function setWorldWidthFromCount(count){
    const base = 2500;
    const per = 90; // espalhamento
    const w = Math.max(base, 600 + count*per);
    WORLD_WIDTH = Math.min(w, 220000); // evita mundo gigantesco
    rebuildCity();
  }

  function placeEnemies(enemies, startIndex=0){
    const count = enemies.length;
    const lanes = 6;
    const zRange = (Z_MAX - Z_MIN);

    // Se for set completo, distribui no mundo inteiro
    if(startIndex===0){
      const n = count;
      const span = Math.max(1, n-1);
      const leftPad = 220;
      const rightPad = 220;
      for(let i=0;i<n;i++){
        const e = enemies[i];
        const t = (span===0?0:(i/span));
        let x = leftPad + t*(WORLD_WIDTH - leftPad - rightPad);
        x += (Math.random()-0.5)*40;
        const lane = i % lanes;
        const z = Z_MIN + (lane/(lanes-1))*zRange + (Math.random()-0.5)*10;
        e.x = x;
        e.z = clamp(z, Z_MIN, Z_MAX);
      }
      return;
    }

    // Append: adiciona depois do fim
    const spacing = 80;
    let x0 = WORLD_WIDTH - 300;
    for(let i=startIndex;i<count;i++){
      const e=enemies[i];
      const lane = i % lanes;
      const z = Z_MIN + (lane/(lanes-1))*zRange + (Math.random()-0.5)*10;
      e.x = x0 + (i-startIndex)*spacing + (Math.random()-0.5)*20;
      e.z = clamp(z, Z_MIN, Z_MAX);
    }
    WORLD_WIDTH = Math.max(WORLD_WIDTH, x0 + (count-startIndex)*spacing + 600);
    rebuildCity();
  }

  // list: array of {id,label,status,variant,light,source}
  // mode:
  //  - 'sync' (default): atualiza lista da tabela preservando HP/DEAD/kills/score
  //  - 'replace': substitui tudo e zera o placar
  //  - 'append': adiciona inimigos extras (ex: PDFs)
  function setEnemies(list, mode='sync'){
    const items = Array.isArray(list) ? list : [];

    const normalize = (it, fallbackIdx=0) => {
      const id = String(it?.id ?? it?._id ?? it?.meta?.id ?? `${fallbackIdx}`);
      const label = String(it?.label ?? it?.name ?? it?.nome ?? 'PDF');
      const status = it?.status ?? it?.situacao ?? '';
      const source = it?.source ?? it?.meta?.source ?? 'table';
      const seed = hashStr(`${id}|${label}|${status}`);
      const variant = Number.isFinite(it?.variant) ? (it.variant % 6) : (seed % 6);
      const light = it?.light ?? statusToLight(status);
      return { id, label, status, source, variant, light, raw: it };
    };

    if(mode === 'replace'){
      state.score = 0;
      state.kills = 0;
      if(hud?.setScore) hud.setScore(state.score);
      if(hud?.setKills) hud.setKills(state.kills);

      setWorldWidthFromCount(items.length);
      state.enemies = items.map((it, idx)=>{
        const n = normalize(it, idx);
        return new Enemy(0, 0, n.label, { id: n.id, variant: n.variant, light: n.light, source: n.source, raw: n.raw });
      });
      placeEnemies(state.enemies, 0);
      state.lastEnemyCount = state.enemies.length;
      if(hud?.setEnemyCount) hud.setEnemyCount(state.lastEnemyCount);
      // Reposiciona player para início
      state.player.x = clamp(200, 20, WORLD_WIDTH-20);
      state.player.z = clamp(360, Z_MIN, Z_MAX);
      centerCamera();
      return;
    }

    if(mode === 'append'){
      const start = state.enemies.length;
      const adds = items.map((it, i)=>{
        const idx = start + i;
        const n = normalize(it, idx);
        return new Enemy(0, 0, n.label, { id: n.id, variant: n.variant, light: n.light, source: n.source, raw: n.raw });
      });
      state.enemies.push(...adds);
      placeEnemies(state.enemies, start);
      state.lastEnemyCount = state.enemies.length;
      if(hud?.setEnemyCount) hud.setEnemyCount(state.lastEnemyCount);
      return;
    }

    // SYNC
    const extras = state.enemies.filter(e => (e.meta?.source || '') === 'extra');
    const byId = new Map();
    for(const e of state.enemies){
      const id = e.meta?.id;
      if(id != null) byId.set(String(id), e);
    }

    const next = [];
    const seen = new Set();
    for(let idx=0; idx<items.length; idx++){
      const n = normalize(items[idx], idx);
      // só sincroniza a lista que vem da tabela
      if(n.source !== 'table') n.source = 'table';
      seen.add(n.id);
      const existing = byId.get(n.id);
      if(existing){
        existing.name = n.label;
        existing.meta = { ...(existing.meta||{}), id: n.id, variant: n.variant, light: n.light, source: n.source, raw: n.raw };
        // mantém sprite/HP/DEAD
        next.push(existing);
      } else {
        next.push(new Enemy(0, 0, n.label, { id: n.id, variant: n.variant, light: n.light, source: n.source, raw: n.raw }));
      }
    }

    // mundo pode expandir se cresceu
    setWorldWidthFromCount(next.length + extras.length);
    // reposiciona apenas os novos (os que não tinham x/z)
    // estratégia simples: reposicionar todos mantendo ordem por segurança
    state.enemies = [...next, ...extras];
    placeEnemies(state.enemies, 0);
    state.lastEnemyCount = state.enemies.length;
    if(hud?.setEnemyCount) hud.setEnemyCount(state.lastEnemyCount);
  }

  function exportState(){
    return {
      version: 1,
      score: state.score,
      kills: state.kills,
      player: { x: state.player.x, z: state.player.z },
      cameraX: state.cameraX,
      enemies: state.enemies.map(e => ({
        id: String(e.meta?.id ?? ''),
        label: e.name,
        x: e.x,
        z: e.z,
        hp: e.hp,
        dead: e.state === 'DEAD',
        variant: e.meta?.variant ?? 0,
        light: e.meta?.light ?? null,
        source: e.meta?.source ?? 'table',
      })),
    };
  }

  function importState(obj){
    if(!obj || typeof obj !== 'object') throw new Error('invalid');
    if(!Array.isArray(obj.enemies)) throw new Error('invalid');

    state.score = Number(obj.score || 0) || 0;
    state.kills = Number(obj.kills || 0) || 0;
    if(hud?.setScore) hud.setScore(state.score);
    if(hud?.setKills) hud.setKills(state.kills);

    if(obj.player && typeof obj.player === 'object'){
      state.player.x = clamp(Number(obj.player.x || state.player.x), 20, WORLD_WIDTH - 20);
      state.player.z = clamp(Number(obj.player.z || state.player.z), Z_MIN, Z_MAX);
    }

    // Reconstrói inimigos
    const rec = obj.enemies.map((it, idx)=>{
      const id = String(it.id ?? `imp-${idx}`);
      const label = String(it.label ?? 'PDF');
      const variant = (Number(it.variant) || 0) % 6;
      const light = it.light ?? null;
      const source = it.source || 'table';
      const e = new Enemy(Number(it.x || 0), Number(it.z || 0), label, { id, variant, light, source });
      e.hp = clamp(Number(it.hp ?? 100), 0, 100);
      if(it.dead) e.state = 'DEAD';
      return e;
    });

    setWorldWidthFromCount(rec.length);
    state.enemies = rec;
    state.lastEnemyCount = state.enemies.length;
    if(hud?.setEnemyCount) hud.setEnemyCount(state.lastEnemyCount);

    state.cameraX = clamp(Number(obj.cameraX ?? state.cameraX) || state.cameraX, 0, Math.max(0, WORLD_WIDTH - canvas.width));
    centerCamera();
  }

  function centerCamera(){
    state.cameraX = clamp(state.player.x - canvas.width/2, 0, Math.max(0, WORLD_WIDTH - canvas.width));
  }

  function handleInput(screenX, screenY){
    const worldX = screenX + state.cameraX;
    const worldZ = screenY;

    // inimigo (prioriza na frente)
    const enemies = state.enemies;
    let clicked = null;
    // varre somente visíveis para performance
    const visible = getVisibleEnemies();
    for(let i=visible.length-1; i>=0; i--){
      const e = visible[i];
      if(e.state!=='DEAD' && e.containsPoint(worldX, worldZ)) { clicked = e; break; }
    }

    if(clicked){
      state.player.targetEnemy = clicked;
      state.player.targetX = null;
      state.player.targetZ = null;
      addParticle(clicked.x, clicked.getScreenY()-40, '#f00', 'ui');
    } else {
      let tz = clamp(worldZ, Z_MIN, Z_MAX);
      state.player.targetX = clamp(worldX, 20, WORLD_WIDTH-20);
      state.player.targetZ = tz;
      state.player.targetEnemy = null;
      addParticle(state.player.targetX, tz, '#0f0', 'ui');
    }
  }

  function getScale(){
    const rect = canvas.getBoundingClientRect();
    return { x: canvas.width/rect.width, y: canvas.height/rect.height, rect };
  }

  canvas.addEventListener('mousedown', (e)=>{
    const s = getScale();
    const x = (e.clientX - s.rect.left) * s.x;
    const y = (e.clientY - s.rect.top) * s.y;
    handleInput(x,y);
  });
  canvas.addEventListener('touchstart', (e)=>{
    e.preventDefault();
    const s = getScale();
    const t = e.touches[0];
    const x = (t.clientX - s.rect.left) * s.x;
    const y = (t.clientY - s.rect.top) * s.y;
    handleInput(x,y);
  }, { passive:false });

  function getVisibleEnemies(){
    const minX = state.cameraX - 250;
    const maxX = state.cameraX + canvas.width + 250;
    const arr = state.enemies;
    // arr não está ordenado; mas posicionamento é quase crescente, então filtro linear é ok para <= 1500
    const out=[];
    for(let i=0;i<arr.length;i++){
      const e=arr[i];
      if(e.x>=minX && e.x<=maxX) out.push(e);
    }
    // desenha por z
    out.sort((a,b)=>a.z-b.z);
    return out;
  }

  function update(){
    if(!state.running) return;
    if(state.screenshake>0) state.screenshake--;

    // camera follow suave
    const target = clamp(state.player.x - canvas.width/2, 0, Math.max(0, WORLD_WIDTH - canvas.width));
    state.cameraX += (target - state.cameraX) * 0.12;

    // player
    state.player.update(api);

    // inimigos visíveis + separação (anti-aglomeração)
    const visible = getVisibleEnemies();

    // grid simples
    const cell = 90;
    const grid = new Map();
    for(const e of visible){
      const cx = Math.floor(e.x/cell);
      const cz = Math.floor(e.z/cell);
      const key = `${cx},${cz}`;
      let list = grid.get(key);
      if(!list){ list=[]; grid.set(key, list); }
      list.push(e);
    }

    function sepFor(e){
      const cx = Math.floor(e.x/cell);
      const cz = Math.floor(e.z/cell);
      let sx=0, sz=0;
      for(let gx=cx-1; gx<=cx+1; gx++){
        for(let gz=cz-1; gz<=cz+1; gz++){
          const list = grid.get(`${gx},${gz}`);
          if(!list) continue;
          for(const o of list){
            if(o===e || o.state==='DEAD') continue;
            const dx = e.x - o.x;
            const dz = e.z - o.z;
            const d2 = dx*dx + dz*dz;
            if(d2>0 && d2 < 60*60){
              const inv = 1/Math.sqrt(d2);
              sx += dx * inv;
              sz += dz * inv;
            }
          }
        }
      }
      // normaliza
      const m = Math.sqrt(sx*sx + sz*sz) || 1;
      return { sx: sx/m, sz: sz/m };
    }

    for(const e of visible){
      if(e.state==='DEAD') continue;
      const sep = sepFor(e);
      e.update(api, sep.sx, sep.sz);
    }

    // remove mortos bem lentamente
    if(state.enemies.length>0 && Math.random() < 0.01){
      state.enemies = state.enemies.filter(e => !(e.state==='DEAD' && Math.random()<0.02));
      if(hud?.setEnemyCount) hud.setEnemyCount(state.enemies.length);
    }

    // partículas
    for(const p of state.particles) p.update();
    state.particles = state.particles.filter(p => p.life>0);

    // HUD
    if(hud?.setScore) hud.setScore(state.score);
    if(hud?.setKills) hud.setKills(state.kills);
  }

  function draw(){
    if(!state.running) return;
    const now = Date.now();

    ctx.fillStyle='#000';
    ctx.fillRect(0,0,canvas.width,canvas.height);

    ctx.save();
    if(state.screenshake>0){
      ctx.translate((Math.random()-0.5)*state.screenshake, (Math.random()-0.5)*state.screenshake);
    }

    // céu
    const sky = ctx.createLinearGradient(0,0,0,Z_MIN);
    sky.addColorStop(0,'#020024');
    sky.addColorStop(1,'#4527a0');
    ctx.fillStyle = sky;
    ctx.fillRect(0,0,canvas.width,Z_MIN);

    // lua parallax
    ctx.fillStyle='#ffeb3b';
    ctx.shadowColor='#ffeb3b';
    ctx.shadowBlur=18;
    ctx.beginPath();
    ctx.arc(700 - (state.cameraX*0.05), 80, 38, 0, Math.PI*2);
    ctx.fill();
    ctx.shadowBlur=0;

    // mundo
    ctx.translate(-state.cameraX, 0);

    // buildings
    for(const b of state.bgCity){
      if(b.x + b.w < state.cameraX - 60) continue;
      if(b.x > state.cameraX + canvas.width + 60) continue;
      ctx.fillStyle='#1a1a2e';
      ctx.fillRect(b.x, Z_MIN - b.h, b.w, b.h);
      if(b.windows){
        ctx.fillStyle='#fbc02d';
        ctx.fillRect(b.x+10, Z_MIN - b.h + 20, 5, 5);
        ctx.fillRect(b.x+20, Z_MIN - b.h + 50, 5, 5);
      }
    }

    // rua
    const street = ctx.createLinearGradient(0, Z_MIN, 0, canvas.height);
    street.addColorStop(0,'#212121');
    street.addColorStop(1,'#000');
    ctx.fillStyle=street;
    ctx.fillRect(state.cameraX, Z_MIN, canvas.width, canvas.height);

    // linhas
    ctx.strokeStyle='#444';
    ctx.setLineDash([40,40]);
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(0, (Z_MIN+Z_MAX)/2);
    ctx.lineTo(WORLD_WIDTH, (Z_MIN+Z_MAX)/2);
    ctx.stroke();
    ctx.setLineDash([]);

    // entidades
    const visible = getVisibleEnemies();
    const all = [...visible, state.player];
    all.sort((a,b)=>a.z-b.z);

    for(const ent of all){
      if(ent===state.player) state.player.draw(ctx, playerSprite, now);
      else ent.draw(ctx, now, state.player.targetEnemy===ent);
    }

    // partículas
    for(const p of state.particles) p.draw(ctx);

    ctx.restore();
  }

  function loop(){
    update();
    draw();
    requestAnimationFrame(loop);
  }

  state.player = new Player(getWorldLimits);
  rebuildCity();

  const api = {
    getWorldLimits,
    player: state.player,
    addParticle,
    get score(){ return state.score; },
    set score(v){ state.score=v; },
    get kills(){ return state.kills; },
    set kills(v){ state.kills=v; },
    get cameraX(){ return state.cameraX; },
    set cameraX(v){ state.cameraX=v; },
    // sincroniza com a tabela por padrão (não zera kills/score)
    setEnemies: (list, opts)=>setEnemies(list, opts?.mode ?? 'sync'),
    // aceita array de strings (nomes) ou array de objetos {label,...}
    appendEnemies: (list)=>{
      const arr = Array.isArray(list) ? list : [];
      const items = arr.map(it => (typeof it === 'string') ? ({ label: it }) : it);
      setEnemies(items, 'append');
    },
    exportState,
    importState,
    resetKills: ()=>{ state.kills=0; if(hud?.setKills) hud.setKills(0); },
    center: centerCamera,
    centerCamera,
    stop: ()=>{ state.running=false; },
    start: ()=>{ state.running=true; },
  };

  loop();
  return api;
}
