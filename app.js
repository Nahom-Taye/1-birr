'use strict';
function cents(value) {
  const s = value.trim();
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)) throw Error('Enter an amount with up to two decimal places.');
  const n = Math.round(Number(s.replaceAll(',','')) * 100);
  if (!n || Math.abs(n) > 99999999999) throw Error('Use a nonzero amount below one billion ETB.');
  return n;
}

function csvRows(raw) {
  if (raw.length > 2000000) throw Error('CSV exceeds 2 MB.');
  const records = [];
  let row = [], field = '', quoted = false, closed = false;
  const text = raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n') + '\n';
  for (let i=0; i<text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === ',' || ch === '\n') {
      row.push(field.trim());
      field = ''; closed = false;
      if (ch === '\n') {
        if (row.some(Boolean)) records.push(row);
        row = [];
      }
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (closed || ch === '"') throw Error('Check CSV quotes.');
    else field += ch;
  }
  if (quoted) throw Error('Missing closing quote.');
  return records;
}

function parseCSV(raw, today) {
  const records=csvRows(raw);
  const keys = (records.shift() || []).map(k=>k.toLowerCase());
  if (!keys.includes('amount') || new Set(keys).size !== keys.length) throw Error('Provide a unique amount column.');
  if (!records.length) throw Error('Include at least one transaction.');
  return records.map((r,i)=>{
    try {
      if (r.length !== keys.length) throw Error('Wrong column count.');
      const get = key=>r[keys.indexOf(key)] || '';
      const date = get('date') || today;
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || date<'1900-01-01' || !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0,10)!==date) throw Error('Invalid date.');
      const category = get('category') || 'Other';
      const description = get('description') || category;
      if (category.length>50 || description.length>100) throw Error('Shorten the category or description.');
      return {date,description,category,amount:cents(get('amount'))};
    } catch (e) {throw Error('Record '+(i+1)+' — '+e.message)}
  });
}

function totals(rows) {
  const groups = new Map();
  let income=0, spent=0;
  for (const r of rows) {
    if (r.amount>0) income+=r.amount;
    else {
      spent-=r.amount;
      groups.set(r.category,(groups.get(r.category)||0)-r.amount);
    }
  }
  return {income,spent,groups:[...groups].sort((a,b)=>b[1]-a[1])};
}

function exportCSV(rows) {
  function quote(s) {
    const safe = /^[\s]*[=+@-]/.test(s) ? "'"+s : s;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  return ['date,description,category,amount',...rows.map(r=>[r.date,quote(r.description),quote(r.category),(r.amount/100).toFixed(2)].join(','))].join('\r\n');
}

if (typeof module !== 'undefined') module.exports={csvRows,parseCSV,totals,cents,exportCSV};
if (typeof document !== 'undefined') start();

function start() {
  const el=id=>document.getElementById(id);
  const fmt=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  const end=Date.parse(today());
  const sample=[
    ['01','Salary','Work',25000],['02','Apartment rent','Housing',-8500],
    ['04','Grocery run','Food',-1850],['06','Bus pass','Transport',-1100],
    ['09','Internet bill','Bills',-950],['11','Website design','Freelance',6500],
    ['13','Lunch with friends','Food',-740],['15','Books','Shopping',-1200],
    ['18','Electricity','Bills',-420],['20','Market groceries','Food',-1560],
    ['22','Ride home','Transport',-280],['24','Logo design','Freelance',3200]
  ].map(([day,description,category,n])=>({date:new Date(end-(24-Number(day))*86400000).toISOString().slice(0,10),description,category,amount:n*100}));
  let am=false;
  try {am=localStorage.getItem('mizan.lang')==='am'} catch {}
  const t=key=>am && Object.hasOwn(translations,key)?translations[key]:key;
  const sampleName=key=>practice?t(key):key;
  const locale=()=>am?'am-ET-u-ca-gregory':'en-GB';
  const paint=coinScene(el('coins'));
  const labels=[...document.querySelectorAll('[data-t]')].map(n=>[n,n.textContent]);
  const attributes=[...document.querySelectorAll('[aria-label],[placeholder]')].flatMap(n=>
    ['aria-label','placeholder'].filter(k=>n.hasAttribute(k)).map(k=>[n,k,n.getAttribute(k)]));
  function language(value){
    am=value;
    document.documentElement.lang=am?'am':'en';
    document.title=t('1 Birr \u2014 Money Tracker');
    for(const [n,key] of labels)n.textContent=t(key);
    for(const [n,k,key] of attributes)n.setAttribute(k,t(key));
    for(const id of ['am','en'])el(id).setAttribute('aria-pressed',String(id===document.documentElement.lang));
    try {localStorage.setItem('mizan.lang',document.documentElement.lang)} catch {}
    const period=el('period').value,search=el('search').value;
    reset();
    el('period').value=period;
    el('search').value=search;
    render();
  }
  function add(parent,tag,text,cls=''){
    const node=document.createElement(tag);
    node.className=cls;node.textContent=text;parent.append(node);return node;
  }
  const store='onebirr.manual.v1';
  let practice=false,personal=[],demo=sample,active=null,visible=[],limit=30;
  let previous=null,blocked=false;
  const rows=()=>practice?demo:personal;
  const failure='Could not save changes. Check device storage and try again.';
  function loadPersonal(){
    try{
      const raw=localStorage.getItem(store);
      const data=raw===null?[]:JSON.parse(raw);
      if(!Array.isArray(data)||!data.every(r=>r&&typeof r.category==='string'&&typeof r.description==='string'&&
        Number.isSafeInteger(r.amount)&&typeof r.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(r.date)&&Number.isFinite(Date.parse(r.date))))throw Error();
      personal=data;previous=raw;blocked=false;
    }catch{blocked=true}
  }
  loadPersonal();
  function save(next){
    if(practice)demo=next;
    else{
      if(blocked)throw Error(failure);
      const raw=JSON.stringify(next);
      try{
        if(localStorage.getItem(store)!==previous)throw Error('conflict');
        localStorage.setItem(store,raw);
      }catch(e){
        if(e.message==='conflict')throw Error('Records changed elsewhere. Reopen the app before editing.');
        throw Error(failure);
      }
      previous=raw;personal=next;
    }
    reset();
  }
  function switchLedger(useSample){
    practice=useSample;
    if(!practice)loadPersonal();
    reset();
  }
  el('personal').onclick=()=>switchLedger(false);
  el('example').onclick=()=>switchLedger(true);
  function updatePeriods(){
    const old=el('period').value;
    const periods=el('period');
    periods.replaceChildren(new Option(t('All dates'),''));
    for(const m of [...new Set(rows().map(r=>r.date.slice(0,7)))].sort().reverse()){
      periods.add(new Option(new Date(m+'-01T12:00').toLocaleDateString(locale(),{month:'long',year:'numeric'}),m));
    }
    if([...periods.options].some(o=>o.value===old))periods.value=old;
  }
  function reset() {
    el('personal').setAttribute('aria-pressed',String(!practice));
    el('example').setAttribute('aria-pressed',String(practice));
    el('restore').hidden=!practice;
    el('storageNotice').hidden=practice||!blocked;
    el('storageNotice').textContent=t('Cannot open saved records. Reopen the app and check storage.');
    el('add').disabled=!practice&&blocked;
    el('status').textContent=t(practice?'Sample edits reset when you reload the app.':'Saved only on this device. Clearing app data removes your records.');

    el('period').value='';
    updatePeriods();
    el('search').value='';
    el('categories').replaceChildren(...[...new Set(['Housing','Food','Transport','Bills','Shopping','Work','Other',...rows().map(r=>r.category)])].map(s=>new Option(t(s),t(s))));
    render();
  }
  function render() {
    syncMenus();
    limit=30;
    const query=el('search').value.toLowerCase().trim();
    visible=rows().filter(r=>{
      if(!r.date.startsWith(el('period').value)) return false;
      if(!query) return true;
      const fields=[r.category,r.description];
      if(practice)fields.push(...fields.map(key=>Object.hasOwn(translations,key)?translations[key]:''));
      return fields.some(field=>field.toLowerCase().includes(query));
    }).reverse().sort((a,b)=>b.date.localeCompare(a.date));
    const {income,spent,groups}=totals(visible);
    const net=el('net');
    net.textContent=blocked&&!practice?'—':fmt(income-spent);
    el('netLabel').textContent=t(query||el('period').value?'Filtered total':'Net balance');
    net.style.fontSize='min(56px,'+Math.min(18,165/net.textContent.length)+'cqi)';
    paint(income,spent);
    el('inc').textContent=fmt(income);
    el('exp').textContent=fmt(spent);
    el('count').textContent=am?visible.length+(query?' \u12e8\u1270\u1308\u1299 \u130d\u1265\u12ed\u1276\u127d':' \u130d\u1265\u12ed\u1276\u127d'):visible.length+' transaction'+(visible.length===1?'':'s')+(query?' matching your search':'');
    const ratio=income?Math.round(spent/income*100):0;
    el('pctLabel').textContent=t(income?'of income spent':'No income');
    el('pct').textContent=income?(ratio>999?'>999%':ratio+'%'):'—';
    el('legend').replaceChildren();
    const colors=['#b497ff','#ffb468','#8bbcff','#f78bad','#e5dd85','#68d6c4'];
    el("circle").replaceChildren();
    groups.forEach(([name,n],i)=>{
      const color=colors[i]||'hsl('+(i*137%360)+' 45% 57%)';
      const line=add(el('legend'),'div','','key');
      add(line,'span','','dot').style.background=color;
      add(line,'span',sampleName(name));
      add(line,'strong',fmt(n));
      const part=add(el('circle'),'span','');
      part.style.background=color;
      part.style.flex=String(n);
    });
    if(!spent)el('legend').textContent=t('No expenses in this view.');
    list();
  }
  function list() {
    const root=el('list');root.replaceChildren();
    if(!visible.length)add(root,'p',t(rows().length?'No matching transactions.':practice?'Add a sample transaction to get started.':'Add your first income or expense to get started.'));
    for(const r of visible.slice(0,limit)){
      const line=add(root,'div','','item');
      const detail=add(line,'div','');
      add(detail,'b',sampleName(r.description));
      add(add(line,'div','','cat'),'span',sampleName(r.category),'badge');
      add(detail,'time',new Date(r.date+'T12:00').toLocaleDateString(locale(),{day:'numeric',month:'short',year:'numeric'}),'muted');
      add(line,'strong',(r.amount>0?'+':'−')+fmt(Math.abs(r.amount)),r.amount>0?'plus':'');
      const edit=add(line,'button',t('Edit'),'editRow');edit.onclick=()=>openEntry(r);
    }
    if(visible.length>limit)add(root,'button',t('Show more')).onclick=()=>{limit+=30;list()};
  }
  function openEntry(r) {
    active=r;
    el('heading').textContent=t((r?'Edit':'Add')+(practice?' sample':'')+' transaction');
    el('remove').hidden=!r;
    el('type').value=r?.amount>0?'Income':'Expense';
    el('date').value=r?.date||today();
    el('amount').value=r?(Math.abs(r.amount)/100).toFixed(2):'';
    el('description').value=sampleName(r?.description||'');
    el('category').value=sampleName(r?.category||'');
    el('editError').textContent='';
    syncMenus();el('entry').showModal();
  }
  el('edit').onsubmit=e=>{
    e.preventDefault();
    try {
      const description=el('description').value.trim(),category=el('category').value.trim();
      if(!category||!description)throw Error('Enter a description and category.');
      const amount=cents(el('amount').value)*(el('type').value==='Income'?1:-1);
      const original=(key,value)=>active && sampleName(active[key])===value?active[key]:value;
      const record={...active,date:el('date').value,category:original('category',category),description:original('description',description),amount};
      save(active?rows().map(r=>r===active?record:r):[...rows(),record]);
      el('entry').close();
    }catch(e){el('editError').textContent=t(e.message)}
  };
  function confirmAction(question,label,action){
    const dialog=el('confirmDialog');
    el('question').textContent=t(question);
    el('accept').textContent=t(label);
    dialog.returnValue='';
    dialog.onclose=()=>{if(dialog.returnValue==='yes')action()};
    dialog.showModal();
  }
  el('remove').onclick=()=>confirmAction('Delete this transaction?','Delete',()=>{
    try{save(rows().filter(r=>r!==active));el('entry').close()}catch(e){el('editError').textContent=t(e.message)}
  });
  el('restore').onclick=()=>practice&&confirmAction('Restore the 12 sample transactions?','Reset sample',()=>practice&&save(sample));
  el('add').onclick=()=>openEntry(null);
  el('period').onchange=el('search').oninput=render;
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  el('en').onclick=()=>language(false);
  el('am').onclick=()=>language(true);
  const syncMenus=setupMenus({el,t,add});
  language(am);
}
function setupMenus({el,t,add}){
  const sheet=el('choiceSheet'),buttons=[];
  for(const id of ['period','type']){
    const select=el(id),button=document.createElement('button');
    button.type='button';button.className='menuTrigger';button.id=id+'Menu';
    button.setAttribute('aria-haspopup','dialog');
    select.hidden=true;select.after(button);
    const title=()=>t({period:'Period',type:'Type'}[id]);
    const sync=()=>{
      button.textContent=select.selectedOptions[0]?.textContent||title();
      button.setAttribute('aria-label',title()+' · '+button.textContent);
    };
    buttons.push(sync);
    button.onclick=()=>{
      el('choiceHeading').textContent=title();
      const root=el('choices');root.replaceChildren();
      for(const option of select.options){
        const row=add(root,'button','','optionRow');
        row.type='button';row.setAttribute('aria-pressed',String(option.selected));
        add(row,'span',option.textContent);
        row.onclick=()=>{
          sheet.close();
          if(!option.selected){
            select.value=option.value;
            select.dispatchEvent(new Event('change',{bubbles:true}));
          }
          sync();
        };
      }
      sheet.showModal();
      root.querySelector('[aria-pressed=true]')?.focus();
    };
  }
  return ()=>buttons.forEach(fn=>fn());
}

