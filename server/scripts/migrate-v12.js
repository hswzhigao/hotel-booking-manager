// V12 幂等迁移：客户/预订人的姓名、微信号、手机号分别唯一。
const mysql = require('mysql2/promise');
const config = require('../src/config');

const FIELDS = [
  ['customers', 'name', 'uk_customers_name'],
  ['customers', 'wechat_id', 'uk_customers_wechat_id'],
  ['customers', 'phone', 'uk_customers_phone'],
  ['benefit_holders', 'name', 'uk_holders_name'],
  ['benefit_holders', 'wechat_id', 'uk_holders_wechat_id'],
  ['benefit_holders', 'phone', 'uk_holders_phone'],
];

async function indexExists(conn, table, index) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) n FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [config.db.database, table, index]
  );
  return rows[0].n > 0;
}

(async () => {
  const conn = await mysql.createConnection({ ...config.db, multipleStatements: true });
  try {
    for (const [table, field, index] of FIELDS) {
      // 统一历史数据格式；空字符串与未填写统一为 NULL，允许多个未填写值通过唯一索引。
      if (field === 'phone') {
        await conn.query(`UPDATE ${table} SET ${field} = REGEXP_REPLACE(${field}, '[[:space:]-]+', '') WHERE ${field} IS NOT NULL`);
      } else {
        await conn.query(`UPDATE ${table} SET ${field} = TRIM(${field}) WHERE ${field} IS NOT NULL`);
      }
      await conn.query(`UPDATE ${table} SET ${field} = NULL WHERE TRIM(${field}) = ''`);
      const [duplicates] = await conn.query(
        `SELECT ${field} value, COUNT(*) total FROM ${table}
         WHERE ${field} IS NOT NULL GROUP BY ${field} HAVING COUNT(*) > 1 LIMIT 1`
      );
      if (duplicates.length) {
        throw new Error(`${table}.${field} 存在重复值「${duplicates[0].value}」，请先清理后再迁移`);
      }
      if (!(await indexExists(conn, table, index))) {
        await conn.query(`ALTER TABLE ${table} ADD UNIQUE KEY ${index} (${field})`);
        console.log(`  ${table}.${field} + UNIQUE`);
      }
    }
    console.log('V12 迁移完成（幂等，可重复执行）');
  } finally {
    await conn.end();
  }
})().catch(e => {
  console.error('迁移失败:', e.message);
  process.exit(1);
});
