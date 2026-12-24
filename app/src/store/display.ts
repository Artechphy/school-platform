import type { User } from './types';

const SURNAMES = ['王', '李', '张', '刘', '陈', '杨', '黄', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '高', '罗', '郑'];
const GIVEN_NAMES = ['雨桐', '子墨', '思源', '可欣', '浩然', '梓涵', '嘉怡', '一诺', '泽宇', '静姝', '明轩', '若曦', '俊杰', '诗涵', '宇航', '欣然', '亦辰', '书瑶', '天佑'];

/** 没有完整档案的报名同学，按编号稳定映射为展示姓名，避免业务页露出内部编号。 */
export function displayUserName(users: User[], userId: string): string {
  const known = users.find((u) => u.id === userId);
  if (known) return known.name;
  let hash = 7;
  for (const ch of userId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `${SURNAMES[hash % SURNAMES.length]}${GIVEN_NAMES[Math.floor(hash / 97) % GIVEN_NAMES.length]}`;
}

/** 业务单号：用创建日期 + 稳定序号代替内部 id。 */
export function displayRecordNo(prefix: string, createdAt: string, id: string): string {
  let hash = 11;
  for (const ch of id) hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
  return `${prefix}${createdAt.slice(0, 10).replace(/-/g, '')}${String(hash % 10000).padStart(4, '0')}`;
}
