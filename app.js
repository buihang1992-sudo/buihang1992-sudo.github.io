import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
const sb=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me=null,tasks=[],docs=[],users=[];
const roles={admin:'Quản trị kỹ thuật',secretary:'Bí thư Đảng ủy',standing:'Thường trực Đảng ủy',office:'Văn phòng Đảng ủy',agency:'Cơ quan chủ trì'};
const managers=()=>['admin','office'].includes(me?.role), leaders=()=>['admin','office','secretary','standing'].includes(me?.role);
const dateFmt=d=>d?new Date(d+'T00:00:00').toLocaleDateString('vi-VN'):'Chưa xác định';
function due(t){if(t.status==='Đã hoàn thành')return ['Đã hoàn thành','green'];if(!t.deadline)return ['Chưa có thời hạn','gray'];let n=Math.ceil((new Date(t.deadline+'T00:00:00')-new Date(new Date().toDateString()))/86400000);if(n<0)return ['Quá hạn','red'];if(n<=3)return ['Cần tập trung','yellow'];if(n<=7)return ['Ưu tiên khẩn trương','purple'];return ['Còn hạn','green']}
function notice(s){$('alert').hidden=!s;$('alert').textContent=s||''}
async function log(action,type,id,detail){await sb.from('activity_logs').insert({user_id:me.id,action,object_type:type,object_id:id?String(id):null,detail})}
async function load(){let [a,b]=await Promise.all([sb.from('tasks').select('*').order('deadline',{ascending:true,nullsFirst:false}),sb.from('documents').select('*').order('issue_date',{ascending:false,nullsFirst:false})]);if(a.error)throw a.error;if(b.error)throw b.error;tasks=a.data;docs=b.data;renderAll()}
function showTab(id){document.querySelectorAll('.tab').forEach(x=>x.hidden=x.id!==id);document.querySelectorAll('nav [data-tab]').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));if(id==='users')loadUsers();if(id==='logs')loadLogs()}
document.querySelector('nav').onclick=e=>{let b=e.target.closest('[data-tab]');if(b)showTab(b.dataset.tab)};
$('loginForm').onsubmit=async e=>{e.preventDefault();$('loginError').textContent='';let f=new FormData(e.target);let {data,error}=await sb.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error){$('loginError').textContent='Không đăng nhập được. Kiểm tra email, mật khẩu hoặc liên hệ Văn phòng.';return}await start(data.user)};
async function start(user){let {data,error}=await sb.from('profiles').select('*').eq('id',user.id).single();if(error||!data?.active){await sb.auth.signOut();$('loginError').textContent='Tài khoản chưa được kích hoạt. Liên hệ Văn phòng.';return}me={...data,id:user.id};$('login').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;$('identity').textContent=`${me.full_name} · ${roles[me.role]} · ${me.agency}`;$('usersNav').hidden=!managers();$('logsNav').hidden=!leaders();document.querySelectorAll('.manager').forEach(b=>b.hidden=!managers());await load();showTab('overview')}
$('logout').onclick=async()=>{await sb.auth.signOut();location.reload()};
sb.auth.onAuthStateChange(async(event,session)=>{if(event==='SIGNED_IN'&&session?.user&&!me)await start(session.user)});
async function renderAll(){let total=tasks.length,done=tasks.filter(t=>t.status==='Đã hoàn thành').length,doing=tasks.filter(t=>t.status==='Đang thực hiện').length,over=tasks.filter(t=>due(t)[1]==='red').length;$('metrics').innerHTML=[['Tổng nhiệm vụ',total],['Đã hoàn thành',done],['Đang thực hiện',doing],['Quá hạn',over]].map(([x,y])=>`<div class="metric">${x}<b>${y}</b></div>`).join('');let hot=tasks.filter(t=>['red','yellow','purple'].includes(due(t)[1]));$('urgentRows').innerHTML=hot.map(t=>`<tr><td>${esc(t.title)}</td><td>${esc(t.agency)}</td><td>${dateFmt(t.deadline)}</td><td><span class="tag ${due(t)[1]}">${due(t)[0]}</span></td></tr>`).join('')||'<tr><td colspan="4" class="empty">Không có nhiệm vụ cần đôn đốc.</td></tr>';renderTasks();renderDocs()}
function renderTasks(){let q=$('searchTask').value.toLowerCase(),st=$('statusFilter').value;let arr=tasks.filter(t=>(!q||[t.title,t.document_ref,t.agency].join(' ').toLowerCase().includes(q))&&(!st||t.status===st));$('taskRows').innerHTML=arr.map((t,i)=>`<tr><td>${i+1}</td><td><b>${esc(t.title)}</b><br><span class="tag ${due(t)[1]}">${due(t)[0]}</span><br><small>${esc(t.result||'Chưa cập nhật kết quả')}</small></td><td>${esc(t.document_ref||'—')}</td><td>${esc(t.agency)}</td><td>${dateFmt(t.deadline)}</td><td>${esc(t.status)} · ${t.progress}%<br>${esc(t.result||'—')}</td><td><button data-edit="${t.id}">Cập nhật</button>${managers()?` <button class="secondary" data-delete="${t.id}">Xóa</button>`:''}</td></tr>`).join('')||'<tr><td colspan="7" class="empty">Chưa có nhiệm vụ.</td></tr>'}
$('searchTask').oninput=renderTasks;$('statusFilter').onchange=renderTasks;
$('taskRows').onclick=async e=>{let id=e.target.dataset.edit||e.target.dataset.delete;if(!id)return;let t=tasks.find(x=>x.id===id);if(e.target.dataset.delete){if(confirm('Xóa nhiệm vụ này?')){let {error}=await sb.from('tasks').delete().eq('id',id);if(error)return alert(error.message);await log('Xóa nhiệm vụ','task',id,t.title);await load()}return}
const fields=managers()?[['title','Nội dung công việc','textarea',t.title],['source','Cấp giao','text',t.source],['document_ref','Văn bản giao','text',t.document_ref],['agency','Cơ quan chủ trì','text',t.agency],['deadline','Thời hạn','date',t.deadline],['status','Trạng thái','select',t.status,['Chưa triển khai','Đang thực hiện','Chờ xác nhận','Đã hoàn thành']],['progress','Tiến độ (%)','number',t.progress],['result','Kết quả','textarea',t.result],['note','Ghi chú','textarea',t.note]]:[['status','Trạng thái','select',t.status,['Chưa triển khai','Đang thực hiện','Chờ xác nhận','Đã hoàn thành']],['progress','Tiến độ (%)','number',t.progress],['result','Kết quả thực hiện','textarea',t.result]];
openForm('Cập nhật nhiệm vụ',fields,async v=>{let {error}=await sb.from('tasks').update(v).eq('id',id);if(error)throw error;await log('Cập nhật nhiệm vụ','task',id,'Cập nhật tiến độ, trạng thái hoặc kết quả');await load()})};
$('newTask').onclick=()=>openForm('Giao nhiệm vụ',[['title','Nội dung công việc','textarea',''],['source','Cấp giao','text','Thường trực Đảng ủy'],['document_ref','Văn bản giao','text',''],['agency','Cơ quan chủ trì','text',''],['deadline','Thời hạn','date',''],['status','Trạng thái','select','Chưa triển khai',['Chưa triển khai','Đang thực hiện','Chờ xác nhận','Đã hoàn thành']],['progress','Tiến độ (%)','number','0'],['result','Kết quả','textarea','']],async v=>{if(!v.title.trim()||!v.agency.trim())throw Error('Phải nhập nội dung và cơ quan chủ trì.');let {data,error}=await sb.from('tasks').insert({...v,created_by:me.id,updated_by:me.id,progress:Number(v.progress)||0}).select().single();if(error)throw error;await log('Giao nhiệm vụ','task',data.id,data.title);await load()});
function renderDocs(){$('docRows').innerHTML=docs.map(d=>`<tr><td>${esc(d.number)}</td><td>${dateFmt(d.issue_date)}</td><td>${esc(d.issuer)}</td><td>${esc(d.summary)}</td><td>${managers()?`<button class="secondary" data-docdel="${d.id}">Xóa</button>`:''}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">Chưa có văn bản.</td></tr>'}
$('newDoc').onclick=()=>openForm('Thêm văn bản giao',[['number','Số, ký hiệu','text',''],['issue_date','Ngày ban hành','date',''],['issuer','Cơ quan ban hành','text',''],['doc_type','Loại văn bản','text','Công văn'],['summary','Trích yếu','textarea',''],['note','Ghi chú','textarea','']],async v=>{let {data,error}=await sb.from('documents').insert({...v,created_by:me.id}).select().single();if(error)throw error;await log('Thêm văn bản','document',data.id,data.number);await load()});
$('docRows').onclick=async e=>{let id=e.target.dataset.docdel;if(!id)return;if(confirm('Xóa văn bản này?')){let {error}=await sb.from('documents').delete().eq('id',id);if(error)return alert(error.message);await log('Xóa văn bản','document',id,'Xóa văn bản giao');await load()}};
async function loadUsers(){let {data,error}=await sb.from('profiles').select('*').order('full_name');if(error)return notice(error.message);users=data;$('userRows').innerHTML=users.map(u=>`<tr><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${roles[u.role]}</td><td>${esc(u.agency)}</td><td>${u.active?'Đang hoạt động':'Đã khóa'}</td><td><button class="secondary" data-active="${u.id}" data-value="${!u.active}">${u.active?'Khóa':'Mở khóa'}</button></td></tr>`).join('')}
$('newUser').onclick=()=>openForm('Cấp tài khoản',[['email','Email đăng nhập','email',''],['full_name','Họ và tên','text',''],['role','Vai trò','select','agency',['secretary','standing','office','agency']],['agency','Cơ quan, đơn vị','text',''],['password','Mật khẩu tạm thời (ít nhất 14 ký tự)','password','']],async v=>{let {data,error}=await sb.functions.invoke('create-user',{body:{...v}});if(error)throw error;if(data?.error)throw Error(data.error);await loadUsers();notice('Đã tạo tài khoản. Chuyển mật khẩu tạm thời cho người dùng qua kênh riêng và yêu cầu đổi ngay sau khi đăng nhập.')});
$('userRows').onclick=async e=>{let id=e.target.dataset.active;if(!id)return;let {data,error}=await sb.functions.invoke('set-user-status',{body:{id,active:e.target.dataset.value==='true'}});if(error||data?.error)return alert(error?.message||data.error);await loadUsers()};
async function loadLogs(){let {data,error}=await sb.from('activity_logs').select('*,profiles(full_name)').order('created_at',{ascending:false}).limit(500);if(error)return notice(error.message);$('logRows').innerHTML=data.map(l=>`<tr><td>${new Date(l.created_at).toLocaleString('vi-VN')}</td><td>${esc(l.profiles?.full_name||'')}</td><td>${esc(l.action)}</td><td>${esc(l.detail)}</td></tr>`).join('')}
function openForm(title,fields,save){$('dlgTitle').textContent=title;$('dlgError').textContent='';$('dlgFields').innerHTML=fields.map(([n,label,type,val,opts])=>{let e=type==='textarea'?`<textarea name="${n}">${esc(val)}</textarea>`:type==='select'?`<select name="${n}">${opts.map(o=>`<option value="${esc(o)}" ${o===val?'selected':''}>${esc(roles[o]||o)}</option>`).join('')}</select>`:`<input name="${n}" type="${type}" value="${esc(val)}" ${type==='number'?'min="0" max="100"':''} ${['email','password'].includes(type)?'required':''}>`;return `<label>${label}${e}</label>`}).join('');$('dlg').showModal();$('dlgForm').onsubmit=async e=>{e.preventDefault();let v=Object.fromEntries(new FormData(e.target));try{await save(v);$('dlg').close()}catch(err){$('dlgError').textContent=err.message||'Có lỗi xảy ra'}}}
$('cancel').onclick=()=>$('dlg').close();$('refresh').onclick=async()=>{try{await load();notice('Đã cập nhật dữ liệu.')}catch(e){notice(e.message)}};
$('exportCsv').onclick=()=>{let rows=[['TT','NỘI DUNG CÔNG VIỆC','VĂN BẢN GIAO','CƠ QUAN CHỦ TRÌ','THỜI HẠN','KẾT QUẢ'],...tasks.map((t,i)=>[i+1,t.title,t.document_ref,t.agency,t.deadline,t.result])];let csv='\ufeff'+rows.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='Danh_sach_nhiem_vu_La_Lay.csv';a.click();URL.revokeObjectURL(a.href)};
$('printTasks').onclick=()=>window.print();
(async()=>{const {data:{session}}=await sb.auth.getSession();if(session?.user)await start(session.user)})();


// ===== XUAT BAO CAO DAY DU NHIEM VU DANG UY XA LA LAY =====

function overviewReportHtml() {
  const escR = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;',
    '"':'&quot;', "'":'&#39;'
  }[c]));

  const colorMap = {
    red: ['#B42318', '#FFFFFF'],
    green: ['#16803C', '#FFFFFF'],
    yellow: ['#F4C542', '#382500'],
    purple: ['#6941C6', '#FFFFFF'],
    orange: ['#C65D0A', '#FFFFFF'],
    gray: ['#667085', '#FFFFFF']
  };

  const done = tasks.filter(t => t.status === 'Đã hoàn thành').length;
  const overdue = tasks.filter(t =>
    t.status !== 'Đã hoàn thành' && due(t)[1] === 'red'
  ).length;
  const notDone = tasks.length - done;

  const summary = `
    <table class="summary">
      <tr>
        <td><b>TỔNG NHIỆM VỤ</b><strong>${tasks.length}</strong></td>
        <td><b>ĐÃ HOÀN THÀNH</b><strong>${done}</strong></td>
        <td><b>CHƯA HOÀN THÀNH</b><strong>${notDone}</strong></td>
        <td><b>QUÁ HẠN</b><strong>${overdue}</strong></td>
      </tr>
    </table>`;

  // Xuất toàn bộ nhiệm vụ, không lọc hoặc giới hạn số dòng
  const rows = tasks.map((t, i) => {
    const [label, color] = due(t);
    const completed = t.status === 'Đã hoàn thành';
    const isOverdue = !completed && color === 'red';

    const statusLabel = completed
      ? 'ĐÃ HOÀN THÀNH'
      : isOverdue ? 'QUÁ HẠN' : 'CHƯA HOÀN THÀNH';

    const statusBg = completed
      ? '#16803C'
      : isOverdue ? '#B42318' : '#D97706';

    const [bg, fg] = colorMap[color] || colorMap.gray;

    return `
      <tr>
        <td class="center">${i + 1}</td>
        <td><b>${escR(t.title)}</b></td>
        <td>${escR(t.document_ref || '—')}</td>
        <td>${escR(t.agency || '—')}</td>
        <td class="center">${escR(dateFmt(t.deadline))}</td>
        <td class="center">
          <span class="tag" style="background:${statusBg};color:white">
            ${statusLabel}
          </span>
          <br>
          <span class="tag" style="background:${bg};color:${fg}">
            ${escR(label)}
          </span>
        </td>
        <td>${escR(t.result || 'Chưa cập nhật kết quả')}</td>
      </tr>`;
  }).join('');

  return `<!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Bảng tổng hợp nhiệm vụ Đảng ủy xã La Lay</title>
    <style>
      @page {
        size: A4 landscape;
        margin: 1.2cm;
      }
      body {
        font-family: "Times New Roman", serif;
        font-size: 11pt;
        color: #111;
      }
      h1 {
        text-align: center;
        font-size: 16pt;
        margin: 5px;
      }
      .subtitle {
        text-align: center;
        font-style: italic;
        margin: 10px 0 18px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      .summary td {
        border: 1px solid #555;
        text-align: center;
        padding: 8px;
        background: #E9EDF3;
      }
      .summary strong {
        display: block;
        font-size: 19pt;
        margin-top: 5px;
      }
      th {
        background: #263F60;
        color: white;
        border: 1px solid #333;
        padding: 8px 5px;
        text-align: center;
      }
      td {
        border: 1px solid #777;
        padding: 7px;
        vertical-align: top;
      }
      tbody tr:nth-child(even) {
        background: #F1F3F6;
      }
      .center {
        text-align: center;
      }
      .tag {
        display: inline-block;
        padding: 4px 6px;
        margin: 3px 0;
        font-weight: bold;
        border-radius: 3px;
        font-size: 9pt;
      }
      .note {
        font-size: 9pt;
        font-style: italic;
        margin-top: 12px;
      }
    </style>
  </head>
  <body>
    <h1>ĐẢNG ỦY XÃ LA LAY</h1>
    <h1>BẢNG TỔNG HỢP THEO DÕI, ĐÔN ĐỐC NHIỆM VỤ</h1>
    <p class="subtitle">Tổng hợp toàn bộ nhiệm vụ trên hệ thống</p>

    ${summary}

    <br>

    <table>
      <thead>
        <tr>
          <th style="width:4%">TT</th>
          <th style="width:25%">NỘI DUNG CÔNG VIỆC</th>
          <th style="width:14%">VĂN BẢN GIAO</th>
          <th style="width:13%">CƠ QUAN CHỦ TRÌ</th>
          <th style="width:9%">THỜI HẠN</th>
          <th style="width:15%">TÌNH TRẠNG</th>
          <th style="width:20%">KẾT QUẢ</th>
        </tr>
      </thead>
      <tbody>
        ${rows || '<tr><td colspan="7">Chưa có nhiệm vụ.</td></tr>'}
      </tbody>
    </table>

    <p class="note">
      Tổng số nhiệm vụ được xuất: ${tasks.length}.
      Dữ liệu được tổng hợp từ hệ thống tại thời điểm xuất báo cáo.
    </p>
  </body>
  </html>`;
}

function addOverviewExportButtons() {
  const metrics = document.getElementById('metrics');

  if (!metrics || document.getElementById('exportOverviewWord')) {
    return;
  }

  const bar = document.createElement('div');
  bar.style.cssText =
    'display:flex;gap:10px;flex-wrap:wrap;margin:12px 0';

  bar.innerHTML = `
    <button id="exportOverviewWord" type="button">
      Xuất Word đầy đủ nhiệm vụ
    </button>
    <button id="printOverviewPdf" type="button">
      In / lưu PDF đầy đủ nhiệm vụ
    </button>
  `;

  metrics.insertAdjacentElement('afterend', bar);

  document.getElementById('exportOverviewWord').onclick = () => {
    const blob = new Blob(
      ['\ufeff', overviewReportHtml()],
      { type: 'application/msword;charset=utf-8' }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');

    a.href = url;
    a.download = 'Bang_tong_hop_day_du_nhiem_vu_La_Lay.doc';
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  document.getElementById('printOverviewPdf').onclick = () => {
    const w = window.open('', '_blank');

    if (!w) {
      alert('Trình duyệt đang chặn cửa sổ in. Hãy cho phép cửa sổ bật lên.');
      return;
    }

    w.document.open();
    w.document.write(overviewReportHtml());
    w.document.close();

    w.onload = () => {
      w.focus();
      w.print();
    };
  };
}

addOverviewExportButtons();

const overviewObserver = new MutationObserver(() => {
  addOverviewExportButtons();
});

overviewObserver.observe(document.body, {
  childList: true,
  subtree: true
});

// ===== KET THUC CHUC NANG XUAT BAO CAO =====

