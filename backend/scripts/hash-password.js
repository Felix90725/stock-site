// 產生管理者密碼的雜湊（bcrypt）。密碼本身不會存到任何地方。
//
//   npm run hash-password
//
// 輸入密碼時畫面不會顯示。完成後把印出來的那一行貼進 backend/.env（本機）
// 或 Render 的環境變數（正式網站）。忘記密碼時也是用這個重新產生。

import bcrypt from 'bcryptjs';

const MIN_LENGTH = 12;
const ROUNDS = 12; // 數字越大越難暴力破解，但登入也越慢；12 約 0.2～0.3 秒

// 讀取「不顯示在畫面上」的輸入。打得太快時兩行可能一起進來，所以把多出來的先留著給下一題
const lines = [];
const waiting = [];
let current = '';

function startHiddenInput() {
  const { stdin, stdout } = process;
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.on('data', (chunk) => {
    for (const ch of chunk) {
      if (ch === '\u0003') {
        // Ctrl+C：取消
        stdin.setRawMode(false);
        stdout.write('\n已取消\n');
        process.exit(130);
      }
      if (ch === '\r' || ch === '\n') {
        lines.push(current);
        current = '';
      } else if (ch === '\u007f' || ch === '\b') {
        current = current.slice(0, -1); // 刪除鍵
      } else if (ch >= ' ') {
        current += ch;
      }
    }
    while (lines.length && waiting.length) waiting.shift()(lines.shift());
  });
}

function stopHiddenInput() {
  process.stdin.setRawMode(false);
  process.stdin.pause();
}

function askHidden(prompt) {
  process.stdout.write(prompt);
  return new Promise((resolve) => {
    const done = (value) => {
      process.stdout.write('\n');
      resolve(value);
    };
    if (lines.length) done(lines.shift());
    else waiting.push(done);
  });
}

if (!process.stdin.isTTY) {
  console.error('請在終端機直接執行：npm run hash-password');
  process.exit(1);
}

startHiddenInput();
const password = await askHidden('請輸入新密碼（畫面不會顯示）：');
if (password.length < MIN_LENGTH) {
  console.error(`密碼至少要 ${MIN_LENGTH} 個字，請重新執行。`);
  process.exit(1);
}
const again = await askHidden('請再輸入一次：');
stopHiddenInput();
if (again !== password) {
  console.error('兩次輸入的密碼不一樣，請重新執行。');
  process.exit(1);
}

const hash = await bcrypt.hash(password, ROUNDS);
console.log(`
完成！依照要放的地方，複製對應的那一行：

  本機 backend/.env（含前後的單引號）：
  ADMIN_PASSWORD_HASH='${hash}'

  Render 環境變數（第 6 步，值不要加引號）：
  ${hash}
`);
