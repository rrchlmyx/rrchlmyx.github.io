#!/usr/bin/env node
'use strict';
/** 话费无限减免：账单费用全免，不是信用额度、不赠送话费、不改现有无限额度/定额减免 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,orderAddon:orderAddon,cancelAddon:cancelAddon,runBilling:runBilling,byId:byId,addonCat:addonCat,ADDON_CATS:ADDON_CATS,setCredit:setCredit,setStatus:setStatus,hasInfCredit:hasInfCredit,hasFullWaive:hasFullWaive,isFullWaiveAddon:isFullWaiveAddon,isInfAddon:isInfAddon,creditText:creditText,availText:availText,overCredit:overCredit,genAddonLabel:genAddonLabel,addonSpec:addonSpec,addonWaives:addonWaives,activeAddons:activeAddons,simUsage:simUsage,advanceSimDay:advanceSimDay,changePlan:changePlan,schedulePlan:schedulePlan,applyPendingPlans:applyPendingPlans,applyPendingAddons:applyPendingAddons,nextCycleDate:nextCycleDate,today:today,addMonthsM:addMonthsM,num:num,r2:r2};')(window, document, localStorage);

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
function logs(cid, type) {
  return (S().logs || []).filter(function (l) { return l.cid === cid && (!type || l.type === type); });
}
function waiveTxns(cid) {
  return (S().txns || []).filter(function (t) { return t.cid === cid && t.type === '话费减免'; });
}
function giftTxns(cid) {
  return (S().txns || []).filter(function (t) { return t.cid === cid && t.type === '赠送'; });
}
function monthBill(cid, month) {
  return (S().bills || []).filter(function (b) { return b.cid === cid && b.month === month && b.note === '月末出账'; })[0];
}
function pendingPlanBill(cid, month) {
  return (S().bills || []).filter(function (b) { return b.cid === cid && (!month || b.month === month) && b.note === '预约套餐生效'; })[0];
}
function earnPts(cid, reasonRe) {
  return (S().pointLogs || []).filter(function (p) { return p.cid === cid && reasonRe.test(String(p.reason || '')); }).reduce(function (s, p) { return s + p.delta; }, 0);
}
function billLine(bill, re) {
  return bill && (bill.items || []).filter(function (i) { return re.test(String(i.name)); })[0];
}
function setup() {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.products.push(
    { id: 'P1', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: '' },
    { id: 'PV', name: '通话100分钟', type: '语音', unit: '分钟', qty: 100, price: 0, on: true, desc: '' },
    { id: 'PS', name: '短信50条', type: '短信', unit: '条', qty: 50, price: 0, on: true, desc: '' }
  );
  st.plans.push(
    {
      id: 'PL1', name: '畅享39元', fee: 39, status: '在售', validity: '',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PLM', name: '畅享59元', fee: 59, status: '在售', validity: '',
      items: [{ pid: 'P1', qty: 1 }, { pid: 'PV', qty: 1 }, { pid: 'PS', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PLS', name: '亲情副卡9元', fee: 9, status: '在售', validity: '',
      items: [{ pid: 'P1', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    }
  );
  (st.addons || []).forEach(function (a) {
    if (!Array.isArray(a.applicablePlans) || a.applicablePlans.indexOf('PL1') < 0) {
      a.applicablePlans = (a.applicablePlans || []).concat(['PL1']);
    }
    ['PLM', 'PLS'].forEach(function (pid) {
      if (a.applicablePlans.indexOf(pid) < 0) a.applicablePlans.push(pid);
    });
  });
}
function pushAddon(o) {
  var a = Object.assign({
    cycle: '包月', status: '在售', items: [], desc: '', price: 0, validMonths: '', applicablePlans: ['PL1', 'PLM', 'PLS']
  }, o);
  S().addons.push(a);
  return a;
}
function cust(id) { return BSS.byId(S().customers, id); }
function forcePlanFee(c) { c.paidMonth = '1999-01'; }

console.log('类别「话费无限减免」可新建，与「话费减免无限额度」区分，不减免额度、不定额减免');
setup();
assert(BSS.ADDON_CATS.indexOf('话费无限减免') >= 0, 'ADDON_CATS 含「话费无限减免」');
assert(BSS.ADDON_CATS.indexOf('话费减免无限额度') >= 0, '仍保留「话费减免无限额度」');
assert(S().addons.some(function (a) { return a.cat === '话费无限减免'; }), '默认有示例话费无限减免可选包');
var made = pushAddon({ id: 'AFULL2', name: '自定义全免包', cat: '话费无限减免' });
assert(BSS.addonCat(made) === '话费无限减免', 'addonCat 识别新类别');
assert(BSS.isFullWaiveAddon(made), 'isFullWaiveAddon 为真');
assert(!BSS.isInfAddon(made), '不是无限额度包');
assert(BSS.addonWaives(made).length === 0, '不产生定额话费减免清单');
assert(/账单费用全免/.test(BSS.addonSpec(made)) && /不是信用额度/.test(BSS.addonSpec(made)), '规格写账单全免且不是信用额度：' + BSS.addonSpec(made));
assert(!/欠费不停机/.test(BSS.addonSpec(made)), '规格不写欠费不停机');
assert(/账单费用全免/.test(BSS.genAddonLabel(made)) && /不是信用额度/.test(BSS.genAddonLabel(made)), '订购列表标签能和无限额度区分');
var infA = BSS.byId(S().addons, 'AINF') || S().addons.filter(function (a) { return a.cat === '话费减免无限额度'; })[0];
assert(infA && /不减免账单/.test(BSS.addonSpec(infA)), '无限额度包规格仍写不减免账单');

console.log('订购话费无限减免后月末出账应付为 0；对照客户仍按原规则收费');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
var oA = BSS.openAccount({ name: '全免甲', phone: '138-0000-8701', planId: 'PL1', prepay: 200, credit: 20, levelId: 'LV1' });
var oB = BSS.openAccount({ name: '对照乙', phone: '138-0000-8702', planId: 'PL1', prepay: 200, credit: 20, levelId: 'LV1' });
var cA = oA.cust, cB = oB.cust;
var balA0 = cA.balance;
BSS.orderAddon(cA.id, 'AFX', [], null, 'now');
cA = cust(cA.id);
assert(BSS.hasFullWaive(cA), '订购后全免生效');
assert(!BSS.hasInfCredit(cA), '全免不是无限额度');
assert(Math.abs(cA.balance - balA0) < 1e-6, '订购 0 元全免包不改余额（不是赠送话费），现 ' + cA.balance);
assert(giftTxns(cA.id).length === 0, '不产生赠送流水');
BSS.simUsage(cA.id, { data: 12, voice: 0, sms: 0, voiceIn: 0 });
BSS.simUsage(cB.id, { data: 12, voice: 0, sms: 0, voiceIn: 0 });
forcePlanFee(cA); forcePlanFee(cB);
var m1 = S().month;
var r1 = BSS.runBilling();
cA = cust(cA.id); cB = cust(cB.id);
var bA = monthBill(cA.id, m1), bB = monthBill(cB.id, m1);
assert(!!bA && Math.abs(bA.total) < 1e-6, '全免客户月末出账应付 0，实际 ' + (bA && bA.total));
assert(billLine(bA, /月租/), '全免账单仍列出套餐月租');
assert(billLine(bA, /超额流量/), '全免账单仍列出超出套餐的通信费');
assert(billLine(bA, /话费无限减免（账单费用全免）/), '全免账单有全免行');
assert(!!bB && bB.total > 0, '对照客户仍按原规则收费，合计 ' + (bB && bB.total));
assert(!billLine(bB, /话费无限减免/), '对照客户没有全免行');
assert(cA.status === '在网', '全免后本月新费用为 0，不因本笔账单欠费停机');

console.log('保底补差、可选包月费也在全免范围内');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
pushAddon({ id: 'ABD100T', name: '保底100', cat: '保底消费', minSpend: 100 });
pushAddon({ id: 'AEXTRA', name: '增值10元', cat: '通用', price: 10, items: [{ pid: 'P1', qty: 1 }] });
var oC = BSS.openAccount({ name: '全免丙', phone: '138-0000-8703', planId: 'PL1', prepay: 500, levelId: 'LV1' });
var cC = oC.cust;
BSS.orderAddon(cC.id, 'AFX', [], null, 'now');
BSS.orderAddon(cC.id, 'ABD100T', [], null, 'now');
BSS.orderAddon(cC.id, 'AEXTRA', [], null, 'now');
cC = cust(cC.id);
var extraBill = (S().bills || []).filter(function (b) { return b.cid === cC.id && /订购/.test(b.note || '') && (b.items || []).some(function (i) { return /增值10元/.test(i.name); }); })[0];
assert(extraBill && Math.abs(extraBill.total) < 1e-6, '生效期间订购的可选包费用也被全免，订购账单合计 ' + (extraBill && extraBill.total));
assert(billLine(extraBill, /可选包：增值10元/), '订购账单列出可选包费用后再全免');
(cC.addons || []).forEach(function (x) { if (x.aid === 'AEXTRA') x.paid = '1999-01'; });
forcePlanFee(cC);
var mC = S().month;
BSS.runBilling();
var bC = monthBill(cC.id, mC);
assert(!!bC && Math.abs(bC.total) < 1e-6, '含保底补差和可选包月费的月末账单应付 0，实际 ' + (bC && bC.total));
assert(billLine(bC, /保底补差/), '账单仍列出保底补差后再全免');
assert(billLine(bC, /可选包：增值10元/), '月末出账仍列出可选包月费后再全免');

console.log('包日日费在全免生效期间应付 0');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
pushAddon({ id: 'ADAY', name: '日包', cat: '通用', price: 2, cycle: '包日', items: [{ pid: 'P1', qty: 1 }] });
var oD = BSS.openAccount({ name: '全免丁', phone: '138-0000-8704', planId: 'PL1', prepay: 200, levelId: 'LV1' });
var cD = oD.cust;
BSS.orderAddon(cD.id, 'AFX', [], null, 'now');
var dayFee = BSS.orderAddon(cD.id, 'ADAY', [], null, 'now');
assert(Math.abs(dayFee) < 1e-6, '订购当日包日账单被全免，实扣 ' + dayFee);
cD = cust(cD.id);
var balDay = cD.balance;
var nx = BSS.advanceSimDay();
assert(!!nx, '过一天成功');
cD = cust(cD.id);
assert(Math.abs(cD.balance - balDay) < 1e-6, '次日包日日费全免，余额不变');
var dayBills = (S().bills || []).filter(function (b) { return b.cid === cD.id && b.note === '包日当日扣费'; });
assert(dayBills.some(function (b) { return Math.abs(b.total) < 1e-6 && billLine(b, /话费无限减免/); }), '包日账单合计 0 且有全免行');

console.log('下周期生效：真正生效前不提前全免；退订后之后的账单恢复收费');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
var oE = BSS.openAccount({ name: '预约戊', phone: '138-0000-8705', planId: 'PL1', prepay: 400, levelId: 'LV1' });
var cE = oE.cust;
BSS.orderAddon(cE.id, 'AFX', [], null, 'next');
cE = cust(cE.id);
assert(!BSS.hasFullWaive(cE), '下周期未生效时 hasFullWaive 为假');
assert((cE.pendingAddons || []).length === 1, '已预约下周期生效');
forcePlanFee(cE);
var mE1 = S().month;
BSS.runBilling();
var bE1 = monthBill(cE.id, mE1);
assert(!!bE1 && bE1.total > 0, '生效前当月账单仍收费，合计 ' + (bE1 && bE1.total));
assert(!billLine(bE1, /话费无限减免/), '生效前没有全免行');
cE = cust(cE.id);
assert(BSS.hasFullWaive(cE), '出账跨月后预约包生效');
forcePlanFee(cE);
var mE2 = S().month;
BSS.runBilling();
var bE2 = monthBill(cE.id, mE2);
assert(!!bE2 && Math.abs(bE2.total) < 1e-6, '生效后当月账单应付 0');
cE = cust(cE.id);
BSS.cancelAddon(cE.id, 'AFX');
cE = cust(cE.id);
assert(!BSS.hasFullWaive(cE), '退订后全免结束');
forcePlanFee(cE);
var mE3 = S().month;
BSS.runBilling();
var bE3 = monthBill(cE.id, mE3);
assert(!!bE3 && bE3.total > 0, '退订后次月账单恢复收费，合计 ' + (bE3 && bE3.total));

console.log('预约全免与预约套餐同一天生效：套餐费也应全免');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
var oJ = BSS.openAccount({ name: '同日甲', phone: '138-0000-8720', planId: 'PL1', prepay: 400, levelId: 'LV1' });
var cJ = oJ.cust;
var balJ0 = cJ.balance;
var ptsJ0 = cJ.points || 0;
BSS.orderAddon(cJ.id, 'AFX', [], null, 'next');
BSS.schedulePlan(cJ.id, 'PLM');
cJ = cust(cJ.id);
assert(!BSS.hasFullWaive(cJ), '出账前全免包尚未生效');
assert(cJ.planId === 'PL1', '出账前仍是畅享39');
assert(!!cJ.pendingPlan && (cJ.pendingAddons || []).length === 1, '套餐和全免包都已预约下周期');
var mJ1 = S().month;
BSS.runBilling();
cJ = cust(cJ.id);
var bJ1 = monthBill(cJ.id, mJ1);
assert(!!bJ1 && bJ1.total >= 0 && !billLine(bJ1, /话费无限减免/), '生效前当月月末出账不提前全免');
assert(BSS.hasFullWaive(cJ), '出账跨月后全免包已生效');
assert(cJ.planId === 'PLM', '出账跨月后套餐已换成畅享59');
var pbJ = pendingPlanBill(cJ.id, S().month);
assert(!!pbJ, '有预约套餐生效账单');
assert(billLine(pbJ, /套餐费（预约套餐生效）：畅享59元/), '账单列出 59 元套餐费');
assert(billLine(pbJ, /话费无限减免（账单费用全免）/), '同一天生效的套餐费有全免行');
assert(Math.abs(pbJ.total) < 1e-6, '预约套餐生效账单合计 0，实际 ' + (pbJ && pbJ.total));
assert(Math.abs(cJ.balance - balJ0) < 1e-6, '余额不因这笔套餐费减少，现 ' + cJ.balance + ' 开户后 ' + balJ0);
var revNew = S().monthRevenue[S().month] || 0;
assert(Math.abs(revNew) < 1e-6, '已全免的 59 不计入新账期收入，现 ' + revNew);
assert(earnPts(cJ.id, /变更套餐（预约生效）消费积分/) === 0, '已全免的金额不发消费积分');
assert((cJ.points || 0) - ptsJ0 < 59, '积分增加不含已全免的 59 元套餐费，现 Δ' + ((cJ.points || 0) - ptsJ0));

console.log('打开系统到期自动生效：同日预约全免+套餐变更，套餐费同样全免');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
var oK = BSS.openAccount({ name: '同日乙', phone: '138-0000-8721', planId: 'PL1', prepay: 400, levelId: 'LV1' });
var cK = oK.cust;
var balK0 = cK.balance;
BSS.orderAddon(cK.id, 'AFX', [], null, 'next');
BSS.schedulePlan(cK.id, 'PLM');
cK = cust(cK.id);
var ndK = BSS.nextCycleDate();
S().month = ndK.slice(0, 7);
S().day = ndK;
S().cycleMonth = ndK.slice(0, 7);
assert(!BSS.hasFullWaive(cK), '手动拨到下周期、尚未执行生效时仍不全免');
BSS.applyPendingAddons('跨月自动生效', ndK);
BSS.applyPendingPlans('到期自动生效', ndK);
cK = cust(cK.id);
assert(BSS.hasFullWaive(cK), '打开系统路径下全免包已生效');
assert(cK.planId === 'PLM', '打开系统路径下套餐已换成畅享59');
var pbK = pendingPlanBill(cK.id, S().month);
assert(!!pbK && Math.abs(pbK.total) < 1e-6, '打开系统到期生效的套餐费合计 0，实际 ' + (pbK && pbK.total));
assert(billLine(pbK, /话费无限减免（账单费用全免）/), '打开系统路径也有全免行');
assert(Math.abs(cK.balance - balK0) < 1e-6, '打开系统路径余额不因 59 元套餐费减少');
assert(earnPts(cK.id, /变更套餐（预约生效）消费积分/) === 0, '打开系统路径已全免金额不发消费积分');

console.log('全免包不适用变更后的套餐：未能生效，套餐费不减免');
setup();
pushAddon({ id: 'AFX39', name: '仅39全免', cat: '话费无限减免', applicablePlans: ['PL1'] });
var oL = BSS.openAccount({ name: '不适配丙', phone: '138-0000-8722', planId: 'PL1', prepay: 400, levelId: 'LV1' });
var cL = oL.cust;
var balL0 = cL.balance;
BSS.orderAddon(cL.id, 'AFX39', [], null, 'next');
BSS.schedulePlan(cL.id, 'PLM');
var mL1 = S().month;
BSS.runBilling();
cL = cust(cL.id);
assert(!BSS.hasFullWaive(cL), '全免包不适用畅享59，未能生效');
assert(cL.planId === 'PLM', '套餐仍换成畅享59');
var pbL = pendingPlanBill(cL.id, S().month);
assert(!!pbL && Math.abs(pbL.total - 59) < 1e-6, '不适配时套餐费不减免，合计 ' + (pbL && pbL.total));
assert(!billLine(pbL, /话费无限减免/), '不适配时没有全免行');
assert(Math.abs(cL.balance - (balL0 - 59)) < 1e-6, '不适配时余额扣除 59，现 ' + cL.balance);
assert(logs(cL.id, '可选包生效').some(function (l) { return /未能生效/.test(l.desc || ''); }), '有预约包未能生效的记录');

console.log('对照：全免已生效后再预约套餐生效，59 仍全免（原路径）');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
var oM = BSS.openAccount({ name: '已生效丁', phone: '138-0000-8723', planId: 'PL1', prepay: 400, levelId: 'LV1' });
var cM = oM.cust;
var balM0 = cM.balance;
BSS.orderAddon(cM.id, 'AFX', [], null, 'now');
BSS.schedulePlan(cM.id, 'PLM');
BSS.runBilling();
cM = cust(cM.id);
var pbM = pendingPlanBill(cM.id, S().month);
assert(BSS.hasFullWaive(cM), '出账前已生效的全免包仍在');
assert(!!pbM && Math.abs(pbM.total) < 1e-6, '已生效全免下预约套餐费合计 0');
assert(Math.abs(cM.balance - balM0) < 1e-6, '已生效全免下余额不因 59 减少');

console.log('订购前已产生的欠费不清掉；全免不给无限额度');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
var oF = BSS.openAccount({ name: '欠费己', phone: '138-0000-8706', planId: 'PL1', prepay: 0, credit: 50, levelId: 'LV1' });
var cF = oF.cust;
assert(cF.balance < 0, '开户扣月租后已欠费：' + cF.balance);
var arrears = cF.balance;
BSS.orderAddon(cF.id, 'AFX', [], null, 'now');
cF = cust(cF.id);
assert(Math.abs(cF.balance - arrears) < 1e-6, '全免不清掉订购前欠费，余额仍 ' + cF.balance);
assert(!BSS.hasInfCredit(cF), '全免不赋予无限额度');
assert(BSS.overCredit(cF) === (cF.balance < -50 - 1e-9), '欠费是否超额仍按原信用额度算');
cF.balance = -80;
assert(BSS.overCredit(cF), '余额 -80 超出信用额度 50，全免不能让其不算超额');

console.log('现有「话费减免无限额度」仍然不减免账单，只是欠费不停机');
setup();
pushAddon({ id: 'AINFX', name: '无限额度体验包', cat: '话费减免无限额度' });
var oG = BSS.openAccount({ name: '额度庚', phone: '138-0000-8707', planId: 'PL1', prepay: 100, credit: 20, levelId: 'LV1' });
var cG = oG.cust;
BSS.orderAddon(cG.id, 'AINFX', [], null, 'now');
cG = cust(cG.id);
assert(BSS.hasInfCredit(cG), '无限额度包仍给无限额度');
assert(!BSS.hasFullWaive(cG), '无限额度包不是账单全免');
assert(waiveTxns(cG.id).filter(function (t) { return /账单费用全免/.test(t.desc || ''); }).length === 0, '不产生账单全免流水');
forcePlanFee(cG);
cG.balance = -8888;
var mG = S().month;
BSS.runBilling();
cG = cust(cG.id);
var bG = monthBill(cG.id, mG);
assert(!!bG && bG.total > 0, '无限额度包出账仍收费，合计 ' + (bG && bG.total));
assert(!billLine(bG, /账单费用全免/), '无限额度包账单没有全免行');
assert(cG.status === '在网', '无限额度包出账后欠费不停机');

console.log('普通「话费减免」定额减免不变');
setup();
pushAddon({ id: 'AWV50', name: '减免50', cat: '话费减免', waiveAmt: 50 });
var oH = BSS.openAccount({ name: '定额辛', phone: '138-0000-8708', planId: 'PL1', prepay: 200, levelId: 'LV1' });
var cH = oH.cust;
var balH = cH.balance;
BSS.orderAddon(cH.id, 'AWV50', [], null, 'now');
cH = cust(cH.id);
assert(waiveTxns(cH.id).length >= 1, '定额减免仍立即减免');
assert(Math.abs(cH.balance - (balH + 50)) < 1e-6, '定额减免加到余额 50');
assert((cH.waives || []).length >= 1 && Math.abs(cH.waives[0].amt - 50) < 1e-6, 'waives 仍是定额 50');
assert(!BSS.hasFullWaive(cH), '定额减免不是全免');

console.log('编辑已有可选包改为全免类别后可订购；旧数据无此选项行为不变');
setup();
var oldA = pushAddon({ id: 'AOLD', name: '旧通用包', cat: '通用', price: 8, items: [{ pid: 'P1', qty: 1 }] });
assert(BSS.addonCat(oldA) === '通用', '旧包仍是通用');
oldA.cat = '话费无限减免';
oldA.items = [];
oldA.price = 0;
assert(BSS.isFullWaiveAddon(oldA), '改为话费无限减免后识别为全免');
var oI = BSS.openAccount({ name: '改类壬', phone: '138-0000-8709', planId: 'PL1', prepay: 200, levelId: 'LV1' });
BSS.orderAddon(oI.cust.id, 'AOLD', [], null, 'now');
assert(BSS.hasFullWaive(cust(oI.cust.id)), '编辑后的全免包可以订购并生效');

console.log('副卡：全免只作用于订购了它的那张卡');
setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
var main = BSS.openAccount({ name: '主卡', phone: '138-0000-8710', planId: 'PLM', prepay: 400, levelId: 'LV1' }).cust;
var sub = BSS.openAccount({ name: '副卡', phone: '138-0000-8711', planId: 'PLS', prepay: 200, levelId: 'LV1', mainCid: main.id }).cust;
BSS.orderAddon(main.id, 'AFX', [], null, 'now');
assert(BSS.hasFullWaive(cust(main.id)), '主卡订购后主卡全免');
assert(!BSS.hasFullWaive(cust(sub.id)), '副卡未订购则不自动全免');
forcePlanFee(cust(main.id)); forcePlanFee(cust(sub.id));
var mS = S().month;
BSS.runBilling();
var bMain = monthBill(main.id, mS), bSub = monthBill(sub.id, mS);
assert(!!bMain && Math.abs(bMain.total) < 1e-6, '主卡账单全免');
assert(!!bSub && bSub.total > 0, '副卡账单仍收费，合计 ' + (bSub && bSub.total));

setup();
pushAddon({ id: 'AFX', name: '全免体验', cat: '话费无限减免' });
main = BSS.openAccount({ name: '主卡2', phone: '138-0000-8712', planId: 'PLM', prepay: 400, levelId: 'LV1' }).cust;
sub = BSS.openAccount({ name: '副卡2', phone: '138-0000-8713', planId: 'PLS', prepay: 200, levelId: 'LV1', mainCid: main.id }).cust;
BSS.orderAddon(sub.id, 'AFX', [], null, 'now');
assert(BSS.hasFullWaive(cust(sub.id)) && !BSS.hasFullWaive(cust(main.id)), '副卡订购只免副卡');
forcePlanFee(cust(main.id)); forcePlanFee(cust(sub.id));
mS = S().month;
BSS.runBilling();
bMain = monthBill(main.id, mS); bSub = monthBill(sub.id, mS);
assert(!!bSub && Math.abs(bSub.total) < 1e-6, '订购全免的副卡账单应付 0');
assert(!!bMain && bMain.total > 0, '主卡未订购则仍收费，合计 ' + (bMain && bMain.total));

if (failed) {
  console.log('\nFAILED ' + failed);
  process.exit(1);
}
console.log('\nall passed');
