// 分類 API
//   GET /api/categories → 6 個分類，加上每類有幾個名詞

import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

router.get('/', async (req, res) => {
  const { rows } = await query(`
    SELECT c.id, c.name, c.sort_order, count(t.id)::int AS term_count
    FROM categories c
    LEFT JOIN terms t ON t.category_id = c.id
    GROUP BY c.id
    ORDER BY c.sort_order, c.id
  `);
  res.json(rows);
});

export default router;
