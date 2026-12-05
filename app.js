'use strict';

const seed = window.JOB_DATA;
const states = ['未记录','待投递','已投递','笔试','面试','待结果','Offer','未通过','不再跟进'];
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

function locations(job) {
  return job.city.split('/').map(city => city.trim()).filter(Boolean);
}

function chipStatus(job) {
  const value = statusFor(job);
  const tone = value === 'Offer' ? ' good' : value === '未通过' ? ' closed' :
    value === '需核对' ? ' review' : '';
  return node('span', value, 'chip' + tone);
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
    (!el('family').value || job.family === el('family').value) &&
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
    tr.append(main,node('td',job.city || '未填写'),statusCell,matchCell);
    fragment.append(tr);
  }
  if (!filtered.length) {
    const cell = node('td','没有符合当前筛选的岗位。');
    cell.colSpan = 4;
    const tr = node('tr','');
    tr.append(cell); fragment.append(tr);
  }
  list.replaceChildren(fragment);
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
    ['投递状态',statusFor(job)+(time ? ' · 更新于 '+time : '')],
    ['原表状态',job.status === '挂' ? '挂（公司行）' : '未填写'],
    ['JD 核对',job.match],['来源岗位',job.title],['岗位职责',job.duties],
    ['任职要求',job.requirements],['核对备注',job.note],
  ];
  fields.filter(([,value]) => value).forEach(([label,value]) => data.append(node('dt',label),node('dd',value)));
  const body = el('dialog-body');
  body.replaceChildren(data);
  if (job.url && /^https:\/\//i.test(job.url)) {
    const link = node('a','打开来源页面');
    link.href = job.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    body.append(link);
  }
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
  addOptions('family',[...new Set(jobs.map(job => job.family))]);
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
for (const id of ['search','family','city','match','status']) {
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
