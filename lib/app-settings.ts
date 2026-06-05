import { db } from "@/lib/db";

export async function ensureAppSettingsTable() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key VARCHAR(100) PRIMARY KEY,
      setting_value TEXT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
}

export async function getAppSetting(key: string) {
  await ensureAppSettingsTable();
  const [rows] = await db.execute("SELECT setting_value FROM app_settings WHERE setting_key=? LIMIT 1", [key]);
  return (rows as Array<{ setting_value: string | null }>)[0]?.setting_value || "";
}

export async function setAppSetting(key: string, value: string) {
  await ensureAppSettingsTable();
  await db.execute(
    `INSERT INTO app_settings (setting_key, setting_value)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value), updated_at=NOW()`,
    [key, value]
  );
}

export function maskSecret(value: string) {
  if (!value) return "";
  if (value.length <= 8) return `${value.slice(0, 2)}****${value.slice(-2)}`;
  return `${value.slice(0, 4)}****${value.slice(-4)}`;
}
