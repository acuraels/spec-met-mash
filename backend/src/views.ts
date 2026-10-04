import type { AuthContext } from './security.js';

export type UploadRow = {
  id: string;
  original_name: string;
  file_size: string;
  status: 'validated' | 'rejected' | 'publishing' | 'published' | 'failed';
  product_count: number | null;
  category_count: number | null;
  error_message: string | null;
  created_at: Date;
  published_at: Date | null;
  created_by_name: string;
};

export type UserRow = {
  id: string;
  username: string;
  role: 'owner' | 'admin';
  is_active: boolean;
  created_at: Date;
  last_login_at: Date | null;
};

const notices: Record<string, string> = {
  signed_out: 'Сеанс завершён.',
  uploaded: 'Файл проверен. Теперь его можно опубликовать.',
  published: 'Новая версия каталога опубликована.',
  user_created: 'Администратор создан.',
  user_updated: 'Данные администратора обновлены.',
  password_changed: 'Пароль изменён. Остальные сеансы завершены.',
};

const errors: Record<string, string> = {
  invalid_file: 'Файл отклонён. Подробности указаны в истории загрузок.',
  publish_failed: 'Опубликовать каталог не удалось. Подробности указаны в истории.',
  invalid_form: 'Проверьте заполнение формы и повторите попытку.',
  duplicate_user: 'Администратор с таким логином уже существует.',
  invalid_password: 'Не удалось изменить пароль. Проверьте текущий пароль и требования к новому.',
};

export function loginPage(input: { error?: string; notice?: string } = {}): string {
  return pageShell({
    title: 'Вход в кабинет',
    body: `
      <main class="login-shell">
        <section class="login-panel">
          <a class="brand" href="/">СПЕЦМЕТМАШ <small>Управление каталогом</small></a>
          <h1>Вход в кабинет</h1>
          <p>Используйте персональный логин и пароль администратора.</p>
          ${message(input.error, 'error')}${message(input.notice ? notices[input.notice] : '', 'success')}
          <form method="post" action="/admin/login" class="stack">
            <label>Логин<input name="username" type="text" required autocomplete="username" maxlength="80" autofocus></label>
            <label>Пароль<input name="password" type="password" required autocomplete="current-password" maxlength="128"></label>
            <button type="submit">Войти</button>
          </form>
          <a class="back" href="/">← Вернуться на сайт</a>
        </section>
      </main>`,
  });
}

export function dashboardPage(input: {
  auth: AuthContext;
  uploads: UploadRow[];
  notice?: string;
  error?: string;
}): string {
  const { auth, uploads } = input;
  const rows = uploads.length
    ? uploads.map((upload) => `
      <tr>
        <td><strong>${escapeHtml(upload.original_name)}</strong><small>${formatBytes(Number(upload.file_size))}</small></td>
        <td>${statusBadge(upload.status)}${['rejected', 'failed'].includes(upload.status) && upload.error_message ? `<small class="error-text">${escapeHtml(upload.error_message)}</small>` : ''}</td>
        <td>${upload.product_count ?? '—'}<small>${upload.category_count === null ? '' : `${upload.category_count} разделов`}</small></td>
        <td>${escapeHtml(upload.created_by_name)}<small>${formatDate(upload.created_at)}</small></td>
        <td class="actions">
          ${upload.status === 'validated' || upload.status === 'failed' ? `
            <form method="post" action="/admin/uploads/${upload.id}/publish" data-publish-form>
              <input type="hidden" name="csrf" value="${auth.csrfToken}">
              <button class="small" type="submit" data-publish-button>Опубликовать</button>
            </form>` : ''}
          <a class="button-link" href="/admin/uploads/${upload.id}/download">Скачать</a>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="5" class="empty">Загрузок пока нет.</td></tr>';

  return adminShell(auth, 'Каталог', `
    <header class="page-heading"><div><span>Управление каталогом</span><h1>Прайс-лист</h1><p>Загрузите Excel, проверьте результат и опубликуйте новую статическую версию сайта.</p></div></header>
    ${message(input.notice ? notices[input.notice] : '', 'success')}${message(input.error ? errors[input.error] : '', 'error')}
    <section class="panel upload-panel">
      <div><h2>Загрузить новый прайс</h2><p>Допустимы файлы <code>.xls</code> и <code>.xlsx</code> до 10 МБ. Текущий сайт изменится только после публикации.</p></div>
      <form method="post" action="/admin/uploads" enctype="multipart/form-data" class="upload-form">
        <input type="hidden" name="csrf" value="${auth.csrfToken}">
        <label class="file-input"><span>Выбрать Excel-файл</span><input name="price" type="file" accept=".xls,.xlsx" required></label>
        <button type="submit">Проверить файл</button>
      </form>
    </section>
    <section class="panel">
      <div class="panel-heading"><div><h2>История загрузок</h2><p>Последние проверки и публикации каталога.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Файл</th><th>Статус</th><th>Позиции</th><th>Загрузил</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>
  `);
}

export function usersPage(input: {
  auth: AuthContext;
  users: UserRow[];
  notice?: string;
  error?: string;
}): string {
  const { auth, users } = input;
  const rows = users.map((user) => `
    <tr>
      <td><strong>${escapeHtml(user.username)}</strong>${user.id === auth.user.id ? '<small>Это вы</small>' : ''}</td>
      <td>${user.role === 'owner' ? 'Владелец' : 'Администратор'}</td>
      <td>${user.is_active ? '<span class="badge ok">Активен</span>' : '<span class="badge muted">Отключён</span>'}</td>
      <td>${user.last_login_at ? formatDate(user.last_login_at) : 'Ещё не входил'}</td>
      <td class="actions">
        ${user.id !== auth.user.id ? `
          <form method="post" action="/admin/users/${user.id}/toggle">
            <input type="hidden" name="csrf" value="${auth.csrfToken}">
            <button class="small secondary" type="submit">${user.is_active ? 'Отключить' : 'Включить'}</button>
          </form>` : ''}
        ${user.id !== auth.user.id ? `<details><summary>Новый пароль</summary><form method="post" action="/admin/users/${user.id}/password" class="inline-form"><input type="hidden" name="csrf" value="${auth.csrfToken}"><input name="password" type="password" minlength="15" maxlength="128" required placeholder="Не менее 15 символов"><button class="small" type="submit">Сохранить</button></form></details>` : ''}
      </td>
    </tr>`).join('');

  return adminShell(auth, 'Администраторы', `
    <header class="page-heading"><div><span>Доступ</span><h1>Администраторы</h1><p>У каждого сотрудника должен быть собственный аккаунт.</p></div></header>
    ${message(input.notice ? notices[input.notice] : '', 'success')}${message(input.error ? errors[input.error] : '', 'error')}
    <section class="panel two-column">
      <div><h2>Создать администратора</h2><p>Пароль действует до ручной замены. Посмотреть сохранённый пароль после создания нельзя.</p></div>
      <form method="post" action="/admin/users" class="stack compact">
        <input type="hidden" name="csrf" value="${auth.csrfToken}">
        <label>Логин<input name="username" required minlength="3" maxlength="80" autocomplete="off"></label>
        <label>Пароль<input name="password" type="password" required minlength="15" maxlength="128" autocomplete="new-password"></label>
        <label>Роль<select name="role"><option value="admin">Администратор</option><option value="owner">Владелец</option></select></label>
        <button type="submit">Создать аккаунт</button>
      </form>
    </section>
    <section class="panel"><div class="table-wrap"><table><thead><tr><th>Логин</th><th>Роль</th><th>Статус</th><th>Последний вход</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></section>
  `);
}

export function profilePage(input: { auth: AuthContext; notice?: string; error?: string }): string {
  return adminShell(input.auth, 'Безопасность', `
    <header class="page-heading"><div><span>Аккаунт</span><h1>Безопасность</h1><p>Смена пароля завершит все остальные активные сеансы.</p></div></header>
    ${message(input.notice ? notices[input.notice] : '', 'success')}${message(input.error ? errors[input.error] : '', 'error')}
    <section class="panel two-column"><div><h2>Изменить пароль</h2><p>Используйте уникальный пароль длиной не менее 15 символов.</p></div><form method="post" action="/admin/password" class="stack compact"><input type="hidden" name="csrf" value="${input.auth.csrfToken}"><label>Текущий пароль<input name="currentPassword" type="password" required maxlength="128" autocomplete="current-password"></label><label>Новый пароль<input name="newPassword" type="password" required minlength="15" maxlength="128" autocomplete="new-password"></label><button type="submit">Изменить пароль</button></form></section>
  `);
}

function adminShell(auth: AuthContext, active: string, content: string): string {
  const ownerLink = auth.user.role === 'owner' ? navLink('/admin/users', 'Администраторы', active) : '';
  return pageShell({
    title: active,
    body: `<header class="admin-header"><a class="brand" href="/admin/">СПЕЦМЕТМАШ <small>Администрирование</small></a><nav>${navLink('/admin/', 'Каталог', active)}${ownerLink}${navLink('/admin/profile', 'Безопасность', active)}</nav><div class="account"><span>${escapeHtml(auth.user.username)}</span><form method="post" action="/admin/logout"><input type="hidden" name="csrf" value="${auth.csrfToken}"><button class="text-button" type="submit">Выйти</button></form></div></header><main class="admin-main">${content}</main>`,
  });
}

function navLink(href: string, label: string, active: string): string {
  return `<a href="${href}"${label === active ? ' aria-current="page"' : ''}>${label}</a>`;
}

function pageShell(input: { title: string; body: string }): string {
  return `<!doctype html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex, nofollow, noarchive"><meta name="color-scheme" content="light"><title>${escapeHtml(input.title)} — СПЕЦМЕТМАШ</title><link rel="icon" type="image/png" href="/logo.png"><link rel="apple-touch-icon" href="/logo.png"><style>${styles}</style><script src="/admin.js" defer></script></head><body>${input.body}</body></html>`;
}

function message(value?: string, type: 'error' | 'success' = 'error'): string {
  return value ? `<div class="message ${type}" role="status">${escapeHtml(value)}</div>` : '';
}

function statusBadge(status: UploadRow['status']): string {
  const labels = { validated: 'Проверен', rejected: 'Отклонён', publishing: 'Публикуется', published: 'Опубликован', failed: 'Ошибка публикации' };
  const type = status === 'published' ? 'ok' : status === 'rejected' || status === 'failed' ? 'danger' : status === 'publishing' ? 'progress' : 'muted';
  return `<span class="badge ${type}">${labels[status]}</span>`;
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Yekaterinburg' }).format(new Date(value));
}

function formatBytes(value: number): string {
  return value < 1024 * 1024 ? `${Math.ceil(value / 1024)} КБ` : `${(value / 1024 / 1024).toFixed(1)} МБ`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ?? character);
}

const styles = `
:root{font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#111820;background:#f2f4f5;--ink:#071626;--accent:#b6800d;--line:#d8dde1}*{box-sizing:border-box}body{margin:0}button,.button-link{border:0;background:var(--accent);color:#fff;font:inherit;font-weight:700;padding:12px 17px;cursor:pointer;text-decoration:none;border-radius:2px}button:hover,.button-link:hover{background:#96690e}button:disabled{cursor:wait;opacity:.7}input,select{width:100%;border:1px solid #bfc6cc;background:#fff;padding:12px;font:inherit;border-radius:2px}label{display:grid;gap:7px;font-size:13px;font-weight:700}.stack{display:grid;gap:17px}.brand{color:#fff;font-size:21px;font-weight:900;text-decoration:none}.brand small{display:block;color:#b9c2ca;font-size:11px;font-weight:500}.login-shell{min-height:100vh;display:grid;place-items:center;padding:24px;background:#071626}.login-panel{width:min(440px,100%);background:#fff;padding:38px;border-top:4px solid var(--accent)}.login-panel .brand{display:block;background:#071626;margin:-38px -38px 32px;padding:22px 38px}.login-panel h1{font-size:30px;margin:0 0 8px}.login-panel>p{color:#5a646d;margin:0 0 25px}.back{display:inline-block;margin-top:24px;color:#52606c}.admin-header{height:76px;background:#071626;color:#fff;display:flex;align-items:center;padding:0 max(24px,calc((100vw - 1280px)/2));gap:48px}.admin-header nav{display:flex;align-self:stretch}.admin-header nav a{display:flex;align-items:center;color:#cbd2d8;text-decoration:none;padding:0 18px;border-bottom:3px solid transparent}.admin-header nav a[aria-current=page]{color:#fff;border-color:var(--accent)}.account{margin-left:auto;display:flex;align-items:center;gap:15px}.text-button{background:transparent;padding:7px;color:#fff;border:1px solid #64717c}.admin-main{width:min(1280px,calc(100% - 40px));margin:42px auto 80px}.page-heading{margin-bottom:28px}.page-heading span{font-size:12px;text-transform:uppercase;color:#65717b;font-weight:800}.page-heading h1{font-size:38px;margin:8px 0}.page-heading p,.panel p{color:#616c75}.panel{background:#fff;border:1px solid var(--line);padding:26px;margin-bottom:22px}.panel h2{margin:0 0 7px}.upload-panel,.two-column{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:start}.upload-form{display:grid;grid-template-columns:1fr auto;gap:12px}.file-input{border:1px dashed #9aa4ac;padding:11px 14px;cursor:pointer}.file-input input{padding:5px 0;border:0}.table-wrap{overflow:auto}table{border-collapse:collapse;width:100%;min-width:860px}th,td{text-align:left;border-bottom:1px solid var(--line);padding:15px 12px;vertical-align:top}th{font-size:11px;text-transform:uppercase;color:#64707a}td small{display:block;color:#6c7780;margin-top:5px}.actions{display:flex;gap:8px;align-items:flex-start}.actions form{margin:0}.small{padding:8px 11px;font-size:12px}.secondary{background:#4c5963}.button-link{display:inline-block;padding:8px 11px;font-size:12px;background:#071626}.badge{display:inline-block;padding:5px 8px;font-size:11px;font-weight:800;text-transform:uppercase;background:#e5e8ea}.badge.ok{background:#d7eddf;color:#126331}.badge.danger{background:#f5dddd;color:#8e1c1c}.badge.progress{background:#fff0c7;color:#7b5500}.badge.muted{color:#4d5962}.message{padding:14px 17px;margin-bottom:20px;border-left:4px solid}.message.success{background:#e2f2e8;border-color:#23824b}.message.error{background:#f8e4e4;border-color:#a42c2c}.error-text{max-width:390px;color:#a42c2c!important}.compact{max-width:520px}.inline-form{display:flex;gap:8px;margin-top:10px}.inline-form input{min-width:220px}.empty{text-align:center;color:#6a747c;padding:38px}details summary{cursor:pointer;font-size:12px;font-weight:700}@media(max-width:850px){.admin-header{height:auto;min-height:76px;flex-wrap:wrap;padding:18px 20px;gap:14px}.admin-header nav{order:3;width:100%;overflow:auto}.admin-header nav a{padding:12px}.account{margin-left:auto}.admin-main{width:min(100% - 24px,1280px);margin-top:24px}.upload-panel,.two-column{grid-template-columns:1fr}.upload-form{grid-template-columns:1fr}.panel{padding:18px}.page-heading h1{font-size:30px}}
`;
