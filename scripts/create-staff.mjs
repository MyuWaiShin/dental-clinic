// Creates a staff login account in Neon Auth.
//
// Run it in your own terminal (not through Claude), so the password stays private:
//   npm run create-staff
//
// It only works while sign-up is switched on in Neon Auth. A new account has
// NO access until it is given a role (admin or receptionist).
// This is a setup tool for the developer, so its messages are English only.
import readline from "node:readline";

const baseUrl = process.env.NEON_AUTH_BASE_URL;
if (!baseUrl) {
  console.error("NEON_AUTH_BASE_URL is missing. Run `neon env pull` first.");
  process.exit(1);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 10;

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    let muted = false;
    // Show * instead of the letters you type for passwords.
    rl._writeToOutput = (text) => {
      if (!muted || text === "\r\n" || text === "\n") rl.output.write(text);
      else rl.output.write("*".repeat(text.length));
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
    muted = hidden;
  });
}

async function main() {
  console.log("Create a staff account for the Dental Clinic app.\n");

  const name = (await ask("Full name: ")).trim();
  if (!name) throw new Error("A name is required.");

  const email = (await ask("Email: ")).trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw new Error("That email doesn't look right.");

  const password = await ask(
    `Password (at least ${MIN_PASSWORD_LENGTH} characters): `,
    { hidden: true },
  );
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`The password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  const again = await ask("Type the password again: ", { hidden: true });
  if (again !== password) throw new Error("The two passwords don't match.");

  const response = await fetch(`${baseUrl}/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
    },
    body: JSON.stringify({ name, email, password }),
  });
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      `Neon Auth refused (${response.status}): ${body.message ?? body.code ?? "unknown error"}`,
    );
  }

  console.log(`\nCreated: ${name} <${email}>`);
  console.log(`User id: ${body.user?.id}`);
  console.log("This account has no access until it is given a role.");
}

main().catch((err) => {
  console.error(`\nNot created: ${err.message}`);
  process.exit(1);
});
