// 可选文本字段统一规整为空值，并校验同一业务表内不得重复。
function normalizeOptional(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text || null;
}

function normalizePhone(value) {
  const text = normalizeOptional(value);
  return text ? text.replace(/[\s-]+/g, '') : null;
}

async function assertUniqueFields(conn, table, fields, values, excludeId = null) {
  for (const field of fields) {
    const value = values[field.key];
    if (!value) continue;
    const params = [value];
    let sql = `SELECT id FROM ${table} WHERE ${field.column} = ?`;
    if (excludeId !== null && excludeId !== undefined && excludeId !== '') {
      sql += ' AND id <> ?';
      params.push(excludeId);
    }
    sql += ' LIMIT 1';
    const [rows] = await conn.query(sql, params);
    if (rows.length) {
      const error = new Error(`${field.label}「${value}」已存在，请勿重复添加`);
      error.status = 409;
      throw error;
    }
  }
}

module.exports = { normalizeOptional, normalizePhone, assertUniqueFields };
