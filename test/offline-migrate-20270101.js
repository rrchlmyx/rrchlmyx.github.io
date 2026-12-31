#!/usr/bin/env node
'use strict';
/** 一次性迁移：已有套餐/可选包/营销活动下架日 = 2027-01-01（12-31 仍可办）。 */
var fs = require('fs');
var path = require('path');

var store = {};
function el() {
  return {
    textContent: '', innerHTML: '', value: '', style: {}, checked: false,
    classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
    children: [], parentNode: null,
    getAttribute: function () { return null; },
    setAttribute: function () {},
    appendChild: function (c) { this.children.push(c); return c; },
    addEventListener: function () {},
    removeEventListener: function () {},
    querySelector: function () { return el(); },
    querySelectorAll: function () { return []; },
    focus: function () {},
    click: function () {}
  };
}
var els = {};
var document = {
  getElementById: function (id) {
    if (!els[id]) els[id] = el();
    return els[id];
  },
  createElement: function () { return el(); },
  querySelector: function () { return el(); },
  querySelectorAll: function () { return []; },
  addEventListener: function () {},
  removeEventListener: function () {},
  body: el(),
  documentElement: el()
};
var localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
};
var window = {
  localStorage: localStorage,
  confirm: function () { return true; },
  scrollTo: function () {},
  crypto: global.crypto
};
global.window = window;
global.document = document;
global.localStorage = localStorage;
global.alert = function () {};

var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
var m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) throw new Error('no script in index.html');
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,load:load,importText:importText,openAccount:openAccount,changePlan:changePlan,orderAddon:orderAddon,directJoinCamp:directJoinCamp,joinCamps:joinCamps,campChoices:campChoices,byId:byId,adHasActive:adHasActive,shelfState:shelfState,shelfOk:shelfOk,shelfWhy:shelfWhy,today:today,orderDay:orderDay,simDay:simDay};')(window, document, localStorage);

var failed = 0;
function assert(cond, msg) {
  if (cond) {
    console.log('  ok  ' + msg);
    return;
  }
  failed++;
  console.log('  FAIL  ' + msg);
}
function throws(fn, re, msg) {
  try {
    fn();
    failed++;
    console.log('  FAIL  ' + msg + '（未抛错）');
  } catch (e) {
    if (re && !re.test(String(e.message || e))) {
      failed++;
      console.log('  FAIL  ' + msg + '（错误为：' + e.message + '）');
      return;
    }
    console.log('  ok  ' + msg);
  }
}

function S() { return BSS.getS(); }
var OFF = '2027-01-01';
var LAST = '2026-12-31';

function addCatalog() {
  var st = S();
  st.products.push({ id: 'P1', name: '流量1GB', type: '流量', unit: 'GB', qty: 1, price: 0, on: true, desc: '' });
  st.plans.push({
    id: 'PL1', name: '畅享39元', fee: 39, status: '在售', validity: 12,
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 },
    online: '2026-01-01'
  });
  st.plans.push({
    id: 'PL2', name: '畅享59元', fee: 59, status: '在售', validity: '',
    items: [{ pid: 'P1', qty: 2 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.addons.push({
    id: 'AONE', name: '体验包', cycle: '一次性', status: '在售', items: [{ pid: 'P1', qty: 1 }],
    desc: '', cat: '通用', price: 0, validMonths: 3, applicablePlans: ['PL1', 'PL2']
  });
  st.campaigns.push({
    id: 'CSH1', name: '测试满减10', type: '满减', plans: [], start: '2000-01-01', end: '2099-12-31',
    threshold: 0, value: 10, pid: '', status: '启用', uses: 0, total: 0, levels: []
  });
}

function setupUnmigrated() {
  store = {};
  els = {};
  BSS.seed();
  delete S().offlineSet20270101;
  addCatalog();
}

function custSnap(c) {
  if (!c) return null;
  return JSON.parse(JSON.stringify({
    id: c.id, name: c.name, phone: c.phone, planId: c.planId, balance: c.balance,
    points: c.points, status: c.status, addons: c.addons, pendingAddons: c.pendingAddons,
    pendingPlan: c.pendingPlan, coupons: c.coupons, camps: c.camps
  }));
}

console.log('打开/ensureFields：已有三类产品下架日写成 2027-01-01，其它字段和客户不动');
setupUnmigrated();
var c1 = S().campaigns.filter(function (x) { return x.id === 'C1'; })[0];
var c1Start = c1 && c1.start, c1End = c1 && c1.end;
S().customers.push({
  id: 'CUKEEP', name: '老客户', phone: '138-0000-9001', planId: 'PL1', status: '在网',
  balance: 100, points: 7, addons: [{ aid: 'AONE', start: '2026-12-01', end: '2026-12-31', endMonth: '2026-12' }],
  pendingAddons: [], coupons: [], camps: []
});
S().bills.push({ id: 'BKEEP', cid: 'CUKEEP', month: '2026-11', total: 39, note: '月末出账', items: [] });
var beforeCust = custSnap(BSS.byId(S().customers, 'CUKEEP'));
var beforeBills = JSON.stringify(S().bills);
BSS.ensureFields(S());
assert(S().offlineSet20270101 === true, '写下已执行标记 offlineSet20270101');
assert(BSS.byId(S().plans, 'PL1').offline === OFF, '套餐 PL1 下架日 2027-01-01');
assert(BSS.byId(S().plans, 'PL2').offline === OFF, '套餐 PL2 下架日 2027-01-01');
assert(BSS.byId(S().addons, 'AONE').offline === OFF, '可选包下架日 2027-01-01');
assert(BSS.byId(S().campaigns, 'CSH1').offline === OFF, '营销活动下架日 2027-01-01');
assert(BSS.byId(S().campaigns, 'C1').offline === OFF, '示例活动 C1 下架日 2027-01-01');
assert(BSS.byId(S().campaigns, 'C3').offline === OFF, '示例活动 C3 下架日 2027-01-01');
assert(BSS.byId(S().plans, 'PL1').online === '2026-01-01', '不改已有上线时间');
assert(BSS.byId(S().plans, 'PL2').online === '', '原先没有上线时间仍为空');
assert(BSS.byId(S().plans, 'PL1').validity === 12, '不改套餐合约期月数');
assert(BSS.byId(S().addons, 'AONE').validMonths === 3, '不改可选包有效月数');
assert(BSS.byId(S().campaigns, 'CSH1').start === '2000-01-01', '不改活动开始日期');
assert(BSS.byId(S().campaigns, 'CSH1').end === '2099-12-31', '不改活动结束日期');
assert(c1Start && BSS.byId(S().campaigns, 'C1').start === c1Start, '不改示例活动开始日期');
assert(c1End && BSS.byId(S().campaigns, 'C1').end === c1End, '不改示例活动结束日期');
assert(JSON.stringify(custSnap(BSS.byId(S().customers, 'CUKEEP'))) === JSON.stringify(beforeCust), '客户及已订购记录不变');
assert(JSON.stringify(S().bills) === beforeBills, '账单不变');

console.log('2026-12-31 当天仍可办理；2027-01-01 起不能新办理');
assert(LAST < OFF, '日期串：2026-12-31 早于下架日 2027-01-01');
assert(!(LAST >= OFF), '12-31 未到达下架日');
assert(OFF >= OFF, '下架日当天起下架');
var wall = BSS.today();
var day = BSS.orderDay();
assert(day >= wall, '订购日不低于墙上日期');
if (day <= LAST) {
  var c = BSS.openAccount({ name: '元旦前', phone: '138-0000-9101', planId: 'PL1', prepay: 800, levelId: 'LV1' }).cust;
  assert(c.planId === 'PL1', '2026-12-31（或更早订购日）可开户选套餐');
  BSS.orderAddon(c.id, 'AONE', [], null, 'now');
  assert(BSS.adHasActive(BSS.byId(S().customers, c.id), 'AONE'), '当天可订购可选包');
  BSS.directJoinCamp(c.id, 'CSH1');
  assert((S().campUses || []).some(function (u) { return u.cid === c.id && u.campId === 'CSH1'; }), '当天可办理营销活动');
} else {
  console.log('  skip 墙上订购日已过 2026-12-31，无法把订购日回拨，跳过当天办理 e2e');
}
S().month = '2027-01';
S().day = OFF;
S().cycleMonth = '2027-01';
assert(BSS.orderDay() >= OFF, '订购日已到下架日，现 ' + BSS.orderDay());
assert(BSS.shelfState(BSS.byId(S().plans, 'PL1')) === 'off', '套餐货架状态为已下架');
assert(BSS.shelfState(BSS.byId(S().addons, 'AONE')) === 'off', '可选包货架状态为已下架');
assert(BSS.shelfState(BSS.byId(S().campaigns, 'CSH1')) === 'off', '活动货架状态为已下架');
throws(function () {
  BSS.openAccount({ name: '元旦开户', phone: '138-0000-9102', planId: 'PL1', prepay: 800, levelId: 'LV1' });
}, /已下架/, '2027-01-01 起不能开户选该套餐');
var keep = BSS.byId(S().customers, 'CUKEEP');
throws(function () { BSS.changePlan(keep.id, 'PL2'); }, /已下架/, '2027-01-01 起不能变更套餐');
throws(function () { BSS.orderAddon(keep.id, 'AONE', [], null, 'now'); }, /已下架/, '2027-01-01 起不能订购可选包');
throws(function () { BSS.directJoinCamp(keep.id, 'CSH1'); }, /已下架/, '2027-01-01 起不能办理营销活动');
assert(keep.planId === 'PL1', '已办理客户套餐不被退订');
assert((keep.addons || []).some(function (x) { return x.aid === 'AONE'; }), '已订可选包仍在');

console.log('第二次打开不覆盖后来改过的下架时间');
setupUnmigrated();
BSS.ensureFields(S());
BSS.byId(S().plans, 'PL1').offline = '2028-06-01';
BSS.byId(S().addons, 'AONE').offline = '';
BSS.byId(S().campaigns, 'CSH1').offline = '2027-12-31';
BSS.ensureFields(S());
assert(BSS.byId(S().plans, 'PL1').offline === '2028-06-01', '再次 ensureFields 不覆盖套餐下架日');
assert(BSS.byId(S().addons, 'AONE').offline === '', '再次 ensureFields 不覆盖已清空的可选包下架日');
assert(BSS.byId(S().campaigns, 'CSH1').offline === '2027-12-31', '再次 ensureFields 不覆盖活动下架日');

console.log('迁移后新建的产品不被改写');
setupUnmigrated();
BSS.ensureFields(S());
S().plans.push({
  id: 'PLNEW', name: '新建套餐', fee: 19, status: '在售', validity: '',
  items: [{ pid: 'P1', qty: 1 }],
  over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
});
S().addons.push({
  id: 'ANEW', name: '新建可选包', cycle: '一次性', status: '在售', items: [{ pid: 'P1', qty: 1 }],
  desc: '', cat: '通用', price: 0, validMonths: '', applicablePlans: ['PL1']
});
S().campaigns.push({
  id: 'CNEW', name: '新建活动', type: '满减', plans: [], start: '2000-01-01', end: '2099-12-31',
  threshold: 0, value: 5, pid: '', status: '启用', uses: 0, total: 0, levels: []
});
BSS.ensureFields(S());
assert(BSS.byId(S().plans, 'PLNEW').offline === '', '新建套餐下架日仍为空（不限制）');
assert(BSS.byId(S().addons, 'ANEW').offline === '', '新建可选包下架日仍为空');
assert(BSS.byId(S().campaigns, 'CNEW').offline === '', '新建活动下架日仍为空');
assert(BSS.byId(S().plans, 'PL1').offline === OFF, '旧套餐仍是迁移写入的日期');

console.log('导入：无标记的旧备份会迁移；已有标记的备份不覆盖');
setupUnmigrated();
var oldBackup = JSON.parse(JSON.stringify(S()));
delete oldBackup.offlineSet20270101;
oldBackup.plans.forEach(function (p) { delete p.offline; });
oldBackup.addons.forEach(function (a) { delete a.offline; });
oldBackup.campaigns.forEach(function (c) { delete c.offline; });
BSS.importText(JSON.stringify(oldBackup));
assert(S().offlineSet20270101 === true, '导入旧备份后打上迁移标记');
assert(BSS.byId(S().plans, 'PL1').offline === OFF, '导入旧备份：套餐写下架日');
assert(BSS.byId(S().addons, 'AONE').offline === OFF, '导入旧备份：可选包写下架日');
assert(BSS.byId(S().campaigns, 'CSH1').offline === OFF, '导入旧备份：活动写下架日');

setupUnmigrated();
BSS.ensureFields(S());
BSS.byId(S().plans, 'PL1').offline = '2029-03-01';
BSS.byId(S().addons, 'AONE').offline = '';
var flagged = JSON.parse(JSON.stringify(S()));
assert(flagged.offlineSet20270101 === true, '导出备份带有迁移标记');
store = {};
els = {};
BSS.seed();
BSS.importText(JSON.stringify(flagged));
assert(BSS.byId(S().plans, 'PL1').offline === '2029-03-01', '带标记的备份导入后不覆盖套餐下架日');
assert(BSS.byId(S().addons, 'AONE').offline === '', '带标记的备份导入后不覆盖已清空的下架日');

console.log('load() 读 localStorage 同样只迁移一次');
setupUnmigrated();
store.bss_sim_state_v1 = JSON.stringify(S());
assert(BSS.load(), 'load 读到无标记旧数据');
assert(S().offlineSet20270101 === true, 'load 时执行迁移');
assert(BSS.byId(S().plans, 'PL1').offline === OFF, 'load 后套餐下架日已写');
BSS.byId(S().plans, 'PL1').offline = '2028-01-01';
store.bss_sim_state_v1 = JSON.stringify(S());
BSS.load();
assert(BSS.byId(S().plans, 'PL1').offline === '2028-01-01', '再次 load 不覆盖');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
