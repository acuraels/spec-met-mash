import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { closeDatabase, db, migrateDatabase } from '../db.js';
import { hashPassword, validatePassword, type AdminRole } from '../security.js';

const options = parseArguments(process.argv.slice(2));

try {
  await migrateDatabase();
  const username = options.username ?? await promptText('Логин администратора: ');
  if (!/^[\p{L}\p{N}._-]{3,80}$/u.test(username)) {
    throw new Error('Логин должен содержать 3–80 букв, цифр или символов . _ -');
  }

  const password = await promptPassword('Пароль (не менее 15 символов): ');
  const passwordError = validatePassword(password);
  if (passwordError) throw new Error(passwordError);
  const confirmation = await promptPassword('Повторите пароль: ');
  if (password !== confirmation) throw new Error('Пароли не совпадают.');

  const passwordHash = await hashPassword(password);
  const existing = await db.query<{ id: string }>(
    'SELECT id FROM admin_users WHERE lower(username) = lower($1)',
    [username],
  );

  if (existing.rows[0]) {
    if (!options.reset) throw new Error('Такой логин уже существует. Для замены пароля добавьте --reset.');
    await db.query(
      `UPDATE admin_users
          SET password_hash = $2, role = $3, is_active = true, updated_at = now()
        WHERE id = $1`,
      [existing.rows[0].id, passwordHash, options.role],
    );
    await db.query('DELETE FROM admin_sessions WHERE user_id = $1', [existing.rows[0].id]);
    stdout.write(`Аккаунт ${username} обновлён, активные сеансы завершены.\n`);
  } else {
    await db.query(
      'INSERT INTO admin_users (username, password_hash, role) VALUES ($1, $2, $3)',
      [username, passwordHash, options.role],
    );
    stdout.write(`Администратор ${username} создан с ролью ${options.role}.\n`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Ошибка: ${message}\n`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}

function parseArguments(args: string[]): { username?: string; role: AdminRole; reset: boolean } {
  const usernameIndex = args.indexOf('--username');
  const roleIndex = args.indexOf('--role');
  const role = roleIndex >= 0 ? args[roleIndex + 1] : 'owner';
  if (role !== 'owner' && role !== 'admin') throw new Error('Роль должна быть owner или admin.');
  return {
    username: usernameIndex >= 0 ? args[usernameIndex + 1] : undefined,
    role,
    reset: args.includes('--reset'),
  };
}

async function promptText(question: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });
  try {
    return (await readline.question(question)).trim();
  } finally {
    readline.close();
  }
}

async function promptPassword(question: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') return promptText(question);
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');

  return new Promise((resolve, reject) => {
    let value = '';
    const onData = (character: string) => {
      if (character === '\u0003') {
        cleanup();
        reject(new Error('Операция отменена.'));
        return;
      }
      if (character === '\r' || character === '\n') {
        cleanup();
        stdout.write('\n');
        resolve(value);
        return;
      }
      if (character === '\u007f' || character === '\b') {
        value = value.slice(0, -1);
        return;
      }
      value += character;
    };
    const cleanup = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    stdin.on('data', onData);
  });
}
