#!/usr/bin/env node
'use strict';
/** 副卡共享主卡套餐通信资源：开户/变更必须选主卡，用量共用流量分钟短信，下周期不提前绑定 */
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
var BSS = new Function('window', 'document', 'localStorage', m[1] + '\nreturn {getS:function(){return S},seed:seed,ensureFields:ensureFields,openAccount:openAccount,changePlan:changePlan,schedulePlan:schedulePlan,cancelPendingPlan:cancelPendingPlan,applyPendingPlans:applyPendingPlans,simUsage:simUsage,quota:quota,quotaItems:quotaItems,usageBreakdown:usageBreakdown,effectiveQuota:effectiveQuota,byId:byId,undoOrder:undoOrder,importText:importText,isSubPlan:isSubPlan,isSubPlanName:isSubPlanName,shareHost:shareHost,shareSubs:shareSubs,sharePoolHost:sharePoolHost,sharePoolLeft:sharePoolLeft,sharePoolUsed:sharePoolUsed,eligibleMains:eligibleMains,requireMain:requireMain,planCommQuota:planCommQuota,extraQuota:extraQuota,runBilling:runBilling,nextCycleDate:nextCycleDate,setStatus:setStatus,num:num,r2:r2};')(window, document, localStorage);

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

function setup() {
  store = {};
  els = {};
  BSS.seed();
  BSS.ensureFields(S());
  var st = S();
  st.products.push(
    { id: 'PD', name: '流量10GB', type: '流量', unit: 'GB', qty: 10, price: 0, on: true, desc: '' },
    { id: 'PV', name: '通话100分钟', type: '语音', unit: '分钟', qty: 100, price: 0, on: true, desc: '' },
    { id: 'PS', name: '短信50条', type: '短信', unit: '条', qty: 50, price: 0, on: true, desc: '' }
  );
  st.plans.push(
    {
      id: 'PLM', name: '畅享59元', fee: 59, status: '在售', validity: '',
      items: [{ pid: 'PD', qty: 1 }, { pid: 'PV', qty: 1 }, { pid: 'PS', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PLS', name: '亲情副卡9元', fee: 9, status: '在售', validity: '',
      items: [{ pid: 'PD', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    },
    {
      id: 'PL2', name: '畅享39元', fee: 39, status: '在售', validity: '',
      items: [{ pid: 'PD', qty: 1 }],
      over: { data: 3, voice: 0.15, sms: 0.1, voiceIn: 0 }
    }
  );
}

function openMain(name, phone) {
  return BSS.openAccount({ name: name, phone: phone, planId: 'PLM', prepay: 800, levelId: 'LV1' }).cust;
}
function openSub(name, phone, mainCid) {
  return BSS.openAccount({ name: name, phone: phone, planId: 'PLS', prepay: 200, levelId: 'LV1', mainCid: mainCid }).cust;
}
function lastLog(cid, type) {
  return (S().logs || []).filter(function (l) { return l.cid === cid && (!type || l.type === type); })[0];
}
function shareRow(bd) {
  return (bd.rows || []).filter(function (x) { return x.src === '共享套餐'; })[0];
}
function billedDataOver(cid) {
  var b = (S().bills || []).filter(function (x) { return x.cid === cid; })[0];
  if (!b) return null;
  var it = (b.items || []).filter(function (x) { return String(x.name || '').indexOf('超额流量') === 0; })[0];
  return it ? String(it.name) : '';
}

console.log('名称含「副卡」识别为副卡套餐，含以后新增的套餐');
setup();
assert(BSS.isSubPlanName('亲情副卡9元'), '亲情副卡9元 是副卡名');
assert(BSS.isSubPlan(BSS.byId(S().plans, 'PLS')), 'PLS 是副卡套餐');
assert(!BSS.isSubPlan(BSS.byId(S().plans, 'PLM')), '畅享59元 不是副卡');
S().plans.push({
  id: 'PLX', name: '5G副卡体验包', fee: 1, status: '在售', validity: '',
  items: [{ pid: 'PD', qty: 1 }], over: { data: 1, voice: 0, sms: 0, voiceIn: 0 }
});
assert(BSS.isSubPlan(BSS.byId(S().plans, 'PLX')), '后来新增的含副卡套餐同样识别');

console.log('开户副卡：不选主卡失败；选主卡成功并绑定');
setup();
var main = openMain('主卡甲', '138-0000-7001');
var nCust = S().customers.length;
throws(function () { openSub('副卡乙', '138-0000-7002'); }, /必须选择主卡/, '开户副卡未选主卡抛错');
assert(S().customers.length === nCust, '未选主卡时不开户');
throws(function () { openSub('副卡乙', '138-0000-7002', 'NOPE'); }, /未销户的主卡/, '主卡不存在抛错');
var sub = openSub('副卡乙', '138-0000-7002', main.id);
throws(function () {
  BSS.openAccount({ name: '自己当主卡', phone: '138-0000-7003', planId: 'PLS', prepay: 200, levelId: 'LV1', mainCid: sub.id });
}, /不能是副卡套餐/, '不能选副卡客户当主卡');
assert(sub.mainCid === main.id, '副卡记录主卡 id');
assert(BSS.shareHost(sub) === main, 'shareHost 指向主卡');
assert(BSS.shareSubs(main).length === 1 && BSS.shareSubs(main)[0].id === sub.id, '主卡能看到副卡');
assert(String(lastLog(sub.id, '开户').desc).indexOf('共用主卡') >= 0, '开户日志写下主卡');

console.log('主卡须未销户、不能是本卡');
setup();
main = openMain('主卡甲', '138-0000-7011');
BSS.setStatus(main.id, '销户');
throws(function () { openSub('副卡乙', '138-0000-7012', main.id); }, /未销户的主卡/, '已销户不能当主卡');
setup();
main = openMain('主卡甲', '138-0000-7013');
var self = BSS.openAccount({ name: '普通', phone: '138-0000-7014', planId: 'PL2', prepay: 200, levelId: 'LV1' }).cust;
throws(function () { BSS.changePlan(self.id, 'PLS', [], self.id); }, /不能是本卡/, '不能选自己当主卡');

console.log('立即变更到副卡：必须选主卡；变更离开副卡停止共享');
setup();
main = openMain('主卡甲', '138-0000-7021');
var c = BSS.openAccount({ name: '待转副卡', phone: '138-0000-7022', planId: 'PL2', prepay: 200, levelId: 'LV1' }).cust;
var bal0 = c.balance;
throws(function () { BSS.changePlan(c.id, 'PLS'); }, /必须选择主卡/, '立即变更副卡未选主卡失败');
assert(c.planId === 'PL2', '失败后仍是原套餐');
assert(c.balance === bal0, '失败后余额不变');
BSS.changePlan(c.id, 'PLS', [], main.id);
assert(c.planId === 'PLS' && c.mainCid === main.id, '立即变更副卡后绑定主卡');
BSS.changePlan(c.id, 'PL2');
assert(!c.mainCid && c.planId === 'PL2', '改出副卡后停止绑定');
assert(!BSS.shareHost(c), '改出后不再共享');

console.log('下周期变更：保存前必须选主卡，生效前不绑定；取消预约不留绑定');
setup();
main = openMain('主卡甲', '138-0000-7031');
c = BSS.openAccount({ name: '预约副卡', phone: '138-0000-7032', planId: 'PL2', prepay: 200, levelId: 'LV1' }).cust;
throws(function () { BSS.schedulePlan(c.id, 'PLS'); }, /必须选择主卡/, '下周期副卡未选主卡不能保存预约');
assert(!c.pendingPlan, '未选主卡不写预约');
var p = BSS.schedulePlan(c.id, 'PLS', [], main.id);
assert(p.mainCid === main.id, '预约记下主卡');
assert(c.planId === 'PL2' && !c.mainCid, '生效前当前套餐不变、不提前绑定');
assert(!BSS.shareHost(c), '预约期间不共享');
BSS.cancelPendingPlan(c.id);
assert(!c.pendingPlan && !c.mainCid, '取消预约不留下绑定');
BSS.schedulePlan(c.id, 'PLS', [], main.id);
BSS.applyPendingPlans('测试生效', p.effDate);
c = BSS.byId(S().customers, c.id);
assert(c.planId === 'PLS' && c.mainCid === main.id, '预约生效后才绑定');
assert(BSS.shareHost(c) === main, '生效后开始共享');

console.log('主卡与副卡共用套餐流量、通话、短信；可选包额度仍归本卡；不共享余额');
setup();
main = openMain('主卡甲', '138-0000-7041');
sub = openSub('副卡乙', '138-0000-7042', main.id);
var mainBal = main.balance, subBal = sub.balance;
assert(BSS.planCommQuota(BSS.byId(S().plans, 'PLM')).data === 10, '主卡套餐流量 10GB');
assert(BSS.sharePoolLeft(main, 'data') === 10, '共享池初始剩余 10GB');
BSS.simUsage(sub.id, { data: 4, voice: 20, sms: 5, voiceIn: 0 });
assert(sub.usage.data === 4, '副卡记下 4GB 用量');
assert(BSS.r2(BSS.sharePoolUsed(main, 'data')) === 4, '副卡用量进入共享池');
assert(BSS.sharePoolLeft(main, 'data') === 6, '共享池剩余 6GB');
BSS.simUsage(main.id, { data: 3, voice: 10, sms: 5, voiceIn: 0 });
assert(BSS.r2(BSS.sharePoolUsed(main, 'data')) === 7, '主卡再用 3GB，池已用 7');
assert(BSS.sharePoolLeft(main, 'data') === 3, '共享池剩余 3GB');
assert(BSS.r2(BSS.sharePoolUsed(main, 'voice')) === 30, '通话分钟同样共享 20+10');
assert(BSS.r2(BSS.sharePoolUsed(main, 'sms')) === 10, '短信同样共享 5+5');
assert(main.balance === mainBal && sub.balance === subBal, '共享用量不改双方余额');
var qItems = BSS.quotaItems(sub).filter(function (x) { return x.src === '共享套餐'; });
assert(qItems.length >= 1, '副卡额度明细含共享套餐');

console.log('共享池用尽后记超额；副卡月租、余额、级别仍独立');
setup();
main = openMain('主卡甲', '138-0000-7051');
sub = openSub('副卡乙', '138-0000-7052', main.id);
var lvMain = main.levelId, lvSub = sub.levelId;
BSS.simUsage(sub.id, { data: 10, voice: 0, sms: 0, voiceIn: 0 });
BSS.simUsage(main.id, { data: 2, voice: 0, sms: 0, voiceIn: 0 });
assert(BSS.sharePoolLeft(main, 'data') === 0, '池已用尽');
assert(main.usage.data === 2, '主卡超额用量记在本卡');
assert(BSS.quota(main).data === 0, '主卡额度 0（池已被副卡用尽）');
assert(BSS.effectiveQuota(main).data === 0, '主卡 effectiveQuota 流量 0');
var bdMain = BSS.usageBreakdown(main, 'data');
var srMain = shareRow(bdMain);
assert(srMain && srMain.amt === 0 && srMain.used === 0, '主卡分摊：共享套餐可用 0（不含副卡已占用的 10GB）');
assert(bdMain.over === 2, '主卡分摊超额 2GB，与计费一致');
assert(bdMain.over === BSS.r2(Math.max(0, main.usage.data - BSS.effectiveQuota(main).data)), '主卡分摊超额等于 usage-quota');
var bill = BSS.runBilling();
assert(bill.cnt >= 2, '出账覆盖主副卡');
assert(/超额流量 2/.test(billedDataOver(main.id)), '出账对主卡记 2GB 超额流量');
assert(main.levelId === lvMain && sub.levelId === lvSub, '共享不改变会员级别');

console.log('用量分摊：主卡先用再副卡超额，分摊不含他人已占用的共享池');
setup();
main = openMain('主卡甲', '138-0000-7053');
sub = openSub('副卡乙', '138-0000-7054', main.id);
BSS.simUsage(main.id, { data: 8, voice: 0, sms: 0, voiceIn: 0 });
BSS.simUsage(sub.id, { data: 5, voice: 0, sms: 0, voiceIn: 0 });
assert(BSS.r2(BSS.num(sub.poolUsed && sub.poolUsed.data)) === 2, '副卡 poolUsed 2（池只剩 2GB）');
assert(BSS.quota(sub).data === 2, '副卡额度 2');
assert(sub.usage.data === 5, '副卡记下 5GB 用量');
var bdSub = BSS.usageBreakdown(sub, 'data');
var srSub = shareRow(bdSub);
assert(srSub && srSub.amt === 2 && srSub.used === 2, '副卡分摊：共享套餐 2/2，不是 5/10');
assert(bdSub.over === 3, '副卡分摊超额 3GB');
assert(bdSub.over === BSS.r2(Math.max(0, sub.usage.data - BSS.effectiveQuota(sub).data)), '副卡分摊超额等于 usage-quota');
var bdHost = BSS.usageBreakdown(main, 'data');
var srHost = shareRow(bdHost);
assert(srHost && srHost.amt === 8 && srHost.used === 8, '主卡分摊：共享套餐 8/8（本卡占用+池剩余）');
assert(bdHost.over === 0, '主卡未超额');
BSS.runBilling();
assert(/超额流量 3/.test(billedDataOver(sub.id)), '出账对副卡记 3GB 超额流量');
assert(!/超额流量/.test(billedDataOver(main.id) || ''), '出账主卡无超额流量');

console.log('撤单恢复绑定；旧数据仍能加载');
setup();
main = openMain('主卡甲', '138-0000-7061');
c = BSS.openAccount({ name: '先普通', phone: '138-0000-7062', planId: 'PL2', prepay: 200, levelId: 'LV1' }).cust;
BSS.changePlan(c.id, 'PLS', [], main.id);
assert(c.mainCid === main.id, '变更后已绑定');
var log = lastLog(c.id, '变更套餐');
BSS.undoOrder(log.no);
c = BSS.byId(S().customers, c.id);
assert(c.planId === 'PL2' && !c.mainCid, '撤变更套餐后恢复无绑定');
sub = openSub('副卡丙', '138-0000-7063', main.id);
var openLog = lastLog(sub.id, '开户');
BSS.undoOrder(openLog.no);
sub = BSS.byId(S().customers, sub.id);
assert(sub.status === '销户' || !BSS.shareHost(sub), '撤开户后副卡不再共享');

console.log('旧存档没有 mainCid 仍可加载，非副卡行为不变');
setup();
main = openMain('旧客户', '138-0000-7071');
var snap = JSON.parse(JSON.stringify(S()));
delete snap.customers[0].mainCid;
delete snap.customers[0].poolUsed;
store = {};
els = {};
BSS.importText(JSON.stringify(snap));
var old = S().customers[0];
assert(old && old.phone === '138-0000-7071', '导入旧数据成功');
assert(!old.mainCid, '旧客户无主卡字段');
BSS.simUsage(old.id, { data: 1, voice: 0, sms: 0, voiceIn: 0 });
assert(old.usage.data === 1, '旧客户仍可记用量');
assert(!BSS.shareHost(old), '非副卡不共享');

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall passed');
