#!/usr/bin/env node
'use strict';
/** 套餐 / 可选包 / 营销活动：上线时间、下架时间。 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,changePlan:changePlan,schedulePlan:schedulePlan,applyPendingPlans:applyPendingPlans,orderAddon:orderAddon,applyPendingAddons:applyPendingAddons,runBilling:runBilling,recharge:recharge,joinCamps:joinCamps,directJoinCamp:directJoinCamp,applyCamps:applyCamps,campChoices:campChoices,campActive:campActive,withCampSel:withCampSel,grantPoints:grantPoints,byId:byId,adHasActive:adHasActive,activeAddons:activeAddons,shelfState:shelfState,shelfOk:shelfOk,shelfWhy:shelfWhy,shelfDate:shelfDate,planOnSale:planOnSale,addonOnSale:addonOnSale,today:today,orderDay:orderDay,simDay:simDay,setCurOp:setCurOp,opInfo:opInfo,genAddons:genAddons,nextCycleDate:nextCycleDate};')(window, document, localStorage);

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
function ymdAdd(d, n) {
  var p = String(d).split('-');
  var x = new Date(+p[0], (+p[1] || 1) - 1, (+p[2] || 1) + n);
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
}

function setup() {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.products.push({ id: 'P1', name: '流量1GB', type: '流量', unit: 'GB', qty: 1, price: 0, on: true, desc: '' });
  st.plans.push({
    id: 'PL1', name: '畅享39元', fee: 39, status: '在售', validity: '',
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.plans.push({
    id: 'PL2', name: '畅享59元', fee: 59, status: '在售', validity: '',
    items: [{ pid: 'P1', qty: 2 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.addons = (st.addons || []).filter(function (a) { return a.id !== 'AONE'; });
  st.addons.push({
    id: 'AONE', name: '体验包', cycle: '一次性', status: '在售', items: [{ pid: 'P1', qty: 1 }],
    desc: '', cat: '通用', price: 0, validMonths: '', applicablePlans: ['PL1', 'PL2']
  });
}

function openCust(name, phone, planId) {
  return BSS.openAccount({ name: name, phone: phone, planId: planId || 'PL1', prepay: 800, levelId: 'LV1' }).cust;
}

console.log('旧数据无上线/下架字段：开户、变更套餐、订购可选包、参加活动照常');
setup();
var wall = BSS.today();
var c = openCust('旧数据甲', '138-0000-8001');
assert(!!c && c.planId === 'PL1', '未设时间可开户');
BSS.changePlan(c.id, 'PL2');
c = BSS.byId(S().customers, c.id);
assert(c.planId === 'PL2', '未设时间可变更套餐');
BSS.orderAddon(c.id, 'AONE', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(BSS.adHasActive(c, 'AONE'), '未设时间可订购可选包');
var camp = {
  id: 'CSH1', name: '测试满减10', type: '满减', plans: [], start: '2000-01-01', end: '2099-12-31',
  threshold: 0, value: 10, pid: '', status: '启用', uses: 0, total: 0, levels: []
};
S().campaigns.push(camp);
assert(BSS.campChoices('开户', 'PL1', null).some(function (x) { return x.id === 'CSH1'; }), '未设时间活动出现在办理勾选');
BSS.directJoinCamp(c.id, 'CSH1');
assert((S().campUses || []).some(function (u) { return u.cid === c.id && u.campId === 'CSH1'; }), '未设时间可办理营销活动');
assert(BSS.shelfOk(BSS.byId(S().plans, 'PL1')), '缺字段视为不限制');
assert(BSS.shelfState({ online: '', offline: '' }) === 'ok', '空字符串不限制');
assert(BSS.shelfState({}) === 'ok', '无字段不限制');

console.log('套餐：上线前不能办理，上线后下架前能办理，到达下架日任何工号都不能办理');
setup();
var pl = BSS.byId(S().plans, 'PL1');
pl.online = ymdAdd(wall, 1);
pl.offline = '';
throws(function () { openCust('未上线', '138-0000-8002'); }, /尚未上线/, '上线前开户被拦截');
assert(/任何工号/.test(BSS.shelfWhy(pl, 'plan')), '提示含任何工号');
pl.online = wall;
pl.offline = ymdAdd(wall, 1);
c = openCust('上线中', '138-0000-8003');
assert(c.planId === 'PL1', '上线当日可开户');
BSS.changePlan(c.id, 'PL2');
assert(BSS.byId(S().customers, c.id).planId === 'PL2', '上线后可变更到未限制的套餐');
var pl2 = BSS.byId(S().plans, 'PL2');
pl2.offline = wall;
throws(function () { BSS.changePlan(c.id, 'PL2'); }, /已下架/, '下架当日变更套餐被拦截（与当前套餐相同会先拦，先改回去）');
c = BSS.byId(S().customers, c.id);
c.planId = 'PL1';
throws(function () { BSS.changePlan(c.id, 'PL2'); }, /已下架/, '到达下架日不能变更为该套餐');
throws(function () { BSS.schedulePlan(c.id, 'PL2'); }, /已下架/, '到达下架日不能预约变更');
throws(function () { BSS.openAccount({ name: '下架开户', phone: '138-0000-8004', planId: 'PL2', prepay: 800, levelId: 'LV1' }); }, /已下架/, '到达下架日不能开户选该套餐');
S().operators.push({ id: 'O2', no: 'OP0002', name: '营业员甲', deptId: S().depts[0].id, role: '营业员', phone: '', status: '启用', created: wall });
BSS.setCurOp('O2');
assert(BSS.opInfo().opNo === 'OP0002', '已切到非管理员工号');
throws(function () { BSS.openAccount({ name: '工号乙', phone: '138-0000-8005', planId: 'PL2', prepay: 800, levelId: 'LV1' }); }, /已下架/, '非管理员工号同样不能办理已下架套餐');
BSS.setCurOp('O1');
throws(function () { BSS.openAccount({ name: '管理员', phone: '138-0000-8006', planId: 'PL2', prepay: 800, levelId: 'LV1' }); }, /已下架/, '管理员工号也不能办理已下架套餐');

console.log('可选包：上线前/下架后不能订购，窗口内可以');
setup();
c = openCust('包客户', '138-0000-8010');
var ad = BSS.byId(S().addons, 'AONE');
ad.online = ymdAdd(wall, 1);
throws(function () { BSS.orderAddon(c.id, 'AONE', [], null, 'now'); }, /尚未上线/, '上线前不能订购可选包');
throws(function () { BSS.orderAddon(c.id, 'AONE', [], null, 'next'); }, /尚未上线/, '上线前不能预约可选包');
assert(!BSS.genAddons().some(function (x) { return x.id === 'AONE'; }), '上线前不出现在可订购列表');
ad.online = wall;
ad.offline = ymdAdd(wall, 1);
BSS.orderAddon(c.id, 'AONE', [], null, 'now');
assert(BSS.adHasActive(BSS.byId(S().customers, c.id), 'AONE'), '窗口内可订购');
setup();
c = openCust('包客户2', '138-0000-8011');
ad = BSS.byId(S().addons, 'AONE');
ad.offline = wall;
throws(function () { BSS.orderAddon(c.id, 'AONE', [], null, 'now'); }, /已下架/, '到达下架日不能订购可选包');
throws(function () { BSS.orderAddon(c.id, 'AONE', [], null, 'next'); }, /已下架/, '到达下架日不能预约可选包');
assert(!BSS.addonOnSale(ad), '下架日 addonOnSale 为 false');

console.log('营销活动：配置入口在「营销活动」页；新办理被上线/下架拦截，有效期 start/end 仍独立');
setup();
c = openCust('活动客户', '138-0000-8020');
var cp = {
  id: 'CSH2', name: '测试赠送话费', type: '满减', plans: [], start: '2000-01-01', end: '2099-12-31',
  threshold: 0, value: 20, pid: '', status: '启用', uses: 0, total: 0, levels: [],
  online: ymdAdd(wall, 1), offline: ''
};
S().campaigns.push(cp);
assert(!BSS.campChoices('开户', 'PL1', null).some(function (x) { return x.id === 'CSH2'; }), '上线前不出现在勾选列表');
throws(function () { BSS.directJoinCamp(c.id, 'CSH2'); }, /尚未上线/, '上线前不能办理营销活动');
cp.online = wall;
cp.offline = ymdAdd(wall, 1);
assert(BSS.campChoices('开户', c.planId, c).some(function (x) { return x.id === 'CSH2'; }), '窗口内出现在勾选列表');
BSS.directJoinCamp(c.id, 'CSH2');
assert((S().campUses || []).some(function (u) { return u.cid === c.id && u.campId === 'CSH2'; }), '窗口内可办理');
cp.offline = wall;
assert(!BSS.campChoices('开户', c.planId, c).some(function (x) { return x.id === 'CSH2'; }), '下架日不再出现在勾选列表');
throws(function () { BSS.directJoinCamp(c.id, 'CSH2'); }, /已下架/, '到达下架日不能再办理营销活动');
assert(BSS.campActive(cp, c.planId, c), '下架不改变 campActive 的有效期判断（start/end 仍有效）');

console.log('积分翻倍：已参加客户在活动下架后仍翻倍；新参加被拦');
setup();
c = openCust('翻倍客户', '138-0000-8030');
var dbl = {
  id: 'CDBL', name: '积分翻倍测试', type: '积分翻倍', plans: [], start: '2000-01-01', end: '2099-12-31',
  threshold: 0, value: 2, pid: '', status: '启用', uses: 0, total: 0, extraPts: 0, levels: []
};
S().campaigns.push(dbl);
BSS.joinCamps(c.id, ['CDBL']);
c = BSS.byId(S().customers, c.id);
assert((c.camps || []).indexOf('CDBL') >= 0, '已参加积分翻倍');
var pts0 = BSS.grantPoints(c, 10, '测试积分');
assert(pts0 === 20, '下架前积分 ×2，实得 ' + pts0);
dbl.offline = wall;
pts0 = BSS.grantPoints(c, 10, '测试积分下架后');
assert(pts0 === 20, '已参加客户下架后仍翻倍，实得 ' + pts0);
var c2 = openCust('新翻倍', '138-0000-8031');
throws(function () { BSS.joinCamps(c2.id, ['CDBL']); }, /已下架/, '下架后新客户不能参加积分翻倍');
BSS.withCampSel(['CDBL'], function () {
  var r = BSS.applyCamps('开户', c2, c2.planId, 39);
  assert(!r.multCamp || r.multPick !== true, '新勾选的已下架翻倍活动不会作为新参加命中');
});

console.log('已办理客户不受下架影响；出账仍按原逻辑');
setup();
c = openCust('在网甲', '138-0000-8040');
BSS.orderAddon(c.id, 'AONE', [], null, 'now');
c = BSS.byId(S().customers, c.id);
assert(c.planId === 'PL1' && BSS.adHasActive(c, 'AONE'), '下架前已订套餐和可选包');
BSS.byId(S().plans, 'PL1').offline = wall;
BSS.byId(S().addons, 'AONE').offline = wall;
c = BSS.byId(S().customers, c.id);
assert(c.planId === 'PL1', '套餐下架后已开户客户仍保持该套餐');
assert(BSS.adHasActive(c, 'AONE'), '可选包下架后已订购仍生效');
var beforeBal = c.balance;
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(c.planId === 'PL1', '出账后仍是原套餐（未自动退订）');
assert(typeof c.balance === 'number', '出账仍执行（余额 ' + c.balance + '，出账前 ' + beforeBal + '）');

console.log('预约在下架之后才生效：仍按原预约生效（下架只拦新办理）');
setup();
c = openCust('预约甲', '138-0000-8050');
BSS.orderAddon(c.id, 'AONE', [], null, 'next');
c = BSS.byId(S().customers, c.id);
assert((c.pendingAddons || []).some(function (p) { return p.aid === 'AONE'; }), '已预约下周期可选包');
BSS.byId(S().addons, 'AONE').offline = wall;
assert(!BSS.shelfOk(BSS.byId(S().addons, 'AONE')), '预约后可选包已下架');
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(BSS.adHasActive(c, 'AONE'), '下架后预约仍生效，现 addons=' + JSON.stringify((c.addons || []).map(function (x) { return x.aid; })) + ' pending=' + JSON.stringify(c.pendingAddons));

setup();
c = openCust('预约乙', '138-0000-8051');
BSS.schedulePlan(c.id, 'PL2');
c = BSS.byId(S().customers, c.id);
assert(c.pendingPlan && c.pendingPlan.planId === 'PL2', '已预约下周期套餐');
BSS.byId(S().plans, 'PL2').offline = wall;
BSS.runBilling();
c = BSS.byId(S().customers, c.id);
assert(c.planId === 'PL2', '下架后预约套餐仍生效，现 ' + c.planId);

console.log('办理日口径：orderDay()=max(模拟日期,墙上日期)；模拟日更晚时以下架日跟模拟日');
setup();
var st = S();
st.month = '2027-01';
st.day = '2027-01-15';
st.cycleMonth = '2027-01';
BSS.ensureFields(st);
assert(BSS.simDay() === '2027-01-15', '模拟日 2027-01-15');
assert(BSS.orderDay() === '2027-01-15', '模拟日晚于墙上时订购日取模拟日，现 ' + BSS.orderDay());
pl = BSS.byId(S().plans, 'PL1');
pl.offline = '2027-01-15';
assert(BSS.shelfState(pl) === 'off', '模拟日到达下架日即下架');
throws(function () { openCust('模拟下架', '138-0000-8060'); }, /已下架/, '按模拟日拦截');
pl.offline = '2027-01-16';
pl.online = '';
c = openCust('模拟未下架', '138-0000-8061');
assert(c.planId === 'PL1', '下架日前一日（按模拟日）仍可开户');
pl.online = '2027-01-16';
pl.offline = '';
throws(function () { openCust('模拟未上线', '138-0000-8062'); }, /尚未上线/, '模拟日早于上线日不能开户');

console.log('精度到日：同一天内不区分钟点');
setup();
pl = BSS.byId(S().plans, 'PL1');
pl.offline = wall + ' 00:00:00';
assert(BSS.shelfDate(pl.offline) === wall, '带时刻的下架字段按日前 10 位比较');
assert(BSS.shelfState(pl) === 'off', '下架日当天即下架，不看到达时刻');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
