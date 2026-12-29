const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseCSV,totals,cents,exportCSV}=require('./app.js');
const day='2026-12-27';
test('original sample balance and expense categories',()=>{
  const data=parseCSV('category,amount\nIncome,15000\nFood,-2250\nTransport,-900',day);
  const t=totals(data);
  assert.equal(t.income-t.spent,1185000);
  assert.deepEqual(t.groups,[['Food',225000],['Transport',90000]]);
});
test('decimal amounts and quoted CSV round trip',()=>{
  const data=parseCSV('\uFEFFcategory,amount,description\r\nFood,"-1,234.01","Tea, ""hot"""\r\nFood,-0.09,Milk',day);
  assert.equal(totals(data).spent,123410);
  assert.deepEqual(parseCSV(exportCSV(data),day),data);
});
test('reject invalid dates, amounts and broken rows',()=>{
  for(const s of ['0','NaN','10.009','1,00','1234567890'])assert.throws(()=>cents(s));
  for(const row of ['Food,3,2026-02-29','"x,3,2026-12-01','Food,2'])assert.throws(()=>parseCSV('category,amount,date\n'+row,day));
});
test('empty and income-only ledgers',()=>{
  assert.deepEqual(totals([]),{spent:0,income:0,groups:[]});
  assert.equal(totals(parseCSV('amount\n100.25',day)).income,10025);
});
test('manual entries survive reopening, edits and failed saves independently of sample data',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 class Elem{
   constructor(text,value){this.textContent=text;this.value=value||'';this.style={};this.children=[];this.options=[];this.selectedOptions=[]}
   setAttribute(){}after(){}append(n){this.children.push(n)}replaceChildren(){this.children=[];this.options=[]}add(n){this.options.push(n)}showModal(){this.open=true}close(){this.open=false}
 }
 const nodes={},el=id=>{assert.ok(html.includes('id="'+id+'"'),id);return nodes[id]??=new Elem()};
 const document={documentElement:{},getElementById:el,createElement:()=>new Elem(),querySelectorAll:()=>[]};
 const keys=[],storage=new Map();
 let full=false;
 function launch(){
 for(const id of Object.keys(nodes))delete nodes[id];
 const ctx=vm.createContext({document,Option:Elem,coinScene:()=>()=>{},localStorage:{getItem(k){keys.push(k);return storage.get(k)??null},setItem(k,v){if(full)throw Error();keys.push(k);storage.set(k,v)}}});
 for(const f of ['language','app'])vm.runInContext(fs.readFileSync(__dirname+'/'+f+'.js','utf8'),ctx);
 }
 launch();
 assert.equal(el('net').textContent,'0.00');
 assert.equal(el('restore').hidden,true);
 function record(type,amount){
   el('add').onclick();el('type').value=type;el('amount').value=amount;
   el('description').value='Example';el('category').value='Work';
   el('edit').onsubmit({preventDefault(){}});
 }
 record('Income','1500');record('Expense','200.25');
 launch();
 assert.equal(el('net').textContent,'1,299.75');
 assert.equal(el('list').children.length,2);
 el('example').onclick();
 assert.equal(el('net').textContent,'18,100.00');
 assert.equal(el('list').children.length,12);
 el('add').onclick();
 el('amount').value='100';el('description').value='Test expense';el('category').value='Food';
 el('edit').onsubmit({preventDefault(){}});
 assert.equal(el('net').textContent,'18,000.00');
 el('search').value='Test expense';el('search').oninput();
 assert.equal(el('list').children.length,1);
 el('am').onclick();assert.equal(document.documentElement.lang,'am');
 el('restore').onclick();el('confirmDialog').returnValue='yes';el('confirmDialog').onclose();
 assert.equal(el('list').children.length,12);
 assert.equal(el('net').textContent,'18,100.00');
 el('personal').onclick();
 assert.equal(el('net').textContent,'1,299.75');
 el('list').children[0].children.at(-1).onclick();
 el('amount').value='300';
 el('edit').onsubmit({preventDefault(){}});
 launch();
 assert.equal(el('net').textContent,'1,200.00');
 el('list').children[0].children.at(-1).onclick();
 el('remove').onclick();el('confirmDialog').returnValue='yes';el('confirmDialog').onclose();
 launch();
 assert.equal(el('net').textContent,'1,500.00');
 full=true;record('Expense','10');
 assert.ok(el('editError').textContent);
 launch();
 assert.equal(el('net').textContent,'1,500.00');
 assert.ok(keys.every(key=>['mizan.lang','onebirr.manual.v1'].includes(key)));
});
