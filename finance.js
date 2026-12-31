/* Private Einnahmen-/Ausgabenübersicht. Beträge werden in ganzen Rappen gerechnet. */
(() => {
 'use strict';
 const INCOME='income',EXPENSE='expense',labels={income:'Einnahme',expense:'Ausgabe'};
 const money=cents=>'CHF '+(cents/100).toLocaleString('de-CH',{minimumFractionDigits:2,maximumFractionDigits:2});
 function parseAmount(value){
  const s=String(value).trim().replace(/[’'\s]/g,'').replace(',','.');
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(s))throw Error('Betrag positiv mit höchstens zwei Nachkommastellen eingeben, z. B. 1250.50.');
  const [a,b='']=s.split('.'),n=Number(a)*100+Number(b.padEnd(2,'0'));
  if(!Number.isSafeInteger(n)||n<1||n>999999999)throw Error('Betrag muss zwischen CHF 0.01 und CHF 9’999’999.99 liegen.');
  return n;
 }
 function summarize(entries,categories,y){
  const names=new Map(categories.map(c=>[c.id,c.name]));
  const rows=entries.filter(e=>e.entry_date>=`${y}-01-01`&&e.entry_date<`${y+1}-01-01`).map(e=>({...e,amount_cents:Number(e.amount_cents),category:names.get(e.category_id)||'Unbekannte Kategorie'})).sort((a,b)=>a.entry_date.localeCompare(b.entry_date)||a.id.localeCompare(b.id));
  const months=Array.from({length:12},(_,i)=>({name:MONTHS[i],income:0,expense:0})),groups=new Map();let income=0,expense=0;
  for(const e of rows){if(![INCOME,EXPENSE].includes(e.direction)||!Number.isSafeInteger(e.amount_cents)||e.amount_cents<1)throw Error('Ungültiger Buchhaltungsbetrag. Bitte Daten prüfen.');
   if(e.direction===INCOME)income+=e.amount_cents;else expense+=e.amount_cents;
   months[Number(e.entry_date.slice(5,7))-1][e.direction]+=e.amount_cents;
   const key=e.direction+':'+e.category_id,g=groups.get(key)||{direction:e.direction,name:e.category,total:0};g.total+=e.amount_cents;groups.set(key,g);
  }
  return {year:y,rows,months,groups:[...groups.values()].sort((a,b)=>a.direction.localeCompare(b.direction)||a.name.localeCompare(b.name,'de')),income,expense,balance:income-expense};
 }
 const root=$('financeRoot');
 root.innerHTML=`<p class="hint">Was kostet dich die Ferienwohnung? Erfasse deine Einnahmen und Ausgaben ab 2026. Alle Beträge in CHF. Das gewählte Zahlungsdatum bestimmt das Jahr.</p>
 <div class="finance-head"><div><label for="financeYear">Buchhaltungsjahr</label><select id="financeYear"></select></div><div class="finance-actions"><button class="btn" id="financeReload">Aktualisieren</button><button class="btn" id="financeExcel" disabled>Excel exportieren</button><button class="btn" id="financePdf" disabled>PDF / Drucken</button></div></div>
 <p id="financeStatus" class="notice" role="status" aria-live="polite"></p>
 <div class="finance-metrics"><div><small>Einnahmen</small><b class="finance-income" id="financeIncome">…</b></div><div><small>Ausgaben</small><b class="finance-expense" id="financeExpense">…</b></div><div id="financeBalanceCard"><small id="financeBalanceLabel">Saldo</small><b id="financeBalance">…</b></div></div>
 <p class="finance-caption">Saldo = Einnahmen minus Ausgaben. Ein negativer Saldo zeigt deine ungedeckten Kosten. Es zählen nur die erfassten Zahlungen; Belegungen und PDF-Importe erzeugen keine Geldbeträge.</p>
 <div class="finance-actions"><button class="btn primary" id="financeNewIncome" disabled>+ Einnahme</button><button class="btn" id="financeNewExpense" disabled>+ Ausgabe</button></div>
 <form id="financeForm" class="finance-editor hide"><fieldset id="financeFields"><h3 id="financeEditorTitle">Zahlung erfassen</h3><div class="cols"><div><label for="financeDate">Zahlungsdatum</label><input type="date" id="financeDate" min="2026-01-01" max="2099-12-31" required></div><div><label for="financeDirection">Art</label><select id="financeDirection"><option value="income">Einnahme</option><option value="expense">Ausgabe</option></select></div><div><label for="financeCategory">Kategorie</label><select id="financeCategory" required></select></div><div><label for="financeAmount">Betrag in CHF</label><input id="financeAmount" inputmode="decimal" placeholder="1250.50" maxlength="15" required></div></div><label for="financeDescription">Bemerkung / Belegnummer (optional)</label><textarea id="financeDescription" rows="3" maxlength="1000" placeholder="z. B. Auszahlung Airbnb, Rechnung Strom"></textarea><p id="financeFormError" class="notice error" role="alert"></p><div class="finance-actions"><button class="btn primary" type="submit">Speichern</button><button class="btn" type="button" id="financeCancel">Abbrechen</button><button class="btn danger hide" type="button" id="financeDelete">Zahlung löschen</button></div></fieldset></form>
 <h3>Zahlungen <span id="financeListYear"></span></h3><div class="tablewrap"><table class="finance-table finance-payments"><thead><tr><th>Datum</th><th>Art / Kategorie</th><th>Bemerkung / Belegnummer</th><th class="money">Betrag CHF</th><th></th></tr></thead><tbody id="financeRows"></tbody></table></div>
 <h3>Übersicht nach Kategorie</h3><div class="finance-summary" id="financeGroups"></div>
 <details class="finance-months"><summary>Monatsübersicht anzeigen</summary><div class="tablewrap"><table class="finance-table finance-month-table"><thead><tr><th>Monat</th><th class="money">Einnahmen CHF</th><th class="money">Ausgaben CHF</th><th class="money">Saldo CHF</th></tr></thead><tbody id="financeMonths"></tbody></table></div></details>
 <details class="finance-category-add"><summary>Eigene Kategorie hinzufügen</summary><p class="hint">Kategorien gelten für alle Jahre. Für ausgezahlte Kurtaxen kannst du zusätzlich eine Ausgabenkategorie «Kurtaxen» anlegen.</p><form id="financeCategoryForm"><div><label for="financeCategoryDirection">Art</label><select id="financeCategoryDirection"><option value="income">Einnahme</option><option value="expense">Ausgabe</option></select></div><div><label for="financeCategoryName">Neue Kategorie</label><input id="financeCategoryName" maxlength="60" required placeholder="z. B. Reinigung oder Versicherung"></div><button class="btn" type="submit">Kategorie hinzufügen</button></form></details>`;
 let selectedYear=Math.max(2026,new Date().getFullYear()),owner=null,entries=[],categories=[],loaded=false,working=false,editing=null,draftId=null,generation=0,loadPromise=null;
 const maxYear=Math.max(2035,selectedYear+1);
 $('financeDate').max=`${maxYear}-12-31`;
 $('financeYear').innerHTML=Array.from({length:maxYear-2025},(_,i)=>`<option value="${i+2026}" ${i+2026===selectedYear?'selected':''}>${i+2026}</option>`).join('');
 const status=(message,error=false)=>{ $('financeStatus').textContent=message;$('financeStatus').classList.toggle('error',error); };
 function controls(){
  root.querySelectorAll('button').forEach(b=>b.disabled=working);
  for(const id of ['financeExcel','financePdf','financeNewIncome','financeNewExpense'])$(id).disabled=working||!loaded;
  $('financeYear').disabled=working;$('financeFields').disabled=working;
  $('financeCategoryDirection').disabled=working;$('financeCategoryName').disabled=working;
 }
 function clear(){generation++;owner=null;entries=[];categories=[];loaded=false;working=false;editing=null;loadPromise=null;$('financeForm').classList.add('hide');for(const id of ['financeAmount','financeDescription','financeCategoryName'])$(id).value='';$('financeRows').innerHTML='';$('financeGroups').innerHTML='';$('financeMonths').innerHTML='';for(const id of ['financeIncome','financeExpense','financeBalance'])$(id).textContent='…';status('');controls();}
 async function allRows(table,uid,from,to){let rows=[];for(let offset=0;;offset+=500){let q=db.from(table).select('*').eq('user_id',uid).order('id');if(from)q=q.gte('entry_date',from).lt('entry_date',to);const {data,error}=await q.range(offset,offset+499);if(error)throw error;rows.push(...data);if(data.length<500)return rows;}}
 async function load(){
  if(!isBergquellOwner(user)||busy||working)return;
  if(owner!==user.id){clear();owner=user.id;}
  const token=++generation,uid=user.id,y=selectedYear;working=true;loaded=false;for(const id of ['financeIncome','financeExpense','financeBalance'])$(id).textContent='…';$('financeRows').innerHTML='<tr><td colspan="5">Wird geladen …</td></tr>';$('financeGroups').innerHTML='';$('financeMonths').innerHTML='';$('financeListYear').textContent=y;controls();status('Buchhaltung wird geladen …');
  const run=(async()=>{try{
   const [cats,rows]=await Promise.all([allRows('bergquell_finance_categories',uid),allRows('bergquell_finance_entries',uid,`${y}-01-01`,`${y+1}-01-01`)]);
   if(token!==generation||user?.id!==uid)return;
   categories=cats.sort((a,b)=>a.name.localeCompare(b.name,'de'));entries=rows;loaded=true;renderFinance();status('');
  }catch(e){if(token===generation){status('Buchhaltung konnte nicht geladen werden. Bitte erneut aktualisieren. '+(e.message||''),true);}}
  finally{if(token===generation){working=false;loadPromise=null;controls();}}})();loadPromise=run;return run;
 }
 function currentReport(){if(!loaded||!isBergquellOwner(user)||owner!==user.id)throw Error('Buchhaltung zuerst aktualisieren.');return summarize(entries,categories,selectedYear);}
 function renderFinance(){
  const p=currentReport();$('financeIncome').textContent=money(p.income);$('financeExpense').textContent=money(p.expense);$('financeBalance').textContent=money(p.balance);$('financeBalanceLabel').textContent=p.balance<0?'Ungedeckte Kosten':p.balance>0?'Überschuss':'Saldo';$('financeBalanceCard').classList.toggle('negative',p.balance<0);$('financeListYear').textContent=selectedYear;
  $('financeRows').innerHTML=p.rows.slice().reverse().map(e=>`<tr><td>${fmt(e.entry_date)}</td><td>${labels[e.direction]}<br><strong>${escapeHtml(e.category)}</strong></td><td class="description">${escapeHtml(e.description)}</td><td class="money ${e.direction===INCOME?'finance-income':'finance-expense'}">${e.direction===INCOME?'+':'−'} ${money(e.amount_cents)}</td><td><button class="btn" data-finance-edit="${escapeHtml(e.id)}" aria-label="${escapeHtml('Zahlung vom '+fmt(e.entry_date)+' bearbeiten')}">Bearbeiten</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty">Noch keine Zahlungen in diesem Jahr. Erfasse deine erste Einnahme oder Ausgabe.</td></tr>';
  $('financeGroups').innerHTML=[INCOME,EXPENSE].map(d=>`<div><h3>${d===INCOME?'Einnahmen':'Ausgaben'}</h3><table class="finance-table"><tbody>${p.groups.filter(g=>g.direction===d).map(g=>`<tr><td>${escapeHtml(g.name)}</td><td class="money">${money(g.total)}</td></tr>`).join('')||'<tr><td>Noch keine Zahlungen</td></tr>'}</tbody></table></div>`).join('');
  $('financeMonths').innerHTML=p.months.map(m=>`<tr><td>${m.name}</td><td class="money">${money(m.income)}</td><td class="money">${money(m.expense)}</td><td class="money">${money(m.income-m.expense)}</td></tr>`).join('');
 }
 function categoryOptions(selected=''){
  const cats=categories.filter(c=>c.direction===$('financeDirection').value);$('financeCategory').innerHTML=cats.map(c=>`<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');if(cats.some(c=>c.id===selected))$('financeCategory').value=selected;
 }
 function editEntry(id=null,direction=INCOME){
  if(busy||working||!loaded)return;const e=entries.find(e=>e.id===id);editing=e?{...e}:null;draftId=e?.id||uuid();
  $('financeEditorTitle').textContent=e?'Zahlung bearbeiten':'Zahlung erfassen';$('financeDirection').value=e?.direction||direction;
  $('financeDate').value=e?.entry_date||(today().startsWith(String(selectedYear))?today():`${selectedYear}-01-01`);
  categoryOptions(e?.category_id);$('financeAmount').value=e?(Number(e.amount_cents)/100).toFixed(2):'';$('financeDescription').value=e?.description||'';$('financeFormError').textContent='';$('financeDelete').classList.toggle('hide',!e);$('financeForm').classList.remove('hide');$('financeDate').focus();$('financeForm').scrollIntoView({behavior:'smooth',block:'nearest'});
 }
 const formOpen=()=>!$('financeForm').classList.contains('hide');
 const closeEditor=()=>{editing=null;$('financeForm').classList.add('hide');$('financeFormError').textContent='';};
 function safeError(e){if(e?.code==='23505')return 'Diese Kategorie oder Zahlung ist bereits vorhanden. Bitte aktualisieren und prüfen.';return e?.message||'Speichern fehlgeschlagen. Bitte erneut versuchen.';}
 $('financeForm').onsubmit=async event=>{
  event.preventDefault();if(working||busy||!loaded||!isBergquellOwner(user))return;
  const uid=user.id,token=generation;let saved=false;
  try{
   const date=$('financeDate').value,direction=$('financeDirection').value,category=$('financeCategory').value;
   if(!isDate(date)||date<'2026-01-01'||date>`${maxYear}-12-31`)throw Error(`Gültiges Datum zwischen 2026 und ${maxYear} eingeben.`);
   if(!categories.some(c=>c.id===category&&c.direction===direction))throw Error('Bitte eine passende Kategorie wählen.');
   const amount=parseAmount($('financeAmount').value),description=$('financeDescription').value.trim();
   if(description.length>1000)throw Error('Bemerkung auf 1000 Zeichen kürzen.');
   const row={user_id:uid,id:editing?.id||draftId,entry_date:date,direction,category_id:category,amount_cents:amount,description,revision:(editing?.revision||0)+1};
   working=true;controls();$('financeFormError').textContent='';
   const q=editing?db.from('bergquell_finance_entries').update(row).eq('user_id',uid).eq('id',editing.id).eq('revision',editing.revision):db.from('bergquell_finance_entries').insert(row);
   const {data,error}=await q.select('id');if(error)throw error;if(data?.length!==1)throw Error('Diese Zahlung wurde auf einem anderen Gerät geändert. Abbrechen, aktualisieren und erneut bearbeiten.');
   if(token!==generation||user?.id!==uid)return;saved=true;closeEditor();selectedYear=Number(date.slice(0,4));if(![...$('financeYear').options].some(o=>Number(o.value)===selectedYear))$('financeYear').add(new Option(String(selectedYear),String(selectedYear)));$('financeYear').value=selectedYear;toast('Zahlung gespeichert.');
  }catch(e){if(token===generation)$('financeFormError').textContent=safeError(e);}
  finally{if(token===generation){working=false;controls();if(saved)await load();}}
 };
 $('financeDelete').onclick=async()=>{
  if(!editing||working||busy||!isBergquellOwner(user)||!confirm('Diese Zahlung endgültig löschen?'))return;
  const uid=user.id,token=generation;let deleted=false;working=true;controls();
  try{const {data,error}=await db.from('bergquell_finance_entries').delete().eq('user_id',uid).eq('id',editing.id).eq('revision',editing.revision).select('id');if(error)throw error;if(data?.length!==1)throw Error('Zahlung inzwischen geändert. Bitte abbrechen und aktualisieren.');if(token!==generation||user?.id!==uid)return;deleted=true;closeEditor();toast('Zahlung gelöscht.');}
  catch(e){if(token===generation)$('financeFormError').textContent=safeError(e);}finally{if(token===generation){working=false;controls();if(deleted)await load();}}
 };
 $('financeCategoryForm').onsubmit=async event=>{
  event.preventDefault();if(working||busy||!loaded||!isBergquellOwner(user))return;const name=$('financeCategoryName').value.trim(),direction=$('financeCategoryDirection').value;
  if(!name||name.length>60){status('Kategoriename mit 1 bis 60 Zeichen eingeben.',true);return;}
  if(categories.some(c=>c.direction===direction&&c.name.toLocaleLowerCase()===name.toLocaleLowerCase())){status('Diese Kategorie ist bereits vorhanden.',true);return;}
  const uid=user.id,token=generation;working=true;controls();
  try{const {data,error}=await db.from('bergquell_finance_categories').insert({user_id:uid,name,direction}).select('*');if(error)throw error;if(token!==generation||user?.id!==uid)return;categories.push(data[0]);categories.sort((a,b)=>a.name.localeCompare(b.name,'de'));$('financeCategoryName').value='';if(formOpen())categoryOptions($('financeCategory').value);status('Kategorie «'+name+'» hinzugefügt.');}
  catch(e){if(token===generation)status(safeError(e),true);}finally{if(token===generation){working=false;controls();}}
 };
 $('financeYear').onchange=async()=>{const y=Number($('financeYear').value);if(formOpen()&&!confirm('Jahr wechseln und die ungespeicherte Eingabe verwerfen?')){$('financeYear').value=selectedYear;return;}closeEditor();selectedYear=y;await load();};
 $('financeReload').onclick=()=>{if(formOpen()&&!confirm('Ungespeicherte Eingabe verwerfen und neu laden?'))return;closeEditor();return load();};
 $('financeDirection').onchange=()=>categoryOptions();$('financeCancel').onclick=closeEditor;
 $('financeNewIncome').onclick=()=>{if(!formOpen()||confirm('Ungespeicherte Eingabe verwerfen?'))editEntry(null,INCOME);};
 $('financeNewExpense').onclick=()=>{if(!formOpen()||confirm('Ungespeicherte Eingabe verwerfen?'))editEntry(null,EXPENSE);};
 $('financeRows').onclick=e=>{const button=e.target.closest('[data-finance-edit]');if(button&&(!formOpen()||confirm('Ungespeicherte Eingabe verwerfen?')))editEntry(button.dataset.financeEdit);};

 // XLSX: standardkonformes OOXML in einem ZIP, ohne externe Bibliotheken.
 const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 function zipStore(files){
  const encoder=new TextEncoder(),chunks=[],directory=[];let offset=0;
  const bytes=(len,values)=>{const a=new Uint8Array(len),d=new DataView(a.buffer);for(const [at,value,size] of values)size===2?d.setUint16(at,value,true):d.setUint32(at,value,true);return a;};
  const crc32=data=>{let c=0xffffffff;for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
  for(const [path,content] of files){const name=encoder.encode(path),data=encoder.encode(content),crc=crc32(data),local=bytes(30,[[0,0x04034b50,4],[4,20,2],[10,0,2],[12,33,2],[14,crc,4],[18,data.length,4],[22,data.length,4],[26,name.length,2]]);chunks.push(local,name,data);
   directory.push(bytes(46,[[0,0x02014b50,4],[4,20,2],[6,20,2],[14,33,2],[16,crc,4],[20,data.length,4],[24,data.length,4],[28,name.length,2],[42,offset,4]]),name);offset+=30+name.length+data.length;
  }
  const dirSize=directory.reduce((n,a)=>n+a.length,0);return new Blob([...chunks,...directory,bytes(22,[[0,0x06054b50,4],[8,files.length,2],[10,files.length,2],[12,dirSize,4],[16,offset,4]])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }
 function workbook(p){
  const cash=n=>({value:n/100,cash:true}),sheets=[
   {name:'Jahresübersicht',rows:[['Bergquell BQA1MITTE'],['Buchhaltungsjahr',p.year],['Währung','CHF'],['Einnahmen',cash(p.income)],['Ausgaben',cash(p.expense)],['Saldo',cash(p.balance)],['Ungedeckte Kosten',cash(Math.max(0,-p.balance))],['Nur erfasste Zahlungen nach Zahlungsdatum. Belegungen erzeugen keine Einnahmen.']]},
   {name:'Zahlungen',rows:[['Datum','Art','Kategorie','Bemerkung / Belegnummer','Einnahmen CHF','Ausgaben CHF'],...p.rows.map(e=>[fmt(e.entry_date),labels[e.direction],e.category,e.description,cash(e.direction===INCOME?e.amount_cents:0),cash(e.direction===EXPENSE?e.amount_cents:0)])]},
   {name:'Kategorien',rows:[['Art','Kategorie','Betrag CHF'],...p.groups.map(g=>[labels[g.direction],g.name,cash(g.total)])]},
   {name:'Monate',rows:[['Monat','Einnahmen CHF','Ausgaben CHF','Saldo CHF'],...p.months.map(m=>[m.name,cash(m.income),cash(m.expense),cash(m.income-m.expense)])]}
  ],ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const files=[['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
   ['_rels/.rels',`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
   ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
   ['xl/_rels/workbook.xml.rels',`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId5" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
   ['xl/styles.xml',`<?xml version="1.0"?><styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]
  ];
  const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
  sheets.forEach((sheet,i)=>{files.push([`xl/worksheets/sheet${i+1}.xml`,`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="3" width="25" customWidth="1"/><col min="4" max="4" width="55" customWidth="1"/><col min="5" max="6" width="22" customWidth="1"/></cols><sheetData>${sheet.rows.map((row,r)=>`<row r="${r+1}">${row.map((v,c)=>{const ref=col(c)+(r+1);if(typeof v==='number'||v?.cash)return `<c r="${ref}" s="${v?.cash?1:0}"><v>${typeof v==='number'?v:v.value}</v></c>`;return `<c r="${ref}" t="inlineStr" s="2"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;}).join('')}</row>`).join('')}</sheetData></worksheet>`]);});
  return zipStore(files);
 }
 function financePdf(p){
  const pdf=reportPdfWriter(),left=32;let y=96,page=1;
  const header=()=>{pdf.text(left,24,'Bergquell BQA1MITTE',21);pdf.text(left,55,`Buchhaltung ${p.year} / CHF / Zahlungsdatum`,12);pdf.text(640,30,`Erstellt: ${fmt(today())}`,10);};
  const footer=()=>{pdf.text(left,564,'Einnahmen minus Ausgaben. Nur erfasste Zahlungen, keine automatische Einnahmenberechnung.',9);pdf.text(750,564,'Seite '+page,9);};
  const ensure=h=>{if(y+h>542){footer();pdf.page();page++;header();y=96;}};
  const line=(text,size=11)=>{ensure(size+12);pdf.text(left,y,text,size);y+=size+12;};
  header();for(const [label,total] of [['Einnahmen',p.income],['Ausgaben',p.expense],['Saldo',p.balance]])line(label+': '+money(total),16);
  if(p.balance<0)line('Ungedeckte Kosten: '+money(-p.balance),13);
  y+=8;line('Monatsübersicht',15);ensure(25);pdf.text(left,y,'Monat',10);pdf.text(300,y,'Einnahmen CHF',10);pdf.text(465,y,'Ausgaben CHF',10);pdf.text(640,y,'Saldo CHF',10);y+=23;
  for(const m of p.months){ensure(22);pdf.text(left,y,m.name,11);pdf.text(300,y,money(m.income),11);pdf.text(465,y,money(m.expense),11);pdf.text(640,y,money(m.income-m.expense),11);y+=22;}
  footer();pdf.page();page++;header();y=96;
  y+=8;line('Nach Kategorie',15);
  if(!p.groups.length)line('Noch keine Zahlungen in diesem Jahr.');
  for(const g of p.groups){const lines=pdf.wrap(labels[g.direction]+': '+g.name,48);ensure(lines.length*15+10);lines.forEach((text,i)=>pdf.text(left,y+i*15,text,11));pdf.text(640,y,money(g.total),11);y+=lines.length*15+10;}
  y+=12;line('Zahlungsübersicht',15);
  if(!p.rows.length)line('Noch keine Zahlungen in diesem Jahr.');
  for(const e of p.rows){const title=pdf.wrap(`${fmt(e.entry_date)} / ${labels[e.direction]} / ${e.category}`,56),height=title.length*13+9;ensure(height+24);pdf.rect(left,y,778,height,'#edf3fb');title.forEach((text,i)=>pdf.text(left+5,y+5+i*13,text,10));pdf.text(640,y+5,money(e.amount_cents),10);y+=height+7;
   for(const text of pdf.wrap(e.description||'Keine Bemerkung',105)){ensure(15);pdf.text(left+5,y,text,10);y+=14;}y+=12;
  }footer();return pdf.finish();
 }
 function reportHtml(p){const esc=escapeHtml;return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Buchhaltung ${p.year}</title><style>@page{size:A4 landscape;margin:12mm}body{font:14px Arial,sans-serif;color:#18293c;margin:24px}h1{font-size:23px}h2{font-size:18px;margin-top:28px}.metrics{display:flex;gap:28px;flex-wrap:wrap}.metrics b{display:block;font-size:22px;margin-top:8px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{text-align:left;border-bottom:1px solid #d8e0e9;padding:10px;overflow-wrap:anywhere}th{background:#edf3fb}.money{text-align:right;white-space:nowrap}.note{white-space:pre-wrap;max-width:400px}tr{break-inside:avoid}thead{display:table-header-group}@media print{body{margin:0}}</style></head><body><h1>Bergquell BQA1MITTE</h1><p>Buchhaltung ${p.year} · CHF · Erstellt am ${fmt(today())}</p><div class="metrics"><div>Einnahmen<b>${money(p.income)}</b></div><div>Ausgaben<b>${money(p.expense)}</b></div><div>${p.balance<0?'Ungedeckte Kosten':'Saldo'}<b>${money(p.balance<0?-p.balance:p.balance)}</b></div></div><p>Nur erfasste Zahlungen nach Zahlungsdatum. Saldo = Einnahmen minus Ausgaben.</p><h2>Nach Kategorie</h2><table><thead><tr><th>Art</th><th>Kategorie</th><th class="money">Betrag CHF</th></tr></thead><tbody>${p.groups.map(g=>`<tr><td>${labels[g.direction]}</td><td>${esc(g.name)}</td><td class="money">${money(g.total)}</td></tr>`).join('')}</tbody></table><h2>Monatsübersicht</h2><table><thead><tr><th>Monat</th><th class="money">Einnahmen CHF</th><th class="money">Ausgaben CHF</th><th class="money">Saldo CHF</th></tr></thead><tbody>${p.months.map(m=>`<tr><td>${m.name}</td><td class="money">${money(m.income)}</td><td class="money">${money(m.expense)}</td><td class="money">${money(m.income-m.expense)}</td></tr>`).join('')}</tbody></table><h2>Zahlungen</h2><table><thead><tr><th>Datum</th><th>Art</th><th>Kategorie</th><th>Bemerkung / Belegnummer</th><th class="money">Betrag CHF</th></tr></thead><tbody>${p.rows.map(e=>`<tr><td>${fmt(e.entry_date)}</td><td>${labels[e.direction]}</td><td>${esc(e.category)}</td><td class="note">${esc(e.description)}</td><td class="money">${money(e.amount_cents)}</td></tr>`).join('')||'<tr><td colspan="5">Noch keine Zahlungen in diesem Jahr.</td></tr>'}</tbody></table></body></html>`;}
 $('financeExcel').onclick=()=>{try{const p=currentReport();download(`Bergquell-Buchhaltung-${p.year}.xlsx`,workbook(p),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}catch(e){status(e.message,true);}};
 $('financePdf').onclick=()=>{try{const p=currentReport(),file=new File([financePdf(p)],`Bergquell-Buchhaltung-${p.year}.pdf`,{type:'application/pdf'});openReportHtml(reportHtml(p),'financePdf',file);}catch(e){status(e.message,true);}};
 const originalRender=render;
 render=function(){originalRender();$('app').classList.toggle('accounting-active',view==='finance');if(view==='finance')show();};
 function show(){if(!isBergquellOwner(user))return;if(owner!==user.id)clear();if(!loaded&&!working)return load();}
 window.BergquellFinance={show,clear,parseAmount,summarize,workbook,pdf:financePdf,reportHtml,whenLoaded:()=>loadPromise};
 controls();
})();
