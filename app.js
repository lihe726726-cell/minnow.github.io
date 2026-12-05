'use strict';

const seed = window.JOB_DATA;
const states = ['未记录','待投递','已投递','笔试','面试','待结果','Offer','未通过','不再跟进'];
const categories = [
  ['', '全部岗位', '所有投递记录'],
  ['财务与资金', '财务与资金', '核算、财务分析、资金'],
  ['审计与内控', '审计与内控', '外部审计、内控内审'],
  ['运营与业务分析', '运营与业务分析', '策略数据、用户增长、业务运营'],
  ['游戏与发行', '游戏与发行', '游戏运营、发行、社区'],
  ['其他管培与项目管理', '综合管培与项目', '综合培养、项目管理'],
];
const prefix = 'window.JOB_DATA = ';
const draftKey = 'job-search-drafts-v1:' + location.pathname.replace(/index\.html$/, '');
const el = id => document.getElementById(id);
const list = el('rows');
const pageSize = 12;
let jobs = seed.jobs;
let published = seed.updates || {};
let drafts = {};
let editing = false;
let currentPage = 1;
let activeFamily = '';
try { drafts = JSON.parse(localStorage.getItem(draftKey) || '{}'); } catch { drafts = {}; }

function node(tag, content, className) {
  const item = document.createElement(tag);
  item.textContent = content;
  if (className) item.className = className;
  return item;
}

function latestUpdate(id) {
  const local = drafts[id];
  const remote = published[id];
  return local && (!remote || local.at > remote.at) ? local : remote;
}

function statusFor(job) {
  return latestUpdate(job.i)?.status || job.initialStatus;
}

function addOptions(id, values) {
  el(id).replaceChildren(new Option('全部', ''), ...values.map(value => new Option(value, value)));
}

function specialtyFor(job) {
  const title = job.job;
  switch (job.family) {
    case '财务与资金':
      if (/资金|支付/.test(title)) return '资金与支付';
      if (/BP|计划与分析|经营管理会计/.test(title)) return '财务分析与 BP';
      if (/管培|培训生|财务储备/.test(title)) return '财务管培';
      if (/会计/.test(title)) return '会计与核算';
      return '通用财务';
    case '审计与内控':
      return /内控|内审/.test(title) ? '内控与内部审计' : '外部审计';
    case '游戏与发行':
      if (/发行|渠道/.test(title)) return '发行与渠道';
      if (/用户|社区|活动/.test(title)) return '玩家、社区与活动';
      if (/项目管理/.test(title)) return '游戏项目管理';
      return '游戏运营';
    case '运营与业务分析':
      if (/安全/.test(title)) return '安全与治理';
      if (/策略|数据|分析|数字化/.test(title)) return '策略与数据';
      if (/用户|增长|内容|SEO|客户/.test(title)) return '用户、内容与增长';
      if (/活动|策划|项目/.test(title)) return '项目与活动';
      if (/物流|供应链|电站|网约车|出行|车辆/.test(title)) return '供应链与现场运营';
      return '平台与业务运营';
    default:
      return /项目管理/.test(title) ? '项目管理' : '综合与职能管培';
  }
}

function updateSpecialties() {
  const previous = el('specialty').value;
  const list = [...new Set(jobs.filter(job => !activeFamily || job.family === activeFamily).map(specialtyFor))];
  addOptions('specialty', list);
  if (list.includes(previous)) el('specialty').value = previous;
  el('specialty').options[0].textContent = '全部细分方向';
}

function renderCategories() {
  const options = categories.map(([key,label,description]) => {
    const button = node('button','','category');
    button.type = 'button';
    button.dataset.family = key;
    const count = jobs.filter(job => !key || job.family === key).length;
    button.append(node('span',label,'category-name'),node('strong',count,'category-count'),node('span',description,'category-description'));
    button.addEventListener('click', () => {
      if (activeFamily === key) return;
      activeFamily = key;
      el('specialty').value = '';
      updateSpecialties();
      currentPage = 1;
      render();
    });
    return button;
  });
  el('categories').replaceChildren(...options);
}

function locations(job) {
  return job.city.split('/').map(city => city.trim()).filter(Boolean);
}

function chipStatus(job) {
  const value = statusFor(job);
  const tone = value === 'Offer' ? ' good' : value === '未通过' ? ' closed' :
    value === '需核对' ? ' review' : '';
  return node('span', value, 'chip' + tone);
}

function sourceLink(job, label) {
  if (!job.url || !/^https:\/\//i.test(job.url)) return null;
  const link = node('a',label,'source-link');
  link.href = job.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label',label+' · '+job.co+' · '+job.job+'（新标签页）');
  return link;
}

function statusSelect(job) {
  const value = statusFor(job);
  const select = node('select', '', 'row-status');
  select.setAttribute('aria-label', job.co + ' · ' + job.job + ' 状态');
  const options = value === '需核对' ? ['需核对',...states] : states;
  options.forEach(option => select.add(new Option(option, option)));
  select.value = value;
  select.addEventListener('change', () => {
    drafts[job.i] = {status: select.value, at: new Date().toISOString()};
    const saved = saveDrafts();
    el('notice').textContent = saved ? '已保存到当前浏览器。' : '浏览器无法保存，请导出以保留更改。';
    if (el('status').value) {
      render();
      el('status').focus();
    }
  });
  return select;
}

function render() {
  const query = el('search').value.trim().toLowerCase();
  const filtered = jobs.filter(job =>
    (!query || [job.co,job.job,job.city].some(value => value.toLowerCase().includes(query))) &&
    (!activeFamily || job.family === activeFamily) &&
    (!el('specialty').value || specialtyFor(job) === el('specialty').value) &&
    (!el('city').value || locations(job).includes(el('city').value)) &&
    (!el('match').value || job.match === el('match').value) &&
    (!el('status').value || statusFor(job) === el('status').value));
  const pages = Math.max(1,Math.ceil(filtered.length/pageSize));
  currentPage = Math.min(pages,currentPage);
  const fragment = document.createDocumentFragment();
  for (const job of filtered.slice((currentPage-1)*pageSize,currentPage*pageSize)) {
    const tr = node('tr','');
    const main = node('td','');
    const title = node('button',job.job,'job');
    title.type = 'button';
    title.addEventListener('click', () => showDetail(job));
    main.append(node('span',job.co,'company'),title);
    const statusCell = node('td','');
    statusCell.append(editing ? statusSelect(job) : chipStatus(job));
    const matchCell = node('td','');
    matchCell.append(node('span',job.match,'chip'+(job.match === '同岗线索' ? ' good' : job.match === '相近或信息待核' ? ' review' : '')));
    const sourceCell = node('td','','source-cell');
    const linkLabel = job.match === '同岗线索' ? '查看 JD' :
      job.match === '公告或招聘入口' ? '招聘入口' : '查看线索';
    sourceCell.append(sourceLink(job,linkLabel) || node('span','未找到','muted'));
    tr.append(main,node('td',job.city || '未填写'),statusCell,matchCell,sourceCell);
    fragment.append(tr);
  }
  if (!filtered.length) {
    const cell = node('td','没有符合当前筛选的岗位。');
    cell.colSpan = 5;
    const tr = node('tr','');
    tr.append(cell); fragment.append(tr);
  }
  list.replaceChildren(fragment);
  el('records').textContent = categories.find(([key]) => key === activeFamily)[1];
  for (const button of el('categories').children) {
    button.setAttribute('aria-pressed', button.dataset.family === activeFamily);
  }
  el('result-count').textContent = '共 ' + filtered.length + ' 条';
  el('page').textContent = currentPage + ' / ' + pages;
  el('prev').disabled = currentPage === 1;
  el('next').disabled = currentPage === pages;
}

function showDetail(job) {
  el('dialog-company').textContent = job.co + ' · ' + job.city;
  el('dialog-title').textContent = job.job;
  const data = node('dl','');
  const updated = latestUpdate(job.i);
  const time = updated ? new Intl.DateTimeFormat('zh-CN',{
    dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai',
  }).format(new Date(updated.at)) : '';
  const fields = [
    ['岗位分类',job.family+' · '+specialtyFor(job)],
    ['投递状态',statusFor(job)+(time ? ' · 更新于 '+time : '')],
    ['原表状态',job.status === '挂' ? '挂（公司行）' : '未填写'],
    ['JD 核对',job.match],['来源岗位',job.title],['岗位职责',job.duties],
    ['任职要求',job.requirements],['核对备注',job.note],
  ];
  fields.filter(([,value]) => value).forEach(([label,value]) => data.append(node('dt',label),node('dd',value)));
  const body = el('dialog-body');
  body.replaceChildren(data);
  const link = sourceLink(job,'打开来源页面');
  if (link) body.append(link);
  el('details').showModal();
}

function saveDrafts() {
  try { localStorage.setItem(draftKey,JSON.stringify(drafts)); return true; } catch { return false; }
}

function decode(source) {
  const content = source.trim();
  if (!content.startsWith(prefix) || !content.endsWith(';')) throw Error('格式无效');
  const data = JSON.parse(content.slice(prefix.length,-1));
  if (!Array.isArray(data.jobs) || typeof data.updates !== 'object' || data.updates === null) throw Error('格式无效');
  return data;
}

function validUpdate(value) {
  return states.includes(value?.status) && typeof value.at === 'string' &&
    /^\d{4}-\d\d-\d\dT/.test(value.at) && Number.isFinite(Date.parse(value.at));
}

function optionsAndMetrics() {
  renderCategories();
  updateSpecialties();
  addOptions('city',[...new Set(jobs.flatMap(locations))]);
  addOptions('status',['需核对',...states]);
  addOptions('match',[...new Set(jobs.map(job => job.match))]);
  el('total').textContent = jobs.length;
  el('companies').textContent = new Set(jobs.map(job => job.co)).size;
  el('shanghai').textContent = jobs.filter(job => locations(job).includes('上海')).length;
  el('finance').textContent = jobs.filter(job => /^(财务|审计)/.test(job.family)).length;
  el('snapshot').textContent = 'JD 检索日期 · ' + seed.researched;
}

el('close').addEventListener('click', () => el('details').close());
el('edit').addEventListener('click', () => {
  editing = !editing;
  el('edit').setAttribute('aria-pressed',editing);
  el('edit').textContent = editing ? '退出编辑' : '编辑状态';
  el('editor').hidden = !editing;
  render();
});
el('prev').addEventListener('click', () => { currentPage--; render(); });
el('next').addEventListener('click', () => { currentPage++; render(); });
for (const id of ['search','specialty','city','match','status']) {
  el(id).addEventListener(id === 'search' ? 'input' : 'change', () => { currentPage = 1; render(); });
}
el('export').addEventListener('click', () => {
  const updates = Object.fromEntries(jobs.map(job => [job.i,latestUpdate(job.i)]).filter(([,value]) => value));
  const data = prefix + JSON.stringify({...seed,jobs,updates},null,2) + ';\n';
  const url = URL.createObjectURL(new Blob([data],{type:'text/javascript'}));
  const link = node('a','');
  link.href = url;
  link.download = 'jobs.js';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
  el('notice').textContent = '已导出。将文件提交到站点仓库即可发布带状态的新版本。';
});
el('import').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const data = decode(await file.text());
    let count = 0;
    for (const job of jobs) {
      const value = data.updates[job.i];
      if (validUpdate(value) && (!latestUpdate(job.i) || value.at > latestUpdate(job.i).at)) {
        drafts[job.i] = value;
        count++;
      }
    }
    const saved = saveDrafts();
    el('notice').textContent = '已导入 '+count+' 条状态更新。'+(saved ? '' : '请重新导出以保留更改。');
    render();
  } catch {
    el('notice').textContent = '无法读取状态。请选择从此看板导出的 jobs.js。';
  } finally {
    event.target.value = '';
  }
});

optionsAndMetrics();
render();
if (seed.editUrl) {
  el('repo').href = seed.editUrl;
  el('repo').target = '_blank';
  el('repo').rel = 'noopener noreferrer';
  el('repo').hidden = false;
}

async function refreshStatuses() {
  if (document.hidden) return;
  try {
    const response = await fetch('jobs.js',{cache:'no-store'});
    if (!response.ok) return;
    const update = decode(await response.text());
    const recent = Object.fromEntries(Object.entries(update.updates).filter(([,value]) => validUpdate(value)));
    if (JSON.stringify(recent) !== JSON.stringify(published)) {
      published = recent;
      render();
    }
  } catch { /* Retain the displayed snapshot until the next check. */ }
}
if (location.protocol === 'https:' || location.protocol === 'http:') {
  setInterval(refreshStatuses,60000);
  document.addEventListener('visibilitychange',refreshStatuses);
}
