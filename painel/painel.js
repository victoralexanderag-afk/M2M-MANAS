{
const $=i=>document.getElementById(i),BD=window.M2M||{},DEMO=new URLSearchParams(location.search).has('teste');
const esc=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rs=v=>v?(+v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'Sob consulta';
const sem=t=>t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const url=k=>k.startsWith('blob:')?k:k.startsWith('f/')?'../'+k:BD.url+'/storage/v1/object/public/produtos/'+k;
let P=[],C=[],filtro='',busca='',S=null;

/* ---------- conversa com o Supabase ---------- */
class Saiu extends Error{}
const GUARDA='m2m-painel';
const guarda=s=>{S=s;try{s?localStorage.setItem(GUARDA,JSON.stringify(s)):localStorage.removeItem(GUARDA)}catch(e){}};
const cru=async(cam,{token,json,headers={},...o}={})=>{
 let r;try{r=await fetch(BD.url+cam,{...o,headers:{apikey:BD.chave,...(token?{Authorization:'Bearer '+token}:{}),...(json?{'Content-Type':'application/json'}:{}),...headers},body:json?JSON.stringify(json):o.body,signal:AbortSignal.timeout(60000)})}catch(e){throw new Error('Sem conexão agora. Confira a internet e tente de novo.')}
 const t=await r.text();let d=null;try{d=t?JSON.parse(t):null}catch(e){}
 if(!r.ok){const e=r.status===401?new Saiu('Sua entrada venceu. Entre de novo.'):new Error('Não deu certo agora. Tente de novo em instantes.');e.status=r.status;e.code=d&&(d.error_code||d.code);throw e}
 return d};
const sessao=d=>({at:d.access_token,rt:d.refresh_token,ate:Date.now()+d.expires_in*1000,email:d.user&&d.user.email||S&&S.email});
let renovando=null;
const renova=()=>renovando||=cru('/auth/v1/token?grant_type=refresh_token',{method:'POST',json:{refresh_token:S.rt}}).then(d=>guarda(sessao(d)),e=>{if(e.status>=400&&e.status<500&&e.status!==429){guarda(null);throw new Saiu('Sua entrada venceu. Entre de novo.')}throw e}).finally(()=>renovando=null);
const api=async(cam,o={})=>{if(!S)throw new Saiu('Entre de novo.');if(S.ate-Date.now()<6e4)await renova();return cru(cam,{...o,token:S.at})};
const real={
 async entra(email,password){const d=await cru('/auth/v1/token?grant_type=password',{method:'POST',json:{email,password}}).catch(e=>{if(e.status===400||e.status===401)throw new Error('E-mail ou senha não conferem.');if(e.status===429)throw new Error('Muitas tentativas. Espere alguns minutos.');throw e});guarda(sessao(d))},
 dona:()=>api('/rest/v1/rpc/sou_dona',{method:'POST',json:{}}),
 async sai(){try{await api('/auth/v1/logout?scope=local',{method:'POST'})}catch(e){}guarda(null)},
 async senha(a,n){await real.entra(S.email,a).catch(e=>{throw/não conferem/.test(e.message)?new Error('A senha atual não confere.'):e});await api('/auth/v1/user',{method:'PUT',json:{password:n}}).catch(e=>{throw e.status===422?new Error('Escolha uma senha diferente e mais forte.'):e})},
 lista:()=>Promise.all([api('/rest/v1/produtos?select=*&order=destaque.desc,ordem'),api('/rest/v1/categorias?select=*&order=ordem')]),
 /* se nada volta, a regra do banco recusou ou o produto já não existe */
 async grava(t,d,id){const l=await api(`/rest/v1/${t}${id?'?id=eq.'+encodeURIComponent(id):''}`,{method:id?'PATCH':'POST',json:d,headers:{Prefer:'return=representation'}});if(!l||!l.length)throw new Error('Esse item não existe mais. Atualize a página.');return l[0]},
 async apaga(id){const l=await api('/rest/v1/produtos?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=representation'}});if(!l||!l.length)throw new Error('Esse produto já não existe. Atualize a página.')},
 async sobe(b){const k=`${crypto.randomUUID()}.${b.type==='image/webp'?'webp':'jpg'}`;await api('/storage/v1/object/produtos/'+k,{method:'POST',body:b,headers:{'Content-Type':b.type,'cache-control':'max-age=31536000'}});return k},
 tira:l=>l.length?api('/storage/v1/object/produtos',{method:'DELETE',json:{prefixes:l}}).catch(()=>{}):0};
/* modo de teste: tudo na memória */
const teste={entra:async()=>{S={email:'teste'}},dona:async()=>true,sai:async()=>{S=null},senha:async()=>{},lista:async()=>{const d=await(await fetch('teste.json')).json();return[d.produtos,d.categorias]},grava:async(t,d,id)=>({...(id?(t==='produtos'?P:C).find(x=>x.id===id):{id:crypto.randomUUID()}),...d}),apaga:async()=>{},sobe:async b=>URL.createObjectURL(b),tira:()=>0};
const B=DEMO?teste:real;

/* ---------- avisos ---------- */
let tm;const msg=(t,ruim)=>{const m=$('msg');m.textContent=t;m.className=ruim?'r':'';try{m.hidePopover()}catch(e){}m.showPopover();clearTimeout(tm);tm=setTimeout(()=>m.hidePopover(),ruim?6000:3000)};
const falha=(e,onde)=>{if(e instanceof Saiu){document.querySelectorAll('dialog[open]').forEach(d=>d.close());guarda(null);tela('entra');$('eerro').textContent=e.message;return}if(onde)onde.textContent=e.message;else msg(e.message,1)};
const pergunta=(t,d,sim)=>new Promise(ok=>{const p=$('per');p.querySelector('h2').textContent=t;p.querySelector('p').textContent=d;const[a,b]=p.querySelectorAll('button');a.textContent=sim;const fim=v=>{p.onclose=null;p.close();ok(v)};a.onclick=()=>fim(true);b.onclick=()=>fim(false);p.onclose=()=>ok(false);p.showModal();b.focus()});
const ocupa=async(b,t,f)=>{const a=b.textContent;b.disabled=true;b.textContent=t;try{return await f()}finally{b.disabled=false;b.textContent=a}};

/* ---------- telas ---------- */
const tela=t=>{$('entra').hidden=t!=='entra';$('app').hidden=t!=='app'};
const abre=async()=>{if(!await B.dona()){await B.sai();tela('entra');$('eerro').textContent='Esta conta não tem acesso ao painel.';return}[P,C]=await B.lista();tela('app');$('demo').hidden=!DEMO;$('quem').textContent=DEMO?'Modo de teste':S.email;lista()};
$('entra').firstElementChild.onsubmit=e=>{e.preventDefault();$('eerro').textContent='';ocupa(e.submitter||e.target.querySelector('.btn'),'Entrando',async()=>{try{await B.entra($('em').value.trim(),$('se').value);$('se').value='';await abre()}catch(x){falha(x,$('eerro'))}})};
$('olho').onclick=()=>{const v=$('se').type==='password';$('se').type=v?'text':'password';$('olho').textContent=v?'Esconder':'Mostrar';$('olho').setAttribute('aria-pressed',v)};

/* ---------- lista ---------- */
const FIL=[['','Todos'],['esg','Esgotados'],['esc','Escondidos']];
const ordena=()=>P.sort((a,b)=>b.destaque-a.destaque||a.ordem-b.ordem);
const seta=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d<0?'M5 15l7-7 7 7':'M5 9l7 7 7-7'}"/></svg>`;
const lista=()=>{ordena();
 $('tot').textContent=P.length===1?'1 produto':`${P.length} produtos`;
 $('fil').innerHTML=[...FIL,...C.map(c=>[c.id,c.nome])].map(([k,n])=>`<button data-k="${esc(k)}" aria-pressed="${k===filtro}">${esc(n)}</button>`).join('');
 const l=P.filter(p=>(!filtro||(filtro==='esg'?p.esgotado:filtro==='esc'?!p.visivel:p.categorias.includes(filtro)))&&(!busca||sem(p.nome).includes(sem(busca)))),pode=!filtro&&!busca;
 $('lista').innerHTML=l.map(p=>{const i=P.indexOf(p),viz=d=>P[i+d]&&P[i+d].destaque===p.destaque;return`<li data-id="${esc(p.id)}" class="${p.visivel?'':'som'}"><button class="ed"><img src="${esc(url(p.fotos[0]||'f/logo.webp'))}" loading="lazy" alt=""><span><strong style="color:var(--tinta)">${esc(p.nome)}</strong>${rs(p.preco)}<br>${p.destaque?'<span class="sel">Destaque</span>':''}${p.esgotado?'<span class="sel">Esgotado</span>':''}${p.visivel?'':'<span class="sel">Escondido</span>'}</span></button>${pode?`<div class="mv"><button data-d="-1" aria-label="Subir ${esc(p.nome)}"${viz(-1)?'':' disabled'}>${seta(-1)}</button><button data-d="1" aria-label="Descer ${esc(p.nome)}"${viz(1)?'':' disabled'}>${seta(1)}</button></div>`:''}</li>`}).join('')||`<li class="nada" style="display:block">Nenhum produto aqui.</li>`};
$('fil').onclick=e=>{const b=e.target.closest('button');if(b){filtro=b.dataset.k;lista()}};$('q').oninput=e=>{busca=e.target.value.trim();lista()};
let movendo=false;
$('lista').onclick=async e=>{const li=e.target.closest('li[data-id]');if(!li)return;const p=P.find(x=>x.id===li.dataset.id),b=e.target.closest('[data-d]');
 if(!b)return e.target.closest('.ed')&&ficha(p);
 if(movendo)return;movendo=true;const d=+b.dataset.d,i=P.indexOf(p),a=P[i+d],z=P[i+2*d],o=z&&z.destaque===p.destaque?(a.ordem+z.ordem)/2:a.ordem+d*10,antes=p.ordem;
 p.ordem=o;lista();const n=[...$('lista').children].find(x=>x.dataset.id===p.id);n.scrollIntoView({block:'nearest'});(n.querySelector(`[data-d="${d}"]:not(:disabled)`)||n.querySelector('.ed')).focus({preventScroll:true});
 try{await B.grava('produtos',{ordem:o},p.id)}catch(x){p.ordem=antes;lista();falha(x)}movendo=false};

/* ---------- ficha ---------- */
let at=null,F=[],cats=[],marca='';   /* F: {k} já no site, {b,u} foto nova */
const foto=()=>{$('fts').innerHTML=F.map((f,i)=>`<div><img src="${esc(f.u||url(f.k))}" alt="Foto ${i+1}"><button type="button" class="tx" data-t="${i}" aria-label="Tirar foto ${i+1}">×</button>${i?`<button type="button" class="cap" data-c="${i}">Usar de capa</button>`:'<em>Capa</em>'}</div>`).join('')+(F.length<6?`<div class="mais"><label>${F.length?'Mais fotos':'Tirar ou escolher foto'}<input type="file" id="arq" accept="image/*" multiple></label></div>`:'')};
const retrato=()=>JSON.stringify([F.map(f=>f.k||f.u),cats,['nome','preco','resumo','itens','avs'].map(i=>$(i).value),['sob','vis','esg','dst'].map(i=>$(i).checked)]);
const chips=()=>$('cats').innerHTML=C.map(c=>`<button type="button" data-k="${esc(c.id)}" aria-pressed="${cats.includes(c.id)}">${esc(c.nome)}</button>`).join('');
const ficha=p=>{at=p||null;const x=p||{nome:'',resumo:'',itens:[],categorias:[],fotos:[],visivel:true,preco:null};
 $('ftit').textContent=p?'Editar produto':'Novo produto';F=x.fotos.map(k=>({k}));cats=[...x.categorias];
 $('nome').value=x.nome;$('preco').value=x.preco?(+x.preco).toFixed(2).replace('.',','):'';$('sob').checked=!!p&&!x.preco;$('preco').disabled=$('sob').checked;$('resumo').value=x.resumo;$('itens').value=x.itens.join('\n');$('avs').value=x.aviso||'';$('vis').checked=x.visivel;$('esg').checked=!!x.esgotado;$('dst').checked=!!x.destaque;
 $('apg').hidden=!p;$('ferro').textContent='';foto();chips();marca=retrato();$('ficha').showModal();document.querySelector('.cp').scrollTop=0};
$('novo').onclick=()=>ficha();$('sob').onchange=()=>{$('preco').disabled=$('sob').checked};
$('cats').onclick=e=>{const k=e.target.dataset.k;if(k){cats=cats.includes(k)?cats.filter(c=>c!==k):[...cats,k];chips();$('cats').querySelector(`[data-k="${CSS.escape(k)}"]`).focus()}};
/* diminui a foto no próprio aparelho; o redesenho também apaga a localização gravada nela */
const diminui=async a=>{const u=URL.createObjectURL(a),im=new Image();try{im.src=u;await im.decode()}catch(e){throw new Error('Não consegui abrir essa foto. Tente um JPG ou tire uma foto nova.')}finally{URL.revokeObjectURL(u)}
 const gera=async(lado,q)=>{const z=Math.min(1,lado/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*z);c.height=Math.round(im.naturalHeight*z);const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);const faz=t=>new Promise(ok=>c.toBlob(ok,t,q));let b=await faz('image/webp');if(!b||b.type!=='image/webp')b=await faz('image/jpeg');c.width=c.height=0;return b};
 let b;for(const[l,q]of[[1400,.84],[1400,.74],[1200,.7],[1000,.62]]){b=await gera(l,q);if(b&&b.size<3e5)break}if(!b)throw new Error('Não consegui preparar essa foto.');return b};
$('fts').onchange=async e=>{if(e.target.id!=='arq')return;const l=[...e.target.files],sv=$('salva');sv.disabled=true;$('ferro').textContent='';
 for(const a of l){if(F.length>=6){$('ferro').textContent='São até 6 fotos por produto.';break}try{const b=await diminui(a);F.push({b,u:URL.createObjectURL(b)})}catch(x){$('ferro').textContent=x.message}}sv.disabled=false;foto()};
$('fts').onclick=e=>{const{t,c}=e.target.dataset;if(t!=null)F.splice(+t,1);else if(c!=null)F.unshift(F.splice(+c,1)[0]);else return;foto()};
const fecha=async()=>{if($('salva').disabled)return;if(retrato()!==marca&&!await pergunta('Sair sem salvar?','O que você mudou neste produto será perdido.','Sair sem salvar'))return;$('ficha').close()};
$('fecha').onclick=fecha;$('ficha').addEventListener('cancel',e=>{e.preventDefault();fecha()});
addEventListener('beforeunload',e=>{if($('ficha').open&&retrato()!==marca)e.preventDefault()});
const lePreco=t=>{t=t.replace(/[^\d.,]/g,'');if(t.includes(','))t=t.replace(/\./g,'').replace(',','.');else if(/^\d{1,3}(\.\d{3})+$/.test(t))t=t.replace(/\./g,'');return Math.round(+t*100)/100};
$('ficha').firstElementChild.onsubmit=e=>{e.preventDefault();const er=$('ferro'),nome=$('nome').value.trim(),v=$('sob').checked?null:lePreco($('preco').value);er.textContent='';
 if(!F.length){er.textContent='Coloque pelo menos uma foto.';document.querySelector('.cp').scrollTop=0;return}
 if(!nome){er.textContent='Escreva o nome do produto.';$('nome').focus();return}
 if(v!==null&&!(v>0&&v<1e6)){er.textContent='Escreva o preço, ou marque “Sob consulta”.';$('preco').focus();return}
 ocupa($('salva'),'Salvando',async()=>{const novas=[];try{
  const fotos=[],n=F.filter(f=>f.b).length;for(const f of F){if(f.k){fotos.push(f.k);continue}$('salva').textContent=n>1?`Enviando foto ${novas.length+1} de ${n}`:'Enviando foto';const k=await B.sobe(f.b);novas.push(k);fotos.push(k)}
  $('salva').textContent='Salvando';
  const d={nome,preco:v,resumo:$('resumo').value.trim(),itens:$('itens').value.split('\n').map(x=>x.trim()).filter(Boolean),categorias:cats,aviso:$('avs').value.trim()||null,visivel:$('vis').checked,esgotado:$('esg').checked,destaque:$('dst').checked,fotos,atualizado_em:new Date().toISOString()};
  if(!at||at.fotos[0]!==fotos[0]){d.recorte=null;d.fundo=null}
  if(!at)d.ordem=Math.min(0,...P.map(p=>p.ordem))-10;
  const velhas=at?at.fotos.filter(k=>!fotos.includes(k)&&!k.startsWith('f/')):[],r=await B.grava('produtos',d,at&&at.id);
  at?Object.assign(at,r):P.push(r);novas.length=0;B.tira(velhas);$('ficha').close();lista();msg(at?'Produto salvo':'Produto novo no ar')
 }catch(x){if(novas.length)B.tira(novas);falha(x,er)}})};
$('apg').onclick=async()=>{const p=at;if(!await pergunta('Excluir este produto?',`“${p.nome}” sai do site e não dá para recuperar. Se for só por um tempo, desmarque “Aparece no site”.`,'Excluir de vez'))return;try{await B.apaga(p.id);B.tira(p.fotos.filter(k=>!k.startsWith('f/')));P=P.filter(x=>x!==p);$('ficha').close();lista();msg('Produto excluído')}catch(x){falha(x,$('ferro'))}};

/* ---------- conta, senha e categorias ---------- */
$('conta').onclick=()=>$('menu').showModal();
$('menu').onclick=async e=>{const a=e.target.dataset.a;if(!a)return;$('menu').close();if(a==='sai'){await B.sai();P=[];tela('entra')}if(a==='sen')$('dsen').showModal();if(a==='cat'){$('lcat').innerHTML=C.map(c=>`<input class="campo" data-id="${esc(c.id)}" maxlength="40" value="${esc(c.nome)}" aria-label="Categoria">`).join('')+'<input class="campo" data-id="" maxlength="40" placeholder="Nova categoria" aria-label="Nova categoria">';$('dcat').showModal()}};
document.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('dsen').firstElementChild.onsubmit=e=>{e.preventDefault();const f=e.target,er=f.querySelector('.erro');er.textContent='';ocupa(f.querySelector('.btn'),'Trocando',async()=>{try{await B.senha($('s0').value,$('s1').value);f.reset();$('dsen').close();msg('Senha trocada')}catch(x){falha(x,er)}})};
$('dcat').firstElementChild.onsubmit=e=>{e.preventDefault();const f=e.target,er=f.querySelector('.erro');er.textContent='';ocupa(f.querySelector('.btn'),'Salvando',async()=>{try{for(const i of $('lcat').children){const n=i.value.trim(),c=C.find(x=>x.id===i.dataset.id);if(c&&!n)throw new Error('O nome da categoria não pode ficar vazio.');if(c&&n!==c.nome)Object.assign(c,await B.grava('categorias',{nome:n},c.id));if(!c&&n)C.push(await B.grava('categorias',{nome:n,ordem:Math.max(0,...C.map(x=>x.ordem))+1}))}$('dcat').close();lista();msg('Categorias salvas')}catch(x){falha(x,er)}})};

/* ---------- começo ---------- */
(async()=>{
 if(DEMO)return abre();
 if(!BD.url){tela('entra');$('eerro').textContent='O painel ainda está sendo ligado.';document.querySelectorAll('#entra input,#entra .btn').forEach(x=>x.disabled=true);return}
 try{S=JSON.parse(localStorage.getItem(GUARDA))}catch(e){}
 if(!S)return tela('entra');try{await abre()}catch(e){tela('entra');falha(e,$('eerro'))}
})();
}
