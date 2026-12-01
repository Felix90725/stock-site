// 後台 API（全部要先登入，帶 Authorization: Bearer <登入憑證>）
//   POST   /api/admin/terms       新增名詞
//   PUT    /api/admin/terms/:id   編輯名詞
//   DELETE /api/admin/terms/:id   刪除名詞（直接刪除，無法復原）
//
// 欄位：name（名詞，必填，30 字內）、category_id（分類，必填）、english（英文，100 字內）、
//       plain（白話解釋，必填，500 字內）、analogy（比喻或例子，500 字內）
// 欄位有問題 → 400 { error, fields: { 欄位: 說明 } }，前端用 fields 標出哪一格要改

import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';
import { TERM_FIELDS, parseId } from './terms.js';

const router = Router();
router.use(requireAuth);

const LIMITS = { name: 30, english: 100, plain: 500, analogy: 500 };
const LABELS = { name: '名詞', english: '英文', plain: '白話解釋', analogy: '比喻或例子' };

/** 檢查表單內容；回傳 { values } 或 { fields }（有錯的欄位與說明） */
function validate(body) {
  const fields = {};
  const values = {};

  for (const key of ['name', 'english', 'plain', 'analogy']) {
    const raw = body?.[key];
    if (raw !== undefined && raw !== null && typeof raw !== 'string') {
      fields[key] = `${LABELS[key]}格式不正確`;
      continue;
    }
    // 頭尾空白去掉；選填欄位空白就存成「沒有」
    const text = (raw ?? '').trim();
    if (text.length > LIMITS[key]) fields[key] = `${LABELS[key]}最多 ${LIMITS[key]} 個字`;
    values[key] = text || null;
  }

  if (!values.name && !fields.name) fields.name = '請填寫名詞';
  if (!values.plain && !fields.plain) fields.plain = '請填寫白話解釋';

  const categoryId = parseId(String(body?.category_id ?? ''));
  if (!categoryId) fields.category_id = '請選擇分類';
  values.category_id = categoryId;

  return Object.keys(fields).length ? { fields } : { values };
}

function fieldError(res, fields) {
  return res.status(400).json({ error: Object.values(fields)[0], fields });
}

/** 資料庫回報的錯誤換成中文說明；不是預期中的錯誤就交給共用錯誤處理 */
function dbError(res, err) {
  if (err.code === '23505') return fieldError(res, { name: '這個名詞已經存在' }); // 名稱重複
  if (err.code === '23503') return fieldError(res, { category_id: '這個分類不存在' }); // 分類不存在
  throw err;
}

async function findTerm(id) {
  const { rows } = await query(
    `SELECT ${TERM_FIELDS} FROM terms t JOIN categories c ON c.id = t.category_id WHERE t.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

router.post('/terms', async (req, res) => {
  const { values, fields } = validate(req.body);
  if (fields) return fieldError(res, fields);

  try {
    const { rows } = await query(
      `INSERT INTO terms (name, english, category_id, plain, analogy)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [values.name, values.english, values.category_id, values.plain, values.analogy],
    );
    console.log(`[admin] 新增名詞「${values.name}」（${req.admin}）`);
    res.status(201).json(await findTerm(rows[0].id));
  } catch (err) {
    dbError(res, err);
  }
});

router.put('/terms/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: '名詞編號格式不正確' });

  const { values, fields } = validate(req.body);
  if (fields) return fieldError(res, fields);

  try {
    const { rowCount } = await query(
      `UPDATE terms
       SET name = $1, english = $2, category_id = $3, plain = $4, analogy = $5
       WHERE id = $6`,
      [values.name, values.english, values.category_id, values.plain, values.analogy, id],
    );
    if (!rowCount) return res.status(404).json({ error: '找不到這個名詞' });
    console.log(`[admin] 編輯名詞「${values.name}」（${req.admin}）`);
    res.json(await findTerm(id));
  } catch (err) {
    dbError(res, err);
  }
});

router.delete('/terms/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: '名詞編號格式不正確' });

  const { rows } = await query('DELETE FROM terms WHERE id = $1 RETURNING id, name', [id]);
  if (!rows.length) return res.status(404).json({ error: '找不到這個名詞' });
  console.log(`[admin] 刪除名詞「${rows[0].name}」（${req.admin}）`);
  res.json({ status: 'ok', id: rows[0].id, name: rows[0].name });
});

export default router;
