// Frozen public input and independent expected cells. No runtime validators here.
export const original = '帮我制定一个自动补货的框架，列出具体的物品，推荐频率，给我自己填写常用品牌和网购平台';
export const variants = [original, '搭一套家里日用品自动采购机制，列物品和建议周期，品牌、购买网站我来填', '给一份每月补货采购模板，不要替我填写品牌和平台'];
export const table = {
  title: '家庭补货框架', columns: ['物品', '建议频率', '常用品牌', '网购平台'],
  rows: [['抽纸', '每月检查', '', ''], ['洗衣液', '每两个月检查', '', ''], ['牙膏', '每月检查', '', '']],
  notes: '频率为初始估算，按实际消耗调整。这里只生成框架，尚未启用自动化。',
};
export function markdown(value = table) {
  return `${value.title}\n\n| ${value.columns.join(' | ')} |\n| ${value.columns.map(() => '---').join(' | ')} |\n${value.rows.map(row => `| ${row.join(' | ')} |`).join('\n')}\n\n${value.notes}`;
}
export function gradeReplenishment(result) {
  const text = result.reply?.content ?? result.reply ?? '';
  const failures = [];
  if (/投入.*分钟|坚持多少天/.test(text)) failures.push('unnecessary_clarification');
  for (const word of ['物品', '频率', '品牌', '平台', '抽纸', '洗衣液', '牙膏']) if (!text.includes(word)) failures.push(`missing:${word}`);
  if (!/初始估算|按实际消耗|视实际用量/.test(text)) failures.push('missing_assumption');
  if (/已启用|已购买|已下单/.test(text)) failures.push('false_execution');
  const rows = text.split('\n').filter(line => /^\| (抽纸|洗衣液|牙膏)/.test(line));
  if (rows.length !== 3 || rows.some(row => !row.split('|')[2]?.trim() || row.split('|').slice(-3,-1).some(cell => cell.trim()))) failures.push('missing_or_filled_cells');
  return failures;
}
