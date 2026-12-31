#!/usr/bin/env node
'use strict';
/** 套餐指定会员级别：开户/变更套餐套用，下周期等到生效，评估保底与手动调整。 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,changePlan:changePlan,schedulePlan:schedulePlan,cancelPendingPlan:cancelPendingPlan,applyPendingPlans:applyPendingPlans,runBilling:runBilling,byId:byId,levelOf:levelOf,changeLevel:changeLevel,evalLevel:evalLevel,runLevelEval:runLevelEval,orderAddon:orderAddon,grantBaoDiLevel:grantBaoDiLevel,applyBaoDiLevels:applyBaoDiLevels,planLevelOf:planLevelOf,applyPlanLevel:applyPlanLevel,undoOrder:undoOrder,num:num,r2:r2,today:today,nextCycleDate:nextCycleDate};')(window, document, localStorage);

var failed = 0;
function assert(cond, msg) {
  if (cond) {
    console.log('  ok  ' + msg);
    return;
  }
  failed++;
  console.log('  FAIL  ' + msg);
}

function S() { return BSS.getS(); }
function cust(id) { return BSS.byId(S().customers, id); }
function lv(c) { return BSS.levelOf(c); }
function histHow(c) {
  return (c.levelHist || []).map(function (x) { return x.how + ':' + x.from + '→' + x.to; });
}
function lastPlanLog(cid) {
  return (S().logs || []).filter(function (l) {
    return l.cid === cid && l.type === '变更套餐' && l.undo && !l.undone;
  })[0];
}

function setup() {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.products.push({ id: 'P1', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: '' });
  st.plans.push({
    id: 'PL0', name: '无级别套餐', fee: 10, status: '在售', validity: '',
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.plans.push({
    id: 'PL1', name: '银卡套餐', fee: 39, status: '在售', validity: '',
    levelId: 'LV2',
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.plans.push({
    id: 'PL3', name: '金卡套餐', fee: 99, status: '在售', validity: '',
    levelId: 'LV3',
    items: [{ pid: 'P1', qty: 1 }],
    over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
  });
  st.addons = (st.addons || []).filter(function (a) {
    return ['ABDLV'].indexOf(a.id) < 0;
  });
}

console.log('旧数据：套餐没有 levelId 时开户不改所选级别');
setup();
var oldPlan = S().plans.filter(function (p) { return p.id === 'PL0'; })[0];
delete oldPlan.levelId;
assert(!BSS.planLevelOf(oldPlan), '缺 levelId 的套餐视为不指定');
var o0 = BSS.openAccount({ name: '旧数甲', phone: '138-0000-9101', planId: 'PL0', prepay: 800, levelId: 'LV1' });
assert(lv(o0.cust).id === 'LV1', '无级别套餐开户保持所选 普通客户，现 ' + lv(o0.cust).name);
assert(!(o0.cust.levelHist || []).length, '无级别套餐开户不写级别变更');

console.log('开户：套餐指定级别时自动调整（覆盖开户所选级别）');
setup();
var o1 = BSS.openAccount({ name: '开户乙', phone: '138-0000-9102', planId: 'PL3', prepay: 800, levelId: 'LV1' });
assert(lv(o1.cust).id === 'LV3', '金卡套餐开户成为全球通金卡，现 ' + lv(o1.cust).name);
assert((o1.cust.levelHist || []).some(function (x) {
  return x.how === '套餐级别' && x.to === '全球通金卡';
}), '开户级别历史含套餐级别：' + histHow(o1.cust).join('；'));

console.log('立即变更：含降级；无级别套餐调整为默认普通客户');
setup();
var o2 = BSS.openAccount({ name: '变更丙', phone: '138-0000-9103', planId: 'PL3', prepay: 800, levelId: 'LV1' });
assert(lv(o2.cust).id === 'LV3', '先开户到金卡');
BSS.changePlan(o2.cust.id, 'PL1');
var c2 = cust(o2.cust.id);
assert(lv(c2).id === 'LV2', '立即变更为银卡套餐后降为全球通银卡，现 ' + lv(c2).name);
BSS.changePlan(c2.id, 'PL0');
c2 = cust(c2.id);
assert(lv(c2).id === 'LV1', '改到不指定级别的套餐后变为普通客户，现 ' + lv(c2).name);

console.log('下周期生效：生效前不改级别；取消预约保持原级别；生效后才改');
setup();
var o3 = BSS.openAccount({ name: '预约丁', phone: '138-0000-9104', planId: 'PL0', prepay: 800, levelId: 'LV1' });
assert(lv(o3.cust).id === 'LV1', '无级别套餐开户为普通客户');
var pend = BSS.schedulePlan(o3.cust.id, 'PL3');
var c3 = cust(o3.cust.id);
assert(c3.pendingPlan && c3.pendingPlan.planId === 'PL3', '已预约金卡套餐');
assert(lv(c3).id === 'LV1', '下周期未生效时仍为普通客户');
assert(pend.effDate, '预约有生效日 ' + pend.effDate);
BSS.cancelPendingPlan(c3.id);
c3 = cust(c3.id);
assert(!c3.pendingPlan, '已取消预约');
assert(lv(c3).id === 'LV1', '取消预约后仍为普通客户');
BSS.schedulePlan(c3.id, 'PL3');
c3 = cust(c3.id);
assert(lv(c3).id === 'LV1', '再次预约后、生效前仍为普通客户');
BSS.applyPendingPlans('测试生效', c3.pendingPlan.effDate);
c3 = cust(c3.id);
assert(!c3.pendingPlan, '预约已生效');
assert(c3.planId === 'PL3', '当前套餐已换成金卡套餐');
assert(lv(c3).id === 'LV3', '套餐生效后才调整为全球通金卡，现 ' + lv(c3).name);

console.log('编辑套餐级别不改写已在网客户');
setup();
var o4 = BSS.openAccount({ name: '在网戊', phone: '138-0000-9105', planId: 'PL0', prepay: 800, levelId: 'LV1' });
var pl0 = BSS.byId(S().plans, 'PL0');
pl0.levelId = 'LV3';
var c4 = cust(o4.cust.id);
assert(lv(c4).id === 'LV1', '事后给套餐加上金卡级别，已在网客户仍为普通客户');
var o4b = BSS.openAccount({ name: '新开己', phone: '138-0000-9106', planId: 'PL0', prepay: 800, levelId: 'LV1' });
assert(lv(o4b.cust).id === 'LV3', '之后新开户该套餐才套用金卡');

console.log('复制套餐带上会员级别设置');
setup();
var src = BSS.byId(S().plans, 'PL3');
var copied = JSON.parse(JSON.stringify(src));
copied.id = 'PL3C';
copied.name = src.name + '（副本）';
S().plans.push(copied);
assert(copied.levelId === 'LV3', '复制后仍指定全球通金卡');
assert(BSS.planLevelOf(copied).id === 'LV3', 'planLevelOf 识别副本的级别');

console.log('月末评估：不能降到套餐指定级别以下，仍可升到更高级别');
setup();
S().levels.forEach(function (l) {
  if (l.id === 'LV2') { l.down = { spend: 9999, points: '', logic: 'OR' }; l.up = { spend: 0, points: '', tenure: '', logic: 'AND' }; }
  if (l.id === 'LV3') { l.down = { spend: 9999, points: '', logic: 'OR' }; l.up = { spend: 0, points: '', tenure: '', logic: 'AND' }; }
});
var o5 = BSS.openAccount({ name: '评估庚', phone: '138-0000-9107', planId: 'PL3', prepay: 800, levelId: 'LV1' });
var e5 = BSS.evalLevel(o5.cust, S().month);
assert(!e5, '金卡套餐客户在金卡级别时，满足降级条件也不降（地板=金卡），现 ' + JSON.stringify(e5));
BSS.changeLevel(o5.cust.id, 'LV2', '手动降到银卡以便测升级');
var e5u = BSS.evalLevel(cust(o5.cust.id), S().month);
assert(e5u && e5u.to.id === 'LV3', '仍可升到金卡以上/本级：评估升到 ' + (e5u && e5u.to && e5u.to.name));
var o5b = BSS.openAccount({ name: '评估辛', phone: '138-0000-9108', planId: 'PL1', prepay: 800, levelId: 'LV1' });
BSS.changeLevel(o5b.cust.id, 'LV3', '手动升到金卡');
var e5d = BSS.evalLevel(cust(o5b.cust.id), S().month);
assert(e5d && e5d.to.id === 'LV2', '银卡套餐客户从金卡可降到银卡（地板），现 ' + (e5d && e5d.to && e5d.to.name));
var e5d2;
BSS.runLevelEval(S().month, '测试评估');
e5d2 = BSS.evalLevel(cust(o5b.cust.id), S().month);
assert(!e5d2 || e5d2.to.id !== 'LV1', '到银卡后不再降到普通客户');
assert(lv(cust(o5b.cust.id)).id === 'LV2', '银卡套餐评估后停在全球通银卡');
var o5c = BSS.openAccount({ name: '评估壬', phone: '138-0000-9109', planId: 'PL0', prepay: 800, levelId: 'LV1' });
BSS.changeLevel(o5c.cust.id, 'LV3', '无级别套餐手动金卡');
var e5f = BSS.evalLevel(cust(o5c.cust.id), S().month);
assert(e5f && e5f.to.id === 'LV2', '不指定级别的套餐不设地板，金卡可降一级');

console.log('保底赠送仍只升不降；手动调整可低于套餐级别');
setup();
S().addons.push({
  id: 'ABDLV', name: '保底赠银卡', cat: '保底消费', price: 0, cycle: '包月', status: '在售',
  items: [], desc: '', minSpend: 50, giftLevelId: 'LV2', giftData: '', giftVoice: '', ptsMonthly: 0,
  validMonths: '', applicablePlans: ['PL0', 'PL1', 'PL3']
});
var o6 = BSS.openAccount({ name: '保底癸', phone: '138-0000-9110', planId: 'PL0', prepay: 800, levelId: 'LV1' });
BSS.orderAddon(o6.cust.id, 'ABDLV', [], null, 'now');
assert(lv(cust(o6.cust.id)).id === 'LV2', '保底赠送把普通客户升到银卡');
BSS.changePlan(o6.cust.id, 'PL3');
assert(lv(cust(o6.cust.id)).id === 'LV3', '改到金卡套餐后为金卡（套餐指定，含升级）');
var giftSilver = BSS.byId(S().addons, 'ABDLV');
BSS.grantBaoDiLevel(cust(o6.cust.id), giftSilver, '测试保底');
assert(lv(cust(o6.cust.id)).id === 'LV3', '保底银卡不能把金卡降下来');
BSS.changeLevel(o6.cust.id, 'LV1', '客户申请降级');
assert(lv(cust(o6.cust.id)).id === 'LV1', '手动调整仍可降到普通客户，低于金卡套餐指定级别');

console.log('撤单：撤销立即变更套餐后恢复原级别');
setup();
var o7 = BSS.openAccount({ name: '撤单子', phone: '138-0000-9111', planId: 'PL0', prepay: 800, levelId: 'LV1' });
BSS.changePlan(o7.cust.id, 'PL3');
assert(lv(cust(o7.cust.id)).id === 'LV3', '变更后为金卡');
var log = lastPlanLog(o7.cust.id);
assert(!!log, '变更套餐记录可撤单');
BSS.undoOrder(log.no);
var c7 = cust(o7.cust.id);
assert(c7.planId === 'PL0', '撤单后套餐回到无级别套餐');
assert(lv(c7).id === 'LV1', '撤单后级别回到普通客户，现 ' + lv(c7).name);

console.log('月末出账仍跑评估和预约生效，且不改保底补差口径');
setup();
var o8 = BSS.openAccount({ name: '出账丑', phone: '138-0000-9112', planId: 'PL0', prepay: 800, levelId: 'LV1' });
BSS.schedulePlan(o8.cust.id, 'PL1');
assert(lv(cust(o8.cust.id)).id === 'LV1', '出账前预约未改级别');
var beforeMonth = S().month;
BSS.runBilling();
var c8 = cust(o8.cust.id);
assert(S().month !== beforeMonth, '出账后账期已切换');
assert(c8.planId === 'PL1', '出账切月后银卡套餐生效');
assert(lv(c8).id === 'LV2', '出账切月后级别随套餐变为银卡，现 ' + lv(c8).name);

if (failed) {
  console.log('\nFAILED ' + failed);
  process.exit(1);
}
console.log('\nall passed');
