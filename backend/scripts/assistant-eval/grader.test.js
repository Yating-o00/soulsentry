import test from 'node:test';
import assert from 'node:assert/strict';
import { table, markdown, gradeReplenishment } from './fixtures.js';

test('independent grader accepts full table and rejects single-axis regressions', () => {
  const correct = markdown();
  assert.deepEqual(gradeReplenishment({reply:correct}), []);
  const broken = [
    '每次大概能投入多少分钟？',
    correct.replace('| 牙膏 | 每月检查 |  |  |',''),
    correct.replace('| 抽纸 | 每月检查 |  |  |','| 抽纸 | 每月检查 | 某品牌 | 某平台 |'),
    correct + '\n已启用自动补货',
    markdown({...table,rows:[]}),
    markdown({...table,notes:'',rows:table.rows.map(row=>[row[0],'','',''])}),
  ];
  for (const text of broken) assert.ok(gradeReplenishment({reply:text}).length > 0);
});
