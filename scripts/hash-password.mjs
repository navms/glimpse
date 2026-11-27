import { hashPassword } from "../lib/auth.mjs";

async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const password = Buffer.concat(chunks)
    .toString("utf8")
    .replace(/\r?\n$/, "");

  if (password.length < 12) {
    console.error("密码至少 12 位。");
    process.exit(2);
  }
  if (password.length > 512) {
    console.error("密码过长。");
    process.exit(2);
  }

  const hash = await hashPassword(password);
  process.stdout.write(hash);
}

main().catch((error) => {
  console.error(error?.message || error);
  process.exit(1);
});
