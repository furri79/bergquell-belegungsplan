// Run: node tests/accounting.browser.cjs (requires playwright; no real account used).
const {chromium}=require('playwright');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const base=path.resolve(__dirname,'..');
const artifacts=path.join(base,'.test-output');
const owner='5e2c9989-2d43-4c98-9b55-28cb78c75039';
(async()=>{
 await fs.mkdir(artifacts,{recursive:true});
 const lambda=process.env.LAMBDA_CHROMIUM? (await import(process.env.LAMBDA_CHROMIUM)).default:null;
 const browser=await chromium.launch({headless:true,executablePath:lambda?await lambda.executablePath():process.env.CHROMIUM_PATH||undefined,args:lambda?lambda.args:[]});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({owner})=>{
   const cats=[['a','income','Airbnb'],['b','income','Beltour'],['c','income','Andere Vermietung'],['d','income','Kurtaxen'],['e','expense','Strom'],['f','expense','Zins'],['g','expense','Steuern'],['h','expense','Gemeinde'],['i','expense','Verwaltung']].map(([id,direction,name])=>({id,direction,name,user_id:owner}));
   const data={bergquell_finance_categories:cats,bergquell_finance_entries:[],bergquell_bookings:[]};
   const state={data,failRead:false,failWrite:false,loseNextInsert:false,lastInsert:null,reads:0};window.mockFinance=state;
   function query(table){const filters=[];let mode='read',payload=null,range=[0,999];const q={
    select(){return q;},eq(k,v){filters.push(r=>r[k]===v);return q;},gte(k,v){filters.push(r=>r[k]>=v);return q;},lt(k,v){filters.push(r=>r[k]<v);return q;},order(){return q;},limit(){return q;},range(a,b){range=[a,b];return q;},
    insert(row){mode='insert';payload=row;return q;},update(row){mode='update';payload=row;return q;},delete(){mode='delete';return q;},
    then(resolve,reject){try{let result;
     if(mode==='read'){state.reads++;if(state.failRead&&table.includes('finance'))result={error:{message:'Test offline'}};else result={data:data[table].filter(r=>filters.every(f=>f(r))).slice(range[0],range[1]+1).map(r=>({...r})),error:null};}
     else if(state.failWrite)result={error:{message:'Test Schreibfehler'}};
     else if(mode==='insert'){
      const row={id:crypto.randomUUID(),...payload};state.lastInsert=row;
      if(data[table].some(r=>r.id===row.id)||(table.endsWith('categories')&&data[table].some(r=>r.direction===row.direction&&r.name.toLowerCase()===row.name.toLowerCase())))result={error:{code:'23505'}};
      else{data[table].push({...row});result=state.loseNextInsert?{error:{message:'Verbindung nach Speichern abgebrochen'}}:{data:[{...row}],error:null};state.loseNextInsert=false;}
     }else{const hits=data[table].filter(r=>filters.every(f=>f(r)));if(mode==='update')hits.forEach(r=>Object.assign(r,payload));else data[table]=data[table].filter(r=>!hits.includes(r));result={data:hits.map(r=>({...r})),error:null};}
     resolve(result);
    }catch(e){reject(e);}}
   };return q;}
   const ch={on(){return ch;},subscribe(){return ch;}};
   window.supabase={createClient:()=>({from:query,auth:{getUser:async()=>({data:{user:{id:owner,email:'dummy@example.ch'}}}),signOut:async()=>({error:null})},channel:()=>ch,removeChannel:()=>{}})};
  },{owner});
  await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='belegung.test'){const file=u.pathname==='/'?'index.html':u.pathname.slice(1);try{await route.fulfill({body:await fs.readFile(path.join(base,file)),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});}catch{await route.fulfill({status:404,body:''});}}else await route.fulfill({body:'',contentType:'text/javascript'});});
  page.on('dialog',d=>d.accept());
  await page.goto('https://belegung.test/');await page.locator('[data-view="finance"]').click();await page.locator('#financeYear').selectOption('2026');await page.waitForFunction(()=>document.querySelector('#financeNewIncome').disabled===false);
  assert.match(await page.locator('#financeIncome').innerText(),/0\.00/);
  const parse=await page.evaluate(()=>{const f=BergquellFinance.parseAmount;return ['0.10','0,20',"1’250.50",'9999999.99'].map(f);});assert.deepEqual(parse,[10,20,125050,999999999]);
  for(const amount of ['-1','0','NaN','1.234','1e3','10000000.00'])assert.equal(await page.evaluate(v=>{try{BergquellFinance.parseAmount(v);return false;}catch{return true;}},amount),true);
  async function add(direction,category,amount,date='2026-03-15',note='Testzahlung'){
   await page.locator(direction==='income'?'#financeNewIncome':'#financeNewExpense').click();await page.locator('#financeDate').fill(date);await page.locator('#financeCategory').selectOption({label:category});await page.locator('#financeAmount').fill(amount);await page.locator('#financeDescription').fill(note);await page.locator('#financeForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#financeForm').classList.contains('hide')&&!document.querySelector('#financeNewIncome').disabled);
  }
  await add('income','Airbnb','1250,50');await add('income','Andere Vermietung','500.20','2026-12-31','=SUM(A1:A2) <script>alert(1)</script>');await add('expense','Strom','300.10');
  assert.match(await page.locator('#financeIncome').innerText(),/1.750\.70/);assert.match(await page.locator('#financeExpense').innerText(),/300\.10/);assert.match(await page.locator('#financeBalance').innerText(),/1.450\.60/);
  assert.equal(await page.locator('#financeRows tr').count(),3);assert.equal(await page.locator('#financeRows script').count(),0);
  await page.locator('.finance-category-add summary').click();await page.locator('#financeCategoryDirection').selectOption('expense');await page.locator('#financeCategoryName').fill('Reinigung');await page.locator('#financeCategoryForm button').click();await page.waitForFunction(()=>document.querySelector('#financeStatus').textContent.includes('hinzugefügt'));
  await add('expense','Reinigung','50.05');assert.match(await page.locator('#financeBalance').innerText(),/1.400\.55/);
  // Edit and stale revision protection.
  await page.locator('#financeRows tr').filter({hasText:'Reinigung'}).getByRole('button').click();await page.locator('#financeAmount').fill('100.05');await page.locator('#financeForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#financeForm').classList.contains('hide')&&!document.querySelector('#financeNewIncome').disabled);assert.match(await page.locator('#financeBalance').innerText(),/1.350\.55/);
  await page.locator('#financeRows tr').filter({hasText:'Reinigung'}).getByRole('button').click();await page.evaluate(()=>{const id=mockFinance.data.bergquell_finance_entries.at(-1).id;mockFinance.data.bergquell_finance_entries.find(e=>e.id===id).revision++;});await page.locator('#financeAmount').fill('900');await page.locator('#financeForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#financeFormError').textContent.includes('anderen Gerät'));await page.locator('#financeCancel').click();await page.locator('#financeReload').click();await page.waitForFunction(()=>!document.querySelector('#financeNewIncome').disabled);
  // Delete only selected entry.
  await page.locator('#financeRows tr').filter({hasText:'Reinigung'}).getByRole('button').click();await page.locator('#financeDelete').click();await page.waitForFunction(()=>document.querySelector('#financeRows').querySelectorAll('tr').length===3&&!document.querySelector('#financeNewIncome').disabled);
  // Failed write retains editor and restores controls.
  await page.locator('#financeNewExpense').click();await page.locator('#financeAmount').fill('20');await page.evaluate(()=>mockFinance.failWrite=true);await page.locator('#financeForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#financeFormError').textContent.includes('Schreibfehler'));assert.equal(await page.locator('#financeForm').isVisible(),true);await page.evaluate(()=>mockFinance.failWrite=false);await page.locator('#financeCancel').click();
  // Ambiguous response: retry same UUID cannot duplicate an already saved payment.
  await page.locator('#financeNewIncome').click();await page.locator('#financeAmount').fill('10');await page.evaluate(()=>mockFinance.loseNextInsert=true);await page.locator('#financeForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#financeFormError').textContent.includes('abgebrochen'));const count=await page.evaluate(()=>mockFinance.data.bergquell_finance_entries.length);await page.locator('#financeForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#financeFormError').textContent.includes('bereits'));assert.equal(await page.evaluate(()=>mockFinance.data.bergquell_finance_entries.length),count);await page.locator('#financeCancel').click();await page.locator('#financeReload').click();await page.waitForFunction(()=>!document.querySelector('#financeNewIncome').disabled);
  // Export exact year, real XLSX and PDF, long texts and multipage output.
  await page.evaluate(()=>{const uid=mockFinance.data.bergquell_finance_categories[0].user_id;mockFinance.data.bergquell_finance_entries.push({id:'outside',user_id:uid,entry_date:'2027-01-01',direction:'income',category_id:'a',amount_cents:99999999,description:'Must not appear',revision:1});});
  const xp=page.waitForEvent('download');await page.locator('#financeExcel').click();const x=await xp;await x.saveAs(path.join(artifacts,'accounting.xlsx'));
  await page.locator('#financePdf').click();assert.equal(await page.locator('#reportOverlay').isVisible(),true);assert.match(await page.frameLocator('#reportFrame').locator('h1').innerText(),/Bergquell/);assert.equal(await page.frameLocator('#reportFrame').locator('script').count(),0);const pp=page.waitForEvent('download');await page.locator('#reportPdfDownload').click();const pdf=await pp;await pdf.saveAs(path.join(artifacts,'accounting.pdf'));await page.locator('#reportBack').click();assert.equal(await page.locator('#financeSection').isVisible(),true);
  await page.evaluate(async()=>{const p=BergquellFinance.summarize([{id:'1',entry_date:'2026-01-01',direction:'expense',category_id:'x',amount_cents:10000,description:'long note '.repeat(110)}],[{id:'x',name:'Strom'}],2026);const blob=BergquellFinance.pdf({...p,rows:Array.from({length:25},()=>p.rows[0])});window.multiPdf=Array.from(new Uint8Array(await blob.arrayBuffer()));});await fs.writeFile(path.join(artifacts,'multipage.pdf'),Buffer.from(await page.evaluate(()=>multiPdf)));
  // Year boundary and failure cannot silently export old totals.
  await page.locator('#financeYear').selectOption('2027');await page.waitForFunction(()=>!document.querySelector('#financeNewIncome').disabled);assert.match(await page.locator('#financeIncome').innerText(),/999.999\.99/);
  await page.evaluate(()=>mockFinance.failRead=true);await page.locator('#financeReload').click();await page.waitForFunction(()=>document.querySelector('#financeStatus').textContent.includes('nicht geladen'));assert.equal(await page.locator('#financeExcel').isDisabled(),true);assert.equal(await page.locator('#financeIncome').innerText(),'…');await page.evaluate(()=>mockFinance.failRead=false);await page.locator('#financeYear').selectOption('2026');await page.waitForFunction(()=>!document.querySelector('#financeNewIncome').disabled);
  // Pagination must include every payment beyond the API page size.
  const previous=await page.evaluate(()=>JSON.parse(JSON.stringify(mockFinance.data.bergquell_finance_entries)));
  await page.evaluate(({owner})=>{mockFinance.data.bergquell_finance_entries=Array.from({length:1001},(_,i)=>({id:String(i),user_id:owner,entry_date:'2026-01-01',direction:'income',category_id:'a',amount_cents:100,description:'Pagination test',revision:1}));},{owner});
  await page.locator('#financeReload').click();await page.waitForFunction(()=>!document.querySelector('#financeNewIncome').disabled);assert.equal(await page.locator('#financeRows tr').count(),1001);assert.match(await page.locator('#financeIncome').innerText(),/1.001\.00/);
  await page.evaluate(rows=>mockFinance.data.bergquell_finance_entries=rows,previous);await page.locator('#financeReload').click();await page.waitForFunction(()=>!document.querySelector('#financeNewIncome').disabled);
  assert.equal(await page.evaluate(()=>BergquellFinance.summarize([{id:'e',entry_date:'2026-01-01',direction:'expense',category_id:'x',amount_cents:101}],[],2026).balance),-101);
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(artifacts,'accounting-mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
  // Check every preset and logout clears visible financial data.
  await page.locator('#financeNewIncome').click();assert.equal(await page.locator('#financeCategory option').count(),4);await page.locator('#financeCancel').click();await page.locator('#signOut').click();assert.equal(await page.locator('#financeIncome').innerText(),'…');assert.equal(await page.locator('#financeRows').innerText(),'');
  assert.deepEqual(errors,[]);console.log('Accounting browser checks passed: CRUD, rounding, categories, conflicts, export, year filtering, errors, mobile, logout.');
 }finally{await browser.close();}
 execFileSync('python',['-c',`import openpyxl,fitz
p='${artifacts.replaceAll('\\','/')}'
w=openpyxl.load_workbook(p+'/accounting.xlsx',data_only=False)
assert w.sheetnames==['Jahresübersicht','Zahlungen','Kategorien','Monate']
assert w['Jahresübersicht']['B4'].value==1760.7
assert w['Jahresübersicht']['B5'].value==300.1
assert w['Jahresübersicht']['B6'].value==1460.6
assert w['Zahlungen'].max_row==5
assert all(c.data_type!='f' for row in w['Zahlungen'] for c in row)
assert not any(c.value=='Must not appear' for row in w['Zahlungen'] for c in row)
d=fitz.open(p+'/accounting.pdf');t=''.join(page.get_text() for page in d)
assert 'Buchhaltung 2026' in t and 'Airbnb' in t and 'Andere Vermietung' in t
assert 'Must not appear' not in t
assert fitz.open(p+'/multipage.pdf').page_count>4
print('Real XLSX parsed with openpyxl; PDF and multipage PDF parsed with PyMuPDF.')`],{stdio:'inherit'});
})().catch(e=>{console.error(e);process.exitCode=1;});
