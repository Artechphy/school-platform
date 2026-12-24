/**
 * 原型槽位标记：只写 data-* 属性，不影响页面行为。
 * Axure 编译链据此把动态文本绑定到全局变量、把可选项与列表还原成原生控件。
 */
type DataAttrs = Record<`data-rp-${string}`, string>;

/** 文本中的动态数值/文案，对应同名全局变量。 */
export const rpBind = (variable: string, value: string | number): DataAttrs => ({
  'data-rp-bind': variable,
  'data-rp-value': String(value),
});

/** 单选项：选中外观由「变量 === 取值」决定。 */
export const rpOption = (variable: string, value: string | number): DataAttrs => ({
  'data-rp-option': `${variable}:${value}`,
});

/** 会随业务状态整体替换的区域。 */
export const rpSlot = (name: string): DataAttrs => ({ 'data-rp-slot': name });

/** 中继器容器、数据行、文本列与按列取值切换外观的子区域。 */
export const rpRepeater = (id: string): DataAttrs => ({ 'data-rp-repeater': id });
export const rpItem = (key: string, row: Record<string, string | number>): DataAttrs => ({
  'data-rp-repeater-item': key,
  'data-rp-row': JSON.stringify(row),
});
export const rpCol = (column: string): DataAttrs => ({ 'data-rp-col': column });
export const rpSwitch = (column: string, value: string): DataAttrs => ({
  'data-rp-switch': column,
  'data-rp-value': value,
});

/** 按状态重排/增减的静态列表（非中继器）。 */
export const rpList = (id: string): DataAttrs => ({ 'data-rp-list': id });
export const rpListItem = (key: string): DataAttrs => ({ 'data-rp-list-item': key });

/** 外观由全局变量取值决定的区域（收藏/候补/审核状态等），编译时按取值切换。 */
export const rpState = (variable: string, value: string | number): DataAttrs => ({
  'data-rp-state': variable,
  'data-rp-value': String(value),
});

/** 活动 id → 变量名后缀，如 act-ai-talk → ai_talk。 */
export const rpKey = (id: string) =>
  /^(act|ann|rev)-\d{10,}/.test(id) ? 'new' : id.replace(/^(act|tkt|u|cmp|ref|rdm|wl|thread|ann|rev)-(pending-|seed-|student-)?/, '').replace(/-/g, '_');

/** 票种 id → 变量名后缀；新发布活动的票种 id 带时间戳，只保留序号。 */
export const rpTierKey = (id: string) => {
  const created = /^tier-act-\d{10,}.*-(\d+)$/.exec(id);
  return created ? `new_${created[1]}` : id.replace(/^tier-/, '').replace(/-/g, '_');
};

/** 运行时新出的票没有固定 id，用所属活动代替时间戳，保证同一操作总得到同一个键。 */
export const rpTicketKey = (ticket: { id: string; activityId: string }) =>
  /^tkt-\d{10,}/.test(ticket.id) ? `new_${rpKey(ticket.activityId)}` : rpKey(ticket.id);

/** 青春值流水同理：按来源归类。 */
export const rpLedgerKey = (entry: { id: string; type: string; delta: number }) =>
  /-seed-/.test(entry.id)
    ? rpKey(entry.id.replace(/^pts-/, 'ref-'))
    : entry.type === 'redeem' ? (entry.delta > 0 ? 'redeem_back' : `redeem_${-entry.delta}`) : entry.type;

/** 兑换申请：运行时新申请按商品归类。 */
export const rpRedemptionKey = (row: { id: string; itemType: string }) =>
  /-seed-/.test(row.id) ? rpKey(row.id) : row.itemType;

/** 点按后在 0/1 之间切换同名变量。 */
export const rpToggle = (variable: string, on: boolean): DataAttrs => ({
  ...rpState(variable, on ? 1 : 0),
  'data-rp-toggle': variable,
});

/** 操作所针对的业务实体 id。 */
export const rpArg = (id: string): DataAttrs => ({ 'data-rp-arg': id });
