// 名詞 API
//   GET /api/terms                 → 名詞列表（由新到舊）
//   GET /api/terms?category=2      → 只看某個分類
//   GET /api/terms?q=volume        → 搜尋名詞或英文（不分大小寫）
//   GET /api/terms/:id             → 單一名詞

import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

export const TERM_FIELDS = `
  t.id, t.name, t.english, t.category_id, c.name AS category_name,
  t.plain, t.analogy, t.created_at, t.updated_at
`;

// 只接受正整數，例如 "2"；"abc"、"-1"、"2.5" 都不算
export function parseId(value) {
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
}

router.get('/', async (req, res) => {
  let categoryId = null;
  if (req.query.category !== undefined && req.query.category !== '') {
    categoryId = parseId(String(req.query.category));
    if (categoryId === null) {
      return res.status(400).json({ error: '分類參數格式不正確' });
    }
  }

  // 搜尋字裡的 % _ \ 在資料庫搜尋有特殊意思，先轉成一般文字
  const keyword = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 50) : '';
  const pattern = keyword ? `%${keyword.replace(/[\\%_]/g, '\\$&')}%` : null;

  const { rows } = await query(
    `SELECT ${TERM_FIELDS}
     FROM terms t
     JOIN categories c ON c.id = t.category_id
     WHERE ($1::int IS NULL OR t.category_id = $1)
       AND ($2::text IS NULL OR t.name ILIKE $2 OR t.english ILIKE $2)
     ORDER BY t.created_at DESC, t.id DESC`,
    [categoryId, pattern],
  );
  res.json(rows);
});

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: '名詞編號格式不正確' });
  }

  const { rows } = await query(
    `SELECT ${TERM_FIELDS}
     FROM terms t
     JOIN categories c ON c.id = t.category_id
     WHERE t.id = $1`,
    [id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: '找不到這個名詞' });
  }
  res.json(rows[0]);
});

export default router;
